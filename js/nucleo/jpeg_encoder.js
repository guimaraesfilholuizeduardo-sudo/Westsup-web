// Gravador de JPEG igual ao do Pillow (libjpeg-turbo 3), para as fotos prontas sairem IDÊNTICAS às do
// programa: img.save(..., "JPEG", quality=Q, subsampling=0, optimize=True, icc_profile=...).
// Tradução de jccolor.c (RGB -> YCbCr), jcsample/jcprepct (bordas repetidas até múltiplo de 8),
// jfdctint.c (DCT "islow"), jcdctmgr.c (quantização por recíproco), jchuff.c (tabelas de Huffman
// otimizadas) e jcmarker.c (marcadores), com as mesmas contas inteiras.
//   codificarJpeg({largura, altura, canais: 3 ou 1, px}, {qualidade, icc}) -> Uint8Array
// Só o que o WESTSUP usa: linha de base, 4:4:4 (ou cinza), Huffman otimizado, sem reinícios.

const NATURAL = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21,
  28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63];

const LUMA = [16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62,
  18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99];
const CROMA = [17, 18, 24, 47, 99, 99, 99, 99, 18, 21, 26, 66, 99, 99, 99, 99, 24, 26, 56, 99, 99, 99, 99, 99, 47, 66, 99, 99, 99, 99, 99, 99,
  99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99];

/** jpeg_quality_scaling + jpeg_add_quant_table (force_baseline). */
export function tabelaQuant(base, qualidade) {
  let q = Math.min(100, Math.max(1, qualidade));
  q = q < 50 ? Math.trunc(5000 / q) : 200 - q * 2;
  return base.map((v) => Math.min(255, Math.max(1, Math.trunc((v * q + 50) / 100))));
}

// ---------------- quantização (compute_reciprocal / quantize, DCTELEM de 16 bits) ----------------
function divisores(tabela) {
  const recip = new Uint32Array(64), corr = new Uint32Array(64), shift = new Int32Array(64);
  for (let i = 0; i < 64; i++) {
    const divisor = tabela[i] << 3;
    const b = 31 - Math.clz32(divisor);
    let r = 16 + b;
    let fq = Math.floor(2 ** r / divisor);
    const fr = 2 ** r % divisor;
    let c = divisor >>> 1;
    if (fr === 0) { fq = Math.floor(fq / 2); r--; } else if (fr <= (divisor >>> 1)) c++; else fq++;
    recip[i] = fq & 0xffff; corr[i] = c & 0xffff; shift[i] = r - 16;
  }
  return { recip, corr, shift };
}

// ---------------- DCT islow (jfdctint.c) ----------------
const CB = 13, P1 = 2;
const F0298 = 2446, F0390 = 3196, F0541 = 4433, F0765 = 6270, F0899 = 7373, F1175 = 9633, F1501 = 12299,
  F1847 = 15137, F1961 = 16069, F2053 = 16819, F2562 = 20995, F3072 = 25172;
const desc = (x, n) => (x + (1 << (n - 1))) >> n;
const curto = (x) => (x << 16) >> 16;    // (DCTELEM) com 16 bits

function fdct(d) {
  for (let o = 0; o < 64; o += 8) {
    const t0 = d[o] + d[o + 7], t7 = d[o] - d[o + 7], t1 = d[o + 1] + d[o + 6], t6 = d[o + 1] - d[o + 6];
    const t2 = d[o + 2] + d[o + 5], t5 = d[o + 2] - d[o + 5], t3 = d[o + 3] + d[o + 4], t4 = d[o + 3] - d[o + 4];
    const t10 = t0 + t3, t13 = t0 - t3, t11 = t1 + t2, t12 = t1 - t2;
    d[o] = curto((t10 + t11) << P1);
    d[o + 4] = curto((t10 - t11) << P1);
    let z1 = (t12 + t13) * F0541;
    d[o + 2] = curto(desc(z1 + t13 * F0765, CB - P1));
    d[o + 6] = curto(desc(z1 - t12 * F1847, CB - P1));
    z1 = t4 + t7; let z2 = t5 + t6, z3 = t4 + t6, z4 = t5 + t7;
    const z5 = (z3 + z4) * F1175;
    const a4 = t4 * F0298, a5 = t5 * F2053, a6 = t6 * F3072, a7 = t7 * F1501;
    z1 *= -F0899; z2 *= -F2562; z3 *= -F1961; z4 *= -F0390;
    z3 += z5; z4 += z5;
    d[o + 7] = curto(desc(a4 + z1 + z3, CB - P1));
    d[o + 5] = curto(desc(a5 + z2 + z4, CB - P1));
    d[o + 3] = curto(desc(a6 + z2 + z3, CB - P1));
    d[o + 1] = curto(desc(a7 + z1 + z4, CB - P1));
  }
  for (let o = 0; o < 8; o++) {
    const t0 = d[o] + d[o + 56], t7 = d[o] - d[o + 56], t1 = d[o + 8] + d[o + 48], t6 = d[o + 8] - d[o + 48];
    const t2 = d[o + 16] + d[o + 40], t5 = d[o + 16] - d[o + 40], t3 = d[o + 24] + d[o + 32], t4 = d[o + 24] - d[o + 32];
    const t10 = t0 + t3, t13 = t0 - t3, t11 = t1 + t2, t12 = t1 - t2;
    d[o] = curto(desc(t10 + t11, P1));
    d[o + 32] = curto(desc(t10 - t11, P1));
    let z1 = (t12 + t13) * F0541;
    d[o + 16] = curto(desc(z1 + t13 * F0765, CB + P1));
    d[o + 48] = curto(desc(z1 - t12 * F1847, CB + P1));
    z1 = t4 + t7; let z2 = t5 + t6, z3 = t4 + t6, z4 = t5 + t7;
    const z5 = (z3 + z4) * F1175;
    const a4 = t4 * F0298, a5 = t5 * F2053, a6 = t6 * F3072, a7 = t7 * F1501;
    z1 *= -F0899; z2 *= -F2562; z3 *= -F1961; z4 *= -F0390;
    z3 += z5; z4 += z5;
    d[o + 56] = curto(desc(a4 + z1 + z3, CB + P1));
    d[o + 40] = curto(desc(a5 + z2 + z4, CB + P1));
    d[o + 24] = curto(desc(a6 + z2 + z3, CB + P1));
    d[o + 8] = curto(desc(a7 + z1 + z4, CB + P1));
  }
}

function quantizar(ws, dv, saida, o) {
  for (let i = 0; i < 64; i++) {
    let t = ws[i];
    const neg = t < 0;
    if (neg) t = -t;
    let p = (t + dv.corr[i]) * dv.recip[i];
    p = Math.floor(p / 2 ** (dv.shift[i] + 16));
    t = curto(p);
    saida[o + i] = neg ? -t : t;
  }
}

// ---------------- planos de cor com as bordas repetidas ----------------
const FIX = (x) => Math.floor(x * 65536 + 0.5);
const RY = FIX(0.299), GY = FIX(0.587), BY = FIX(0.114), RCB = -FIX(0.16874), GCB = -FIX(0.33126), BCB = FIX(0.5),
  GCR = -FIX(0.41869), BCR = -FIX(0.08131);
const META = 32768, CENTRO = (128 << 16) + 32767;

function planos(img) {
  const { largura: w, altura: h, canais, px } = img;
  const lb = Math.ceil(w / 8) * 8, ab = Math.ceil(h / 8) * 8;
  const n = canais === 1 ? 1 : 3;
  const ps = Array.from({ length: n }, () => new Uint8Array(lb * ab));
  for (let y = 0; y < ab; y++) {
    const sy = Math.min(y, h - 1);
    for (let x = 0; x < lb; x++) {
      const sx = Math.min(x, w - 1);
      const k = (sy * w + sx) * canais, d = y * lb + x;
      if (n === 1) { ps[0][d] = px[k]; continue; }
      const r = px[k], g = px[k + 1], b = px[k + 2];
      ps[0][d] = (RY * r + GY * g + BY * b + META) >> 16;
      ps[1][d] = (RCB * r + GCB * g + BCB * b + CENTRO) >> 16;
      ps[2][d] = (BCB * r + GCR * g + BCR * b + CENTRO) >> 16;
    }
  }
  return { ps, lb, ab };
}

// ---------------- Huffman ----------------
const nbits = (v) => (v === 0 ? 0 : 32 - Math.clz32(v));

function contar(coefs, nblocos, dc, ac) {
  let ultimo = 0;
  for (let b = 0; b < nblocos; b++) {
    const o = b * 64;
    const diff = coefs[o] - ultimo;
    ultimo = coefs[o];
    dc[nbits(Math.abs(diff))]++;
    let r = 0;
    for (let k = 1; k < 64; k++) {
      const v = coefs[o + NATURAL[k]];
      if (v === 0) { r++; continue; }
      while (r > 15) { ac[0xf0]++; r -= 16; }
      ac[(r << 4) + nbits(Math.abs(v))]++;
      r = 0;
    }
    if (r > 0) ac[0]++;
  }
}

/** jpeg_gen_optimal_table (jchuff.c). */
export function tabelaOtima(freqOriginal) {
  const freq = Float64Array.from(freqOriginal);
  freq[256] = 1;
  const bits = new Int32Array(34), bitPos = new Int32Array(33), codesize = new Int32Array(257), nz = new Int32Array(257);
  const others = new Int32Array(257).fill(-1);
  let n = 0;
  for (let i = 0; i < 257; i++) if (freq[i]) { nz[n] = i; freq[n] = freq[i]; n++; }
  for (;;) {
    let c1 = -1, c2 = -1, v = 1e9, v2 = 1e9;
    for (let i = 0; i < n; i++) {
      if (freq[i] <= v2) {
        if (freq[i] <= v) { c2 = c1; v2 = v; v = freq[i]; c1 = i; } else { v2 = freq[i]; c2 = i; }
      }
    }
    if (c2 < 0) break;
    freq[c1] += freq[c2];
    freq[c2] = 1000000001;
    codesize[c1]++;
    while (others[c1] >= 0) { c1 = others[c1]; codesize[c1]++; }
    others[c1] = c2;
    codesize[c2]++;
    while (others[c2] >= 0) { c2 = others[c2]; codesize[c2]++; }
  }
  for (let i = 0; i < n; i++) bits[codesize[i]]++;
  let p = 0;
  for (let i = 1; i <= 32; i++) { bitPos[i] = p; p += bits[i]; }
  for (let i = 32; i > 16; i--) {
    while (bits[i] > 0) {
      let j = i - 2;
      while (bits[j] === 0) j--;
      bits[i] -= 2; bits[i - 1]++; bits[j + 1] += 2; bits[j]--;
    }
  }
  let i = 16;
  while (bits[i] === 0) i--;
  bits[i]--;
  const huffval = new Uint8Array(256);
  for (let k = 0; k < n - 1; k++) { huffval[bitPos[codesize[k]]] = nz[k]; bitPos[codesize[k]]++; }
  const total = bits.slice(1, 17).reduce((s, x) => s + x, 0);
  return { bits: Array.from(bits.slice(1, 17)), huffval: Array.from(huffval.slice(0, total)) };
}

/** Códigos (jpeg_make_c_derived_tbl). */
function derivar(t) {
  const codigo = new Int32Array(256), tam = new Int32Array(256);
  let k = 0, c = 0;
  for (let l = 1; l <= 16; l++) {
    for (let i = 0; i < t.bits[l - 1]; i++) { const s = t.huffval[k++]; codigo[s] = c++; tam[s] = l; }
    c <<= 1;
  }
  return { codigo, tam };
}

class Bits {
  constructor() { this.saida = []; this.buf = 0; this.n = 0; }
  por(codigo, tam) {
    for (let i = tam - 1; i >= 0; i--) {
      this.buf = (this.buf << 1) | ((codigo >>> i) & 1);
      if (++this.n === 8) {
        this.saida.push(this.buf);
        if (this.buf === 0xff) this.saida.push(0);
        this.buf = 0; this.n = 0;
      }
    }
  }
  fim() { if (this.n) this.por(0x7f, 8 - this.n); }
}

// ---------------- arquivo ----------------
export function codificarJpeg(img, { qualidade = 95, icc = null } = {}) {
  const { ps, lb, ab } = planos(img);
  const nb = (lb / 8) * (ab / 8);
  const cinza = ps.length === 1;
  const tabelas = [tabelaQuant(LUMA, qualidade), tabelaQuant(CROMA, qualidade)];
  const dvs = tabelas.map(divisores);
  const ws = new Int32Array(64);
  // coeficientes de cada componente, blocos na ordem de varredura (4:4:4 = um bloco por componente por MCU)
  const coefs = ps.map((plano, c) => {
    const saida = new Int32Array(nb * 64);
    const dv = dvs[c === 0 ? 0 : 1];
    let b = 0;
    for (let by = 0; by < ab; by += 8) {
      for (let bx = 0; bx < lb; bx += 8) {
        for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) ws[y * 8 + x] = plano[(by + y) * lb + bx + x] - 128;
        fdct(ws);
        quantizar(ws, dv, saida, b * 64);
        b++;
      }
    }
    return saida;
  });
  // tabelas de Huffman otimizadas (0 = luminância, 1 = crominância)
  const freqs = [0, 1].map(() => ({ dc: new Float64Array(257), ac: new Float64Array(257) }));
  coefs.forEach((cf, c) => contar(cf, nb, freqs[c === 0 ? 0 : 1].dc, freqs[c === 0 ? 0 : 1].ac));
  const usadas = cinza ? [0] : [0, 1];
  const huff = usadas.map((t) => ({ dc: tabelaOtima(freqs[t].dc), ac: tabelaOtima(freqs[t].ac) }));
  const der = huff.map((h) => ({ dc: derivar(h.dc), ac: derivar(h.ac) }));

  // dados (MCU = um bloco de cada componente)
  const bits = new Bits();
  const ultimo = [0, 0, 0];
  for (let b = 0; b < nb; b++) {
    for (let c = 0; c < ps.length; c++) {
      const t = der[c === 0 ? 0 : 1];
      const cf = coefs[c], o = b * 64;
      let diff = cf[o] - ultimo[c];
      ultimo[c] = cf[o];
      let s = nbits(Math.abs(diff));
      bits.por(t.dc.codigo[s], t.dc.tam[s]);
      if (s) { if (diff < 0) diff += (1 << s) - 1; bits.por(diff & ((1 << s) - 1), s); }
      let r = 0;
      for (let k = 1; k < 64; k++) {
        let v = cf[o + NATURAL[k]];
        if (v === 0) { r++; continue; }
        while (r > 15) { bits.por(t.ac.codigo[0xf0], t.ac.tam[0xf0]); r -= 16; }
        s = nbits(Math.abs(v));
        const sim = (r << 4) + s;
        bits.por(t.ac.codigo[sim], t.ac.tam[sim]);
        if (v < 0) v += (1 << s) - 1;
        bits.por(v & ((1 << s) - 1), s);
        r = 0;
      }
      if (r > 0) bits.por(t.ac.codigo[0], t.ac.tam[0]);
    }
  }
  bits.fim();

  // marcadores
  const out = [];
  const b2 = (v) => out.push((v >> 8) & 0xff, v & 0xff);
  out.push(0xff, 0xd8);
  out.push(0xff, 0xe0); b2(16); out.push(0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0); b2(1); b2(1); out.push(0, 0);
  if (icc && icc.length) {
    const max = 65533 - 14;
    const partes = [];
    for (let i = 0; i < icc.length; i += max) partes.push(icc.subarray(i, i + max));
    partes.forEach((p, k) => {
      out.push(0xff, 0xe2); b2(2 + 14 + p.length);
      for (const ch of "ICC_PROFILE") out.push(ch.charCodeAt(0));
      out.push(0, k + 1, partes.length);
      for (const v of p) out.push(v);
    });
  }
  usadas.forEach((t) => {
    out.push(0xff, 0xdb); b2(67); out.push(t);
    for (let i = 0; i < 64; i++) out.push(tabelas[t][NATURAL[i]]);
  });
  out.push(0xff, 0xc0); b2(8 + 3 * ps.length); out.push(8); b2(img.altura); b2(img.largura); out.push(ps.length);
  for (let c = 0; c < ps.length; c++) out.push(c + 1, 0x11, c === 0 ? 0 : 1);
  usadas.forEach((t) => {
    for (const [classe, h] of [[0, huff[t].dc], [1, huff[t].ac]]) {
      out.push(0xff, 0xc4); b2(2 + 1 + 16 + h.huffval.length); out.push((classe << 4) | t);
      out.push(...h.bits, ...h.huffval);
    }
  });
  out.push(0xff, 0xda); b2(6 + 2 * ps.length); out.push(ps.length);
  for (let c = 0; c < ps.length; c++) out.push(c + 1, c === 0 ? 0x00 : 0x11);
  out.push(0, 63, 0);
  const cab = Uint8Array.from(out);
  const dados = Uint8Array.from(bits.saida);
  const r = new Uint8Array(cab.length + dados.length + 2);
  r.set(cab); r.set(dados, cab.length); r[r.length - 2] = 0xff; r[r.length - 1] = 0xd9;
  return r;
}
