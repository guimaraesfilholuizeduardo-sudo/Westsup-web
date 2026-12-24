// Testa a aba 04 no Chrome de verdade, usando pastas do "sistema de arquivos privado" do navegador
// (OPFS) no lugar do seletor de pastas, que não dá para clicar num teste automático.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW);
const raiz = new URL("../..", import.meta.url).pathname;
const tipos = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const srv = http.createServer(async (q, r) => {
  const url = decodeURIComponent(q.url.split("?")[0]);
  try {
    const p = join(raiz, url === "/" ? "index.html" : url);
    const dados = await readFile(p);
    r.writeHead(200, { "content-type": tipos[extname(p)] || "application/octet-stream" });
    r.end(dados);
  } catch { r.writeHead(404); r.end(); }
}).listen(8766);

const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
const pg = await b.newPage({ viewport: { width: 1500, height: 900 } });
const erros = [];
pg.on("pageerror", (e) => erros.push(String(e)));
await pg.goto("http://localhost:8766/programa.html");
await pg.evaluate(async () => {
  const opfs = await navigator.storage.getDirectory();
  const origem = await opfs.getDirectoryHandle("origem", { create: true });
  for (const n of ["234_01.jpg", "234.jpg", "999_1.jpg", "notas.txt", "3064_100_2.png"]) {
    const h = await origem.getFileHandle(n, { create: true });
    const w = await h.createWritable(); await w.write("conteudo de " + n); await w.close();
  }
  const destino = await opfs.getDirectoryHandle("destino", { create: true });
  const fila = [origem, destino];
  window.showDirectoryPicker = async () => fila.shift();
  // OPFS não tem pedido de permissão
  FileSystemDirectoryHandle.prototype.queryPermission = async () => "granted";
});
await pg.click(".item-menu >> nth=3");
await pg.waitForSelector(".painel.ativo textarea");
const bts = await pg.$$(".painel.ativo button:has-text('Selecionar pasta')");
await bts[0].click(); await pg.waitForTimeout(100);
await bts[1].click(); await pg.waitForTimeout(100);
const tas = await pg.$$(".painel.ativo textarea");
await tas[0].fill("234\n3064/100\n555");
await tas[1].fill("SOFA\nMESA\nX");
await pg.click(".painel.ativo button.primario");
await pg.waitForSelector(".dialogo"); console.log("pergunta:", await pg.textContent(".dialogo .msg"));
await pg.click(".dialogo button.primario");
await pg.waitForTimeout(800);
console.log("relatorio:", JSON.stringify(await tas[2].inputValue()));
console.log("destino:", await pg.evaluate(async () => {
  const d = await (await navigator.storage.getDirectory()).getDirectoryHandle("destino");
  const out = [];
  for await (const [n, h] of d.entries()) out.push(n + "=" + await (await h.getFile()).text());
  return out.sort();
}));
await pg.screenshot({ path: "/tmp/westsup_aba04.png" });
console.log("erros:", erros);
await b.close(); srv.close();
