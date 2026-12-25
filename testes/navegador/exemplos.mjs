// Abre cada ferramenta, vê o cartão "o que faz", roda o exemplo pronto e confere que todas as linhas saíram.
// Uso: PW="$(npm root -g)/playwright" node testes/navegador/exemplos.mjs [pasta para as capturas]
import { abrirSite } from "./comum.mjs";
const pasta = process.argv[2], celular = process.argv[3] === "cel";
const { pg, erros, fechar } = await abrirSite(celular ? { largura: 390, altura: 780 } : { largura: 1440, altura: 860 });
const ids = process.env.SO ? process.env.SO.split(",") : ["tamanhos", "descricoes", "espacos", "renomear", "titulos", "fotos", "subir", "contas", "engordar", "extrair", "final"];
let falhas = 0;
if (pasta) { await pg.waitForTimeout(300); await pg.screenshot({ path: `${pasta}/inicio.png` }); }
for (const id of ids) {
  await pg.evaluate((i) => { location.hash = i; }, id);
  await pg.waitForSelector("dialog.exemplo");
  await pg.locator("dialog.exemplo .ex-placar .btn").click();
  await pg.waitForSelector(".aqui.pronto", { timeout: 90000 });
  await pg.waitForTimeout(1500);
  const r = await pg.evaluate(() => {
    const trs = [...document.querySelectorAll("dialog.exemplo tbody tr")];
    return { total: trs.length, espera: document.querySelectorAll("dialog.exemplo .espera").length, aviso: trs.filter((t) => t.classList.contains("duvida")).length,
      vazias: trs.filter((t) => t.classList.contains("feita") && (!t.querySelector(".depois").textContent.trim() || /undefined|NaN/.test(t.textContent))).length,
      semNota: trs.filter((t) => t.classList.contains("feita") && !t.querySelector(".marca")).length,
      placar: [...document.querySelectorAll(".ex-placar strong")].map((x) => x.textContent).join(" / "), resumo: document.querySelector(".ex-pe p").textContent,
      largura: document.documentElement.scrollWidth - innerWidth };
  });
  const ok = !r.espera && !r.vazias && !r.semNota && r.largura <= 0;
  if (!ok) falhas++;
  console.log(ok ? "ok " : "ERRO", id, JSON.stringify(r));
  if (pasta) await pg.screenshot({ path: `${pasta}/ex-${id}.png` });
  const usar = pg.locator(".ex-pe .btn");
  if (await usar.count()) {
    await usar.click(); await pg.waitForTimeout(1200);
    const saida = await pg.evaluate(() => [...document.querySelectorAll(".painel.ativo textarea")].filter((t) => t.offsetParent && t.value).length || (document.querySelector(".painel.ativo .excel-aberto")?.offsetParent ? 2 : 0));
    if (saida < 2) { falhas++; console.log("ERRO", id, "não encheu a ferramenta", saida); }
  } else await pg.locator(".ex-fechar").click();
  await pg.waitForTimeout(150);
  if (pasta) await pg.screenshot({ path: `${pasta}/aba-${id}.png` });
}
console.log("erros:", erros.length ? erros : "nenhum", "| falhas:", falhas);
await fechar();
process.exit(falhas || erros.length ? 1 : 0);
