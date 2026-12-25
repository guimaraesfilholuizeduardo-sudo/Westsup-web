// Descrições pelo Excel: anexa cada planilha de teste, baixa a pronta e guarda em PASTA/saida.
// Uso: python3 testes/navegador/aba02_excel_gerar.py /tmp/x2 && PW=... node testes/navegador/aba02_excel.mjs /tmp/x2 && python3 testes/navegador/aba02_excel_gerar.py --conferir /tmp/x2
import { abrirSite } from "./comum.mjs";
const pasta = process.argv[2], celular = process.argv[3] === "cel";
const { pg, erros, fechar } = await abrirSite(celular ? { largura: 390, altura: 780 } : { largura: 1440, altura: 900 });
let falhas = 0;
const conferir = (ok, t) => { if (!ok) falhas++; console.log(ok ? "ok " : "ERRO", t); };
await pg.locator(".cartao", { hasText: "Concat de Descrições" }).first().click();
const p = pg.locator(".painel.ativo");
await p.locator(".subaba").nth(1).click();
await pg.screenshot({ path: `${pasta}/saida/tela-0.png` });
const anexar = async (nome) => { await p.locator("input[type=file]").setInputFiles(`${pasta}/${nome}`); await pg.waitForTimeout(nome.startsWith("grande") ? 2500 : 500); };
const baixar = async (nome) => { const [d] = await Promise.all([pg.waitForEvent("download"), p.getByRole("button", { name: "Baixar Excel pronto" }).click()]); conferir(d.suggestedFilename() === nome, `baixou ${d.suggestedFilename()}`); await d.saveAs(`${pasta}/saida/${nome}`); };
const resumo = () => p.locator(".excel-topo p").textContent();

for (const n of ["completa", "libreoffice"]) {
  await anexar(`${n}.xlsx`);
  const r = await resumo();
  conferir(/4 descrições prontas/.test(r) && /1 já estava certa/.test(r) && /1 linha sem descrição \(6\)/.test(r), `${n}: ${r}`);
  conferir(await p.locator(".excel-opcoes select").nth(2).evaluate((s) => s.selectedOptions[0].textContent) === "E: Descrição", `${n}: achou a coluna`);
  conferir(await p.locator(".excel-opcoes select").nth(0).isVisible(), `${n}: escolha de folha`);
  const cel = await p.locator(".planilha tbody tr").nth(3).locator("td").allTextContents();
  conferir(cel[0] === "000042" && cel[1] === "7891234567890" && cel[2] === "03/08/2026" && cel[3] === "12,5%", `${n}: células como no Excel ${JSON.stringify(cel.slice(0, 4))}`);
  await baixar(`${n}_pronta.xlsx`);
}
await pg.screenshot({ path: `${pasta}/saida/tela-1.png` });
await p.locator(".chips-colunas .chip", { hasText: "Cor" }).click();
conferir((await p.locator(".planilha tbody tr").nth(4).locator("td").last().textContent()).startsWith(" - Verde;<br> - Pés em metal"), "a cor entra antes da descrição");
conferir((await p.locator(".planilha tbody tr").nth(5).locator("td").last().textContent()) === " - Preto.", "linha só com a cor");
await p.locator(".excel-opcoes input[type=checkbox]").uncheck();
conferir((await p.locator(".planilha tbody tr").nth(4).locator("td").last().textContent()).startsWith("Verde;<br>"), "sem o traço no começo");
await p.getByRole("button", { name: "Abrir em tela grande" }).click();
await pg.locator(".janela-planilha td.pl-nova").first().click(); await pg.keyboard.press("ArrowDown");
conferir((await pg.locator(".janela-planilha .pl-barra b").textContent()) === "H5", "janela grande, com setas");
await pg.screenshot({ path: `${pasta}/saida/tela-2.png` });
await pg.keyboard.press("Escape");
await anexar("antiga.xls");
conferir(/formato antigo/.test(await pg.locator(".dialogo .msg").textContent()), "avisa do .xls antigo");
await pg.locator(".dialogo .btn").click();
await p.locator(".excel-opcoes input[type=checkbox]").check();
for (const [n, s] of [["sem_titulo.xlsx", "sem_titulo_pronta.xlsx"], ["lista.csv", "lista_pronta.xlsx"], ["grande.xlsx", "grande_pronta.xlsx"]]) { await anexar(n); console.log("    ", n, await resumo()); await baixar(s); }
conferir(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "nada passa da largura da tela");
console.log("erros:", erros.length ? erros : "nenhum", "| falhas:", falhas);
await fechar();
process.exit(falhas || erros.length ? 1 : 0);
