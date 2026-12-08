// Converte cada imagem do acervo da paridade (gerado pelo Pillow) para cada formato, no Chrome,
// e grava o resultado para o Python conferir os pixels (aba09_pixels.py).
// Uso: node testes/navegador/aba09_conversao.mjs <pasta do acervo> <pasta de saída>
import { abrirSite } from "./comum.mjs";
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const [acervo, saida] = process.argv.slice(2);
mkdirSync(saida, { recursive: true });
const { pg, erros, fechar } = await abrirSite();
const resultados = {};
for (const nome of readdirSync(acervo).sort()) {
  const b64 = readFileSync(join(acervo, nome)).toString("base64");
  const r = await pg.evaluate(async ([b64]) => {
    const m = await import("/js/abas/aba09/imagens.js");
    const dados = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const out = {};
    for (const fmt of ["JPG", "PNG", "WEBP", "BMP", "TIFF"]) {
      try {
        const c = await m.converter_bytes(dados, fmt);
        const p = await m.preparar_imagem(dados, fmt, c.dados.length + 5000);
        let bin = ""; for (const x of c.dados) bin += String.fromCharCode(x);
        out[fmt] = { b64: btoa(bin), convertida: c.convertida, avisos: c.avisos, engordou: p.engordou, depois: p.depois };
      } catch (e) { out[fmt] = { erro: String(e.message || e) }; }
    }
    return out;
  }, [b64]);
  resultados[nome] = {};
  for (const [fmt, v] of Object.entries(r)) {
    if (v.b64) { writeFileSync(join(saida, `${nome}__${fmt}`), Buffer.from(v.b64, "base64")); delete v.b64; }
    resultados[nome][fmt] = v;
  }
}
writeFileSync(join(saida, "resultados.json"), JSON.stringify(resultados, null, 1));
console.log("erros da página:", erros);
await fechar();
