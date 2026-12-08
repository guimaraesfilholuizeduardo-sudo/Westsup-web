// Compara o "Renomeando vistas" (logica_vistas.js) com o Python.
// Uso: python3 -I testes/paridade/aba06_vistas_python.py "<WESTSUP.py>" /tmp/jv && node testes/paridade/aba06_vistas.mjs /tmp/jv
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { splitext } from "../../js/nucleo/py.js";
import {
  agrupar_vistas_pastas, numero_original_da_foto, nomes_finais_vistas, planejar_renomeio, fotos_antigas_no_destino,
  aplicar_ordem, questoes, validas, abas_relatorio_vistas, basename, dirname,
} from "../../js/abas/aba06/logica_vistas.js";

const casos = JSON.parse(readFileSync(join(process.argv[2] || "/tmp/jv", "vistas.json"), "utf8"));
let ok = 0, ruins = 0;
const igual = (rot, a, b) => {
  const x = JSON.stringify(a), y = JSON.stringify(b);
  if (x === y) ok++; else { ruins++; console.log("✗", rot, "\n   js:", x.slice(0, 900), "\n   py:", y.slice(0, 900)); }
};
const valor = (c) => (c && typeof c === "object" && "v" in c ? c.v : c);

casos.forEach((r, k) => {
  const pastas = r.pastas.map((p, n) => ({ caminho: p, arquivos: r.arquivos[n] }));
  for (const por of [true, false]) igual(`${k} agrupar ${por}`, agrupar_vistas_pastas(pastas, r.hifen, por), r[`agrupar_${por ? "True" : "False"}`]);
  for (const [f, n] of Object.entries(r.numeros)) igual(`${k} número ${f}`, numero_original_da_foto(splitext(f)[0], r.hifen), n);
  igual(`${k} finais`, r.grupos.map((g) => nomes_finais_vistas(g.ref, g.fotos, r.manter, r.hifen)), r.finais);

  const grupos = r.grupos.map((g) => ({ ...g, ignoradas: new Set(g.ignoradas), destinos: new Map() }));
  const ordenados = aplicar_ordem(grupos, r.ordem);
  igual(`${k} ordem`, ordenados.map((g) => ({ ref: g.ref, fantasma: !!g.fantasma, fora: !!g.fora_lista, questoes: questoes(g) })), r.ordenados);

  const nomePasta = (c) => dirname(c);
  const abas = abas_relatorio_vistas(r.pastas, ordenados, nomePasta, "DESTINO", "x");
  const rel = Object.fromEntries(abas.map((a) => [a.nome, a.linhas.map((l) => l.map(valor).map((v) => (v === "" ? null : v)))]));
  rel.Resumo = rel.Resumo.filter((l) => l[0] !== "Gerado em").map((l) => (l.length === 1 ? [l[0], null] : l));
  const py = r.relatorio;
  py.Resumo = py.Resumo.map((l) => l.map((v) => (typeof v === "string" && v.startsWith("/tmp/") ? v.slice(v.lastIndexOf("/") + 1) : v)));
  for (const nome of Object.keys(py)) igual(`${k} relatório ${nome}`, rel[nome], py[nome]);

  const validos = ordenados.filter((g) => !g.ignorar && !g.fantasma && validas(g).length).map((g) => [g.ref, validas(g)]);
  igual(`${k} grupos a renomear`, validos, r.renomear.grupos);
  const existentes = new Map(r.pastas.map((p, n) => [p, new Set(r.arquivos[n].map((a) => a.toLowerCase()))]));
  const { plano, avisos } = planejar_renomeio(validos, existentes, r.manter, r.hifen);
  const depois = r.pastas.map((p, n) => {
    const s = new Set(r.arquivos[n]);
    for (const [o] of plano) if (dirname(o) === p) s.delete(basename(o));
    for (const [, a] of plano) if (dirname(a) === p) s.add(basename(a));
    return [...s].sort();
  });
  igual(`${k} renomear`, { feitos: plano.length, avisos: avisos.map((a) => a.replace(/ em (\S+)\. Essa/, " em $1. Essa")), depois },
    { feitos: r.renomear.feitos, avisos: r.renomear.avisos, depois: r.renomear.depois });
  igual(`${k} antigas`, fotos_antigas_no_destino(r.refs_destino, r.destino, r.extras_destino), r.antigas);
});
console.log(`${ok} iguais, ${ruins} diferentes`);
process.exit(ruins ? 1 : 0);
