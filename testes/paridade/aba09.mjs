// Paridade da aba 09: o Python gera um acervo de imagens (Pillow) e roda as funções originais; aqui o JS
// faz o mesmo e os resultados têm de ser IGUAIS (o enchimento usa 0xAB nos dois lados).
// Uso: node testes/paridade/aba09.mjs "<caminho do WESTSUP.py>"
import { execFileSync } from "node:child_process";
import { readFileSync, mkdtempSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import * as L from "../../js/abas/aba09/logica.js";

const aqui = dirname(fileURLToPath(import.meta.url));
const pasta = mkdtempSync(join(tmpdir(), "acervo09_"));
const py = JSON.parse(execFileSync("python3", ["-I", join(aqui, "aba09_python.py"), process.argv[2], pasta], { maxBuffer: 1 << 30, encoding: "utf-8" }));
export const ACERVO = pasta;

const falhas = {};
const conta = {};
const comparar = (grupo, ctx, a, b) => {
  conta[grupo] = (conta[grupo] || 0) + 1;
  if (JSON.stringify(a) !== JSON.stringify(b)) (falhas[grupo] ||= []).push({ ctx, python: a, js: b });
};

const dados = Object.fromEntries(py.arquivos.map((n) => [n, new Uint8Array(readFileSync(join(pasta, n)))]));
for (const n of py.arquivos) {
  comparar("ler_info", n, py.info[n], L.ler_info(dados[n]));
  const p = py.pillow[n];
  if (p) {
    let r;
    try { r = L.identificar(dados[n]); } catch { r = null; }
    const sha = (x) => (x ? createHash("sha256").update(x).digest("hex") : null);
    comparar("quadros", n, p.quadros, r?.quadros);
    comparar("modo", n, p.modo, r?.modo);
    comparar("dpi", n, p.dpi, r?.dpi ?? null);
    comparar("exif", n, p.exif, sha(r?.exif));
    if (!r?.iccZ) comparar("icc", n, p.icc, sha(r?.icc));
  }
}
const AB = (q) => new Uint8Array(Math.max(0, q)).fill(0xab);
for (const c of py.engordar) {
  let res;
  try {
    const r = L.engordar_bytes(dados[c.nome], c.fmt, c.minimo, c.larg, c.alt, c.alfa, AB);
    res = { tam: r.length, sha: createHash("sha256").update(r).digest("hex") };
  } catch (e) { res = { erro: /^(\w+Error)/.exec(e.message)?.[1] || e.name }; }
  comparar("engordar_bytes", `${c.nome} ${c.fmt} ${c.minimo}`, c.res, res);
}
for (const [t, s] of py.textos.texto_kb) comparar("texto_kb", t, s, L.texto_kb(t));
for (const [e, m] of py.textos.minimo) comparar("minimo_bytes", e, m, L.minimo_bytes(e));

let total = 0;
for (const [g, n] of Object.entries(conta)) {
  const nf = (falhas[g] || []).length;
  total += nf;
  console.log(`${nf ? "✗" : "✓"} ${g}: ${n - nf}/${n} iguais`);
}
for (const [g, lista] of Object.entries(falhas)) {
  console.log(`\n--- ${g} ---`);
  for (const x of lista.slice(0, 6)) console.log(JSON.stringify(x));
}
console.log(`acervo em ${pasta}`);
process.exit(total ? 1 : 0);
