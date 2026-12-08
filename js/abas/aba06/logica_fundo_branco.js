// Aba 06 - Fundo branco: porta de entrada usada pelo "Ajustando Stills" e pelo editor (logica_fundo_branco.py).
// No site o motor é sempre o PRECISO (fundo_preciso.js), o mesmo que o programa usa com numpy + OpenCV.
//
// Imagens no formato do pillow.js: {largura, altura, canais, px}. Seleção = imagem L (255 = produto, 0 = fundo).
import { abrirComoPillow } from "../../nucleo/miniatura.js";
import { imagem, miniatura, redimensionar, recortar } from "../../nucleo/pillow.js";
import { rint } from "../../nucleo/cv.js";
import { LADO_ANALISE, detectar, aplicar } from "./fundo_preciso.js";
import { acharBordas } from "./logica_ajustar_vistas.js";
import { enquadrar_rgb } from "./logica_enquadrar.js";

export const FUNDO_SENS_PADRAO = 50;
export const BRANCO = [255, 255, 255];
const f32 = Math.fround;

/** point(_BINARIO): 0 abaixo de 128, 255 de 128 para cima. */
export function binaria(m) {
  return imagem(m.largura, m.altura, 1, Uint8Array.from(m.px, (v) => (v >= 128 ? 255 : 0)));
}

/** getbbox() de uma imagem L: [x0, y0, x1, y1] do que não é 0, ou null. */
export function caixaNaoZero(m, limite = 1) {
  const { largura: w, altura: h, px } = m;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (px[y * w + x] >= limite) {
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; y1 = y;
      }
    }
  }
  return x1 < 0 ? null : [x0, y0, x1 + 1, y1 + 1];
}

/** Seleção L -> guardada em 1 bit por pixel (guardar_mascara: 8x menos memória). */
export function guardar_mascara(m) {
  const n = m.largura * m.altura, bits = new Uint8Array((n + 7) >> 3);
  for (let i = 0; i < n; i++) if (m.px[i] >= 128) bits[i >> 3] |= 128 >> (i & 7);
  return { largura: m.largura, altura: m.altura, bits };
}

/** Seleção guardada -> L (0 ou 255), para usar; null continua null. */
export function usar_mascara(g) {
  if (!g) return null;
  const n = g.largura * g.altura, px = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (g.bits[i >> 3] & (128 >> (i & 7))) px[i] = 255;
  return imagem(g.largura, g.altura, 1, px);
}

/** Foto já aberta (RGB, em pé) -> cópia no tamanho da análise (thumbnail 1600 com BOX). */
export function fundo_preparar(img) {
  return miniatura(img, [LADO_ANALISE, LADO_ANALISE], "box");
}

/** Abre a foto (bytes) já reduzida, como fundo_abrir: draft 3200 + exif + transparência sobre branco. */
export async function fundo_abrir(dados) {
  return fundo_preparar(await abrirComoPillow(dados, [LADO_ANALISE * 2, LADO_ANALISE * 2], BRANCO));
}

/** Abre a foto e analisa (o que roda em segundo plano para cada foto da lista). */
export async function analisar_fundo_arquivo(dados, sens = FUNDO_SENS_PADRAO, vaos = false) {
  return detectar(await fundo_abrir(dados), sens, vaos);
}

/** Seleção (L) redimensionada para outro tamanho, continuando só 0 ou 255. */
export function mascara_no_tamanho(mascara, [w, h]) {
  if (mascara.largura === w && mascara.altura === h) return imagem(w, h, 1, mascara.px.slice());
  return binaria(redimensionar(mascara, [w, h], "bilinear"));
}

/** filter(MaxFilter(3)) numa imagem L (beirada repetida, como o Pillow faz com expand). */
function maximo3(m) {
  const { largura: w, altura: h, px } = m;
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let v = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = Math.min(h - 1, Math.max(0, y + dy)) * w;
        for (let dx = -1; dx <= 1; dx++) { const t = px[yy + Math.min(w - 1, Math.max(0, x + dx))]; if (t > v) v = t; }
      }
      out[y * w + x] = v;
    }
  }
  return imagem(w, h, 1, out);
}

/** Mostra a seleção: o fundo (que vai ficar branco) pintado de azul e a borda do produto em amarelo. */
export function desenhar_selecao(img, mascara, tinta = [38, 104, 214]) {
  const { largura: w, altura: h } = img;
  const m = binaria(redimensionar(mascara, [w, h], "bilinear"));
  const px = img.px.slice();
  const A = f32(0.6);
  for (let i = 0; i < w * h; i++) {
    if (m.px[i]) continue;
    for (let k = 0; k < 3; k++) {
      const a = px[i * 3 + k];
      px[i * 3 + k] = Math.trunc(f32(a + f32(A * (tinta[k] - a))));   // Image.blend(..., 0.6)
    }
  }
  let borda = acharBordas(m);
  borda = imagem(w, h, 1, Uint8Array.from(borda.px, (v) => (v ? 255 : 0)));
  if (Math.min(w, h) >= 300) borda = maximo3(borda);
  for (let i = 0; i < w * h; i++) if (borda.px[i]) { px[i * 3] = 255; px[i * 3 + 1] = 214; px[i * 3 + 2] = 64; }
  return imagem(w, h, 3, px);
}

/** Troca o fundo (foto RGB em pé, qualquer tamanho) -> [foto RGB, alfa L]. */
export function aplicar_fundo_branco(img, mascara, cor = BRANCO) {
  return aplicar(img, mascara, cor);
}

/**
 * Igual a enquadrar_no_fundo, mas antes troca o fundo da foto pela cor do fundo. img: RGB em pé, com a
 * transparência sobre BRANCO (_foto_em_pe_rgb). Retorna o quadro pronto (RGB).
 */
export function enquadrar_com_fundo_branco(img, mascara, largura, altura, pct_largura, pct_altura, fundo = BRANCO, cortar_bordas = true) {
  const w = mascara.largura, h = mascara.altura;
  const caixa = cortar_bordas ? caixaNaoZero(binaria(mascara)) : null;
  let pw, ph;
  if (caixa) {
    pw = (caixa[2] - caixa[0]) * img.largura / w;
    ph = (caixa[3] - caixa[1]) * img.altura / h;
  } else {
    pw = img.largura; ph = img.altura;
  }
  const escala = Math.min(largura * pct_largura / 100 / Math.max(1.0, pw), altura * pct_altura / 100 / Math.max(1.0, ph));
  const fator = Math.min(1.0, 2.0 * escala);
  if (fator < 0.9) {
    img = redimensionar(img, [Math.max(1, rint(img.largura * fator)), Math.max(1, rint(img.altura * fator))], "lanczos");
  }
  let [pronta, alfa] = aplicar_fundo_branco(img, mascara, fundo);
  if (cortar_bordas) {
    const c = caixaNaoZero(alfa, 25);
    if (c) pronta = recortar(pronta, c);
  }
  return enquadrar_rgb(pronta, largura, altura, pct_largura, pct_altura, fundo, false);
}
