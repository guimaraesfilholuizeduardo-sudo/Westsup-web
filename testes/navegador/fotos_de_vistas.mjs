// Gera as vistas (fotos de detalhe com faixas lisas em volta) usadas no exemplo de Ajustando vistas: midia/exemplos/*_2.jpg.
// Uso: PW="$(npm root -g)/playwright" node testes/navegador/fotos_de_vistas.mjs
import { writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
const raiz = new URL("../..", import.meta.url).pathname, { chromium } = createRequire(import.meta.url)(process.env.PW || "playwright");
const srv = createServer(async (q, r) => { try { const d = await readFile(raiz + q.url.slice(1)); r.writeHead(200, { "content-type": q.url.endsWith(".js") ? "text/javascript" : "text/html" }); r.end(d); } catch { r.writeHead(404); r.end(); } });
await new Promise((ok) => srv.listen(0, ok));
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const pg = await b.newPage(); await pg.goto(`http://localhost:${srv.address().port}/testes/navegador/catalogo.html`); await pg.waitForFunction("window.pronto");
// nome, peça, fundo, dx, dy, escala, giro, [faixas: esquerda, cima, direita, baixo], cor da faixa
const VISTAS = [["CAD-1020_2", "cadeira", "#bcd3e6", 0, -0.7, 2, -0.6, [150, 40, 150, 40], "#ffffff"], ["SOF-2210_2", "sofa", "#f0cfc0", 0.9, 0, 2.2, -0.35, [0, 170, 0, 170], "#ffffff"],
  ["POL-0909_2", "poltrona", "#a9bfd4", -0.2, -0.3, 1.9, -0.5, [220, 90, 60, 90], "#efefef"], ["COM-1801_2", "comoda", "#d5cfee", 0.8, 0, 2.1, -0.45, [90, 90, 90, 90], "#ffffff"]];
for (const [nome, peca, fundo, dx, dy, esc, giro, faixas, cor] of VISTAS) {
  const u = await pg.evaluate(async ([p, f, x, y, e, g, [l, t, r, k], cor]) => {
    const img = new Image(); img.src = foto(p, f, x, y, e, g); await img.decode();
    const c = document.createElement("canvas"); c.width = 1200 + l + r; c.height = 960 + t + k;
    const q = c.getContext("2d"); q.fillStyle = cor; q.fillRect(0, 0, c.width, c.height); q.drawImage(img, l, t);
    return c.toDataURL("image/jpeg", 0.86);
  }, [peca, fundo, dx, dy, esc, giro, faixas, cor]);
  await writeFile(`${raiz}midia/exemplos/${nome}.jpg`, Buffer.from(u.split(",")[1], "base64")); console.log(nome);
}
await b.close(); srv.close();
