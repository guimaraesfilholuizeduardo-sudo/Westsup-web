// Testa a aba 08 (Contabilizador + Diário de bordo) no Chrome automático.
import { abrirSite } from "./comum.mjs";
import { writeFileSync } from "node:fs";

const { pg, erros, fechar } = await abrirSite();
await pg.click(".item-menu >> nth=7");
await pg.waitForSelector(".painel.ativo fieldset.grupo input");
const campo = (rotulo) => pg.locator(`.painel.ativo label:has-text("${rotulo}") input`);

// dois lançamentos no dia marcado
await campo("Código da ficha").fill("12345");
await campo("Categoria").fill("Tapetes");
await campo("SKUs cadastrados").fill("7");
await campo("SKUs cadastrados").press("Enter");
await campo("Código da ficha").fill("999");
await campo("Categoria").fill("Cortinas");
await campo("SKUs cadastrados").fill("3");
await pg.click(".painel.ativo button:has-text('Adicionar')");
await pg.waitForTimeout(200);
console.log("tabela:", (await pg.textContent(".painel.ativo tbody")).replace(/\s+/g, " "));
console.log("cartões:", (await pg.$$eval(".painel.ativo .grupo", (g) => g.slice(0, 4).map((x) => x.innerText.replace(/\s+/g, " ")))).join(" | "));
for (let i = 1; i < 4; i++) {
  await pg.click(`.painel.ativo .subaba >> nth=${i}`);
  await pg.waitForTimeout(100);
  const vis = await pg.$$eval(".painel.ativo tbody", (b) => b.filter((x) => x.offsetParent).map((x) => x.innerText.replace(/\s+/g, " ")));
  console.log("aba", i, ":", vis.join(" / "));
}
await pg.screenshot({ path: "/tmp/westsup_aba08.png" });

// Excel
const [dl] = await Promise.all([pg.waitForEvent("download"), pg.click(".painel.ativo button:has-text('Exportar Excel')")]);
const caminho = "/tmp/westsup_contabil.xlsx";
await dl.saveAs(caminho);
console.log("xlsx:", dl.suggestedFilename());

// Diário: escreve, cria uma tarefa, salva
await pg.click(".painel.ativo button:has-text('Diário de bordo')");
await pg.waitForSelector(".pagina-diario");
await pg.click(".pagina-diario");
await pg.keyboard.type("Reunião com o fornecedor");
await pg.keyboard.press("Enter");
await pg.click("button.ferr[title='Lista de tarefas']");
await pg.keyboard.type("Ligar para o João");
await pg.keyboard.press("Enter");
await pg.keyboard.type("Mandar fotos");
await pg.keyboard.down("Control"); await pg.keyboard.press("s"); await pg.keyboard.up("Control");
await pg.waitForTimeout(300);
let d = await pg.evaluate(() => JSON.parse(localStorage.getItem("westsup.diario_de_bordo")));
console.log("diário salvo:", JSON.stringify(d));
await pg.screenshot({ path: "/tmp/westsup_diario.png" });
// marca a primeira tarefa como feita
await pg.click(".pagina-diario span:text-is('☐') >> nth=0");
await pg.waitForTimeout(300);
d = await pg.evaluate(() => JSON.parse(localStorage.getItem("westsup.diario_de_bordo")));
console.log("após marcar:", JSON.stringify(Object.values(d.dias)[0].segmentos));
await pg.keyboard.press("Escape");
await pg.waitForTimeout(300);
console.log("faixa pendências:", await pg.$eval(".painel.ativo button[style*='alerta']", (b) => b.style.display + " " + b.textContent).catch(() => "?"));
await pg.screenshot({ path: "/tmp/westsup_aba08b.png" });
console.log("contabil salvo:", await pg.evaluate(() => localStorage.getItem("westsup.contabilizador")));
console.log("erros:", erros);
await fechar();
writeFileSync("/tmp/ok_aba08", "1");
