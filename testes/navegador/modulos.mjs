// Abre cada arquivo .js do site no Chrome (import) para pegar erros de sintaxe que o Node às vezes aceita.
// pagina.js fica de fora: ele só funciona dentro da apresentação (ver apresentacao.mjs).
// Uso: PW=... node testes/navegador/modulos.mjs
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { abrirSite } from "./comum.mjs";

const raiz = new URL("../..", import.meta.url).pathname;
const arquivos = [];
const andar = (d) => { for (const n of readdirSync(d)) { const c = join(d, n); if (statSync(c).isDirectory()) andar(c); else if (n.endsWith(".js") && !n.startsWith("trabalhador") && n !== "pagina.js") arquivos.push("/" + relative(raiz, c)); } };
andar(join(raiz, "js"));
const { pg, fechar } = await abrirSite();
let ruins = 0;
for (const a of arquivos) {
  const r = await pg.evaluate(async (a) => { try { await import(a); return "ok"; } catch (e) { return String(e); } }, a);
  if (r !== "ok") { ruins++; console.log("✗", a, r); }
}
await fechar();
console.log(`${arquivos.length - ruins}/${arquivos.length} módulos abrem no Chrome`);
process.exit(ruins ? 1 : 0);
