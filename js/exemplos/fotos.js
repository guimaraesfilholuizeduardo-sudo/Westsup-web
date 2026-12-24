// Exemplos com fotos de verdade (renderizadas em 3D para este site): Fotos e Vistas e Engordando Imagens.
import { el } from "../ui/dom.js";
import { porExtenso } from "../guia.js";
import { abrirComoPillow } from "../nucleo/miniatura.js";
import { analisar_cores, avaliar_cor, SITUACAO_OK } from "../abas/aba06/logica_cores.js";
import { ENQUADRAR_PADRAO } from "../abas/aba06/logica_enquadrar.js";
import { preparar_imagem } from "../abas/aba09/imagens.js";
import { texto_kb, MINIMO_PADRAO_KB, BYTES_POR_KB } from "../abas/aba09/logica.js";

const FOTOS = [   // [arquivo, cor escrita na planilha]: a do sofá está errada de propósito, para a conferência pegar
  ["CAD-1020_1.jpg", "Vermelho"], ["SOF-2210_1.jpg", "Vermelho"], ["VAS-0415_1.jpg", "Vermelho"], ["LUM-0077_1.jpg", "Lilás"],
  ["PUF-0530_1.jpg", "Rosa"], ["POL-0909_1.jpg", "Branco"], ["COM-1801_1.jpg", "Marrom"], ["BAN-0102_1.jpg", "Amarelo"],
];
const baixar = async (nome) => {
  const r = await fetch(`midia/exemplos/${nome}`);
  if (!r.ok) throw new Error(`a foto ${nome} não carregou`);
  return r.blob();
};
const foto = (nome, legenda) => [el("img", { src: `midia/exemplos/${nome}`, alt: "", width: "210", height: "168" }), legenda];

/** Um trabalhador em segundo plano, o mesmo das subabas Ajustando Stills e Ajustando vistas. */
class Trabalhador {
  constructor() {
    this.w = new Worker(new URL("../abas/aba06/trabalhador_ajuste.js", import.meta.url), { type: "module" });
    this.espera = new Map(); this.id = 0;
    this.w.onmessage = ({ data }) => { const p = this.espera.get(data.id); this.espera.delete(data.id); if (data.erro) p.nao(new Error(data.erro)); else p.ok(data); };
    this.w.onerror = () => { for (const p of this.espera.values()) p.nao(new Error("o navegador não conseguiu processar a foto")); this.espera.clear(); };
  }
  pedir(pedido) { return new Promise((ok, nao) => { const id = ++this.id; this.espera.set(id, { ok, nao }); this.w.postMessage({ id, ...pedido }); }); }
}

export function exemploFotos(g) {
  let blobs = null, times = [];
  const cfg = { ...ENQUADRAR_PADRAO, fundo: [255, 255, 255], cortar_bordas: true, formato: "JPG", qualidade: 95 };
  return {
    aosPoucos: true,
    manchete: "8 fotos com fundo colorido e o produto fora do centro",
    historia: `Precisam de fundo branco, produto no centro e todas do mesmo tamanho, e a cor tem de bater com a planilha. Com 200 fotos, seriam cerca de ${porExtenso(200 * g.seg)} na mão.`,
    acao: "Ajustar as fotos", titulos: ["Foto original", "Foto pronta"],
    nota: "Produtos fictícios, feitos em 3D para este exemplo. Uma cor da planilha está errada de propósito.",
    linhas: FOTOS.map(([n, cor]) => ({ antes: foto(n, `${n}\nCor na planilha: ${cor}`) })),
    async preparar() {
      blobs ||= await Promise.all(FOTOS.map(([n]) => baixar(n)));
      if (!times.length) times = Array.from({ length: Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) }, () => new Trabalhador());
    },
    async rodar(aoFicarPronta) {
      const res = [];
      let proxima = 0;
      await Promise.all(times.map(async (t) => {
        while (proxima < FOTOS.length) {
          const i = proxima++, [nome, cor] = FOTOS[i], arquivo = blobs[i];
          const { mascara, status } = await t.pedir({ tipo: "analisar", arquivo, sens: 50, vaos: false });
          const { dados } = await t.pedir({ tipo: "gerar", arquivo, nome, modo: "stills", cfg, mascara });
          const [situacao, detalhe] = avaliar_cor(cor, analisar_cores(await abrirComoPillow(new Uint8Array(await arquivo.arrayBuffer()), [220, 220])));
          const bate = situacao === SITUACAO_OK;
          res[i] = {
            depois: [new Blob([dados], { type: "image/jpeg" }), bate ? `Cor confere: ${cor}` : `Cor: ${situacao}. ${detalhe}`],
            notas: [status === "ok" ? "fundo branco" : "fundo branco, para conferir", "produto no centro", `${cfg.largura} × ${cfg.altura} px`, bate ? "cor conferida" : "cor não bate com a planilha"], tipo: bate ? "feita" : "duvida",
          };
          aoFicarPronta(i, res[i]);
        }
      }));
      return res;
    },
    resumo: (r) => `${r.length} fotos prontas e ${r.filter((x) => x.tipo === "duvida").length} com a cor da planilha para conferir.`,
    encerrar() { times.forEach((t) => t.w.terminate()); times = []; },
  };
}

export function exemploEngordar() {
  let blobs = null;
  return {
    aosPoucos: true,
    manchete: "8 imagens leves demais para o site aceitar",
    historia: `O mínimo é ${MINIMO_PADRAO_KB} KB e nenhuma chega lá. Na mão, é abrir cada uma, exportar de novo e torcer para passar do limite sem mudar a foto.`,
    acao: "Engordar as imagens", titulos: ["Imagem original", "Imagem pronta"],
    nota: "Fotos fictícias. Depois de engordar, a ferramenta compara os pixels: se um só mudar, ela não salva.",
    linhas: FOTOS.map(([n]) => ({ antes: foto(n, n) })),
    async preparar() { blobs ||= await Promise.all(FOTOS.map(([n]) => baixar(n))); },
    async rodar(aoFicarPronta) {
      const res = [];
      for (let i = 0; i < FOTOS.length; i++) {
        const r = await preparar_imagem(new Uint8Array(await blobs[i].arrayBuffer()), "JPG", MINIMO_PADRAO_KB * BYTES_POR_KB);
        res[i] = { depois: [new Blob([r.dados], { type: "image/jpeg" }), el("b", {}, texto_kb(r.depois))], notas: [`de ${texto_kb(r.antes)} para ${texto_kb(r.depois)}`, "mesma foto, pixel por pixel"] };
        aoFicarPronta(i, res[i]);
        await new Promise((ok) => setTimeout(ok));
      }
      return res;
    },
    resumo: (r) => `${r.length} imagens com o tamanho mínimo, sem mudar o que aparece.`,
  };
}
