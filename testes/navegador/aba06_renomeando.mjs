// Testa a sub-aba "Renomeando vistas" (aba 06) no Chrome automático, com pastas do OPFS.
// Uso: PW=... node testes/navegador/aba06_renomeando.mjs
import { execFileSync } from "node:child_process";
import { abrirSite } from "./comum.mjs";

const { pg, erros, fechar } = await abrirSite({ largura: 1600, altura: 1000 });
let falhas = 0;
const conferir = (nome, ok, extra = "") => { console.log((ok ? "OK   " : "FALHA") + " " + nome + (extra ? "  " + extra : "")); if (!ok) falhas++; };

// fotos de verdade (PNG pequeno) para as miniaturas
const png = execFileSync("python3", ["-c", `
import io,sys,base64
from PIL import Image
for cor in [(200,30,30),(30,30,200),(30,160,60),(240,200,0)]:
    b=io.BytesIO(); Image.new("RGB",(60,80),cor).save(b,"PNG"); print(base64.b64encode(b.getvalue()).decode())
`]).toString().trim().split("\n");
const PASTA1 = { "789100_2.png": 0, "789100_1.png": 1, "789100 Verso.png": 2, "ABC-1_1.png": 3, "ABC-1_3.png": 0, "notas.txt": -1 };
const PASTA2 = { "789100_3.png": 3, "XYZ.png": 1 };
const DESTINO = { "789100_1.png": 2, "outro_1.png": 0 };

await pg.evaluate(async ({ png, pastas }) => {
  const opfs = await navigator.storage.getDirectory();
  const handles = {};
  for (const [nome, arquivos] of Object.entries(pastas)) {
    await opfs.removeEntry(nome, { recursive: true }).catch(() => {});
    const d = await opfs.getDirectoryHandle(nome, { create: true });
    for (const [arq, k] of Object.entries(arquivos)) {
      const w = await (await d.getFileHandle(arq, { create: true })).createWritable();
      await w.write(k < 0 ? "texto" : Uint8Array.from(atob(png[k]), (c) => c.charCodeAt(0))); await w.close();
    }
    handles[nome] = d;
  }
  window.__fila = [];
  window.showDirectoryPicker = async () => handles[window.__fila.shift()];
  FileSystemDirectoryHandle.prototype.queryPermission = async () => "granted";
  window.__listar = async (nome) => {
    const d = await (await navigator.storage.getDirectory()).getDirectoryHandle(nome);
    const out = [];
    const andar = async (dir, pre) => { for await (const [n, h] of dir.entries()) { if (h.kind === "directory") await andar(h, pre + n + "/"); else out.push(pre + n); } };
    await andar(d, "");
    return out.sort();
  };
}, { png, pastas: { rv1: PASTA1, rv2: PASTA2, rvdest: DESTINO, rvdest2: {} } });

const escolher = (nome) => pg.evaluate((n) => window.__fila.push(n), nome);
const listar = (nome) => pg.evaluate((n) => window.__listar(n), nome);
const dialogo = async () => { await pg.waitForSelector(".dialogo", { timeout: 5000 }); const m = await pg.textContent(".dialogo .msg"); await pg.click(".dialogo button.primario"); await pg.waitForTimeout(200); return m; };

await pg.click(".item-menu >> nth=5");
await pg.waitForSelector(".painel.ativo textarea");
await pg.click(".painel.ativo .subaba:has-text('Renomeando vistas')");
const S = ".painel.ativo .conteudo-subaba:nth-child(3)";
await escolher("rv1"); await pg.click(`${S} button:has-text('Selecionar…') >> nth=0`);
await escolher("rv2"); await pg.click(`${S} button:has-text('Selecionar…') >> nth=1`);
await pg.click(`${S} button:has-text('Carregar fotos')`);
await pg.waitForTimeout(1500);
const linhas = async (sel = S) => pg.$$eval(`${sel} .linha-vista`, (ls) => ls.map((l) => [l.querySelector(".ref").textContent,
  [...l.querySelectorAll(".celula-vista")].map((c) => c.querySelector(".arquivo").title + " " + (c.querySelector(".rotulo,.etiqueta")?.textContent || "")).join(" | ")]));
console.log((await linhas()).map((l) => l.join(": ")).join("\n"));
const l0 = await linhas();
conferir("3 referências", l0.length === 3, l0.map((l) => l[0]).join(","));
conferir("ordem 789100", l0.find((l) => l[0] === "789100")?.[1] === "789100_1.png 1ª  →  _1.png | 789100_2.png 2ª  →  _2.png | 789100_3.png 3ª  →  _3.png | 789100 Verso.png 4ª  →  _4.png");
const nCanvas = await pg.$$eval(`${S} .caixa-foto canvas`, (c) => c.length);
conferir("miniaturas carregadas", nCanvas === 7, String(nCanvas));
console.log("resumo:", await pg.textContent(`${S} .linha span.sub >> nth=0`));
await pg.screenshot({ path: "/tmp/westsup_aba06_rv.png" });

// mexer: seta → na 1ª foto do 789100 e desconsiderar a foto XYZ
const linha789 = `${S} .linha-vista:has(.ref:text-is('789100'))`;
await pg.click(`${linha789} .celula-vista >> nth=0 >> button:has-text('→')`);
await pg.click(`${S} .linha-vista:has(.ref:text-is('XYZ')) .celula-vista >> nth=0 >> button:has-text('Desconsiderar')`);
console.log("depois de mexer:", (await linhas()).map((l) => l.join(": ")).join("\n  "));

// renomear nas próprias pastas
await pg.click(`${S} button:has-text('Renomear fotos')`);
console.log("pergunta:", await dialogo());
await pg.waitForTimeout(1500);
if (await pg.$(".dialogo")) console.log("aviso:", await dialogo());
const r1 = await listar("rv1"), r2 = await listar("rv2");
console.log("rv1:", r1.join(", "), "\nrv2:", r2.join(", "));
conferir("renomeou rv1", JSON.stringify(r1) === JSON.stringify(["789100_1.png", "789100_2.png", "789100_4.png", "ABC-1_1.png", "ABC-1_2.png", "notas.txt"]));
conferir("renomeou rv2", JSON.stringify(r2) === JSON.stringify(["789100_3.png", "XYZ.png"]));

// desfazer
await pg.click(`${S} button:has-text('Desfazer última vez')`);
await dialogo();
await pg.waitForTimeout(1500);
conferir("desfez rv1", JSON.stringify(await listar("rv1")) === JSON.stringify(Object.keys(PASTA1).sort()), (await listar("rv1")).join(", "));
conferir("desfez rv2", JSON.stringify(await listar("rv2")) === JSON.stringify(Object.keys(PASTA2).sort()));

// copiar para um destino (com foto antiga lá)
await escolher("rvdest"); await pg.click(`${S} button:has-text('Selecionar…') >> nth=4`);
await pg.waitForTimeout(300);
await pg.click(`${S} button:has-text('Renomear fotos')`);
console.log("pergunta:", await dialogo());
console.log("antigas:", await dialogo());
await pg.waitForTimeout(1500);
if (await pg.$(".dialogo")) console.log("aviso:", await dialogo());
const d1 = await listar("rvdest");
console.log("destino:", d1.join(", "));
conferir("copiou para o destino", d1.filter((n) => !n.startsWith("_versoes")).join(",") === "789100_1.png,789100_2.png,789100_3.png,789100_4.png,ABC-1_1.png,ABC-1_2.png,outro_1.png"
  && d1.some((n) => n.startsWith("_versoes_anteriores/") && n.endsWith("/789100_1.png")));
conferir("originais intactas", JSON.stringify(await listar("rv1")) === JSON.stringify(Object.keys(PASTA1).sort()));
await pg.click(`${S} button:has-text('Desfazer última vez')`);
await dialogo();
await pg.waitForTimeout(1000);
conferir("desfez a cópia", JSON.stringify(await listar("rvdest")) === JSON.stringify(Object.keys(DESTINO).sort()), (await listar("rvdest")).join(", "));

// relatório
const [dl] = await Promise.all([pg.waitForEvent("download"), pg.click(`${S} button:has-text('Gerar relatório (Excel)')`)]);
await dl.saveAs("/tmp/westsup_rel_vistas.xlsx");
console.log(execFileSync("python3", ["-c", `
import openpyxl
wb=openpyxl.load_workbook("/tmp/westsup_rel_vistas.xlsx")
for ws in wb:
    print(ws.title, ws.dimensions, ws.freeze_panes, ws.auto_filter.ref)
    for r in ws.iter_rows(values_only=True): print("  ", r)
`]).toString());

// ordem da planilha + filtro + tela cheia
await pg.click(`${S} button:has-text('Ordem da planilha')`);
await pg.fill(".dialogo textarea", "XYZ\n999\n789100");
await pg.click(".dialogo button:has-text('Aplicar ordem')");
await pg.waitForTimeout(500);
const lo = (await linhas()).map((l) => l[0]);
conferir("ordem da planilha", lo.join(",") === "XYZ,999,789100,ABC-1", lo.join(","));
await pg.selectOption(`${S} select`, "Da lista, sem fotos");
await pg.waitForTimeout(300);
conferir("filtro sem fotos", (await linhas()).map((l) => l[0]).join(",") === "999");
await pg.selectOption(`${S} select`, "Todas");
await pg.click(`${S} button:has-text('Tela cheia')`);
await pg.waitForTimeout(800);
const nCheia = await pg.$$eval(".tela-cheia-vistas .caixa-foto canvas", (c) => c.length);
await pg.screenshot({ path: "/tmp/westsup_aba06_rv_cheia.png" });
conferir("tela cheia", nCheia === 7, String(nCheia));
await pg.keyboard.press("Escape");
await pg.waitForTimeout(300);
conferir("saiu da tela cheia", !await pg.$(".tela-cheia-vistas"));

// bússola de SKUs: junta só pelos SKUs colados; o resto fica de fora
await pg.click(`${S} button:has-text('Bússola de SKUs') >> nth=0`);
await pg.fill(".dialogo textarea", "XYZ\n789\n789100");
await pg.click(".dialogo button:has-text('Ligar bússola')");
await pg.waitForSelector(".dialogo .msg");
const fora = await dialogo();
const lb = await linhas();
conferir("bússola: linhas na ordem colada", lb.map((l) => l[0]).join(",") === "XYZ,789,789100", lb.map((l) => l[0]).join(","));
conferir("bússola: 789100 com as 4 fotos", lb[2]?.[1].split(" | ").length === 4, lb[2]?.[1]);
conferir("bússola: aviso do que ficou de fora", fora.startsWith("2 foto(s) das pastas não são de nenhum SKU colado") && fora.includes("ABC-1_1.png"), fora);
conferir("bússola: botões ligados e resumo", await pg.$$eval(`${S} button`, (b) => b.filter((x) => x.textContent === "🧭  Bússola: 3 SKU(s)" && x.classList.contains("primario")).length) === 2
  && (await pg.textContent(S)).includes("🧭 bússola   ·   2 foto(s) fora da bússola"));
await pg.screenshot({ path: "/tmp/westsup_aba06_bussola.png" });
await pg.click(`${S} button:has-text('Bússola: 3') >> nth=0`);
await pg.screenshot({ path: "/tmp/westsup_aba06_bussola_janela.png" });
await pg.click(".dialogo button:has-text('Desligar bússola')");
await pg.waitForFunction(() => [...document.querySelectorAll(".painel.ativo .linha-vista .ref")].map((r) => r.textContent).join() === "789100,ABC-1,XYZ", null, { timeout: 5000 }).catch(() => {});
conferir("bússola desligada: ordem alfabética de volta", (await linhas()).map((l) => l[0]).join(",") === "789100,ABC-1,XYZ", (await linhas()).map((l) => l[0]).join(","));

// dois destinos: cada foto escolhe D1 / D2
await pg.selectOption(`${S} select`, "Todas");
await escolher("rvdest2"); await pg.click(`${S} button:has-text('Selecionar…') >> nth=5`);
await pg.waitForTimeout(300);
await pg.click(`${S} button:has-text('Restantes → D1')`);
await pg.waitForTimeout(200);
await pg.click(`${linha789} .celula-vista >> nth=0 >> button:has-text('→ D2')`);
await pg.click(`${S} .linha-vista:has(.ref:text-is('ABC-1')) button:has-text('Tudo → D2')`);
await pg.waitForTimeout(200);
await pg.screenshot({ path: "/tmp/westsup_aba06_rv_d1d2.png" });
await pg.click(`${S} button:has-text('Renomear fotos')`);
console.log("pergunta:", await dialogo());
if (await pg.$(".dialogo")) console.log("antigas:", await dialogo());
await pg.waitForTimeout(1500);
if (await pg.$(".dialogo")) console.log("aviso:", await dialogo());
const e1 = (await listar("rvdest")).filter((n) => !n.startsWith("_versoes")), e2 = await listar("rvdest2");
console.log("D1:", e1.join(", "), "\nD2:", e2.join(", "));
conferir("D1", e1.join(",") === "789100_1.png,789100_2.png,789100_3.png,789100_4.png,outro_1.png");
conferir("D2", e2.join(",") === "789100_1.png,ABC-1_1.png,ABC-1_2.png");

conferir("sem erros na página", !erros.length, erros.join("\n"));
await fechar();
console.log(falhas ? `${falhas} FALHA(S)` : "TUDO OK");
process.exit(falhas ? 1 : 0);
