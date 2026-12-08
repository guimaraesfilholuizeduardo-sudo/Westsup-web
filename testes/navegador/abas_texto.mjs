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
}).listen(8765);

const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
const pg = await b.newPage({ viewport: { width: 1500, height: 900 } });
const erros = [];
pg.on("pageerror", (e) => erros.push(String(e)));
pg.on("console", (m) => { if (m.type() === "error") erros.push(m.text()); });
await pg.goto("http://localhost:8765/");
await pg.screenshot({ path: "/tmp/westsup_inicio.png" });

await pg.click(".item-menu >> nth=0");
await pg.waitForSelector(".painel.ativo textarea");
const tas = await pg.$$(".painel.ativo textarea");
await tas[0].fill("240\n180"); await tas[1].fill("78\n75"); await tas[2].fill("105\n90");
await pg.click(".painel.ativo button.primario >> nth=0");
await pg.waitForTimeout(300);
console.log("saida1:", JSON.stringify(await tas[3].inputValue()));
await pg.screenshot({ path: "/tmp/westsup_aba01.png" });

await pg.click(".item-menu >> nth=1"); await pg.waitForTimeout(400);
const vis = await pg.$$(".painel.ativo textarea");
await vis[0].fill("LIMPEZA\n•\tEvite água fria. Seque bem.\n• Pode ir à lava-louças");
await vis[1].fill("Cor: azul\nverde"); await vis[2].fill("2 lugares\n3 lugares");
await pg.click(".painel.ativo button.primario");
await pg.waitForTimeout(300);
console.log("saida2:", JSON.stringify(await vis[8].inputValue()));
await pg.screenshot({ path: "/tmp/westsup_aba02.png" });

await pg.click(".item-menu >> nth=2"); await pg.waitForTimeout(400);
const v3 = await pg.$$(".painel.ativo textarea");
await v3[0].fill("  Mesa \t 80 cm \n- Largura");
await pg.click(".painel.ativo button.primario"); await pg.waitForTimeout(200);
console.log("saida3:", JSON.stringify(await v3[1].inputValue()));
await pg.screenshot({ path: "/tmp/westsup_aba03.png" });
console.log("erros:", erros);
await b.close(); srv.close();
