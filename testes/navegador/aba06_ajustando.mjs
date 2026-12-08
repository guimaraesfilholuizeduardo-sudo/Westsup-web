// Testa as sub-abas "Ajustando Stills" e "Ajustando vistas" (aba 06) no Chrome automático, com pastas do OPFS.
// Os arquivos gerados no site são comparados com os do programa (aba06_ajustando_gerar.py): JPG byte a byte,
// PNG pelos pixels.
// Uso: PW=... node testes/navegador/aba06_ajustando.mjs "<WESTSUP.py>"
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { abrirSite } from "./comum.mjs";

const PY = process.argv[2] || "/mnt/project-files/knowledge/TESTE WESTSUP ALPHA_1.20.25.py";
const T = "/tmp/ajt";
rmSync(T, { recursive: true, force: true });
execFileSync("python3", ["-I", new URL("./aba06_ajustando_gerar.py", import.meta.url).pathname, PY, T]);
const lerPasta = (p) => Object.fromEntries(readdirSync(join(T, p)).map((n) => [n, readFileSync(join(T, p, n)).toString("base64")]));
const orig = { orig: lerPasta("orig"), orig_fb: lerPasta("orig_fb") };
const situacaoFb = JSON.parse(readFileSync(join(T, "fb.json"), "utf8"));

const { pg, erros, fechar } = await abrirSite({ largura: 1600, altura: 1100 });
let falhas = 0;
const conferir = (nome, ok, extra = "") => { console.log((ok ? "OK   " : "FALHA") + " " + nome + (extra ? "  " + extra : "")); if (!ok) falhas++; };

await pg.evaluate(async ({ orig }) => {
  const opfs = await navigator.storage.getDirectory();
  const handles = {};
  for (const nome of ["orig", "prontas", "orig_fb", "prontas_fb"]) {
    await opfs.removeEntry(nome, { recursive: true }).catch(() => {});
    handles[nome] = await opfs.getDirectoryHandle(nome, { create: true });
  }
  for (const [pasta, arqs] of Object.entries(orig)) {
    for (const [arq, b64] of Object.entries(arqs)) {
      const w = await (await handles[pasta].getFileHandle(arq, { create: true })).createWritable();
      await w.write(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))); await w.close();
    }
  }
  window.__fila = [];
  window.showDirectoryPicker = async () => handles[window.__fila.shift()];
  FileSystemDirectoryHandle.prototype.queryPermission = async () => "granted";
  window.__ler = async (nome) => {
    const d = await (await navigator.storage.getDirectory()).getDirectoryHandle(nome);
    const out = {};
    for await (const [n, h] of d.entries()) {
      if (h.kind !== "file") continue;
      const b = new Uint8Array(await (await h.getFile()).arrayBuffer());
      let s = ""; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
      out[n] = btoa(s);
    }
    return out;
  };
}, { orig });
const escolher = (nome) => pg.evaluate((n) => window.__fila.push(n), nome);
const dialogo = async (botao = "primario") => {
  await pg.waitForSelector(".dialogo", { timeout: 15000 });
  const m = await pg.textContent(".dialogo .msg");
  await pg.click(`.dialogo button${botao === "primario" ? ".primario" : `:has-text('${botao}')`}`);
  await pg.waitForTimeout(200);
  return m;
};

/** Compara os arquivos do site com os do programa. */
function comparar(rotulo, site, pastaPy) {
  const dir = join(T, "js_" + pastaPy);
  mkdirSync(dir, { recursive: true });
  for (const [n, b64] of Object.entries(site)) writeFileSync(join(dir, n), Buffer.from(b64, "base64"));
  const esperados = readdirSync(join(T, pastaPy)).sort();
  conferir(`${rotulo}: mesmos nomes`, JSON.stringify(Object.keys(site).sort()) === JSON.stringify(esperados), Object.keys(site).join(", "));
  for (const n of esperados) {
    if (!site[n]) continue;
    const py = readFileSync(join(T, pastaPy, n)), js = readFileSync(join(dir, n));
    if (/\.jpe?g$/i.test(n)) conferir(`${rotulo}: ${n} idêntico byte a byte`, py.equals(js), `${js.length} x ${py.length} bytes`);
    else {
      const r = execFileSync("python3", ["-I", "-c", "import sys\nfrom PIL import Image\na,b=[Image.open(p) for p in sys.argv[1:]]\nprint(a.size==b.size and a.convert('RGB').tobytes()==b.convert('RGB').tobytes())",
        join(T, pastaPy, n), join(dir, n)]).toString().trim();
      conferir(`${rotulo}: ${n} com os mesmos pixels`, r === "True");
    }
  }
}

await pg.click(".item-menu >> nth=5");
await pg.waitForSelector(".painel.ativo textarea");

// ================= Ajustando Stills =================
await pg.click(".painel.ativo .subaba:has-text('Ajustando Stills')");
const S = ".painel.ativo .conteudo-subaba:nth-child(5)";
await pg.click(`${S} button:has-text('Carregar fotos')`);
conferir("sem pasta: pede a pasta", (await dialogo()).includes("Selecione a pasta das fotos originais"));
await escolher("orig"); await pg.click(`${S} button:has-text('Selecionar…') >> nth=0`);
await pg.click(`${S} button:has-text('Carregar fotos')`);
await pg.waitForFunction((s) => document.querySelectorAll(`${s} tbody tr`).length === 3 &&
  [...document.querySelectorAll(`${s} tbody tr td:nth-child(2)`)].every((td) => td.textContent !== "…"), S, { timeout: 10000 });
const linhas = await pg.$$eval(`${S} tbody tr`, (trs) => trs.map((tr) => [...tr.children].map((td) => td.textContent).join(" | ")));
conferir("lista com nome, tamanho e pasta", linhas.join(" ; ") === "a.jpg | 1200 x 900 | orig |  ; b.png | 500 x 700 | orig |  ; c.JPG | 800 x 600 | orig | ", linhas.join(" ; "));
await pg.waitForSelector(`${S} canvas >> nth=1`, { timeout: 15000 });
conferir("prévia antes x depois", (await pg.$$(`${S} canvas`)).length === 2);
conferir("título da pronta", (await pg.textContent(S)).includes("Pronta  ·  928 x 1152 px"));
await pg.fill(`${S} input[type=text] >> nth=4`, "200");   // % da largura
await pg.waitForTimeout(600);
conferir("campo errado aparece na prévia", (await pg.textContent(S)).includes("As porcentagens devem ficar entre 1 e 100."));
await pg.click(`${S} button:has-text('Voltar ao padrão')`);
// mesma pasta das originais: não deixa
await escolher("orig"); await pg.click(`${S} button:has-text('Selecionar…') >> nth=1`);
await pg.click(`${S} button:has-text('Gerar fotos prontas')`);
conferir("Salvar em = originais: avisa", (await dialogo()).includes("não pode ser a mesma pasta"));
await escolher("prontas"); await pg.click(`${S} button:has-text('Selecionar…') >> nth=1`);
await pg.click(`${S} button:has-text('Gerar fotos prontas')`);
conferir("confirmação", (await dialogo()).includes("Gerar 3 foto(s) de 928 x 1152 px em:\nprontas"));
await pg.waitForFunction((s) => document.querySelector(s).textContent.includes("✓ 3 foto(s) prontas"), S, { timeout: 60000 });
comparar("Stills", await pg.evaluate(() => window.__ler("prontas")), "stills");
// gerar de novo: avisa que vai substituir
await pg.click(`${S} button:has-text('Gerar fotos prontas')`);
conferir("avisa substituição", (await dialogo("Não")).includes("3 foto(s) com o mesmo nome já existem lá e serão substituídas"));
// Baixar ZIP da última geração
const [dlS] = await Promise.all([pg.waitForEvent("download", { timeout: 30000 }), pg.click(`${S} button:has-text('Baixar ZIP')`)]);
conferir("ZIP do Stills", /^Ajustando Stills \d{4}-\d\d-\d\d \d\d-\d\d-\d\d\.zip$/.test(dlS.suggestedFilename()), dlS.suggestedFilename());
// Adicionar fotos soltas (sem repetir) e remover com Delete
await pg.setInputFiles(`${S} input[type=file]`, [join(T, "orig", "b.png"), join(T, "stills", "a.jpg")]);
await pg.waitForTimeout(400);
conferir("adicionar fotos soltas", (await pg.$$(`${S} tbody tr`)).length === 5);
await pg.click(`${S} tbody tr >> nth=4`);
await pg.keyboard.press("Delete");
conferir("Delete remove a selecionada", (await pg.$$(`${S} tbody tr`)).length === 4);
await pg.click(`${S} button:has-text('Limpar lista')`);
conferir("Limpar lista", (await pg.$$(`${S} tbody tr`)).length === 0);

// ---------- Fundo branco ----------
await escolher("orig_fb"); await pg.click(`${S} button:has-text('Selecionar…') >> nth=0`);
await pg.click(`${S} button:has-text('Carregar fotos')`);
await pg.waitForFunction((s) => document.querySelectorAll(`${s} tbody tr`).length === 3, S, { timeout: 10000 });
await pg.check(`${S} label:has-text('Deixar o fundo da foto branco') input`);
conferir("fundo branco: tolerância e vãos aparecem", await pg.isVisible(`${S} label:has-text('Limpar também o fundo')`));
const tAnalise = Date.now();
await pg.waitForFunction((s) => [...document.querySelectorAll(`${s} tbody tr td:nth-child(4)`)].every((td) => td.textContent && !td.textContent.includes("analisando")), S, { timeout: 180000 });
const rotulos = await pg.$$eval(`${S} tbody tr`, (trs) => trs.map((tr) => tr.children[0].textContent + "=" + tr.children[3].textContent));
const esperado = Object.entries(situacaoFb).map(([n, st]) => `${n}=${{ ok: "✓ OK", verificar: "⚠ Conferir", falhou: "✕ Não separou" }[st]}`);
conferir("fundo branco: coluna com a situação de cada foto (igual ao programa)", rotulos.join(" ") === esperado.join(" "), `${rotulos.join(" ")} (${((Date.now() - tAnalise) / 1000).toFixed(1)} s)`);
conferir("fundo branco: resumo", (await pg.textContent(S)).includes("✓ 3 OK"));
await pg.waitForFunction((s) => document.querySelector(s).textContent.includes("Seleção  (azul = fundo)"), S, { timeout: 60000 });
conferir("fundo branco: prévia com a seleção e a frase", (await pg.textContent(S)).includes("✓ Produto e fundo separados sem problemas."));
await escolher("prontas_fb"); await pg.click(`${S} button:has-text('Selecionar…') >> nth=1`);
await pg.click(`${S} button:has-text('Gerar fotos prontas')`);
conferir("fundo branco: confirmação avisa a troca", (await dialogo()).includes("O fundo das fotos vai ser trocado (fundo branco ligado)."));
await pg.waitForFunction((s) => document.querySelector(s).textContent.includes("✓ 3 foto(s) prontas"), S, { timeout: 180000 });
comparar("Stills com fundo branco", await pg.evaluate(() => window.__ler("prontas_fb")), "stills_fb");
await pg.uncheck(`${S} label:has-text('Deixar o fundo da foto branco') input`);
await pg.click(`${S} button:has-text('Limpar lista')`);

// ================= Ajustando vistas =================
await pg.click(".painel.ativo .subaba:has-text('Ajustando vistas')");
const V = ".painel.ativo .conteudo-subaba:nth-child(6)";
await escolher("orig"); await pg.click(`${V} button:has-text('Selecionar…') >> nth=0`);
await pg.click(`${V} button:has-text('Carregar fotos')`);
await pg.waitForSelector(`${V} canvas >> nth=1`, { timeout: 15000 });
conferir("vistas: prévia com a borda achada", (await pg.textContent(V)).includes("Original  ·  borda achada e área do corte"));
await pg.click(`${V} button:has-text('Girar 90°')`);
await pg.waitForFunction((s) => document.querySelector(s).textContent.includes("Produto girado"), V, { timeout: 15000 });
conferir("ajuste fino: girada", (await pg.textContent(V)).includes("Esta foto: girada 90°"));
await pg.click(`${V} tbody tr >> nth=1`);
await pg.waitForTimeout(300);
await pg.click(`${V} button:has-text('Corte para a esquerda')`);
await pg.waitForTimeout(500);
conferir("não move o corte quando pega a largura toda", (await pg.textContent(".aviso")).includes("já pega a largura toda") ||
  (await pg.textContent(V)).includes("corte movido à mão"));
await pg.click(`${V} button:has-text('Voltar ao automático')`);
// sem "Salvar em": sai um ZIP
await pg.click(`${V} button:has-text('Gerar fotos prontas')`);
conferir("confirmação do ZIP", (await pg.textContent(".dialogo .msg")).includes("num ZIP baixado"));
const [dlV] = await Promise.all([pg.waitForEvent("download", { timeout: 60000 }), dialogo()]);
const zip = readFileSync(await dlV.path());
// lê o ZIP (sem compressão)
const site = {};
for (let p = 0; zip.readUInt32LE(p) === 0x04034b50;) {
  const tam = zip.readUInt32LE(p + 18), ln = zip.readUInt16LE(p + 26), le = zip.readUInt16LE(p + 28);
  const nome = zip.subarray(p + 30, p + 30 + ln).toString("utf8");
  site[nome] = zip.subarray(p + 30 + ln + le, p + 30 + ln + le + tam).toString("base64");
  p += 30 + ln + le + tam;
}
conferir("ZIP do Vistas", /^Ajustando Vistas .*\.zip$/.test(dlV.suggestedFilename()), dlV.suggestedFilename());
comparar("Vistas", site, "vistas");

conferir("sem erros na página", erros.length === 0, erros.join(" | "));
await fechar();
console.log(falhas ? `${falhas} falha(s)` : "tudo certo");
process.exit(falhas ? 1 : 0);
