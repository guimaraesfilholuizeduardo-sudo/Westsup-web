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
  for (const nome of ["orig", "prontas", "orig_fb", "prontas_fb", "prontas_fb2"]) {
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

// ---------- Editor "Conferir fundo branco" ----------
// Tudo com o mouse e o teclado de verdade; as coordenadas exatas que o editor usou são anotadas para o
// Python refazer igual (aba06_editor_replay.py) e as fotos prontas são comparadas byte a byte.
await pg.dblclick(`${S} tbody tr >> nth=0`);
await pg.waitForSelector(".editor-fundo", { timeout: 10000 });
const ED = ".editor-fundo";
const editorPronto = () => pg.waitForFunction(() => { const e = document.querySelector(".editor-fundo")?.__editor; return e && e.foto && !e.ocupado; }, null, { timeout: 180000 });
await editorPronto();
await pg.evaluate(() => {
  const ed = () => document.querySelector(".editor-fundo").__editor;
  // ponto da foto (fração da largura/altura) -> ponto inteiro da página
  window.__tela = (fx, fy) => { const e = ed(), r = e.area.getBoundingClientRect();
    return [Math.round(r.left + e._ox + fx * e.foto.largura * e.escala), Math.round(r.top + e._oy + fy * e.foto.altura * e.escala)]; };
  // ponto da página -> coordenada da seleção, do mesmo jeito que o editor calcula no clique
  window.__masc = (X, Y) => { const e = ed(), r = e.area.getBoundingClientRect(); return e._paraMascara(X - r.left, Y - r.top); };
  window.__raio = () => { const e = ed(); return Math.max(0.5, e.tamPincel / 2 / e.escala * e.mascara.largura / e.foto.largura); };
  window.__sens = () => ed()._sens();
});
const tela = (fx, fy) => pg.evaluate(([a, b]) => window.__tela(a, b), [fx, fy]);
const masc = (p) => pg.evaluate(([a, b]) => window.__masc(a, b), p);
conferir("editor: abre a foto 1 de 3", (await pg.textContent(ED)).includes("f1.jpg   ·   foto 1 de 3"));
conferir("editor: frase da situação", (await pg.textContent(ED)).includes("(Seleção: azul = fundo que vai ficar branco"));
const ops = { _fim: {} };
const f1 = (ops["f1.jpg"] = []);
// contornar o produto (com folga), fechando com Enter
await pg.click(`${ED} button:has-text('Contornar o produto')`);
const cont = [];
for (const [a, b] of [[0.1, 0.08], [0.9, 0.08], [0.92, 0.95], [0.08, 0.94]]) {
  const p = await tela(a, b);
  cont.push(await masc(p));
  await pg.mouse.click(...p);
}
conferir("editor: contorno com 4 pontos", (await pg.evaluate(() => document.querySelector(".editor-fundo").__editor.pontos.length)) === 4);
f1.push({ tipo: "contornar", pontos: cont, sens: await pg.evaluate(() => window.__sens()) });
await pg.keyboard.press("Enter");
await pg.waitForTimeout(100);
await editorPronto();
// varinha com o botão direito (= produto) no fundo e Ctrl+Z (não fica)
await pg.click(`${ED} button:has-text('Varinha')`);
await pg.mouse.click(...(await tela(0.05, 0.05)), { button: "right" });
await editorPronto();
await pg.keyboard.press("Control+z");
// varinha (fundo) no meio do produto
const pv = await tela(0.5, 0.6);
f1.push({ tipo: "varinha", ...Object.fromEntries((await masc(pv)).map((v, k) => [k ? "my" : "mx", v])), produto: false, sens: await pg.evaluate(() => window.__sens()) });
await pg.mouse.click(...pv);
await editorPronto();
// laço (produto) fechado com duplo clique
await pg.click(`${ED} button:has-text('Laço')`);
await pg.click(`${ED} button:has-text('Produto (fica na foto)')`);
const laco = [];
const pl = [[0.45, 0.55], [0.6, 0.56], [0.58, 0.68]];
for (const [a, b] of pl) { const p = await tela(a, b); laco.push(await masc(p)); await pg.mouse.click(...p); }
const pd = await tela(0.46, 0.67);
laco.push(await masc(pd));
await pg.mouse.dblclick(...pd);
f1.push({ tipo: "laco", pontos: laco, produto: true });
// pincel (fundo): aperta, arrasta por 3 pontos e solta
await pg.click(`${ED} button:has-text('Pincel')`);
await pg.click(`${ED} button:has-text('Fundo (fica branco)')`);
const raio = await pg.evaluate(() => window.__raio());
const pts = [];
const caminho = [[0.3, 0.3], [0.35, 0.33], [0.42, 0.31], [0.47, 0.36]];
const p0 = await tela(...caminho[0]);
await pg.mouse.move(...p0);
await pg.mouse.down();
pts.push([...(await masc(p0)), raio]);
for (const c of caminho.slice(1)) { const p = await tela(...c); pts.push([...(await masc(p)), raio]); await pg.mouse.move(...p); }
await pg.mouse.up();
f1.push({ tipo: "pincel", tinta: 0, pts });
conferir("editor: desfazer guarda os passos", (await pg.evaluate(() => document.querySelector(".editor-fundo").__editor.desfazer.length)) === 4);
// vistas e zoom
await pg.click(`${ED} button:has-text('Resultado')`);
await pg.waitForFunction(() => document.querySelector(".editor-fundo").__editor._resultado, null, { timeout: 120000 });
conferir("editor: vista Resultado", true);
await pg.click(`${ED} button:has-text('Seleção')`);
await pg.mouse.move(...(await tela(0.5, 0.5)));
await pg.keyboard.down("Control"); await pg.mouse.wheel(0, -100); await pg.keyboard.up("Control");
await pg.waitForTimeout(100);
conferir("editor: Ctrl + rodinha dá zoom", (await pg.textContent(ED)).includes("Zoom 125%"));
await pg.keyboard.press("Control+0");
conferir("editor: Ctrl+0 ajusta à tela", (await pg.textContent(ED)).includes("Zoom 100%"));
// aprovar (Enter) -> próxima foto
await pg.keyboard.press("Enter");
ops._fim["f1.jpg"] = "aprovada";
await pg.waitForFunction(() => document.querySelector(".editor-fundo").textContent.includes("f2.jpg   ·   foto 2 de 3"), null, { timeout: 10000 });
await editorPronto();
conferir("editor: Enter aprova e vai para a próxima", true);
// manter o fundo original -> próxima
await pg.click(`${ED} button:has-text('Manter o fundo original nesta foto')`);
ops._fim["f2.jpg"] = "pular";
await pg.waitForFunction(() => document.querySelector(".editor-fundo").textContent.includes("f3.png   ·   foto 3 de 3"), null, { timeout: 10000 });
await editorPronto();
// tolerância 30 + "Limpar vãos" refaz a seleção automática
await pg.evaluate(() => { const i = document.querySelector(".editor-fundo").__editor.inSens; i.value = "30"; i.dispatchEvent(new Event("input")); });
await pg.click(`${ED} label:has-text('Limpar vãos')`);
ops["f3.png"] = [{ tipo: "refazer", sens: 30, vaos: true }];
ops._fim["f3.png"] = "aberta";
await pg.waitForTimeout(100);
await editorPronto();
await pg.keyboard.press("Escape");
await pg.waitForFunction(() => !document.querySelector(".editor-fundo"), null, { timeout: 5000 });
const col = await pg.$$eval(`${S} tbody tr`, (trs) => trs.map((tr) => tr.children[3].textContent));
conferir("editor: coluna depois de conferir", col[0] === "✓ Conferida" && col[1] === "— Fundo original", col.join(" | "));
writeFileSync(join(T, "editor_ops.json"), JSON.stringify(ops));
const replay = execFileSync("python3", ["-I", new URL("./aba06_editor_replay.py", import.meta.url).pathname, PY, T, join(T, "editor_ops.json"), join(T, "stills_fb2")]).toString();
console.log("      programa:", replay.trim());
await escolher("prontas_fb2"); await pg.click(`${S} button:has-text('Selecionar…') >> nth=1`);
await pg.click(`${S} button:has-text('Gerar fotos prontas')`);
await dialogo();
for (let i = 0; i < 2 && await pg.$(".dialogo"); i++) await dialogo();
await pg.waitForFunction((s) => document.querySelector(s).textContent.includes("✓ 3 foto(s) prontas"), S, { timeout: 180000 });
comparar("Stills depois do editor", await pg.evaluate(() => window.__ler("prontas_fb2")), "stills_fb2");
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
