// html.unescape() do Python, com as mesmas regras do HTML5 (inclusive entidades sem ";").
import { HTML5, INVALIDOS, PONTOS_INVALIDOS } from "./entidades_html.js";

const RE_REF = /&(#[0-9]+;?|#[xX][0-9a-fA-F]+;?|[^\t\n\f <&#;]{1,32};?)/gu;

function trocar(_m, s) {
  if (s[0] === "#") {
    const num = (s[1] === "x" || s[1] === "X")
      ? parseInt(s.slice(2).replace(/;+$/, ""), 16)
      : parseInt(s.slice(1).replace(/;+$/, ""), 10);
    if (Object.prototype.hasOwnProperty.call(INVALIDOS, String(num))) return INVALIDOS[String(num)];
    if ((num >= 0xd800 && num <= 0xdfff) || num > 0x10ffff || !Number.isFinite(num)) return "�";
    if (PONTOS_INVALIDOS.has(num)) return "";
    return String.fromCodePoint(num);
  }
  if (Object.prototype.hasOwnProperty.call(HTML5, s)) return HTML5[s];
  const cps = Array.from(s);
  for (let x = cps.length - 1; x > 1; x--) {
    const prefixo = cps.slice(0, x).join("");
    if (Object.prototype.hasOwnProperty.call(HTML5, prefixo)) return HTML5[prefixo] + cps.slice(x).join("");
  }
  return "&" + s;
}

export function unescape(s) {
  if (!s.includes("&")) return s;
  return s.replace(RE_REF, trocar);
}
