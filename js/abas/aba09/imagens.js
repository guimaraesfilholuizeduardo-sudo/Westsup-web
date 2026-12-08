// Aba 09 - Engordando Imagens: a parte que decodifica, converte e confere as imagens no navegador
// (o que o programa faz com o Pillow em converter_bytes / mesmos_pixels / preparar_imagem).
//
// Decodificar: PNG e TIFF são lidos por este arquivo (pixels exatos, inclusive transparência parcial);
// JPG, WEBP, GIF, BMP e AVIF pelo próprio navegador, sem conversão de cor (como o Pillow).
// Converter: JPG com qualidade máxima e cor sem redução (4:4:4) pelo navegador; WEBP sem perda pelo
// navegador; PNG, BMP e TIFF escritos aqui (sem perda). Perfil de cor (ICC), EXIF e DPI são mantidos
// onde o formato aceita, como no programa.
import {
  FORMATOS_SAIDA, identificar, engordar_bytes, blocoPng, concat, lerTiff, round_py,
} from "./logica.js";
import { webpSemPerda } from "./webp_sem_perda.js";

const txt = (s) => new Uint8Array([...s].map((c) => c.charCodeAt(0)));
const be16 = (n) => new Uint8Array([(n >> 8) & 255, n & 255]);
const be32 = (n) => new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
const le16 = (n) => new Uint8Array([n & 255, (n >> 8) & 255]);
const le32 = (n) => new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]);

async function passarPor(stream, dados) {
  const resp = new Response(new Blob([dados]).stream().pipeThrough(stream));
  return new Uint8Array(await resp.arrayBuffer());
}
export const inflar = (d) => passarPor(new DecompressionStream("deflate"), d);
export const comprimir = (d) => passarPor(new CompressionStream("deflate"), d);

// ---------------------------------------------------------------------------
// DECODIFICAR -> {largura, altura, px (RGBA 8 bits, sem pré-multiplicar)}
// ---------------------------------------------------------------------------

function paeth(a, b, c) {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

async function decodificarPng(d) {
  const u32 = (i) => ((d[i] << 24) >>> 0) + (d[i + 1] << 16) + (d[i + 2] << 8) + d[i + 3];
  const w = u32(16), h = u32(20), bits = d[24], tipo = d[25], entrelacado = d[28];
  let paleta = null, trns = null;
  const idat = [];
  let pos = 8;
  while (pos + 8 <= d.length) {
    const tam = u32(pos), t = String.fromCharCode(...d.subarray(pos + 4, pos + 8)), c = d.subarray(pos + 8, pos + 8 + tam);
    if (t === "PLTE") paleta = c;
    else if (t === "tRNS") trns = c;
    else if (t === "IDAT") idat.push(c);
    else if (t === "IEND") break;
    pos += 12 + tam;
  }
  const bruto = await inflar(concat(idat));
  const canais = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[tipo];
  const bpp = Math.max(1, (canais * bits) >> 3);
  const px = new Uint8ClampedArray(w * h * 4);
  const passes = entrelacado
    ? [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]]
    : [[0, 0, 1, 1]];
  let off = 0;
  const cinzaTrns = trns && tipo === 0 ? ((trns[0] << 8) | trns[1]) : -1;
  const rgbTrns = trns && tipo === 2 ? [(trns[0] << 8) | trns[1], (trns[2] << 8) | trns[3], (trns[4] << 8) | trns[5]] : null;
  for (const [x0, y0, dx, dy] of passes) {
    const pw = Math.ceil((w - x0) / dx), ph = Math.ceil((h - y0) / dy);
    if (pw <= 0 || ph <= 0) continue;
    const linhaBytes = Math.ceil((pw * canais * bits) / 8);
    let ant = new Uint8Array(linhaBytes);
    for (let y = 0; y < ph; y++) {
      const filtro = bruto[off];
      const lin = bruto.slice(off + 1, off + 1 + linhaBytes);
      off += 1 + linhaBytes;
      for (let i = 0; i < linhaBytes; i++) {
        const a = i >= bpp ? lin[i - bpp] : 0, b = ant[i], c = i >= bpp ? ant[i - bpp] : 0;
        if (filtro === 1) lin[i] = (lin[i] + a) & 255;
        else if (filtro === 2) lin[i] = (lin[i] + b) & 255;
        else if (filtro === 3) lin[i] = (lin[i] + ((a + b) >> 1)) & 255;
        else if (filtro === 4) lin[i] = (lin[i] + paeth(a, b, c)) & 255;
      }
      ant = lin;
      const amostra = (x, k) => {
        if (bits === 8) return lin[x * canais + k];
        if (bits === 16) return (lin[(x * canais + k) * 2] << 8) | lin[(x * canais + k) * 2 + 1];
        const porByte = 8 / bits, bi = x * canais + k;
        return (lin[Math.floor(bi / porByte)] >> (8 - bits * ((bi % porByte) + 1))) & ((1 << bits) - 1);
      };
      for (let x = 0; x < pw; x++) {
        const o = ((y0 + y * dy) * w + (x0 + x * dx)) * 4;
        const para8 = (v) => (bits === 16 ? v >> 8 : bits === 8 ? v : Math.round((v * 255) / ((1 << bits) - 1)));
        if (tipo === 3) {
          const i = amostra(x, 0);
          px[o] = paleta[i * 3]; px[o + 1] = paleta[i * 3 + 1]; px[o + 2] = paleta[i * 3 + 2];
          px[o + 3] = trns && i < trns.length ? trns[i] : 255;
        } else if (tipo === 0 || tipo === 4) {
          // 16 bits sem alfa vira "I;16" no Pillow, que corta em 255 ao converter (não divide)
          const v = amostra(x, 0), g = bits === 16 && tipo === 0 ? Math.min(v, 255) : para8(v);
          px[o] = px[o + 1] = px[o + 2] = g;
          px[o + 3] = tipo === 4 ? para8(amostra(x, 1)) : v === cinzaTrns ? 0 : 255;
        } else {
          const r = amostra(x, 0), g = amostra(x, 1), b = amostra(x, 2);
          px[o] = para8(r); px[o + 1] = para8(g); px[o + 2] = para8(b);
          px[o + 3] = tipo === 6 ? para8(amostra(x, 3)) : rgbTrns && r === rgbTrns[0] && g === rgbTrns[1] && b === rgbTrns[2] ? 0 : 255;
        }
      }
    }
  }
  return { largura: w, altura: h, px };
}

function lzwTiff(d) {
  const saida = [];
  let tabela = [], bitPos = 0, largura = 9, anterior = null;
  const reset = () => { tabela = []; for (let i = 0; i < 256; i++) tabela.push([i]); tabela.push(null, null); largura = 9; };
  reset();
  const ler = () => {
    let v = 0;
    for (let i = 0; i < largura; i++) {
      const byte = d[(bitPos + i) >> 3];
      if (byte === undefined) return 257;
      v = (v << 1) | ((byte >> (7 - ((bitPos + i) & 7))) & 1);
    }
    bitPos += largura;
    return v;
  };
  for (;;) {
    const cod = ler();
    if (cod === 257) break;
    if (cod === 256) { reset(); anterior = null; continue; }
    let ent;
    if (cod < tabela.length && tabela[cod]) ent = tabela[cod];
    else if (anterior) ent = [...anterior, anterior[0]];
    else break;
    for (const b of ent) saida.push(b);
    if (anterior) tabela.push([...anterior, ent[0]]);
    anterior = ent;
    if (tabela.length + 1 >= 1 << largura && largura < 12) largura++;
  }
  return new Uint8Array(saida);
}

function packbits(d, esperado) {
  const out = new Uint8Array(esperado);
  let i = 0, o = 0;
  while (i < d.length && o < esperado) {
    const n = (d[i] << 24) >> 24;
    i++;
    if (n >= 0) { out.set(d.subarray(i, i + n + 1), o); o += n + 1; i += n + 1; }
    else if (n !== -128) { out.fill(d[i], o, o + 1 - n); o += 1 - n; i++; }
  }
  return out;
}

async function decodificarTiff(d) {
  const t = lerTiff(d);
  const tags = t.ler(t.primeiro).tags;
  const g = (n, pad) => tags.get(n) ?? pad;
  const w = g(256)[0], h = g(257)[0], bits = g(258, [1])[0], comp = g(259, [1])[0], foto = g(262, [1])[0];
  const amostras = g(277, [1])[0], porFaixa = g(278, [h])[0], pred = g(317, [1])[0], planar = g(284, [1])[0];
  const extra = g(338, [0])[0];
  if (planar !== 1 || ![1, 8].includes(bits) || ![1, 5, 8, 32946, 32773].includes(comp) || ![0, 1, 2, 3].includes(foto)) {
    throw new Error("TIFF num tipo que o navegador não lê (compressão/cores)");
  }
  const lado = tags.get(322) ? [g(322)[0], g(323)[0]] : null;   // tiles
  const offs = g(lado ? 324 : 273), tams = g(lado ? 325 : 279);
  const linhaBytes = (cw) => Math.ceil((cw * amostras * bits) / 8);
  const descomprimir = async (pedaco, esperado) => {
    if (comp === 1) return pedaco;
    if (comp === 5) return lzwTiff(pedaco);
    if (comp === 32773) return packbits(pedaco, esperado);
    return inflar(pedaco);
  };
  const px = new Uint8ClampedArray(w * h * 4);
  const mapa = tags.get(320);
  const pintar = (bloco, bx, by, bw, bh) => {
    const lb = linhaBytes(bw);
    for (let y = 0; y < bh && by + y < h; y++) {
      const lin = bloco.subarray(y * lb, (y + 1) * lb);
      if (pred === 2 && bits === 8) for (let i = amostras; i < lb; i++) lin[i] = (lin[i] + lin[i - amostras]) & 255;
      for (let x = 0; x < bw && bx + x < w; x++) {
        const o = ((by + y) * w + bx + x) * 4;
        const a = (k) => (bits === 8 ? lin[x * amostras + k] : (lin[(x * amostras + k) >> 3] >> (7 - ((x * amostras + k) & 7))) & 1 ? 255 : 0);
        if (foto === 2) {
          px[o] = a(0); px[o + 1] = a(1); px[o + 2] = a(2);
          px[o + 3] = amostras >= 4 && extra ? a(3) : 255;
          if (amostras >= 4 && extra === 1 && px[o + 3]) for (let k = 0; k < 3; k++) px[o + k] = Math.min(255, Math.round((px[o + k] * 255) / px[o + 3]));
        } else if (foto === 3) {
          const i = bits === 8 ? lin[x] : a(0) ? 1 : 0, n = mapa.length / 3;
          px[o] = mapa[i] >> 8; px[o + 1] = mapa[n + i] >> 8; px[o + 2] = mapa[2 * n + i] >> 8; px[o + 3] = 255;
        } else {
          let v = a(0);
          if (foto === 0) v = 255 - v;
          px[o] = px[o + 1] = px[o + 2] = v;
          px[o + 3] = amostras >= 2 ? a(1) : 255;
        }
      }
    }
  };
  if (lado) {
    const [tw, th] = lado, porLinha = Math.ceil(w / tw);
    for (let k = 0; k < offs.length; k++) {
      const bloco = await descomprimir(d.subarray(offs[k], offs[k] + tams[k]), linhaBytes(tw) * th);
      pintar(bloco, (k % porLinha) * tw, Math.floor(k / porLinha) * th, tw, th);
    }
  } else {
    for (let k = 0; k < offs.length; k++) {
      const linhas = Math.min(porFaixa, h - k * porFaixa);
      const bloco = await descomprimir(d.subarray(offs[k], offs[k] + tams[k]), linhaBytes(w) * linhas);
      pintar(bloco, 0, k * porFaixa, w, linhas);
    }
  }
  return { largura: w, altura: h, px };
}

let gl = null;
/** Lê os pixels de um ImageBitmap sem pré-multiplicar (WebGL); sem WebGL, usa o canvas 2D. */
function pixelsDoBitmap(bm) {
  const w = bm.width, h = bm.height;
  try {
    if (!gl) gl = new OffscreenCanvas(1, 1).getContext("webgl2", { premultipliedAlpha: false });
    if (gl) {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, bm);
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const px = new Uint8ClampedArray(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      gl.deleteFramebuffer(fb); gl.deleteTexture(tex);
      if (!gl.getError()) return px;
    }
  } catch { gl = null; }
  const c = new OffscreenCanvas(w, h);
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(bm, 0, 0);
  return x.getImageData(0, 0, w, h).data;
}

async function decodificarNoNavegador(d) {
  // sem girar pela orientação do EXIF e sem converter cores (o Pillow também não faz isso)
  const bm = await createImageBitmap(new Blob([d]), { colorSpaceConversion: "none", premultiplyAlpha: "none", imageOrientation: "none" });
  const px = pixelsDoBitmap(bm);
  const r = { largura: bm.width, altura: bm.height, px };
  bm.close();
  return r;
}

/** Cópia do arquivo com a orientação do EXIF = 1, para o navegador não girar a imagem ao abrir. */
function semOrientacao(dados, info) {
  const exif = info.exif;
  if (!exif || exif.buffer !== dados.buffer) return dados;
  const ini = exif.byteOffset - dados.byteOffset + (exif[0] === 0x45 && exif[4] === 0 ? 6 : 0);
  const copia = dados.slice();
  try {
    const t = lerTiff(copia, ini);
    const le = t.le, ifd = ini + t.primeiro, n = le ? copia[ifd] | (copia[ifd + 1] << 8) : (copia[ifd] << 8) | copia[ifd + 1];
    for (let k = 0; k < n; k++) {
      const e = ifd + 2 + k * 12;
      const tag = le ? copia[e] | (copia[e + 1] << 8) : (copia[e] << 8) | copia[e + 1];
      if (tag === 0x0112) { copia.set(le ? [1, 0] : [0, 1], e + 8); return copia; }
    }
  } catch { /* EXIF estranho: abre como está */ }
  return dados;
}

/** Decodifica a 1ª imagem do arquivo em pixels RGBA. */
export async function decodificar(dados, info = identificar(dados)) {
  if (info.formato === "PNG") return decodificarPng(dados);
  if (info.formato === "TIFF") return decodificarTiff(dados);
  return decodificarNoNavegador(semOrientacao(dados, info));
}

/** True se os dois arquivos mostram exatamente a mesma imagem (mesmo tamanho e pixels). */
export async function mesmos_pixels(a, b) {
  const [x, y] = await Promise.all([decodificar(a), decodificar(b)]);
  if (x.largura !== y.largura || x.altura !== y.altura || x.px.length !== y.px.length) return false;
  for (let i = 0; i < x.px.length; i++) if (x.px[i] !== y.px[i]) return false;
  return true;
}

// ---------------------------------------------------------------------------
// ESCREVER
// ---------------------------------------------------------------------------

const temTransparencia = (px) => { for (let i = 3; i < px.length; i += 4) if (px[i] < 255) return true; return false; };
const ehCinza = (px) => { for (let i = 0; i < px.length; i += 4) if (px[i] !== px[i + 1] || px[i] !== px[i + 2]) return false; return true; };

/** Põe sobre fundo branco (como o alpha_composite do Pillow). */
function sobreBranco(px) {
  const out = new Uint8ClampedArray(px.length);
  for (let i = 0; i < px.length; i += 4) {
    const a = px[i + 3];
    for (let k = 0; k < 3; k++) {
      // alpha_composite do Pillow: (src*a + dst*(255-a)) / 255 com arredondamento
      const v = px[i + k] * a + 255 * (255 - a) + 128;
      out[i + k] = (v + (v >> 8)) >> 8;
    }
    out[i + 3] = 255;
  }
  return out;
}

export async function canvasPara(px, w, h, tipo, qualidade) {
  const c = new OffscreenCanvas(w, h);
  c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(px), w, h), 0, 0);
  return new Uint8Array(await (await c.convertToBlob({ type: tipo, quality: qualidade })).arrayBuffer());
}

/** Troca os cabeçalhos APP do JPG do navegador pelos do programa: JFIF com DPI, EXIF e perfil de cor. */
function cabecalhosJpeg(jpg, { dpi, exif, icc }) {
  let pos = 2;
  while (pos + 4 <= jpg.length && jpg[pos] === 0xff && jpg[pos + 1] >= 0xe0 && jpg[pos + 1] <= 0xef) pos += 2 + ((jpg[pos + 2] << 8) | jpg[pos + 3]);
  const [dx, dy] = dpi ? dpi.map((v) => round_py(v)) : [0, 0];
  const comDpi = dx > 0 && dy > 0;
  const jfif = concat([txt("JFIF\0"), new Uint8Array([1, 1, comDpi ? 1 : 0]), be16(comDpi ? dx : 1), be16(comDpi ? dy : 1), new Uint8Array([0, 0])]);
  const seg = (m, c) => concat([new Uint8Array([0xff, m]), be16(c.length + 2), c]);
  const partes = [new Uint8Array([0xff, 0xd8]), seg(0xe0, jfif)];
  if (exif) partes.push(seg(0xe1, exif));
  if (icc) {
    const n = Math.ceil(icc.length / 65519);
    for (let i = 0; i < n; i++) partes.push(seg(0xe2, concat([txt("ICC_PROFILE\0"), new Uint8Array([i + 1, n]), icc.subarray(i * 65519, (i + 1) * 65519)])));
  }
  partes.push(jpg.subarray(pos));
  return concat(partes);
}

function filtrarLinhas(px, w, h, canais) {
  const lb = w * canais, out = new Uint8Array(h * (lb + 1));
  const tentativa = new Uint8Array(lb);
  for (let y = 0; y < h; y++) {
    const lin = px.subarray(y * lb, (y + 1) * lb), ant = y ? px.subarray((y - 1) * lb, y * lb) : null;
    let melhor = -1, menor = Infinity;
    for (let f = 0; f < 5; f++) {
      let soma = 0;
      for (let i = 0; i < lb; i++) {
        const a = i >= canais ? lin[i - canais] : 0, b = ant ? ant[i] : 0, c = ant && i >= canais ? ant[i - canais] : 0;
        const v = (lin[i] - [0, a, b, (a + b) >> 1, paeth(a, b, c)][f]) & 255;
        soma += v < 128 ? v : 256 - v;
        if (soma >= menor) break;
      }
      if (soma < menor) { menor = soma; melhor = f; }
    }
    out[y * (lb + 1)] = melhor;
    for (let i = 0; i < lb; i++) {
      const a = i >= canais ? lin[i - canais] : 0, b = ant ? ant[i] : 0, c = ant && i >= canais ? ant[i - canais] : 0;
      tentativa[i] = (lin[i] - [0, a, b, (a + b) >> 1, paeth(a, b, c)][melhor]) & 255;
    }
    out.set(tentativa, y * (lb + 1) + 1);
  }
  return out;
}

/** px RGBA -> amostras no modo pedido ("RGB", "RGBA", "L", "LA"). */
function amostrar(px, modo) {
  const canais = { RGB: 3, RGBA: 4, L: 1, LA: 2 }[modo];
  const out = new Uint8Array((px.length / 4) * canais);
  for (let i = 0, o = 0; i < px.length; i += 4) {
    if (modo === "RGBA") { out[o++] = px[i]; out[o++] = px[i + 1]; out[o++] = px[i + 2]; out[o++] = px[i + 3]; }
    else if (modo === "RGB") { out[o++] = px[i]; out[o++] = px[i + 1]; out[o++] = px[i + 2]; }
    else if (modo === "L") out[o++] = px[i];
    else { out[o++] = px[i]; out[o++] = px[i + 3]; }
  }
  return out;
}

export async function escreverPng(px, w, h, modo, { dpi, exif, icc }) {
  const canais = { RGB: 3, RGBA: 4, L: 1, LA: 2 }[modo];
  const tipo = { RGB: 2, RGBA: 6, L: 0, LA: 4 }[modo];
  const partes = [txt("\x89PNG\r\n\x1a\n"), blocoPng("IHDR", concat([be32(w), be32(h), new Uint8Array([8, tipo, 0, 0, 0])]))];
  if (icc) partes.push(blocoPng("iCCP", concat([txt("ICC Profile\0\0"), await comprimir(icc)])));
  if (dpi) partes.push(blocoPng("pHYs", concat([be32(Math.floor(dpi[0] / 0.0254 + 0.5)), be32(Math.floor(dpi[1] / 0.0254 + 0.5)), new Uint8Array([1])])));
  if (exif) partes.push(blocoPng("eXIf", exif[0] === 0x45 && exif[4] === 0 ? exif.subarray(6) : exif));
  const z = await comprimir(filtrarLinhas(amostrar(px, modo), w, h, canais));
  for (let i = 0; i < z.length; i += 65536) partes.push(blocoPng("IDAT", z.subarray(i, i + 65536)));
  partes.push(blocoPng("IEND", new Uint8Array(0)));
  return concat(partes);
}

/** BMP exatamente como o Pillow grava (cabeçalho de 40 bytes, linhas de baixo para cima). */
export function escreverBmp(px, w, h, modo, { dpi }) {
  const bits = { L: 8, RGB: 24, RGBA: 32 }[modo];
  const cores = modo === "L" ? 256 : 0;
  const ppm = (dpi || [96, 96]).map((x) => Math.floor(x * 39.3701 + 0.5));
  const passo = (((w * bits + 7) >> 3) + 3) & ~3;
  const imagem = passo * h;
  const offset = 14 + 40 + cores * 4;
  const out = new Uint8Array(offset + imagem);
  out.set(concat([txt("BM"), le32(offset + imagem), le32(0), le32(offset), le32(40), le32(w), le32(h), le16(1), le16(bits),
    le32(0), le32(imagem), le32(ppm[0]), le32(ppm[1]), le32(cores), le32(cores)]), 0);
  if (cores) for (let i = 0; i < 256; i++) out.set([i, i, i, 0], 54 + i * 4);
  for (let y = 0; y < h; y++) {
    let o = offset + (h - 1 - y) * passo;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (bits === 8) out[o++] = px[i];
      else { out[o++] = px[i + 2]; out[o++] = px[i + 1]; out[o++] = px[i]; if (bits === 32) out[o++] = px[i + 3]; }
    }
  }
  return out;
}

export async function escreverTiff(px, w, h, modo, { dpi, icc, exif }) {
  const canais = { RGB: 3, RGBA: 4, L: 1, LA: 2 }[modo];
  const amostras = amostrar(px, modo);
  const lb = w * canais;
  const porFaixa = Math.max(1, Math.floor(65536 / lb));
  const faixas = [];
  for (let y = 0; y < h; y += porFaixa) faixas.push(await comprimir(amostras.subarray(y * lb, Math.min(h, y + porFaixa) * lb)));
  // monta: cabeçalho, faixas, valores longos, IFD
  const entradas = [];
  const longos = [];
  let pos = 8 + faixas.reduce((s, f) => s + f.length + (f.length & 1), 0);
  const offsFaixas = [];
  { let p = 8; for (const f of faixas) { offsFaixas.push(p); p += f.length + (f.length & 1); } }
  const add = (tag, tipo, valores) => entradas.push({ tag, tipo, valores });
  add(256, 4, [w]); add(257, 4, [h]);
  add(258, 3, Array(canais).fill(8));
  add(259, 3, [8]);
  add(262, 3, [modo === "L" || modo === "LA" ? 1 : 2]);
  add(273, 4, offsFaixas);
  add(277, 3, [canais]);
  add(278, 4, [porFaixa]);
  add(279, 4, faixas.map((f) => f.length));
  if (dpi) { add(282, 5, [[Math.round(dpi[0] * 1000), 1000]]); add(283, 5, [[Math.round(dpi[1] * 1000), 1000]]); }
  add(284, 3, [1]);
  if (dpi) add(296, 3, [2]);
  if (modo === "RGBA" || modo === "LA") add(338, 3, [2]);
  if (icc) add(34675, 7, [icc]);
  if (exif) {
    // como o Pillow: as marcas principais do EXIF (orientação, câmera, data...) entram no próprio TIFF
    try {
      const base = exif[0] === 0x45 && exif[4] === 0 ? exif.subarray(6) : exif;
      const t = lerTiff(base);
      const tags = t.ler(t.primeiro).tags;
      for (const tag of [270, 271, 272, 274, 305, 306, 315, 33432]) {
        const v = tags.get(tag);
        if (!v) continue;
        if (tag === 274) add(274, 3, [v[0]]);
        else if (v[0] instanceof Uint8Array) add(tag, 2, [v[0]]);
      }
      entradas.sort((a, b) => a.tag - b.tag);
    } catch { /* EXIF estranho: fica sem */ }
  }
  const blocoValor = (e) => {
    if (e.tipo === 3) return concat(e.valores.map(le16));
    if (e.tipo === 4) return concat(e.valores.map(le32));
    if (e.tipo === 5) return concat(e.valores.flatMap(([a, b]) => [le32(a), le32(b)]));
    return e.valores[0];
  };
  const qtd = (e) => (e.tipo === 7 || e.tipo === 2 ? e.valores[0].length : e.valores.length);
  for (const e of entradas) {
    const v = blocoValor(e);
    if (v.length > 4) { e.pos = pos; longos.push(v); if (v.length & 1) longos.push(new Uint8Array(1)); pos += v.length + (v.length & 1); }
    else e.inline = concat([v, new Uint8Array(4 - v.length)]);
  }
  const ifdPos = pos;
  const ifd = [le16(entradas.length)];
  for (const e of entradas) ifd.push(le16(e.tag), le16(e.tipo), le32(qtd(e)), e.inline || le32(e.pos));
  ifd.push(le32(0));
  const partes = [txt("II*\0"), le32(ifdPos)];
  for (const f of faixas) { partes.push(f); if (f.length & 1) partes.push(new Uint8Array(1)); }
  return concat([...partes, ...longos, ...ifd]);
}

/** WEBP sem perda (pixels exatos), com perfil de cor e EXIF (blocos ICCP/EXIF do formato estendido). */
export function escreverWebp(px, w, h, { icc, exif }) {
  const { dados: d, temAlfa } = webpSemPerda(px, w, h);
  if (!icc && !exif) return d;
  const imagem = d.subarray(12);
  const bloco = (t, c) => concat([txt(t), le32(c.length), c, c.length & 1 ? new Uint8Array(1) : new Uint8Array(0)]);
  const flags = (icc ? 0x20 : 0) | (temAlfa ? 0x10 : 0) | (exif ? 0x08 : 0);
  const le24 = (n) => new Uint8Array([n & 255, (n >> 8) & 255, (n >> 16) & 255]);
  const corpo = concat([bloco("VP8X", concat([new Uint8Array([flags, 0, 0, 0]), le24(w - 1), le24(h - 1)])),
    ...(icc ? [bloco("ICCP", icc)] : []), imagem,
    ...(exif ? [bloco("EXIF", exif[0] === 0x45 && exif[4] === 0 ? exif.subarray(6) : exif)] : [])]);
  return concat([txt("RIFF"), le32(corpo.length + 4), txt("WEBP"), corpo]);
}

export async function metadados(info) {
  let icc = info.icc || null;
  if (!icc && info.iccZ) { try { icc = await inflar(info.iccZ); } catch { icc = null; } }
  return { icc, exif: info.exif || null, dpi: info.dpi ? info.dpi.map(Number) : null };
}

/** Igual ao converter_bytes do programa: devolve {dados, convertida, avisos}. */
export async function converter_bytes(dados, formato_tela) {
  const alvo = FORMATOS_SAIDA[formato_tela][0];
  const info = identificar(dados);
  const avisos = [];
  if (info.formato === alvo) return { dados, convertida: false, avisos, info };
  if (info.quadros > 1) avisos.push(`tinha ${info.quadros} quadros (animação): só o 1º foi salvo`);
  const { largura: w, altura: h, px } = await decodificar(dados, info);
  const extras = await metadados(info);
  const transparente = temTransparencia(px);
  const cinza = ["L", "1", "I;16", "LA"].includes(info.modo) || (info.modo === "P" && ehCinza(px));
  let saida;
  if (alvo === "JPEG") {
    let pix = px;
    if (transparente) { pix = sobreBranco(px); avisos.push("a parte transparente ficou branca (JPG não tem transparência)"); }
    saida = cabecalhosJpeg(await canvasPara(pix, w, h, "image/jpeg", 1), extras);
  } else if (alvo === "PNG") {
    const modo = cinza && info.modo !== "P" ? (transparente ? "LA" : "L") : transparente ? "RGBA" : "RGB";
    saida = await escreverPng(px, w, h, modo, extras);
  } else if (alvo === "WEBP") {
    saida = escreverWebp(px, w, h, extras);
  } else if (alvo === "BMP") {
    const modo = info.modo === "L" || info.modo === "1" ? (transparente ? "RGBA" : "L") : transparente ? "RGBA" : "RGB";
    saida = escreverBmp(px, w, h, modo, extras);
  } else {
    const modo = cinza && info.modo !== "P" ? (transparente ? "LA" : "L") : transparente ? "RGBA" : "RGB";
    saida = await escreverTiff(px, w, h, modo, extras);
  }
  return { dados: saida, convertida: true, avisos, info };
}

/** Confere que o enchimento não mexeu na imagem. BMP e TIFF: o arquivo original está intacto no começo. */
async function conferir(dados, finais, alvo) {
  if (alvo === "TIFF" || alvo === "BMP") {
    for (let i = 0; i < dados.length; i++) if (finais[i] !== dados[i] && !(alvo === "BMP" && i >= 2 && i < 6)) return false;
    return true;
  }
  return mesmos_pixels(dados, finais);
}

/** Igual ao preparar_imagem do programa (sem gravar nada). */
export async function preparar_imagem(original, formato_tela, minimo) {
  const antes = original.length;
  const { dados, convertida, avisos } = await converter_bytes(original, formato_tela);
  const alvo = FORMATOS_SAIDA[formato_tela][0];
  let largura = 0, altura = 0, temAlfa = false;
  if (alvo === "WEBP") {
    const i = identificar(dados);
    largura = i.largura; altura = i.altura; temAlfa = i.modo === "RGBA";
  }
  const finais = engordar_bytes(dados, formato_tela, minimo, largura, altura, temAlfa);
  const engordou = finais.length !== dados.length;
  if (engordou && !await conferir(dados, finais, alvo)) throw new Error("a conferência achou diferença nos pixels; a imagem não foi salva");
  return { dados: finais, antes, convertido: dados.length, depois: finais.length, convertida, engordou, avisos };
}
