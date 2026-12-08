// Testa a aba 06 (Fotos e Vistas: Conferência automática e Vitrine) no Chrome automático.
// Antes: python3 testes/navegador/aba06_gerar.py "<WESTSUP.py>" /tmp/t06   (fotos + resultado do Python)
// Uso: PW=... node testes/navegador/aba06.mjs /tmp/t06
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { execFileSync } from "node:child_process";
import { abrirSite } from "./comum.mjs";

const pasta = process.argv[2] || "/tmp/t06";
const esperado = JSON.parse(readFileSync(join(pasta, "esperado.json"), "utf8"));
const arquivos = [];
const andar = (d) => { for (const n of readdirSync(d)) { const c = join(d, n); if (statSync(c).isDirectory()) andar(c); else arquivos.push([relative(join(pasta, "fotos"), c), readFileSync(c).toString("base64")]); } };
andar(join(pasta, "fotos"));

const { pg, erros, fechar } = await abrirSite({ largura: 1600, altura: 1000 });
let falhas = 0;
const conferir = (nome, ok, extra = "") => { console.log((ok ? "OK   " : "FALHA") + " " + nome + (extra ? "  " + extra : "")); if (!ok) falhas++; };

await pg.evaluate(async (arquivos) => {
  const opfs = await navigator.storage.getDirectory();
  await opfs.removeEntry("fotos06", { recursive: true }).catch(() => {});
  const raiz = await opfs.getDirectoryHandle("fotos06", { create: true });
  for (const [caminho, b64] of arquivos) {
    const partes = caminho.split("/");
    let d = raiz;
    for (const p of partes.slice(0, -1)) d = await d.getDirectoryHandle(p, { create: true });
    const h = await d.getFileHandle(partes.at(-1), { create: true });
    const w = await h.createWritable();
    await w.write(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))); await w.close();
  }
  window.showDirectoryPicker = async () => raiz;
}, arquivos);

await pg.click(".item-menu >> nth=5");
await pg.waitForSelector(".painel.ativo textarea");
const S1 = ".painel.ativo .conteudo-subaba >> nth=0";
const S2 = ".painel.ativo .conteudo-subaba >> nth=1";
const fecharDialogo = async () => { const m = await pg.textContent(".dialogo .msg"); await pg.click(".dialogo button.primario"); return m; };

// ---------------- Conferência ----------------
await pg.click(`${S1} >> button:has-text('Selecionar pasta…')`);
const tas = await pg.$$(`${S1} >> textarea`);
await tas[0].fill(esperado.map((e) => e.codigo).join("\n"));
await tas[1].fill(esperado.map((e) => e.cor).join("\n"));
const t0 = Date.now();
await pg.click(`${S1} >> button:has-text('Conferir cores')`);
await pg.waitForFunction(() => {
  const p = document.querySelector(".painel.ativo .conteudo-subaba progress");
  return p && p.max > 0 && p.value >= p.max;
}, null, { timeout: 60000 }).catch(() => console.log("(tempo esgotado esperando o progresso)"));
await pg.waitForTimeout(800);
console.log("conferência levou", Date.now() - t0, "ms");
if (await pg.$(".dialogo")) console.log("diálogo:", await fecharDialogo());
const linhas = await pg.$$eval(".painel.ativo .conteudo-subaba:first-child tbody tr", (trs) => trs.map((tr) => [...tr.children].map((c) => c.textContent.trim())));
console.log(linhas.map((l) => l.join(" | ")).join("\n"));
esperado.forEach((e, i) => {
  const l = linhas[i] || [];
  conferir(`linha ${i + 1} ${e.codigo}`, l[1] === e.codigo && l[2] === e.cor && l[3] === e.detectado && l[4] === e.situacao && l[5] === String(e.fotos),
    `esperado: ${e.detectado} / ${e.situacao} / ${e.fotos}`);
});

await pg.click(`${S1} >> tbody tr >> nth=0`);
await pg.waitForTimeout(300);
await pg.screenshot({ path: "/tmp/westsup_aba06_conf.png" });

// filtro
await pg.selectOption(`${S1} >> select`, "Confere");
const nConf = await pg.$$eval(".painel.ativo .conteudo-subaba:first-child tbody tr", (t) => t.length);
conferir("filtro Confere", nConf === esperado.filter((e) => e.situacao === "Confere").length, String(nConf));
await pg.selectOption(`${S1} >> select`, "Todas");

// Excel da conferência
const [dl] = await Promise.all([pg.waitForEvent("download", { timeout: 60000 }), pg.click(`${S1} >> button:has-text('Exportar Excel com fotos')`)]);
const x1 = "/tmp/westsup_aba06_conf.xlsx";
await dl.saveAs(x1);
console.log("xlsx:", dl.suggestedFilename());
await pg.waitForTimeout(300);
if (await pg.$(".dialogo")) console.log("diálogo:", await fecharDialogo());

// ---------------- Vitrine ----------------
await pg.click(".painel.ativo .subaba:has-text('Vitrine')");
await pg.click(`${S2} >> button:has-text('Trazer da Conferência')`);
await pg.waitForTimeout(2000);
if (await pg.$(".dialogo")) console.log("diálogo:", await fecharDialogo());
const nCanvas = await pg.$$eval(".painel.ativo .conteudo-subaba:nth-child(2) canvas", (c) => c.length);
console.log("vitrine: fotos na tela =", nCanvas);
await pg.screenshot({ path: "/tmp/westsup_aba06_vitrine.png" });
const [dl2] = await Promise.all([pg.waitForEvent("download", { timeout: 60000 }), pg.click(`${S2} >> button:has-text('Exportar Excel com fotos (o que está na tela)')`)]);
const x2 = "/tmp/westsup_aba06_vitrine.xlsx";
await dl2.saveAs(x2);
await pg.waitForTimeout(300);
if (await pg.$(".dialogo")) console.log("diálogo:", await fecharDialogo());

// tela cheia
await pg.click(`${S2} >> button:has-text('Vitrine em tela cheia')`);
await pg.waitForTimeout(800);
const nCheia = await pg.$$eval("canvas", (c) => c.length);
await pg.screenshot({ path: "/tmp/westsup_aba06_cheia.png" });
await pg.keyboard.press("Escape");
await pg.waitForTimeout(300);
conferir("tela cheia mostra as fotos", nCheia >= 12, String(nCheia));

// vitrine sozinha (sem a Conferência)
await pg.click(`${S2} >> button:has-text('Limpar vitrine')`);
await pg.click(`${S2} >> button:has-text('Selecionar…') >> nth=0`);
await (await pg.$(`${S2} >> textarea`)).fill("7891000000035\n7891000000011\n000");
await pg.click(`${S2} >> button:has-text('Carregar vitrine')`);
await pg.waitForTimeout(2500);
if (await pg.$(".dialogo")) console.log("diálogo:", await fecharDialogo());
const cartoes = await pg.$$eval(".painel.ativo .conteudo-subaba:nth-child(2) canvas", (c) => c.length);
conferir("vitrine sozinha", cartoes === 2, String(cartoes));

console.log("\n" + execFileSync("python3", ["-c", `
import openpyxl,sys
for c in sys.argv[1:]:
    wb=openpyxl.load_workbook(c)
    for ws in wb:
        print(c, ws.title, ws.dimensions, "imagens:", len(ws._images), "congelar:", ws.freeze_panes, "filtro:", ws.auto_filter.ref)
        for r in ws.iter_rows(values_only=True, max_row=9): print("  ", r)
`, x1, x2]).toString());
conferir("sem erros na página", !erros.length, erros.join("\n"));
await pg.click(".painel.ativo button:has-text('Fechar aba')");
await fechar();
console.log(falhas ? `${falhas} FALHA(S)` : "TUDO OK");
process.exit(falhas ? 1 : 0);
