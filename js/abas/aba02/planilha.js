// Aba 02 - Concat de Descrições pela planilha: a mesma regra da aba (logica.js), linha por linha de um Excel.
import { strip } from "../../nucleo/py.js";
import { textoDaCelula } from "../../nucleo/ler_xlsx.js";
import { concat_descricoes, SEPARADOR } from "./logica.js";

export const COLUNA_PRONTA = "Descrição pronta";
const RE_DESCRICAO = /descri/i, RE_PRONTA = /pronta|ajustada|corrigida/i;
const TITULOS_ATE = 10;
const texto = (linha, k) => strip(textoDaCelula(linha?.[k]));

/** Acha onde está o título e qual é a coluna das descrições: {titulo: linha ou -1, coluna}. Sem o nome "Descrição", vale a de textos mais longos. */
export function reconhecer(linhas) {
  for (let l = 0; l < Math.min(linhas.length, TITULOS_ATE); l++) {
    const achadas = linhas[l].map((_, k) => k).filter((k) => { const t = texto(linhas[l], k); return t.length <= 60 && !/[\n;•]/.test(t) && RE_DESCRICAO.test(t) && !RE_PRONTA.test(t); });
    if (achadas.length) return { titulo: l, coluna: maisLonga(linhas.slice(l + 1), achadas) };
  }
  const colunas = Array.from({ length: Math.max(0, ...linhas.map((l) => l.length)) }, (_, k) => k);
  const coluna = maisLonga(linhas, colunas), primeira = linhas.findIndex((l) => l.some((v) => v !== null && v !== undefined));
  // a primeira linha só é título se for curta perto dos textos de baixo
  const media = tamanho(linhas.slice(primeira + 1), coluna), t = texto(linhas[primeira], coluna);
  return { titulo: t && t.length < 40 && media > 2 * t.length ? primeira : -1, coluna };
}
function tamanho(linhas, k) {
  const cheias = linhas.map((l) => texto(l, k).length).filter(Boolean);
  return cheias.length ? cheias.reduce((a, b) => a + b, 0) / cheias.length : 0;
}
const maisLonga = (linhas, colunas) => colunas.reduce((m, k) => (tamanho(linhas, k) > tamanho(linhas, m) ? k : m), colunas[0] ?? 0);

/** Uma linha da planilha: os valores entram antes da descrição, como os campos 1 a 7 da tela. */
export function ajustar_linha(descricao, valores, traco = true) {
  const cheios = valores.filter((v) => strip(v));
  let [saida = ""] = concat_descricoes(descricao, cheios.map((v) => [v]), traco);
  if (saida.endsWith(SEPARADOR)) saida = saida.slice(0, -SEPARADOR.length) + ".";   // linha com valores e sem descrição
  return saida;
}

/** {saidas: uma por linha da planilha ("" onde não há), prontas, iguais, vazias: [linhas sem descrição, a partir de 1]} */
export function ajustar_planilha(linhas, { titulo, coluna, antes = [], traco = true }) {
  const saidas = linhas.map(() => ""), vazias = [];
  let prontas = 0, iguais = 0;
  for (let l = titulo + 1; l < linhas.length; l++) {
    const desc = textoDaCelula(linhas[l][coluna]);
    if (!linhas[l].some((v) => strip(textoDaCelula(v)))) continue;   // linha toda em branco
    if (!strip(desc)) vazias.push(l + 1);
    saidas[l] = ajustar_linha(desc, antes.map((k) => textoDaCelula(linhas[l][k])), traco);
    if (!saidas[l]) continue;
    prontas++;
    if (strip(saidas[l]) === strip(desc)) iguais++;
  }
  return { saidas, prontas, iguais, vazias };
}

/** O título da coluna nova, sem repetir um que já existe na planilha. */
export function titulo_livre(linha = []) {
  const usados = new Set(linha.map((v) => textoDaCelula(v).toLowerCase()));
  let t = COLUNA_PRONTA;
  for (let n = 2; usados.has(t.toLowerCase()); n++) t = `${COLUNA_PRONTA} (${n})`;
  return t;
}
