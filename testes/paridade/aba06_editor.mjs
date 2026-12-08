// Confere as ferramentas do editor "Conferir fundo branco" (desenho do Pillow, varinha e contornar) com o
// Python (aba06_editor_python.py).
// Uso: node testes/paridade/aba06_editor.mjs <pasta>
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { poligono, linha, elipse } from "../../js/nucleo/desenho.js";
import { varinha, recortar } from "../../js/abas/aba06/fundo_preciso.js";
import { rint } from "../../js/nucleo/cv.js";

const pasta = process.argv[2];
const ler = (n) => new Uint8Array(readFileSync(join(pasta, n)));
const novo = (w, h, v = 0) => ({ largura: w, altura: h, canais: 1, px: new Uint8Array(w * h).fill(v) });
const difs = (a, b) => { let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++; return d; };

// desenho
const casos = JSON.parse(readFileSync(join(pasta, "desenho.json"), "utf8"));
const blob = ler("desenho.bin");
const porTipo = {};
let falhas = 0;
for (const c of casos) {
  const esp = blob.subarray(c.ini, c.ini + c.w * c.h);
  let im;
  if (c.tipo === "poligono") im = poligono(novo(c.w, c.h), c.pts, 255);
  else if (c.tipo === "linha") im = linha(novo(c.w, c.h), c.xy, 255, c.largura);
  else if (c.tipo === "elipse") im = elipse(novo(c.w, c.h), c.xy, 255);
  else {
    im = novo(c.w, c.h, c.fundo);
    for (const tr of c.tracos) {
      let [ux, uy] = tr.ini;
      for (const [mx, my] of tr.pts) {
        if (ux !== mx || uy !== my) linha(im, [ux, uy, mx, my], tr.tinta, Math.max(1, rint(tr.raio * 2)));
        elipse(im, [mx - tr.raio, my - tr.raio, mx + tr.raio, my + tr.raio], tr.tinta);
        ux = mx; uy = my;
      }
    }
  }
  const d = difs(im.px, esp);
  porTipo[c.tipo] ??= [0, 0];
  porTipo[c.tipo][1]++;
  if (!d) porTipo[c.tipo][0]++;
  else if (falhas++ < 8) console.log("✗", c.tipo, c.w + "x" + c.h, d, "px", JSON.stringify(c).slice(0, 300));
}
for (const [t, [ok, n]] of Object.entries(porTipo)) console.log(`${t}: ${ok}/${n} idênticos`);

// fotos
let vOk = 0, vN = 0, rOk = 0, rN = 0;
const fotos = existsSync(join(pasta, "fotos.json")) ? JSON.parse(readFileSync(join(pasta, "fotos.json"), "utf8")) : [];
for (const f of fotos) {
  const img = { largura: f.w, altura: f.h, canais: 3, px: ler(f.arq + ".rgb") };
  f.varinha.forEach((v, j) => {
    const m = varinha(img, v.x, v.y, v.sens), d = difs(m.px, ler(`${f.arq}_v${j}.bin`));
    vN++; if (!d) vOk++; else console.log(`✗ ${f.arq} varinha ${j} sens ${v.sens}: ${d} px`);
  });
  f.recortar.forEach((r, j) => {
    const t = Date.now();
    const [m, aviso] = recortar(img, r.pts, r.sens), d = difs(m.px, ler(`${f.arq}_r${j}.bin`));
    rN++;
    if (!d && aviso === r.aviso) rOk++;
    else console.log(`✗ ${f.arq} contornar ${j}: ${d} px, aviso js="${aviso}" py="${r.aviso}"`);
    if (j === 0) console.log(`${f.arq} contornar ${Date.now() - t} ms`);
  });
}
console.log(`varinha: ${vOk}/${vN} idênticas; contornar: ${rOk}/${rN} idênticos`);
const tudo = Object.values(porTipo).every(([ok, n]) => ok === n) && vOk === vN && rOk === rN;
process.exitCode = tudo ? 0 : 1;
