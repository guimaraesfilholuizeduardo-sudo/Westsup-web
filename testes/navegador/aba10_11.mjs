// Testa as abas 10 (Extraindo Fotos) e 11 (Separando por Final) no Chrome automático, com pastas do OPFS.
// Uso: PW=... node testes/navegador/aba10_11.mjs
import { execFileSync } from "node:child_process";
import { abrirSite } from "./comum.mjs";

const { pg, erros, fechar } = await abrirSite();
let falhas = 0;
const conferir = (nome, ok, extra = "") => { console.log((ok ? "OK   " : "FALHA") + " " + nome + (extra && !ok ? "  " + extra : "")); if (!ok) falhas++; };
const P = ".painel.ativo";

await pg.evaluate(async (pastas) => {
  const opfs = await navigator.storage.getDirectory();
  const handles = {};
  for (const [nome, arquivos] of Object.entries(pastas)) {
    await opfs.removeEntry(nome, { recursive: true }).catch(() => {});
    handles[nome] = await opfs.getDirectoryHandle(nome, { create: true });
    for (const [rel, conteudo] of Object.entries(arquivos)) {
      const partes = rel.split("/");
      let d = handles[nome];
      for (const p of partes.slice(0, -1)) d = await d.getDirectoryHandle(p, { create: true });
      const w = await (await d.getFileHandle(partes.at(-1), { create: true })).createWritable();
      await w.write(conteudo); await w.close();
    }
  }
  window.__fila = [];
  window.showDirectoryPicker = async () => handles[window.__fila.shift()];
  FileSystemDirectoryHandle.prototype.queryPermission = async () => "granted";
  window.__abertas = [];
  window.open = (u) => { window.__abertas.push(u); };
  window.__ler = async (nome) => {
    const out = {};
    const andar = async (dir, pre) => { for await (const [n, h] of dir.entries()) { if (h.kind === "directory") await andar(h, pre + n + "/"); else out[pre + n] = await (await h.getFile()).text(); } };
    await andar(handles[nome], "");
    return Object.fromEntries(Object.entries(out).sort());
  };
}, {
  a: { "ABC123.jpg": "zero", "ABC123_01.jpg": "um", "ABC123_02.jpg": "dois", "XYZ_01.jpg": "x1", "3064_100_1.jpg": "outro sku", "DUV-1.jpg": "duvida", "ABC123_01 (2).jpg": "copia", "notas.txt": "n" },
  b: { "ABC123_02.jpg": "dois", "XYZ_01.jpg": "x1 diferente", "ABC123_1.jpg": "curto", "sub/ABC123_05.jpg": "cinco" },
  destino: { "ABC123_01.jpg": "um", "XYZ_01.jpg": "antigo" },
});
const escolher = async (nome, n) => { await pg.evaluate((x) => window.__fila.push(x), nome); await pg.click(`${P} button:has-text('Selecionar…') >> nth=${n}`); };
const tabela = () => pg.$$eval(`${P} tbody tr`, (tr) => tr.map((t) => [...t.children].map((c) => c.textContent).join(" | ")));
const dialogo = async (botao = "primario") => { await pg.waitForSelector(".dialogo", { timeout: 5000 }); const m = await pg.textContent(".dialogo .msg"); await pg.click(botao === "primario" ? ".dialogo button.primario" : `.dialogo button:has-text('${botao}')`); return m; };
const esperar = async (f, arg) => { try { await pg.waitForFunction(f, arg, { timeout: 5000 }); return true; } catch { return false; } };
const textoNaTela = (t) => esperar((x) => document.querySelector(".painel.ativo").textContent.includes(x), t);
const lerZip = async (acao) => {
  const [dl] = await Promise.all([pg.waitForEvent("download"), acao()]);
  const r = execFileSync("python3", ["-I", "-c", "import sys,zipfile,json\nz=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None\nprint(json.dumps({n:z.read(n).decode() for n in z.namelist()}))", await dl.path()], { encoding: "utf8" });
  return [dl.suggestedFilename(), JSON.parse(r)];
};
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------------- aba 10 ----------------
await pg.click(".item-menu:has-text('Extraindo Fotos')");
await pg.waitForSelector(`${P} textarea`);
await escolher("a", 0);
await escolher("b", 1);
await pg.fill(`${P} textarea`, "ABC123_02\n3064\nDUV\nNADA\nABC123_02\nXYZ_01");
await textoNaTela("linha(s) prontas");
let t = await tabela();
console.log(t.join("\n"));
conferir("ABC123_02: cópia idêntica vai uma vez só", t.some((l) => l.includes("Linha 1 | ABC123_02 | sim · 1 | OK · 1 foto(s)")));
conferir("3064 não pega 3064_100_1", t.some((l) => l.includes("Linha 2 | 3064 | não | ✕ Sem fotos (1 parecida(s) de fora)")));
conferir("linha repetida", t.some((l) => l.includes("Repetida (igual à linha 1)")));
conferir("XYZ_01 com 2 fotos diferentes fica para conferir", t.some((l) => /Linha 6.*⚠ Conferir · 2 foto\(s\), 2 em dúvida/.test(l)));
await pg.dblclick(`${P} tr[data-id=L3] td >> nth=3`);
conferir("duplo clique aprova a linha", await textoNaTela("✓ Conferida · 1 foto(s)"));
await pg.dblclick(`${P} tr[data-id=F3_0] td >> nth=3`);
conferir("duplo clique na foto abre a foto", await pg.evaluate(() => window.__abertas.length) === 1);
await pg.click(`${P} tr[data-id=L1] td >> nth=0 >> span`);
conferir("seta abre a linha 1", (await tabela()).some((l) => l.includes("vai uma vez só")));
await pg.screenshot({ path: "/tmp/westsup_aba10.png" });
await pg.context().grantPermissions(["clipboard-read", "clipboard-write"]);
await pg.click(`${P} button:has-text('Copiar o que faltou')`);
await pg.waitForSelector(".aviso");
conferir("copiar o que faltou", (await pg.evaluate(() => navigator.clipboard.readText())).replace(/\r/g, "").trim() === "3064\nNADA\nXYZ_01", await pg.evaluate(() => navigator.clipboard.readText()));
let pergunta;
let [nomeZip, dentro] = await lerZip(async () => { await pg.click(`${P} button:has-text('Baixar ZIP')`); pergunta = await dialogo(); });
conferir("pergunta antes do ZIP", pergunta.startsWith("2 foto(s) vão para o ZIP.") && pergunta.includes("⚠ 1 linha(s) para conferir") && pergunta.includes("✕ 2 linha(s) sem fotos"), pergunta);
conferir("ZIP da aba 10", /^Extraindo Fotos \d{4}-\d\d-\d\d \d\d-\d\d-\d\d\.zip$/.test(nomeZip) && igual(dentro, { "ABC123_02.jpg": "dois", "DUV-1.jpg": "duvida" }), nomeZip + JSON.stringify(dentro));
await pg.click(`${P} button:has-text('Aprovar todas')`);
await dialogo();
await textoNaTela("✓ Conferida · 2 foto(s)");
[, dentro] = await lerZip(async () => { await pg.click(`${P} button:has-text('Baixar ZIP')`); await dialogo(); });
conferir("nomes iguais ganham (2) no ZIP", igual(dentro, { "ABC123_02.jpg": "dois", "DUV-1.jpg": "duvida", "XYZ_01.jpg": "x1", "XYZ_01 (2).jpg": "x1 diferente" }), JSON.stringify(dentro));
await pg.click(`${P} label:has-text('Incluir subpastas')`);
await pg.fill(`${P} textarea`, "ABC123");
conferir("subpastas entram", await textoNaTela("ABC123_05.jpg"));
await pg.click(`${P} button:has-text('Limpar coluna')`);
conferir("limpar coluna", await esperar(() => !document.querySelectorAll(".painel.ativo tbody tr").length));

// ---------------- aba 11 ----------------
await pg.click(".item-menu:has-text('Separando por Final')");
await pg.waitForSelector(`${P} button:has-text('Baixar ZIP')`);
await escolher("a", 0);
await escolher("b", 1);
await textoNaTela("_01: 3");
t = await tabela();
console.log(t.join("\n"));
conferir("_01: os que vão e os de fora", igual(t, ["ABC123_01 (2).jpg | _01 | 1 | ✕ de fora: termina com \"(2)\" depois do _01 (cópia de download?): não termina com o final",
  "ABC123_01.jpg | _01 | 1 | ✓ vai", "XYZ_01.jpg | _01 | 1 | ✓ vai", "XYZ_01.jpg | _01 | 2 | ⚠ outra foto DIFERENTE tem o mesmo nome: esta vai como \"XYZ_01 (2).jpg\""]), t.join("\n"));
await pg.click(`${P} label:has-text('Aceitar _1')`);
conferir("aceitar _1 como _01", await textoNaTela("ABC123_1.jpg"));
await pg.selectOption(`${P} select`, "Só as de fora");
conferir("filtro", (await tabela()).length === 1);
await pg.selectOption(`${P} select`, "Todas");
await pg.click(`${P} label:has-text('Aceitar _1')`);
await textoNaTela("_01: 3");
[nomeZip, dentro] = await lerZip(async () => { await pg.click(`${P} button.primario`); await dialogo(); });
conferir("só ZIP", nomeZip.startsWith("Separando por Final ") && igual(dentro, { "ABC123_01.jpg": "um", "XYZ_01.jpg": "x1", "XYZ_01 (2).jpg": "x1 diferente" }), JSON.stringify(dentro));
await escolher("destino", 4);
await pg.click(`${P} label:has-text('Baixar também como ZIP')`);
await esperar(() => document.querySelector(".painel.ativo .primario").textContent.includes("Copiar e baixar ZIP"));
let avisoCopia;
[, dentro] = await lerZip(async () => { await pg.click(`${P} button:has-text('Copiar e baixar ZIP')`); await dialogo(); await textoNaTela("Copiando"); await pg.waitForSelector(".dialogo:has-text('DIFERENTE')"); avisoCopia = await dialogo(); });
conferir("aviso do (2) no destino", avisoCopia.includes("ganharam \"(2)\""), avisoCopia);
const destino = await pg.evaluate(() => window.__ler("destino"));
conferir("destino: nada sobrescrito", igual(destino, { "ABC123_01.jpg": "um", "XYZ_01 (2).jpg": "x1", "XYZ_01 (3).jpg": "x1 diferente", "XYZ_01.jpg": "antigo" }) ||
  igual(destino, { "ABC123_01.jpg": "um", "XYZ_01 (2) (2).jpg": "x1 diferente", "XYZ_01 (2).jpg": "x1", "XYZ_01.jpg": "antigo" }), JSON.stringify(destino));
conferir("status final", await textoNaTela("2 foto(s) copiadas para o destino · 1 já estavam lá (iguais, puladas)"), await pg.textContent(`${P} .barra`));
await pg.screenshot({ path: "/tmp/westsup_aba11.png" });
await escolher("a", 4);
await pg.click(`${P} button.primario`);
conferir("destino não pode ser pasta de origem", (await dialogo()).includes("é uma das pastas das fotos"));
conferir("originais intactas", igual(Object.keys(await pg.evaluate(() => window.__ler("b"))), ["ABC123_02.jpg", "ABC123_1.jpg", "XYZ_01.jpg", "sub/ABC123_05.jpg"]));
await pg.fill(`${P} input[aria-label='Termina com']`, "01");
conferir("aviso do final sem _", await textoNaTela("digite _01."));

conferir("sem erros na página", !erros.length, erros.join("\n"));
await fechar();
console.log(falhas ? `${falhas} FALHA(S)` : "TUDO OK");
process.exit(falhas ? 1 : 0);
