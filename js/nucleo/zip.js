// Gera arquivos .zip no navegador (sem compressão: fotos já são comprimidas, então fica rápido e do
// mesmo tamanho). Usado quando o navegador não deixa gravar direto numa pasta, ou quando a pessoa
// prefere baixar tudo num ZIP (equivalente a nucleo/zip_downloads.py).

const TABELA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes, crc = 0) {
  crc = ~crc >>> 0;
  for (let i = 0; i < bytes.length; i++) crc = TABELA_CRC[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return ~crc >>> 0;
}

function dataDos(ms) {
  const d = new Date(ms || Date.now());
  const ano = Math.max(1980, d.getFullYear());
  return {
    hora: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    dia: ((ano - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

const LIMITE_32 = 0xffffffff, LIMITE_16 = 0xffff;

/** Monta um ZIP (com mais de 4 GB ou de 65.535 arquivos usa o formato ZIP64, como o programa).
 *  Os arquivos do computador entram por referência: a memória só segura uma foto de cada vez.
 *  itens: [{nome: "pasta/arq.jpg", dados: Blob|File|Uint8Array, data?: ms}] -> Blob. */
export async function criarZip(itens, aoProgresso = null) {
  const enc = new TextEncoder();
  const partes = [];
  const central = [];
  let pos = 0;
  let i = 0;
  for (const item of itens) {
    const bytes = item.dados instanceof Uint8Array ? item.dados : new Uint8Array(await item.dados.arrayBuffer());
    const nome = enc.encode(item.nome);
    const crc = crc32(bytes);
    const { hora, dia } = dataDos(item.data ?? item.dados.lastModified);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);          // nomes em UTF-8
    local.setUint16(8, 0, true);               // sem compressão
    local.setUint16(10, hora, true);
    local.setUint16(12, dia, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, bytes.length, true);
    local.setUint32(22, bytes.length, true);
    local.setUint16(26, nome.length, true);
    partes.push(local, nome, item.dados);

    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(8, 0x0800, true);
    c.setUint16(12, hora, true);
    c.setUint16(14, dia, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, bytes.length, true);
    c.setUint32(24, bytes.length, true);
    c.setUint16(28, nome.length, true);
    c.setUint32(42, Math.min(pos, LIMITE_32), true);
    if (pos >= LIMITE_32) {
      const extra = new DataView(new ArrayBuffer(12));   // campo extra ZIP64: a posição com 8 bytes
      extra.setUint16(0, 1, true);
      extra.setUint16(2, 8, true);
      extra.setBigUint64(4, BigInt(pos), true);
      c.setUint16(6, 45, true);
      c.setUint16(30, 12, true);
      central.push(c, nome, extra);
    } else central.push(c, nome);
    pos += 30 + nome.length + bytes.length;
    i++;
    if (aoProgresso) aoProgresso(i, itens.length);
  }
  const tamCentral = central.reduce((s, p) => s + p.byteLength, 0);
  if (pos >= LIMITE_32 || itens.length >= LIMITE_16) {
    const f64 = new DataView(new ArrayBuffer(56 + 20));  // fim ZIP64 + localizador
    f64.setUint32(0, 0x06064b50, true);
    f64.setBigUint64(4, 44n, true);
    f64.setUint16(12, 45, true);
    f64.setUint16(14, 45, true);
    f64.setBigUint64(24, BigInt(itens.length), true);
    f64.setBigUint64(32, BigInt(itens.length), true);
    f64.setBigUint64(40, BigInt(tamCentral), true);
    f64.setBigUint64(48, BigInt(pos), true);
    f64.setUint32(56, 0x07064b50, true);
    f64.setBigUint64(64, BigInt(pos + tamCentral), true);
    f64.setUint32(72, 1, true);
    central.push(f64);
  }
  const fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054b50, true);
  fim.setUint16(8, Math.min(itens.length, LIMITE_16), true);
  fim.setUint16(10, Math.min(itens.length, LIMITE_16), true);
  fim.setUint32(12, tamCentral, true);
  fim.setUint32(16, Math.min(pos, LIMITE_32), true);
  return new Blob([...partes, ...central, fim], { type: "application/zip" });
}

/** Baixa um Blob com o nome dado (vai para a pasta Downloads do navegador). */
export function baixar(blob, nome) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = nome;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** Nome do ZIP como no Python: "<título> AAAA-MM-DD HH-MM-SS.zip". */
export function nomeDoZip(titulo) {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${titulo} ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}.zip`;
}

/** Nomes únicos dentro do ZIP: o mesmo nome vindo de pastas diferentes vira "nome (2).jpg" (como no Python). */
export function nomesUnicos(nomes) {
  const usados = new Set();
  return nomes.map((nome) => {
    const k = nome.lastIndexOf(".");
    const base = k > 0 ? nome.slice(0, k) : nome, ext = k > 0 ? nome.slice(k) : "";
    let n = 2;
    while (usados.has(nome.toLowerCase())) nome = `${base} (${n++})${ext}`;
    usados.add(nome.toLowerCase());
    return nome;
  });
}

/** Abre um ZIP pequeno (é o formato do .xlsx). Devolve [{nome, dados(): Promise<Uint8Array>}]. */
export function lerZip(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let fim = bytes.length - 22;
  while (fim >= 0 && v.getUint32(fim, true) !== 0x06054b50) fim--;
  if (fim < 0) throw new Error("o arquivo está incompleto ou não é um .xlsx");
  const total = v.getUint16(fim + 10, true), dec = new TextDecoder();
  let p = v.getUint32(fim + 16, true);
  const itens = [];
  for (let i = 0; i < total; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error("o arquivo está danificado");
    const metodo = v.getUint16(p + 10, true), tam = v.getUint32(p + 20, true), nNome = v.getUint16(p + 28, true), local = v.getUint32(p + 42, true);
    const nome = dec.decode(bytes.subarray(p + 46, p + 46 + nNome));
    p += 46 + nNome + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    itens.push({ nome, async dados() {
      const ini = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true), cru = bytes.subarray(ini, ini + tam);
      if (metodo === 0) return cru;
      if (metodo !== 8) throw new Error("o arquivo usa uma compactação que o navegador não abre");
      return new Uint8Array(await new Response(new Blob([cru]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
    } });
  }
  return itens;
}
