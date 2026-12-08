// Compara a Conferência automática (logica_cores.js + abrir_miniatura) com o Python.
// Uso: python3 testes/paridade/aba06_cores_python.py "<WESTSUP.py>" /tmp/jc && node testes/paridade/aba06_cores.mjs /tmp/jc
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { abrir_miniatura } from "../../js/nucleo/miniatura.js";
import { analisar_cores, avaliar_cor, familias_da_planilha } from "../../js/abas/aba06/logica_cores.js";

const pasta = process.argv[2] || "/tmp/jc";
const ref = JSON.parse(readFileSync(join(pasta, "cores.json"), "utf8"));
let ok = 0, ruins = 0;
const igual = (rot, a, b) => {
  const x = JSON.stringify(a), y = JSON.stringify(b);
  if (x === y) ok++; else { ruins++; console.log("✗", rot, "\n   js:", x, "\n   py:", y); }
};
for (const [t, esperado] of Object.entries(ref.planilha)) {
  const [f, m] = familias_da_planilha(t);
  igual(`planilha "${t}"`, [[...f].sort(), m], esperado);
}
const analises = {};
for (const [nome, r] of Object.entries(ref.fotos)) {
  const mini = await abrir_miniatura(new Uint8Array(readFileSync(join(pasta, nome))));
  const a = analisar_cores(mini);
  analises[nome] = a;
  igual(`${nome} tamanho`, [mini.largura, mini.altura], r.tam);
  igual(`${nome} análise`, { fundo: a.fundo, cores: a.cores.map((c) => ({ nome: c.nome, familia: c.familia, pct: c.pct, rgb: c.rgb })) }, r.analise);
}
for (const [nome, t, esperado] of ref.avaliar) igual(`avaliar ${nome} "${t}"`, avaliar_cor(t, analises[nome]), esperado);
console.log(`${ok} iguais, ${ruins} diferentes`);
process.exit(ruins ? 1 : 0);
