// Aba 06 - peças usadas por várias sub-abas: leitura das pastas de fotos, trabalhadores em segundo plano
// (miniaturas e análise de cores), desenho das fotos na tela, janela "todas as fotos do produto" e os
// Excel com fotos (exportar_excel.py: Conferência de cores e Vitrine).
import { el, botao } from "../../ui/dom.js";
import { comparar } from "../../nucleo/py.js";
import { EXTENSOES_IMAGEM } from "../../nucleo/fotos.js";
import { splitext } from "../../nucleo/py.js";
import { miniatura } from "../../nucleo/pillow.js";
import { abrir_miniatura, pngDe } from "../../nucleo/miniatura.js";
import {
  analisar_cores, CORES_SITUACAO, SITUACAO_OK, SITUACAO_DIVERGE, SITUACAO_VERIFICAR, SITUACAO_SEM_FOTO,
  SITUACAO_COR_DESCONHECIDA, SITUACAO_ERRO,
} from "./logica_cores.js";

/** [fundo, texto] de cada situação na TELA (tema claro). O Excel continua com CORES_SITUACAO, igual ao programa. */
export const CORES_SITUACAO_TELA = {
  [SITUACAO_OK]: ["var(--ok-fundo)", "var(--ok)"], [SITUACAO_DIVERGE]: ["var(--erro-fundo)", "var(--erro)"],
  [SITUACAO_VERIFICAR]: ["var(--alerta-fundo)", "var(--alerta)"], [SITUACAO_SEM_FOTO]: ["var(--cabecalho)", "var(--suave)"],
  [SITUACAO_COR_DESCONHECIDA]: ["#e9e4fb", "#5a3fc0"], [SITUACAO_ERRO]: ["var(--cabecalho)", "var(--suave)"],
};
import { criarXlsx, letraColuna } from "../../nucleo/xlsx.js";
import { baixar } from "../../nucleo/zip.js";
import { limpar_celula } from "../../nucleo/texto.js";

export const basename = (c) => c.slice(c.lastIndexOf("/") + 1);

// ---------------------------------------------------------------------------
// PASTAS
// ---------------------------------------------------------------------------

/**
 * Lê as pastas escolhidas (objetos Pasta de nucleo/arquivos.js) na ordem do os.walk do Python.
 * Uma pasta repetida (ou dentro de outra da lista) não repete as fotos.
 * Retorna { entradas: [{n_pasta, nome, caminho}], arquivos: Map(caminho -> () => Promise<File>) }.
 */
export async function lerPastas(pastas, subpastas) {
  const entradas = [];
  const arquivos = new Map();
  const unicas = [];
  for (const p of pastas) {
    let rep = false;
    for (const u of unicas) if (p.handle && u.handle && await u.handle.isSameEntry(p.handle)) rep = true;
    if (!rep) unicas.push(p);
  }
  // pasta dentro de outra da lista: as fotos são as mesmas (chave canônica)
  const canon = [];
  for (let i = 0; i < unicas.length; i++) {
    canon[i] = `${i}:`;
    for (let j = 0; j < unicas.length; j++) {
      if (i === j || !unicas[i].handle || !unicas[j].handle) continue;
      const r = await unicas[j].handle.resolve(unicas[i].handle).catch(() => null);
      if (r && r.length) { canon[i] = `${j}:${r.join("/")}/`; break; }
    }
  }
  const vistos = new Set(), usados = new Map();
  for (let n = 0; n < unicas.length; n++) {
    const p = unicas[n];
    usados.set(p.nome, (usados.get(p.nome) || 0) + 1);
    const rotulo = usados.get(p.nome) > 1 ? `${p.nome} (${usados.get(p.nome)})` : p.nome;
    const adicionar = (rel, nome, obter) => {
      if (!EXTENSOES_IMAGEM.includes(splitext(nome)[1].toLowerCase())) return;
      const chave = (canon[n] + rel + nome).toLowerCase();
      if (vistos.has(chave)) return;
      vistos.add(chave);
      const caminho = `${rotulo}/${rel}${nome}`;
      arquivos.set(caminho, obter);
      entradas.push({ n_pasta: n, nome, caminho });
    };
    if (p.handle) {
      const andar = async (dir, rel) => {
        const filhos = [];
        for await (const [nome, h] of dir.entries()) filhos.push([nome, h]);
        filhos.sort((a, b) => comparar(a[0], b[0]));
        for (const [nome, h] of filhos) if (h.kind === "file") adicionar(rel, nome, () => h.getFile());
        if (subpastas) for (const [nome, h] of filhos) if (h.kind === "directory") await andar(h, rel + nome + "/");
      };
      await andar(p.handle, "");
    } else {
      for (const f of p.arquivos) {
        const partes = (f.webkitRelativePath || f.name).split("/");
        if (!subpastas && partes.length > 2) continue;
        adicionar(partes.slice(1, -1).map((x) => x + "/").join(""), f.name, async () => f);
      }
    }
  }
  return { entradas, arquivos };
}

// ---------------------------------------------------------------------------
// TRABALHADORES (miniaturas e cores em segundo plano)
// ---------------------------------------------------------------------------

class Trabalhadores {
  constructor() {
    this.fila = [];
    this.livres = [];
    this.todos = [];
    this.pendentes = new Map();
    this.id = 0;
    this.semWorker = false;
    const n = Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 4) - 1));
    try {
      for (let i = 0; i < n; i++) {
        const w = new Worker(new URL("./trabalhador.js", import.meta.url), { type: "module" });
        w.onmessage = (e) => this._chegou(w, e.data);
        w.onerror = () => { this.semWorker = true; };
        this.todos.push(w);
        this.livres.push(w);
      }
    } catch {
      this.semWorker = true;
    }
  }
  /** Abre a miniatura (e analisa as cores) de um arquivo. Promise de {mini, analise}. */
  pedir(arquivo, tamanho, analisar) {
    return new Promise((resolver, rejeitar) => {
      this.fila.push({ id: ++this.id, arquivo, tamanho, analisar, resolver, rejeitar });
      this._andar();
    });
  }
  /** Descarta o que ainda não começou (nova conferência, aba fechada...). */
  cancelar() {
    for (const t of this.fila) t.rejeitar(new Error("cancelado"));
    this.fila = [];
  }
  _andar() {
    while (this.fila.length) {
      if (this.semWorker) { this._noPrincipal(this.fila.shift()); continue; }
      const w = this.livres.pop();
      if (!w) return;
      const t = this.fila.shift();
      this.pendentes.set(w, t);
      w.postMessage({ id: t.id, arquivo: t.arquivo, tamanho: t.tamanho, analisar: t.analisar });
    }
  }
  _chegou(w, r) {
    const t = this.pendentes.get(w);
    this.pendentes.delete(w);
    this.livres.push(w);
    if (t) {
      if (r.erro) t.rejeitar(new Error(r.erro));
      else t.resolver({ mini: r.mini, analise: r.analise });
    }
    this._andar();
  }
  async _noPrincipal(t) {
    try {
      const dados = new Uint8Array(await t.arquivo.arrayBuffer());
      const mini = await abrir_miniatura(dados, t.tamanho);
      t.resolver({ mini, analise: t.analisar ? analisar_cores(mini) : null });
    } catch (e) { t.rejeitar(e); }
  }
  fechar() {
    this.cancelar();
    for (const w of this.todos) w.terminate();
    if (unicos === this) unicos = null;   // a próxima vez que a aba abrir cria trabalhadores novos
  }
}

let unicos = null;
export function trabalhadores() {
  if (!unicos) unicos = new Trabalhadores();
  return unicos;
}

// ---------------------------------------------------------------------------
// FOTOS NA TELA
// ---------------------------------------------------------------------------

/** Canvas tamanho x tamanho com a miniatura reduzida (como _foto_tk do Python), centralizada. */
export function canvasDaFoto(mini, tamanho, apagada = false) {
  let img = miniatura(mini, [tamanho, tamanho]);
  const c = el("canvas", { width: tamanho, height: tamanho, style: { width: tamanho + "px", height: tamanho + "px" } });
  const ctx = c.getContext("2d");
  const dados = ctx.createImageData(img.largura, img.altura);
  for (let i = 0, n = img.largura * img.altura; i < n; i++) {
    let r = img.px[i * 3], g = img.px[i * 3 + 1], b = img.px[i * 3 + 2];
    if (apagada) {
      // Image.blend(cinza, (10,15,25), 0.65)
      const l = Math.floor((r * 19595 + g * 38470 + b * 7471 + 0x8000) / 65536);
      r = Math.round(l * 0.35 + 10 * 0.65); g = Math.round(l * 0.35 + 15 * 0.65); b = Math.round(l * 0.35 + 25 * 0.65);
    }
    dados.data[i * 4] = r; dados.data[i * 4 + 1] = g; dados.data[i * 4 + 2] = b; dados.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(dados, Math.floor((tamanho - img.largura) / 2), Math.floor((tamanho - img.altura) / 2));
  return c;
}

/** "Bege 61%, Branco 20%" — até 3 cores com 8% ou mais (_texto_detectado). */
export function texto_detectado(item) {
  if (!item.analise) return "";
  return item.analise.cores.slice(0, 3).filter((c) => c.pct >= 8).map((c) => `${c.nome} ${c.pct}%`).join(", ");
}

/** Janela com todas as fotos do produto, maiores, na ordem _1, _2, _3... (_abrir_fotos). */
export function abrirFotos(item, arquivos) {
  if (!item.fotos.length) return;
  let texto = `${item.fotos.length} foto(s), na ordem do nome (_1, _2, _3…)`;
  if (item.cor) texto += `    ·    Cor na planilha: ${item.cor}`;
  if (item.situacao) texto += `    ·    ${item.situacao}: ${item.explicacao}`;
  const faixa = el("div", { style: { display: "flex", gap: "12px", overflowX: "auto", paddingBottom: "8px" } });
  const fechar = () => { fundo.remove(); document.removeEventListener("keydown", tecla, true); };
  const tecla = (e) => { if (e.key === "Escape") { e.preventDefault(); fechar(); } };
  const fundo = el("div.fundo-dialogo", { onclick: (e) => { if (e.target === fundo) fechar(); } },
    el("div.dialogo", { style: { maxWidth: "92vw", width: "1040px" } },
      el("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" } },
        el("h3", { style: { margin: 0 } }, item.codigo + (item.cor ? ` - ${item.cor}` : "")), botao("✕  Fechar (Esc)", fechar)),
      el("div.sub", { style: { margin: "6px 0 10px" } }, texto), faixa));
  document.addEventListener("keydown", tecla, true);
  document.body.append(fundo);
  const pool = trabalhadores();
  item.fotos.forEach((caminho, k) => {
    const lugar = el("div", { style: { width: "320px", height: "320px", display: "grid", placeItems: "center", background: "var(--campo)", border: "1px solid var(--borda-forte)" } }, "Carregando…");
    faixa.append(el("div", { style: { flex: "none", textAlign: "center" } }, lugar,
      el("div.sub", { style: { marginTop: "4px" } }, `${k + 1}ª  ·  ${basename(caminho)}`)));
    const obter = arquivos.get(caminho);
    (async () => {
      try {
        const { mini } = await pool.pedir(await obter(), 320, false);
        lugar.replaceChildren(canvasDaFoto(mini, 320));
      } catch (e) {
        if (e.message !== "cancelado") lugar.textContent = `Erro ao abrir:\n${e.message}`;
      }
    })();
  });
}

// ---------------------------------------------------------------------------
// CAMPOS EXTRAS (vitrine)
// ---------------------------------------------------------------------------

/** [[nome, valor]] dos campos extras para a linha deste item (_extras_do_item). */
export function extras_do_item(item, campos) {
  return campos.map(([nome, linhas]) => {
    const i = item.linha - 1;
    return [nome, i < linhas.length ? limpar_celula(linhas[i]) : ""];
  });
}

// ---------------------------------------------------------------------------
// EXCEL COM FOTOS
// ---------------------------------------------------------------------------

const FINO = "D0D5DD";
const CAB = { negrito: true, cor: "FFFFFF", fundo: "1F2A44", h: "center", v: "center", borda: FINO };
const CEL = { v: "center", quebra: true, borda: FINO };
const LADO_FOTO = 120;
export const MAX_FOTOS_EXCEL = 15;

async function fotoNaCelula(mini, col, linha) {
  const img = miniatura(mini, [LADO_FOTO, LADO_FOTO]);
  const dx = Math.floor((LADO_FOTO - img.largura) / 2), dy = Math.floor((LADO_FOTO - img.altura) / 2);
  return { png: await pngDe(img), col, linha, x: 6 + dx, y: 6 + dy, largura: img.largura, altura: img.altura };
}

/** Miniatura (220) de uma foto, do cache ou abrindo agora. */
async function miniDe(caminho, miniaturas, arquivos) {
  let mini = miniaturas.get(caminho);
  if (!mini) {
    ({ mini } = await trabalhadores().pedir(await arquivos.get(caminho)(), 220, false));
    miniaturas.set(caminho, mini);
  }
  return mini;
}

/** Excel da Conferência automática (_gerar_excel). */
export async function excelConferencia(itens, opcoes) {
  baixar(await criarXlsx(await abasConferencia(itens, opcoes)), "conferencia_de_cores.xlsx");
}

/** O conteúdo desse Excel, no formato de criarXlsx (o exemplo mostra a mesma planilha na tela). */
export async function abasConferencia(itens, { miniaturas, arquivos, progresso }) {
  const cabecalho = ["Foto", "Código", "Cor na planilha", "Cor na foto", "Situação", "Observação", "Qtd. fotos", "Arquivo da foto"];
  const linhas = [cabecalho.map((v) => ({ v, e: CAB }))];
  const alturas = { 1: 22 };
  const imagens = [];
  for (let n = 0; n < itens.length; n++) {
    const item = itens[n], linha = n + 2;
    const sit = CORES_SITUACAO[item.situacao];
    const valores = ["", item.codigo, item.cor, texto_detectado(item), item.situacao, item.explicacao,
      item.fotos.length, item.fotos.length ? basename(item.fotos[0]) : ""];
    const celulas = valores.map((v) => ({ v, e: CEL }));
    celulas[1] = { v: item.codigo, e: { ...CEL, formato: "@" } };
    if (sit) celulas[4] = { v: item.situacao, e: { ...CEL, fundo: sit[0].slice(1), negrito: true, cor: sit[1].slice(1), h: "center" } };
    alturas[linha] = 100;
    if (item.fotos.length) {
      try { imagens.push(await fotoNaCelula(await miniDe(item.fotos[0], miniaturas, arquivos), 0, linha - 1)); }
      catch { celulas[0] = { v: "(erro na foto)", e: CEL }; }
    }
    linhas.push(celulas);
    if (n % 10 === 0) progresso?.(`Gerando Excel ${n + 1}/${itens.length}…`);
  }
  return [{ nome: "Conferência de cores", linhas, alturas, imagens,
    larguras: [19, 18, 20, 28, 16, 50, 10, 34], congelar: "B2",
    filtro: `A1:${letraColuna(cabecalho.length)}${itens.length + 1}` }];
}

/** Excel da Vitrine: uma linha por código e todas as fotos, cada uma na sua coluna (_gerar_excel_vitrine). */
export async function excelVitrine(itens, campos, opcoes) {
  baixar(await criarXlsx(await abasVitrine(itens, campos, opcoes)), "vitrine.xlsx");
}

export async function abasVitrine(itens, campos, { miniaturas, arquivos, progresso }) {
  const nomesExtras = campos.map(([nome]) => nome);
  const comCores = itens.some((it) => it.cor || it.situacao);
  const qtdFotos = Math.min(MAX_FOTOS_EXCEL, Math.max(...itens.map((it) => it.fotos.length), 1));
  let cabecalho = ["Código", ...nomesExtras];
  if (comCores) cabecalho.push("Cor na planilha", "Cor na foto", "Situação");
  cabecalho.push("Qtd. fotos");
  const colFoto1 = cabecalho.length + 1;
  for (let n = 1; n <= qtdFotos; n++) cabecalho.push(`Foto ${n}`);
  cabecalho.push("Arquivos (na ordem)");
  const larguras = cabecalho.map((_, i) => {
    const n = i + 1;
    if (colFoto1 <= n && n < colFoto1 + qtdFotos) return 19;
    if (n === cabecalho.length) return 60;
    if (n === 1) return 22;
    return 16;
  });
  const linhas = [cabecalho.map((v) => ({ v, e: CAB }))];
  const alturas = { 1: 22 };
  const imagens = [];
  for (let n = 0; n < itens.length; n++) {
    const item = itens[n], linha = n + 2;
    let valores = [item.codigo, ...extras_do_item(item, campos).map(([, v]) => v)];
    if (comCores) valores.push(item.cor || "", texto_detectado(item), item.situacao || "");
    valores.push(item.fotos.length, ...new Array(qtdFotos).fill(""));
    valores.push(item.fotos.map(basename).join(" | ") || "SEM FOTO");
    const celulas = valores.map((v) => ({ v, e: CEL }));
    celulas[0] = { v: item.codigo, e: { ...CEL, formato: "@", negrito: true } };
    alturas[linha] = 100;
    for (let k = 0; k < Math.min(item.fotos.length, qtdFotos); k++) {
      const coluna = colFoto1 - 1 + k;
      try { imagens.push(await fotoNaCelula(await miniDe(item.fotos[k], miniaturas, arquivos), coluna, linha - 1)); }
      catch { celulas[coluna] = { v: "(erro na foto)", e: CEL }; }
    }
    linhas.push(celulas);
    if (n % 5 === 0) progresso?.(`Gerando Excel ${n + 1}/${itens.length}…`);
  }
  return [{ nome: "Vitrine", linhas, alturas, imagens, larguras, congelar: "B2",
    filtro: `A1:${letraColuna(cabecalho.length)}${itens.length + 1}` }];
}
