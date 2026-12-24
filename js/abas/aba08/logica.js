// Aba 08 - Contabilizador: datas, lançamentos e as somas das tabelas
// (tradução fiel de abas/aba_08_contabilizador/logica.py e diario_logica.py).
// Datas são textos "AAAA-MM-DD" (como no JSON do Python); as contas usam UTC para não sofrer com fuso.
import { strip, comparar } from "../../nucleo/py.js";

export const DIAS_SEMANA = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];
export const DIAS_CURTOS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
export const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro",
  "Outubro", "Novembro", "Dezembro"];

const DIA_MS = 86400000;
export const paraData = (iso) => { const [a, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(a, m - 1, d)); };
export const paraIso = (dt) => dt.toISOString().slice(0, 10);
export const somarDias = (iso, n) => paraIso(new Date(paraData(iso).getTime() + n * DIA_MS));
/** weekday() do Python: segunda = 0 ... domingo = 6. */
export const diaDaSemana = (iso) => (paraData(iso).getUTCDay() + 6) % 7;
export const hojeIso = () => { const d = new Date(); return paraIso(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))); };
/** "%d/%m" e "%d/%m/%Y". */
export const ddmm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
export const ddmmaaaa = (iso) => `${ddmm(iso)}/${iso.slice(0, 4)}`;

export const segunda_da_semana = (iso) => somarDias(iso, -diaDaSemana(iso));
export const dias_uteis_da_semana = (iso) => { const s = segunda_da_semana(iso); return [0, 1, 2, 3, 4].map((n) => somarDias(s, n)); };

/** isocalendar(): [ano ISO, semana ISO]. */
export function numero_semana(iso) {
  const quinta = somarDias(iso, 3 - diaDaSemana(iso));   // a quinta-feira da mesma semana define o ano
  const ano = Number(quinta.slice(0, 4));
  const semana = Math.floor((paraData(quinta) - Date.UTC(ano, 0, 1)) / DIA_MS / 7) + 1;
  return [ano, semana];
}

export function texto_semana(iso) {
  const d = dias_uteis_da_semana(iso);
  return `Semana ${numero_semana(iso)[1]} (${ddmm(d[0])} a ${ddmm(d[4])})`;
}

export function somar(lancamentos) {
  const skus = lancamentos.reduce((s, l) => s + l.skus, 0);
  const fichas = new Set(lancamentos.map((l) => strip(l.ficha)).filter((f) => f).map((f) => f.toLowerCase())).size;
  return [skus, fichas, lancamentos.length];
}

export function tabela_semana(lancamentos, iso) {
  const dias = dias_uteis_da_semana(iso);
  const indice = new Map(dias.map((d, n) => [d, n]));
  const porCategoria = new Map();
  for (const l of lancamentos) {
    const n = indice.get(l.data);
    if (n === undefined) continue;
    if (!porCategoria.has(l.categoria)) porCategoria.set(l.categoria, [0, 0, 0, 0, 0]);
    porCategoria.get(l.categoria)[n] += l.skus;
  }
  const linhas = [...porCategoria.entries()].map(([cat, v]) => [cat, v, v.reduce((a, b) => a + b, 0)])
    .sort((a, b) => (b[2] - a[2]) || comparar(a[0].toLowerCase(), b[0].toLowerCase()));
  const totais = [0, 1, 2, 3, 4].map((n) => linhas.reduce((s, [, v]) => s + v[n], 0));
  return [dias, linhas, totais];
}

export function resumo_semanas(lancamentos) {
  const semanas = new Map();
  for (const l of lancamentos) {
    const seg = segunda_da_semana(l.data);
    if (!semanas.has(seg)) semanas.set(seg, []);
    semanas.get(seg).push(l);
  }
  const saida = [];
  for (const [seg, itens] of semanas) {
    const [skus, fichas] = somar(itens);
    saida.push([seg, new Set(itens.map((l) => l.data)).size, fichas, skus]);
  }
  return saida.sort((a, b) => comparar(b[0], a[0]));
}

export function resumo_categorias(lancamentos) {
  const grupos = new Map();
  for (const l of lancamentos) {
    if (!grupos.has(l.categoria)) grupos.set(l.categoria, []);
    grupos.get(l.categoria).push(l);
  }
  return [...grupos.entries()].map(([cat, itens]) => [cat, somar(itens)[1], somar(itens)[0]])
    .sort((a, b) => (b[2] - a[2]) || comparar(a[0].toLowerCase(), b[0].toLowerCase()));
}

// ---------------- diário de bordo (sem tela) ----------------
/** str.splitlines() do Python. */
export function splitlines(texto) {
  const partes = texto.split(new RegExp("\\r\\n|[\\n\\r\\v\\f\\x1c\\x1d\\x1e\\x85\\u2028\\u2029]", "u"));
  if (partes.length && partes[partes.length - 1] === "") partes.pop();
  return partes;
}
export const tarefas_pendentes_texto = (texto) =>
  splitlines(texto).filter((l) => strip(l).startsWith("☐")).map((l) => strip(strip(l).slice(1)));
export const texto_do_diario = (registro) => (registro.segmentos || []).map((s) => s[0]).join("");
export function pendencias_do_diario(dias) {
  const saida = {};
  for (const [chave, registro] of Object.entries(dias)) {
    const tarefas = tarefas_pendentes_texto(texto_do_diario(registro));
    if (tarefas.length) saida[chave] = tarefas;
  }
  return saida;
}

// ---------------- guardar no navegador (mesmo JSON do programa) ----------------
const LS_CONTABIL = "westsup.contabilizador", LS_DIARIO = "westsup.diario_de_bordo";
const ler = (chave, padrao) => { try { const t = localStorage.getItem(chave); return t ? JSON.parse(t) : padrao; } catch { return padrao; } };
export const carregar_contabil = () => ler(LS_CONTABIL, {}).lancamentos || [];
export const salvar_contabil = (lancamentos) => localStorage.setItem(LS_CONTABIL, JSON.stringify({ versao: 1, lancamentos }, null, 1));
export const carregar_diario = () => ler(LS_DIARIO, {}).dias || {};
export const salvar_diario = (dias) => {
  localStorage.setItem(LS_DIARIO, JSON.stringify({ versao: 1, dias }, null, 1));
  globalThis.dispatchEvent?.(new Event("westsup:diario"));   // o <<DiarioSalvo>> do programa: atualiza o selo do menu
};
