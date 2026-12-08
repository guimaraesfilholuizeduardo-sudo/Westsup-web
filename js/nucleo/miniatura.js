// abrir_miniatura() do programa (nucleo/fotos.py), com os mesmos pixels do Pillow:
//     Image.open -> draft("RGB", (2t, 2t)) no JPEG -> exif_transpose -> fundo branco se tiver transparência
//     -> convert("RGB") -> thumbnail((t, t)).
// JPEG: leitor próprio (jpeg.js) igual à libjpeg-turbo, inclusive a leitura já reduzida.
// PNG/TIFF: leitores próprios (aba 09). Outros formatos: o navegador abre (WEBP sem perda, GIF e BMP
// dão os mesmos pixels; WEBP com perda e AVIF podem ter diferenças mínimas de decodificação).

import { identificar, lerTiff, blocoPng, concat } from "../abas/aba09/logica.js";
import { decodificar, comprimir } from "../abas/aba09/imagens.js";
import { decodificarJpeg, NaoSuportado } from "./jpeg.js";
import { imagem, miniatura, transpor, sobreCor, paraRgb, reduzir } from "./pillow.js";

export const TAMANHO_MINIATURA = 220;

/** Orientação gravada no EXIF (1 a 8); 1 quando não tem. */
export function orientacaoExif(dados, info) {
  try {
    let t, base = 0, d = dados;
    if (info.formato === "TIFF") t = lerTiff(dados, 0);
    else {
      if (!info.exif) return 1;
      d = info.exif;
      if (d[0] === 0x45 && d[1] === 0x78 && d[2] === 0x69 && d[3] === 0x66 && d[4] === 0 && d[5] === 0) base = 6;
      t = lerTiff(d, base);
    }
    const v = t.ler(t.primeiro).tags.get(274);
    const o = v ? v[0] : 1;
    return typeof o === "number" && o >= 1 && o <= 8 ? o : 1;
  } catch {
    return 1;
  }
}

/** Escala do draft do Pillow para JPEG: 1, 2, 4 ou 8. */
export function escalaDraft(largura, altura, pedido) {
  const e = Math.min(Math.floor(largura / pedido[0]), Math.floor(altura / pedido[1]));
  for (const s of [8, 4, 2, 1]) if (e >= s) return s;
  return 1;
}

/**
 * Abre a imagem inteira já como o Pillow faria antes do thumbnail (exif_transpose, transparência sobre o
 * fundo, convert("RGB")). Retorna imagem RGB.
 */
export async function abrirComoPillow(dados, rascunho = null, fundo = [255, 255, 255], info = identificar(dados)) {
  let img;
  if (info.formato === "JPEG") {
    const escala = rascunho ? escalaDraft(info.largura, info.altura, rascunho) : 1;
    try {
      const j = decodificarJpeg(dados, escala);
      img = imagem(j.largura, j.altura, j.modo === "L" ? 1 : 3, j.px);
    } catch (erro) {
      if (!(erro instanceof NaoSuportado)) throw erro;
      const r = await decodificar(dados, { ...info, formato: "JPEG-navegador" });
      img = paraRgb(imagem(r.largura, r.altura, 4, new Uint8Array(r.px.buffer, r.px.byteOffset, r.px.length)));
      if (escala > 1) img = reduzir(img, escala, escala);
    }
  } else {
    const r = await decodificar(dados, info);
    img = imagem(r.largura, r.altura, 4, new Uint8Array(r.px.buffer, r.px.byteOffset, r.px.length));
  }
  const o = orientacaoExif(dados, info);
  if (o !== 1) img = transpor(img, o);
  if (img.canais === 4) img = ["RGBA", "LA", "P"].includes(info.modo) ? sobreCor(img, fundo) : paraRgb(img);
  return paraRgb(img);
}

/** abrir_miniatura(caminho, tamanho): RGB que cabe num quadrado tamanho x tamanho. */
export async function abrir_miniatura(dados, tamanho = TAMANHO_MINIATURA) {
  const img = await abrirComoPillow(dados, [tamanho * 2, tamanho * 2]);
  return miniatura(img, [tamanho, tamanho]);
}

// ---------------------------------------------------------------------------
// PNG simples (para pôr miniaturas no Excel)
// ---------------------------------------------------------------------------

/** Imagem RGB -> bytes de um PNG (sem filtro; o conteúdo é o mesmo que o Pillow salvaria). */
export async function pngDe(img) {
  const { largura: w, altura: h, px } = img;
  const be32 = (n) => new Uint8Array([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);
  const linhas = new Uint8Array(h * (w * 3 + 1));
  for (let y = 0; y < h; y++) linhas.set(px.subarray(y * w * 3, (y + 1) * w * 3), y * (w * 3 + 1) + 1);
  return concat([
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    blocoPng("IHDR", concat([be32(w), be32(h), new Uint8Array([8, 2, 0, 0, 0])])),
    blocoPng("IDAT", await comprimir(linhas)),
    blocoPng("IEND", new Uint8Array(0)),
  ]);
}
