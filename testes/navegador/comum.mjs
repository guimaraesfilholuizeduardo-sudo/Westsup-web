// Sobe o site num servidor local e abre um Chrome automático (Playwright) para os testes de tela.
// Uso: const { pg, erros, fechar } = await abrirSite();
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const raiz = new URL("../..", import.meta.url).pathname;
// cabeçalhos de segurança do _headers ("/*"), para os testes rodarem com as mesmas regras do site
import { readFileSync } from "node:fs";
const cabecalhos = {};
{
  let bloco = null;
  for (const l of readFileSync(join(new URL("../..", import.meta.url).pathname, "_headers"), "utf8").split("\n")) {
    if (/^\S/.test(l)) bloco = l.trim();
    else if (bloco === "/*" && l.includes(":")) { const k = l.indexOf(":"); cabecalhos[l.slice(0, k).trim()] = l.slice(k + 1).trim(); }
  }
  delete cabecalhos["Strict-Transport-Security"];
  if (cabecalhos["Content-Security-Policy"]) cabecalhos["Content-Security-Policy"] = cabecalhos["Content-Security-Policy"].replace(/; upgrade-insecure-requests/, "");
}
const tipos = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm" };

export async function abrirSite({ largura = 1500, altura = 900 } = {}) {
  const { chromium } = require(process.env.PW || "playwright");
  const srv = http.createServer(async (q, r) => {
    const url = decodeURIComponent(q.url.split("?")[0]);
    if (url === "/api/eu") {      // o porteiro (functions/_middleware.js) responde isto no site de verdade
      r.writeHead(200, { "content-type": "application/json" });
      r.end(JSON.stringify({ protecao: true, email: "teste@exemplo.com", admin: true }));
      return;
    }
    try {
      const p = join(raiz, url === "/" ? "index.html" : url);
      const dados = await readFile(p);
      r.writeHead(200, { ...cabecalhos, "content-type": tipos[extname(p)] || "application/octet-stream" });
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
