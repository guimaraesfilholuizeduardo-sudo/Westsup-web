// Aba 06 - Enquadrar (logica_enquadrar.py): põe a foto do produto no centro de um fundo liso, no tamanho e
// margem do site. Usada pelas sub-abas "Ajustando Stills" (5) e "Ajustando vistas" (6).
//     enquadrar_no_fundo()   foto -> nova foto largura x altura, fundo liso, produto centralizado ocupando no
//                            máximo pct_largura% x pct_altura%, sem distorcer (antes tira as bordas claras)
//     salvar_enquadrada()    bytes do arquivo com o MESMO NOME da original (formato da original ou JPG/PNG;
//                            o que não dá para gravar vira JPG), mantendo o perfil de cor (ICC)
// Pixels idênticos aos do Pillow; JPG idêntico byte a byte (jpeg_encoder.js). PNG/TIFF/BMP com os mesmos
// pixels; WEBP com perda sai do gravador do navegador (pode ter diferenças mínimas).

import { imagem, redimensionar, recortar } from "../../nucleo/pillow.js";
import { abrirComoPillow } from "../../nucleo/miniatura.js";
import { codificarJpeg } from "../../nucleo/jpeg_encoder.js";
import { identificar, round_py, concat } from "../aba09/logica.js";
import { escreverPng, escreverTiff, escreverBmp, canvasPara, metadados } from "../aba09/imagens.js";

export const ENQUADRAR_PADRAO = { largura: 928, altura: 1152, pct_largura: 63, pct_altura: 69,
  fundo: "#ffffff", formato: "Igual à original", qualidade: 95 };

export const FORMATOS = ["Igual à original", "JPG", "PNG"];

/** "#RRGGBB" -> [r, g, b]; erro com a mesma mensagem do programa se for inválido. */
export function cor_rgb(texto) {
  const t = texto.trim().replace(/^#+/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(t)) throw new Error("Cor inválida. Use o formato #RRGGBB (ex.: #FFFFFF).");
  return [0, 2, 4].map((i) => parseInt(t.slice(i, i + 2), 16));
}

/** Caixa (x0, y0, x1, y1) do que não é quase branco (convert("L") < limite); null se tudo é claro. */
export function caixaEscura(img, limite = 245) {
  const { largura: w, altura: h, px } = img;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    let o = y * w * 3, primeiro = -1, ultimo = -1;
    for (let x = 0; x < w; x++, o += 3) {
      if (((px[o] * 19595 + px[o + 1] * 38470 + px[o + 2] * 7471 + 0x8000) >>> 16) < limite) {
        if (primeiro < 0) primeiro = x;
        ultimo = x;
      }
    }
    if (primeiro < 0) continue;
    if (y < y0) y0 = y;
    y1 = y;
    if (primeiro < x0) x0 = primeiro;
    if (ultimo > x1) x1 = ultimo;
  }
  return x1 < 0 ? null : [x0, y0, x1 + 1, y1 + 1];
}

/** Tira as bordas brancas/quase brancas que já existem em volta do produto (imagem RGB). */
export function cortar_bordas_claras(img, limite = 245) {
  const c = caixaEscura(img, limite);
  if (c && !(c[0] === 0 && c[1] === 0 && c[2] === img.largura && c[3] === img.altura)) return recortar(img, c);
  return img;
}

/** Cola src (RGB) em dst (RGB) na posição (x, y), cortando o que sair para fora (Image.paste). */
export function colar(dst, src, x, y) {
  const xa = Math.max(0, x), ya = Math.max(0, y);
  const xb = Math.min(dst.largura, x + src.largura), yb = Math.min(dst.altura, y + src.altura);
  if (xb <= xa) return dst;
  for (let yy = ya; yy < yb; yy++) {
    const s = ((yy - y) * src.largura + (xa - x)) * 3;
    dst.px.set(src.px.subarray(s, s + (xb - xa) * 3), (yy * dst.largura + xa) * 3);
  }
  return dst;
}

/** Imagem RGB lisa de uma cor. */
export function lisa(largura, altura, fundo) {
  const q = imagem(largura, altura, 3);
  for (let i = 0; i < q.px.length; i += 3) { q.px[i] = fundo[0]; q.px[i + 1] = fundo[1]; q.px[i + 2] = fundo[2]; }
  return q;
}

/**
 * Parte de enquadrar_no_fundo depois de abrir: img já RGB (exif_transpose e transparência sobre o fundo feitos).
 */
export function enquadrar_rgb(img, largura, altura, pct_largura, pct_altura, fundo = [255, 255, 255], cortar_bordas = true) {
  if (cortar_bordas) img = cortar_bordas_claras(img);
  const max_l = Math.max(1, round_py(largura * pct_largura / 100));
  const max_a = Math.max(1, round_py(altura * pct_altura / 100));
  const escala = Math.min(max_l / img.largura, max_a / img.altura);
  const novo = [Math.max(1, round_py(img.largura * escala)), Math.max(1, round_py(img.altura * escala))];
  const produto = redimensionar(img, novo, "lanczos");
  return colar(lisa(largura, altura, fundo), produto, Math.floor((largura - novo[0]) / 2), Math.floor((altura - novo[1]) / 2));
}

/** Abre os bytes da foto como o Pillow (Image.open + exif_transpose + fundo na transparência + RGB). */
export async function abrir_para_enquadrar(dados, fundo = [255, 255, 255]) {
  const info = identificar(dados);
  const img = await abrirComoPillow(dados, null, fundo, info);
  const { icc } = await metadados(info);
  return { img, icc, info };
}

/** enquadrar_no_fundo(img, ...) a partir dos bytes do arquivo. Retorna {quadro, icc}. */
export async function enquadrar_no_fundo(dados, largura, altura, pct_largura, pct_altura, fundo = [255, 255, 255], cortar_bordas = true) {
  const { img, icc } = await abrir_para_enquadrar(dados, fundo);
  return { quadro: enquadrar_rgb(img, largura, altura, pct_largura, pct_altura, fundo, cortar_bordas), icc };
}

const GRAVAVEIS = [".jpg", ".jpeg", ".jfif", ".png", ".webp", ".tif", ".tiff", ".bmp"];

/** Nome do arquivo salvo: mesmo nome da original, extensão conforme o formato escolhido. */
export function nome_enquadrada(nome, formato) {
  const p = nome.lastIndexOf(".");
  const base = p > 0 ? nome.slice(0, p) : nome;
  let ext = p > 0 ? nome.slice(p) : "";
  if (formato === "JPG") ext = ".jpg";
  else if (formato === "PNG") ext = ".png";
  if (!GRAVAVEIS.includes(ext.toLowerCase())) ext = ".jpg";
  return base + ext;
}

function paraRgba(q) {
  const n = q.largura * q.altura, out = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { out[i * 4] = q.px[i * 3]; out[i * 4 + 1] = q.px[i * 3 + 1]; out[i * 4 + 2] = q.px[i * 3 + 2]; out[i * 4 + 3] = 255; }
  return out;
}

/** WEBP com perda pelo navegador, com o perfil de cor num bloco ICCP (formato estendido). */
async function webpComPerda(q, qualidade, icc) {
  const d = await canvasPara(paraRgba(q), q.largura, q.altura, "image/webp", Math.min(1, qualidade / 100));
  if (!icc || String.fromCharCode(...d.subarray(12, 16)) !== "VP8 ") return d;
  const txt = (s) => new Uint8Array([...s].map((c) => c.charCodeAt(0)));
  const le32 = (n) => new Uint8Array([n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255]);
  const le24 = (n) => new Uint8Array([n & 255, (n >> 8) & 255, (n >> 16) & 255]);
  const bloco = (t, c) => concat([txt(t), le32(c.length), c, new Uint8Array(c.length & 1)]);
  const corpo = concat([bloco("VP8X", concat([new Uint8Array([0x20, 0, 0, 0]), le24(q.largura - 1), le24(q.altura - 1)])),
    bloco("ICCP", icc), d.subarray(12)]);
  return concat([txt("RIFF"), le32(corpo.length + 4), txt("WEBP"), corpo]);
}

/** salvar_enquadrada(quadro, origem, ..., formato, qualidade, icc) -> {nome, dados}. */
export async function salvar_enquadrada(quadro, nomeOrigem, formato, qualidade, icc = null) {
  const nome = nome_enquadrada(nomeOrigem, formato);
  const ext = nome.slice(nome.lastIndexOf(".")).toLowerCase();
  const q = Math.trunc(Number(qualidade));
  let dados;
  if ([".jpg", ".jpeg", ".jfif"].includes(ext)) dados = codificarJpeg(quadro, { qualidade: q, icc });
  else if (ext === ".png") dados = await escreverPng(paraRgba(quadro), quadro.largura, quadro.altura, "RGB", { icc });
  else if (ext === ".webp") dados = await webpComPerda(quadro, q, icc);
  else if (ext === ".bmp") dados = escreverBmp(paraRgba(quadro), quadro.largura, quadro.altura, "RGB", {});
  else dados = await escreverTiff(paraRgba(quadro), quadro.largura, quadro.altura, "RGB", { icc });
  return { nome, dados };
}
