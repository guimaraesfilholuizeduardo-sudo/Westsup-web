// Testa a sub-aba "Separando vistas" (aba 06) no Chrome automático, com pastas do OPFS.
// Uso: PW=... node testes/navegador/aba06_separando.mjs
import { execFileSync } from "node:child_process";
import { abrirSite } from "./comum.mjs";

const { pg, erros, fechar } = await abrirSite({ largura: 1600, altura: 1000 });
let falhas = 0;
const conferir = (nome, ok, extra = "") => { console.log((ok ? "OK   " : "FALHA") + " " + nome + (extra ? "  " + extra : "")); if (!ok) falhas++; };
const png = execFileSync("python3", ["-c", `
import io,base64
from PIL import Image
for cor in [(200,30,30),(30,30,200),(30,160,60)]:
    b=io.BytesIO(); Image.new("RGB",(60,80),cor).save(b,"PNG"); print(base64.b64encode(b.getvalue()).decode())
`]).toString().trim().split("\n");
const SP1 = { "111_1.png": 0, "111_2.png": 1, "111_3.png": 2, "222_1.png": 1, "222_2.png": 0 };
const SPA = { "111_1.png": 2 };

await pg.evaluate(async ({ png, pastas }) => {
  const opfs = await navigator.storage.getDirectory();
  const handles = {};
  for (const [nome, arquivos] of Object.entries(pastas)) {
    await opfs.removeEntry(nome, { recursive: true }).catch(() => {});
    const d = await opfs.getDirectoryHandle(nome, { create: true });
    for (const [arq, k] of Object.entries(arquivos)) {
      const w = await (await d.getFileHandle(arq, { create: true })).createWritable();
      await w.write(Uint8Array.from(atob(png[k]), (c) => c.charCodeAt(0))); await w.close();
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
}, { png, pastas: { sp1: SP1, spA: SPA, spB: {} } });
const escolher = (nome) => pg.evaluate((n) => window.__fila.push(n), nome);
const listar = async (nome) => (await pg.evaluate((n) => window.__listar(n), nome)).map((n) => n.replace(/^_versoes_anteriores\/[^/]+\//, "_v/"));
const dialogo = async () => { await pg.waitForSelector(".dialogo", { timeout: 5000 }); const m = await pg.textContent(".dialogo .msg"); await pg.click(".dialogo button.primario"); await pg.waitForTimeout(200); return m; };

await pg.click(".item-menu >> nth=5");
await pg.waitForSelector(".painel.ativo textarea");
await pg.click(".painel.ativo .subaba:has-text('Separando vistas')");
const S = ".painel.ativo .conteudo-subaba:nth-child(4)";
await escolher("sp1"); await pg.click(`${S} button:has-text('Selecionar…') >> nth=0`);
await escolher("spA"); await pg.click(`${S} button:has-text('Selecionar…') >> nth=4`);
await escolher("spB"); await pg.click(`${S} button:has-text('Selecionar…') >> nth=5`);
await pg.click(`${S} button:has-text('Carregar fotos')`);
await pg.waitForTimeout(1500);
conferir("2 referências", (await pg.$$(`${S} .linha-vista`)).length === 2);
conferir("miniaturas", (await pg.$$(`${S} .caixa-foto canvas`)).length === 5);

await pg.click(`${S} button:has-text('Restantes → A')`);
const l111 = `${S} .linha-vista:has(.ref:text-is('111'))`;
await pg.click(`${l111} .celula-vista >> nth=1 >> button:has-text('Enviar p/ spB')`);
await pg.click(`${l111} .celula-vista >> nth=2 >> button:has-text('Desconsiderar')`);
await pg.waitForTimeout(200);
console.log("resumo:", await pg.textContent(`${S} .linha span.sub >> nth=0`));
await pg.screenshot({ path: "/tmp/westsup_aba06_sp.png" });

await pg.click(`${S} button:has-text('Enviar fotos')`);
console.log("pergunta:", await dialogo());
console.log("repetidas:", await dialogo());
await pg.waitForTimeout(1200);
if (await pg.$(".dialogo")) console.log("aviso:", await dialogo());
conferir("destino A", (await listar("spA")).join(",") === "111_1.png,222_1.png,222_2.png,_v/111_1.png", (await listar("spA")).join(","));
conferir("destino B", (await listar("spB")).join(",") === "111_2.png");
conferir("origem intacta", (await listar("sp1")).length === 5);
await pg.click(`${S} button:has-text('Desfazer último envio')`);
await dialogo();
await pg.waitForTimeout(800);
conferir("desfez A", (await listar("spA")).join(",") === "111_1.png", (await listar("spA")).join(","));
conferir("desfez B", (await listar("spB")).join(",") === "");

// modo mover
await pg.check(`${S} label:has-text('Mover as fotos') input`);
await pg.click(`${S} button:has-text('Mover fotos (Ctrl+X)')`);
console.log("pergunta mover:", (await dialogo()).split("\n")[0]);
await dialogo();
await pg.waitForTimeout(1200);
if (await pg.$(".dialogo")) console.log("aviso:", await dialogo());
conferir("moveu: origem só com a desconsiderada", (await listar("sp1")).join(",") === "111_3.png", (await listar("sp1")).join(","));
conferir("lista encolheu", (await pg.$$(`${S} .celula-vista`)).length === 1);
await pg.click(`${S} button:has-text('Desfazer último envio')`);
await dialogo();
await pg.waitForTimeout(1000);
conferir("devolveu", JSON.stringify(await listar("sp1")) === JSON.stringify(Object.keys(SP1).sort()), (await listar("sp1")).join(","));
conferir("A como antes", (await listar("spA")).join(",") === "111_1.png");
conferir("lista voltou", (await pg.$$(`${S} .celula-vista`)).length === 5);

// filtro e tela cheia
await pg.selectOption(`${S} select`, "Com desconsideradas");
await pg.waitForTimeout(200);
conferir("filtro", (await pg.$$(`${S} .linha-vista`)).length === 1);
await pg.selectOption(`${S} select`, "Todas");
await pg.click(`${S} button:has-text('Tela cheia')`);
await pg.waitForTimeout(600);
conferir("tela cheia", (await pg.$$(".tela-cheia-vistas .caixa-foto canvas")).length === 5);
await pg.keyboard.press("Escape");
conferir("sem erros na página", !erros.length, erros.join("\n"));
await fechar();
console.log(falhas ? `${falhas} FALHA(S)` : "TUDO OK");
process.exit(falhas ? 1 : 0);
