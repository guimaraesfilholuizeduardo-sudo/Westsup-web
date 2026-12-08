// Teste de paridade: as mesmas entradas passam pelo WESTSUP em Python e pelo site em JS,
// e os resultados têm de ser IGUAIS.
// Uso: node testes/paridade/rodar.mjs "<caminho do WESTSUP.py>" [quantidade de casos aleatórios]
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { casosDasAbasDeTexto } from "./casos_texto.mjs";
import * as excel from "../../js/nucleo/excel.js";
import * as texto from "../../js/nucleo/texto.js";
import * as aba01 from "../../js/abas/aba01/logica.js";
import * as aba02 from "../../js/abas/aba02/logica.js";
import * as aba03 from "../../js/abas/aba03/logica.js";

const aqui = dirname(fileURLToPath(import.meta.url));
const westsup = process.argv[2];
const qtd = Number(process.argv[3] || 3000);
if (!westsup) { console.error("Informe o caminho do WESTSUP .py"); process.exit(2); }

const FUNCOES = { ...excel, ...texto, ...aba01, ...aba02, ...aba03 };
const casos = casosDasAbasDeTexto(qtd);

const pasta = mkdtempSync(join(tmpdir(), "paridade_"));
const arqCasos = join(pasta, "casos.json");
writeFileSync(arqCasos, JSON.stringify(casos));
const py = JSON.parse(execFileSync("python3", ["-I", join(aqui, "referencia_python.py"), westsup, arqCasos],
  { maxBuffer: 1 << 30, encoding: "utf-8" }));

const falhas = {};
const porFuncao = {};
casos.forEach((caso, i) => {
  if (caso.modo_colar) excel.definirModoColar(caso.modo_colar);
  let js;
  try { js = { ok: FUNCOES[caso.f](...caso.args) }; } catch (e) { js = { erro: String(e) }; }
  porFuncao[caso.f] = (porFuncao[caso.f] || 0) + 1;
  const a = JSON.stringify(py[i]), b = JSON.stringify(js);
  if (a !== b) (falhas[caso.f] ||= []).push({ args: caso.args, python: py[i], js });
});

let total = 0;
for (const [f, n] of Object.entries(porFuncao)) {
  const nf = (falhas[f] || []).length;
  total += nf;
  console.log(`${nf ? "✗" : "✓"} ${f}: ${n - nf}/${n} iguais`);
}
for (const [f, lista] of Object.entries(falhas)) {
  console.log(`\n--- ${f}: primeiras diferenças ---`);
  for (const x of lista.slice(0, 3)) console.log(JSON.stringify(x));
}
process.exit(total ? 1 : 0);
