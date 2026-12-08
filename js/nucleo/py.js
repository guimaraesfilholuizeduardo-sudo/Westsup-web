// Comportamentos do Python que o JavaScript faz diferente, reproduzidos aqui para que os
// resultados do site sejam IGUAIS aos do WESTSUP em Python.
//
// Diferenças tratadas:
//   - str.strip()/lstrip()/rstrip() sem argumento tiram os "espaços" do Python (str.isspace),
//     que não são os mesmos do trim() do JS (o JS tira U+FEFF e não tira U+001C..U+001F/U+0085).
//   - \s, \S, \w e \d das regex do Python (Unicode) -> classes equivalentes para regex JS com flag "u".
//   - str.islower(), str.isdigit() de um caractere.
//   - Strings do Python contam caracteres (code points); as do JS contam unidades UTF-16.
//     Por isso as funções que precisam de "1º caractere" usam primeiroCaractere().

// Espaços do Python (str.isspace == \s do re): conferido caractere a caractere contra o Python 3.13.
export const ESPACOS = "\\t\\n\\v\\f\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";
export const S = `[${ESPACOS}]`;      // \s do Python
export const NS = `[^${ESPACOS}]`;    // \S do Python
export const W = "[\\p{L}\\p{N}_]";   // \w do Python (letras, números, _)
export const D = "\\p{Nd}";           // \d do Python (dígitos decimais Unicode)

const RE_ESPACO = new RegExp(`^${S}$`, "u");
const RE_ESQ = new RegExp(`^${S}+`, "u");
const RE_DIR = new RegExp(`${S}+$`, "u");

export function isspace(c) { return RE_ESPACO.test(c); }

function escaparClasse(chars) {
  return chars.replace(/[\\\]\[^-]/g, "\\$&");
}

/** str.strip(chars) do Python. Sem chars: tira os espaços do Python. */
export function strip(s, chars) { return rstrip(lstrip(s, chars), chars); }

export function lstrip(s, chars) {
  if (chars === undefined || chars === null) return s.replace(RE_ESQ, "");
  if (chars === "") return s;
  return s.replace(new RegExp(`^[${escaparClasse(chars)}]+`, "u"), "");
}

export function rstrip(s, chars) {
  if (chars === undefined || chars === null) return s.replace(RE_DIR, "");
  if (chars === "") return s;
  return s.replace(new RegExp(`[${escaparClasse(chars)}]+$`, "u"), "");
}

/** Primeiro caractere (code point) da string, como s[0] no Python. */
export function primeiroCaractere(s) {
  const cp = s.codePointAt(0);
  return cp === undefined ? "" : String.fromCodePoint(cp);
}

/** Quantidade de caracteres como len() do Python. */
export function len(s) {
  let n = 0;
  for (const _ of s) n++;
  return n;
}

const RE_MINUSCULA = /^\p{Lowercase}$/u;
/** c.islower() do Python para UM caractere. */
export function islower(c) { return RE_MINUSCULA.test(c); }

// dígitos que o Python aceita em isdigit() mas não são \d (sobrescritos, circulados...)
const DIGITOS_EXTRAS = [[178, 179], [185, 185], [4969, 4977], [6618, 6618], [8304, 8304],
  [8308, 8313], [8320, 8329], [9312, 9320], [9332, 9340], [9352, 9360], [9450, 9450],
  [9461, 9469], [9471, 9471], [10102, 10110], [10112, 10120], [10122, 10130],
  [68160, 68163], [69216, 69224], [69714, 69722], [127232, 127242]];
const RE_DECIMAL = /^\p{Nd}$/u;
/** c.isdigit() do Python para UM caractere. */
export function isdigit(c) {
  if (RE_DECIMAL.test(c)) return true;
  const cp = c.codePointAt(0);
  return DIGITOS_EXTRAS.some(([a, b]) => cp >= a && cp <= b);
}

/** c.upper() do Python (o toUpperCase do JS usa o mesmo mapeamento completo do Unicode). */
export function upper(s) { return s.toUpperCase(); }
