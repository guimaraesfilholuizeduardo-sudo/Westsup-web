// Testa a aba 05 (Configurador de Descrição) no Chrome automático.
import { abrirSite } from "./comum.mjs";

const { pg, erros, fechar } = await abrirSite();
await pg.click(".item-menu >> nth=4");
await pg.waitForSelector(".painel.ativo textarea");
const tas = await pg.$$(".painel.ativo textarea");

await pg.click(".painel.ativo .subaba >> nth=1");
await tas[3].fill("Tapete Tecido Herat New Calmaria 13/09 2,45X2,90\nTAPETE TECIDO GLAMOUR INOX 03/30 1,50X2,00");
await tas[4].fill("Bege\nCinza");
await pg.click(".painel.ativo button:has-text('Assimilar')");
await pg.waitForTimeout(200);
console.log("tabela:", await pg.textContent(".painel.ativo tbody"));
await pg.screenshot({ path: "/tmp/westsup_aba05b.png" });

await pg.click(".painel.ativo .subaba >> nth=0");
await tas[0].fill("TAPETE TECIDO HERAT NEW CALMARIA 13/09 2,45X2,90\nTAPETE TECIDO GLAMOUR INOX 03/30 1,50X2,00\nTAPETE TECIDO FIRST CLASS TRIANGULAR 04/87");
await pg.waitForTimeout(600);
for (const p of ["HERAT", "NEW", "GLAMOUR", "FIRST", "CLASS"]) await pg.click(`.painel.ativo .chip:text-matches("^${p}")`);
console.log("resultado:", JSON.stringify(await tas[1].inputValue()));
await pg.click(".painel.ativo button:has-text('Trazer cor')");
await pg.waitForTimeout(200);
console.log("infos:", JSON.stringify(await tas[2].inputValue()),
  "| marcadas:", await pg.$$eval(".painel.ativo .numeros div.marcada", (d) => d.map((x) => x.textContent)));
await pg.screenshot({ path: "/tmp/westsup_aba05.png" });
console.log("erros:", erros);
await fechar();
