// Aba 06 - Lógica de "Ajustando vistas" (logica_ajustar_vistas.py): acha o produto na foto, tira as bordas
// lisas e enquadra. caixa_do_produto() acha onde o produto começa e termina (linhas e colunas com pelo menos
// 3% de pontos diferentes da cor da borda) e ajustar_vista() corta o produto, aproxima (zoom em %) e preenche
// a foto inteira no tamanho pedido, sem distorcer: o que sobra na proporção é cortado no centro ou "onde tem
// mais detalhe". Aceita, por foto, giro (0/90/180/270) e posição do corte (ajuste fino da tela).
// Mesmos pixels do Pillow (crop, rotate, resize BICUBIC/BOX/LANCZOS, ImageStat.median, FIND_EDGES).

import { imagem, redimensionar, miniatura, transpor } from "../../nucleo/pillow.js";
import { round_py } from "../aba09/logica.js";

export const VISTAS_PADRAO = { largura: 1080, altura: 1350, zoom: 0, posicao: "Centro", tolerancia: 30,
  formato: "JPG", qualidade: 95 };

const cinza = (r, g, b) => (r * 19595 + g * 38470 + b * 7471 + 0x8000) >>> 16;

/** Image.crop: o que fica fora da foto sai preto (zeros), como no Pillow. */
export function cortar(img, [x0, y0, x1, y1]) {
  const c = img.canais, w = x1 - x0, h = y1 - y0;
  const out = imagem(Math.max(0, w), Math.max(0, h), c);
  const xa = Math.max(0, x0), xb = Math.min(img.largura, x1);
  if (xb <= xa) return out;
  for (let y = Math.max(0, y0); y < Math.min(img.altura, y1); y++) {
    const s = (y * img.largura + xa) * c;
    out.px.set(img.px.subarray(s, s + (xb - xa) * c), ((y - y0) * w + (xa - x0)) * c);
  }
  return out;
}

/** convert("L") de uma imagem RGB. */
export function paraCinza(img) {
  if (img.canais === 1) return img;
  const n = img.largura * img.altura, out = imagem(img.largura, img.altura, 1), p = img.px;
  for (let i = 0; i < n; i++) out.px[i] = cinza(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
  return out;
}

/** Cor que domina a beirada da foto (normalmente o branco da borda). */
export function cor_da_borda(img) {
  const { largura: w, altura: h } = img;
  const faixa = Math.max(2, Math.floor(Math.min(w, h) / 200));
  const tiras = [cortar(img, [0, 0, w, faixa]), cortar(img, [0, h - faixa, w, h]),
    transpor(cortar(img, [0, 0, faixa, h]), 8), transpor(cortar(img, [w - faixa, 0, w, h]), 8)];
  const largura = Math.max(...tiras.map((t) => t.largura));
  // junta = as 4 tiras (redimensionadas para a mesma largura) uma embaixo da outra; só conta o histograma
  const hist = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
  for (const t of tiras) {
    const r = redimensionar(t, [largura, faixa], "bicubic");
    for (let i = 0; i < r.px.length; i += 3) { hist[0][r.px[i]]++; hist[1][r.px[i + 1]]++; hist[2][r.px[i + 2]]++; }
  }
  const metade = Math.floor((largura * faixa * 4) / 2);
  return hist.map((hh) => {
    let s = 0, j = 0;
    for (; j < 256; j++) { s += hh[j]; if (s > metade) break; }
    return Math.min(j, 255);
  });
}

/** Onde o produto está (sem as bordas lisas em volta): [x0, y0, x1, y1]. */
export function caixa_do_produto(img, tolerancia = 30, minimo = 0.03) {
  const { largura: w, altura: h, px } = img;
  const fundo = cor_da_borda(img);
  const mascara = imagem(w, h, 1);
  for (let i = 0, n = w * h; i < n; i++) {
    const v = cinza(Math.abs(px[i * 3] - fundo[0]), Math.abs(px[i * 3 + 1] - fundo[1]), Math.abs(px[i * 3 + 2] - fundo[2]));
    mascara.px[i] = v > tolerancia ? 255 : 0;
  }
  const linhas = redimensionar(mascara, [1, h], "box").px;
  const colunas = redimensionar(mascara, [w, 1], "box").px;
  const corte = 255 * minimo;
  let y0 = -1, y1 = -1, x0 = -1, x1 = -1;
  for (let i = 0; i < h; i++) if (linhas[i] > corte) { if (y0 < 0) y0 = i; y1 = i; }
  for (let i = 0; i < w; i++) if (colunas[i] > corte) { if (x0 < 0) x0 = i; x1 = i; }
  if (x0 < 0 || y0 < 0) return [0, 0, w, h];
  x1 += 1; y1 += 1;
  // onde havia borda, entra um pouquinho a mais (tira a linha de transição/sombra)
  const folga_x = Math.max(2, round_py(w * 0.006)), folga_y = Math.max(2, round_py(h * 0.006));
  if (x0 > 0) x0 = Math.min(x0 + folga_x, x1 - 1);
  if (x1 < w) x1 = Math.max(x1 - folga_x, x0 + 1);
  if (y0 > 0) y0 = Math.min(y0 + folga_y, y1 - 1);
  if (y1 < h) y1 = Math.max(y1 - folga_y, y0 + 1);
  return [x0, y0, x1, y1];
}

/** filter(ImageFilter.FIND_EDGES) numa imagem L (a beirada fica igual à original). */
export function acharBordas(img) {
  const { largura: w, altura: h, px } = img;
  if (w < 3 || h < 3) return imagem(w, h, 1, px.slice());
  const out = imagem(w, h, 1, px.slice());
  const o = out.px;
  for (let y = 1; y < h - 1; y++) {
    const a = (y - 1) * w, b = y * w, c = (y + 1) * w;
    for (let x = 1; x < w - 1; x++) {
      const s = 8 * px[b + x] - px[a + x - 1] - px[a + x] - px[a + x + 1] - px[b + x - 1] - px[b + x + 1]
        - px[c + x - 1] - px[c + x] - px[c + x + 1];
      o[b + x] = s < 0 ? 0 : s > 255 ? 255 : s;
    }
  }
  return out;
}

/** Onde a janela de corte pega mais "desenho" do produto (0 = começo, 1 = fim). */
export function posicao_mais_detalhe(img, horizontal, tamanho_janela) {
  const pequena = miniatura(paraCinza(img), [300, 300]);
  const bordas = acharBordas(pequena);
  const n = horizontal ? pequena.largura : pequena.altura;
  const perfil = redimensionar(bordas, horizontal ? [n, 1] : [1, n], "box").px;
  const total = perfil.length;
  const janela = Math.max(1, Math.min(total, round_py(total * tamanho_janela)));
  if (janela >= total) return 0.5;
  let soma = 0;
  for (let i = 0; i < janela; i++) soma += perfil[i];
  let melhor = soma, inicio = 0;
  for (let i = 1; i < total - janela + 1; i++) {
    soma += perfil[i + janela - 1] - perfil[i - 1];
    if (soma > melhor) { melhor = soma; inicio = i; }
  }
  return inicio / (total - janela);
}

/** rotate(-rot, expand=True) para 90/180/270 (gira no sentido do relógio). */
function girar(img, rot) {
  return transpor(img, { 90: 6, 180: 3, 270: 8 }[rot]);
}

/**
 * ajustar_vista(img, ...) com img já aberta como RGB (exif_transpose e transparência sobre branco feitos).
 * ajuste (opcional, por foto): {rot: 0/90/180/270, px: 0..1, py: 0..1}. Retorna {pronta, info}.
 */
export function ajustar_vista(img, largura, altura, zoom = 0, posicao = "Centro", tolerancia = 30, ajuste = null) {
  ajuste = ajuste || {};
  const caixa = caixa_do_produto(img, tolerancia);
  let produto = cortar(img, caixa);
  const rot = (((ajuste.rot || 0) % 360) + 360) % 360;
  if (rot) produto = girar(produto, rot);
  const cw = produto.largura, ch = produto.altura;
  const proporcao = largura / altura;
  let w, h;
  if (cw / ch > proporcao) { w = ch * proporcao; h = ch; } else { w = cw; h = cw / proporcao; }
  const fator = 1 / (1 + Math.max(0.0, zoom) / 100);
  w *= fator; h *= fator;
  let px = ajuste.px, py = ajuste.py;
  const onde = posicao.startsWith("Onde");
  if (px === undefined || px === null) px = onde ? posicao_mais_detalhe(produto, true, w / cw) : 0.5;
  if (py === undefined || py === null) py = onde ? posicao_mais_detalhe(produto, false, h / ch) : 0.5;
  const x = (cw - w) * px, y = (ch - h) * py;
  const janela = [x, y, x + w, y + h];
  const pronta = redimensionar(cortar(produto, janela.map(round_py)), [largura, altura], "lanczos");
  return { pronta, info: { imagem: img, caixa, rot, produto, janela, px, py, pode_x: cw - w > 1, pode_y: ch - h > 1 } };
}
