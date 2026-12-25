// As planilhas dos exemplos: em cada ferramenta com Excel, abre a de entrada e a pronta no site, folha por folha, e baixa as duas.
// Uso: PW=... node testes/navegador/exemplos_excel.mjs PASTA [cel]   (depois: python3 testes/navegador/exemplos_excel_conferir.py PASTA)
import { abrirSite } from "./comum.mjs";
import { GUIA } from "../../js/guia.js";
const pasta = process.argv[2], celular = process.argv[3] === "cel";
// [exemplo, tem entrada, tem saída]
const COM_EXCEL = { tamanhos: "ES", curtas: "ES", descricoes: "ES", descricoes_tela: "ES", espacos: "ES", renomear: "E", titulos: "ES", base: "ES", fotos: "ES", conferencia: "ES", vitrine: "ES", vistas_nomes: "S",
  vistas_separar: "", stills: "", vistas_ajustar: "", subir: "E", contas: "S", contas_dias: "S", contas_semanas: "S", contas_categorias: "S", engordar: "", extrair: "E", final: "" };
const { pg, erros, fechar } = await abrirSite(celular ? { largura: 390, altura: 780 } : { largura: 1440, altura: 900 });
let falhas = 0;
const ruim = (...t) => { falhas++; console.log("ERRO", ...t); };
const vistos = new Set();
async function testar(ex) {
  vistos.add(ex);
  const cartoes = pg.locator("dialog.exemplo .ex-excel > div"), esperado = COM_EXCEL[ex];
  if (await cartoes.count() !== esperado.length) ruim(ex, "cartões:", await cartoes.count());
  if (esperado.endsWith("S") && await cartoes.last().locator(".btn").first().isEnabled()) ruim(ex, "a pronta abriu antes de rodar");
  await pg.locator("dialog.exemplo .ex-placar .btn").click();
  await pg.waitForSelector(".aqui.pronto", { timeout: 90000 });
  if (pasta && !celular) await pg.screenshot({ path: `${pasta}/jan-${ex}.png` });
  for (let i = 0; i < esperado.length; i++) {
    const c = cartoes.nth(i), tipo = esperado[i];
    const [d] = await Promise.all([pg.waitForEvent("download"), c.locator(".btn").nth(1).click()]);
    await d.saveAs(`${pasta}/${ex}-${tipo}.xlsx`);
    await c.locator(".btn").nth(0).click();
    const j = pg.locator("dialog.janela-planilha"); await j.waitFor();
    const folhas = j.locator(".pl-folhas button"), resumo = [];
    for (let k = 0; k < await folhas.count(); k++) {
      await folhas.nth(k).click(); await pg.waitForTimeout(150);
      const r = await j.evaluate((e) => ({ linhas: e.querySelectorAll("tbody tr").length, fotos: [...e.querySelectorAll("tbody img")].filter((x) => x.naturalWidth).length, ruim: /undefined|NaN|\[object/.test(e.querySelector("tbody").textContent), passa: e.scrollWidth - e.clientWidth }));
      if (r.ruim || r.linhas < 2 || r.passa > 0) ruim(ex, tipo, JSON.stringify(r));
      resumo.push(`${r.linhas} linhas${r.fotos ? ` e ${r.fotos} fotos` : ""}`);
      if (k === 0) await pg.screenshot({ path: `${pasta}/pl-${ex}-${tipo}${celular ? "-cel" : ""}.png` });
    }
    console.log("ok ", ex, tipo, resumo.join(" | "));
    await pg.keyboard.press("Escape"); await j.waitFor({ state: "detached" });
    if (!await pg.locator("dialog.exemplo").count()) { ruim(ex, "o Esc fechou o exemplo junto"); return; }
  }
  await pg.locator("dialog.exemplo .ex-fechar").click();
}
const so = process.env.SO?.split(",");   // SO=contas,vitrine... limita às ferramentas (id do guia)
for (const g of Object.values(GUIA).filter((x) => !so || so.includes(x.id))) {
  await pg.evaluate((i) => { location.hash = i; }, g.id);   // o exemplo geral
  await pg.waitForSelector("dialog.exemplo");
  await testar(g.id);
  for (let i = 0; i < (g.subs?.length || 0); i++) {
    if (vistos.has(g.subs[i].ex)) continue;
    const p = pg.locator(".painel.ativo");
    await p.locator(".subabas").first().locator(".subaba").nth(i).click(); await pg.waitForTimeout(350);
    await p.locator(".exemplo-pronto").click(); await pg.waitForSelector("dialog.exemplo");
    await testar(g.subs[i].ex);
  }
}
if (!so) for (const ex of Object.keys(COM_EXCEL)) if (!vistos.has(ex)) ruim("não testado", ex);
console.log("erros:", erros.length ? erros : "nenhum", "| falhas:", falhas);
await fechar();
process.exit(falhas || erros.length ? 1 : 0);
