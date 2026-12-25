// Apresentação: rola a página inteira, confere que nada sai da tela em vários tamanhos, faz a passagem para o programa,
// volta, e testa com "menos movimento" e sem WebGL. Uso: PW="$(npm root -g)/playwright" node testes/navegador/apresentacao.mjs [pasta]
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { createRequire } from "node:module";
const raiz = new URL("../..", import.meta.url).pathname, pasta = process.argv[2];
const { chromium } = createRequire(import.meta.url)(process.env.PW || "playwright");
const tipos = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".webp": "image/webp", ".jpg": "image/jpeg", ".woff2": "font/woff2" };
// na mesma subpasta do GitHub Pages, para pegar caminho que comece com "/"
const srv = http.createServer(async (q, r) => {
  let u = decodeURIComponent(q.url.split("?")[0]);
  if (!u.startsWith("/Westsup-web/")) { r.writeHead(404); return r.end(); }
  u = u.slice(13) || "index.html";
  try { const d = await readFile(raiz + u); r.writeHead(200, { "content-type": tipos[extname(u)] || "application/octet-stream" }); r.end(d); } catch { r.writeHead(404); r.end(); }
});
await new Promise((ok) => srv.listen(0, ok));
const base = `http://localhost:${srv.address().port}/Westsup-web/`;
let falhas = 0;
const conferir = (nome, ok, extra = "") => { console.log(ok ? "OK   " : "FALHA", nome, extra); if (!ok) falhas++; };
const GL = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];

async function caso(nome, ctx, args = GL) {
  const b = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args });
  const pg = await (await b.newContext(ctx)).newPage(), erros = [];
  pg.on("pageerror", (e) => erros.push(String(e)));
  pg.on("requestfailed", (q) => { if (!/ERR_ABORTED/.test(q.failure()?.errorText)) erros.push("rede: " + q.url()); });
  pg.on("response", (r) => { if (r.status() >= 400) erros.push(`${r.status()} ${r.url()}`); });
  pg.on("console", (m) => { if (/Content Security|Refused/i.test(m.text())) erros.push(m.text()); });
  await pg.goto(base); await pg.waitForTimeout(1800);
  if (pasta) await pg.screenshot({ path: `${pasta}/ap-${nome}-0.png` });
  const alt = await pg.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  let pior = 0;
  for (const p of [.15, .35, .6, 1]) {
    await pg.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), alt * p); await pg.waitForTimeout(500);
    pior = Math.max(pior, await pg.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth));
    if (pasta) await pg.screenshot({ path: `${pasta}/ap-${nome}-${p * 100}.png` });
  }
  // norte da rolagem: a tela volta a ficar reta quando para, e cada parada da trena leva ao lugar certo
  const reta = () => pg.waitForFunction(() => { return !document.querySelector(".folha-escura").style.clipPath; }, null, { timeout: 12000 }).then(() => true, () => false);
  conferir(`${nome}: a tela fica reta quando a rolagem para`, await reta());
  const paradas = await pg.$$eval(".trena button", (l) => l.map((b) => b.textContent)); let certas = 0, erradas = "";
  for (let i = 0; i < paradas.length; i++) {
    await pg.evaluate((n) => document.querySelectorAll(".trena button")[n].click(), i);
    const ok = await pg.waitForFunction((n) => document.querySelectorAll(".trena button")[n].hasAttribute("aria-current"), i, { timeout: 12000 }).then(() => true, () => false);
    if (ok) certas++; else erradas += paradas[i] + " ";
    if (pasta) { await pg.waitForTimeout(1600); await reta(); await pg.screenshot({ path: `${pasta}/ap-${nome}-parada${i}.png` }); }
  }
  conferir(`${nome}: as ${paradas.length} paradas da trena levam ao lugar`, certas === paradas.length, erradas);
  conferir(`${nome}: nada passa da largura da tela`, pior <= 0, String(pior));
  // o antes e depois do começo roda a regra de verdade e troca de texto
  await pg.evaluate(() => scrollTo({ top: 0, behavior: "instant" })); await pg.waitForTimeout(900);
  const ver = () => pg.evaluate(() => [document.querySelector(".suja pre").textContent, document.querySelector(".limpa pre").textContent, document.querySelector(".regra").textContent]);
  const um = await ver(); await pg.locator(".outra").click(); const dois = await ver();
  conferir(`${nome}: antes e depois funciona`, /<br>/.test(um[1]) && !/[•●✓►“]| {2,}/.test(um[1]) && / s$/.test(um[2]) && um[0] !== dois[0] && um[1] !== dois[1], um[2]);
  conferir(`${nome}: 3 destaques e 8 na lista`, await pg.evaluate(() => document.querySelectorAll(".destaque").length === 3 && document.querySelectorAll(".item").length === 8));
  await pg.evaluate(() => scrollTo({ top: 0, behavior: "instant" })); await pg.waitForTimeout(700);
  await pg.locator(".topo [data-entrar]").click();
  if (pasta) { await pg.waitForTimeout(450); await pg.screenshot({ path: `${pasta}/ap-${nome}-passagem.png` }).catch(() => {}); }
  await pg.waitForURL(/programa\.html/, { timeout: 15000 });
  await pg.waitForSelector(".cartao"); await pg.waitForTimeout(1800);
  const chegou = await pg.evaluate(() => ({ cortina: getComputedStyle(document.querySelector(".cortina")).visibility, classe: document.documentElement.className, cartoes: document.querySelectorAll(".cartao").length, relogio: !!document.querySelector(".relogio, .data") }));
  conferir(`${nome}: passagem chega no programa e a cortina abre`, chegou.cortina === "hidden" && !chegou.classe && chegou.cartoes === 11 && !chegou.relogio, JSON.stringify(chegou));
  if (pasta) await pg.screenshot({ path: `${pasta}/ap-${nome}-programa.png` });
  await pg.goBack(); await pg.waitForTimeout(1200);
  conferir(`${nome}: voltar mostra a apresentação sem a cortina`, await pg.evaluate(() => { const c = document.querySelector(".cortina"), s = getComputedStyle(c); return s.visibility === "hidden" || /matrix\(0/.test(s.transform); }));
  conferir(`${nome}: sem erros`, !erros.length, erros.join(" | "));
  await b.close();
}
const casos = {
  pc: [{ viewport: { width: 1440, height: 810 } }], grande: [{ viewport: { width: 1920, height: 1080 } }], tablet: [{ viewport: { width: 820, height: 1180 }, hasTouch: true }],
  celular: [{ viewport: { width: 390, height: 700 }, isMobile: true, hasTouch: true }], deitado: [{ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }],
  calmo: [{ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" }], semgl: [{ viewport: { width: 1280, height: 800 } }, ["--disable-gpu", "--disable-3d-apis"]],
};
for (const n of (process.env.SO || Object.keys(casos).join(",")).split(",")) await caso(n, ...casos[n]).catch((e) => conferir(`${n}: terminou`, false, e.message));
srv.close();
console.log("falhas:", falhas);
process.exit(falhas ? 1 : 0);
