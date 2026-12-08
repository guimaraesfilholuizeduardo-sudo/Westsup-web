// Teste de paridade: as mesmas entradas passam pelo WESTSUP em Python e pelo site em JS,
// e os resultados têm de ser IGUAIS.
// Uso: node testes/paridade/rodar.mjs "<caminho do WESTSUP.py>" [quantidade de casos aleatórios]
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { casosDasAbasDeTexto } from "./casos_texto.mjs";
import { casosDeFotos } from "./casos_fotos.mjs";
import * as excel from "../../js/nucleo/excel.js";
import * as texto from "../../js/nucleo/texto.js";
import * as aba01 from "../../js/abas/aba01/logica.js";
import * as aba02 from "../../js/abas/aba02/logica.js";
import * as aba03 from "../../js/abas/aba03/logica.js";
import * as fotos from "../../js/nucleo/fotos.js";
import * as aba04 from "../../js/abas/aba04/logica.js";
import * as aba05 from "../../js/abas/aba05/logica.js";
import { casosAba05 } from "./casos_aba05.mjs";
import * as aba08 from "../../js/abas/aba08/logica.js";
import { casosAba08 } from "./casos_aba08.mjs";

const aqui = dirname(fileURLToPath(import.meta.url));
const westsup = process.argv[2];
const qtd = Number(process.argv[3] || 3000);
if (!westsup) { console.error("Informe o caminho do WESTSUP .py"); process.exit(2); }

const FUNCOES = { ...excel, ...texto, ...aba01, ...aba02, ...aba03, ...fotos, ...aba04, ...aba05,
  // equivalentes JS dos ganchos de teste do Python
  __indexar: (pastas) => {
    const entradas = pastas.flatMap((nomes, n) => nomes.map((nome) => ({ n_pasta: n, nome, caminho: `p${n}/${nome}` })));
    const indice = fotos.indexar_entradas(entradas);
    return Object.fromEntries([...indice.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)));
  },
  __assimilar: (itens, descs, vals) => {
    const m = new Map(itens);
    const resumo = aba05.assimilar_informacoes(m, descs, vals);
    return [resumo, [...m.entries()]];
  },
  __buscar: (itens, linhas) => aba05.buscar_informacoes(new Map(itens), linhas),
  __numero_semana: aba08.numero_semana,
  __texto_semana: aba08.texto_semana,
  __dias_uteis: aba08.dias_uteis_da_semana,
  __tabela_semana: aba08.tabela_semana,
  __resumo_semanas: aba08.resumo_semanas,
  __resumo_categorias: aba08.resumo_categorias,
  __somar: aba08.somar,
  tarefas_pendentes_texto: aba08.tarefas_pendentes_texto,
  pendencias_do_diario: aba08.pendencias_do_diario,
  __ordenar_natural: (nomes) => [...nomes].sort(fotos.compararNatural),
};
const casos = [...casosDasAbasDeTexto(qtd), ...casosDeFotos(qtd), ...casosAba05(qtd), ...casosAba08(qtd)];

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
  try { js = { ok: FUNCOES[caso.f](...caso.args) }; } catch (e) { js = { erro: /^(\w+Error)/.exec(e.message)?.[1] || e.name }; }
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
