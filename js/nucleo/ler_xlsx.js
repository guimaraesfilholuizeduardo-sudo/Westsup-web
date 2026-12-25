// Lê planilhas no navegador, sem bibliotecas externas: .xlsx, .xlsm e .csv (o que o Python faz com o openpyxl).
//
//   const p = await lerPlanilha(arquivo)
//   p.folhas  -> [{ nome, linhas: [[texto | número | null]], larguras }]   (linha 1 da planilha = linhas[0])
//                datas, porcentagens e códigos com zeros na frente já vêm como texto, do jeito que o Excel mostra
//   p.comColuna(folha, modelo, linhaTitulo, titulo, valores) -> { blob, nome }
//                o MESMO arquivo com uma coluna a mais no fim da folha. Num .xlsx, só essa folha é tocada: cores, fórmulas,
//                fotos e as outras folhas continuam como estavam. A coluna nova copia o visual da coluna "modelo".
import { lerZip, criarZip } from "./zip.js";
import { criarXlsx, letraColuna } from "./xlsx.js";

export const MAX_LINHAS_PLANILHA = 20000;
const MAX_COLUNAS = 16384;
const XML = "http://www.w3.org/XML/1998/namespace";
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

/** Como a célula aparece para quem lê: número com vírgula, vazio no lugar de nada. */
export const textoDaCelula = (v) => (v === null || v === undefined ? "" : typeof v === "number" ? String(v).replace(".", ",") : String(v));

export async function lerPlanilha(arquivo) {
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  if (!bytes.length) throw new Error("o arquivo está vazio");
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new Error("o arquivo está no formato antigo (.xls) ou tem senha. No Excel, use Salvar como e escolha Pasta de Trabalho do Excel (.xlsx), sem senha");
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return lerXlsx(bytes, arquivo.name);
  if (/\.(csv|txt|tsv)$/i.test(arquivo.name)) return lerCsv(bytes, arquivo.name);
  throw new Error("use uma planilha .xlsx, .xlsm ou .csv");
}

const semExtensao = (nome) => nome.replace(/\.[^.]*$/, "");
const conferirTamanho = (n) => { if (n > MAX_LINHAS_PLANILHA) throw new Error(`a planilha passa de ${MAX_LINHAS_PLANILHA.toLocaleString("pt-BR")} linhas. Divida em partes menores`); };

// ---------------- csv ----------------
function lerCsv(bytes, nome) {
  let t;
  try { t = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { t = new TextDecoder("windows-1252").decode(bytes); }
  // o separador é o que mais aparece fora das aspas na primeira linha
  const primeira = t.replace(/"[^"]*"/g, "").split(/\r?\n/, 1)[0];
  const sep = [";", "\t", ","].map((s) => [s, primeira.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const linhas = [[]];
  let campo = "", aspas = false;
  const fecharCampo = () => { linhas.at(-1).push(campo || null); campo = ""; };
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) { if (c !== '"') campo += c; else if (t[i + 1] === '"') { campo += '"'; i++; } else aspas = false; }
    else if (c === '"' && !campo) aspas = true;
    else if (c === sep) fecharCampo();
    else if (c === "\n") { fecharCampo(); linhas.push([]); }
    else if (c !== "\r" || t[i + 1] !== "\n") campo += c;
  }
  fecharCampo();
  while (linhas.length && linhas.at(-1).every((v) => v === null)) linhas.pop();
  conferirTamanho(linhas.length);
  return {
    nome, folhas: [{ nome: "Planilha", linhas, larguras: [] }],
    async comColuna(_, modelo, linhaTitulo, titulo, valores) {
      const nova = Math.max(0, ...linhas.map((l) => l.length));
      const novas = linhas.map((l, i) => {
        const cheia = Array.from({ length: nova + 1 }, (_x, k) => l[k] ?? null);
        cheia[nova] = i === linhaTitulo ? titulo : valores[i] ?? null;
        return i === linhaTitulo ? cheia.map((v) => ({ v, estilo: "cabecalho" })) : cheia.map((v, k) => (k === nova || k === modelo ? { v, e: { v: "top", quebra: true } } : v));
      });
      const larguras = Array.from({ length: nova + 1 }, (_x, k) => (k === nova || k === modelo ? 60 : 18));
      return { blob: await criarXlsx([{ nome: "Planilha", linhas: novas, larguras }]), nome: `${semExtensao(nome)}_pronta.xlsx` };
    },
  };
}

// ---------------- xlsx ----------------
const filhos = (e, nome) => (e ? [...e.children].filter((x) => x.localName === nome) : []);
const filho = (e, nome) => filhos(e, nome)[0];
const todos = (e, nome) => [...e.getElementsByTagNameNS("*", nome)];
const caracteres = (t) => t.replace(/_x([0-9A-Fa-f]{4})_/g, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\r\n?/g, "\n");
/** Texto de um <si> ou <is>: junta os pedaços formatados e pula a leitura fonética. */
const textoRico = (e) => caracteres([...e.children].map((x) => (x.localName === "t" ? x.textContent : x.localName === "r" ? filhos(x, "t").map((t) => t.textContent).join("") : "")).join(""));

function posicao(ref) {   // "AB12" -> [coluna, linha], a partir de 0
  const m = /^\$?([A-Z]+)\$?(\d+)$/.exec(ref);
  let c = 0;
  for (const ch of m[1]) c = c * 26 + ch.charCodeAt(0) - 64;
  return [c - 1, Number(m[2]) - 1];
}

const DATAS = new Set([14, 15, 16, 17, 22, 27, 30, 36, 50, 57]), HORAS = new Set([18, 19, 20, 21, 45, 46, 47]);
const dois = (n) => String(n).padStart(2, "0");
/** Número -> como o Excel mostra, nos formatos que mudam o sentido: data, hora, porcentagem e zeros na frente. */
function mostrar(n, id, codigo, desvio) {
  const c = (codigo || "").replace(/"[^"]*"|\[[^\]]*\]|\\./g, "").split(";")[0];
  const ehData = DATAS.has(id) || (/[dy]/i.test(c) && !/[#0]/.test(c)), ehHora = HORAS.has(id) || (/[hs]/i.test(c) && !/[#0]/.test(c));
  if (ehData || ehHora) {
    const d = new Date(Math.round((n + desvio) * 86400) * 1000 + Date.UTC(1899, 11, 30));
    if (Number.isNaN(d.getTime())) return n;
    const dia = `${dois(d.getUTCDate())}/${dois(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`, hora = `${dois(d.getUTCHours())}:${dois(d.getUTCMinutes())}`;
    return !ehData ? hora : ehHora || id === 22 ? `${dia} ${hora}` : dia;
  }
  if (id === 9 || id === 10 || /%/.test(c)) return `${String(Number((n * 100).toPrecision(12))).replace(".", ",")}%`;
  if (/^0{2,}$/.test(c) && Number.isInteger(n) && n >= 0) return String(n).padStart(c.length, "0");
  return n;
}

async function lerXlsx(bytes, nome) {
  const itens = lerZip(bytes), por = new Map(itens.map((i) => [i.nome.toLowerCase(), i]));
  const xml = async (caminho) => {
    const item = por.get(caminho.toLowerCase());
    if (!item) return null;
    const dados = await item.dados(), utf16 = dados[0] === 0xff && dados[1] === 0xfe;
    const doc = new DOMParser().parseFromString(new TextDecoder(utf16 ? "utf-16le" : "utf-8").decode(dados), "application/xml");
    if (doc.getElementsByTagName("parsererror").length) throw new Error("o arquivo está danificado");
    return doc;
  };
  /** Relações de uma parte: Map(id -> {alvo, tipo}). */
  const relacoes = async (caminho) => {
    const corte = caminho.lastIndexOf("/") + 1, base = caminho.slice(0, corte);
    const doc = await xml(`${base}_rels/${caminho.slice(corte)}.rels`);
    return new Map((doc ? todos(doc, "Relationship") : []).map((r) => {
      const alvo = r.getAttribute("Target"), partes = [];
      for (const p of (alvo.startsWith("/") ? alvo.slice(1) : base + alvo).split("/")) { if (p === "..") partes.pop(); else if (p && p !== ".") partes.push(p); }
      return [r.getAttribute("Id"), { alvo: partes.join("/"), tipo: r.getAttribute("Type").split("/").pop() }];
    }));
  };
  const livro = [...(await relacoes("")).values()].find((r) => r.tipo === "officeDocument")?.alvo;
  const doc = livro && await xml(livro);
  if (!doc) throw new Error("o arquivo não é uma planilha do Excel");
  const rels = await relacoes(livro), parte = async (tipo) => { const r = [...rels.values()].find((x) => x.tipo === tipo); return r ? xml(r.alvo) : null; };
  const desvio = /^(1|true)$/.test(todos(doc, "workbookPr")[0]?.getAttribute("date1904") || "") ? 1462 : 0;
  const textos = filhos((await parte("sharedStrings"))?.documentElement, "si").map(textoRico);
  const estilos = (await parte("styles"))?.documentElement;
  const codigos = new Map(filhos(filho(estilos, "numFmts"), "numFmt").map((f) => [Number(f.getAttribute("numFmtId")), f.getAttribute("formatCode")]));
  const formatos = filhos(filho(estilos, "cellXfs"), "xf").map((x) => Number(x.getAttribute("numFmtId") || 0));

  function valorDe(c) {
    const tipo = c.getAttribute("t") || "n";
    if (tipo === "inlineStr") { const is = filho(c, "is"); return (is && textoRico(is)) || null; }
    const v = filho(c, "v")?.textContent;
    if (v === undefined || v === "") return null;
    if (tipo === "s") return textos[Number(v)] || null;
    if (tipo === "b") return v === "1" ? "VERDADEIRO" : "FALSO";
    if (tipo !== "n") return caracteres(v) || null;
    const id = formatos[Number(c.getAttribute("s") || 0)] || 0;
    return mostrar(Number(v), id, codigos.get(id), desvio);
  }
  /** Percorre as células que existem: fn(coluna, linha, elemento). A posição "r" pode faltar em arquivos de outros programas. */
  function percorrer(folha, fn) {
    let l = -1;
    for (const row of filhos(filho(folha.documentElement, "sheetData"), "row")) {
      l = row.hasAttribute("r") ? Number(row.getAttribute("r")) - 1 : l + 1;
      let col = -1;
      for (const c of filhos(row, "c")) { col = c.hasAttribute("r") ? posicao(c.getAttribute("r"))[0] : col + 1; fn(col, l, c, row); }
    }
  }

  const folhas = [], caminhos = [];
  for (const s of todos(doc, "sheet")) {
    const r = rels.get(s.getAttributeNS(REL, "id") || [...s.attributes].find((a) => a.localName === "id" && a.prefix)?.value);
    if (!r || r.tipo !== "worksheet") continue;   // folha só de gráfico não tem células
    const folha = await xml(r.alvo);
    if (!folha) continue;
    const linhas = [];
    percorrer(folha, (c, l, e) => {
      const v = valorDe(e);
      if (v === null) return;
      conferirTamanho(l + 1);
      while (linhas.length <= l) linhas.push([]);
      while (linhas[l].length < c) linhas[l].push(null);
      linhas[l][c] = v;
    });
    const larguras = [];
    for (const c of filhos(filho(folha.documentElement, "cols"), "col")) for (let k = Number(c.getAttribute("min")); k <= Math.min(Number(c.getAttribute("max")), 60); k++) larguras[k - 1] = Number(c.getAttribute("width"));
    folhas.push({ nome: s.getAttribute("name"), linhas, larguras, oculta: s.getAttribute("state")?.toLowerCase().includes("hidden") || false });
    caminhos.push(r.alvo);
  }
  if (!folhas.length) throw new Error("não achei nenhuma folha com células no arquivo");

  async function comColuna(n, modelo, linhaTitulo, titulo, valores) {
    const folha = await xml(caminhos[n]), raiz = folha.documentElement, dados = filho(raiz, "sheetData");
    const novo = (tag) => folha.createElementNS(raiz.namespaceURI, raiz.prefix ? `${raiz.prefix}:${tag}` : tag);
    let nova = Math.max(...folhas[n].linhas.map((l) => l.length));
    for (const m of filhos(filho(raiz, "mergeCells"), "mergeCell")) {   // não cair dentro de um título mesclado
      const [a, b] = m.getAttribute("ref").split(":").map((x) => posicao(x)[0]);
      if (a < nova && b !== undefined && b < 200) nova = Math.max(nova, b + 1);
    }
    if (nova >= MAX_COLUNAS) throw new Error("a planilha não tem coluna livre no fim");
    const escrever = (row, l, texto, estilo, seguinte) => {
      const c = novo("c"), is = novo("is"), t = novo("t");
      c.setAttribute("r", letraColuna(nova + 1) + (l + 1));
      if (estilo) c.setAttribute("s", estilo);
      c.setAttribute("t", "inlineStr");
      t.setAttributeNS(XML, "xml:space", "preserve");
      t.textContent = texto.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "");
      is.append(t); c.append(is);
      row.insertBefore(c, seguinte);
      row.removeAttribute("spans");
    };
    const lugares = new Map();   // linha -> {row, estilo da coluna modelo, célula seguinte}
    percorrer(folha, (c, l, e, row) => {
      const g = lugares.get(l) || { row, estilo: null, seguinte: null };
      if (c === modelo) g.estilo = e.getAttribute("s");
      if (c === nova) e.remove();                     // célula vazia só com formato: a nova entra no lugar
      else if (c > nova && !g.seguinte) g.seguinte = e;
      lugares.set(l, g);
    });
    for (const [l, g] of lugares) {
      const texto = l === linhaTitulo ? titulo : valores[l];
      if (texto) escrever(g.row, l, texto, g.estilo, g.seguinte);
    }
    // largura da coluna nova; se um intervalo já passa por ela, ele é dividido
    let cols = filho(raiz, "cols");
    if (!cols) { cols = novo("cols"); raiz.insertBefore(cols, dados); }
    let depois = null;
    for (const c of filhos(cols, "col")) {
      const de = Number(c.getAttribute("min")), ate = Number(c.getAttribute("max")), k = nova + 1;
      if (de > k) { depois ||= c; continue; }
      if (ate < k) continue;
      if (ate > k) { const resto = c.cloneNode(true); resto.setAttribute("min", k + 1); c.after(resto); depois = resto; }
      if (de < k) c.setAttribute("max", k - 1); else c.remove();
    }
    const col = novo("col");
    for (const [a, v] of [["min", nova + 1], ["max", nova + 1], ["width", Math.max(60, folhas[n].larguras[modelo] || 0)], ["customWidth", 1]]) col.setAttribute(a, v);
    cols.insertBefore(col, depois);
    filho(raiz, "dimension")?.remove();   // é opcional e ficaria desatualizada
    const texto = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + new XMLSerializer().serializeToString(folha).replace(/^<\?xml[^>]*\?>\s*/, "");
    const alvo = caminhos[n].toLowerCase(), saida = [];
    for (const i of itens) if (!i.nome.endsWith("/")) saida.push({ nome: i.nome, dados: i.nome.toLowerCase() === alvo ? new TextEncoder().encode(texto) : await i.dados(), data: Date.now() });
    const ext = /\.xlsm$/i.test(nome) ? ".xlsm" : ".xlsx";
    const tipo = ext === ".xlsm" ? "application/vnd.ms-excel.sheet.macroEnabled.12" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    return { blob: new Blob([await criarZip(saida)], { type: tipo }), nome: `${semExtensao(nome)}_pronta${ext}` };
  }
  return { nome, folhas, comColuna };
}
