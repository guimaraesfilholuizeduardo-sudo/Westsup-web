// Confere o fundo branco preciso em JS (js/abas/aba06/fundo_preciso.js) com o Python (aba06_fundo_python.py).
// Uso: node testes/paridade/aba06_fundo.mjs <pasta> [só este caso]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { detectar, aplicar, ALEM_DO_PYTHON } from "../../js/abas/aba06/fundo_preciso.js";

ALEM_DO_PYTHON.vaos = false;   // aqui só o que o Python também faz
const pasta = process.argv[2];
const so = process.argv[3];
const casos = JSON.parse(readFileSync(join(pasta, "casos.json"), "utf8"));
const ler = (n) => new Uint8Array(readFileSync(join(pasta, n)));
let iguais = 0, total = 0, pxDif = 0, pxTot = 0, aIguais = 0;
const t0 = Date.now();
for (const c of casos) {
  if (so && c.arq !== so) continue;
  total++;
  const img = { largura: c.w, altura: c.h, canais: 3, px: ler(c.arq + ".rgb") };
  const t = Date.now();
  const r = detectar(img, c.sens, c.vaos);
  const ms = Date.now() - t;
  const esp = ler(c.arq + "_m.bin");
  let dif = 0;
  for (let i = 0; i < esp.length; i++) if (esp[i] !== r.mascara.px[i]) dif++;
  const mesmoStatus = r.status === c.status && r.motivo === c.motivo && r.sens_usada === c.sens_usada &&
    JSON.stringify([...r.codigos].sort()) === JSON.stringify(c.codigos) && JSON.stringify(r.cor) === JSON.stringify(c.cor_fundo);
  pxDif += dif; pxTot += esp.length;
  // aplicar com a MÁSCARA DO PYTHON (para conferir o acabamento separado da análise)
  const g = { largura: c.gw, altura: c.gh, canais: 3, px: ler(c.arq + "_g.rgb") };
  const [saida, alfa] = aplicar(g, { largura: c.w, altura: c.h, canais: 1, px: esp }, c.cor);
  const sa = ler(c.arq + "_a.rgb"), aa = ler(c.arq + "_aa.bin");
  let ds = 0, da = 0, maxS = 0;
  for (let i = 0; i < sa.length; i++) if (sa[i] !== saida.px[i]) { ds++; maxS = Math.max(maxS, Math.abs(sa[i] - saida.px[i])); }
  for (let i = 0; i < aa.length; i++) if (aa[i] !== alfa.px[i]) da++;
  if (!dif && mesmoStatus) iguais++;
  if (!ds && !da) aIguais++;
  console.log(`${c.arq} ${c.w}x${c.h} sens ${c.sens}${c.vaos ? " vãos" : ""}: máscara ${dif ? `✗ ${dif} px (${(100 * dif / esp.length).toFixed(3)}%)` : "✓"}` +
    `${mesmoStatus ? "" : ` ✗ status py=${c.status}/${c.motivo}/${c.sens_usada} js=${r.status}/${r.motivo}/${r.sens_usada}`}` +
    ` | aplicar ${ds || da ? `✗ ${ds} valores (máx ${maxS}), alfa ${da}` : "✓"} (${ms} ms)`);
}
console.log(`\nmáscaras idênticas: ${iguais}/${total}; pixels diferentes ${pxDif}/${pxTot} (${(100 * pxDif / Math.max(1, pxTot)).toFixed(4)}%)`);
console.log(`aplicar idêntico: ${aIguais}/${total}; tempo ${((Date.now() - t0) / 1000).toFixed(1)} s`);
process.exitCode = iguais === total && aIguais === total ? 0 : 1;
