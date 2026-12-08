// Testa a aba 09 (Engordando Imagens) no Chrome automático, com pastas do OPFS no lugar do seletor.
// Uso: node testes/navegador/aba09.mjs <pasta do acervo da paridade>
import { abrirSite } from "./comum.mjs";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const acervo = process.argv[2];
const NOMES = ["rgb2.jpg", "rgba2.png", "p2.gif", "meta2.jpg", "texto.jpg", "rgb2.tif", "anim.webp"];
const { pg, erros, fechar } = await abrirSite();
await pg.evaluate(async (arqs) => {
  const opfs = await navigator.storage.getDirectory();
  const origem = await opfs.getDirectoryHandle("origem09", { create: true });
  for (const [n, b64] of arqs) {
    const h = await origem.getFileHandle(n, { create: true });
    const w = await h.createWritable(); await w.write(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))); await w.close();
  }
  const destino = await opfs.getDirectoryHandle("destino09", { create: true });
  const h = await destino.getFileHandle("rgb2.jpg", { create: true });
  const w = await h.createWritable(); await w.write("arquivo antigo"); await w.close();
  const fila = [origem, destino];
  window.showDirectoryPicker = async () => fila.shift();
  FileSystemDirectoryHandle.prototype.queryPermission = async () => "granted";
}, NOMES.map((n) => [n, readFileSync(join(acervo, n)).toString("base64")]));

await pg.click(".item-menu >> nth=8");
await pg.waitForSelector(".painel.ativo .rolagem-tabela");
await pg.click(".painel.ativo button:has-text('Selecionar…') >> nth=0");
await pg.waitForTimeout(100);
await pg.click(".painel.ativo button:has-text('Selecionar…') >> nth=4");
await pg.waitForTimeout(100);
await pg.click(".painel.ativo button:has-text('Carregar imagens das pastas')");
await pg.waitForFunction(() => document.querySelectorAll(".painel.ativo tbody tr").length >= 7);
console.log("resumo:", await pg.textContent(".painel.ativo .sub >> text=imagem(ns)"));
console.log("lista:\n" + (await pg.$$eval(".painel.ativo tbody tr", (tr) => tr.map((t) => [...t.children].map((c) => c.textContent).join(" | ")))).join("\n"));
await pg.click(".painel.ativo button:has-text('Engordar imagens')");
await pg.waitForSelector(".dialogo");
console.log("pergunta:", await pg.textContent(".dialogo .msg"));
await pg.click(".dialogo button.primario");
await pg.waitForFunction(() => /pronta\(s\)/.test(document.querySelector(".painel.ativo .barra")?.textContent || ""), null, { timeout: 60000 });
console.log("depois:\n" + (await pg.$$eval(".painel.ativo tbody tr", (tr) => tr.map((t) => t.children[0].textContent + " | " + t.children[5].textContent))).join("\n"));
console.log("relatório:", await pg.inputValue(".painel.ativo textarea"));
await pg.screenshot({ path: "/tmp/westsup_aba09.png" });

// lê o que foi gravado na pasta de destino
const gravados = await pg.evaluate(async () => {
  const opfs = await navigator.storage.getDirectory();
  const d = await opfs.getDirectoryHandle("destino09");
  const out = {};
  const andar = async (dir, pre) => {
    for await (const [n, h] of dir.entries()) {
      if (h.kind === "directory") await andar(h, pre + n + "/");
      else { const f = await h.getFile(); let s = ""; for (const x of new Uint8Array(await f.arrayBuffer())) s += String.fromCharCode(x); out[pre + n] = btoa(s); }
    }
  };
  await andar(d, "");
  return out;
});
mkdirSync("/tmp/gravados09", { recursive: true });
for (const [n, b64] of Object.entries(gravados)) {
  const dados = Buffer.from(b64, "base64");
  writeFileSync(join("/tmp/gravados09", n.replace(/\//g, "__")), dados);
  console.log("gravado:", n, dados.length);
}

// sem pasta de destino: sai um ZIP
await pg.click(".painel.ativo button:has-text('Limpar') >> nth=4");
await pg.click(".painel.ativo button:has-text('Engordar imagens')");
await pg.waitForSelector(".dialogo");
console.log("pergunta 2:", await pg.textContent(".dialogo .msg"));
const [dl] = await Promise.all([pg.waitForEvent("download", { timeout: 60000 }), pg.click(".dialogo button.primario")]);
await dl.saveAs("/tmp/engordando09.zip");
console.log("zip:", dl.suggestedFilename());
console.log("erros:", erros);
await fechar();
