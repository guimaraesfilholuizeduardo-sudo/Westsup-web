// Paridade da aba 07 e do motor de ligação de nomes: as mesmas entradas no Python original e no JS.
// Uso: node testes/paridade/aba07.mjs "<caminho do WESTSUP.py>" [quantidade]
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import * as L from "../../js/nucleo/ligacao_de_nomes.js";
import { planejar_ids, chave_de_aprovacao } from "../../js/abas/aba07/logica.js";
import { comparar, splitext } from "../../js/nucleo/py.js";
import { EXTENSOES_IMAGEM } from "../../js/nucleo/fotos.js";

const aqui = dirname(fileURLToPath(import.meta.url));
const qtd = Number(process.argv[3] || 400);
let semente = Number(process.env.SEMENTE || 7);
const rnd = () => { semente = (semente * 1103515245 + 12345) % 2147483648; return semente / 2147483648; };
const escolher = (l) => l[Math.floor(rnd() * l.length)];
const inteiro = (a, b) => a + Math.floor(rnd() * (b - a + 1));

function ean13(base12) {
  let s = 0;
  [...base12].reverse().forEach((c, n) => { s += Number(c) * (n % 2 === 0 ? 3 : 1); });
  return base12 + ((10 - (s % 10)) % 10);
}
const REFS = ["28116", "28116 HNV.PR", "3064", "3064/100", "234", "AB-12", "TAPETE 45", "Sofá Ônix", "1500X", "77", "9", "SKU-0099",
  "7,89965E+12", "", "REF/7", "xx", "12345678", "a.b.c", "M10-B2"];
const EANS = Array.from({ length: 8 }, () => ean13(String(inteiro(100000000000, 999999999999))));
const IDS = () => escolher([...EANS, ...EANS.map((e) => e.slice(0, -1)), ...EANS.map((e) => "0" + e), "PROD-1", "PROD/2", "A:B", "", "7,9E+12", "555", ...EANS.map((e) => e.slice(0, -1) + ((Number(e.at(-1)) + 1) % 10))]);
const SEPS = [" ", "_", "-", ".", " - ", "", "__", " (", ") "];

function nomeFoto(refs, ids) {
  const partes = [];
  const n = inteiro(1, 4);
  for (let i = 0; i < n; i++) {
    const t = rnd();
    if (t < 0.4) partes.push(escolher(refs.filter(Boolean)) || "X");
    else if (t < 0.55) partes.push(escolher(ids.filter(Boolean)) || "Y");
    else if (t < 0.75) partes.push(String(inteiro(1, 120)));
    else partes.push(escolher(["Verso", "AZUL", "Dobra", "frente", "Café", "b2", "detalhe", "100"]));
  }
  let nome = partes.map((p, i) => (i ? escolher(SEPS) : "") + p).join("");
  if (rnd() < 0.25) nome += escolher(["(1)", " (2)", "(3) ", "(12)", "(1234)"]);
  nome = nome.replace(/[/\\:*?"<>|]/g, "_");
  return nome + escolher([".jpg", ".png", ".JPG", ".jpeg", ".webp", ".txt"]);
}

const casos = [];
const amostrasNome = ["28116 HNV.PR - 7899652980883(2)", "3064_100", "3064-1", "1 - 28116", "28116-AZUL", "Cópia de 234 (3)", "  (5)", "(7)", "abc٣(٣)", "ＡＢＣ１２", "x​Y", "é", "ß_ǅ"];
for (const b of amostrasNome) casos.push({ f: "__nome", args: [b] });
for (let i = 0; i < qtd; i++) casos.push({ f: "__nome", args: [nomeFoto(REFS, [IDS(), IDS()]).replace(/\.\w+$/, "")] });
for (const r of [...REFS, "7899652980838", "07899652980838", "ÁBC 12", "a", "12"]) casos.push({ f: "__ref", args: [r] });
for (const t of ["7,89965E+12", "7.89965e12", "1E5", "7,8E+", " 7,89E+12 ", "٣e٣", "12345"]) casos.push({ f: "parece_notacao_cientifica", args: [t] });
for (const e of [...EANS, "7899652980838", "7899652980830", "12345670", "036000291452", "00000000", "1234567", "abcdefgh", "٣٣٣٣٣٣٣٣"]) {
  casos.push({ f: "gtin_valido", args: [e] }, { f: "chave_gtin", args: [e] });
}
// planejar_ids com pastas de verdade
for (let c = 0; c < Math.ceil(qtd / 4); c++) {
  const nLinhas = inteiro(1, 7);
  const refs = Array.from({ length: nLinhas }, () => escolher(REFS));
  const ids = Array.from({ length: inteiro(nLinhas - 1, nLinhas + 1) }, IDS);
  const pastas = [];
  for (let p = 0; p < inteiro(1, 3); p++) {
    const arquivos = [];
    const usados = new Set();
    for (let k = 0; k < inteiro(0, 12); k++) {
      let rel = nomeFoto(refs, ids);
      if (rnd() < 0.15) rel = escolher(["sub", "Sub2"]) + "/" + rel;
      if (rnd() < 0.05) rel = "~westsup_" + rel;
      if (usados.has(rel.toLowerCase())) continue;
      usados.add(rel.toLowerCase());
      arquivos.push([rel, rnd() < 0.3 ? "igual" : "conteudo " + rel]);
    }
    pastas.push(arquivos);
  }
  casos.push({ f: "__planejar", args: [pastas, rnd() < 0.5, refs, ids, [inteiro(1, nLinhas), inteiro(1, nLinhas)]] });
}

// ---- equivalentes JS ----
function listarComoOPython(pastas, subpastas) {
  // os.scandir ordenado por nome.lower(); pasta encontrada na ordem entra recursivamente
  const fotos = [];
  pastas.forEach((arquivos, n) => {
    const arvore = { dirs: new Map(), files: [] };
    for (const [rel, conteudo] of arquivos) {
      const partes = rel.split("/");
      let no = arvore;
      for (const d of partes.slice(0, -1)) { if (!no.dirs.has(d)) no.dirs.set(d, { dirs: new Map(), files: [] }); no = no.dirs.get(d); }
      no.files.push([partes.at(-1), conteudo]);
    }
    const ler = (no, prefixo) => {
      const entradas = [...[...no.dirs].map(([d, sub]) => ({ nome: d, sub })), ...no.files.map(([f, c]) => ({ nome: f, c }))];
      entradas.sort((a, b) => comparar(a.nome.toLowerCase(), b.nome.toLowerCase()));
      for (const e of entradas) {
        if (e.sub) { if (subpastas) ler(e.sub, prefixo + e.nome + "/"); continue; }
        if (!EXTENSOES_IMAGEM.includes(splitext(e.nome)[1].toLowerCase()) || e.nome.startsWith("~westsup_")) continue;
        fotos.push([prefixo + e.nome, n, Buffer.byteLength(e.c), e.c]);
      }
    };
    ler(arvore, `p${n}/`);
  });
  return fotos;
}
const FUNCOES = {
  __nome: (b) => L.analisar_nome_de_foto(b),
  __ref: (r) => L.analisar_referencia(r),
  parece_notacao_cientifica: L.parece_notacao_cientifica,
  gtin_valido: L.gtin_valido,
  chave_gtin: L.chave_gtin,
  __planejar: async (pastas, subpastas, refs, ids, aprovar) => {
    const lista = listarComoOPython(pastas, subpastas);
    const conteudo = new Map(lista.map((f) => [f[0], f[3]]));
    const fotos = lista.map((f) => f.slice(0, 3));
    const resumo = async (c) => createHash("sha256").update(conteudo.get(c)).digest("hex");
    const r0 = await planejar_ids(fotos, refs, ids, new Set(), resumo);
    const chaves = new Set(r0.linhas.filter((l) => aprovar.includes(l.linha)).map(chave_de_aprovacao));
    const r = await planejar_ids(fotos, refs, ids, chaves, resumo);
    return { linhas: r.linhas, plano: r.plano, sobras: r.extras.sobras, avisos: r.extras.avisos };
  },
};

const pasta = mkdtempSync(join(tmpdir(), "paridade07_"));
writeFileSync(join(pasta, "casos.json"), JSON.stringify(casos));
const py = JSON.parse(execFileSync("python3", ["-I", join(aqui, "aba07_python.py"), process.argv[2], join(pasta, "casos.json")], { maxBuffer: 1 << 30, encoding: "utf-8" }));

const falhas = {}, conta = {};
for (let i = 0; i < casos.length; i++) {
  const c = casos[i];
  let js;
  try { js = { ok: await FUNCOES[c.f](...c.args) }; } catch (e) { js = { erro: /^(\w+Error)/.exec(e.message)?.[1] || e.name }; }
  conta[c.f] = (conta[c.f] || 0) + 1;
  if (JSON.stringify(py[i]) !== JSON.stringify(js)) (falhas[c.f] ||= []).push({ args: c.args, python: py[i], js });
}
let total = 0;
for (const [f, n] of Object.entries(conta)) { const nf = (falhas[f] || []).length; total += nf; console.log(`${nf ? "✗" : "✓"} ${f}: ${n - nf}/${n} iguais`); }
for (const [f, l] of Object.entries(falhas)) { console.log(`\n--- ${f} ---`); for (const x of l.slice(0, 2)) console.log(JSON.stringify(x).slice(0, 3000)); }
process.exit(total ? 1 : 0);
