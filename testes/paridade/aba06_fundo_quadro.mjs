// Confere o caminho completo do fundo branco (logica_fundo_branco.js) com o Python (aba06_fundo_quadro_python.py).
// Uso: node testes/paridade/aba06_fundo_quadro.mjs <pasta>
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { analisar_fundo_arquivo, enquadrar_com_fundo_branco, desenhar_selecao, BRANCO } from "../../js/abas/aba06/logica_fundo_branco.js";
import { abrirComoPillow } from "../../js/nucleo/miniatura.js";
import { miniatura } from "../../js/nucleo/pillow.js";

const pasta = process.argv[2];
const casos = JSON.parse(readFileSync(join(pasta, "casos.json"), "utf8"));
const ler = (n) => new Uint8Array(readFileSync(join(pasta, n)));
const conta = (a, b) => { if (a.length !== b.length) return `tamanho ${a.length} != ${b.length}`; let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++; return d; };
let ok = 0;
for (const c of casos) {
  const dados = ler(c.arq);
  const t = Date.now();
  const r = await analisar_fundo_arquivo(dados, c.sens, c.vaos);
  const dm = conta(ler(c.n + "_m.bin"), r.mascara.px);
  const img = await abrirComoPillow(dados, null, BRANCO);
  const { cfg } = c;
  const quadro = enquadrar_com_fundo_branco(img, r.mascara, cfg.largura, cfg.altura, cfg.pct_largura, cfg.pct_altura, cfg.fundo, cfg.cortar_bordas);
  const dq = conta(ler(c.n + "_q.rgb"), quadro.px);
  // a seleção desenhada usa a miniatura do Python (o thumbnail LANCZOS já é conferido em outros testes)
  const mini = miniatura(img, [420, 380], "lanczos");
  const ds = conta(ler(c.n + "_s.rgb"), desenhar_selecao(mini, r.mascara).px);
  const tudo = dm === 0 && dq === 0 && ds === 0 && r.status === c.status;
  if (tudo) ok++;
  console.log(`${c.arq}: seleção ${dm === 0 ? "✓" : "✗ " + dm} · status ${r.status === c.status ? "✓" : `✗ ${r.status} != ${c.status}`}` +
    ` · quadro ${dq === 0 ? "✓" : "✗ " + dq} · desenho ${ds === 0 ? "✓" : "✗ " + ds} (${Date.now() - t} ms)`);
}
console.log(`\n${ok}/${casos.length} idênticos`);
process.exitCode = ok === casos.length ? 0 : 1;
