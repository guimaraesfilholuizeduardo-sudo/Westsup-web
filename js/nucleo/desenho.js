// Desenho do Pillow (ImageDraw) em imagens L de 8 bits, ponto a ponto igual ao libImaging/Draw.c:
//   poligono(img, pontos, tinta)            ImageDraw.polygon(pontos, fill=tinta)
//   linha(img, [x0, y0, x1, y1], tinta, l)  ImageDraw.line(..., fill=tinta, width=l)
//   elipse(img, [x0, y0, x1, y1], tinta)    ImageDraw.ellipse(..., fill=tinta)
// e ImageChops.lighter / subtract. As coordenadas são cortadas para inteiro como o Pillow faz ((int)x).
// As contas em float (float32) seguem as do C para dar exatamente os mesmos pixels.
import { imagem } from "./pillow.js";

const f32 = Math.fround;
const int = Math.trunc;

// ---------------------------------------------------------------------------
// primitivas (point8 / hline8)
// ---------------------------------------------------------------------------
function ponto(im, x, y, tinta) {
  if (x >= 0 && x < im.largura && y >= 0 && y < im.altura) im.px[y * im.largura + x] = tinta;
}

function hline(im, x0, y0, x1, tinta) {
  const w = im.largura;
  if (y0 < 0 || y0 >= im.altura) return;
  if (x0 < 0) x0 = 0; else if (x0 >= w) return;
  if (x1 < 0) return; else if (x1 >= w) x1 = w - 1;
  if (x0 <= x1) im.px.fill(tinta, y0 * w + x0, y0 * w + x1 + 1);
}

// ROUND_UP / ROUND_DOWN do Draw.c: o "+ 0.5F" é conta em float quando o valor é float (f >= 0) e em double
// quando passa por fabs (f < 0).
const arredCimaF = (f) => (f >= 0 ? Math.floor(f32(f + 0.5)) : -Math.floor(Math.abs(f) + 0.5));
const arredBaixoF = (f) => (f >= 0 ? Math.ceil(f32(f - 0.5)) : -Math.ceil(Math.abs(f) - 0.5));
const arredCimaD = (f) => (f >= 0 ? Math.floor(f + 0.5) : -Math.floor(Math.abs(f) + 0.5));
const arredBaixoD = (f) => (f >= 0 ? Math.ceil(f - 0.5) : -Math.ceil(Math.abs(f) - 0.5));
/** roundf: metade para longe do zero. */
const roundf = (v) => (v < 0 ? -Math.floor(-v + 0.5) : Math.floor(v + 0.5));

// ---------------------------------------------------------------------------
// polígono (polygon_generic, sem alfa)
// ---------------------------------------------------------------------------
function aresta(x0, y0, x1, y1) {
  const e = { xmin: Math.min(x0, x1), xmax: Math.max(x0, x1), ymin: Math.min(y0, y1), ymax: Math.max(y0, y1), dx: 0, x0, y0 };
  if (y0 !== y1) e.dx = f32((x1 - x0) / (y1 - y0));
  return e;
}

const xNaLinha = (e, y) => f32(f32((y - e.y0) * e.dx) + e.x0);

function poligonoGenerico(im, arestas, tinta) {
  const n = arestas.length;
  if (n <= 0) return;
  const tabela = [];
  let ymin = im.altura - 1, ymax = 0;
  for (const e of arestas) {
    if (ymin > e.ymin) ymin = e.ymin;
    if (ymax < e.ymax) ymax = e.ymax;
    if (e.ymin === e.ymax) { hline(im, e.xmin, e.ymin, e.xmax, tinta); continue; }
    tabela.push(e);
  }
  if (ymin < 0) ymin = 0;
  if (ymax > im.altura) ymax = im.altura;
  const xx = new Float32Array(tabela.length * 2);
  for (; ymin <= ymax; ymin++) {
    let j = 0;
    for (let i = 0; i < tabela.length; i++) {
      const atual = tabela[i];
      if (!(ymin >= atual.ymin && ymin <= atual.ymax)) continue;
      xx[j++] = xNaLinha(atual, ymin);
      if (ymin === atual.ymax && ymin < ymax) {
        xx[j] = xx[j - 1];
        j++;
      } else if ((ymin === atual.ymin || ymin === atual.ymax) && atual.dx !== 0) {
        // liga cantos que não se encostam
        for (let k = 0; k < i; k++) {
          const outra = tabela[k];
          if ((ymin !== outra.ymin && ymin !== outra.ymax) || outra.dx === 0) continue;
          if (roundf(xx[j - 1]) === roundf(xNaLinha(outra, ymin))) {
            const desvio = ymin === atual.ymax ? -1 : 1;
            const adj = xNaLinha(atual, ymin + desvio);
            if (ymin + desvio >= outra.ymin && ymin + desvio <= outra.ymax) {
              const adjOutra = xNaLinha(outra, ymin + desvio);
              if (xx[j - 1] > f32(adj + 1) && xx[j - 1] > f32(adjOutra + 1)) {
                xx[j - 1] = f32(roundf(Math.max(adj, adjOutra)) + 1);
              } else if (xx[j - 1] < f32(adj - 1) && xx[j - 1] < f32(adjOutra - 1)) {
                xx[j - 1] = f32(roundf(Math.min(adj, adjOutra)) - 1);
              }
              break;
            }
          }
        }
      }
    }
    const v = xx.subarray(0, j).sort();
    for (let i = 1; i < j; i += 2) hline(im, arredCimaF(v[i - 1]), ymin, arredBaixoF(v[i]), tinta);
  }
}

/** ImageDraw.polygon(pontos, fill=tinta) numa imagem L (muda a imagem). pontos: [[x, y], ...]. */
export function poligono(im, pontos, tinta) {
  const count = pontos.length;
  if (count <= 0) return im;
  const xy = [];
  for (const [x, y] of pontos) xy.push(int(x), int(y));
  const e = [];
  let i = 0;
  for (; i < count - 1; i++) {
    const x0 = xy[i * 2], y0 = xy[i * 2 + 1], x1 = xy[i * 2 + 2], y1 = xy[i * 2 + 3];
    if (y0 === y1 && i !== 0 && y0 === xy[i * 2 - 1]) {
      // linha horizontal logo depois de outra linha horizontal
      const ultima = e[e.length - 1];
      if (x1 > x0 && x0 > xy[i * 2 - 2]) { ultima.xmax = x1; continue; }
      if (x1 < x0 && x0 < xy[i * 2 - 2]) { ultima.xmin = x1; continue; }
    }
    e.push(aresta(x0, y0, x1, y1));
  }
  if (xy[i * 2] !== xy[0] || xy[i * 2 + 1] !== xy[1]) e.push(aresta(xy[i * 2], xy[i * 2 + 1], xy[0], xy[1]));
  poligonoGenerico(im, e, tinta);
  return im;
}

// ---------------------------------------------------------------------------
// linha
// ---------------------------------------------------------------------------
function linhaFina(im, x0, y0, x1, y1, tinta) {
  let dy = y1 - y0, ys, dx, xs;
  if (dy < 0) { dy = -dy; ys = -1; } else if (dy === 0) {
    if (x1 > x0) hline(im, x0, y0, x1 - 1, tinta);
    else if (x0 > x1) hline(im, x1 + 1, y0, x0, tinta);
    return;
  } else ys = 1;
  dx = x1 - x0;
  if (dx < 0) { dx = -dx; xs = -1; } else xs = 1;
  if (dx === 0) {
    for (let i = 0; i < dy; i++) { ponto(im, x0, y0, tinta); y0 += ys; }
  } else if (dx > dy) {
    const n = dx;
    dy += dy; let e = dy - dx; dx += dx;
    for (let i = 0; i < n; i++) {
      ponto(im, x0, y0, tinta);
      if (e >= 0) { y0 += ys; e -= dx; }
      e += dy; x0 += xs;
    }
  } else {
    const n = dy;
    dx += dx; let e = dx - dy; dy += dy;
    for (let i = 0; i < n; i++) {
      ponto(im, x0, y0, tinta);
      if (e >= 0) { x0 += xs; e -= dy; }
      e += dx; y0 += ys;
    }
  }
}

function linhaLarga(im, x0, y0, x1, y1, tinta, largura) {
  const dx = x1 - x0, dy = y1 - y0;
  if (dx === 0 && dy === 0) { ponto(im, x0, y0, tinta); return; }
  const grande = Math.sqrt(dx * dx + dy * dy);     // hypot de inteiros: a soma é exata
  const pequena = (largura - 1) / 2.0;
  const rMax = arredCimaD(pequena) / grande, rMin = arredBaixoD(pequena) / grande;
  const dxmin = arredBaixoD(rMin * dy), dxmax = arredBaixoD(rMax * dy);
  const dymin = arredBaixoD(rMin * dx), dymax = arredBaixoD(rMax * dx);
  const v = [[x0 - dxmin, y0 + dymax], [x1 - dxmin, y1 + dymax], [x1 + dxmax, y1 - dymin], [x0 + dxmax, y0 - dymin]];
  const e = [];
  for (let k = 0; k < 4; k++) e.push(aresta(v[k][0], v[k][1], v[(k + 1) % 4][0], v[(k + 1) % 4][1]));
  poligonoGenerico(im, e, tinta);
}

/** ImageDraw.line(xy, fill=tinta, width=largura) com dois pontos ou mais ([x0, y0, x1, y1, ...]). */
export function linha(im, xy, tinta, largura = 1) {
  if (largura === 0) return im;
  const p = xy.map(int), n = p.length / 2;
  if (largura === 1) {
    for (let i = 0; i < n - 1; i++) linhaFina(im, p[2 * i], p[2 * i + 1], p[2 * i + 2], p[2 * i + 3], tinta);
    if (n >= 2) ponto(im, p[2 * n - 2], p[2 * n - 1], tinta);
  } else {
    for (let i = 0; i < n - 1; i++) linhaLarga(im, p[2 * i], p[2 * i + 1], p[2 * i + 2], p[2 * i + 3], tinta, largura);
  }
  return im;
}

// ---------------------------------------------------------------------------
// elipse (ellipseNew, preenchida)
// ---------------------------------------------------------------------------
class Quarto {
  constructor(a, b) {
    if (a < 0 || b < 0) { this.fim = true; return; }
    this.a2 = BigInt(a) * BigInt(a); this.b2 = BigInt(b) * BigInt(b);
    this.usarBig = a > 7000 || b > 7000;
    this.A2 = a * a; this.B2 = b * b;
    this.cx = a; this.cy = b % 2; this.ex = a % 2; this.ey = b; this.fim = false;
  }
  delta(x, y) {
    if (!this.usarBig) return Math.abs(this.A2 * y * y + this.B2 * x * x - this.A2 * this.B2);
    const d = this.a2 * BigInt(y) * BigInt(y) + this.b2 * BigInt(x) * BigInt(x) - this.a2 * this.b2;
    return Number(d < 0n ? -d : d);
  }
  proximo() {
    if (this.fim) return null;
    const r = [this.cx, this.cy];
    if (this.cx === this.ex && this.cy === this.ey) this.fim = true;
    else {
      let nx = this.cx, ny = this.cy + 2, nd = this.delta(nx, ny);
      if (nx > 1) {
        let d = this.delta(this.cx - 2, this.cy + 2);
        if (nd > d) { nx = this.cx - 2; ny = this.cy + 2; nd = d; }
        d = this.delta(this.cx - 2, this.cy);
        if (nd > d) { nx = this.cx - 2; ny = this.cy; }
      }
      this.cx = nx; this.cy = ny;
    }
    return r;
  }
}

function* segmentosElipse(a, b, w) {
  const leftmost = a % 2;
  const o = new Quarto(a, b);
  const p0 = w < 1 ? null : o.proximo();
  if (!p0) return;
  let [pr, py] = p0;
  const ii = new Quarto(a - 2 * (w - 1), b - 2 * (w - 1));
  let pl = leftmost, acabou = false;
  while (!acabou) {
    const y = py, r = pr;
    let l = pl, q;
    while ((q = o.proximo()) && q[1] <= y) { /* anda */ }
    if (!q) acabou = true; else { pr = q[0]; py = q[1]; }
    while ((q = ii.proximo()) && q[1] <= y) l = q[0];
    pl = q ? q[0] : leftmost;
    const buf = [];
    if ((l > 0 || l < r) && y > 0) buf.push([l === 0 ? 2 : l, y, r]);
    if (y > 0) buf.push([-r, y, -l]);
    if (l > 0 || l < r) buf.push([l === 0 ? 2 : l, -y, r]);
    buf.push([-r, -y, -l]);
    for (let k = buf.length - 1; k >= 0; k--) yield buf[k];
  }
}

/** ImageDraw.ellipse([x0, y0, x1, y1], fill=tinta). */
export function elipse(im, xy, tinta) {
  const [x0, y0, x1, y1] = xy.map(int);
  const a = x1 - x0, b = y1 - y0;
  if (a < 0 || b < 0) return im;
  for (const [X0, Y, X1] of segmentosElipse(a, b, a + b)) {
    hline(im, x0 + int((X0 + a) / 2), y0 + int((Y + b) / 2), x0 + int((X1 + a) / 2), tinta);
  }
  return im;
}

// ---------------------------------------------------------------------------
// ImageChops
// ---------------------------------------------------------------------------
/** ImageChops.lighter: o maior dos dois, pixel a pixel. */
export function clarear(a, b) {
  const px = new Uint8Array(a.px.length);
  for (let i = 0; i < px.length; i++) px[i] = a.px[i] > b.px[i] ? a.px[i] : b.px[i];
  return imagem(a.largura, a.altura, a.canais, px);
}

/** ImageChops.subtract(a, b): a - b, sem passar de 0. */
export function subtrair(a, b) {
  const px = new Uint8Array(a.px.length);
  for (let i = 0; i < px.length; i++) { const v = a.px[i] - b.px[i]; px[i] = v < 0 ? 0 : v; }
  return imagem(a.largura, a.altura, a.canais, px);
}
