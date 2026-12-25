// Exemplos com fotos reais de móveis (acervo.js): Fotos e Vistas e Engordando Imagens.
import { el } from "../ui/dom.js";
import { porExtenso } from "../guia.js";
import { abrirComoPillow } from "../nucleo/miniatura.js";
import { VISTAS_PADRAO } from "../abas/aba06/logica_ajustar_vistas.js";
import { folha } from "./planilhas.js";
import { texto_detectado, canvasDaFoto, abasConferencia, abasVitrine } from "../abas/aba06/comum.js";
import { indexar_entradas, fotos_do_codigo } from "../nucleo/fotos.js";
import { analisar_cores, avaliar_cor, SITUACAO_OK } from "../abas/aba06/logica_cores.js";
import { ENQUADRAR_PADRAO } from "../abas/aba06/logica_enquadrar.js";
import { preparar_imagem } from "../abas/aba09/imagens.js";
import { CONFERIR, STILLS, VISTAS, VITRINE, ENGORDAR } from "./acervo.js";
import { abrirEditorNasFotos, faixaDoEditor } from "./editor.js";
import { texto_kb, MINIMO_PADRAO_KB, BYTES_POR_KB } from "../abas/aba09/logica.js";

const baixar = async (nome) => {
  const r = await fetch(`midia/exemplos/${nome}`);
  if (!r.ok) throw new Error(`a foto ${nome} não carregou`);
  return r.blob();
};
const foto = (nome, legenda) => [el("img", { src: `midia/exemplos/${nome}`, alt: "", loading: "lazy" }), legenda];

const CREDITO = "Fotos do acervo do Cooper Hewitt, Smithsonian Design Museum (CC0). Códigos e cores fictícios.";
const codigoDe = (arquivo) => arquivo.slice(0, -6);
/** A planilha de códigos e cores (entrada) e o Excel com fotos da Conferência automática (saída). feitas: [{analise, avaliacao, mini}] */
const planilhasDeCor = (lista, feitas) => ({
  entrada: { arquivo: "codigos_e_cores.xlsx", abas: [folha("Cores", ["Código", "Cor"], lista.map(([n, cor]) => [codigoDe(n), cor]), [18, 20])] },
  saida: { arquivo: "conferencia_de_cores.xlsx", abas: () => abasConferencia(lista.map(([n, cor], i) => ({ codigo: codigoDe(n), cor, situacao: feitas[i].avaliacao[0], explicacao: feitas[i].avaliacao[1], analise: feitas[i].analise, fotos: [n] })),
    { miniaturas: new Map(lista.map(([n], i) => [n, feitas[i].mini])) }) },
});
const SENS = 95;   // tolerância do fundo: com 50, o padrão da aba, sobra sombra nestas fotos de estúdio
const abrirMini = async (arquivo) => abrirComoPillow(new Uint8Array(await arquivo.arrayBuffer()), [220, 220]);
const criarTimes = () => Array.from({ length: Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) }, () => new Trabalhador());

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

/** comCor: junta a conferência da cor (exemplo geral da ferramenta); sem ela, é o da subaba Ajustando Stills. */
export function exemploFotos(g, comCor) {
  let blobs = null, times = [];
  const cfg = { ...ENQUADRAR_PADRAO, fundo: [255, 255, 255], cortar_bordas: true, formato: "JPG", qualidade: 95 };
  const estados = [], cores = [], conferidas = [];
  const ex = {
    aosPoucos: true,
    manchete: `${STILLS.length} fotos com fundo cinza e o produto fora do centro`,
    historia: `Precisam de fundo branco, produto no centro e todas do mesmo tamanho${comCor ? ", e a cor tem de bater com a planilha" : ""}. Com 200 fotos, seriam cerca de ${porExtenso(200 * g.seg)} na mão.`,
    acao: "Ajustar as fotos", titulos: ["Foto original", "Foto pronta"],
    nota: `${comCor ? "Uma cor da planilha está errada de propósito. " : ""}${CREDITO}`,
    faixa: () => faixaDoEditor(ex),
    planilhas: comCor ? planilhasDeCor(STILLS, conferidas) : null,
    linhas: STILLS.map(([n, cor]) => ({ antes: foto(n, comCor ? `${n}\nCor na planilha: ${cor}` : n) })),
    async preparar() {
      blobs ||= await Promise.all(STILLS.map(([n]) => baixar(n)));
      if (!times.length) times = criarTimes();
    },
    async rodar(aoFicarPronta) {
      const res = [];
      let proxima = 0;
      await Promise.all(times.map(async (t) => {
        while (proxima < STILLS.length) {
          const i = proxima++, arquivo = blobs[i];
          const r = await t.pedir({ tipo: "analisar", arquivo, sens: SENS, vaos: true });
          estados[i] = { auto: r.mascara, mascara: r.mascara, status: r.status, motivo: r.motivo, sens: SENS, sens_usada: r.sens_usada ?? SENS, vaos: true };
          if (comCor) {
            const mini = await abrirMini(arquivo), analise = analisar_cores(mini);
            cores[i] = avaliar_cor(STILLS[i][1], analise);
            conferidas[i] = { mini, analise, avaliacao: cores[i] };
          }
          res[i] = await montar(i, t);
          aoFicarPronta(i, res[i]);
        }
      }));
      return res;
    },
    resumo: (r) => (!comCor ? `${r.length} fotos prontas, todas com o mesmo tamanho e o fundo branco.` : `${r.length} fotos prontas e ${r.filter((x) => x.tipo === "duvida").length} com a cor da planilha para conferir.`),
    encerrar() { times.forEach((t) => t.w.terminate()); times = []; },
  };
  return ex;

  /** Gera a foto com a seleção que ela tem agora (a automática ou a corrigida à mão) e monta a linha da tabela. */
  async function montar(i, t) {
    const [nome, cor] = STILLS[i], est = estados[i];
    const { dados } = await t.pedir({ tipo: "gerar", arquivo: blobs[i], nome, modo: "stills", cfg, mascara: est.pular ? null : est.mascara });
    const [situacao, detalhe] = cores[i] || [], bate = !comCor || situacao === SITUACAO_OK;
    const fundo = est.pular ? "fundo original mantido" : est.revisada ? "conferida à mão" : est.status === "ok" ? "fundo branco" : "fundo branco, para conferir";
    return {
      depois: [new Blob([dados], { type: "image/jpeg" }), comCor ? (bate ? `Cor confere: ${cor}` : `Cor: ${situacao}. ${detalhe}`) : "",
        el("button.btn.ex-mao", { type: "button", onclick: () => corrigir(i) }, "Corrigir à mão")],
      notas: [fundo, "produto no centro", `${cfg.largura} × ${cfg.altura} px`, ...(comCor ? [bate ? "cor conferida" : "cor não bate com a planilha"] : [])],
      tipo: bate ? "feita" : "duvida",
    };
  }
  function corrigir(i) {
    if (estados.filter(Boolean).length < STILLS.length) return;   // ainda está rodando
    const fotos = STILLS.map(([nome], k) => ({ nome, arquivo: blobs[k], estado: estados[k] }));
    abrirEditorNasFotos(ex.janela, fotos, i, async (k, estado) => { estados[k] = estado; ex.janela.mostrar(k, await montar(k, times[0])); });
  }
}

export function exemploVistas() {
  let blobs = null, times = [];
  const cfg = { ...VISTAS_PADRAO };
  return {
    aosPoucos: true,
    manchete: `${VISTAS.length} fotos de detalhe em tamanhos diferentes`,
    historia: `Foto de detalhe tem de preencher o quadro. Na mão, era cortar as sobras, enquadrar e exportar em ${cfg.largura} × ${cfg.altura}, uma por uma.`,
    acao: "Ajustar as vistas", titulos: ["Vista original", "Vista pronta"],
    nota: `Na ferramenta, dá para mover o corte e girar cada foto. ${CREDITO}`,
    linhas: VISTAS.map((n) => ({ antes: foto(n, n) })),
    async preparar() {
      blobs ||= await Promise.all(VISTAS.map(baixar));
      if (!times.length) times = criarTimes();
    },
    async rodar(aoFicarPronta) {
      const res = [];
      let proxima = 0;
      await Promise.all(times.map(async (t) => {
        while (proxima < VISTAS.length) {
          const i = proxima++;
          const { dados } = await t.pedir({ tipo: "gerar", arquivo: blobs[i], nome: VISTAS[i], modo: "vistas", cfg });
          res[i] = { depois: [new Blob([dados], { type: "image/jpeg" })], notas: ["ocupa o quadro inteiro", `${cfg.largura} × ${cfg.altura} px`] };
          aoFicarPronta(i, res[i]);
        }
      }));
      return res;
    },
    resumo: (r) => `${r.length} vistas ocupando o quadro inteiro, todas no mesmo tamanho.`,
    encerrar() { times.forEach((t) => t.w.terminate()); times = []; },
  };
}

export function exemploConferencia() {
  let blobs = null;
  const conferidas = [];
  return {
    planilhas: planilhasDeCor(CONFERIR, conferidas),
    aosPoucos: true,
    manchete: `${CONFERIR.length} cores da planilha para conferir com as fotos`,
    historia: "Uma delas está errada. Na mão, era abrir foto por foto e comparar com a linha da planilha; quando a lista é grande, o erro passa.",
    acao: "Conferir as cores", titulos: ["Código e cor na planilha", "Cor que a foto mostra"],
    nota: CREDITO,
    linhas: CONFERIR.map(([n, cor]) => ({ antes: foto(n, `${n.slice(0, -6)}\nCor na planilha: ${cor}`) })),
    async preparar() { blobs ||= await Promise.all(CONFERIR.map(([n]) => baixar(n))); },
    async rodar(aoFicarPronta) {
      const res = [];
      for (let i = 0; i < CONFERIR.length; i++) {
        const mini = await abrirMini(blobs[i]), analise = analisar_cores(mini), avaliacao = avaliar_cor(CONFERIR[i][1], analise), [situacao, detalhe] = avaliacao, bate = situacao === SITUACAO_OK;
        conferidas[i] = { mini, analise, avaliacao };
        res[i] = { depois: [el("b", {}, situacao), `\n${texto_detectado({ analise })}${bate ? "" : `\n${detalhe}`}`], notas: [bate ? "cor confere" : "cor não bate com a planilha"], tipo: bate ? "feita" : "duvida" };
        aoFicarPronta(i, res[i]);
        await new Promise((ok) => setTimeout(ok));
      }
      return res;
    },
    resumo: (r) => { const d = r.filter((x) => x.tipo === "duvida").length; return `${r.length - d} cores conferidas e ${d} separada para você olhar.`; },
  };
}

export function exemploVitrine() {
  const nomes = VITRINE, codigos = [...new Set(VITRINE.map((n) => n.slice(0, -6)))];
  codigos.splice(4, 0, "MES-0345");   // um código sem foto, para mostrar o aviso
  let blobs = null;
  const miniaturas = new Map(), achadas = [];
  return {
    planilhas: {
      entrada: { arquivo: "codigos_da_vitrine.xlsx", abas: [folha("Códigos", ["Código"], codigos.map((c) => [c]), [18])] },
      saida: { arquivo: "vitrine.xlsx", abas: () => abasVitrine(codigos.map((codigo, i) => ({ codigo, linha: i + 1, fotos: achadas[i] })), [], { miniaturas }) },
    },
    aosPoucos: true,
    manchete: `${codigos.length} produtos, com as fotos misturadas numa pasta`,
    historia: "Para mostrar os produtos a alguém, é achar as fotos de cada código e colar uma a uma na planilha. A vitrine junta tudo e avisa quem está sem foto.",
    acao: "Montar a vitrine", titulos: ["Código colado", "Fotos do produto"],
    nota: `Na ferramenta, a vitrine tem filtros, tela cheia e exporta para Excel com as fotos. ${CREDITO}`,
    linhas: codigos.map((c) => ({ antes: c })),
    async preparar() { blobs ||= new Map(await Promise.all(nomes.map(async (n) => [n, await baixar(n)]))); },
    async rodar(aoFicarPronta) {
      const res = [], indice = indexar_entradas(nomes.map((n) => ({ n_pasta: 0, nome: n, caminho: n })));
      for (let i = 0; i < codigos.length; i++) {
        const fotos = fotos_do_codigo(indice, codigos[i]);
        achadas[i] = fotos;
        for (const n of fotos) if (!miniaturas.has(n)) miniaturas.set(n, await abrirMini(blobs.get(n)));
        const telas = fotos.map((n) => canvasDaFoto(miniaturas.get(n), 168));
        res[i] = fotos.length ? { depois: [el("div.ex-fotos", {}, telas)], notas: [fotos.length === 1 ? "1 foto" : `${fotos.length} fotos, na ordem`] }
          : { depois: "Nenhuma foto com esse código na pasta", notas: ["sem foto: avisado"], tipo: "duvida" };
        aoFicarPronta(i, res[i]);
        await new Promise((ok) => setTimeout(ok));
      }
      return res;
    },
    resumo: (r) => `${r.filter((x) => x.tipo !== "duvida").length} produtos com as fotos juntas e ${r.filter((x) => x.tipo === "duvida").length} sem foto.`,
  };
}

export function exemploEngordar() {
  let blobs = null;
  return {
    aosPoucos: true,
    manchete: `${ENGORDAR.length} imagens leves demais para o site aceitar`,
    historia: `O mínimo é ${MINIMO_PADRAO_KB} KB e nenhuma chega lá. Na mão, era abrir cada uma, exportar de novo e torcer para passar do limite sem mudar a foto.`,
    acao: "Engordar as imagens", titulos: ["Imagem original", "Imagem pronta"],
    nota: `Depois de engordar, a ferramenta compara os pixels: se um só mudar, ela não salva. ${CREDITO}`,
    linhas: ENGORDAR.map((n) => ({ antes: foto(n, n) })),
    async preparar() { blobs ||= await Promise.all(ENGORDAR.map((n) => baixar(n))); },
    async rodar(aoFicarPronta) {
      const res = [];
      for (let i = 0; i < ENGORDAR.length; i++) {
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
