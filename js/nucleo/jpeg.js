// Leitor de JPEG que dá os MESMOS pixels do Pillow (libjpeg-turbo), inclusive na leitura já reduzida
// ("draft": 1/2, 1/4, 1/8), que o programa usa para abrir miniaturas depressa.
//
// O navegador não abre JPEG reduzido, e reduzir depois dá pixels um pouco diferentes; por isso este
// arquivo refaz, em JavaScript, as mesmas contas inteiras da libjpeg-turbo 3 (API jpeg62, como no Pillow):
//     - entropia Huffman: baseline/estendido (SOF0/SOF1) e progressivo (SOF2), com reinícios (RST);
//     - IDCT "islow" 8x8 (jidctint.c) e as reduzidas 4x4, 2x2 e 1x1 (jidctred.c);
//     - escolha de escala por componente (jdmaster.c: o croma sobe pela IDCT em vez de esticar);
//     - "fancy upsampling" h2v1, h1v2, h2v2 e esticar simples (jdsample.c);
//     - YCbCr -> RGB com as mesmas tabelas (jdcolor.c).
// Não cobre JPEG aritmético, sem perda (SOF3), 12 bits nem CMYK/YCCK: nesses casos lança NaoSuportado e
// quem chamou abre pelo navegador.

export class NaoSuportado extends Error {}

const NATURAL = new Int32Array([
  0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21,
  28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61,
  54, 47, 55, 62, 63,
  // entradas extras (como na libjpeg) para dados corrompidos com k > 63
  63, 63, 63, 63, 63, 63, 63, 63, 63, 63, 63, 63, 63, 63, 63, 63,
]);

/** Lê o cabeçalho (até o 1º SOF): {largura, altura, componentes, progressivo} ou null. */
export function cabecalhoJpeg(d) {
  if (d[0] !== 0xff || d[1] !== 0xd8) return null;
  let p = 2;
  while (p + 4 <= d.length) {
    if (d[p] !== 0xff) { p++; continue; }
    const m = d[p + 1];
    if (m === 0xff) { p++; continue; }
    if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01) { p += 2; continue; }
    const tam = (d[p + 2] << 8) | d[p + 3];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      return { tipo: m, bits: d[p + 4], altura: (d[p + 5] << 8) | d[p + 6], largura: (d[p + 7] << 8) | d[p + 8], componentes: d[p + 9] };
    }
    p += 2 + tam;
  }
  return null;
}

// ---------------------------------------------------------------------------
// HUFFMAN
// ---------------------------------------------------------------------------

/** Tabela de consulta de 16 bits: valor = (tamanho << 8) | símbolo; 0 = código inválido. */
function montarHuffman(contagens, simbolos) {
  const tab = new Uint16Array(65536);
  let codigo = 0, k = 0;
  for (let tam = 1; tam <= 16; tam++) {
    for (let i = 0; i < contagens[tam - 1]; i++) {
      const ini = codigo << (16 - tam), fim = (codigo + 1) << (16 - tam);
      const v = (tam << 8) | simbolos[k++];
      for (let j = ini; j < fim && j < 65536; j++) tab[j] = v;
      codigo++;
    }
    codigo <<= 1;
  }
  return tab;
}

class LeitorDeBits {
  constructor(d, pos) { this.d = d; this.pos = pos; this.buf = 0; this.n = 0; this.marcador = false; }
  encher() {
    const d = this.d;
    while (this.n <= 16) {
      let b = 0;
      if (!this.marcador && this.pos < d.length) {
        b = d[this.pos];
        if (b === 0xff) {
          const prox = d[this.pos + 1];
          if (prox === 0x00) this.pos += 2;
          else { this.marcador = true; b = 0; }   // marcador: não consome, completa com zeros
        } else this.pos++;
      } else if (!this.marcador && this.pos >= d.length) {
        this.marcador = true; this.acabou = true;
      }
      this.buf = ((this.buf << 8) | b) & 0xffffff;
      this.n += 8;
    }
  }
  bits(k) {
    if (k === 0) return 0;
    if (this.n < k) this.encher();
    this.n -= k;
    return (this.buf >>> this.n) & ((1 << k) - 1);
  }
  bit() { return this.bits(1); }
  simbolo(tab) {
    if (this.n < 16) this.encher();
    const v = tab[(this.buf >>> (this.n - 16)) & 0xffff];
    if (v === 0) { this.n -= 16; return 0; }   // código ruim: a libjpeg avisa e usa 0
    this.n -= v >> 8;
    return v & 0xff;
  }
  /** Descarta os bits que sobraram e passa pelo marcador RSTn. */
  reiniciar() {
    this.buf = 0; this.n = 0;
    const d = this.d;
    if (!this.marcador) {
      while (this.pos + 1 < d.length && !(d[this.pos] === 0xff && d[this.pos + 1] !== 0 && d[this.pos + 1] !== 0xff)) this.pos++;
    }
    while (this.pos < d.length && d[this.pos] === 0xff && d[this.pos + 1] === 0xff) this.pos++;
    if (d[this.pos] === 0xff && d[this.pos + 1] >= 0xd0 && d[this.pos + 1] <= 0xd7) this.pos += 2;
    this.marcador = false;
  }
}

const estender = (r, s) => (r < (1 << (s - 1)) ? r - (1 << s) + 1 : r);
const curto = (v) => (v << 16) >> 16;   // como o JCOEF (short) da libjpeg

// ---------------------------------------------------------------------------
// ARQUIVO -> COEFICIENTES
// ---------------------------------------------------------------------------

function lerCoeficientes(d) {
  if (d[0] !== 0xff || d[1] !== 0xd8) throw new Error("não é JPEG");
  const quant = [], dc = [], ac = [];
  let quadro = null, intervalo = 0, jfif = false, adobe = false, adobeTransf = 0, progressivo = false;
  let p = 2, fim = false;
  while (p < d.length && !fim) {
    if (d[p] !== 0xff) { p++; continue; }
    let m = d[p + 1];
    if (m === 0xff) { p++; continue; }
    p += 2;
    if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01) continue;
    if (m === 0xd9) break;
    if (p + 2 > d.length) throw new Error("image file is truncated");
    const tam = (d[p] << 8) | d[p + 1];
    const seg = d.subarray(p + 2, p + tam);
    if (seg.length < tam - 2) throw new Error("image file is truncated");
    if (m === 0xe0 && seg[0] === 0x4a && seg[1] === 0x46 && seg[2] === 0x49 && seg[3] === 0x46 && seg[4] === 0) jfif = true;
    else if (m === 0xee && tam >= 14 && seg[0] === 0x41 && seg[1] === 0x64 && seg[2] === 0x6f && seg[3] === 0x62 && seg[4] === 0x65) {
      adobe = true; adobeTransf = seg[11];
    } else if (m === 0xdb) {
      let i = 0;
      while (i < seg.length) {
        const pq = seg[i] >> 4, tq = seg[i] & 15; i++;
        const t = new Int32Array(64);
        for (let k = 0; k < 64; k++) {
          t[NATURAL[k]] = pq ? (seg[i] << 8) | seg[i + 1] : seg[i];
          i += pq ? 2 : 1;
        }
        quant[tq] = t;
      }
    } else if (m === 0xc4) {
      let i = 0;
      while (i < seg.length) {
        const tc = seg[i] >> 4, th = seg[i] & 15;
        const cont = seg.subarray(i + 1, i + 17);
        let total = 0;
        for (let k = 0; k < 16; k++) total += cont[k];
        const simb = seg.subarray(i + 17, i + 17 + total);
        (tc === 0 ? dc : ac)[th] = montarHuffman(cont, simb);
        i += 17 + total;
      }
    } else if (m === 0xdd) {
      intervalo = (seg[0] << 8) | seg[1];
    } else if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      if (m !== 0xc0 && m !== 0xc1 && m !== 0xc2) throw new NaoSuportado("JPEG aritmético/sem perda");
      if (seg[0] !== 8) throw new NaoSuportado("JPEG de 12 bits");
      progressivo = m === 0xc2;
      const altura = (seg[1] << 8) | seg[2], largura = (seg[3] << 8) | seg[4], n = seg[5];
      if (!altura || !largura) throw new NaoSuportado("altura no DNL");
      const comps = [];
      for (let k = 0; k < n; k++) {
        comps.push({ id: seg[6 + k * 3], h: seg[7 + k * 3] >> 4, v: seg[7 + k * 3] & 15, tq: seg[8 + k * 3] });
      }
      const maxH = Math.max(...comps.map((c) => c.h)), maxV = Math.max(...comps.map((c) => c.v));
      const mcusX = Math.ceil(largura / (8 * maxH)), mcusY = Math.ceil(altura / (8 * maxV));
      for (const c of comps) {
        c.largura = Math.ceil((largura * c.h) / maxH);
        c.altura = Math.ceil((altura * c.v) / maxV);
        c.blocosX = Math.ceil(c.largura / 8);   // blocos com dados de verdade
        c.blocosY = Math.ceil(c.altura / 8);
        c.colunas = mcusX * c.h;                 // blocos alocados (múltiplo da MCU)
        c.linhas = mcusY * c.v;
        c.coef = new Int16Array(c.colunas * c.linhas * 64);
        c.ultimoDc = 0;
      }
      quadro = { largura, altura, comps, maxH, maxV, mcusX, mcusY };
    } else if (m === 0xda) {
      if (!quadro) throw new Error("SOS antes do SOF");
      const ns = seg[0], scomps = [];
      for (let k = 0; k < ns; k++) {
        const c = quadro.comps.find((x) => x.id === seg[1 + k * 2]);
        if (!c) throw new Error("componente inválido");
        c.dc = dc[seg[2 + k * 2] >> 4]; c.ac = ac[seg[2 + k * 2] & 15];
        scomps.push(c);
      }
      const ss = seg[1 + ns * 2], se = seg[2 + ns * 2], ah = seg[3 + ns * 2] >> 4, al = seg[3 + ns * 2] & 15;
      p = decodificarVarredura(d, p + tam, quadro, scomps, progressivo, ss, se, ah, al, intervalo);
      continue;
    }
    p += tam;
  }
  if (!quadro) throw new Error("JPEG sem imagem");
  for (const c of quadro.comps) {
    c.q = quant[c.tq];
    if (!c.q) throw new Error("tabela de quantização ausente");
  }
  let espaco;
  const n = quadro.comps.length;
  if (n === 1) espaco = "L";
  else if (n === 3) {
    if (jfif) espaco = "YCbCr";
    else if (adobe) espaco = adobeTransf === 0 ? "RGB" : "YCbCr";
    else {
      const [a, b, c] = quadro.comps.map((x) => x.id);
      espaco = a === 82 && b === 71 && c === 66 ? "RGB" : "YCbCr";
    }
  } else throw new NaoSuportado("JPEG CMYK/YCCK");
  quadro.espaco = espaco;
  return quadro;
}

function decodificarVarredura(d, pos, quadro, scomps, progressivo, ss, se, ah, al, intervalo) {
  const lb = new LeitorDeBits(d, pos);
  let eobrun = 0;
  for (const c of scomps) c.ultimoDc = 0;

  const blocoBaseline = (c, off) => {
    const coef = c.coef;
    const t = lb.simbolo(c.dc);
    let dif = 0;
    if (t) dif = estender(lb.bits(t), t);
    c.ultimoDc = curto(c.ultimoDc + dif);
    coef[off] = c.ultimoDc;
    for (let k = 1; k < 64; k++) {
      const rs = lb.simbolo(c.ac), r = rs >> 4, s = rs & 15;
      if (s) {
        k += r;
        coef[off + NATURAL[k]] = estender(lb.bits(s), s);
      } else {
        if (r !== 15) break;
        k += 15;
      }
    }
  };
  const dcPrimeiro = (c, off) => {
    const t = lb.simbolo(c.dc);
    let dif = 0;
    if (t) dif = estender(lb.bits(t), t);
    c.ultimoDc = c.ultimoDc + dif;
    c.coef[off] = curto(c.ultimoDc << al);
  };
  const dcRefino = (c, off) => { if (lb.bit()) c.coef[off] |= 1 << al; };
  const acPrimeiro = (c, off) => {
    if (eobrun > 0) { eobrun--; return; }
    const coef = c.coef;
    for (let k = ss; k <= se; k++) {
      const rs = lb.simbolo(c.ac), r = rs >> 4, s = rs & 15;
      if (s) {
        k += r;
        coef[off + NATURAL[k]] = curto(estender(lb.bits(s), s) * (1 << al));
      } else if (r === 15) {
        k += 15;
      } else {
        eobrun = 1 << r;
        if (r) eobrun += lb.bits(r);
        eobrun--;
        break;
      }
    }
  };
  const acRefino = (c, off) => {
    const coef = c.coef;
    const p1 = 1 << al, m1 = -1 << al;
    let k = ss;
    if (eobrun === 0) {
      for (; k <= se; k++) {
        const rs = lb.simbolo(c.ac);
        let r = rs >> 4, s = rs & 15;
        if (s) {
          s = lb.bit() ? p1 : m1;   // s deveria ser 1
        } else if (r !== 15) {
          eobrun = 1 << r;
          if (r) eobrun += lb.bits(r);
          break;
        }
        do {
          const z = off + NATURAL[k];
          if (coef[z] !== 0) {
            if (lb.bit()) {
              if ((coef[z] & p1) === 0) coef[z] = curto(coef[z] >= 0 ? coef[z] + p1 : coef[z] + m1);
            }
          } else {
            if (--r < 0) break;
          }
          k++;
        } while (k <= se);
        if (s) coef[off + NATURAL[k]] = s;
      }
    }
    if (eobrun > 0) {
      for (; k <= se; k++) {
        const z = off + NATURAL[k];
        if (coef[z] !== 0) {
          if (lb.bit()) {
            if ((coef[z] & p1) === 0) coef[z] = curto(coef[z] >= 0 ? coef[z] + p1 : coef[z] + m1);
          }
        }
      }
      eobrun--;
    }
  };

  let fazer;
  if (!progressivo) fazer = blocoBaseline;
  else if (ss === 0) fazer = ah === 0 ? dcPrimeiro : dcRefino;
  else fazer = ah === 0 ? acPrimeiro : acRefino;

  let mcu = 0;
  const reinicio = () => {
    if (intervalo && mcu > 0 && mcu % intervalo === 0) {
      lb.reiniciar();
      eobrun = 0;
      for (const c of scomps) c.ultimoDc = 0;
    }
  };
  if (scomps.length === 1) {
    // varredura de um componente só: a MCU é 1 bloco, só os blocos com dados
    const c = scomps[0];
    for (let by = 0; by < c.blocosY; by++) {
      for (let bx = 0; bx < c.blocosX; bx++) {
        reinicio();
        fazer(c, (by * c.colunas + bx) * 64);
        mcu++;
      }
    }
  } else {
    for (let my = 0; my < quadro.mcusY; my++) {
      for (let mx = 0; mx < quadro.mcusX; mx++) {
        reinicio();
        for (const c of scomps) {
          for (let v = 0; v < c.v; v++) {
            for (let h = 0; h < c.h; h++) {
              fazer(c, ((my * c.v + v) * c.colunas + mx * c.h + h) * 64);
            }
          }
        }
        mcu++;
      }
    }
  }
  if (lb.acabou) throw new Error("image file is truncated");
  // volta para o próximo marcador depois dos dados
  let q = lb.pos;
  while (q + 1 < d.length && !(d[q] === 0xff && d[q + 1] !== 0 && !(d[q + 1] >= 0xd0 && d[q + 1] <= 0xd7))) q++;
  return q;
}

// ---------------------------------------------------------------------------
// IDCT (contas inteiras iguais às da libjpeg-turbo)
// ---------------------------------------------------------------------------

// tabela de limite pós-IDCT da libjpeg (valor & 1023)
const LIMITE = new Uint8Array(1024);
for (let v = 0; v < 1024; v++) LIMITE[v] = v < 128 ? v + 128 : v < 512 ? 255 : v < 896 ? 0 : v - 896;
const lim = (x) => LIMITE[x & 1023];
// DESCALE com deslocamento aritmético de 64 bits (os números aqui cabem com folga num double)
const desc = (x, n) => Math.floor((x + 2 ** (n - 1)) / 2 ** n);

const ws = new Int32Array(64);

function idct8(c, q, o, saida, larg, x0, y0) {
  for (let col = 0; col < 8; col++) {
    const i = (k) => c[o + k * 8 + col] * q[k * 8 + col];
    if (c[o + 8 + col] === 0 && c[o + 16 + col] === 0 && c[o + 24 + col] === 0 && c[o + 32 + col] === 0 &&
        c[o + 40 + col] === 0 && c[o + 48 + col] === 0 && c[o + 56 + col] === 0) {
      const dcv = i(0) * 4;
      for (let k = 0; k < 8; k++) ws[k * 8 + col] = dcv;
      continue;
    }
    let z2 = i(2), z3 = i(6);
    let z1 = (z2 + z3) * 4433;
    let tmp2 = z1 + z3 * -15137, tmp3 = z1 + z2 * 6270;
    z2 = i(0); z3 = i(4);
    let tmp0 = (z2 + z3) * 8192, tmp1 = (z2 - z3) * 8192;
    const tmp10 = tmp0 + tmp3, tmp13 = tmp0 - tmp3, tmp11 = tmp1 + tmp2, tmp12 = tmp1 - tmp2;
    tmp0 = i(7); tmp1 = i(5); tmp2 = i(3); tmp3 = i(1);
    z1 = tmp0 + tmp3; z2 = tmp1 + tmp2; z3 = tmp0 + tmp2; let z4 = tmp1 + tmp3;
    const z5 = (z3 + z4) * 9633;
    tmp0 *= 2446; tmp1 *= 16819; tmp2 *= 25172; tmp3 *= 12299;
    z1 *= -7373; z2 *= -20995; z3 *= -16069; z4 *= -3196;
    z3 += z5; z4 += z5;
    tmp0 += z1 + z3; tmp1 += z2 + z4; tmp2 += z2 + z3; tmp3 += z1 + z4;
    ws[col] = desc(tmp10 + tmp3, 11); ws[56 + col] = desc(tmp10 - tmp3, 11);
    ws[8 + col] = desc(tmp11 + tmp2, 11); ws[48 + col] = desc(tmp11 - tmp2, 11);
    ws[16 + col] = desc(tmp12 + tmp1, 11); ws[40 + col] = desc(tmp12 - tmp1, 11);
    ws[24 + col] = desc(tmp13 + tmp0, 11); ws[32 + col] = desc(tmp13 - tmp0, 11);
  }
  for (let lin = 0; lin < 8; lin++) {
    const w = lin * 8, s = (y0 + lin) * larg + x0;
    if (ws[w + 1] === 0 && ws[w + 2] === 0 && ws[w + 3] === 0 && ws[w + 4] === 0 && ws[w + 5] === 0 && ws[w + 6] === 0 && ws[w + 7] === 0) {
      const v = lim(desc(ws[w], 5));
      for (let k = 0; k < 8; k++) saida[s + k] = v;
      continue;
    }
    let z2 = ws[w + 2], z3 = ws[w + 6];
    let z1 = (z2 + z3) * 4433;
    let tmp2 = z1 + z3 * -15137, tmp3 = z1 + z2 * 6270;
    let tmp0 = (ws[w] + ws[w + 4]) * 8192, tmp1 = (ws[w] - ws[w + 4]) * 8192;
    const tmp10 = tmp0 + tmp3, tmp13 = tmp0 - tmp3, tmp11 = tmp1 + tmp2, tmp12 = tmp1 - tmp2;
    tmp0 = ws[w + 7]; tmp1 = ws[w + 5]; tmp2 = ws[w + 3]; tmp3 = ws[w + 1];
    z1 = tmp0 + tmp3; z2 = tmp1 + tmp2; z3 = tmp0 + tmp2; let z4 = tmp1 + tmp3;
    const z5 = (z3 + z4) * 9633;
    tmp0 *= 2446; tmp1 *= 16819; tmp2 *= 25172; tmp3 *= 12299;
    z1 *= -7373; z2 *= -20995; z3 *= -16069; z4 *= -3196;
    z3 += z5; z4 += z5;
    tmp0 += z1 + z3; tmp1 += z2 + z4; tmp2 += z2 + z3; tmp3 += z1 + z4;
    saida[s] = lim(desc(tmp10 + tmp3, 18)); saida[s + 7] = lim(desc(tmp10 - tmp3, 18));
    saida[s + 1] = lim(desc(tmp11 + tmp2, 18)); saida[s + 6] = lim(desc(tmp11 - tmp2, 18));
    saida[s + 2] = lim(desc(tmp12 + tmp1, 18)); saida[s + 5] = lim(desc(tmp12 - tmp1, 18));
    saida[s + 3] = lim(desc(tmp13 + tmp0, 18)); saida[s + 4] = lim(desc(tmp13 - tmp0, 18));
  }
}

function idct4(c, q, o, saida, larg, x0, y0) {
  for (let col = 0; col < 8; col++) {
    if (col === 4) continue;
    const i = (k) => c[o + k * 8 + col] * q[k * 8 + col];
    if (c[o + 8 + col] === 0 && c[o + 16 + col] === 0 && c[o + 24 + col] === 0 &&
        c[o + 40 + col] === 0 && c[o + 48 + col] === 0 && c[o + 56 + col] === 0) {
      const dcv = i(0) * 4;
      for (let k = 0; k < 4; k++) ws[k * 8 + col] = dcv;
      continue;
    }
    let tmp0 = i(0) * 16384;
    const tmp2a = i(2) * 15137 + i(6) * -6270;
    const tmp10 = tmp0 + tmp2a, tmp12 = tmp0 - tmp2a;
    const z1 = i(7), z2 = i(5), z3 = i(3), z4 = i(1);
    tmp0 = z1 * -1730 + z2 * 11893 + z3 * -17799 + z4 * 8697;
    const tmp2 = z1 * -4176 + z2 * -4926 + z3 * 7373 + z4 * 20995;
    ws[col] = desc(tmp10 + tmp2, 12); ws[24 + col] = desc(tmp10 - tmp2, 12);
    ws[8 + col] = desc(tmp12 + tmp0, 12); ws[16 + col] = desc(tmp12 - tmp0, 12);
  }
  for (let lin = 0; lin < 4; lin++) {
    const w = lin * 8, s = (y0 + lin) * larg + x0;
    if (ws[w + 1] === 0 && ws[w + 2] === 0 && ws[w + 3] === 0 && ws[w + 5] === 0 && ws[w + 6] === 0 && ws[w + 7] === 0) {
      const v = lim(desc(ws[w], 5));
      for (let k = 0; k < 4; k++) saida[s + k] = v;
      continue;
    }
    let tmp0 = ws[w] * 16384;
    const tmp2a = ws[w + 2] * 15137 + ws[w + 6] * -6270;
    const tmp10 = tmp0 + tmp2a, tmp12 = tmp0 - tmp2a;
    const z1 = ws[w + 7], z2 = ws[w + 5], z3 = ws[w + 3], z4 = ws[w + 1];
    tmp0 = z1 * -1730 + z2 * 11893 + z3 * -17799 + z4 * 8697;
    const tmp2 = z1 * -4176 + z2 * -4926 + z3 * 7373 + z4 * 20995;
    saida[s] = lim(desc(tmp10 + tmp2, 19)); saida[s + 3] = lim(desc(tmp10 - tmp2, 19));
    saida[s + 1] = lim(desc(tmp12 + tmp0, 19)); saida[s + 2] = lim(desc(tmp12 - tmp0, 19));
  }
}

function idct2(c, q, o, saida, larg, x0, y0) {
  for (let col = 0; col < 8; col++) {
    if (col === 2 || col === 4 || col === 6) continue;
    const i = (k) => c[o + k * 8 + col] * q[k * 8 + col];
    if (c[o + 8 + col] === 0 && c[o + 24 + col] === 0 && c[o + 40 + col] === 0 && c[o + 56 + col] === 0) {
      const dcv = i(0) * 4;
      ws[col] = dcv; ws[8 + col] = dcv;
      continue;
    }
    const tmp10 = i(0) * 32768;
    const tmp0 = i(7) * -5906 + i(5) * 6967 + i(3) * -10426 + i(1) * 29692;
    ws[col] = desc(tmp10 + tmp0, 13); ws[8 + col] = desc(tmp10 - tmp0, 13);
  }
  for (let lin = 0; lin < 2; lin++) {
    const w = lin * 8, s = (y0 + lin) * larg + x0;
    if (ws[w + 1] === 0 && ws[w + 3] === 0 && ws[w + 5] === 0 && ws[w + 7] === 0) {
      const v = lim(desc(ws[w], 5));
      saida[s] = v; saida[s + 1] = v;
      continue;
    }
    const tmp10 = ws[w] * 32768;
    const tmp0 = ws[w + 7] * -5906 + ws[w + 5] * 6967 + ws[w + 3] * -10426 + ws[w + 1] * 29692;
    saida[s] = lim(desc(tmp10 + tmp0, 20)); saida[s + 1] = lim(desc(tmp10 - tmp0, 20));
  }
}

function idct1(c, q, o, saida, larg, x0, y0) {
  saida[y0 * larg + x0] = lim(desc(c[o] * q[0], 3));
}

const IDCT = { 8: idct8, 4: idct4, 2: idct2, 1: idct1 };

// ---------------------------------------------------------------------------
// AMPLIAR O CROMA (jdsample.c) E CONVERTER CORES (jdcolor.c)
// ---------------------------------------------------------------------------

/** Amplia um plano (larg x alt úteis, linha com 'passo' amostras) para o tamanho de saída. */
function ampliar(plano, passo, larg, alt, hIn, vIn, hOut, vOut, fancy, saidaL, saidaA) {
  const out = new Uint8Array(saidaL * saidaA);
  const linha = (y) => Math.min(Math.max(y, 0), alt - 1) * passo;
  if (hIn === hOut && vIn === vOut) {
    for (let y = 0; y < saidaA; y++) out.set(plano.subarray(y * passo, y * passo + saidaL), y * saidaL);
    return out;
  }
  const tmp = new Uint8Array(Math.max(larg * 2, saidaL) + 2);
  if (hIn * 2 === hOut && vIn === vOut) {
    for (let y = 0; y < saidaA; y++) {
      const ini = y * passo;
      if (fancy && larg > 2) {
        let o = 0;
        let v = plano[ini];
        tmp[o++] = v; tmp[o++] = (v * 3 + plano[ini + 1] + 2) >> 2;
        for (let x = 1; x < larg - 1; x++) {
          v = plano[ini + x] * 3;
          tmp[o++] = (v + plano[ini + x - 1] + 1) >> 2;
          tmp[o++] = (v + plano[ini + x + 1] + 2) >> 2;
        }
        v = plano[ini + larg - 1];
        tmp[o++] = (v * 3 + plano[ini + larg - 2] + 1) >> 2;
        tmp[o++] = v;
      } else {
        for (let x = 0; x < larg; x++) tmp[2 * x] = tmp[2 * x + 1] = plano[ini + x];
      }
      out.set(tmp.subarray(0, saidaL), y * saidaL);
    }
    return out;
  }
  if (hIn === hOut && vIn * 2 === vOut && fancy) {
    for (let y = 0; y < saidaA; y++) {
      const yin = y >> 1, perto = linha(yin), longe = linha(y & 1 ? yin + 1 : yin - 1), vies = y & 1 ? 2 : 1;
      for (let x = 0; x < saidaL; x++) out[y * saidaL + x] = (plano[perto + x] * 3 + plano[longe + x] + vies) >> 2;
    }
    return out;
  }
  if (hIn * 2 === hOut && vIn * 2 === vOut && fancy && larg > 2) {
    for (let y = 0; y < saidaA; y++) {
      const yin = y >> 1, p0 = linha(yin), p1 = linha(y & 1 ? yin + 1 : yin - 1);
      const soma = (x) => plano[p0 + x] * 3 + plano[p1 + x];
      let o = 0;
      let este = soma(0), prox = soma(1), ant;
      tmp[o++] = (este * 4 + 8) >> 4;
      tmp[o++] = (este * 3 + prox + 7) >> 4;
      ant = este; este = prox;
      for (let x = 2; x < larg; x++) {
        prox = soma(x);
        tmp[o++] = (este * 3 + ant + 8) >> 4;
        tmp[o++] = (este * 3 + prox + 7) >> 4;
        ant = este; este = prox;
      }
      tmp[o++] = (este * 3 + ant + 8) >> 4;
      tmp[o++] = (este * 4 + 7) >> 4;
      out.set(tmp.subarray(0, saidaL), y * saidaL);
    }
    return out;
  }
  if (hOut % hIn === 0 && vOut % vIn === 0) {
    const he = hOut / hIn, ve = vOut / vIn;
    for (let y = 0; y < saidaA; y++) {
      const ini = Math.floor(y / ve) * passo;   // linhas além da última útil existem no plano (bloco inteiro)
      for (let x = 0; x < saidaL; x++) out[y * saidaL + x] = plano[ini + Math.floor(x / he)];
    }
    return out;
  }
  throw new NaoSuportado("amostragem fracionária");
}

const CR_R = new Int32Array(256), CB_B = new Int32Array(256), CR_G = new Float64Array(256), CB_G = new Float64Array(256);
{
  const FIX = (x) => Math.floor(x * 65536 + 0.5);
  for (let i = 0; i < 256; i++) {
    const x = i - 128;
    CR_R[i] = Math.floor((FIX(1.402) * x + 32768) / 65536);
    CB_B[i] = Math.floor((FIX(1.772) * x + 32768) / 65536);
    CR_G[i] = -FIX(0.71414) * x;
    CB_G[i] = -FIX(0.34414) * x + 32768;
  }
}
const lim255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

// ---------------------------------------------------------------------------
// FUNÇÃO PRINCIPAL
// ---------------------------------------------------------------------------

/**
 * Decodifica o JPEG como o Pillow com img.draft(..., escala) (escala 1, 2, 4 ou 8).
 * Retorna {largura, altura, modo: "L"|"RGB", px} (px com 1 ou 3 bytes por pixel).
 */
export function decodificarJpeg(d, escala = 1) {
  const f = lerCoeficientes(d);
  const { largura, altura, comps, maxH, maxV } = f;
  // jpeg_core_output_dimensions: escala 1/escala -> tamanho do bloco
  const min = 8 / escala;
  const saidaL = Math.ceil((largura * min) / 8), saidaA = Math.ceil((altura * min) / 8);
  const fancy = min > 1;
  const planos = [];
  for (const c of comps) {
    // jpeg_calc_output_dimensions: o croma sobe pela IDCT quando dá
    let s = min;
    while (s < 8 && (maxH * min) % (c.h * s * 2) === 0 && (maxV * min) % (c.v * s * 2) === 0) s *= 2;
    c.s = s;
    c.dsL = Math.ceil((largura * c.h * s) / (maxH * 8));
    c.dsA = Math.ceil((altura * c.v * s) / (maxV * 8));
    const passo = c.colunas * s, linhas = c.linhas * s;
    const plano = new Uint8Array(passo * linhas);
    const idct = IDCT[s];
    for (let by = 0; by < c.linhas; by++) {
      if (by * s >= c.dsA + s * c.v) break;
      for (let bx = 0; bx < c.colunas; bx++) {
        idct(c.coef, c.q, (by * c.colunas + bx) * 64, plano, passo, bx * s, by * s);
      }
    }
    const hIn = (c.h * s) / min, vIn = (c.v * s) / min;
    planos.push(ampliar(plano, passo, c.dsL, c.dsA, hIn, vIn, maxH, maxV, fancy, saidaL, saidaA));
  }
  const n = saidaL * saidaA;
  if (f.espaco === "L") return { largura: saidaL, altura: saidaA, modo: "L", px: planos[0] };
  const px = new Uint8Array(n * 3);
  const [Y, Cb, Cr] = planos;
  if (f.espaco === "RGB") {
    for (let i = 0; i < n; i++) { px[i * 3] = Y[i]; px[i * 3 + 1] = Cb[i]; px[i * 3 + 2] = Cr[i]; }
  } else {
    for (let i = 0; i < n; i++) {
      const y = Y[i], cb = Cb[i], cr = Cr[i];
      px[i * 3] = lim255(y + CR_R[cr]);
      px[i * 3 + 1] = lim255(y + Math.floor((CB_G[cb] + CR_G[cr]) / 65536));
      px[i * 3 + 2] = lim255(y + CB_B[cb]);
    }
  }
  return { largura: saidaL, altura: saidaA, modo: "RGB", px };
}
