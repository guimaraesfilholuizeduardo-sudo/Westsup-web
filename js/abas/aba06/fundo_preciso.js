// Aba 06 - Fundo branco PRECISO (fundo_branco_preciso.py): separa o produto do fundo de estúdio e troca o
// fundo. Mesma conta do Python (numpy em float32 + OpenCV), passo a passo: as funções do OpenCV estão em
// nucleo/cv.js e as do numpy foram escritas aqui com a mesma ordem de contas e o mesmo arredondamento.
//
// Imagens: {w, h, c, d}. Foto = Float32Array intercalada (RGB, 0 a 255). Máscaras = Uint8Array de 0/1.
// A explicação do método está no Python (docstring de _criar_motor_preciso).

import * as cv from "../../nucleo/cv.js";
import { poligono } from "../../nucleo/desenho.js";

const f32 = Math.fround;
const { rint } = cv;

export const LADO_ANALISE = 1600;
export const REALCE_TOM = 3.0;
/** O que o site faz além do programa original (os testes de paridade desligam para comparar com o Python). */
export const ALEM_DO_PYTHON = { vaos: true };

// =============================================================================================
// numpy
// =============================================================================================

/** k-ésimo menor valor (quickselect; muda a ordem de 'a'). */
function selecionar(a, k) {
  let lo = 0, hi = a.length - 1;
  while (hi > lo) {
    const m = (lo + hi) >> 1;
    // mediana de três como pivô
    if (a[m] < a[lo]) { const t = a[m]; a[m] = a[lo]; a[lo] = t; }
    if (a[hi] < a[lo]) { const t = a[hi]; a[hi] = a[lo]; a[lo] = t; }
    if (a[hi] < a[m]) { const t = a[hi]; a[hi] = a[m]; a[m] = t; }
    const piv = a[m];
    let i = lo, j = hi;
    while (i <= j) {
      while (a[i] < piv) i++;
      while (a[j] > piv) j--;
      if (i <= j) { const t = a[i]; a[i] = a[j]; a[j] = t; i++; j--; }
    }
    if (k <= j) hi = j; else if (k >= i) lo = i; else return a[k];
  }
  return a[k];
}

/** np.median de float32 (no empate, média dos dois do meio em float32). */
export function medianaF32(v) {
  const n = v.length;
  if (!n) return NaN;
  const s = Float32Array.from(v);
  const m = n >> 1;
  const b = selecionar(s, m);
  if (n & 1) return b;
  let a = -Infinity;
  for (let i = 0; i < m; i++) if (s[i] > a) a = s[i];
  return f32(f32(a + b) / 2);
}

/** np.median de float64. */
function medianaF64(v) {
  const n = v.length;
  if (!n) return NaN;
  const s = Float64Array.from(v).sort();
  const m = n >> 1;
  return n & 1 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** np.percentile(float32, q) com q número do Python (resultado float32, interpolação linear). */
export function percentilF32(v, q) {
  const n = v.length;
  const s = Float32Array.from(v).sort();
  const qq = q / 100;
  const virtual = n * qq + (1 + qq * (1 - 1 - 1)) - 1;
  let ant, prox;
  if (virtual >= n - 1) { ant = prox = n - 1; } else if (virtual < 0) { ant = prox = 0; } else { ant = Math.floor(virtual); prox = ant + 1; }
  const gama = virtual - ant;
  const a = s[ant], b = s[prox];
  const dif = f32(b - a);
  return gama >= 0.5 ? f32(b - f32(dif * f32(1 - gama))) : f32(a + f32(dif * f32(gama)));
}

/** Soma de um vetor float32 como o numpy (soma em pares, blocos de 8). */
export function somaF32(a, ini = 0, n = a.length) {
  if (n < 8) {
    let r = -0;
    for (let i = 0; i < n; i++) r = f32(r + a[ini + i]);
    return r;
  }
  if (n <= 128) {
    const r = [];
    for (let j = 0; j < 8; j++) r.push(a[ini + j]);
    let i = 8;
    for (; i < n - (n % 8); i += 8) for (let j = 0; j < 8; j++) r[j] = f32(r[j] + a[ini + i + j]);
    let res = f32(f32(f32(r[0] + r[1]) + f32(r[2] + r[3])) + f32(f32(r[4] + r[5]) + f32(r[6] + r[7])));
    for (; i < n; i++) res = f32(res + a[ini + i]);
    return res;
  }
  let n2 = n >> 1;
  n2 -= n2 % 8;
  return f32(somaF32(a, ini, n2) + somaF32(a, ini + n2, n - n2));
}

const contar = (m) => { let s = 0; for (let i = 0; i < m.length; i++) s += m[i]; return s; };
const algum = (m) => { for (let i = 0; i < m.length; i++) if (m[i]) return true; return false; };
const mask = (w, h, d) => ({ w, h, c: 1, d });

/** Um canal de uma imagem intercalada. */
function canal(img, k) {
  const n = img.w * img.h, o = new Float32Array(n);
  for (let i = 0; i < n; i++) o[i] = img.d[i * img.c + k];
  return o;
}

/** Junta planos float32 numa imagem intercalada. */
function juntar(w, h, planos) {
  const c = planos.length, n = w * h, d = new Float32Array(n * c);
  for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) d[i * c + k] = planos[k][i];
  return { w, h, c, d };
}

const plano = (w, h, d) => ({ w, h, c: 1, d });
const borrar = (img, sigma) => (sigma > 0 ? cv.gaussianBlur(img, sigma) : img);

/** Recorte [y0:y1, x0:x1] de uma imagem intercalada (qualquer tipo). */
function recorte(img, y0, y1, x0, x1) {
  const { w, c, d } = img, rw = x1 - x0, rh = y1 - y0;
  const o = new d.constructor(rw * rh * c);
  for (let y = 0; y < rh; y++) o.set(d.subarray(((y0 + y) * w + x0) * c, ((y0 + y) * w + x1) * c), y * rw * c);
  return { w: rw, h: rh, c, d: o };
}

// =============================================================================================
// utilidades de imagem
// =============================================================================================

/** Imagem do Pillow ({largura, altura, canais 3, px}) -> foto float32. */
export function para_float(img) {
  return { w: img.largura, h: img.altura, c: 3, d: Float32Array.from(img.px) };
}

const L0 = f32(0.299), L1 = f32(0.587), L2 = f32(0.114);
/** Claridade (luma BT.601) de uma foto float32 de 3 canais. */
export function _lum(img) {
  const n = img.w * img.h, d = img.d, o = new Float32Array(n);
  for (let i = 0; i < n; i++) o[i] = f32(f32(f32(d[i * 3] * L0) + f32(d[i * 3 + 1] * L1)) + f32(d[i * 3 + 2] * L2));
  return o;
}
const lumCor = (c) => f32(f32(f32(c[0] * L0) + f32(c[1] * L1)) + f32(c[2] * L2));

/** Máscara da beirada da foto, com k px de largura. */
export function _anel(h, w, k) {
  const m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (y < k || y >= h - k || x < k || x >= w - k) m[y * w + x] = 1;
    }
  }
  return m;
}

/**
 * Espalha os valores conhecidos (peso ~1) para os desconhecidos (peso 0): "push-pull" em pirâmide.
 * valores: imagem float32 (1 a 3 canais); peso: Float32Array do tamanho da foto. Retorna imagem igual.
 */
export function preencher(valores, peso, ganho = 4.0) {
  const { w, h, c } = valores;
  const n = w * h;
  const v0 = new Float32Array(n * c);
  for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) v0[i * c + k] = f32(valores.d[i * c + k] * peso[i]);
  const pirV = [{ w, h, c, d: v0 }];
  const pirP = [plano(w, h, peso)];
  while (Math.min(pirP[pirP.length - 1].h, pirP[pirP.length - 1].w) > 8) {
    pirV.push(cv.pyrDown(pirV[pirV.length - 1]));
    pirP.push(cv.pyrDown(pirP[pirP.length - 1]));
  }
  let pmax = -Infinity;
  for (let i = 0; i < n; i++) if (peso[i] > pmax) pmax = peso[i];
  if (!(pmax > 0)) return { w, h, c, d: new Float32Array(n * c) };
  const pv = pirV[pirV.length - 1], pp = pirP[pirP.length - 1];
  const eps = f32(1e-6);
  let est = { w: pv.w, h: pv.h, c, d: new Float32Array(pv.d.length) };
  let vazio = false;
  for (let i = 0; i < pp.d.length; i++) {
    const q = Math.max(pp.d[i], eps);
    for (let k = 0; k < c; k++) est.d[i * c + k] = f32(pv.d[i * c + k] / q);
    if (pp.d[i] <= eps) vazio = true;
  }
  if (vazio) {
    const den = f32(Math.max(1e-6, somaF32(pp.d)));
    const media = [];
    for (let k = 0; k < c; k++) {
      let s = 0;
      for (let i = 0; i < pp.d.length; i++) s = f32(s + pv.d[i * c + k]);
      media.push(f32(s / den));
    }
    for (let i = 0; i < pp.d.length; i++) if (pp.d[i] <= eps) for (let k = 0; k < c; k++) est.d[i * c + k] = media[k];
  }
  const g = f32(ganho);
  for (let nivel = pirV.length - 2; nivel >= 0; nivel--) {
    const pl = pirP[nivel], vl = pirV[nivel];
    const cima = cv.pyrUp(est, pl.w, pl.h);
    const o = new Float32Array(vl.d.length);
    for (let i = 0; i < pl.d.length; i++) {
      const p = pl.d[i], q = Math.max(p, eps);
      let a = f32(p * g);
      a = a < 0 ? 0 : a > 1 ? 1 : a;
      const b = f32(1 - a);
      for (let k = 0; k < c; k++) {
        const local = f32(vl.d[i * c + k] / q);
        o[i * c + k] = f32(f32(a * local) + f32(b * cima.d[i * c + k]));
      }
    }
    est = { w: pl.w, h: pl.h, c, d: o };
  }
  const lim = f32(0.999);
  for (let i = 0; i < n; i++) if (peso[i] >= lim) for (let k = 0; k < c; k++) est.d[i * c + k] = valores.d[i * c + k];
  return est;
}

/** Cor que mais aparece numa lista de pixels (Float32Array N*3) -> [cor float32, fração perto dela]. */
export function _cor_dominante(px) {
  const N = px.length / 3;
  if (!N) return [[255, 255, 255], 0.0];
  let suave = new Float32Array(32 * 32 * 32);
  for (let i = 0; i < N; i++) {
    const q = (v) => Math.min(31, Math.max(0, Math.floor(v / 8)));
    suave[(q(px[i * 3]) * 32 + q(px[i * 3 + 1])) * 32 + q(px[i * 3 + 2])]++;
  }
  for (let eixo = 0; eixo < 3; eixo++) {
    const passo = eixo === 0 ? 1024 : eixo === 1 ? 32 : 1;
    const novo = new Float32Array(suave.length);
    for (let i = 0; i < suave.length; i++) {
      const pos = Math.floor(i / passo) % 32;
      const ant = i + ((pos + 31) % 32 - pos) * passo, prox = i + ((pos + 1) % 32 - pos) * passo;
      novo[i] = f32(f32(suave[i] + suave[ant]) + suave[prox]);
    }
    suave = novo;
  }
  let b = 0;
  for (let i = 1; i < suave.length; i++) if (suave[i] > suave[b]) b = i;
  const centro = [Math.floor(b / 1024) * 8 + 4, (Math.floor(b / 32) % 32) * 8 + 4, (b % 32) * 8 + 4];
  const perto = new Uint8Array(N);
  let qtd = 0;
  for (let i = 0; i < N; i++) {
    let m = 0;
    for (let k = 0; k < 3; k++) m = Math.max(m, Math.abs(f32(px[i * 3 + k] - centro[k])));
    if (m <= 22) { perto[i] = 1; qtd++; }
  }
  const cor = [];
  for (let k = 0; k < 3; k++) {
    const col = new Float32Array(qtd || N);
    let j = 0;
    for (let i = 0; i < N; i++) if (!qtd || perto[i]) col[j++] = px[i * 3 + k];
    cor.push(medianaF32(col));
  }
  return [cor, qtd / N];
}

/** Partes da máscara que encostam nas sementes (vizinhança 4 ou 8). */
export function _componentes_que_tocam(m, sementes, w, h, viz = 4) {
  const r = cv.componentes(mask(w, h, m), viz);
  const out = new Uint8Array(w * h);
  if (r.n <= 1) return out;
  const sel = new Uint8Array(r.n);
  for (let i = 0; i < m.length; i++) if (sementes[i] && m[i]) sel[r.rotulos[i]] = 1;
  sel[0] = 0;
  for (let i = 0; i < m.length; i++) out[i] = sel[r.rotulos[i]];
  return out;
}

/** Tira da máscara os pedaços com menos de 'minimo' pixels. */
export function _sem_pedacos_pequenos(m, minimo, w, h, viz = 8) {
  const r = cv.componentes(mask(w, h, m), viz);
  if (r.n <= 1) return Uint8Array.from(m, (v) => (v ? 1 : 0));
  const fica = new Uint8Array(r.n);
  for (let k = 1; k < r.n; k++) fica[k] = r.areas[k] >= minimo ? 1 : 0;
  const out = new Uint8Array(w * h);
  for (let i = 0; i < m.length; i++) out[i] = fica[r.rotulos[i]];
  return out;
}

/** Tamanho da variação por pixel (Sobel normalizado). */
export function _gradiente(x, w, h) {
  const gx = cv.sobel8(plano(w, h, x), 1).d, gy = cv.sobel8(plano(w, h, x), 0).d;
  const o = new Float32Array(w * h);
  for (let i = 0; i < o.length; i++) o[i] = f32(Math.sqrt(f32(f32(gx[i] * gx[i]) + f32(gy[i] * gy[i]))));
  return o;
}

// mínimos quadrados (np.linalg.lstsq) por QR de Householder em float64
function minimosQuadrados(A, linhas, cols, b) {
  const a = Float64Array.from(A), y = Float64Array.from(b);
  for (let k = 0; k < cols; k++) {
    let nrm = 0;
    for (let i = k; i < linhas; i++) nrm = Math.hypot(nrm, a[i * cols + k]);
    if (nrm === 0) continue;
    if (a[k * cols + k] < 0) nrm = -nrm;
    for (let i = k; i < linhas; i++) a[i * cols + k] /= nrm;
    a[k * cols + k] += 1;
    for (let j = k + 1; j < cols; j++) {
      let s = 0;
      for (let i = k; i < linhas; i++) s += a[i * cols + k] * a[i * cols + j];
      s = -s / a[k * cols + k];
      for (let i = k; i < linhas; i++) a[i * cols + j] += s * a[i * cols + k];
    }
    let s = 0;
    for (let i = k; i < linhas; i++) s += a[i * cols + k] * y[i];
    s = -s / a[k * cols + k];
    for (let i = k; i < linhas; i++) y[i] += s * a[i * cols + k];
    a[k * cols + k] = -nrm;
  }
  const x = new Float64Array(cols);
  for (let k = cols - 1; k >= 0; k--) {
    let s = y[k];
    for (let j = k + 1; j < cols; j++) s -= a[k * cols + j] * x[j];
    x[k] = a[k * cols + k] ? s / a[k * cols + k] : 0;
  }
  return x;
}

const potF32 = (x, i) => (i === 0 ? 1 : i === 1 ? x : i === 2 ? f32(x * x) : f32(x * x * x));

/** Superfície suave (polinômio de grau 3) do brilho do fundo, com pesos de Tukey. */
export function _ajuste_robusto(lum, m, w, h, grau = 3, iteracoes = 5, amostras = 40000) {
  let ys = [], xs = [];
  for (let i = 0; i < m.length; i++) if (m[i]) { ys.push((i / w) | 0); xs.push(i % w); }
  if (ys.length < 50) {
    let valor = 240.0;
    if (ys.length) valor = medianaF32(ys.map((y, k) => lum[y * w + xs[k]]));
    return new Float32Array(w * h).fill(valor);
  }
  if (ys.length > amostras) {
    const passo = (ys.length - 1) / (amostras - 1);
    const idx = [];
    for (let i = 0; i < amostras; i++) idx.push(i === amostras - 1 ? ys.length - 1 : Math.trunc(i * passo));
    ys = idx.map((i) => ys[i]); xs = idx.map((i) => xs[i]);
  }
  const N = ys.length;
  const termos = [];
  for (let i = 0; i <= grau; i++) for (let j = 0; j <= grau - i; j++) termos.push([i, j]);
  const T = termos.length;
  const A = new Float64Array(N * T), v = new Float64Array(N);
  const dx = Math.max(1, w - 1), dy = Math.max(1, h - 1);
  const pot = (x, i) => (i === 0 ? 1 : i === 1 ? x : i === 2 ? x * x : x ** i);
  for (let r = 0; r < N; r++) {
    const x = xs[r] / dx * 2 - 1, y = ys[r] / dy * 2 - 1;
    termos.forEach(([i, j], t) => { A[r * T + t] = pot(x, i) * pot(y, j); });
    v[r] = lum[ys[r] * w + xs[r]];
  }
  let pesos = new Float64Array(N).fill(1);
  let coef = new Float64Array(T);
  for (let it = 0; it < iteracoes; it++) {
    const As = new Float64Array(N * T), vs = new Float64Array(N);
    for (let r = 0; r < N; r++) {
      const sw = Math.sqrt(pesos[r]);
      for (let t = 0; t < T; t++) As[r * T + t] = A[r * T + t] * sw;
      vs[r] = v[r] * sw;
    }
    coef = minimosQuadrados(As, N, T, vs);
    const res = new Float64Array(N);
    const abs = [];
    for (let r = 0; r < N; r++) {
      let s = 0;
      for (let t = 0; t < T; t++) s += A[r * T + t] * coef[t];
      res[r] = v[r] - s;
      if (pesos[r] > 0) abs.push(Math.abs(res[r]));
    }
    const s = abs.length ? 1.4826 * medianaF64(abs) + 0.5 : 1.0;
    for (let r = 0; r < N; r++) {
      const u = res[r] / (4.685 * s);
      pesos[r] = Math.abs(u) < 1 ? (1 - u ** 2) ** 2 : 0.0;
    }
  }
  const hs = Math.max(2, Math.floor(h / 8)), ws = Math.max(2, Math.floor(w / 8));
  const sup = new Float32Array(hs * ws);
  const ex = f32(Math.max(1, ws - 1)), ey = f32(Math.max(1, hs - 1));
  const gxs = [], gys = [];
  for (let x = 0; x < ws; x++) gxs.push(f32(f32(f32(x / ex) * 2) - 1));
  for (let y = 0; y < hs; y++) gys.push(f32(f32(f32(y / ey) * 2) - 1));
  termos.forEach(([i, j], t) => {
    const c = f32(coef[t]);
    for (let y = 0; y < hs; y++) {
      const py = potF32(gys[y], j);
      for (let x = 0; x < ws; x++) sup[y * ws + x] = f32(sup[y * ws + x] + f32(f32(c * potF32(gxs[x], i)) * py));
    }
  });
  return cv.resizeLinearF32(plano(ws, hs, sup), w, h).d;
}

// =============================================================================================
// tolerâncias
// =============================================================================================
export function tolerancias(sens) {
  const s = Math.max(1.0, Math.min(100.0, Number(sens)));
  return {
    tom: 2.2 + 0.06 * s,
    claro: 3.0 + 0.05 * s,
    liso: 3.0 + 0.04 * s,
    escuro: Math.max(0.03, 0.20 - 0.0015 * s),
    borda_lum: 8.0 + 0.22 * s,
    borda_tom: 1.4 + 0.03 * s,
    contorno: 0.6 + 0.008 * s,
    folga_brilho: 8.0 + 0.06 * s,
    sombra_lisa: 0.7 + 0.006 * s,
    sombra_cor: 0.4 + 0.006 * s,
    sombra_borda: 1.5 + 0.03 * s,
  };
}

// =============================================================================================
// segmentação
// =============================================================================================

const erodir = (m, w, h, k) => cv.erode(mask(w, h, m), k).d;
const dilatar = (m, w, h, k) => cv.dilate(mask(w, h, m), k).d;

/**
 * Separa o produto do fundo. img_f: foto float32 3 canais; regiao: máscara opcional (contorno à mão).
 * Retorna [produto (Uint8Array 0/1), info].
 */
export function segmentar(img_f, sens = 50, vaos = false, regiao = null, intermediarios = null) {
  const { w, h } = img_f;
  const n = w * h;
  const t = tolerancias(sens);
  const guardar = (nome, valor) => { if (intermediarios) intermediarios[nome] = valor; };
  const u8 = { w, h, c: 3, d: new Uint8Array(n * 3) };
  for (let i = 0; i < n * 3; i++) { const v = rint(img_f.d[i]); u8.d[i] = v < 0 ? 0 : v > 255 ? 255 : v; }
  const med = cv.medianBlur(u8, 3);
  const lisa = borrar({ w, h, c: 3, d: Float32Array.from(med.d) }, 0.6);
  const lum = _lum(lisa);
  const c1 = new Float32Array(n), c2 = new Float32Array(n);
  for (let i = 0; i < n; i++) { c1[i] = f32(lisa.d[i * 3] - lisa.d[i * 3 + 1]); c2[i] = f32(lisa.d[i * 3 + 2] - lisa.d[i * 3 + 1]); }
  guardar("lum", lum);

  const k = Math.max(2, rint(0.012 * Math.min(h, w)));
  let dentro, anel;
  if (!regiao) {
    dentro = new Uint8Array(n).fill(1);
    anel = _anel(h, w, k);
  } else {
    dentro = Uint8Array.from(regiao, (v) => (v ? 1 : 0));
    const er = erodir(dentro, w, h, 2 * k + 1);
    anel = new Uint8Array(n);
    for (let i = 0; i < n; i++) anel[i] = dentro[i] && !er[i] ? 1 : 0;
  }
  if (!algum(anel)) return [new Uint8Array(n), { cor: [255, 255, 255], anel: 1.0, ruido: 2.0, vao_px: 0, falhou: "sem_fundo" }];

  const qa = contar(anel), pxAnel = new Float32Array(qa * 3);
  for (let i = 0, j = 0; i < n; i++) if (anel[i]) { pxAnel[j++] = img_f.d[i * 3]; pxAnel[j++] = img_f.d[i * 3 + 1]; pxAnel[j++] = img_f.d[i * 3 + 2]; }
  const [cor0, uniforme] = _cor_dominante(pxAnel);
  const l0 = lumCor(cor0);
  const L = f32(Math.max(l0, 1.0));
  const k1 = f32(f32(cor0[0] - cor0[1]) / L), k2 = f32(f32(cor0[2] - cor0[1]) / L);
  guardar("cor0", cor0);
  const perto0 = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (!anel[i]) continue;
    let m = 0;
    for (let c = 0; c < 3; c++) m = Math.max(m, Math.abs(f32(img_f.d[i * 3 + c] - cor0[c])));
    if (m <= 22) perto0[i] = 1;
  }
  let ruido, ruido_tom;
  const qp = contar(perto0);
  if (qp > 50) {
    const b15 = borrar(img_f, 1.5).d;
    const res = new Float32Array(qp * 3);
    for (let i = 0, j = 0; i < n; i++) if (perto0[i]) for (let c = 0; c < 3; c++) res[j++] = Math.abs(f32(img_f.d[i * 3 + c] - b15[i * 3 + c]));
    ruido = Math.min(Math.max(f32(f32(1.4826) * medianaF32(res)), f32(0.6)), 8.0);
    const tons = juntar(w, h, [c1, c2]);
    const bt = borrar(tons, 3.0).d;
    const rt = new Float32Array(qp * 2);
    for (let i = 0, j = 0; i < n; i++) if (perto0[i]) for (let c = 0; c < 2; c++) rt[j++] = Math.abs(f32(tons.d[i * 2 + c] - bt[i * 2 + c]));
    ruido_tom = Math.min(Math.max(f32(f32(1.4826) * percentilF32(rt, 75)), f32(0.3)), 6.0);
  } else {
    ruido = 2.0; ruido_tom = 1.0;
  }
  guardar("ruido", [ruido, ruido_tom]);
  const t_tom = Math.max(t.tom, 3.0 * ruido_tom);
  const t_claro = Math.max(t.claro, 2.5 * ruido);
  const t_liso = Math.max(t.liso, 3.0 * ruido);
  const T_TOM = f32(t_tom);

  const dc1 = new Float32Array(n), dc2 = new Float32Array(n), d_tom = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    dc1[i] = f32(c1[i] - f32(k1 * lum[i]));
    dc2[i] = f32(c2[i] - f32(k2 * lum[i]));
    d_tom[i] = Math.max(Math.abs(dc1[i]), Math.abs(dc2[i]));
  }
  const g_lum = _gradiente(lum, w, h);
  const gc1 = _gradiente(c1, w, h), gc2 = _gradiente(c2, w, h);
  const barreira = new Uint8Array(n);
  const BL = f32(t.borda_lum), BT = f32(t.borda_tom);
  for (let i = 0; i < n; i++) barreira[i] = g_lum[i] > BL || Math.max(gc1[i], gc2[i]) > BT ? 1 : 0;
  guardar("barreira", barreira);

  // 1a passada
  const base = new Uint8Array(n);
  const L02 = f32(0.2 * l0);
  for (let i = 0; i < n; i++) base[i] = d_tom[i] <= T_TOM && !barreira[i] && lum[i] >= L02 && dentro[i] ? 1 : 0;
  const fundo1 = _componentes_que_tocam(base, anel, w, h);
  guardar("fundo1", fundo1);
  if (contar(fundo1) < 0.02 * contar(dentro)) {
    return [Uint8Array.from(dentro), { cor: cor0, anel: 0.0, ruido, vao_px: 0, falhou: "sem_fundo" }];
  }

  const sup = _ajuste_robusto(lum, fundo1, w, h);
  guardar("sup", sup);
  const folga = t.folga_brilho, FOLGA = f32(folga);
  const M3 = f32(Math.max(3 * ruido, 3.0));
  const perto_sup = new Uint8Array(n);
  for (let i = 0; i < n; i++) perto_sup[i] = fundo1[i] && lum[i] >= f32(sup[i] - M3) && lum[i] <= f32(sup[i] + FOLGA) ? 1 : 0;
  let brilho;
  if (contar(perto_sup) > 0.01 * n) {
    const local = preencher(plano(w, h, lum), Float32Array.from(perto_sup)).d;
    const claro_ok = new Uint8Array(n);
    for (let i = 0; i < n; i++) claro_ok[i] = perto_sup[i] && Math.abs(f32(lum[i] - local[i])) <= M3 ? 1 : 0;
    brilho = contar(claro_ok) > 0.01 * n ? preencher(plano(w, h, lum), Float32Array.from(claro_ok)).d : local;
    const b = new Float32Array(n);
    for (let i = 0; i < n; i++) b[i] = Math.min(Math.max(brilho[i], f32(sup[i] - FOLGA)), f32(sup[i] + FOLGA));
    brilho = b;
  } else {
    brilho = sup;
  }
  guardar("brilho", brilho);

  const T_CLARO = f32(t_claro), ESC = f32(t.escuro);
  const pode = new Uint8Array(n);
  for (let i = 0; i < n; i++) pode[i] = d_tom[i] <= T_TOM && lum[i] <= f32(brilho[i] + T_CLARO) && lum[i] >= f32(brilho[i] * ESC) ? 1 : 0;

  // sombra projetada
  const escurece = new Float32Array(n), tinta = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const fator = f32(brilho[i] / L);
    let s = 0, mx = -Infinity, mn = Infinity;
    for (let c = 0; c < 3; c++) {
      const esperado = f32(cor0[c] * fator);
      const r = f32(lisa.d[i * 3 + c] / Math.max(esperado, 1));
      s = c ? f32(s + r) : r;
      if (r > mx) mx = r;
      if (r < mn) mn = r;
    }
    escurece[i] = f32(1 - f32(s / 3));
    tinta[i] = f32(mx - mn);
  }
  const b15l = borrar(plano(w, h, lum), 1.5).d;
  const det8 = { w, h, c: 1, d: new Uint8Array(n) };
  for (let i = 0; i < n; i++) {
    let v = f32(Math.abs(f32(lum[i] - b15l[i])) * 16);
    v = v > 255 ? 255 : v;
    det8.d[i] = Math.trunc(v);
  }
  const tm = cv.medianBlur(det8, 9).d;
  const textura = new Float32Array(n);
  for (let i = 0; i < n; i++) textura[i] = f32(tm[i] / 16);
  let tex_fundo = 0.125;
  if (algum(fundo1)) {
    const tf = [];
    for (let i = 0; i < n; i++) if (fundo1[i]) tf.push(textura[i]);
    tex_fundo = medianaF32(tf);
  }
  const t_textura = Math.max(0.3, 2.5 * tex_fundo) * t.sombra_lisa;
  const M25 = f32(Math.max(2.5 * ruido, 3.0));
  const TX1 = f32(t_textura), TX2 = f32(1.6 * t_textura), DT1 = f32(2.5 * t_tom), DT2 = f32(3.0 * t_tom);
  const SC = f32(t.sombra_cor), A1 = f32(0.025), A2 = f32(0.035);
  const sombra = new Uint8Array(n), sombra_folgada = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const mais_escura = lum[i] < f32(brilho[i] - M25) && lum[i] >= f32(brilho[i] * ESC) && dentro[i];
    if (!mais_escura) continue;
    const se = f32(SC * escurece[i]);
    sombra[i] = textura[i] <= TX1 && d_tom[i] <= DT1 && tinta[i] <= f32(A1 + se) ? 1 : 0;
    sombra_folgada[i] = textura[i] <= TX2 && d_tom[i] <= DT2 && tinta[i] <= f32(A2 + se) ? 1 : 0;
  }
  for (let i = 0; i < n; i++) pode[i] |= sombra[i];
  const parece_sombra = Uint8Array.from(sombra_folgada);
  guardar("sombra", sombra);

  // sementes de produto
  const minimo = Math.max(12, Math.trunc(n * 0.00001));
  const naoPode = new Uint8Array(n);
  for (let i = 0; i < n; i++) naoPode[i] = !pode[i] && dentro[i] ? 1 : 0;
  const forte = _sem_pedacos_pequenos(naoPode, minimo, w, h);
  const recuo1 = erodir(forte, w, h, 3), recuo2 = erodir(forte, w, h, 5);
  const miolo = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const so_tom = forte[i] && lum[i] <= f32(brilho[i] + T_CLARO) && lum[i] >= f32(brilho[i] * ESC);
    miolo[i] = recuo1[i] && !(so_tom && !recuo2[i]) ? 1 : 0;
  }
  const cf = cv.componentes(mask(w, h, forte), 8);
  const tem_miolo = new Uint8Array(cf.n);
  for (let i = 0; i < n; i++) if (miolo[i]) tem_miolo[cf.rotulos[i]] = 1;
  tem_miolo[0] = 0;
  const sem_prod = new Uint8Array(n);
  for (let i = 0; i < n; i++) sem_prod[i] = miolo[i] || (forte[i] && !tem_miolo[cf.rotulos[i]]) ? 1 : 0;

  // sementes de fundo
  const T_LISO = f32(t_liso);
  const limpo_todo = new Uint8Array(n);
  for (let i = 0; i < n; i++) limpo_todo[i] = pode[i] && Math.abs(f32(lum[i] - brilho[i])) <= T_LISO && !barreira[i] && dentro[i] ? 1 : 0;
  let limpo = _componentes_que_tocam(limpo_todo, anel, w, h);
  limpo = erodir(limpo, w, h, 5);
  let sem_fundo = _componentes_que_tocam(limpo, anel, w, h);
  for (let i = 0; i < n; i++) if (limpo[i] && anel[i]) sem_fundo[i] = 1;
  if (contar(sem_fundo) < 0.01 * contar(dentro)) {
    const e = erodir(fundo1, w, h, 3);
    sem_fundo = new Uint8Array(n);
    for (let i = 0; i < n; i++) sem_fundo[i] = fundo1[i] && e[i] ? 1 : 0;
  }
  const SB = f32(t.sombra_borda);
  const sem_borda = new Uint8Array(n), sombra_livre = new Uint8Array(n), tmp = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    sem_borda[i] = g_lum[i] <= SB ? 1 : 0;
    sombra_livre[i] = sombra[i] && sem_borda[i] ? 1 : 0;
    tmp[i] = sombra_livre[i] || sem_fundo[i] ? 1 : 0;
  }
  let sombra_fundo = _componentes_que_tocam(tmp, sem_fundo, w, h);
  for (let i = 0; i < n; i++) sombra_fundo[i] &= sombra_livre[i];
  const folgada_livre = new Uint8Array(n);
  for (let i = 0; i < n; i++) folgada_livre[i] = (sombra_folgada[i] || sombra_fundo[i]) && sem_borda[i] ? 1 : 0;
  sombra_fundo = _componentes_que_tocam(folgada_livre, sombra_fundo, w, h);
  for (let i = 0; i < n; i++) { sombra_fundo[i] &= folgada_livre[i]; pode[i] |= sombra_fundo[i]; }
  sombra_fundo = erodir(sombra_fundo, w, h, 3);
  for (let i = 0; i < n; i++) {
    sem_fundo[i] |= sombra_fundo[i];
    if (sombra_fundo[i]) sem_prod[i] = 0;
  }

  // sementes de contorno
  const g_fundo = [];
  for (let i = 0; i < n; i++) if (sem_fundo[i]) g_fundo.push(g_lum[i]);
  let t_contorno = g_fundo.length > 100 ? Math.max(18.0, 3.0 * percentilF32(g_fundo, 99.5)) : 30.0;
  t_contorno *= t.contorno;
  const lumImg = plano(w, h, lum);
  const dil = cv.dilate(lumImg, 5).d, ero = cv.erode(lumImg, 5).d;
  const TC = f32(t_contorno);
  const cand0 = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const meio = f32(f32(dil[i] + ero[i]) / 2);
    const lado = Math.abs(f32(lum[i] - brilho[i])) >= Math.abs(f32(meio - brilho[i]));
    cand0[i] = g_lum[i] > TC && lado && !sem_fundo[i] && dentro[i] ? 1 : 0;
  }
  const contorno = _sem_pedacos_pequenos(cand0, 6, w, h);
  const naoSemProd = Uint8Array.from(sem_prod, (v) => (v ? 0 : 1));
  const distSP = cv.distanceTransform3(mask(w, h, naoSemProd)).d;
  for (let i = 0; i < n; i++) if (contorno[i] && distSP[i] > 10) sem_prod[i] = 1;
  guardar("sem_prod", Uint8Array.from(sem_prod));

  // vãos
  const tocaAnel = _componentes_que_tocam(limpo_todo, anel, w, h);
  const fechado = new Uint8Array(n);
  for (let i = 0; i < n; i++) fechado[i] = limpo_todo[i] && !tocaAnel[i] ? 1 : 0;
  const minimo_vao = Math.max(25, Math.trunc(n * 0.0008));
  let vao_sem = new Uint8Array(n);
  if (algum(fechado)) {
    const cand = _sem_pedacos_pequenos(erodir(fechado, w, h, 3), Math.floor(minimo_vao / 2), w, h, 4);
    if (algum(cand)) {
      const cresce = new Uint8Array(n);
      for (let i = 0; i < n; i++) cresce[i] = pode[i] && !barreira[i] && dentro[i] ? 1 : 0;
      const rc = cv.componentes(mask(w, h, cresce), 4);
      const vaza = new Uint8Array(rc.n);
      for (let i = 0; i < n; i++) if (cresce[i] && (anel[i] || sem_fundo[i])) vaza[rc.rotulos[i]] = 1;
      vaza[0] = 1;
      for (let i = 0; i < n; i++) if (cand[i] && vaza[rc.rotulos[i]]) cand[i] = 0;
      if (algum(cand)) {
        const rv = cv.componentes(mask(w, h, cand), 4);
        const qtd = new Float64Array(rv.n), sTom = new Float64Array(rv.n), sLum = new Float64Array(rv.n);
        for (let i = 0; i < n; i++) {
          if (!cand[i]) continue;
          const r = rv.rotulos[i];
          qtd[r]++;
          sTom[r] += d_tom[i];
          sLum[r] += Math.abs(f32(lum[i] - brilho[i]));
        }
        const bons = new Uint8Array(rv.n);
        for (let r = 1; r < rv.n; r++) {
          const q = Math.max(qtd[r], 1);
          bons[r] = sTom[r] / q <= 0.5 * t_tom && sLum[r] / q <= 0.6 * t_liso ? 1 : 0;
        }
        for (let i = 0; i < n; i++) vao_sem[i] = bons[rv.rotulos[i]];
      }
    }
  }
  if (vaos && algum(vao_sem)) for (let i = 0; i < n; i++) sem_fundo[i] |= vao_sem[i];
  if (vaos && ALEM_DO_PYTHON.vaos) {
    // vãos que a conta acima não reconhece: pequenos, ou com luz um pouco diferente da do fundo aberto
    const extra = _vaos_lisos({ lum, brilho, d_tom, g_lum, gc1, gc2, dentro, sem_fundo, w, h });
    const perto = dilatar(extra, w, h, 3);
    for (let i = 0; i < n; i++) { if (extra[i]) sem_fundo[i] = 1; if (perto[i]) sem_prod[i] = 0; }
  }
  guardar("sem_fundo", Uint8Array.from(sem_fundo));

  // watershed
  const b10 = borrar(plano(w, h, lum), 1.0).d;
  const alt8 = { w, h, c: 3, d: new Uint8Array(n * 3) };
  const R = f32(REALCE_TOM);
  const sat = (v) => { v = rint(v); return v < 0 ? 0 : v > 255 ? 255 : v; };
  for (let i = 0; i < n; i++) {
    alt8.d[i * 3] = sat(b10[i]);
    alt8.d[i * 3 + 1] = sat(f32(128 + f32(R * dc1[i])));
    alt8.d[i * 3 + 2] = sat(f32(128 + f32(R * dc2[i])));
  }
  const marcas = { w, h, c: 1, d: new Int32Array(n) };
  for (let i = 0; i < n; i++) {
    if (sem_fundo[i] || !dentro[i]) marcas.d[i] = 1;
    if (sem_prod[i] && !sem_fundo[i] && dentro[i]) marcas.d[i] = 2;
  }
  cv.watershed(alt8, marcas);
  let produto = new Uint8Array(n);
  for (let i = 0; i < n; i++) produto[i] = marcas.d[i] !== 1 ? 1 : 0;
  if (h > 2 && w > 2) {
    produto.copyWithin(0, w, 2 * w);
    produto.copyWithin((h - 1) * w, (h - 2) * w, (h - 1) * w);
    for (let y = 0; y < h; y++) { produto[y * w] = produto[y * w + 1]; produto[y * w + w - 1] = produto[y * w + w - 2]; }
  }
  for (let i = 0; i < n; i++) produto[i] &= dentro[i];
  produto = _sem_pedacos_pequenos(produto, minimo, w, h);
  guardar("produto_ws", Uint8Array.from(produto));
  const pode_sair = new Uint8Array(n);
  for (let i = 0; i < n; i++) pode_sair[i] = dentro[i] && parece_sombra[i] ? 1 : 0;
  if (vaos && ALEM_DO_PYTHON.vaos) _aparar_fundo(produto, { lum, brilho, d_tom, w, h });
  produto = _descascar_sombra(produto, juntar(w, h, [dc1, dc2]), lum, brilho, t_tom, t_claro, pode_sair, w, h);

  // sujeirinhas
  const st = cv.componentes(mask(w, h, produto), 8);
  if (st.n > 2) {
    const pequeno = new Uint8Array(st.n);
    const lim = Math.max(minimo, 0.0002 * n);
    let algumPeq = false, todosPeq = true;
    for (let r = 1; r < st.n; r++) { pequeno[r] = st.areas[r] < lim ? 1 : 0; if (pequeno[r]) algumPeq = true; else todosPeq = false; }
    if (algumPeq && !todosPeq) {
      const naoGrandes = new Uint8Array(n);
      for (let i = 0; i < n; i++) naoGrandes[i] = !pequeno[st.rotulos[i]] && produto[i] ? 0 : 1;
      const dist = cv.distanceTransform3(mask(w, h, naoGrandes)).d;
      for (let i = 0; i < n; i++) if (pequeno[st.rotulos[i]] && dist[i] > 15) produto[i] = 0;
    }
  }
  let vao_px = 0;
  if (!vaos) for (let i = 0; i < n; i++) vao_px += vao_sem[i] & produto[i];
  let foraNoAnel = 0;
  for (let i = 0; i < n; i++) if (anel[i] && !produto[i]) foraNoAnel++;
  const info = { cor: cor0, anel: foraNoAnel / qa, ruido, ruido_tom, vao_px, uniforme };
  return [produto, info];
}

/**
 * Pedaços lisos com o tom do fundo cercados pelo produto (entre as varetas de um encosto, sob o braço da cadeira).
 * Não existe no Python: lá esses vãos ficavam com o cinza do fundo ou eram limpos pela metade.
 */
function _vaos_lisos({ lum, brilho, d_tom, g_lum, gc1, gc2, dentro, sem_fundo, w, h }) {
  const n = w * h, out = new Uint8Array(n), minimo = Math.max(VAO.area, n * VAO.fracao);
  const beira = dilatar(sem_fundo, w, h, 5);
  const pedacos = (tom, escuro, claro, serve) => {
    const liso = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const razao = lum[i] / Math.max(brilho[i], 1);
      liso[i] = dentro[i] && !sem_fundo[i] && g_lum[i] <= VAO.gradiente && Math.max(gc1[i], gc2[i]) <= VAO.gradiente_tom
        && d_tom[i] <= tom && razao >= escuro && razao <= claro ? 1 : 0;
    }
    const r = cv.componentes(mask(w, h, liso), 4), bom = serve(r, liso);
    for (let i = 0; i < n; i++) if (liso[i] && r.areas[r.rotulos[i]] >= minimo && bom[r.rotulos[i]]) out[i] = 1;
  };
  // com a mesma luz do fundo aberto, e luz parada: reflexo no produto varia de um ponto para o outro
  pedacos(VAO.tom, VAO.escuro, VAO.claro, (r, liso) => {
    const s = new Float64Array(r.n), s2 = new Float64Array(r.n);
    for (let i = 0; i < n; i++) if (liso[i]) { const v = lum[i] - brilho[i], k = r.rotulos[i]; s[k] += v; s2[k] += v * v; }
    // um brilho no verniz também tem o tom do fundo, mas é pequeno e de luz diferente: pedaço pequeno longe
    // do fundo aberto só vale com a luz quase igual à do fundo e parada
    const encosta = new Uint8Array(r.n);
    for (let i = 0; i < n; i++) if (liso[i] && beira[i]) encosta[r.rotulos[i]] = 1;
    return Uint8Array.from(s, (v, k) => {
      const media = v / r.areas[k], variacao = Math.sqrt(Math.max(0, s2[k] / r.areas[k] - media * media));
      if (!encosta[k] && r.areas[k] < VAO.area_fechado * n) return Math.abs(media) <= VAO.luz_fechado && variacao <= VAO.variacao_fechado ? 1 : 0;
      return variacao <= VAO.variacao && (media >= -VAO.penumbra || r.areas[k] >= VAO.area_penumbra * n) ? 1 : 0;
    });
  });
  // na sombra: só se for sombra no chão, com o fundo aberto logo abaixo (reflexo no produto não tem isso)
  pedacos(VAO.tom_sombra, VAO.sombra, VAO.claro, (r, liso) => {
    // faixa estreita é a beirada escura do próprio produto
    const larga = new Uint8Array(r.n), miolo = erodir(liso, w, h, VAO.largura);
    for (let i = 0; i < n; i++) if (miolo[i]) larga[r.rotulos[i]] = 1;
    // de baixo para cima: a parte mais escura da sombra se apoia na mais clara, que se apoia no fundo aberto
    const bom = new Uint8Array(r.n), descida = Math.max(6, Math.round(VAO.descida * h));
    for (let volta = 0, mudou = true; mudou && volta < 5; volta++) {
      mudou = false;
      const base = new Float64Array(r.n), chao = new Float64Array(r.n);
      const visto = new Int32Array(r.n);
      for (let x = 0; x < w; x++) for (let y = h - 2; y >= 0; y--) {   // o ponto mais baixo de cada coluna
        const i = y * w + x, k = r.rotulos[i];
        if (!liso[i] || visto[k] === x + 1) continue;
        visto[k] = x + 1; base[k]++;
        for (let d = 1; d <= descida && y + d < h; d++) {
          const j = i + d * w;
          if (sem_fundo[j] || (liso[j] && bom[r.rotulos[j]])) { chao[k]++; break; }
        }
      }
      for (let k = 1; k < r.n; k++) if (larga[k] && !bom[k] && base[k] && chao[k] / base[k] >= 0.6) { bom[k] = 1; mudou = true; }
    }
    return bom;
  });
  return out;
}
/** Restos de fundo encostados no recorte (cantos dos vãos e borda): saem até VAO.fundura pixels para dentro. */
function _aparar_fundo(produto, { lum, brilho, d_tom, w, h }) {
  const n = w * h;
  for (let volta = 0; volta < VAO.fundura; volta++) {
    const sai = [];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (!produto[i] || (produto[i - 1] && produto[i + 1] && produto[i - w] && produto[i + w])) continue;
      const razao = lum[i] / Math.max(brilho[i], 1);
      if (d_tom[i] <= VAO.tom_beira && razao >= VAO.escuro && razao <= VAO.claro_beira) sai.push(i);
    }
    if (!sai.length) break;
    for (const i of sai) produto[i] = 0;
  }
  // ilhas de fundo longe do produto (manchas de luz no chão)
  const r = cv.componentes(mask(w, h, produto), 8), tom = new Float64Array(r.n), luz = new Float64Array(r.n);
  for (let i = 0; i < n; i++) if (produto[i]) { tom[r.rotulos[i]] += d_tom[i]; luz[r.rotulos[i]] += lum[i] / Math.max(brilho[i], 1); }
  let maior = 1;
  for (let k = 2; k < r.n; k++) if (r.areas[k] > r.areas[maior]) maior = k;
  const ilha = Uint8Array.from(tom, (v, k) => {
    const a = r.areas[k], l = luz[k] / a;
    return k && k !== maior && v / a <= VAO.tom_ilha && l >= VAO.escuro_ilha && l <= VAO.claro_ilha ? 1 : 0;
  });
  for (let i = 0; i < n; i++) if (ilha[r.rotulos[i]]) produto[i] = 0;
}
const VAO = { fundura: 10, tom_beira: 6.5, claro_beira: 1.2, tom_ilha: 12, claro_ilha: 1.25, escuro_ilha: 0.75, gradiente: 6, gradiente_tom: 2.5, tom: 6.5, escuro: 0.86, claro: 1.13, area_fechado: 0.0004, luz_fechado: 13, variacao_fechado: 1.8, variacao: 4, penumbra: 6, area_penumbra: 0.002, tom_sombra: 4, largura: 7, sombra: 0.4, descida: 0.028, area: 6, fracao: 0.00002 };

/** Tira da borda do produto o fio de sombra de contato que ficou grudado nela. */
export function _descascar_sombra(produto, tons, lum, brilho, t_tom, t_claro, pode_sair, w, h, largura = 6) {
  const n = w * h;
  const dist = cv.distanceTransform3(mask(w, h, produto)).d;
  const miolo = new Uint8Array(n);
  for (let i = 0; i < n; i++) miolo[i] = produto[i] && dist[i] > largura + 2 ? 1 : 0;
  const perto = dilatar(miolo, w, h, 2 * largura + 7);
  const faixa = new Uint8Array(n);
  let y0 = h, y1 = -1, x0 = w, x1 = -1;
  for (let i = 0; i < n; i++) {
    if (produto[i] && dist[i] <= largura && perto[i] && pode_sair[i]) {
      faixa[i] = 1;
      const y = (i / w) | 0, x = i - y * w;
      if (y < y0) y0 = y; if (y > y1) y1 = y; if (x < x0) x0 = x; if (x > x1) x1 = x;
    }
  }
  if (y1 < 0) return produto;
  const inv = Uint8Array.from(produto, (v) => (v ? 0 : 1));
  const fundo = erodir(inv, w, h, 3);
  if (!algum(miolo) || !algum(fundo)) return produto;
  const m = 4 * largura + 20;
  y0 = Math.max(0, y0 - m); y1 = Math.min(h, y1 + m + 1);
  x0 = Math.max(0, x0 - m); x1 = Math.min(w, x1 + m + 1);
  const rec = recorte(tons, y0, y1, x0, x1);
  const pesoDe = (mm) => Float32Array.from(recorte(mask(w, h, mm), y0, y1, x0, x1).d);
  const tom_prod = preencher(rec, pesoDe(miolo)).d;
  const tom_fundo = preencher(rec, pesoDe(fundo)).d;
  const COLOR = f32((3.0 * t_tom) ** 2), T_CLARO = f32(t_claro), EPS = f32(1e-3), Q = f32(0.25);
  const sombra = new Uint8Array(n);
  let alguma = false;
  const rw = x1 - x0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = y * w + x, j = (y - y0) * rw + (x - x0);
      if (!faixa[i]) continue;
      const d0 = f32(tom_prod[j * 2] - tom_fundo[j * 2]), d1 = f32(tom_prod[j * 2 + 1] - tom_fundo[j * 2 + 1]);
      const den = f32(f32(d0 * d0) + f32(d1 * d1));
      const num = f32(f32(f32(rec.d[j * 2] - tom_fundo[j * 2]) * d0) + f32(f32(rec.d[j * 2 + 1] - tom_fundo[j * 2 + 1]) * d1));
      const a = f32(num / Math.max(den, EPS));
      if (den >= COLOR && a < Q && lum[i] <= f32(brilho[i] + T_CLARO)) { sombra[i] = 1; alguma = true; }
    }
  }
  if (!alguma) return produto;
  const sv = new Uint8Array(n);
  for (let i = 0; i < n; i++) sv[i] = sombra[i] || !produto[i] ? 1 : 0;
  const sai = _componentes_que_tocam(sv, inv, w, h, 4);
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = produto[i] && !(sai[i] && sombra[i]) ? 1 : 0;
  return out;
}

// =============================================================================================
// análise completa + conferência
// =============================================================================================

/** Decide se a separação ficou boa: [status, códigos (Set), motivo]. */
export function _conferir(img_f, produto, info, sens, vaos) {
  const { w, h } = img_f;
  const n = w * h;
  const total = contar(produto);
  const frac = total / n;
  const graves = [], avisos = [], codigos = new Set();
  if (info.falhou === "sem_fundo" || frac > 0.93 || info.anel < 0.35) {
    graves.push("não achei um fundo liso em volta do produto");
    codigos.add("sem_fundo");
  } else if (frac < 0.004) {
    graves.push("não achei o produto (ficou quase tudo parecido com o fundo; tente uma tolerância menor " +
      "ou use \"Contornar o produto\")");
    codigos.add("sem_produto");
  } else {
    if (info.anel < 0.85) avisos.push("o produto encosta na borda da foto (ou o fundo não é liso na beirada)");
    const pw = Math.max(2, Math.floor(w / 3)), ph = Math.max(2, Math.floor(h / 3));
    const peq = cv.resizeAreaF32(img_f, pw, ph);
    const areas = [sens * 0.7, sens, Math.min(100.0, sens * 1.4)].map((s) => contar(segmentar(peq, s, vaos)[0]));
    const instavel = (areas[0] - areas[2]) / Math.max(1, areas[1]);
    if (instavel > 0.30) {
      graves.push("a borda entre o produto e o fundo não é bem definida");
      codigos.add("instavel");
    } else if (instavel > 0.12) {
      avisos.push("a borda entre o produto e o fundo não é bem definida em alguns pontos");
    }
    const fundo = erodir(Uint8Array.from(produto, (v) => (v ? 0 : 1)), w, h, 5);
    if (algum(fundo)) {
      const b2 = borrar(img_f, 2.0).d;
      let qf = 0, sujos = 0;
      const L12 = f32(12);
      for (let i = 0; i < n; i++) {
        if (!fundo[i]) continue;
        qf++;
        let m = 0;
        for (let c = 0; c < 3; c++) m = Math.max(m, Math.abs(f32(img_f.d[i * 3 + c] - b2[i * 3 + c])));
        if (m > L12) sujos++;
      }
      const sujo = sujos / qf;
      if (sujo > 0.10) graves.push("o fundo tem textura, manchas ou outros objetos");
      else if (sujo > 0.03) avisos.push("o fundo tem manchas, textura ou outros objetos");
    }
    const st = cv.componentes(mask(w, h, produto), 8);
    let pequenos = 0;
    for (let r = 1; r < st.n; r++) if (st.areas[r] < 0.01 * Math.max(1, total)) pequenos++;
    if (pequenos > 5) {
      avisos.push("a seleção do produto ficou em vários pedaços");
      if (pequenos > 15) graves.push("não achei um produto inteiro (ficou em muitos pedaços pequenos)");
    }
    if (!vaos && (info.vao_px ?? 0) >= Math.max(0.03 * total, 0.0015 * n)) {
      avisos.push("parece ter fundo aparecendo por dentro do produto (vãos)");
    }
  }
  const status = graves.length || avisos.length >= 3 ? "falhou" : avisos.length ? "verificar" : "ok";
  return [status, codigos, [...graves, ...avisos].slice(0, 2).join("; ")];
}

/** Máscara 0/1 -> imagem L do Pillow (255 = produto). */
const mascaraL = (m, w, h) => ({ largura: w, altura: h, canais: 1, px: Uint8Array.from(m, (v) => (v ? 255 : 0)) });

/**
 * Analisa a foto (imagem do Pillow já no tamanho de análise) -> {mascara (L), status, codigos, motivo, cor,
 * sens, vaos, sens_usada}.
 */
export function detectar(img, sens = 50, vaos = false) {
  const img_f = para_float(img);
  const uma = (s) => {
    const [produto, info] = segmentar(img_f, s, vaos);
    const [status, codigos, motivo] = _conferir(img_f, produto, info, s, vaos);
    return { mascara: mascaraL(produto, img_f.w, img_f.h), status, codigos, motivo,
      cor: info.cor.map((v) => rint(v)), sens: s, vaos };
  };
  const r = uma(sens);
  if (r.status === "falhou" && (r.codigos.has("sem_produto") || r.codigos.has("instavel"))) {
    const menores = [...new Set([Math.max(5, rint(sens * 0.6)), Math.max(5, rint(sens * 0.35))])].sort((a, b) => b - a);
    for (const menor of menores) {
      if (menor >= sens) continue;
      const r2 = uma(menor);
      if (r2.status !== "falhou") {
        const aviso = `pouco contraste entre o produto e o fundo, usei tolerância ${menor}`;
        r2.motivo = [aviso, ...(r2.motivo ? [r2.motivo] : [])].join("; ");
        Object.assign(r2, { status: "verificar", sens, sens_usada: menor });
        return r2;
      }
    }
  }
  r.sens_usada = sens;
  return r;
}

// =============================================================================================
// ferramentas do editor
// =============================================================================================

/**
 * Varinha: a área de cor parecida com a do ponto clicado, sem atravessar bordas (cv2.floodFill com
 * vizinhança 4, FIXED_RANGE e a borda como barreira na máscara). img: imagem do Pillow (RGB).
 * Retorna máscara L do tamanho da imagem (255 = área pega).
 */
export function varinha(img, x, y, sens) {
  const w = img.largura, h = img.altura, n = w * h;
  const lisa = cv.medianBlur({ w, h, c: 3, d: img.px }, 3).d;
  x = Math.min(w - 1, Math.max(0, Math.trunc(x)));
  y = Math.min(h - 1, Math.max(0, Math.trunc(y)));
  const s = Math.max(1.0, Math.min(100.0, Number(sens)));
  const lum = _lum({ w, h, c: 3, d: Float32Array.from(lisa) });
  const c1 = new Float32Array(n), c2 = new Float32Array(n);
  for (let i = 0; i < n; i++) { c1[i] = lisa[i * 3] - lisa[i * 3 + 1]; c2[i] = lisa[i * 3 + 2] - lisa[i * 3 + 1]; }
  const R = f32(REALCE_TOM);
  const u8 = (v) => { const r = rint(v); return r < 0 ? 0 : r > 255 ? 255 : r; };
  const e0 = new Uint8Array(n), e1 = new Uint8Array(n), e2 = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    e0[i] = u8(lum[i]);
    e1[i] = u8(f32(128 + f32(R * c1[i])));
    e2[i] = u8(f32(128 + f32(R * c2[i])));
  }
  const tol = Math.floor(2.0 + 0.24 * s);          // floodFill guarda a diferença em 8 bits (cvFloor)
  const t = tolerancias(s);
  const gl = _gradiente(lum, w, h), g1 = _gradiente(c1, w, h), g2 = _gradiente(c2, w, h);
  const BL = f32(t.borda_lum), BT = f32(t.borda_tom);
  const bloqueado = new Uint8Array(n);             // 1 = a tinta não passa (borda) ou já pegou
  for (let i = 0; i < n; i++) bloqueado[i] = gl[i] > BL || Math.max(g1[i], g2[i]) > BT ? 1 : 0;
  const ini = y * w + x;
  const s0 = e0[ini], s1 = e1[ini], s2 = e2[ini];
  const parecido = (i) => Math.abs(e0[i] - s0) <= tol && Math.abs(e1[i] - s1) <= tol && Math.abs(e2[i] - s2) <= tol;
  const px = new Uint8Array(n);
  const fila = new Int32Array(n);
  let a = 0, b = 0;
  fila[b++] = ini; bloqueado[ini] = 1; px[ini] = 255;
  while (a < b) {
    const i = fila[a++], yy = (i / w) | 0, xx = i - yy * w;
    const viz = [xx > 0 ? i - 1 : -1, xx < w - 1 ? i + 1 : -1, yy > 0 ? i - w : -1, yy < h - 1 ? i + w : -1];
    for (const j of viz) {
      if (j < 0 || bloqueado[j] || !parecido(j)) continue;
      bloqueado[j] = 1; px[j] = 255; fila[b++] = j;
    }
  }
  return { largura: w, altura: h, canais: 1, px };
}

/**
 * Contorno feito à mão em volta do produto (com folga): fora dele tudo vira fundo; dentro, o produto é
 * separado do fundo que sobrou. pontos: [[x, y], ...] na imagem. Retorna [máscara L, aviso ou ""].
 */
export function recortar(img, pontos, sens) {
  const w = img.largura, h = img.altura, n = w * h;
  const dentroImg = poligono({ largura: w, altura: h, canais: 1, px: new Uint8Array(n) }, pontos, 255);
  const dentro = Uint8Array.from(dentroImg.px, (v) => (v > 0 ? 1 : 0));
  const area = contar(dentro);
  if (area < 9) return [dentroImg, "o contorno ficou pequeno demais"];
  const [produto] = segmentar(para_float(img), sens, false, dentro);
  if (contar(produto) < 0.05 * area) {
    return [dentroImg, "não achei o produto dentro do contorno: usei o contorno do jeito que você desenhou"];
  }
  return [mascaraL(produto, w, h), ""];
}

// =============================================================================================
// acabamento: alfa na borda e troca do fundo
// =============================================================================================

/** Troca o fundo pela cor 'alvo', com a borda acabada -> [saída float32 3 canais, alfa Float32Array]. */
export function trocar_fundo(img_f, produto, alvo = [255, 255, 255], raio = 2, ruido = 2.0) {
  const { w, h } = img_f;
  const n = w * h;
  const nucleo = erodir(produto, w, h, 2 * raio + 1);
  const fundo_certo = erodir(Uint8Array.from(produto, (v) => (v ? 0 : 1)), w, h, 3);
  const saida = Float32Array.from(img_f.d);
  const alfa = new Float32Array(n);
  let y0 = h, y1 = -1, x0 = w, x1 = -1;
  for (let i = 0; i < n; i++) {
    if (fundo_certo[i]) { saida[i * 3] = alvo[0]; saida[i * 3 + 1] = alvo[1]; saida[i * 3 + 2] = alvo[2]; }
    alfa[i] = nucleo[i];
    if (!(nucleo[i] || fundo_certo[i])) {
      const y = (i / w) | 0, x = i - y * w;
      if (y < y0) y0 = y; if (y > y1) y1 = y; if (x < x0) x0 = x; if (x > x1) x1 = x;
    }
  }
  if (y1 < 0) return [{ w, h, c: 3, d: saida }, alfa];
  const m = 40;
  y0 = Math.max(0, y0 - m); y1 = Math.min(h, y1 + m + 1);
  x0 = Math.max(0, x0 - m); x1 = Math.min(w, x1 + m + 1);
  const rec = recorte(img_f, y0, y1, x0, x1);
  const pesoDe = (mm) => Float32Array.from(recorte(mask(w, h, mm), y0, y1, x0, x1).d);
  const cor_fundo = preencher(rec, pesoDe(fundo_certo)).d;
  const cor_prod = preencher(rec, pesoDe(nucleo)).d;
  const CONF = f32((6 * ruido) ** 2 * 3), EPS = f32(1e-3);
  const rw = x1 - x0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = y * w + x, j = (y - y0) * rw + (x - x0);
      if (nucleo[i] || fundo_certo[i]) continue;
      let num = 0, den = 0;
      for (let c = 0; c < 3; c++) {
        const d = f32(cor_prod[j * 3 + c] - cor_fundo[j * 3 + c]);
        const nn = f32(f32(rec.d[j * 3 + c] - cor_fundo[j * 3 + c]) * d), dd = f32(d * d);
        num = c ? f32(num + nn) : nn;
        den = c ? f32(den + dd) : dd;
      }
      let a = f32(num / Math.max(den, EPS));
      a = a < 0 ? 0 : a > 1 ? 1 : a;
      if (!(den > CONF)) a = produto[i] ? 1 : 0;
      const um = f32(1 - a);
      for (let c = 0; c < 3; c++) {
        saida[i * 3 + c] = f32(rec.d[j * 3 + c] + f32(um * f32(f32(alvo[c]) - cor_fundo[j * 3 + c])));
      }
      alfa[i] = a;
    }
  }
  for (let i = 0; i < saida.length; i++) saida[i] = saida[i] < 0 ? 0 : saida[i] > 255 ? 255 : saida[i];
  return [{ w, h, c: 3, d: saida }, alfa];
}

/**
 * Troca o fundo de uma foto (Pillow RGB, qualquer tamanho) usando a seleção (L, 255 = produto; pode ser
 * menor que a foto) -> [foto RGB do Pillow, alfa L].
 */
export function aplicar(img, mascara, cor = [255, 255, 255]) {
  const img_f = para_float(img);
  const { w, h } = img_f;
  const n = w * h;
  let m = { w: mascara.largura, h: mascara.altura, c: 1, d: mascara.px };
  const escala = w / Math.max(1, m.w);
  if (m.w !== w || m.h !== h) m = cv.resizeLinearU8(m, w, h);
  const produto = Uint8Array.from(m.d, (v) => (v >= 128 ? 1 : 0));
  const raio = Math.max(2, Math.ceil(1.5 * escala));
  const fundo = erodir(Uint8Array.from(produto, (v) => (v ? 0 : 1)), w, h, 5);
  let ruido = 2.0;
  const qf = contar(fundo);
  if (qf > 200) {
    const b = borrar(img_f, 1.5).d;
    const am = new Float32Array(qf * 3);
    for (let i = 0, j = 0; i < n; i++) if (fundo[i]) for (let c = 0; c < 3; c++) am[j++] = Math.abs(f32(img_f.d[i * 3 + c] - b[i * 3 + c]));
    ruido = Math.min(Math.max(f32(f32(1.4826) * medianaF32(am)), f32(0.6)), 8.0);
  }
  const [saida, alfa] = trocar_fundo(img_f, produto, cor, raio, ruido);
  const px = new Uint8Array(n * 3);
  for (let i = 0; i < n * 3; i++) px[i] = rint(saida.d[i]);
  const pa = new Uint8Array(n);
  for (let i = 0; i < n; i++) pa[i] = rint(f32(alfa[i] * 255));
  return [{ largura: w, altura: h, canais: 3, px }, { largura: w, altura: h, canais: 1, px: pa }];
}
