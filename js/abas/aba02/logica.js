// Aba 02 - Concat de Descrições: correção inteligente das descrições
// (tradução fiel de abas/aba_02_concat_descricoes/logica.py; ver lá a explicação de cada passo).
import { S, NS, W, D, strip, rstrip, lstrip, islower, isdigit, primeiroCaractere, upper } from "../../nucleo/py.js";
import { INVISIVEIS, limpar_celula } from "../../nucleo/texto.js";
import { proteger_do_excel } from "../../nucleo/excel.js";
import { unescape } from "../../nucleo/html_unescape.js";

export const SEPARADOR = ";<br> - ";

export const SIMBOLOS_TOPICO = "•●▪■□◦‣⁃∙○◆◇►▶▸▹➢➣➤➔→✓✔☑✅✗✘❖❯»";

const MARCADOR = `^${S}*(?:` +
  `[${SIMBOLOS_TOPICO}*>#·]+${S}*` +
  `|[-=]+(?=${S})${S}*` +
  `|\\(?${D}{1,2}[.)º°](?=${S})${S}*` +
  `|\\(?[a-zA-Z]\\)(?=${S})${S}*` +
  `)`;
export const MARCADOR_INICIO = new RegExp(MARCADOR, "u");

export const ABREVIACOES = new Set(["aprox", "ex", "obs", "sr", "sra", "srta", "dr", "dra", "prof", "nº", "n°",
  "núm", "num", "pág", "pag", "tel", "av", "cód", "cod", "ref", "máx", "max",
  "mín", "min", "etc", "p.ex", "ltda", "cia", "vol", "pç", "pçs", "unid"]);

export const SIMBOLOS_MANTIDOS = "°®©™";

export const TROCAS = [
  ["“", '"'], ["”", '"'], ["„", '"'], ["‟", '"'], ["«", '"'], ["″", '"'],
  ["‘", "'"], ["’", "'"], ["‚", "'"], ["‛", "'"], ["′", "'"], ["´", "'"], ["`", "'"],
  ["–", "-"], ["—", "-"], ["‒", "-"], ["―", "-"], ["‐", "-"], ["‑", "-"], ["−", "-"],
  ["…", "..."], ["\t", " "],
];

const RE_CONTROLE = /^[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Cs}]$/u;
const RE_SO = /^\p{So}$/u;
const RE_MN = /^\p{Mn}$/u;

function _remover_simbolos_estranhos(texto) {
  let saida = "";
  for (const c of texto) {
    if (c === "\n") { saida += c; continue; }
    if (RE_CONTROLE.test(c)) continue;
    if (RE_SO.test(c) && !SIMBOLOS_MANTIDOS.includes(c)) continue;
    if (RE_MN.test(c) && "︎️⃣".includes(c)) continue;
    saida += c;
  }
  return saida;
}

const re = (p, f = "u") => new RegExp(p, f);
const R = {
  espacos: re(`${S}+`, "gu"),
  antesPont: re(`${S}+([,;:!?.)\\]%])`, "gu"),
  depoisAbre: re(`([(\\[])${S}+`, "gu"),
  virgula: re(`([,;])(?=[^${S.slice(1, -1)}\\p{Nd}])`, "gu"),
  doisPontos: re(`:(?=[^${S.slice(1, -1)}\\p{Nd}/])`, "gu"),
  repetida: /([,;:])\1+/gu,
  pontFinal: re(`[,;:]+${S}*([.!?])`, "gu"),
  reticencias: /\.{2,}/gu,
  inicio: re(`^[${S.slice(1, -1)},;:.]+`, "u"),
  fim: re(`[${S.slice(1, -1)}.,;:\\-]+$`, "u"),
};

export function _limpar_item(item, maiuscula = true) {
  let anterior = null;
  while (anterior !== item) {
    anterior = item;
    item = item.replace(MARCADOR_INICIO, "");
  }
  item = strip(item.replace(R.espacos, " "));
  item = item.replace(R.antesPont, "$1");
  item = item.replace(R.depoisAbre, "$1");
  item = item.replace(R.virgula, "$1 ");
  item = item.replace(R.doisPontos, ": ");
  item = item.replace(R.repetida, "$1");
  item = item.replace(R.pontFinal, "$1");
  item = item.replace(R.reticencias, ".");
  item = item.replace(R.inicio, "");
  item = item.replace(R.fim, "");
  if (item.startsWith('"') && item.endsWith('"') && item.split('"').length - 1 === 2) {
    item = strip(item.slice(1, -1));
  }
  if (maiuscula && item) {
    const c = primeiroCaractere(item);
    if (islower(c)) item = upper(c) + item.slice(c.length);
  }
  return item;
}

const RE_FIM_FRASE = re(`[.!?]+(?=${S}+${NS})`, "gu");
const RE_ULTIMA = re(`(${NS}+)$`, "u");

export function _dividir_frases(bloco) {
  const partes = [];
  let inicio = 0;
  for (const m of bloco.matchAll(RE_FIM_FRASE)) {
    const antes = bloco.slice(inicio, m.index);
    const ultima = antes.match(RE_ULTIMA);
    const palavra = ultima ? lstrip(ultima[1].toLowerCase(), "(\"'") : "";
    const depois = lstrip(bloco.slice(m.index + m[0].length));
    if (ABREVIACOES.has(palavra) && depois) {
      const c = primeiroCaractere(depois);
      if (islower(c) || isdigit(c)) continue;
    }
    partes.push(bloco.slice(inicio, m.index + m[0].length));
    inicio = m.index + m[0].length;
  }
  partes.push(bloco.slice(inicio));
  return partes;
}

// (?i) do Python também casa "i" com İ e ı; o "i" do JS não, por isso a classe explícita.
const RE_TAGS_QUEBRA = re(`<${S}*br${S}*/?${S}*>|<${S}*/?${S}*(?:p|l[i\u0130\u0131]|d[i\u0130\u0131]v|ul|ol|h${D})(?!${W})[^>]*>`, "giu");
const RE_OUTRAS_TAGS = /<[^<>\n]{1,200}>/gu;
const RE_SIMBOLOS = re(`[${SIMBOLOS_TOPICO}]`, "gu");
const RE_ESPACOS_MENOS_QUEBRA = new RegExp(`[${S.slice(1, -1).replace("\\n", "")}]+`, "gu");
const RE_FIM_PONTUADO = /[.!?;]$/u;
const RE_TEM_PALAVRA = re(W, "u");

export function itens_descricao(texto) {
  if (!texto || !strip(texto)) return [];
  let t = unescape(texto);
  t = t.replaceAll("\r\n", "\n").replaceAll("\r", "\n");
  t = t.replace(RE_TAGS_QUEBRA, "\n\x00");
  t = t.replace(RE_OUTRAS_TAGS, " ");
  for (const [velho, novo] of TROCAS) t = t.replaceAll(velho, novo);
  for (const c of INVISIVEIS) t = t.replaceAll(c, "");
  t = t.replace(RE_SIMBOLOS, "\n\x00");
  t = _remover_simbolos_estranhos(t.replaceAll("\x00", "\x01"));
  t = t.replace(RE_ESPACOS_MENOS_QUEBRA, " ");   // [^\S\n\x01]+ do Python

  const blocos = [];
  let forcarNovo = true;
  for (let linha of t.split("\n")) {
    const forcado = linha.includes("\x01");
    linha = strip(linha.replaceAll("\x01", ""));
    if (!linha) { forcarNovo = true; continue; }
    const temMarcador = MARCADOR_INICIO.test(linha);
    if (blocos.length && !(forcado || forcarNovo || temMarcador)) {
      const anterior = rstrip(blocos[blocos.length - 1]);
      const continua = anterior.endsWith(":") ||
        (!RE_FIM_PONTUADO.test(anterior) && islower(primeiroCaractere(linha)));
      if (continua) { blocos[blocos.length - 1] = anterior + " " + linha; continue; }
    }
    blocos.push(linha);
    forcarNovo = false;
  }

  const itens = [];
  for (let bloco of blocos) {
    bloco = bloco.replace(MARCADOR_INICIO, "");
    for (const frase of _dividir_frases(bloco)) {
      for (const pedaco of frase.split(";")) {
        const item = _limpar_item(pedaco);
        if (item && RE_TEM_PALAVRA.test(item)) itens.push(item);
      }
    }
  }
  return itens;
}

export function formatar_descricao(texto) {
  const itens = itens_descricao(texto);
  if (!itens.length) return "";
  let t = itens.join(SEPARADOR);
  if (!(t.endsWith("!") || t.endsWith("?"))) t += ".";
  return t;
}

export function concat_descricoes(descricao, colunas, traco_inicio = true) {
  const desc = formatar_descricao(descricao);
  const inicio = traco_inicio ? " - " : "";
  let total = 0;
  for (const c of colunas) if (c.length > total) total = c.length;
  if (total === 0) return desc ? [proteger_do_excel(inicio + desc)] : [];

  const saida = [];
  for (let i = 0; i < total; i++) {
    const valores = colunas.map((c) =>
      (i < c.length ? _limpar_item(strip(limpar_celula(c[i]), '"'), false) : ""));
    if (!valores.some((v) => v)) { saida.push(""); continue; }
    let linha = inicio;
    for (const v of valores) if (v) linha += v + SEPARADOR;
    linha += desc;
    saida.push(proteger_do_excel(linha));
  }
  return saida;
}
