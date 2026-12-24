// Paridade das abas 10 e 11 e da Bússola de SKUs: as mesmas entradas no Python original e no JS.
// Uso: node testes/paridade/aba10_11.mjs "<WESTSUP 1.21.py>" [quantidade]      (SEMENTE=n muda os casos)
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { ler_pedido, planejar_extracao, chave_de_aprovacao_extracao } from "../../js/abas/aba10/logica.js";
import { ler_finais, planejar_por_final, copiar_para_destino_por_final } from "../../js/abas/aba11/logica.js";
import { agrupar_vistas_bussola } from "../../js/abas/aba06/logica_vistas.js";
import { comparar } from "../../js/nucleo/py.js";
import { LeitorDeFotos } from "../../js/nucleo/leitor_de_fotos.js";

const aqui = dirname(fileURLToPath(import.meta.url));
const qtd = Number(process.argv[3] || 400);
let semente = Number(process.env.SEMENTE || 10);
const rnd = () => { semente = (semente * 1103515245 + 12345) % 2147483648; return semente / 2147483648; };
const inteiro = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const escolher = (l) => l[inteiro(0, l.length - 1)];
const vezes = (n, f) => Array.from({ length: n }, f);

const CODIGOS = ["28116", "28116 HNV.PR", "3064", "3064/100", "3064_100", "234", "AB-12", "TAPETE 45", "Sofá Ônix", "77", "9",
  "SKU-0099", "M10-B2", "23322", "123322", "23322A", "7899652980883", "7899652980838", "789965298083", "36000291452", "12345678"];
const FINS = ["", "", "_01", "_1", "_001", "_02", "_10", "_00", "_100", "_101", "_1-scaled", "_Verso", "_Dobra", " (2)", "_01 (2)", "_01(3)",
  "_01 - Copia", "_01 - Cópia (2)", "_02 copy", "-1", "-B2", "_01_02", " 7899652980883", "_01 7899652980838", " AZUL", "_٠١", "_01 "];
const EXT = [".jpg", ".jpg", ".jpg", ".png", ".JPG", ".webp", ".txt"];
const nomeFoto = (codigos) => ((rnd() < 0.1 ? escolher(["1 - ", "MESA_", "x", "5_"]) : "") + escolher(codigos) + escolher(FINS) + (rnd() < 0.15 ? escolher(FINS) : ""))
  .replace(/[/\\:*?"<>|]/g, "_") + escolher(EXT);
function sortearPastas(codigos, { sub = true } = {}) {
  const comuns = vezes(4, () => nomeFoto(codigos));       // nomes que se repetem entre as pastas
  return vezes(inteiro(1, 3), () => {
    const usados = new Set(), arquivos = [];
    for (let k = inteiro(0, 14); k > 0; k--) {
      let rel = rnd() < 0.3 ? escolher(comuns) : nomeFoto(codigos);
      if (sub && rnd() < 0.15) rel = escolher(["sub", "Sub2"]) + "/" + rel;
      if (rnd() < 0.03) rel = "~westsup_" + rel;
      if (usados.has(rel.toLowerCase())) continue;
      usados.add(rel.toLowerCase());
      arquivos.push([rel, rnd() < 0.5 ? escolher(["igual", "outro"]) : "conteudo " + rnd()]);
    }
    return arquivos;
  });
}
const sortearCodigos = () => vezes(inteiro(1, 5), () => escolher(CODIGOS));
const celula = (codigos) => escolher(codigos) + escolher(["", "", "", "_01", "_1", "_02", "_100", "_001", " _01", "_01.jpg", ".png", "_٠١", "_"]);

const casos = [];
for (const t of ["ABC123_01", "ABC123", "3064_100", "ABC123_02.jpg", " 7,89E+12 ", "", "___", "_01", "a_ _01", ".jpg", "x.jpg", "A\u200bB_1", "é_٣", "- . _02", "ABC__01", "A B  C_1", "1E5"]) casos.push({ f: "ler_pedido", args: [t] });
for (const t of ["_01", "_01, _02.jpg  _01", "01", "_A;_a\n-2", "", " , ;", ".jpg", "_01.jpg", "٣", "_1.png,_1", "(2)", "a+b", "\u00a0_05\u2003_06"]) casos.push({ f: "ler_finais", args: [t] });
for (let c = 0; c < qtd; c++) {
  const codigos = sortearCodigos();
  const linha = () => (rnd() < 0.05 ? escolher(["", " ", "7,8E+12", "--"]) : celula(codigos) + (rnd() < 0.2 ? "\t" + celula(codigos) : ""));
  casos.push({ f: "extrair", args: [sortearPastas(codigos), rnd() < 0.5, vezes(inteiro(1, 6), linha), [1, 3, 4]] });
  const texto = vezes(inteiro(1, 3), () => escolher(["_01", "_1", "_02", "01", "_Verso", "_100", "-1", "(2)", "_01.jpg", "_00", "_10", "AZUL", "_٠١", "PR"])).join(escolher([",", " ", "; "]));
  const pastas = sortearPastas(codigos);
  // o destino já tem algumas fotos com os mesmos nomes (iguais ou diferentes)
  const noDestino = new Map(pastas.flat().filter(() => rnd() < 0.3).map(([rel, t]) => [rel.split("/").at(-1), rnd() < 0.5 ? t : escolher(["igual", "x"])]));
  casos.push({ f: "por_final", args: [pastas, rnd() < 0.5, texto, rnd() < 0.5, [...noDestino]] });
  casos.push({ f: "bussola", args: [sortearPastas(codigos, { sub: false }), vezes(inteiro(1, 6), () => escolher([...codigos, "sku-0099", "23322_1", "xx"])), rnd() < 0.6] });
}

// ---- pastas de mentira no formato do navegador: assim o LeitorDeFotos também é conferido ----
function pastaFalsa(nome, arquivos) {
  const nova = () => { const filhos = new Map(); return { kind: "directory", filhos, async *entries() { yield* filhos; } }; };
  const raiz = nova();
  for (const [rel, conteudo] of arquivos) {
    const partes = rel.split("/");
    let no = raiz;
    for (const p of partes.slice(0, -1)) { if (!no.filhos.has(p)) no.filhos.set(p, nova()); no = no.filhos.get(p); }
    const arq = new File([conteudo], partes.at(-1));
    no.filhos.set(partes.at(-1), { kind: "file", getFile: async () => arq });
  }
  raiz.isSameEntry = async (o) => o === raiz;
  raiz.resolve = async () => null;
  return { nome, handle: raiz };
}
async function ler(pastas, subpastas) {
  const leitor = new LeitorDeFotos();
  const fotos = await leitor.listar(pastas.map((p, n) => pastaFalsa(`p${n}`, p)), subpastas);
  return { leitor, fotos, resumo: (c) => leitor.resumo(c) };
}
const FUNCOES = {
  ler_pedido,
  ler_finais: (t) => { const r = ler_finais(t); return [r.finais, r.avisos]; },
  async extrair(pastas, sub, celulas, aprovar) {
    const { fotos, resumo } = await ler(pastas, sub);
    const r0 = await planejar_extracao(fotos, celulas, new Set(), resumo);
    const chaves = new Set(r0.linhas.filter((l) => aprovar.includes(l.linha)).map(chave_de_aprovacao_extracao));
    const r = await planejar_extracao(fotos, celulas, chaves, resumo);
    for (const l of r.linhas) for (const p of l.pedidos) delete p.chave;
    return r;
  },
  async por_final(pastas, sub, texto, flexivel, noDestino) {
    const { fotos, resumo, leitor } = await ler(pastas, sub);
    const { finais, avisos } = ler_finais(texto);
    const p = await planejar_por_final(fotos, finais, flexivel, resumo);
    const itens = p.itens.map((a) => ({ ...a }));
    const destino = new Map(noDestino);
    const copia = await copiar_para_destino_por_final(p.itens, {
      ehOrigem: async () => false,
      ler: async (n) => (destino.has(n) ? { tamanho: Buffer.byteLength(destino.get(n)), resumo: async () => createHash("sha256").update(destino.get(n)).digest("hex") } : null),
      gravar: async (n, a) => { destino.set(n, await leitor.arquivos.get(a.caminho).arquivo.text()); },
    }, resumo);
    return { finais, itens, resumo: p.resumo, avisos: [...avisos, ...p.avisos], copia, depois: [...destino].sort((a, b) => comparar(a[0], b[0])) };
  },
  bussola: (pastas, skus, porNumero) => agrupar_vistas_bussola(pastas.map((p, n) => ({ caminho: `p${n}`, arquivos: p.map((a) => a[0]) })), skus, porNumero),
};

const pasta = mkdtempSync(join(tmpdir(), "paridade10_"));
writeFileSync(join(pasta, "casos.json"), JSON.stringify(casos));
const py = JSON.parse(execFileSync("python3", ["-I", join(aqui, "aba10_11_python.py"), process.argv[2], join(pasta, "casos.json")], { maxBuffer: 1 << 30, encoding: "utf-8" }));

/** Mesmo conteúdo, sem ligar para a ordem das chaves dos objetos. */
const canonico = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x));
const falhas = {}, conta = {}, vistos = {};
for (let i = 0; i < casos.length; i++) {
  const c = casos[i];
  let js;
  try { js = { ok: await FUNCOES[c.f](...c.args) }; } catch (e) { js = { erro: /^(\w+Error)/.exec(e.message)?.[1] || e.name, pilha: e.stack }; }
  conta[c.f] = (conta[c.f] || 0) + 1;
  if (canonico(py[i]) !== canonico(js)) (falhas[c.f] ||= []).push({ args: c.args, python: py[i], js });
  if (py[i].erro) vistos["(erro no Python)"] = (vistos["(erro no Python)"] || 0) + 1;
  for (const l of py[i].ok?.linhas || []) vistos[l.estado] = (vistos[l.estado] || 0) + 1;
  const o = py[i].ok || {};
  if (o.copia) { for (const k of ["copiadas", "ja_estavam"]) vistos[k] = (vistos[k] || 0) + o.copia[k]; vistos.com_2 = (vistos.com_2 || 0) + o.copia.renomeadas.length; }
  if (o.grupos) { vistos.grupos = (vistos.grupos || 0) + o.grupos.length; vistos.fora_da_bussola = (vistos.fora_da_bussola || 0) + o.fora.length; }
}
let total = 0;
for (const [f, n] of Object.entries(conta)) { const nf = (falhas[f] || []).length; total += nf; console.log(`${nf ? "✗" : "✓"} ${f}: ${n - nf}/${n} iguais`); }
console.log("situações cobertas:", JSON.stringify(vistos));
for (const [f, l] of Object.entries(falhas)) { console.log(`\n--- ${f} ---`); for (const x of l.slice(0, 2)) console.log(JSON.stringify(x).slice(0, 4000)); }
process.exit(total ? 1 : 0);
