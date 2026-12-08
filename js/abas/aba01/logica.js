// Aba 01 - Concat de Tamanhos: regras que montam o texto das medidas
// (tradução fiel de abas/aba_01_concat_tamanhos/logica.py).
import { strip, rstrip as rstripPy, D, S } from "../../nucleo/py.js";
import { proteger_do_excel } from "../../nucleo/excel.js";

export const SEPARADOR_MEDIDAS = " <br> ";
export const MAX_MEDIDAS = 10;

export function modo1_concat(colunas, rotulos, unidade) {
  let total = 0;
  for (const c of colunas) if (c.length > total) total = c.length;
  const saida = [];
  for (let i = 0; i < total; i++) {
    const valores = colunas.map((c) => (i < c.length ? strip(strip(c[i]), '"') : ""));
    if (!valores.some((v) => v)) { saida.push(""); continue; }
    const partes = [];
    const n = Math.min(rotulos.length, valores.length);   // zip() do Python
    for (let k = 0; k < n; k++) {
      if (!strip(rotulos[k])) continue;
      partes.push(rstripPy(`- ${rotulos[k]}: ${valores[k]} ${unidade}`));
    }
    saida.push(proteger_do_excel(partes.join(SEPARADOR_MEDIDAS)));
  }
  return saida;
}

const RE_BR = new RegExp(`;?${S}*<br${S}*/?>${S}*`, "giu");
const RE_NUM = new RegExp(`-?${D}+(?:[.,]${D}+)?`, "u");

export function modo2_filter(linhas, letras, unidade) {
  const saida = [];
  let erros = 0;
  for (const linha of linhas) {
    if (!strip(linha)) { saida.push(""); continue; }
    const texto = strip(strip(linha), '"');
    const partes = texto.split(RE_BR).filter((p) => strip(p));
    const numeros = partes.map((p) => {
      const i = p.indexOf(":");
      const valor = i >= 0 ? p.slice(i + 1) : p;
      const m = valor.match(RE_NUM);
      return m ? m[0] : "";
    });
    if (numeros.length < letras.length || numeros.slice(0, letras.length).some((x) => !x)) {
      saida.push("#ERRO"); erros += 1; continue;
    }
    const blocos = letras.map((l, k) => `${l} ${numeros[k]}`);
    saida.push(strip(blocos.join(" X ") + " " + unidade));
  }
  return [saida, erros];
}
