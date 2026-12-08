// Testa a aba 07 (Renomear para Subir) no Chrome automático, com pastas do OPFS no lugar do seletor.
import { abrirSite } from "./comum.mjs";

const { pg, erros, fechar } = await abrirSite();
const NOMES = ["28116 HNV.PR - 7899652980883(2).jpg", "28116 HNV.PR - 7899652980883(1).jpg", "3064_1.jpg", "3064_2.jpg",
  "3064_100_1.jpg", "outra.jpg", "3064_3.jpg"];
await pg.evaluate(async (nomes) => {
  const opfs = await navigator.storage.getDirectory();
  for (const n of ["fotos07", "destino07"]) await opfs.removeEntry(n, { recursive: true }).catch(() => {});
  const origem = await opfs.getDirectoryHandle("fotos07", { create: true });
  for (const n of nomes) {
    const h = await origem.getFileHandle(n, { create: true });
    const w = await h.createWritable(); await w.write(n === "3064_3.jpg" ? "conteudo de 3064_1.jpg" : "conteudo de " + n); await w.close();
  }
  const destino = await opfs.getDirectoryHandle("destino07", { create: true });
  const h = await destino.getFileHandle("PROD3064_01.jpg", { create: true });
  const w = await h.createWritable(); await w.write("antigo"); await w.close();
  const fila = [origem, destino];
  window.showDirectoryPicker = async () => fila.shift();
  FileSystemDirectoryHandle.prototype.queryPermission = async () => "granted";
  window.__listar = async (nome) => {
    const d = await (await navigator.storage.getDirectory()).getDirectoryHandle(nome);
    const out = [];
    const andar = async (dir, pre) => { for await (const [n, h] of dir.entries()) { if (h.kind === "directory") await andar(h, pre + n + "/"); else out.push(pre + n); } };
    await andar(d, "");
    return out.sort();
  };
}, NOMES);

await pg.click(".item-menu >> nth=6");
await pg.waitForSelector(".painel.ativo textarea");
await pg.click(".painel.ativo button:has-text('Selecionar…') >> nth=0");
const tas = await pg.$$(".painel.ativo textarea");
await tas[0].fill("28116\n3064\n9999");
await tas[1].fill("7899652980883\nPROD3064\nX1");
await pg.waitForTimeout(1500);
const previa = async () => (await pg.$$eval(".painel.ativo tbody tr", (tr) => tr.map((t) => [...t.children].map((c) => c.textContent).join(" | ")))).join("\n");
console.log("prévia:\n" + await previa());
console.log("status:", await pg.textContent(".painel.ativo .barra .dir"));
await pg.click(".painel.ativo tbody tr >> nth=0");
console.log("detalhe:", await pg.textContent(".painel.ativo .sub >> nth=-1"));
await pg.screenshot({ path: "/tmp/westsup_aba07.png" });

// aprova as linhas ⚠ e renomeia no lugar
if (await pg.isEnabled(".painel.ativo button:has-text('Aprovar todas')")) {
  await pg.click(".painel.ativo button:has-text('Aprovar todas')");
  await pg.click(".dialogo button.primario");
  await pg.waitForTimeout(500);
}
await pg.click(".painel.ativo button:has-text('Renomear fotos')");
await pg.waitForSelector(".dialogo");
console.log("pergunta:", await pg.textContent(".dialogo .msg"));
await pg.click(".dialogo button.primario");
await pg.waitForTimeout(1500);
if (await pg.$(".dialogo")) { console.log("aviso:", await pg.textContent(".dialogo .msg")); await pg.click(".dialogo button.primario"); }
console.log("pasta depois:", await pg.evaluate(() => window.__listar("fotos07")));
await pg.click(".painel.ativo button:has-text('Desfazer última vez')");
await pg.click(".dialogo button.primario");
await pg.waitForTimeout(1500);
console.log("pasta desfeita:", await pg.evaluate(() => window.__listar("fotos07")));

// copiar para "Salvar em"
await pg.click(".painel.ativo button:has-text('Selecionar…') >> nth=4");
await pg.waitForTimeout(300);
await pg.click(".painel.ativo button:has-text('Renomear fotos')");
await pg.waitForSelector(".dialogo");
console.log("pergunta 2:", await pg.textContent(".dialogo .msg"));
await pg.click(".dialogo button.primario");
await pg.waitForTimeout(1500);
if (await pg.$(".dialogo")) { console.log("aviso 2:", await pg.textContent(".dialogo .msg")); await pg.click(".dialogo button.primario"); }
console.log("destino:", await pg.evaluate(() => window.__listar("destino07")));
await pg.click(".painel.ativo button:has-text('Desfazer última vez')");
await pg.click(".dialogo button.primario");
await pg.waitForTimeout(1000);
console.log("destino desfeito:", await pg.evaluate(() => window.__listar("destino07")));
console.log("erros:", erros);
await fechar();
