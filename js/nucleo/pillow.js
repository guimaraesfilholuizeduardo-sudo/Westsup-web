// Operações de imagem com as MESMAS contas do Pillow 13 (libImaging), para o site dar os mesmos pixels
// e as mesmas cores que o programa em Python:
//     reduzir()      -> Image.reduce (Reduce.c)
//     redimensionar() -> Image.resize com reducing_gap (Resample.c: filtros, coeficientes inteiros de 22 bits)
//     miniatura()    -> Image.thumbnail (proporção, reducing_gap=2.0, BICUBIC)
//     transpor()     -> Image.transpose (para a orientação do EXIF)
//     sobreBranco()  -> fundo branco + alpha_composite (AlphaComposite.c)
//     quantizarMedianCut() + coresUsadas() -> Image.quantize(method=MEDIANCUT) e getcolors() (Quant.c)
//
// Imagem = { largura, altura, canais (1 = "L", 3 = "RGB", 4 = "RGBA"), px: Uint8Array }.

export const imagem = (largura, altura, canais, px = new Uint8Array(largura * altura * canais)) => ({ largura, altura, canais, px });

// ---------------------------------------------------------------------------
// REDUCE (Reduce.c)
// ---------------------------------------------------------------------------

const f32 = Math.fround;
/** division_UINT32 do Pillow: conta em float de 32 bits. */
function multiplicador(n) {
  return Math.trunc(f32(f32(4294967296) / f32(256 * n)));
}
const media = (soma, n, mult) => Math.floor(((soma + Math.floor(n / 2)) * mult) / 16777216);

/** Image.reduce((fx, fy), box) — box = (x0, y0, x1, y1) inteiros. */
export function reduzir(img, fx, fy, box = [0, 0, img.largura, img.altura]) {
  const { canais: c, px, largura: W } = img;
  if (fx === 1 && fy === 1) return recortar(img, box);
  const bx = box[0], by = box[1], bw = box[2] - box[0], bh = box[3] - box[1];
  const ow = Math.floor((bw - 1) / fx) + 1, oh = Math.floor((bh - 1) / fy) + 1;
  const out = imagem(ow, oh, c);
  const o = out.px;
  for (let y = 0; y < oh; y++) {
    const y0 = by + y * fy, ny = Math.min(fy, bh - y * fy);
    for (let x = 0; x < ow; x++) {
      const x0 = bx + x * fx, nx = Math.min(fx, bw - x * fx);
      const n = nx * ny, mult = multiplicador(n);
      for (let k = 0; k < c; k++) {
        let soma = 0;
        for (let yy = 0; yy < ny; yy++) {
          let p = ((y0 + yy) * W + x0) * c + k;
          for (let xx = 0; xx < nx; xx++, p += c) soma += px[p];
        }
        o[(y * ow + x) * c + k] = media(soma, n, mult);
      }
    }
  }
  return out;
}

export function recortar(img, [x0, y0, x1, y1]) {
  const c = img.canais, w = x1 - x0, h = y1 - y0;
  const out = imagem(w, h, c);
  for (let y = 0; y < h; y++) {
    const ini = ((y0 + y) * img.largura + x0) * c;
    out.px.set(img.px.subarray(ini, ini + w * c), y * w * c);
  }
  return out;
}

// ---------------------------------------------------------------------------
// RESAMPLE (Resample.c)
// ---------------------------------------------------------------------------

const FILTROS = {
  box: { suporte: 0.5, f: (x) => (x > -0.5 && x <= 0.5 ? 1.0 : 0.0) },
  bilinear: { suporte: 1.0, f: (x) => { if (x < 0) x = -x; return x < 1 ? 1 - x : 0; } },
  hamming: {
    suporte: 1.0,
    f: (x) => {
      if (x < 0) x = -x;
      if (x === 0) return 1;
      if (x >= 1) return 0;
      x *= Math.PI;
      return (Math.sin(x) / x) * (f32(0.54) + f32(0.46) * Math.cos(x));
    },
  },
  bicubic: {
    suporte: 2.0,
    f: (x) => {
      const a = -0.5;
      if (x < 0) x = -x;
      if (x < 1) return ((a + 2) * x - (a + 3)) * x * x + 1;
      if (x < 2) return (((x - 5) * x + 8) * x - 4) * a;
      return 0;
    },
  },
  lanczos: {
    suporte: 3.0,
    f: (x) => {
      const sinc = (t) => { if (t === 0) return 1; t *= Math.PI; return Math.sin(t) / t; };
      return -3 <= x && x < 3 ? sinc(x) * sinc(x / 3) : 0;
    },
  },
};
export const SUPORTE = { nearest: 0, box: 0.5, bilinear: 1, hamming: 1, bicubic: 2, lanczos: 3 };

const PRECISAO = 22;

function coeficientes(tamEntrada, in0, in1, tamSaida, filtro) {
  in0 = f32(in0); in1 = f32(in1);
  let escala = f32(in1 - in0) / tamSaida;
  let fescala = escala < 1 ? 1 : escala;
  const suporte = filtro.suporte * fescala;
  const ksize = Math.ceil(suporte) * 2 + 1;
  const kk = new Int32Array(tamSaida * ksize);
  const limites = new Int32Array(tamSaida * 2);
  const inv = 1.0 / fescala;
  const pre = new Float64Array(ksize);
  for (let xx = 0; xx < tamSaida; xx++) {
    const centro = in0 + (xx + 0.5) * escala;
    let ww = 0;
    let xmin = Math.trunc(centro - suporte + 0.5);
    if (xmin < 0) xmin = 0;
    let xmax = Math.trunc(centro + suporte + 0.5);
    if (xmax > tamEntrada) xmax = tamEntrada;
    xmax -= xmin;
    for (let x = 0; x < xmax; x++) {
      const w = filtro.f((x + xmin - centro + 0.5) * inv);
      pre[x] = w;
      ww += w;
    }
    for (let x = 0; x < xmax; x++) {
      let k = pre[x];
      if (ww !== 0) k /= ww;
      kk[xx * ksize + x] = k < 0 ? Math.trunc(-0.5 + k * (1 << PRECISAO)) : Math.trunc(0.5 + k * (1 << PRECISAO));
    }
    limites[xx * 2] = xmin;
    limites[xx * 2 + 1] = xmax;
  }
  return { ksize, kk, limites };
}

const LIMITE8 = new Uint8Array(1280);
for (let i = 0; i < 1280; i++) LIMITE8[i] = Math.min(255, Math.max(0, i - 640));
const clip8 = (v) => LIMITE8[(v >> PRECISAO) + 640];
const META = 1 << (PRECISAO - 1);

function passoHorizontal(img, w, h, deslocamento, { ksize, kk, limites }) {
  const c = img.canais, src = img.px, W = img.largura;
  const out = imagem(w, h, c);
  const o = out.px;
  for (let yy = 0; yy < h; yy++) {
    const lin = (yy + deslocamento) * W * c;
    for (let xx = 0; xx < w; xx++) {
      const xmin = limites[xx * 2], xmax = limites[xx * 2 + 1], k0 = xx * ksize;
      for (let ch = 0; ch < c; ch++) {
        let ss = META;
        let p = lin + xmin * c + ch;
        for (let x = 0; x < xmax; x++, p += c) ss = (ss + src[p] * kk[k0 + x]) | 0;
        o[(yy * w + xx) * c + ch] = clip8(ss);
      }
    }
  }
  return out;
}

function passoVertical(img, w, h, { ksize, kk, limites }) {
  const c = img.canais, src = img.px, W = img.largura;
  const out = imagem(w, h, c);
  const o = out.px;
  for (let yy = 0; yy < h; yy++) {
    const ymin = limites[yy * 2], ymax = limites[yy * 2 + 1], k0 = yy * ksize;
    for (let xx = 0; xx < w; xx++) {
      for (let ch = 0; ch < c; ch++) {
        let ss = META;
        let p = (ymin * W + xx) * c + ch;
        for (let y = 0; y < ymax; y++, p += W * c) ss = (ss + src[p] * kk[k0 + y]) | 0;
        o[(yy * w + xx) * c + ch] = clip8(ss);
      }
    }
  }
  return out;
}

/** ImagingResampleInner: dois passes (horizontal e vertical), na mesma ordem do Pillow. */
function reamostrar(img, w, h, filtro, box) {
  box = box.map(f32);
  const precisaH = w !== img.largura || box[0] !== 0 || box[2] !== w;
  const precisaV = h !== img.altura || box[1] !== 0 || box[3] !== h;
  const horizontalPrimeiro = !((img.altura - h) > 0 && (img.altura - h) > (img.largura - w) * 2);
  let cv = null, ch = null, primeiraLinha = 0, ultimaLinha = 0;
  if ((precisaH && horizontalPrimeiro) || precisaV) cv = coeficientes(img.altura, box[1], box[3], h, filtro);
  if (precisaH) {
    if (horizontalPrimeiro) {
      primeiraLinha = cv.limites[0];
      ultimaLinha = cv.limites[h * 2 - 2] + cv.limites[h * 2 - 1];
      if (primeiraLinha !== 0) for (let i = 0; i < h; i++) cv.limites[i * 2] -= primeiraLinha;
    }
    ch = coeficientes(img.largura, box[0], box[2], w, filtro);
  }
  let atual = img;
  if (horizontalPrimeiro) {
    if (precisaH) atual = passoHorizontal(atual, w, ultimaLinha - primeiraLinha, primeiraLinha, ch);
    if (precisaV) atual = passoVertical(atual, w, h, cv);
  } else {
    if (precisaV) atual = passoVertical(atual, atual.largura, h, cv);
    if (precisaH) atual = passoHorizontal(atual, w, h, 0, ch);
  }
  if (atual === img) atual = imagem(img.largura, img.altura, img.canais, img.px.slice());
  return atual;
}

function seguro(img, [w, h], filtro, box) {
  const suporte = SUPORTE[filtro] - 0.5;
  const sx = (box[2] - box[0]) / w, sy = (box[3] - box[1]) / h;
  const ax = suporte * sx, ay = suporte * sy;
  return [
    Math.max(0, Math.trunc(box[0] - ax)), Math.max(0, Math.trunc(box[1] - ay)),
    Math.min(img.largura, Math.ceil(box[2] + ax)), Math.min(img.altura, Math.ceil(box[3] + ay)),
  ];
}

/** Image.resize(size, resample, box, reducing_gap) para imagens L/RGB (sem alfa). */
export function redimensionar(img, [w, h], filtro = "bicubic", box = null, reducing_gap = null) {
  if (!box) box = [0, 0, img.largura, img.altura];
  if (img.largura === w && img.altura === h && box[0] === 0 && box[1] === 0 && box[2] === w && box[3] === h) {
    return imagem(w, h, img.canais, img.px.slice());
  }
  if (img.canais === 4 || img.canais === 2) throw new Error("redimensionar: use imagens sem alfa");
  if (reducing_gap !== null && filtro !== "nearest") {
    const fx = Math.trunc((box[2] - box[0]) / w / reducing_gap) || 1;
    const fy = Math.trunc((box[3] - box[1]) / h / reducing_gap) || 1;
    if (fx > 1 || fy > 1) {
      const rb = seguro(img, [w, h], filtro, box);
      img = reduzir(img, fx, fy, rb);
      box = [(box[0] - rb[0]) / fx, (box[1] - rb[1]) / fy, (box[2] - rb[0]) / fx, (box[3] - rb[1]) / fy];
    }
  }
  // caixa inteira do mesmo tamanho pedido: só recorta
  const fb = box.map(f32);
  if (fb[0] - Math.trunc(fb[0]) === 0 && fb[2] - fb[0] === w && fb[1] - Math.trunc(fb[1]) === 0 && fb[3] - fb[1] === h) {
    return recortar(img, [fb[0], fb[1], fb[2], fb[3]]);
  }
  if (filtro === "nearest") return maisProximo(img, w, h, fb);
  return reamostrar(img, w, h, FILTROS[filtro], box);
}

function maisProximo(img, w, h, box) {
  // ImagingTransform afim com NEAREST (usado só em casos raros aqui)
  const c = img.canais, out = imagem(w, h, c);
  const a0 = (box[2] - box[0]) / w, a4 = (box[3] - box[1]) / h;
  for (let y = 0; y < h; y++) {
    const sy = Math.floor(box[1] + (y + 0.5) * a4);
    for (let x = 0; x < w; x++) {
      const sx = Math.floor(box[0] + (x + 0.5) * a0);
      if (sx < 0 || sy < 0 || sx >= img.largura || sy >= img.altura) continue;
      for (let k = 0; k < c; k++) out.px[(y * w + x) * c + k] = img.px[(sy * img.largura + sx) * c + k];
    }
  }
  return out;
}

/** Tamanho final de Image.thumbnail((lx, ly)); null = não muda. */
export function tamanhoMiniatura(largura, altura, [lx, ly]) {
  let x = Math.floor(lx), y = Math.floor(ly);
  if (x >= largura && y >= altura) return null;
  const aspecto = largura / altura;
  const arred = (n, chave) => {
    const a = Math.floor(n), b = Math.ceil(n);
    return Math.max(chave(b) < chave(a) ? b : a, 1);   // min() do Python: o 1º em caso de empate
  };
  if (x / y >= aspecto) x = arred(y * aspecto, (n) => Math.abs(aspecto - n / y));
  else y = arred(x / aspecto, (n) => (n === 0 ? 0 : Math.abs(aspecto - x / n)));
  return [x, y];
}

/** Image.thumbnail(size) com os padrões (BICUBIC, reducing_gap=2.0); devolve a nova imagem. */
export function miniatura(img, tamanho, filtro = "bicubic", reducing_gap = 2.0) {
  const final = tamanhoMiniatura(img.largura, img.altura, tamanho);
  if (!final || (final[0] === img.largura && final[1] === img.altura)) return img;
  return redimensionar(img, final, filtro, null, reducing_gap);
}

// ---------------------------------------------------------------------------
// TRANSPOSE e EXIF
// ---------------------------------------------------------------------------

/** Image.transpose: 2 espelhar, 3 girar 180, 4 virar, 5 transpor, 6 girar 270, 7 transversa, 8 girar 90
 *  (os números são os valores da orientação do EXIF, como em ImageOps.exif_transpose). */
export function transpor(img, orientacao) {
  const { largura: W, altura: H, canais: c, px } = img;
  const troca = orientacao >= 5;
  const w = troca ? H : W, h = troca ? W : H;
  const out = imagem(w, h, c);
  const o = out.px;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sx, sy;
      switch (orientacao) {
        case 2: sx = W - 1 - x; sy = y; break;
        case 3: sx = W - 1 - x; sy = H - 1 - y; break;
        case 4: sx = x; sy = H - 1 - y; break;
        case 5: sx = y; sy = x; break;
        case 6: sx = y; sy = H - 1 - x; break;
        case 7: sx = W - 1 - y; sy = H - 1 - x; break;
        case 8: sx = W - 1 - y; sy = x; break;
        default: sx = x; sy = y;
      }
      const s = (sy * W + sx) * c, d = (y * w + x) * c;
      for (let k = 0; k < c; k++) o[d + k] = px[s + k];
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// CORES
// ---------------------------------------------------------------------------

/** RGBA -> RGB sobre fundo liso (Image.new(fundo) + alpha_composite, depois convert("RGB")). */
export function sobreCor(img, fundo = [255, 255, 255]) {
  const n = img.largura * img.altura, s = img.px;
  const out = imagem(img.largura, img.altura, 3);
  const o = out.px;
  for (let i = 0; i < n; i++) {
    const a = s[i * 4 + 3];
    if (a === 0) { o[i * 3] = fundo[0]; o[i * 3 + 1] = fundo[1]; o[i * 3 + 2] = fundo[2]; continue; }
    const outa255 = a * 255 + 255 * (255 - a);
    const coef1 = Math.floor((a * 255 * 255 * 128) / outa255);
    const coef2 = 255 * 128 - coef1;
    for (let k = 0; k < 3; k++) {
      const t = s[i * 4 + k] * coef1 + fundo[k] * coef2 + (0x80 << 7);
      o[i * 3 + k] = ((((t >>> 8) + t) >>> 8) >>> 7);
    }
  }
  return out;
}

/** RGBA -> RGB sobre fundo branco. */
export const sobreBranco = (img) => sobreCor(img);

/** convert("RGB") de L (repete o cinza) ou de RGBA ignorando o alfa. */
export function paraRgb(img) {
  if (img.canais === 3) return img;
  const n = img.largura * img.altura, out = imagem(img.largura, img.altura, 3);
  for (let i = 0; i < n; i++) {
    if (img.canais === 1) out.px[i * 3] = out.px[i * 3 + 1] = out.px[i * 3 + 2] = img.px[i];
    else for (let k = 0; k < 3; k++) out.px[i * 3 + k] = img.px[i * img.canais + k];
  }
  return out;
}

// ----- Quantize MEDIANCUT (Quant.c, sem kmeans) -----

const hashPixel = (r, g, b) => (Math.imul(r, 463) ^ Math.imul(g << 8, 10069) ^ Math.imul(b << 16, 64997)) >>> 0;
const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

class Heap {   // QuantHeap.c (o maior pixelCount sai primeiro; empates como no C)
  constructor() { this.h = [null]; this.n = 0; }
  cmp(a, b) { return (a.contagem | 0) - (b.contagem | 0); }
  add(v) {
    let k = ++this.n;
    while (k !== 1) {
      if (this.cmp(v, this.h[k >> 1]) <= 0) break;
      this.h[k] = this.h[k >> 1];
      k >>= 1;
    }
    this.h[k] = v;
  }
  remove() {
    if (!this.n) return null;
    const r = this.h[1];
    const v = this.h[this.n--];
    let k = 1, l;
    for (; k * 2 <= this.n; k = l) {
      l = k * 2;
      if (l < this.n && this.cmp(this.h[l], this.h[l + 1]) < 0) l++;
      if (this.cmp(v, this.h[l]) > 0) break;
      this.h[k] = this.h[l];
    }
    this.h[k] = v;
    return r;
  }
}

/**
 * Image.quantize(colors, method=MEDIANCUT) de uma imagem RGB.
 * Retorna { paleta: [[r,g,b]...], indices: Uint8Array } (como a imagem "P" resultante).
 */
export function quantizarMedianCut(img, cores) {
  const n = img.largura * img.altura, c = img.canais;
  const pix = new Array(n);
  for (let i = 0; i < n; i++) {
    pix[i] = c === 1 ? [img.px[i], img.px[i], img.px[i]] : [img.px[i * c], img.px[i * c + 1], img.px[i * c + 2]];
  }
  // 1. "hash" de cores: no Pillow duas cores com o mesmo PIXEL_HASH contam como uma (fica a 1ª vista)
  const tabela = new Map();
  for (const p of pix) {
    const hsh = hashPixel(p[0], p[1], p[2]);
    const e = tabela.get(hsh);
    if (e) e.contagem++;
    else tabela.set(hsh, { p, contagem: 1 });
  }
  // (com mais de 65536 entradas o Pillow reduz a precisão; as miniaturas daqui nunca chegam lá)
  if (tabela.size > 65536) throw new Error("quantizarMedianCut: imagem grande demais");
  const entradas = [...tabela.values()];
  // 2. listas ordenadas por canal (maior -> menor). A ordem entre iguais não muda o resultado.
  const listas = [0, 1, 2].map((k) => entradas.slice().sort((a, b) => b.p[k] - a.p[k]));
  // 3. median cut
  const volume = (no) => {
    if (no.volume >= 0) return no.volume;
    if (!no.listas[0].length) return (no.volume = 0);
    const L = no.listas;
    no.volume = (L[0][0].p[0] - L[0][L[0].length - 1].p[0] + 1) *
      (L[1][0].p[1] - L[1][L[1].length - 1].p[1] + 1) * (L[2][0].p[2] - L[2][L[2].length - 1].p[2] + 1);
    return no.volume;
  };
  const dividir = (no) => {
    const L = no.listas;
    const f = [
      (L[0][0].p[0] - L[0][L[0].length - 1].p[0]) * 77,
      (L[1][0].p[1] - L[1][L[1].length - 1].p[1]) * 150,
      (L[2][0].p[2] - L[2][L[2].length - 1].p[2]) * 29,
    ];
    let eixo = 0, melhor = f[0];
    for (let i = 1; i < 3; i++) if (melhor < f[i]) { melhor = f[i]; eixo = i; }
    const lista = L[eixo];
    const direita = new Set();
    let esquerda = 0, i = 0, n0 = 0, n1 = 0;
    for (; i < lista.length;) {
      esquerda += lista[i].contagem;
      n0 += lista[i].contagem;
      i++;
      if (esquerda * 2 > no.contagem) break;
    }
    if (i < lista.length) {
      const valor = lista[i - 1].p[eixo];
      for (; i < lista.length && lista[i].p[eixo] === valor; i++) n0 += lista[i].contagem;
    }
    for (; i < lista.length; i++) { direita.add(lista[i]); n1 += lista[i].contagem; }
    if (!direita.size) {
      const valor = lista[lista.length - 1].p[eixo];
      for (let j = lista.length - 1; j >= 0 && lista[j].p[eixo] === valor; j--) {
        direita.add(lista[j]); n0 -= lista[j].contagem; n1 += lista[j].contagem;
      }
    }
    const esq = { listas: [], volume: -1, contagem: n0, e: null, d: null };
    const dir = { listas: [], volume: -1, contagem: n1, e: null, d: null };
    for (let k = 0; k < 3; k++) {
      esq.listas[k] = L[k].filter((x) => !direita.has(x));
      dir.listas[k] = L[k].filter((x) => direita.has(x));
    }
    no.listas = [[], [], []];
    no.e = esq; no.d = dir;
  };
  const raiz = { listas, volume: -1, contagem: n, e: null, d: null };
  const heap = new Heap();
  heap.add(raiz);
  let falta = cores;
  laco: while (--falta) {
    let no;
    do {
      no = heap.remove();
      if (!no) break laco;
    } while (volume(no) === 1);
    dividir(no);
    heap.add(no.e);
    heap.add(no.d);
  }
  // 4. cada folha vira uma entrada da paleta (esquerda antes da direita)
  const caixaDoHash = new Map();
  let nCaixas = 0;
  const anotar = (no) => {
    if (no.e && no.d) { anotar(no.e); anotar(no.d); return; }
    for (const x of no.listas[0]) caixaDoHash.set(hashPixel(x.p[0], x.p[1], x.p[2]), nCaixas);
    if (no.listas[0].length) nCaixas++;
  };
  anotar(raiz);
  // 5. média das cores de cada caixa
  const soma = Array.from({ length: nCaixas }, () => [0, 0, 0, 0]);
  for (const p of pix) {
    const s = soma[caixaDoHash.get(hashPixel(p[0], p[1], p[2]))];
    s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++;
  }
  const paleta = soma.map((s) => [0, 1, 2].map((k) => Math.trunc(0.5 + s[k] / s[3])));
  // 6. tabelas de distância entre as entradas da paleta (ordenadas, empate pelo índice)
  const dist = paleta.map((a) => paleta.map((b) => dist2(a, b)));
  const ordem = dist.map((linha) => linha.map((d, j) => j).sort((a, b) => (linha[a] - linha[b]) || (a - b)));
  // 7. cada pixel vai para a entrada mais próxima, começando pela da sua caixa
  const indices = new Uint8Array(n);
  const cache = new Map();
  for (let i = 0; i < n; i++) {
    const p = pix[i];
    const chave = (p[0] << 16) | (p[1] << 8) | p[2];
    let melhor = cache.get(chave);
    if (melhor === undefined) {
      const caixa = caixaDoHash.get(hashPixel(p[0], p[1], p[2]));
      let melhorDist = dist2(paleta[caixa], p);
      const inicial = melhorDist * 4;
      melhor = caixa;
      for (const j of ordem[caixa]) {
        if (dist[caixa][j] > inicial) break;
        const d = dist2(paleta[j], p);
        if (d < melhorDist) { melhorDist = d; melhor = j; }
      }
      cache.set(chave, melhor);
    }
    indices[i] = melhor;
  }
  return { paleta, indices };
}

/** getcolors() de uma imagem "P": [[quantidade, índice]...] em ordem de índice. */
export function coresUsadas(indices) {
  const h = new Array(256).fill(0);
  for (const i of indices) h[i]++;
  const out = [];
  for (let i = 0; i < 256; i++) if (h[i]) out.push([h[i], i]);
  return out;
}
