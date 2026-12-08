// Funções comuns de fotos (tradução fiel de nucleo/fotos.py): extensões aceitas, código e número da
// foto no nome do arquivo, índice de fotos por código.
// As partes que no Python mexem direto no disco (os.walk, desfazer) ficam em arquivos.js / nas abas,
// porque no navegador o acesso às pastas é outro; as REGRAS de nomes são idênticas.
import { strip, isdigit, isdigitTexto, int, intGrande, S, D, comparar, splitext, splitEspacos, len } from "./py.js";
import { limpar_celula } from "./texto.js";

export const EXTENSOES_IMAGEM = [".jpg", ".jpeg", ".jfif", ".png", ".webp", ".gif", ".bmp",
  ".tif", ".tiff", ".avif", ".heic"];
export const CARACTERES_PROIBIDOS = '<>:"/\\|?*';
export const TAMANHO_MINIATURA = 220;
export const MAX_PASTAS_VISTAS = 4;
export const PASTA_VERSOES_ANTERIORES = "_versoes_anteriores";

export const ehImagem = (nome) => EXTENSOES_IMAGEM.includes(splitext(nome)[1].toLowerCase());

const RE_SUFIXO = new RegExp(`^([^\\n]*)_(${D}+)$`, "u");

export function separar_sufixo(nome_sem_extensao) {
  const nome = strip(nome_sem_extensao);
  const m = nome.match(RE_SUFIXO);
  if (m && m[1] && _numero_de_foto(m[2])) return [m[1], m[2]];
  return [nome, null];
}

const RE_PONTO_ZERO = new RegExp(`^${D}+\\.0$`, "u");
export function normalizar_codigo(codigo) {
  codigo = strip(limpar_celula(codigo), "'\"");
  if (RE_PONTO_ZERO.test(codigo)) codigo = codigo.slice(0, -2);
  return codigo;
}

export function _tem_digito(texto) {
  for (const c of texto) if (isdigit(c)) return true;
  return false;
}
export const _numero_curto = (texto) => isdigitTexto(texto) && len(texto) <= 3;
export function _numero_de_foto(texto) {
  if (!isdigitTexto(texto)) return false;
  const n = len(texto);
  return n <= 2 || (n === 3 && texto[0] === "0");
}
export const _so_palavras = (texto) => !!strip(texto) && !_tem_digito(texto);

const RE_SEPARADORES = new RegExp(`[${S.slice(1, -1)}/\\\\\\-._]+`, "gu");
export function chave_codigo(texto) {
  texto = strip(limpar_celula(String(texto)), "'\"").toLowerCase();
  texto = texto.replace(RE_SEPARADORES, "_");
  return strip(texto, "_");
}

const RE_COPIA = new RegExp(`${S}*\\((${D}{1,3})\\)${S}*$`, "u");
const RE_HIFEN = new RegExp(`^([^\\n]*?)[\\-.](${D}{1,3})$`, "u");

/** Nome do arquivo (sem extensão) -> [código, número da foto ou null]. Ver exemplos no Python. */
export function referencia_da_foto(nome_sem_extensao, aceitar_hifen = false) {
  let nome = strip(nome_sem_extensao);
  let numero = null;
  let copia = null;
  // 1) "(N)" no fim: cópia do Windows
  const m = nome.match(RE_COPIA);
  if (m && strip(nome.slice(0, m.index))) {
    copia = int(m[1]);
    nome = strip(nome.slice(0, m.index));
  }
  // 2) quebra nos "_"
  const partes = nome.split("_").map((p) => strip(p));
  while (partes.length && !partes[partes.length - 1]) partes.pop();
  // 3) tira do fim as palavras e o número da foto
  while (partes.length > 1) {
    const ultima = partes[partes.length - 1];
    const tokens = splitEspacos(ultima);
    if (numero === null && _numero_de_foto(ultima)) {
      numero = int(ultima);
      partes.pop();
    } else if (numero === null && tokens.length > 1 && tokens.filter(_numero_de_foto).length === 1 &&
      tokens.every((t) => _numero_de_foto(t) || !_tem_digito(t))) {
      numero = int(tokens.find(_numero_de_foto));
      partes.pop();
    } else if (_so_palavras(ultima)) {
      partes.pop();
    } else {
      break;
    }
  }
  if (!partes.length) partes.push(nome);
  // 4) dentro da última parte: palavras/número separados por espaço
  const tokens = splitEspacos(partes[partes.length - 1]);
  const guardados = tokens.slice(0, 1);
  for (let n = 1; n < tokens.length; n++) {
    const token = tokens[n];
    if (_numero_de_foto(token)) {
      if (numero === null) numero = int(token);
      break;
    }
    if (_tem_digito(token)) {
      guardados.push(token);
    } else {
      const curtos = tokens.slice(n + 1).filter(_numero_de_foto);
      if (curtos.length && numero === null) numero = int(curtos[curtos.length - 1]);
      break;
    }
  }
  partes[partes.length - 1] = guardados.join(" ");
  let ref = partes.filter((p) => p).join("_");
  // 5) "-N"/".N" (se permitido) e o "(N)" da cópia do Windows
  if (aceitar_hifen && numero === null) {
    const h = ref.match(RE_HIFEN);
    if (h && h[1]) { ref = h[1]; numero = int(h[2]); }
  }
  if (numero === null && copia !== null) numero = copia;
  if (!ref) ref = nome;
  return [ref, numero];
}

/** Chave de ordenação "natural" (foto_2 antes de foto_10), como lista igual à do Python. */
export function _chave_natural(texto) {
  return texto.toLowerCase().split(new RegExp(`(${D}+)`, "u"))
    .map((p) => (isdigitTexto(p) ? intGrande(p) : p));
}

/** Compara duas listas do jeito do Python (lança TypeError se misturar número e texto). */
export function compararListas(a, b) {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const x = a[i], y = b[i];
    if (typeof x !== typeof y) throw new TypeError("'<' not supported between instances of 'int' and 'str'");
    if (typeof x === "string") { const c = comparar(x, y); if (c) return c; }
    else if (x !== y) return x < y ? -1 : 1;
  }
  return a.length - b.length;
}
export const compararNatural = (a, b) => compararListas(_chave_natural(a), _chave_natural(b));

/** Compara tuplas do Python (números e textos misturados por posição). */
function compararTuplas(a, b) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const x = a[i], y = b[i];
    const c = typeof x === "string" ? comparar(x, y) : (x < y ? -1 : x > y ? 1 : 0);
    if (c) return c;
  }
  return a.length - b.length;
}

/**
 * indexar_fotos_pastas() a partir de uma lista de arquivos já lida das pastas.
 * entradas: [{n_pasta, nome, caminho}] na ordem em que o os.walk os acharia. Retorna Map(chave -> [caminhos]).
 */
export function indexar_entradas(entradas) {
  const indice = new Map();
  const vistos = new Set();
  const por = (k) => { if (!indice.has(k)) indice.set(k, []); return indice.get(k); };
  for (const { n_pasta, nome, caminho } of entradas) {
    const [base, ext] = splitext(nome);
    if (!EXTENSOES_IMAGEM.includes(ext.toLowerCase())) continue;
    const chaveArquivo = caminho.toLowerCase();
    if (vistos.has(chaveArquivo)) continue;
    vistos.add(chaveArquivo);
    const [codigo, numero] = referencia_da_foto(base);
    const chave = chave_codigo(codigo);
    const inteiro = chave_codigo(base);
    const ordem = numero !== null ? numero : (inteiro === chave ? 0 : 10000);
    por(chave).push([ordem, n_pasta, nome.toLowerCase(), caminho]);
    if (inteiro !== chave) por("=" + inteiro).push([0, n_pasta, nome.toLowerCase(), caminho]);
  }
  const resultado = new Map();
  for (const [chave, fotos] of indice) {
    fotos.sort(compararTuplas);
    resultado.set(chave, fotos.map((f) => f[3]));
  }
  return resultado;
}

export function fotos_do_codigo(indice, codigo) {
  const chave = chave_codigo(codigo);
  if (!chave) return [];
  const fotos = [...(indice.get(chave) || [])];
  for (const extra of indice.get("=" + chave) || []) if (!fotos.includes(extra)) fotos.unshift(extra);
  return fotos;
}
