// As funções do OpenCV usadas pelo fundo branco PRECISO (fundo_branco_preciso.py), escritas em JS seguindo o
// código do OpenCV (imgproc) e o jeito que ele faz as contas em float32 (inclusive as multiplicações-somas
// fundidas, FMA, que a versão AVX2 usa), para dar os mesmos números.
//
// Imagens: {w, h, c, d} com d = Float32Array, Uint8Array ou Int32Array (linhas seguidas, canais intercalados).

export const f32 = Math.fround;
const _F = new Float32Array(1), _I = new Int32Array(_F.buffer);
/**
 * a*b + c com um arredondamento só (FMA), em float32 (a, b, c float32). O produto é exato em double; a soma
 * quase sempre também. Quando não é, só importa se o double cair bem no meio de dois float32: aí o resto
 * da soma decide o lado.
 */
export function fma(a, b, c) {
  const p = a * b, s = p + c, r = Math.fround(s);
  // s só pode estar no meio de dois float32 se empurrar s um tantinho para longe de r mudar o arredondamento
  if (Math.fround(s + (s - r) * 9.5367431640625e-7) === r) return r;
  const bb = s - p, err = (p - (s - bb)) + (c - bb);
  return err === 0 ? r : fmaMeio(s, r, err);
}
function fmaMeio(s, r, err) {
  _F[0] = r;
  _I[0] += (s > r) === (r > 0) ? 1 : -1;
  const outro = _F[0];
  if (s !== (r + outro) / 2) return r;
  return err > 0 ? Math.max(r, outro) : Math.min(r, outro);
}

export const mat = (w, h, c, Tipo = Float32Array) => ({ w, h, c, d: new Tipo(w * h * c) });

/** borderInterpolate BORDER_REFLECT_101. */
export function reflete101(p, n) {
  if (n === 1) return 0;
  while (p < 0 || p >= n) p = p < 0 ? -p : 2 * n - p - 2;
  return p;
}
const replica = (p, n) => (p < 0 ? 0 : p >= n ? n - 1 : p);

// ---------------------------------------------------------------------------
// medianBlur (8 bits; borda replicada)
// ---------------------------------------------------------------------------

/** cv2.medianBlur(img8, k) para qualquer número de canais (histograma com 16 grupos para achar rápido). */
export function medianBlur(img, k) {
  const { w, h, c, d } = img;
  const out = mat(w, h, c, Uint8Array), o = out.d, r = k >> 1;
  const hist = new Int32Array(256), grosso = new Int32Array(16), meio = (k * k) >> 1;
  const xr = new Int32Array(w + 2 * r + 1);
  for (let x = -r - 1; x < w + r; x++) xr[x + r + 1] = replica(x, w);
  for (let ch = 0; ch < c; ch++) {
    for (let y = 0; y < h; y++) {
      hist.fill(0); grosso.fill(0);
      const linhas = [];
      for (let dy = -r; dy <= r; dy++) linhas.push(replica(y + dy, h) * w);
      for (const yy of linhas) {
        for (let dx = -r; dx <= r; dx++) { const v = d[(yy + replica(dx, w)) * c + ch]; hist[v]++; grosso[v >> 4]++; }
      }
      for (let x = 0; x < w; x++) {
        if (x > 0) {
          const xs = xr[x], xe = xr[x + 2 * r + 1];
          for (const yy of linhas) {
            const a = d[(yy + xs) * c + ch], b = d[(yy + xe) * c + ch];
            hist[a]--; grosso[a >> 4]--; hist[b]++; grosso[b >> 4]++;
          }
        }
        let s = 0, g = 0;
        for (; g < 16; g++) { if (s + grosso[g] > meio) break; s += grosso[g]; }
        let v = g << 4;
        for (; ; v++) { s += hist[v]; if (s > meio) break; }
        o[(y * w + x) * c + ch] = v;
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// filtros separáveis em float32 (GaussianBlur, Sobel)
// ---------------------------------------------------------------------------

/** getGaussianKernel(n, sigma, CV_32F). */
export function nucleoGaussiano(n, sigma) {
  const scale2X = -0.125 / (sigma * sigma);
  const n2 = (n - 1) >> 1;
  const valores = [];
  let soma = 0;
  for (let i = 0, x = 1 - n; i < n2; i++, x += 2) {
    const t = Math.exp(x * x * scale2X);
    valores.push(t);
    soma += t;
  }
  soma *= 2;
  soma += 1;
  if ((n & 1) === 0) soma += 1;
  const mul1 = 1 / soma;
  const k = new Float32Array(n);
  for (let i = 0; i < n2; i++) { const t = valores[i] * mul1; k[i] = t; k[n - 1 - i] = t; }
  k[n2] = mul1;
  if ((n & 1) === 0) k[n2 + 1] = mul1;
  return k;
}

/**
 * Filtro separável float32 (FilterEngine do OpenCV, versão AVX2): linhas com RowVec_32f (FMA nos blocos de
 * 8 e no de 4 que sobra) e colunas com SymmColumnVec_32f (núcleo simétrico) ou o código pequeno (núcleo de 3).
 */
function sepFiltroF32(img, kx, ky, tipoX = "geral", tipoY = "simetrico") {
  const { w, h, c, d } = img;
  const W = w * c, rx = kx.length >> 1, ry = ky.length >> 1, nk = kx.length;
  const lim = W - (W % 8);
  const lim4 = W - (W % 4);   // linhas: blocos de 8 (AVX) e um de 4 (SSE), todos com FMA
  const tmp = new Float32Array(W * h);
  const L = new Float32Array((w + 2 * rx) * c);
  // de onde vem cada posição da linha estendida (BORDER_REFLECT_101)
  const fonte = new Int32Array(L.length);
  for (let x = -rx; x < w + rx; x++) {
    const sx = reflete101(x, w);
    for (let k = 0; k < c; k++) fonte[(x + rx) * c + k] = sx * c + k;
  }
  const k0 = kx[0];
  for (let y = 0; y < h; y++) {
    const base = y * W, o = y * W;
    for (let i = 0; i < L.length; i++) L[i] = d[base + fonte[i]];
    if (tipoX === "geral") {
      for (let i = 0; i < lim4; i++) {
        let s = f32(L[i] * k0);
        for (let k = 1, p = i + c; k < nk; k++, p += c) s = fma(L[p], kx[k], s);
        tmp[o + i] = s;
      }
      for (let i = lim4; i < W; i++) {
        let s = f32(k0 * L[i]);
        for (let k = 1, p = i + c; k < nk; k++, p += c) s = f32(s + f32(kx[k] * L[p]));
        tmp[o + i] = s;
      }
    } else if (tipoX === "assim3") {   // [-1, 0, 1] * k1
      const k1 = kx[2];
      for (let i = 0; i < W; i++) {
        const s = f32(L[i + 2 * c] - L[i]);
        tmp[o + i] = k1 !== 1 ? f32(s * k1) : s;
      }
    } else {                            // simétrico de 3: [k1, k0, k1]
      const kc = kx[1], k1 = kx[0];
      for (let i = 0; i < W; i++) tmp[o + i] = fma(L[i + c], kc, f32(f32(L[i] + L[i + 2 * c]) * k1));
    }
  }
  const out = mat(w, h, c);
  const o = out.d;
  const linhaY = (y) => reflete101(y, h) * W;
  const A = new Int32Array(ry + 1), B = new Int32Array(ry + 1);
  for (let y = 0; y < h; y++) {
    const ini = y * W;
    if (tipoY === "simetrico") {
      const kc = ky[ry];
      for (let k = 1; k <= ry; k++) { A[k] = linhaY(y + k); B[k] = linhaY(y - k); }
      const centro = linhaY(y);
      for (let i = 0; i < lim; i++) {
        let s = f32(tmp[centro + i] * kc);
        for (let k = 1; k <= ry; k++) s = fma(f32(tmp[A[k] + i] + tmp[B[k] + i]), ky[ry + k], s);
        o[ini + i] = s;
      }
      for (let i = lim; i < W; i++) {
        let s = f32(kc * tmp[centro + i]);
        for (let k = 1; k <= ry; k++) s = f32(s + f32(ky[ry + k] * f32(tmp[A[k] + i] + tmp[B[k] + i])));
        o[ini + i] = s;
      }
    } else if (tipoY === "simetrico3") {     // SymmColumnSmallVec_32f: (S0+S2)*k1 + S1*k0
      const kc = ky[1], k1 = ky[0];
      const a = linhaY(y - 1), b = linhaY(y), cc = linhaY(y + 1);
      for (let i = 0; i < W; i++) o[ini + i] = fma(f32(tmp[a + i] + tmp[cc + i]), k1, f32(tmp[b + i] * kc));
    } else {                                 // assimétrico de 3: (S2 - S0) * k1
      const k1 = ky[2];
      const a = linhaY(y - 1), cc = linhaY(y + 1);
      for (let i = 0; i < W; i++) {
        const s = f32(tmp[cc + i] - tmp[a + i]);
        o[ini + i] = k1 === 1 ? s : f32(s * k1);
      }
    }
  }
  return out;
}

/** cv2.GaussianBlur(img_float32, (0, 0), sigma). */
export function gaussianBlur(img, sigma) {
  if (!(sigma > 0)) return { ...img, d: img.d.slice() };
  const n = (Math.round(sigma * 4 * 2 + 1) | 1);
  const k = nucleoGaussiano(n, sigma);
  return sepFiltroF32(img, k, k, "geral", "simetrico");
}

/** cv2.Sobel(img_float32, CV_32F, dx, dy, ksize=3, scale=1/8) (um de dx/dy é 1). */
export function sobel8(img, dx) {
  const um = new Float32Array([-1, 0, 1]), liso = new Float32Array([0.125, 0.25, 0.125]);
  return dx ? sepFiltroF32(img, um, liso, "assim3", "simetrico3") : sepFiltroF32(img, liso, um, "simetrico3x", "assim3");
}

// ---------------------------------------------------------------------------
// erode / dilate (núcleo retangular; fora da foto não conta)
// ---------------------------------------------------------------------------

// mínimo/máximo de uma janela [i - r, i + k - 1 - r] (fora da foto não conta), van Herk/Gil-Werman
function janela1d(src, n, k, r, maximo, ini, passo, dst, g, hh) {
  const pior = maximo ? -Infinity : Infinity;
  const pega = (j) => (j < 0 || j >= n ? pior : src[ini + j * passo]);
  // blocos de k começando em -r
  const tot = n + k;
  for (let b = 0; b < tot; b += k) {
    let acc = pior;
    for (let j = 0; j < k && b + j < tot; j++) { const v = pega(b + j - r); acc = maximo ? (v > acc ? v : acc) : (v < acc ? v : acc); g[b + j] = acc; }
    acc = pior;
    for (let j = Math.min(k, tot - b) - 1; j >= 0; j--) { const v = pega(b + j - r); acc = maximo ? (v > acc ? v : acc) : (v < acc ? v : acc); hh[b + j] = acc; }
  }
  for (let i = 0; i < n; i++) {
    const a = hh[i], b = g[i + k - 1];
    dst[ini + i * passo] = maximo ? (a > b ? a : b) : (a < b ? a : b);
  }
}

function morfologia(img, kw, kh, maximo) {
  const { w, h, c, d } = img;
  const Tipo = d.constructor;
  const tmp = new Tipo(d.length), out = mat(w, h, c, Tipo);
  const rx = kw >> 1, ry = kh >> 1;
  const g = new Float64Array(Math.max(w, h) + Math.max(kw, kh) + 1), hh = new Float64Array(g.length);
  for (let y = 0; y < h; y++) for (let k = 0; k < c; k++) janela1d(d, w, kw, rx, maximo, y * w * c + k, c, tmp, g, hh);
  for (let i = 0; i < w * c; i++) janela1d(tmp, h, kh, ry, maximo, i, w * c, out.d, g, hh);
  return out;
}
/** cv2.erode(img, np.ones((k, k))) */
export const erode = (img, k) => morfologia(img, k, k, false);
/** cv2.dilate(img, np.ones((k, k))) */
export const dilate = (img, k) => morfologia(img, k, k, true);

// ---------------------------------------------------------------------------
// componentes conectados
// ---------------------------------------------------------------------------

/**
 * cv2.connectedComponentsWithStats(mask8, connectivity) -> {n, rotulos: Int32Array, areas: Int32Array}.
 * Os pedaços são os mesmos do OpenCV; a NUMERAÇÃO pode ser outra (o OpenCV numera em blocos de 2x2 e em
 * faixas paralelas), o que não muda nada no motor: ele só usa os rótulos para separar os pedaços.
 */
export function componentes(mask, vizinhanca = 8) {
  const { w, h } = mask;
  const m = mask.d, n = w * h;
  const rot = new Int32Array(n);
  const areas = [0];
  const pilha = new Int32Array(n);
  let atual = 0;
  for (let i0 = 0; i0 < n; i0++) {
    if (!m[i0] || rot[i0]) continue;
    atual++;
    let topo = 0, qtd = 0;
    pilha[topo++] = i0;
    rot[i0] = atual;
    while (topo) {
      const i = pilha[--topo];
      qtd++;
      const y = (i / w) | 0, x = i - y * w;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          if (vizinhanca === 4 && dx && dy) continue;
          const xx = x + dx;
          if (xx < 0 || xx >= w) continue;
          const j = yy * w + xx;
          if (m[j] && !rot[j]) { rot[j] = atual; pilha[topo++] = j; }
        }
      }
    }
    areas.push(qtd);
  }
  areas[0] = n - areas.reduce((a, b) => a + b, 0);
  return { n: atual + 1, rotulos: rot, areas: Int32Array.from(areas) };
}

// ---------------------------------------------------------------------------
// distanceTransform(DIST_L2, 3): com IPP o OpenCV usa ippiDistanceTransform_3x3_8u32f (pesos float32
// 0.955 e 1.3693, somas em float32, duas passadas)
// ---------------------------------------------------------------------------

export function distanceTransform3(mask) {
  const { w, h } = mask;
  const s = mask.d;
  const HV = f32(0.955), DIAG = f32(1.3693);
  const INF = Infinity;
  const out = mat(w, h, 1), t = out.d;
  for (let i = 0; i < h; i++) {
    for (let j = 0; j < w; j++) {
      const q = i * w + j;
      if (!s[q]) { t[q] = 0; continue; }
      let m = j > 0 ? f32(t[q - 1] + HV) : INF;
      if (i > 0) {
        const c = q - w;
        m = Math.min(m, f32(t[c] + HV));
        if (j > 0) m = Math.min(m, f32(t[c - 1] + DIAG));
        if (j < w - 1) m = Math.min(m, f32(t[c + 1] + DIAG));
      }
      t[q] = m;
    }
  }
  for (let i = h - 1; i >= 0; i--) {
    for (let j = w - 1; j >= 0; j--) {
      const q = i * w + j;
      let m = t[q];
      if (m === 0) continue;
      if (j < w - 1) m = Math.min(m, f32(t[q + 1] + HV));
      if (i < h - 1) {
        const c = q + w;
        m = Math.min(m, f32(t[c] + HV));
        if (j > 0) m = Math.min(m, f32(t[c - 1] + DIAG));
        if (j < w - 1) m = Math.min(m, f32(t[c + 1] + DIAG));
      }
      t[q] = m;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// watershed (segmentation.cpp)
// ---------------------------------------------------------------------------

/** cv2.watershed(img8 3 canais, marcas Int32) — altera as marcas. */
export function watershed(img, marcas) {
  const { w, h } = img;
  const p = img.d, m = marcas.d;
  const WSHED = -1, NAFILA = -2;
  const filas = Array.from({ length: 256 }, () => []);
  const cabeca = new Int32Array(256);
  const dif = (a, b) => Math.max(Math.abs(p[a * 3] - p[b * 3]), Math.abs(p[a * 3 + 1] - p[b * 3 + 1]), Math.abs(p[a * 3 + 2] - p[b * 3 + 2]));
  for (let j = 0; j < w; j++) { m[j] = WSHED; m[j + w * (h - 1)] = WSHED; }
  for (let i = 1; i < h - 1; i++) {
    m[i * w] = WSHED; m[i * w + w - 1] = WSHED;
    for (let j = 1; j < w - 1; j++) {
      const q = i * w + j;
      if (m[q] < 0) m[q] = 0;
      if (m[q] === 0 && (m[q - 1] > 0 || m[q + 1] > 0 || m[q - w] > 0 || m[q + w] > 0)) {
        let idx = 256;
        if (m[q - 1] > 0) idx = dif(q, q - 1);
        if (m[q + 1] > 0) idx = Math.min(idx, dif(q, q + 1));
        if (m[q - w] > 0) idx = Math.min(idx, dif(q, q - w));
        if (m[q + w] > 0) idx = Math.min(idx, dif(q, q + w));
        filas[idx].push(q);
        m[q] = NAFILA;
      }
    }
  }
  let ativa = 0;
  while (ativa < 256 && cabeca[ativa] >= filas[ativa].length) ativa++;
  if (ativa === 256) return marcas;
  for (;;) {
    if (cabeca[ativa] >= filas[ativa].length) {
      let i = ativa + 1;
      while (i < 256 && cabeca[i] >= filas[i].length) i++;
      if (i === 256) break;
      ativa = i;
    }
    const q = filas[ativa][cabeca[ativa]++];
    if (cabeca[ativa] > 4096 && cabeca[ativa] * 2 > filas[ativa].length) {   // libera memória da fila
      filas[ativa] = filas[ativa].slice(cabeca[ativa]); cabeca[ativa] = 0;
    }
    let lab = 0, t;
    t = m[q - 1]; if (t > 0) lab = t;
    t = m[q + 1]; if (t > 0) { if (lab === 0) lab = t; else if (t !== lab) lab = WSHED; }
    t = m[q - w]; if (t > 0) { if (lab === 0) lab = t; else if (t !== lab) lab = WSHED; }
    t = m[q + w]; if (t > 0) { if (lab === 0) lab = t; else if (t !== lab) lab = WSHED; }
    m[q] = lab;
    if (lab === WSHED) continue;
    for (const v of [q - 1, q + 1, q - w, q + w]) {
      if (m[v] === 0) {
        const d = dif(q, v);
        filas[d].push(v);
        if (d < ativa) ativa = d;
        m[v] = NAFILA;
      }
    }
  }
  return marcas;
}

// ---------------------------------------------------------------------------
// pyrDown / pyrUp (float32)
// ---------------------------------------------------------------------------

// (pyramids.cpp não tem versão AVX2: as contas vetoriais são multiplicação e soma separadas, sem FMA)

/** cv2.pyrDown(img_float32) com o tamanho padrão ((w+1)/2, (h+1)/2). */
export function pyrDown(img) {
  const { w, h, c, d } = img;
  const dw = (w + 1) >> 1, dh = (h + 1) >> 1;
  const W = w * c, DW = dw * c;
  const width0 = Math.min(((w - 2 - 1) >> 1) + 1, dw) * c;
  // até onde vai o código vetorial (SSE, 4 floats) na horizontal
  const Wr = width0 - c;
  let fimVet = c;
  if (Wr > 0) {
    if (c === 1) fimVet = c + Math.floor(Wr / 4) * 4;
    else if (c === 2) fimVet = c + Math.floor(Wr / 8) * 8;
    else if (c === 3) fimVet = Wr >= 4 ? c + 3 * (Math.floor((Wr - 4) / 3) + 1) : c;
    else if (c === 4) fimVet = c + Math.floor(Wr / 4) * 4;
  }
  const vet = (a, b, cc, e, g) => f32(f32(cc * 6) + f32(f32(f32(b + e) * 4) + f32(a + g)));
  const esc = (a, b, cc, e, g) => f32(f32(f32(f32(cc * 6) + f32(f32(b + e) * 4)) + a) + g);
  const linhas = new Map();
  const linha = (sy) => {
    if (linhas.has(sy)) return linhas.get(sy);
    const base = reflete101(sy, h) * W;
    const r = new Float32Array(DW);
    for (let x = 0; x < DW; x++) {
      const px = (x / c) | 0, k = x % c;
      const at = (dx) => d[base + reflete101(px * 2 + dx, w) * c + k];
      r[x] = (x >= c && x < fimVet ? vet : esc)(at(-2), at(-1), at(0), at(1), at(2));
    }
    linhas.set(sy, r);
    return r;
  };
  const out = mat(dw, dh, c);
  const lim = DW - (DW % 4);
  for (let y = 0; y < dh; y++) {
    const [r0, r1, r2, r3, r4] = [-2, -1, 0, 1, 2].map((k) => linha(y * 2 + k));
    for (let x = 0; x < DW; x++) {
      let v;
      if (x < lim) v = f32(f32(f32(f32(f32(r1[x] + r3[x]) + r2[x]) * 4) + f32(f32(r0[x] + r4[x]) + f32(r2[x] + r2[x]))) * (1 / 256));
      else v = f32(f32(f32(f32(f32(r2[x] * 6) + f32(f32(r1[x] + r3[x]) * 4)) + r0[x]) + r4[x]) * (1 / 256));
      out.d[y * DW + x] = v;
    }
    for (const k of [...linhas.keys()]) if (k < y * 2 - 2) linhas.delete(k);
  }
  return out;
}

/** cv2.pyrUp(img_float32, dstsize=(dw, dh)). */
export function pyrUp(img, dw = img.w * 2, dh = img.h * 2) {
  const { w, h, c, d } = img;
  const W = w * c, DW = dw * c;
  const linha = (sy) => {
    const base = (reflete101(sy * 2, h * 2) >> 1) * W;
    const r = new Float32Array(Math.max(DW, 2 * W) + c);
    const S = (x) => d[base + x];
    if (W === c) { for (let x = 0; x < c; x++) r[x] = r[x + c] = f32(S(x) * 8); return r; }
    for (let x = 0; x < c; x++) {
      r[x] = f32(f32(S(x) * 6) + f32(S(x + c) * 2));
      r[x + c] = f32(f32(S(x) + S(x + c)) * 4);
      const sx = W - c + x;
      const dx = (((sx / c) | 0) * 2) * c + (sx % c);
      r[dx] = f32(S(sx - c) + f32(S(sx) * 7));
      r[dx + c] = f32(S(sx) * 8);
      if (dw > w * 2) r[(dw - 1) * c + x] = r[dx + c];
    }
    for (let x = c; x < W - c; x++) {
      const dx = (((x / c) | 0) * 2) * c + (x % c);
      r[dx] = f32(f32(S(x - c) + f32(S(x) * 6)) + S(x + c));
      r[dx + c] = f32(f32(S(x) + S(x + c)) * 4);
    }
    return r;
  };
  const out = mat(dw, dh, c);
  let r0 = linha(-1), r1 = linha(0), r2;
  for (let y = 0; y < h; y++) {
    r2 = linha(y + 1);
    const y0 = y * 2, y1 = Math.min(y * 2 + 1, dh - 1);
    for (let x = 0; x < DW; x++) {
      if (y1 !== y0) out.d[y1 * DW + x] = f32(f32(f32(r1[x] + r2[x]) * 4) * (1 / 64));
      out.d[y0 * DW + x] = f32(f32(f32(r0[x] + f32(r1[x] * 6)) + r2[x]) * (1 / 64));
    }
    r0 = r1; r1 = r2;
  }
  if (dh > h * 2) out.d.copyWithin((h * 2) * DW, (h * 2 - 2) * DW, (h * 2 - 1) * DW);
  return out;
}

// ---------------------------------------------------------------------------
// resize
// ---------------------------------------------------------------------------

/** cvRound: arredonda para o par mais perto no empate. */
export const rint = (x) => { const r = Math.round(x); return r - x === 0.5 && (r & 1) ? r - 1 : r; };

function tabelaLinear(sn, dn) {
  const escala = sn / dn;
  const ofs = new Int32Array(dn), a = new Float32Array(dn);
  let xmax = dn;
  for (let dx = 0; dx < dn; dx++) {
    let fx = f32((dx + 0.5) * escala - 0.5);
    let sx = Math.floor(fx);
    fx = f32(fx - sx);
    if (sx < 0) { fx = 0; sx = 0; }
    if (sx + 1 >= sn) {
      xmax = Math.min(xmax, dx);
      if (sx >= sn - 1) { fx = 0; sx = sn - 1; }
    }
    ofs[dx] = sx; a[dx] = fx;
  }
  return { ofs, a, xmax };
}

/** Coordenadas do resize linear do IPP: posição calculada em double, fração em float32. */
function tabelaLinearIpp(sn, dn) {
  const escala = sn / dn;
  const ofs = new Int32Array(dn), a = new Float32Array(dn);
  for (let d = 0; d < dn; d++) {
    const fd = (d + 0.5) * escala - 0.5;
    let s = Math.floor(fd), f = f32(fd - s);
    if (s < 0) { s = 0; f = 0; }
    if (s >= sn - 1) { s = sn - 1; f = 0; }
    ofs[d] = s; a[d] = f;
  }
  return { ofs, a };
}

/**
 * cv2.resize(img_float32, (dw, dh), INTER_LINEAR). Com IPP (fotos de 2x2 para cima) o OpenCV usa o
 * ippiResizeLinear: t = a + fx*(b - a) com FMA, na horizontal e depois na vertical.
 */
export function resizeLinearF32(img, dw, dh) {
  const { w, h, c, d } = img;
  if (dw === w && dh === h) return { ...img, d: d.slice() };
  if (w < 2 || h < 2) return resizeLinearF32SemIpp(img, dw, dh);
  const X = tabelaLinearIpp(w, dw), Y = tabelaLinearIpp(h, dh);
  const out = mat(dw, dh, c);
  const W = w * c;
  for (let dy = 0; dy < dh; dy++) {
    const sy = Y.ofs[dy], fy = Y.a[dy];
    const r0 = sy * W, r1 = Math.min(sy + 1, h - 1) * W;
    let o = dy * dw * c;
    for (let dx = 0; dx < dw; dx++) {
      const sx = X.ofs[dx], fx = X.a[dx];
      const i0 = sx * c, i1 = Math.min(sx + 1, w - 1) * c;
      for (let k = 0; k < c; k++, o++) {
        const a = d[r0 + i0 + k], b = d[r0 + i1 + k], cc = d[r1 + i0 + k], dd = d[r1 + i1 + k];
        const t0 = fma(fx, f32(b - a), a), t1 = fma(fx, f32(dd - cc), cc);
        out.d[o] = fma(fy, f32(t1 - t0), t0);
      }
    }
  }
  return out;
}

/** resize linear do próprio OpenCV (sem IPP), usado quando a foto tem 1 linha ou 1 coluna. */
function resizeLinearF32SemIpp(img, dw, dh) {
  const { w, h, c, d } = img;
  const { ofs, a, xmax } = tabelaLinear(w, dw);
  const linhaH = (sy) => {
    const r = new Float32Array(dw * c), base = sy * w * c;
    for (let dx = 0; dx < dw; dx++) {
      const sx = ofs[dx], fx = a[dx], a0 = f32(1 - fx);
      for (let k = 0; k < c; k++) {
        const s0 = d[base + sx * c + k];
        r[dx * c + k] = dx < xmax ? f32(f32(s0 * a0) + f32(d[base + (sx + 1) * c + k] * fx)) : s0;
      }
    }
    return r;
  };
  const cache = new Map();
  const pegar = (sy) => { if (!cache.has(sy)) cache.set(sy, linhaH(sy)); return cache.get(sy); };
  const out = mat(dw, dh, c);
  const escY = h / dh;
  for (let dy = 0; dy < dh; dy++) {
    let fy = f32((dy + 0.5) * escY - 0.5);
    const sy = Math.floor(fy);
    fy = f32(fy - sy);
    const b0 = f32(1 - fy), b1 = fy;
    const S0 = pegar(Math.min(Math.max(sy, 0), h - 1)), S1 = pegar(Math.min(Math.max(sy + 1, 0), h - 1));
    for (let x = 0; x < dw * c; x++) out.d[dy * dw * c + x] = f32(f32(S0[x] * b0) + f32(S1[x] * b1));
    for (const k of [...cache.keys()]) if (k < sy) cache.delete(k);
  }
  return out;
}

/** cv2.resize(img8, (dw, dh), INTER_LINEAR) (ponto fixo de 11 bits). */
export function resizeLinearU8(img, dw, dh) {
  const { w, h, c, d } = img;
  if (dw === w && dh === h) return { ...img, d: d.slice() };
  const ONE = 2048;
  const { ofs, a, xmax } = tabelaLinear(w, dw);
  const ia = new Int32Array(dw * 2);
  for (let dx = 0; dx < dw; dx++) { ia[dx * 2] = rint(f32(f32(1 - a[dx]) * ONE)); ia[dx * 2 + 1] = rint(f32(a[dx] * ONE)); }
  const linhaH = (sy) => {
    const r = new Int32Array(dw * c), base = sy * w * c;
    for (let dx = 0; dx < dw; dx++) {
      const sx = ofs[dx];
      for (let k = 0; k < c; k++) {
        r[dx * c + k] = dx < xmax ? d[base + sx * c + k] * ia[dx * 2] + d[base + (sx + 1) * c + k] * ia[dx * 2 + 1] : d[base + sx * c + k] * ONE;
      }
    }
    return r;
  };
  const out = mat(dw, dh, c, Uint8Array);
  const escY = h / dh;
  const cache = new Map();
  const pegar = (sy) => { if (!cache.has(sy)) cache.set(sy, linhaH(sy)); return cache.get(sy); };
  for (let dy = 0; dy < dh; dy++) {
    let fy = f32((dy + 0.5) * escY - 0.5);
    const sy = Math.floor(fy);
    fy = f32(fy - sy);
    const b0 = rint(f32(f32(1 - fy) * ONE)), b1 = rint(f32(fy * ONE));
    const S0 = pegar(Math.min(Math.max(sy, 0), h - 1)), S1 = pegar(Math.min(Math.max(sy + 1, 0), h - 1));
    for (let x = 0; x < dw * c; x++) {
      const v = (((b0 * (S0[x] >> 4)) >> 16) + ((b1 * (S1[x] >> 4)) >> 16) + 2) >> 2;
      out.d[dy * dw * c + x] = v < 0 ? 0 : v > 255 ? 255 : v;
    }
    for (const k of [...cache.keys()]) if (k < sy) cache.delete(k);
  }
  return out;
}

function tabelaArea(ssize, dsize, cn, escala) {
  const tab = [];
  for (let dx = 0; dx < dsize; dx++) {
    const fsx1 = dx * escala, fsx2 = fsx1 + escala;
    const cell = Math.min(escala, ssize - fsx1);
    let sx1 = Math.ceil(fsx1), sx2 = Math.floor(fsx2);
    sx2 = Math.min(sx2, ssize - 1);
    sx1 = Math.min(sx1, sx2);
    if (sx1 - fsx1 > 1e-3) tab.push([dx * cn, (sx1 - 1) * cn, f32((sx1 - fsx1) / cell)]);
    for (let sx = sx1; sx < sx2; sx++) tab.push([dx * cn, sx * cn, f32(1.0 / cell)]);
    if (fsx2 - sx2 > 1e-3) tab.push([dx * cn, sx2 * cn, f32(Math.min(Math.min(fsx2 - sx2, 1), cell) / cell)]);
  }
  return tab;
}

/** cv2.resize(img_float32, (dw, dh), INTER_AREA) para redução. */
export function resizeAreaF32(img, dw, dh) {
  const { w, h, c, d } = img;
  if (dw === w && dh === h) return { ...img, d: d.slice() };
  const sx = w / dw, sy = h / dh;
  const out = mat(dw, dh, c);
  const DW = dw * c;
  const ix = Math.round(sx), iy = Math.round(sy);
  if (Math.abs(sx - ix) < 2.220446049250313e-16 && Math.abs(sy - iy) < 2.220446049250313e-16) {
    const area = ix * iy, esc = f32(1 / area);
    for (let dy = 0; dy < dh; dy++) {
      for (let x = 0; x < DW; x++) {
        const px = (x / c) | 0, k = x % c;
        const vals = [];
        for (let a = 0; a < iy; a++) for (let b = 0; b < ix; b++) vals.push(d[((dy * iy + a) * w + px * ix + b) * c + k]);
        let s = 0, q = 0;
        for (; q <= area - 4; q += 4) s = f32(s + f32(f32(f32(vals[q] + vals[q + 1]) + vals[q + 2]) + vals[q + 3]));
        for (; q < area; q++) s = f32(s + vals[q]);
        out.d[dy * DW + x] = f32(s * esc);
      }
    }
    return out;
  }
  const xtab = tabelaArea(w, dw, c, sx), ytab = tabelaArea(h, dh, 1, sy);
  const soma = new Float32Array(DW), buf = new Float32Array(DW);
  let ant = ytab.length ? ytab[0][0] : 0;
  for (let j = 0; j < ytab.length; j++) {
    const [dy, sIdx, beta] = ytab[j];
    buf.fill(0);
    const base = sIdx * w * c;
    for (const [dxn, sxn, alfa] of xtab) for (let k = 0; k < c; k++) buf[dxn + k] = f32(buf[dxn + k] + f32(d[base + sxn + k] * alfa));
    if (dy !== ant) {
      out.d.set(soma, ant * DW);
      for (let x = 0; x < DW; x++) soma[x] = f32(buf[x] * beta);
      ant = dy;
    } else {
      for (let x = 0; x < DW; x++) soma[x] = f32(soma[x] + f32(buf[x] * beta));
    }
  }
  out.d.set(soma, ant * DW);
  return out;
}
