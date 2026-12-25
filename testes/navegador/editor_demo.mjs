// A demonstração do editor manual não pode ser estragada pelo mouse de quem assiste. Mede quanto do produto continua na seleção.
// Uso: PW="$(npm root -g)/playwright" node testes/navegador/editor_demo.mjs [pasta para as capturas]
import { abrirSite } from "./comum.mjs";
const pasta = process.argv[2];
const { pg, erros, fechar } = await abrirSite({ largura: 1440, altura: 860 });
let falhas = 0;
const conferir = (nome, ok, extra = "") => { if (!ok) falhas++; console.log(ok ? "OK   " : "FALHA", nome, extra); };
const estado = () => pg.evaluate(() => { const e = document.querySelector(".editor-fundo").__editor, m = e.mascara, w = m.largura; let produto = 0, sobra = 0;
  for (let i = 0; i < m.px.length; i++) if (m.px[i] > 127) { const x = i % w, y = (i - x) / w; if (x > 195 && x < 520 && y > 140 && y < 535) produto++; else if (x < 150 && y < 430) sobra++; }
  return { produto: Math.round(produto / (324 * 394) * 1000) / 10, sobra, pintando: e._pintando, tracos: e._tracos.length, tam: e.tamPincel, texto: document.querySelector(".demo-editor").textContent }; });
const abrir = async () => { await pg.locator(".ex-editor .btn").click(); await pg.waitForFunction(() => /pincel, a sobra/.test(document.querySelector(".demo-editor")?.textContent || ""), null, { polling: 50 }); };
const fim = () => pg.waitForFunction(() => /livre|mouse/.test(document.querySelector(".demo-editor").textContent), null, { timeout: 30000 });
const sair = async () => { await pg.keyboard.press("Escape"); await pg.waitForFunction(() => !document.querySelector(".editor-fundo") && document.querySelector("dialog.exemplo").open); };
const mexer = async (n) => { for (let i = 0; i < n; i++) { await pg.mouse.move(500 + (i * 137) % 500, 330 + (i * 91) % 350, { steps: 3 }); await pg.waitForTimeout(40); } };
await pg.evaluate(() => { location.hash = "fotos"; }); await pg.waitForSelector(".ex-editor");

await abrir(); await mexer(25); if (pasta) await pg.screenshot({ path: `${pasta}/demo-mouse.png` }); await fim();
let e = await estado(); conferir("mexer o mouse não pinta nada e a sobra sai", e.produto > 98 && !e.sobra && e.pintando === null && !e.tracos, JSON.stringify(e)); await sair();

await abrir(); await mexer(4); await pg.mouse.move(1430, 300); await pg.mouse.move(-5, 300); await pg.evaluate(() => window.dispatchEvent(new Event("blur"))); await fim();
e = await estado(); conferir("sair da janela no meio", e.produto > 98 && !e.sobra && e.pintando === null, JSON.stringify(e)); await sair();

await abrir(); await pg.waitForTimeout(500); await pg.mouse.move(30, 700); await pg.mouse.down(); await pg.mouse.up(); await fim();
e = await estado(); conferir("clicar interrompe e solta o pincel", e.produto > 98 && e.pintando === null && !e.tracos && e.tam === 28, JSON.stringify(e));
await mexer(12); e = await estado(); conferir("depois de interromper, mexer sem clicar não pinta", e.produto > 98 && !e.tracos, JSON.stringify(e));
await pg.mouse.move(720, 480); await pg.mouse.down(); await pg.mouse.move(800, 480, { steps: 5 }); await pg.mouse.up();
const d = await estado(); conferir("com o botão apertado, o pincel da pessoa funciona", d.produto < e.produto && d.pintando === null, JSON.stringify(d));
await pg.keyboard.press("Control+z"); const z = await estado(); conferir("Ctrl+Z desfaz só esse traço", z.produto === e.produto, JSON.stringify(z)); await sair();

await abrir(); await pg.waitForTimeout(400); await pg.locator(".editor-fundo .btn", { hasText: "Refazer a seleção" }).click(); await fim(); await pg.waitForTimeout(1500);
e = await estado(); conferir("usar um botão no meio", e.produto > 98 && e.pintando === null, JSON.stringify(e)); await sair();

await abrir(); await pg.waitForTimeout(400); await sair(); await mexer(5); await pg.waitForTimeout(800);
conferir("fechar no meio volta ao exemplo", await pg.evaluate(() => document.querySelector("dialog.exemplo").open && !document.querySelector(".editor-fundo")));
await abrir(); await mexer(5); await fim(); e = await estado(); conferir("abrir de novo depois de fechar", e.produto > 98 && !e.sobra, JSON.stringify(e)); await sair();
console.log("erros:", erros.length ? erros : "nenhum", "| falhas:", falhas);
await fechar();
process.exit(falhas || erros.length ? 1 : 0);
