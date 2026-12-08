// Compara o gravador de JPEG (jpeg_encoder.js) com o Pillow, byte a byte.
// Uso: python3 -I testes/paridade/jpeg_encoder_python.py /tmp/je && node testes/paridade/jpeg_encoder.mjs /tmp/je
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { codificarJpeg } from "../../js/nucleo/jpeg_encoder.js";
const pasta = process.argv[2] || "/tmp/je";
let ok = 0, ruins = 0;
for (const c of JSON.parse(readFileSync(join(pasta, "casos.json"), "utf8"))) {
  const px = new Uint8Array(readFileSync(join(pasta, c.nome + ".raw")));
  const icc = c.icc ? new Uint8Array(readFileSync(join(pasta, c.nome + ".icc"))) : null;
  const js = codificarJpeg({ largura: c.w, altura: c.h, canais: c.canais, px }, { qualidade: c.q, icc });
  const py = new Uint8Array(readFileSync(join(pasta, c.nome + ".jpg")));
  let i = 0;
  while (i < js.length && i < py.length && js[i] === py[i]) i++;
  if (i === js.length && i === py.length) ok++;
  else { ruins++; console.log("✗", c, `difere no byte ${i} (js ${js.length}, py ${py.length})`); }
}
console.log(`${ok} iguais, ${ruins} diferentes`);
process.exit(ruins ? 1 : 0);
