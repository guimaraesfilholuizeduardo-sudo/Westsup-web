// Gravador de WEBP sem perda (VP8L) simples: cada pixel vai como está (verde, vermelho, azul, alfa),
// com códigos de Huffman por canal. Não tenta comprimir muito (o arquivo sai maior que o do libwebp),
// mas guarda os pixels EXATOS, inclusive transparência parcial, o que o <canvas> do navegador não garante.
// Para a aba 09 tamanho maior não atrapalha: o objetivo é justamente engordar.

class Bits {
  constructor() { this.buf = new Uint8Array(1 << 16); this.pos = 0; this.acc = 0; this.n = 0; }
  escrever(valor, qtd) {
    for (let i = 0; i < qtd; i++) {
      this.acc |= ((valor >>> i) & 1) << this.n;
      if (++this.n === 8) this.empurrar();
    }
  }
  empurrar() {
    if (this.pos === this.buf.length) { const b = new Uint8Array(this.buf.length * 2); b.set(this.buf); this.buf = b; }
    this.buf[this.pos++] = this.acc; this.acc = 0; this.n = 0;
  }
  fim() { if (this.n) this.empurrar(); return this.buf.subarray(0, this.pos); }
}

/** Comprimentos de código de Huffman (no máximo `limite` bits) para as contagens. */
function comprimentos(contagens, limite) {
  const n = contagens.length;
  let cont = contagens.slice();
  for (;;) {
    const nos = [];
    for (let i = 0; i < n; i++) if (cont[i]) nos.push({ peso: cont[i], simbolos: [i] });
    const tam = new Array(n).fill(0);
    if (nos.length === 1) { tam[nos[0].simbolos[0]] = 1; return tam; }
    // árvore de Huffman simples (n é pequeno: até 280 símbolos)
    while (nos.length > 1) {
      nos.sort((a, b) => a.peso - b.peso);
      const a = nos.shift(), b = nos.shift();
      for (const s of a.simbolos) tam[s]++;
      for (const s of b.simbolos) tam[s]++;
      nos.push({ peso: a.peso + b.peso, simbolos: a.simbolos.concat(b.simbolos) });
    }
    if (Math.max(...tam) <= limite) return tam;
    cont = cont.map((c) => (c ? Math.max(1, c >> 1) : 0));   // achata as contagens e tenta de novo
  }
}

/** Códigos canônicos (como no deflate), já invertidos para a escrita bit a bit do VP8L. */
function codigos(tam) {
  const max = Math.max(...tam);
  const porTam = new Array(max + 1).fill(0);
  for (const t of tam) if (t) porTam[t]++;
  const prox = new Array(max + 2).fill(0);
  let c = 0;
  for (let b = 1; b <= max; b++) { c = (c + porTam[b - 1]) << 1; prox[b] = c; }
  return tam.map((t) => {
    if (!t) return 0;
    let v = prox[t]++, r = 0;
    for (let i = 0; i < t; i++) { r = (r << 1) | (v & 1); v >>= 1; }
    return r;
  });
}

const ORDEM = [17, 18, 0, 1, 2, 3, 4, 5, 16, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];

/** Escreve um código de Huffman e devolve [comprimentos, códigos] para escrever os símbolos. */
function escreverCodigo(bits, contagens) {
  const usados = [];
  contagens.forEach((c, i) => { if (c) usados.push(i); });
  if (usados.length <= 2 && usados.every((s) => s < 256)) {
    // código "simples": 1 ou 2 símbolos de 8 bits
    bits.escrever(1, 1);
    bits.escrever(usados.length - 1, 1);
    bits.escrever(1, 1);
    bits.escrever(usados[0], 8);
    if (usados.length === 2) bits.escrever(usados[1], 8);
    const tam = new Array(contagens.length).fill(0), cod = new Array(contagens.length).fill(0);
    if (usados.length === 2) { tam[usados[0]] = 1; tam[usados[1]] = 1; cod[usados[1]] = 1; }
    return [tam, cod];
  }
  const tam = comprimentos(contagens, 15);
  // código dos comprimentos (símbolos 0..15, sem repetições)
  const hist = new Array(19).fill(0);
  for (const t of tam) hist[t]++;
  let usadosCl = hist.filter((x) => x).length;
  if (usadosCl === 1) hist[hist[0] ? 1 : 0] += 1;   // garante pelo menos 2 símbolos no código dos comprimentos
  const tamCl = comprimentos(hist, 7), codCl = codigos(tamCl);
  bits.escrever(0, 1);           // código normal
  bits.escrever(19 - 4, 4);      // escreve os 19 comprimentos do código dos comprimentos
  for (const s of ORDEM) bits.escrever(tamCl[s], 3);
  bits.escrever(0, 1);           // usa todos os símbolos
  for (const t of tam) bits.escrever(codCl[t], tamCl[t]);
  return [tam, codigos(tam)];
}

/** px: RGBA 8 bits sem pré-multiplicar. Devolve o arquivo .webp (RIFF + VP8L). */
export function webpSemPerda(px, largura, altura) {
  const temAlfa = (() => { for (let i = 3; i < px.length; i += 4) if (px[i] !== 255) return true; return false; })();
  const hist = [new Array(280).fill(0), new Array(256).fill(0), new Array(256).fill(0), new Array(256).fill(0), new Array(40).fill(0)];
  for (let i = 0; i < px.length; i += 4) { hist[0][px[i + 1]]++; hist[1][px[i]]++; hist[2][px[i + 2]]++; hist[3][px[i + 3]]++; }
  hist[4][0] = 1;
  const bits = new Bits();
  bits.escrever(0x2f, 8);
  bits.escrever(largura - 1, 14);
  bits.escrever(altura - 1, 14);
  bits.escrever(temAlfa ? 1 : 0, 1);
  bits.escrever(0, 3);
  bits.escrever(0, 1);   // sem transformações
  bits.escrever(0, 1);   // sem cache de cores
  bits.escrever(0, 1);   // um só grupo de códigos
  const tabelas = hist.map((h) => escreverCodigo(bits, h));
  const [g, r, b, a] = tabelas;
  for (let i = 0; i < px.length; i += 4) {
    bits.escrever(g[1][px[i + 1]], g[0][px[i + 1]]);
    bits.escrever(r[1][px[i]], r[0][px[i]]);
    bits.escrever(b[1][px[i + 2]], b[0][px[i + 2]]);
    bits.escrever(a[1][px[i + 3]], a[0][px[i + 3]]);
  }
  const dados = bits.fim();
  const tam = dados.length;
  const out = new Uint8Array(20 + tam + (tam & 1));
  const le32 = (o, n) => { out[o] = n & 255; out[o + 1] = (n >>> 8) & 255; out[o + 2] = (n >>> 16) & 255; out[o + 3] = (n >>> 24) & 255; };
  out.set([82, 73, 70, 70], 0); le32(4, out.length - 8);
  out.set([87, 69, 66, 80, 86, 80, 56, 76], 8); le32(16, tam);
  out.set(dados, 20);
  return { dados: out, temAlfa };
}
