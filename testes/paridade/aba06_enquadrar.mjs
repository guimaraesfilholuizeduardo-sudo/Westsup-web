// Compara o Enquadrar (logica_enquadrar.js) com o programa: pixels do quadro iguais, nome do arquivo igual e
// JPG idêntico byte a byte. PNG/TIFF são gravados em <pasta>/js para o Python conferir os pixels e o ICC.
// Uso: python3 -I testes/paridade/aba06_enquadrar_python.py "<WESTSUP.py>" /tmp/enq
//      node testes/paridade/aba06_enquadrar.mjs /tmp/enq
//      python3 -I testes/paridade/aba06_enquadrar_python.py --conferir /tmp/enq
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { enquadrar_no_fundo, salvar_enquadrada, cor_rgb } from "../../js/abas/aba06/logica_enquadrar.js";
const pasta = process.argv[2] || "/tmp/enq";
let ok = 0, ruins = 0;
for (const c of JSON.parse(readFileSync(join(pasta, "casos.json"), "utf8"))) {
  const dados = new Uint8Array(readFileSync(join(pasta, "entrada", c.arq)));
  const { quadro, icc } = await enquadrar_no_fundo(dados, c.largura, c.altura, c.pct_largura, c.pct_altura, cor_rgb(c.fundo), c.cortar);
  const raw = new Uint8Array(readFileSync(join(pasta, c.arq + ".raw")));
  const erros = [];
  if (raw.length !== quadro.px.length || raw.some((v, i) => v !== quadro.px[i])) erros.push("pixels do quadro");
  const { nome, dados: saida } = await salvar_enquadrada(quadro, c.arq, c.formato, c.qualidade, icc);
  if (nome !== c.saida) erros.push(`nome ${nome} != ${c.saida}`);
  writeFileSync(join(pasta, "js", nome), saida);
  if (/\.(jpe?g|jfif)$/i.test(nome)) {
    const py = new Uint8Array(readFileSync(join(pasta, "py", c.saida)));
    if (py.length !== saida.length || py.some((v, i) => v !== saida[i])) erros.push("bytes do JPG");
  }
  if (erros.length) { ruins++; console.log("✗", c.arq, erros.join(", "), JSON.stringify(c)); } else ok++;
}
console.log(`${ok} iguais, ${ruins} diferentes`);
process.exit(ruins ? 1 : 0);
