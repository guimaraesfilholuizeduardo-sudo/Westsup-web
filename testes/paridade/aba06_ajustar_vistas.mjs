// Compara o "Ajustando vistas" (logica_ajustar_vistas.js) com o programa: cor da borda, caixa do produto,
// janela de corte, posição e pixels da foto pronta.
// Uso: python3 -I testes/paridade/aba06_ajustar_vistas_python.py "<WESTSUP.py>" /tmp/av && node testes/paridade/aba06_ajustar_vistas.mjs /tmp/av
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ajustar_vista, cor_da_borda } from "../../js/abas/aba06/logica_ajustar_vistas.js";
import { abrirComoPillow } from "../../js/nucleo/miniatura.js";
const pasta = process.argv[2] || "/tmp/av";
let ok = 0, ruins = 0;
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
for (const c of JSON.parse(readFileSync(join(pasta, "casos.json"), "utf8"))) {
  const img = await abrirComoPillow(new Uint8Array(readFileSync(join(pasta, "entrada", c.arq))));
  const { pronta, info } = ajustar_vista(img, c.largura, c.altura, c.zoom, c.posicao, c.tolerancia, { ...c.ajuste });
  const raw = new Uint8Array(readFileSync(join(pasta, c.arq + ".raw")));
  const erros = [];
  if (!igual(cor_da_borda(img), c.borda)) erros.push(`borda ${cor_da_borda(img)} != ${c.borda}`);
  if (!igual(info.caixa, c.caixa)) erros.push(`caixa ${info.caixa} != ${c.caixa}`);
  if (!igual(info.janela, c.janela)) erros.push(`janela ${info.janela} != ${c.janela}`);
  if (info.px !== c.px || info.py !== c.py) erros.push(`posição ${info.px},${info.py} != ${c.px},${c.py}`);
  if (info.pode_x !== c.pode_x || info.pode_y !== c.pode_y) erros.push("pode_x/pode_y");
  if (raw.length !== pronta.px.length || raw.some((v, i) => v !== pronta.px[i])) erros.push("pixels");
  if (erros.length) { ruins++; console.log("✗", c.arq, erros.join("; ")); } else ok++;
}
console.log(`${ok} iguais, ${ruins} diferentes`);
process.exit(ruins ? 1 : 0);
