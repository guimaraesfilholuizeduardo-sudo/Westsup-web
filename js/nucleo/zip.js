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

/** Monta um ZIP. itens: [{nome: "pasta/arq.jpg", dados: Blob|File|Uint8Array, data?: ms}] -> Blob. */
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
    partes.push(local, nome, bytes);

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
    c.setUint32(42, pos, true);
    central.push(c, nome);
    pos += 30 + nome.length + bytes.length;
    i++;
    if (aoProgresso) aoProgresso(i, itens.length);
  }
  const tamCentral = central.reduce((s, p) => s + p.byteLength, 0);
  const fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054b50, true);
  fim.setUint16(8, itens.length, true);
  fim.setUint16(10, itens.length, true);
  fim.setUint32(12, tamCentral, true);
  fim.setUint32(16, pos, true);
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
