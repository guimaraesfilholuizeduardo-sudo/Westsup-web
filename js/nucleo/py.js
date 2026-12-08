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

// "zero" de cada sistema de algarismos Unicode (Nd): o valor de um dígito é a distância até o seu zero.
const ZEROS = [48, 1632, 1776, 1984, 2406, 2534, 2662, 2790, 2918, 3046, 3174, 3302, 3430, 3558, 3664, 3792, 3872,
  4160, 4240, 6112, 6160, 6470, 6608, 6784, 6800, 6992, 7088, 7232, 7248, 42528, 43216, 43264, 43472, 43504, 43600,
  44016, 65296, 66720, 68912, 69734, 69872, 69942, 70096, 70384, 70736, 70864, 71248, 71360, 71472, 71904, 72016,
  72784, 73040, 73120, 73552, 92768, 92864, 93008, 120782, 120792, 120802, 120812, 120822, 123200, 123632, 124144,
  125264, 130032];

/** int(texto) do Python para texto só de dígitos decimais Unicode (ex.: "07", "٣"). */
export function int(texto) {
  let n = 0;
  for (const c of texto) {
    const cp = c.codePointAt(0);
    let zero = -1;
    for (const z of ZEROS) if (cp >= z && cp - z < 10) zero = z;
    if (zero < 0 || !RE_DECIMAL.test(c)) throw new Error(`ValueError: int(${JSON.stringify(texto)})`);
    n = n * 10 + (cp - zero);
  }
  if (!texto) throw new Error("ValueError: int('')");
  return n;
}

/** s.isdigit() do Python para um texto inteiro (vazio = false). */
export function isdigitTexto(s) {
  if (!s) return false;
  for (const c of s) if (!isdigit(c)) return false;
  return true;
}

/** Compara textos como o Python (por code point), para sort(): -1, 0 ou 1. */
export function comparar(a, b) {
  if (a === b) return 0;
  const A = Array.from(a, (c) => c.codePointAt(0)), B = Array.from(b, (c) => c.codePointAt(0));
  const n = Math.min(A.length, B.length);
  for (let i = 0; i < n; i++) if (A[i] !== B[i]) return A[i] < B[i] ? -1 : 1;
  return A.length < B.length ? -1 : A.length > B.length ? 1 : 0;
}

/** os.path.splitext do Windows (ntpath): ".jpg" sozinho não é extensão. */
export function splitext(p) {
  const sep = Math.max(p.lastIndexOf("/"), p.lastIndexOf("\\"));
  const ponto = p.lastIndexOf(".");
  if (ponto > sep) {
    for (let i = sep + 1; i < ponto; i++) if (p[i] !== ".") return [p.slice(0, ponto), p.slice(ponto)];
  }
  return [p, ""];
}

/** s.split() do Python sem argumento (quebra em qualquer espaço, sem pedaços vazios). */
export function splitEspacos(s) {
  return s.split(new RegExp(`${S}+`, "u")).filter((x) => x !== "");
}

/** int(texto) com precisão ilimitada (BigInt), para números enormes em nomes de arquivo. */
export function intGrande(texto) {
  let n = 0n;
  for (const c of texto) n = n * 10n + BigInt(int(c));
  if (!texto) throw new Error("ValueError: int('')");
  return n;
}
