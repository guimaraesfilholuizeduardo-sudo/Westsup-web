// Casos de teste da aba 08 (datas, somas das tabelas e tarefas do diário).
function gerador(semente) {
  let s = semente >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function casosAba08(qtd) {
  const r = gerador(8);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const data = () => new Date(Date.UTC(2018 + Math.floor(r() * 12), 0, 1) + Math.floor(r() * 366) * 86400000).toISOString().slice(0, 10);
  const casos = [];
  const add = (f, args) => casos.push({ f, args });
  for (const iso of ["2020-12-31", "2021-01-01", "2021-01-03", "2021-01-04", "2024-12-30", "2026-12-28", "2027-01-01", "2015-12-31"]) {
    add("__numero_semana", [iso]); add("__texto_semana", [iso]);
  }
  for (let k = 0; k < Math.ceil(qtd / 4); k++) {
    const base = data();
    const lanc = Array.from({ length: Math.floor(r() * 25) }, () => ({
      data: r() < 0.6 ? new Date(Date.UTC(+base.slice(0, 4), +base.slice(5, 7) - 1, +base.slice(8, 10)) + Math.floor(r() * 21 - 10) * 86400000).toISOString().slice(0, 10) : data(),
      ficha: pick(["F1", "f1", " F2 ", "", "ABC", "abc "]), categoria: pick(["Sofás", "sofás", "Mesas", "Cadeiras", "Ábaco", "zeta"]),
      skus: 1 + Math.floor(r() * 50),
    }));
    add("__numero_semana", [base]); add("__texto_semana", [base]); add("__dias_uteis", [base]);
    add("__tabela_semana", [lanc, base]); add("__resumo_semanas", [lanc]); add("__resumo_categorias", [lanc]); add("__somar", [lanc]);
    const texto = Array.from({ length: Math.floor(r() * 6) }, () => pick(["☐ tarefa", "  ☐  outra ", "☑ feita", "nota", "", "☐", "x ☐ y"])).join(pick(["\n", "\r\n", " "]));
    add("tarefas_pendentes_texto", [texto]);
    add("pendencias_do_diario", [{ [base]: { segmentos: [[texto, []], ["\n☐ mais", ["b"]]] }, "2020-01-01": { segmentos: [] } }]);
  }
  return casos;
}
