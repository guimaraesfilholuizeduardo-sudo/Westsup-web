// Aba 09 - Engordando Imagens: as regras sem tela (equivalente a abas/aba_09_engordando_imagens/logica.py).
//
// Como a imagem "engorda" sem mudar o que aparece nela (igual ao programa):
//   1. Se a imagem JÁ está no formato escolhido, os bytes originais são usados como estão.
//      Se precisa converter, a conversão é feita no navegador (imagens.js) com a qualidade máxima.
//   2. Se o arquivo ainda ficou menor que o mínimo, acrescenta um enchimento aleatório num lugar que
//      os programas pulam ao desenhar a imagem (JPG: comentário COM; PNG: bloco "wsPd"; WEBP: bloco
//      "PADD"; BMP/TIFF: fim do arquivo). Esta parte é idêntica byte a byte à do programa.
//   3. Confere pixel a pixel antes de salvar (imagens.js).
//
// Aqui fica só o que não depende do navegador: identificar o formato e as dimensões lendo o cabeçalho
// (como o Image.open do Pillow), o enchimento de cada formato e os textos de tamanho.
import { strip, splitext, int } from "../../nucleo/py.js";
import { crc32 } from "../../nucleo/zip.js";

export const FORMATOS_SAIDA = {
  JPG: ["JPEG", ".jpg"],
  PNG: ["PNG", ".png"],
  WEBP: ["WEBP", ".webp"],
  BMP: ["BMP", ".bmp"],
  TIFF: ["TIFF", ".tif"],
};
export const FORMATO_PADRAO = "JPG";
export const MINIMO_PADRAO_KB = 200;
export const BYTES_POR_KB = 1024;

/** Converte bytes em KB (1 KB = 1024 bytes, como no Windows). */
export const kb = (qtd) => qtd / BYTES_POR_KB;

/** Bytes -> "51,3 KB" (mesmo arredondamento do f"{x:,.1f}" do Python). */
export function texto_kb(qtd) {
  // x = qtd/1024 é exato; décimos com arredondamento "metade para o par", como o Python
  const num = qtd * 10;
  let q = Math.floor(num / 1024);
  const r = num - q * 1024;
  if (r * 2 > 1024 || (r * 2 === 1024 && q % 2 === 1)) q += 1;
  const inteiro = String(Math.floor(q / 10)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${inteiro},${q % 10} KB`;
}

/** float(texto) do Python (aceita "1_000", "1e3", ".5", "inf", dígitos de outras escritas...). */
export function float_py(texto) {
  let t = strip(texto);
  t = [...t].map((c) => (/^\p{Nd}$/u.test(c) ? String(int(c)) : c)).join("");
  if (/^[+-]?(inf|infinity)$/i.test(t)) return t[0] === "-" ? -Infinity : Infinity;
  if (/^[+-]?nan$/i.test(t)) return NaN;
  const dig = "\\d(?:_?\\d)*";
  if (!new RegExp(`^[+-]?(?:${dig}(?:\\.(?:${dig})?)?|\\.${dig})(?:[eE][+-]?${dig})?$`).test(t)) throw new Error(`ValueError: float(${JSON.stringify(texto)})`);
  return Number(t.replace(/_/g, ""));
}

/** round() do Python para float -> inteiro (metade para o par). */
export function round_py(x) {
  const f = Math.floor(x), d = x - f;
  if (d > 0.5) return f + 1;
  if (d < 0.5) return f;
  return f % 2 === 0 ? f : f + 1;
}

/** Tamanho mínimo digitado (em KB), em bytes; null se não for um número válido (igual ao _minimo_bytes). */
export function minimo_bytes(texto) {
  let valor;
  try { valor = float_py(texto.replace(/,/g, ".")); } catch { return null; }
  if (!(0 < valor && valor <= 1024 * 1024)) return null;
  return round_py(valor * BYTES_POR_KB);
}

/** Nome do arquivo pronto: mesmo nome, extensão do formato escolhido. Ex.: ('123_1.png', 'JPG') -> '123_1.jpg' */
export function nome_de_saida(nome, formato_tela) {
  return splitext(nome)[0] + FORMATOS_SAIDA[formato_tela][1];
}

// ---------------------------------------------------------------------------
// LEITURA DO CABEÇALHO (o que o Image.open do Pillow informa, sem decodificar a imagem)
// ---------------------------------------------------------------------------

const ascii = (d, i, n) => String.fromCharCode(...d.subarray(i, i + n));
const u16be = (d, i) => (d[i] << 8) | d[i + 1];
const u16le = (d, i) => d[i] | (d[i + 1] << 8);
const u32be = (d, i) => ((d[i] << 24) >>> 0) + (d[i + 1] << 16) + (d[i + 2] << 8) + d[i + 3];
const u32le = (d, i) => d[i] + (d[i + 1] << 8) + (d[i + 2] << 16) + ((d[i + 3] << 24) >>> 0);
const i32le = (d, i) => d[i] | (d[i + 1] << 8) | (d[i + 2] << 16) | (d[i + 3] << 24);

class NaoIdentificada extends Error { constructor(m = "UnidentifiedImageError") { super(m); } }

/** Lê uma estrutura TIFF (também a do EXIF): devolve {ler(ifd) -> Map(tag -> valores), primeiro}. */
export function lerTiff(d, base = 0) {
  const le = d[base] === 0x49;
  const g16 = (i) => (le ? u16le(d, base + i) : u16be(d, base + i));
  const g32 = (i) => (le ? u32le(d, base + i) : u32be(d, base + i));
  const TAM = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4 };
  function ler(ifd) {
    const tags = new Map();
    if (ifd <= 0 || base + ifd + 2 > d.length) return { tags, proximo: 0 };
    const n = g16(ifd);
    for (let k = 0; k < n; k++) {
      const e = ifd + 2 + k * 12;
      if (base + e + 12 > d.length) break;
      const tag = g16(e), tipo = g16(e + 2), qtd = g32(e + 4);
      const tam = (TAM[tipo] || 1) * qtd;
      const pos = tam <= 4 ? e + 8 : g32(e + 8);
      const vals = [];
      if (tipo === 3 || tipo === 8) for (let j = 0; j < Math.min(qtd, 1 << 20); j++) vals.push(g16(pos + 2 * j));
      else if (tipo === 4 || tipo === 9 || tipo === 13) for (let j = 0; j < Math.min(qtd, 1 << 20); j++) vals.push(g32(pos + 4 * j));
      else if (tipo === 5 || tipo === 10) for (let j = 0; j < qtd; j++) vals.push([g32(pos + 8 * j), g32(pos + 8 * j + 4)]);
      else vals.push(d.subarray(base + pos, base + pos + tam));
      tags.set(tag, vals);
    }
    const fim = ifd + 2 + n * 12;
    return { tags, proximo: base + fim + 4 <= d.length ? g32(fim) : 0 };
  }
  return { ler, primeiro: g32(4), le };
}

function segmentosJpeg(d) {
  const segs = [];
  let pos = 2;
  while (pos + 4 <= d.length) {
    if (d[pos] !== 0xff) break;
    const m = d[pos + 1];
    if (m === 0xff) { pos++; continue; }
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { pos += 2; continue; }
    if (m === 0xd9) break;
    const tam = u16be(d, pos + 2);
    segs.push({ marca: m, ini: pos + 4, fim: pos + 2 + tam });
    if (m === 0xda) break;
    pos += 2 + tam;
  }
  return segs;
}

function infoJpeg(d) {
  const r = { formato: "JPEG", largura: 0, altura: 0, quadros: 1, modo: "", icc: null, exif: null, dpi: null, mpo: false };
  const iccPartes = [];
  let achouSof = false;
  for (const s of segmentosJpeg(d)) {
    const c = d.subarray(s.ini, s.fim);
    if (s.marca === 0xe0 && ascii(c, 0, 5) === "JFIF\0" && c.length >= 12) {
      const unid = c[7], dx = u16be(c, 8), dy = u16be(c, 10);
      if (unid === 1) r.dpi = [dx, dy];
      else if (unid === 2) r.dpi = [dx * 2.54, dy * 2.54];
    } else if (s.marca === 0xe1 && ascii(c, 0, 6) === "Exif\0\0" && !r.exif) r.exif = c;
    else if (s.marca === 0xe2 && ascii(c, 0, 12) === "ICC_PROFILE\0") iccPartes.push([c[12], c.subarray(14)]);
    else if (s.marca === 0xe2 && ascii(c, 0, 4) === "MPF\0") {
      try {
        const t = lerTiff(c.subarray(4));
        const n = t.ler(t.primeiro).tags.get(0xb001);
        if (n && n[0] > 1) r.mpo = n[0];
      } catch { /* MPF estranho: fica JPEG */ }
    } else if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(s.marca) && !achouSof) {
      achouSof = true;
      r.altura = u16be(c, 1); r.largura = u16be(c, 3);
      r.modo = { 1: "L", 3: "RGB", 4: "CMYK" }[c[5]] || "";
    }
  }
  if (!achouSof) throw new NaoIdentificada(d.length < 200 || segmentosJpeg(d).length ? "OSError" : "UnidentifiedImageError");
  if (iccPartes.length) {
    iccPartes.sort((a, b) => a[0] - b[0]);
    r.icc = concat(iccPartes.map((p) => p[1]));
  }
  if (!r.dpi && r.exif) {
    try {
      const t = lerTiff(r.exif.subarray(6));
      const tags = t.ler(t.primeiro).tags;
      const xr = tags.get(282);
      if (xr) {
        let dpi = Array.isArray(xr[0]) ? xr[0][0] / xr[0][1] : xr[0];
        if (Number.isNaN(dpi)) throw new Error();
        if ((tags.get(296) || [2])[0] === 3) dpi *= 2.54;
        if (!Number.isFinite(dpi)) throw new Error();
        r.dpi = [dpi, dpi];
      }
    } catch { r.dpi = [72, 72]; }
  }
  if (r.mpo) {
    // como o Pillow: arquivo com várias imagens (MPF) vira "MPO", menos o Ultra HDR
    const ultraHdr = segmentosJpeg(d).some((s) => s.marca === 0xe1 && ascii(d, s.ini, s.fim - s.ini).includes(' hdrgm:Version="'));
    if (!ultraHdr) { r.formato = "MPO"; r.quadros = r.mpo; }
  }
  return r;
}

function infoPng(d) {
  if (ascii(d, 12, 4) !== "IHDR") throw new NaoIdentificada();
  if (d.length < 33) throw new NaoIdentificada("OSError");
  const r = { formato: "PNG", largura: u32be(d, 16), altura: u32be(d, 20), quadros: 1, icc: null, exif: null, dpi: null, iccZ: null };
  const bits = d[24], tipo = d[25];
  r.modo = { 0: bits === 16 ? "I;16" : bits === 1 ? "1" : "L", 2: "RGB", 3: "P", 4: "LA", 6: "RGBA" }[tipo] || "";
  let pos = 8;
  while (pos + 8 <= d.length) {
    const tam = u32be(d, pos), tipoBloco = ascii(d, pos + 4, 4), c = d.subarray(pos + 8, pos + 8 + tam);
    if (tipoBloco === "acTL") r.quadros = u32be(c, 0) || 1;
    else if (tipoBloco === "pHYs" && c[8] === 1) r.dpi = [u32be(c, 0) * 0.0254, u32be(c, 4) * 0.0254];
    else if (tipoBloco === "iCCP") { const z = c.indexOf(0); r.iccZ = c.subarray(z + 2); }
    else if (tipoBloco === "eXIf") r.exif = c;
    else if (tipoBloco === "tRNS" && (tipo === 0 || tipo === 2 || tipo === 3)) r.trns = c;
    else if (tipoBloco === "IDAT" || tipoBloco === "IEND") break;
    pos += 12 + tam;
  }
  return r;
}

function infoGif(d) {
  let w = u16le(d, 6), h = u16le(d, 8);
  const r = { formato: "GIF", largura: w, altura: h, quadros: 0, modo: "P", icc: null, exif: null, dpi: null };
  let pos = 13;
  if (d[10] & 0x80) pos += 3 * (2 << (d[10] & 7));
  while (pos < d.length) {
    const b = d[pos];
    if (b === 0x2c) {
      const x = u16le(d, pos + 1), y = u16le(d, pos + 3), fw = u16le(d, pos + 5), fh = u16le(d, pos + 7);
      if (r.quadros === 0) { r.largura = Math.max(w, x + fw); r.altura = Math.max(h, y + fh); }
      r.quadros++;
      const flags = d[pos + 9];
      pos += 10;
      if (flags & 0x80) pos += 3 * (2 << (flags & 7));
      pos += 1;   // tamanho mínimo do LZW
      while (pos < d.length && d[pos]) pos += d[pos] + 1;
      pos += 1;
    } else if (b === 0x21) {
      pos += 2;
      while (pos < d.length && d[pos]) pos += d[pos] + 1;
      pos += 1;
    } else break;
  }
  r.quadros = Math.max(1, r.quadros);
  return r;
}

function infoBmp(d) {
  const h = u32le(d, 14);
  const r = { formato: "BMP", quadros: 1, icc: null, exif: null, dpi: null };
  if (h === 12) { r.largura = u16le(d, 18); r.altura = u16le(d, 20); r.bits = u16le(d, 24); }
  else if ([40, 52, 56, 64, 108, 124].includes(h)) {
    r.largura = i32le(d, 18); r.altura = Math.abs(i32le(d, 22)); r.bits = u16le(d, 28);
    const ppmX = u32le(d, 38), ppmY = u32le(d, 42);
    if (ppmX && ppmY) r.dpi = [ppmX / 39.3701, ppmY / 39.3701];
  } else throw new NaoIdentificada();
  if (r.largura <= 0 || r.altura <= 0 || ![1, 2, 4, 8, 16, 24, 32].includes(r.bits)) throw new NaoIdentificada();
  r.compressao = h === 12 ? 0 : u32le(d, 30);
  r.modo = r.bits >= 16 ? "RGB" : "P";
  if (r.bits === 32 && r.compressao === 3 && h >= 56 && u32le(d, 66)) r.modo = "RGBA";
  if (r.modo === "P") {
    // paleta só de cinzas (0..N) vira "L" (ou "1" com 2 cores), como no Pillow
    const passo = h === 12 ? 3 : 4;
    const cores = (h === 12 ? 0 : u32le(d, 46)) || 1 << r.bits;
    const ind = cores === 2 ? [0, 255] : [...Array(cores).keys()];
    const ini = 14 + h;
    const cinza = ind.every((v, i) => d[ini + i * passo] === v && d[ini + i * passo + 1] === v && d[ini + i * passo + 2] === v);
    if (cinza) r.modo = cores <= 2 ? "1" : "L";
  }
  return r;
}

function infoWebp(d) {
  const r = { formato: "WEBP", quadros: 1, icc: null, exif: null, dpi: null, alfa: false };
  const primeiro = ascii(d, 12, 4);
  if (primeiro === "VP8X") {
    const flags = d[20];
    r.alfa = !!(flags & 0x10);
    r.largura = 1 + (d[24] | (d[25] << 8) | (d[26] << 16));
    r.altura = 1 + (d[27] | (d[28] << 8) | (d[29] << 16));
    let pos = 12, quadros = 0;
    while (pos + 8 <= d.length) {
      const tipo = ascii(d, pos, 4), tam = u32le(d, pos + 4), c = d.subarray(pos + 8, pos + 8 + tam);
      if (tipo === "ICCP") r.icc = c;
      else if (tipo === "EXIF") r.exif = c;
      else if (tipo === "ANMF") quadros++;
      else if (tipo === "ALPH") r.alfa = true;
      pos += 8 + tam + (tam & 1);
    }
    if (quadros) r.quadros = quadros;
  } else if (primeiro === "VP8 ") {
    if (d[23] !== 0x9d || d[24] !== 0x01 || d[25] !== 0x2a) throw new NaoIdentificada();
    r.largura = u16le(d, 26) & 0x3fff; r.altura = u16le(d, 28) & 0x3fff;
  } else if (primeiro === "VP8L") {
    if (d[20] !== 0x2f) throw new NaoIdentificada();
    const v = u32le(d, 21);
    r.largura = (v & 0x3fff) + 1; r.altura = ((v >>> 14) & 0x3fff) + 1;
    r.alfa = !!((v >>> 28) & 1);
  } else throw new NaoIdentificada();
  r.modo = r.alfa ? "RGBA" : "RGB";
  return r;
}

function infoTiff(d) {
  const t = lerTiff(d);
  const tags = t.ler(t.primeiro).tags;
  const w = tags.get(256), h = tags.get(257);
  if (!w || !h) throw new NaoIdentificada();
  const r = { formato: "TIFF", largura: w[0], altura: h[0], quadros: 1, icc: null, exif: null, dpi: null };
  const icc = tags.get(34675);
  if (icc && icc[0] instanceof Uint8Array) r.icc = icc[0];
  // resolução como o Pillow: sem unidade (ou polegada) = dpi; centímetro = x 2,54; "nenhuma" = sem dpi
  const rac = (v) => (v ? (Array.isArray(v[0]) ? v[0][0] / v[0][1] : v[0]) : 1);
  const x = rac(tags.get(282)), y = rac(tags.get(283)), un = tags.get(296)?.[0];
  if (x && y) {
    if (un === undefined || un === 2) r.dpi = [x, y];
    else if (un === 3) r.dpi = [x * 2.54, y * 2.54];
  }
  const foto = tags.get(262)?.[0], amostras = tags.get(277)?.[0] ?? 1, bits = tags.get(258)?.[0] ?? 1;
  const extra = tags.get(338)?.[0];
  r.amostras = amostras; r.bits = bits; r.foto = foto; r.extra = extra;
  if (foto === 0 || foto === 1) r.modo = bits === 1 ? "1" : bits === 16 ? "I;16" : amostras >= 2 ? "LA" : "L";
  else if (foto === 2) r.modo = amostras >= 4 ? (extra === 1 ? "RGBa" : extra === 2 ? "RGBA" : "RGBX") : "RGB";
  else if (foto === 3) r.modo = "P";
  else if (foto === 5) r.modo = "CMYK";
  else if (foto === 6) r.modo = "RGB";
  else r.modo = "";
  let n = 0, prox = t.primeiro;
  while (prox && n < 1000) { n++; prox = t.ler(prox).proximo; }
  r.quadros = Math.max(1, n);
  return r;
}

function infoAvif(d) {
  // procura a caixa "ispe" (largura e altura) dentro de meta/iprp/ipco
  const r = { formato: "AVIF", quadros: 1, icc: null, exif: null, dpi: null, modo: "RGB" };
  const i = indiceDe(d, "ispe");
  if (i < 0) throw new NaoIdentificada();
  r.largura = u32be(d, i + 8); r.altura = u32be(d, i + 12);
  return r;
}

function indiceDe(d, texto) {
  const c = [...texto].map((x) => x.charCodeAt(0));
  outer: for (let i = 0; i + c.length <= d.length; i++) {
    for (let j = 0; j < c.length; j++) if (d[i + j] !== c[j]) continue outer;
    return i;
  }
  return -1;
}

export function concat(partes) {
  const total = partes.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of partes) { out.set(p, pos); pos += p.length; }
  return out;
}

/** Identifica a imagem pelos primeiros bytes (como o Pillow). Levanta erro se não for imagem conhecida. */
export function identificar(d) {
  try {
    if (d[0] === 0xff && d[1] === 0xd8 && d[2] === 0xff) return infoJpeg(d);
    if (ascii(d, 0, 8) === "\x89PNG\r\n\x1a\n") return infoPng(d);
    if (ascii(d, 0, 6) === "GIF87a" || ascii(d, 0, 6) === "GIF89a") return infoGif(d);
    if (ascii(d, 0, 2) === "BM") return infoBmp(d);
    if (ascii(d, 0, 4) === "RIFF" && ascii(d, 8, 4) === "WEBP") return infoWebp(d);
    if (ascii(d, 0, 4) === "II*\0" || ascii(d, 0, 4) === "MM\0*") return infoTiff(d);
    if (ascii(d, 4, 4) === "ftyp" && ["avif", "avis", "mif1", "msf1"].includes(ascii(d, 8, 4))) return infoAvif(d);
  } catch (e) {
    if (e instanceof NaoIdentificada) throw e;
    throw new NaoIdentificada();
  }
  throw new NaoIdentificada();
}

/** Igual ao ler_info do programa: {bytes, formato, largura, altura, erro}. */
export function ler_info(dados) {
  const info = { bytes: dados.length, formato: "", largura: 0, altura: 0, erro: "" };
  try {
    const r = identificar(dados);
    info.formato = r.formato; info.largura = r.largura; info.altura = r.altura;
  } catch (e) {
    info.erro = `não abre como imagem (${e instanceof NaoIdentificada ? e.message : "Exception"})`;
  }
  return info;
}

// ---------------------------------------------------------------------------
// ENCHIMENTO (idêntico ao programa; o conteúdo é aleatório)
// ---------------------------------------------------------------------------

export function enchimentoAleatorio(qtd) {
  const out = new Uint8Array(Math.max(0, qtd));
  for (let i = 0; i < out.length; i += 65536) crypto.getRandomValues(out.subarray(i, Math.min(out.length, i + 65536)));
  return out;
}

const be16 = (n) => new Uint8Array([(n >> 8) & 255, n & 255]);
const be32 = (n) => new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
const le32 = (n) => new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]);
const txt = (s) => new Uint8Array([...s].map((c) => c.charCodeAt(0)));
function le24(n) {
  if (n < 0 || n >= 1 << 24) throw new Error("OverflowError: int too big to convert");
  return new Uint8Array([n & 255, (n >> 8) & 255, (n >> 16) & 255]);
}

function _engordar_jpeg(dados, falta, encher) {
  if (dados[0] !== 0xff || dados[1] !== 0xd8 || dados.length < 2) throw new Error("ValueError: JPG sem o início padrão (SOI)");
  let pos = 2;
  while (pos + 4 <= dados.length && dados[pos] === 0xff && dados[pos + 1] >= 0xe0 && dados[pos + 1] <= 0xef) pos += 2 + u16be(dados, pos + 2);
  if (pos >= dados.length || dados[pos] !== 0xff) throw new Error("ValueError: JPG com cabeçalho fora do padrão");
  const blocos = [];
  while (falta > 0) {
    let total = Math.min(falta, 65537);
    if (falta - total > 0 && falta - total < 4) total -= 4;
    total = Math.max(total, 4);
    blocos.push(new Uint8Array([0xff, 0xfe]), be16(total - 2), encher(total - 4));
    falta -= total;
  }
  return concat([dados.subarray(0, pos), ...blocos, dados.subarray(pos)]);
}

export function blocoPng(tipo, conteudo) {
  const t = txt(tipo);
  return concat([be32(conteudo.length), t, conteudo, be32(crc32(concat([t, conteudo])) >>> 0)]);
}

function rfind(d, texto) {
  const c = txt(texto);
  outer: for (let i = d.length - c.length; i >= 0; i--) {
    for (let j = 0; j < c.length; j++) if (d[i + j] !== c[j]) continue outer;
    return i;
  }
  return -1;
}

function _engordar_png(dados, falta, encher) {
  const fim = rfind(dados, "IEND");
  if (ascii(dados, 0, 8) !== "\x89PNG\r\n\x1a\n" || fim < 12) throw new Error("ValueError: PNG fora do padrão");
  const ini = fim - 4;
  return concat([dados.subarray(0, ini), blocoPng("wsPd", encher(Math.max(0, falta - 12))), dados.subarray(ini)]);
}

function _engordar_webp(dados, falta, largura, altura, tem_alfa, encher) {
  if (ascii(dados, 0, 4) !== "RIFF" || ascii(dados, 8, 4) !== "WEBP") throw new Error("ValueError: WEBP fora do padrão");
  let corpo = dados.subarray(12);
  if (ascii(corpo, 0, 4) !== "VP8X") {
    if (!["VP8 ", "VP8L"].includes(ascii(corpo, 0, 4))) throw new Error("ValueError: WEBP com bloco inicial desconhecido");
    const vp8x = concat([txt("VP8X"), le32(10), new Uint8Array([tem_alfa ? 0x10 : 0, 0, 0, 0]), le24(largura - 1), le24(altura - 1)]);
    corpo = concat([vp8x, corpo]);
  }
  falta -= (corpo.length + 12) - dados.length;
  if (falta > 0) {
    let conteudo = Math.max(0, falta - 8);
    if (conteudo % 2) conteudo += 1;
    corpo = concat([corpo, txt("PADD"), le32(conteudo), encher(conteudo)]);
  }
  return concat([txt("RIFF"), le32(corpo.length + 4), txt("WEBP"), corpo]);
}

function _engordar_bmp(dados, falta, encher) {
  if (ascii(dados, 0, 2) !== "BM") throw new Error("ValueError: BMP fora do padrão");
  const novo = concat([dados, encher(falta)]);
  novo.set(le32(novo.length >>> 0), 2);
  return novo;
}

/** Devolve os bytes com enchimento até ter pelo menos minimo bytes (igual ao engordar_bytes do programa). */
export function engordar_bytes(dados, formato_tela, minimo, largura = 0, altura = 0, tem_alfa = false, encher = enchimentoAleatorio) {
  const falta = minimo - dados.length;
  if (falta <= 0) return dados;
  const f = FORMATOS_SAIDA[formato_tela][0];
  if (f === "JPEG") return _engordar_jpeg(dados, falta, encher);
  if (f === "PNG") return _engordar_png(dados, falta, encher);
  if (f === "WEBP") return _engordar_webp(dados, falta, largura, altura, tem_alfa, encher);
  if (f === "BMP") return _engordar_bmp(dados, falta, encher);
  return concat([dados, encher(falta)]);
}

// ---------------------------------------------------------------------------
// TEXTOS DA LISTA E DO RELATÓRIO (iguais aos da tela do programa)
// ---------------------------------------------------------------------------

/** Coluna Situação antes de engordar: [texto, cor]. */
export function situacao_inicial(info, minimo) {
  if (!info) return ["", "acima"];
  if (info.erro) return ["✕ " + info.erro, "erro"];
  if (minimo === null) return ["", "acima"];
  if ((info.bytes || 0) < minimo) return [`vai engordar até ${texto_kb(minimo)}`, "abaixo"];
  return ["já tem o mínimo (só converte, se precisar)", "acima"];
}

/** Linha acima da lista. */
export function texto_resumo(tamanhos, minimo) {
  if (!tamanhos.length) return "Nenhuma imagem na lista ainda.";
  let t = `${tamanhos.length} imagem(ns)  ·  ${texto_kb(tamanhos.reduce((a, b) => a + b, 0))} no total`;
  if (minimo !== null) {
    const abaixo = tamanhos.filter((x) => x < minimo).length;
    t += `  ·  ${abaixo} abaixo de ${texto_kb(minimo)}  ·  ${tamanhos.length - abaixo} já com o mínimo`;
  } else t += "  ·  digite o tamanho mínimo em KB (só números)";
  return t;
}

/** Coluna Situação depois de pronta. */
export function situacao_pronta(r) {
  if (r.engordou && r.convertida) return `✓ convertida (${texto_kb(r.convertido)}) e engordou até ${texto_kb(r.depois)}`;
  if (r.engordou) return `✓ engordou: ${texto_kb(r.antes)} → ${texto_kb(r.depois)}`;
  if (r.convertida) return `✓ convertida, já com o mínimo: ${texto_kb(r.depois)}`;
  return `✓ já tinha o mínimo: ${texto_kb(r.depois)} (copiada igual)`;
}
