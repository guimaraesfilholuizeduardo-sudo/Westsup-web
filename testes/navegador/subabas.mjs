// Em cada ferramenta com subabas: trocar de subaba troca a explicação, os passos e o exemplo, e os botões não saem do lugar.
// Uso: PW="$(npm root -g)/playwright" node testes/navegador/subabas.mjs [pasta para as capturas] [cel]   (SO=Contabilizador para uma só)
import { abrirSite } from "./comum.mjs";
import { GUIA } from "../../js/guia.js";
const pasta = process.argv[2], celular = process.argv[3] === "cel";
const { pg, erros, fechar } = await abrirSite(celular ? { largura: 390, altura: 780 } : { largura: 1440, altura: 860 });
let falhas = 0;
for (const [nome, g] of Object.entries(GUIA).filter(([n, x]) => x.subs && (!process.env.SO || process.env.SO === n))) {
  await pg.locator(".cartao", { hasText: nome }).first().click();
  const p = pg.locator(".painel.ativo"), abas = p.locator(".subabas").first().locator(".subaba");
  await abas.first().waitFor();
  const ruim = (t) => { falhas++; console.log("ERRO", nome, t); };
  if (await abas.count() !== g.subs.length) ruim(`${await abas.count()} subabas na tela e ${g.subs.length} explicações`);
  await p.locator(".guia-aba .acoes .btn").first().click();   // mostra os passos
  let lugar = null;
  for (let i = 0; i < g.subs.length; i++) {
    await abas.nth(i).click(); await pg.waitForTimeout(400);
    const v = await p.evaluate((el) => { const vis = (s) => [...el.querySelectorAll(s)].filter((x) => getComputedStyle(x).visibility === "visible").map((x) => x.textContent);
      return { titulo: vis(".guia-aba h3"), passos: vis(".guia-aba li"), y: Math.round(el.querySelector(".subabas").getBoundingClientRect().top + el.scrollTop), corta: el.querySelector(".guia-aba").scrollWidth - el.querySelector(".guia-aba").clientWidth }; });
    lugar ??= v.y;
    if (v.titulo.join() !== g.subs[i].frase || v.passos.join() !== g.subs[i].passos.join()) ruim(`explicação errada na subaba ${i}: ${v.titulo}`);
    if (v.y !== lugar) ruim(`as subabas mudaram de lugar: ${lugar} -> ${v.y}`);
    if (v.corta > 0) ruim("texto passa do quadro");
    if (pasta) await pg.screenshot({ path: `${pasta}/sub-${g.id}-${i}.png` });
    await p.locator(".exemplo-pronto").click();
    await pg.locator("dialog.exemplo .ex-placar .btn").click();
    await pg.waitForSelector(".aqui.pronto", { timeout: 90000 }); await pg.waitForTimeout(900);
    const r = await pg.evaluate(() => { const trs = [...document.querySelectorAll("dialog.exemplo tbody tr")];
      return { total: trs.length, avisos: trs.filter((t) => t.classList.contains("duvida")).length, ruins: trs.filter((t) => t.querySelector(".espera") || (!t.querySelector(".depois").textContent.trim() && !t.querySelector(".depois img, .depois canvas")) || !t.querySelector(".marca") || /undefined|NaN/.test(t.textContent)).length,
        placar: [...document.querySelectorAll(".ex-placar strong")].map((x) => x.textContent).join(" / "), resumo: document.querySelector(".ex-pe p").textContent }; });
    if (r.ruins) ruim(`exemplo ${g.subs[i].ex} com ${r.ruins} linhas ruins`);
    console.log("ok ", g.subs[i].ex, JSON.stringify(r));
    if (pasta) await pg.screenshot({ path: `${pasta}/subex-${g.id}-${i}.png` });
    const usar = pg.locator(".ex-pe .btn");
    if (await usar.count()) { await usar.click(); await pg.waitForTimeout(900); if (!await p.locator(".excel-aberto:visible").count() && await p.locator("textarea:visible").evaluateAll((l) => l.filter((t) => t.value).length) < 2) ruim(`${g.subs[i].ex} não encheu a ferramenta`); }
    else await pg.locator(".ex-fechar").click();
  }
  await pg.locator(".guias .guia").first().click();
}
console.log("erros:", erros.length ? erros : "nenhum", "| falhas:", falhas);
await fechar();
process.exit(falhas || erros.length ? 1 : 0);
