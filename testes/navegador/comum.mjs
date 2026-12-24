// Sobe o site num servidor local e abre um Chrome automático (Playwright) para os testes de tela.
// Uso: const { pg, erros, fechar } = await abrirSite();
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const raiz = new URL("../..", import.meta.url).pathname;
// a regra de conteúdo (CSP) vem da meta tag de cada página, como no GitHub Pages
const tipos = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm",
  ".svg": "image/svg+xml", ".webp": "image/webp", ".jpg": "image/jpeg", ".woff2": "font/woff2" };

export async function abrirSite({ largura = 1500, altura = 900 } = {}) {
  const { chromium } = require(process.env.PW || "playwright");
  const srv = http.createServer(async (q, r) => {
    const url = decodeURIComponent(q.url.split("?")[0]);
    try {
      const p = join(raiz, url === "/" ? "index.html" : url);
      const dados = await readFile(p);
      r.writeHead(200, { "content-type": tipos[extname(p)] || "application/octet-stream" });
      r.end(dados);
    } catch { r.writeHead(404); r.end(); }
  });
  await new Promise((ok) => srv.listen(0, ok));
  const b = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome" });
  const pg = await b.newPage({ viewport: { width: largura, height: altura } });
  const erros = [];
  pg.on("pageerror", (e) => erros.push(String(e)));
  pg.on("console", (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) erros.push("CSP: " + m.text()); });
  await pg.goto(`http://localhost:${srv.address().port}/programa.html`);
  return { pg, erros, fechar: async () => { await b.close(); srv.close(); } };
}
