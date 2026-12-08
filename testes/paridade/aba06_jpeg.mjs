// Compara o leitor de JPEG (jpeg.js) e abrir_miniatura (miniatura.js) com o Pillow.
// Uso: python3 testes/paridade/aba06_jpeg_python.py /tmp/jt && node testes/paridade/aba06_jpeg.mjs /tmp/jt
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { decodificarJpeg } from "../../js/nucleo/jpeg.js";
import { abrir_miniatura } from "../../js/nucleo/miniatura.js";

const pasta = process.argv[2] || "/tmp/jt";
const casos = JSON.parse(readFileSync(join(pasta, "casos.json"), "utf8"));
let ok = 0, ruins = 0;
function comparar(rotulo, a, b) {
  if (a.length !== b.length) { console.log("✗", rotulo, "tamanho", a.length, b.length); ruins++; return; }
  let dif = 0, max = 0, pri = -1;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { dif++; max = Math.max(max, Math.abs(a[i] - b[i])); if (pri < 0) pri = i; }
  if (dif) { console.log("✗", rotulo, `${dif} bytes diferentes (máx ${max}), 1º em ${pri}`); ruins++; } else ok++;
}
for (const [nome, r] of Object.entries(casos)) {
  const dados = new Uint8Array(readFileSync(join(pasta, nome)));
  for (const s of [1, 2, 4, 8]) {
    if (!r[`d${s}`]) continue;
    const [w, h] = r[`d${s}`];
    const esperado = readFileSync(join(pasta, `${nome}.d${s}.raw`));
    try {
      const j = decodificarJpeg(dados, s);
      if (j.largura !== w || j.altura !== h) { console.log("✗", nome, s, "dimensões", j.largura, j.altura, w, h); ruins++; continue; }
      comparar(`${nome} 1/${s}`, j.px, esperado);
    } catch (e) { console.log("✗", nome, s, e.message); ruins++; }
  }
  try {
    const m = await abrir_miniatura(dados);
    const [w, h] = r.mini;
    if (m.largura !== w || m.altura !== h) { console.log("✗", nome, "mini dimensões", m.largura, m.altura, w, h); ruins++; continue; }
    comparar(`${nome} miniatura`, m.px, readFileSync(join(pasta, `${nome}.mini.raw`)));
  } catch (e) { console.log("✗", nome, "mini", e.stack); ruins++; }
}
console.log(`${ok} iguais, ${ruins} diferentes`);
process.exit(ruins ? 1 : 0);
