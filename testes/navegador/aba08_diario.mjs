// Diário de bordo: estilo do que é digitado, desfazer/refazer, Tab, seleção de linhas e o selo do menu.
import { abrirSite } from "./comum.mjs";

const { pg, erros, fechar } = await abrirSite();
let falhas = 0;
const conferir = (nome, veio, esperado) => {
  const a = JSON.stringify(veio), b = JSON.stringify(esperado);
  if (a !== b) falhas++;
  console.log(a === b ? "ok  " : "ERRO", nome, a === b ? "" : `\n   veio     ${a}\n   esperado ${b}`);
};
const selo = () => pg.$eval(".selo-pendencias", (e) => (e.hidden ? "" : e.textContent));
const tecla = (t) => pg.keyboard.press(t);
const digitar = (t) => pg.keyboard.type(t);
const bt = (dica) => pg.click(`.barra-diario button[title^='${dica}']`);
const ligado = (dica) => pg.$eval(`.barra-diario button[title^='${dica}']`, (e) => e.classList.contains("ligado"));
const salvo = async () => {
  await tecla("Control+s");
  return pg.evaluate(() => Object.values(JSON.parse(localStorage.getItem("westsup.diario_de_bordo")).dias)[0]?.segmentos ?? null);
};
const limpar = async () => { await tecla("Control+a"); await tecla("Delete"); await bt("Limpar"); };

conferir("selo escondido sem tarefas", await selo(), "");
await pg.click(".item-menu:has-text('Contabilizador')");
const campo = (r) => pg.locator(`.painel.ativo label:has-text("${r}") input`);
await campo("Código da ficha").fill("12345"); await campo("Categoria").fill("Tapetes"); await campo("SKUs cadastrados").fill("7");
await pg.click(".painel.ativo button:has-text('Adicionar')");
await pg.click(".painel.ativo tbody tr:has-text('12345')");
await pg.click(".painel.ativo button:has-text('Diário de bordo')");
await pg.waitForSelector(".pagina-diario");

// 1. sem seleção, o botão vale para o que vem depois
await digitar("a "); await tecla("Control+b"); await digitar("forte"); await tecla("Control+b"); await digitar(" fim");
conferir("negrito ao digitar", await salvo(), [["a ", []], ["forte", ["negrito"]], [" fim", []]]);
await tecla("Home"); for (let i = 0; i < 4; i++) await tecla("ArrowRight");
conferir("botão aceso dentro do negrito", await ligado("Negrito"), true);
await tecla("End");
conferir("botão apagado no fim", await ligado("Negrito"), false);
await limpar();
conferir("Delete no diário não mexe na tabela do Contabilizador", await pg.$$eval(".fundo-dialogo", (d) => d.length), 1);

// 2. cor, tamanho e x²/x₂ ao digitar; Enter mantém o estilo
await pg.selectOption(".barra-diario select[title='Cor']", "#c0392b");
await pg.selectOption(".barra-diario select[title='Tamanho']", "tam_g");
await bt("Sobrescrito"); await bt("Subscrito");
await digitar("x"); await tecla("Enter"); await digitar("y");
conferir("cor + tamanho + sub", await salvo(), [["x", ["cor_#c0392b", "sub", "tam_g"]], ["\n", []], ["y", ["cor_#c0392b", "sub", "tam_g"]]]);
await limpar();

// 3. acento por composição (tecla morta) com o estilo ligado
await digitar("ol"); await tecla("Control+i");
const cdp = await pg.context().newCDPSession(pg);
await cdp.send("Input.imeSetComposition", { text: "´", selectionStart: 1, selectionEnd: 1 });
await cdp.send("Input.insertText", { text: "á" });
await digitar("!");
conferir("acento em itálico", await salvo(), [["ol", []], ["á!", ["italico"]]]);
await limpar();

// 4. com seleção: segue a primeira letra
await digitar("um "); await tecla("Control+Shift+x"); await digitar("dois");
await tecla("Control+a"); await tecla("Control+Shift+x");
conferir("tachado na seleção", await salvo(), [["um dois", ["tachado"]]]);
await tecla("Control+Shift+x");
conferir("tira o tachado", await salvo(), [["um dois", []]]);
await limpar();

// 5. desfazer / refazer
await digitar("primeiro"); await tecla("Enter"); await digitar("segundo");
await tecla("Control+a"); await tecla("Control+b");
await tecla("Control+z");
conferir("desfaz o negrito", await salvo(), [["primeiro\nsegundo", []]]);
await tecla("Control+z");
conferir("desfaz o texto digitado", await salvo(), [["primeiro\n", []]]);
await bt("Desfazer");
conferir("botão desfazer", await salvo(), [["primeiro", []]]);
await bt("Refazer"); await tecla("Control+y"); await tecla("Control+Shift+z");
conferir("refaz tudo", await salvo(), [["primeiro", ["negrito"]], ["\n", []], ["segundo", ["negrito"]]]);
await tecla("End"); await digitar("X");
await tecla("Control+y");
conferir("digitar depois não refaz", (await salvo()).map((s) => s[0]).join(""), "primeiro\nsegundoX");
await limpar();

// 6. Tab: na lista aumenta o recuo, fora dela põe tabulação
await digitar("a"); await tecla("Tab"); await digitar("b"); await tecla("Enter");
await bt("Lista com"); await digitar("item"); await tecla("Tab"); await tecla("Tab"); await tecla("Shift+Tab");
conferir("tab", await salvo(), [["a\tb\n", []], ["• item", ["recuo_1"]]]);
await limpar(); await tecla("Shift+Tab");

// 7. seleção que termina no começo de uma linha não pega essa linha
await digitar("l1"); await tecla("Enter"); await digitar("l2");
await tecla("Control+Home"); await tecla("Shift+ArrowDown"); await bt("Centralizar");
conferir("centraliza só a primeira", await salvo(), [["l1\n", ["alinha_c"]], ["l2", []]]);
await bt("Alinhar à esquerda"); await limpar();

// 8. hora no meio de um trecho não perde a marca nem quebra o texto
await tecla("Control+b"); await digitar("antesdepois"); for (let i = 0; i < 6; i++) await tecla("ArrowLeft");
await bt("Inserir hora"); await digitar("z");
const h = await salvo();
conferir("hora no meio", h.map((s) => [s[0].replace(/\d\d:\d\d/, "HH:MM"), s[1]]), [["antes", ["negrito"]], ["[HH:MM] ", ["hora", "negrito"]], ["zdepois", ["negrito"]]]);
await tecla("Control+b"); await limpar();

// 9. juntar duas linhas com Backspace mantém a formatação de cada pedaço
await digitar("ab"); await tecla("Enter"); await tecla("Control+b"); await digitar("cd"); await tecla("Control+b");
await tecla("Home"); await tecla("Backspace");
conferir("juntar linhas", await salvo(), [["ab", []], ["cd", ["negrito"]]]);
await tecla("Control+z");
conferir("desfaz a junção", await salvo(), [["ab\n", []], ["cd", ["negrito"]]]);
await tecla("Control+Home"); await tecla("End"); await tecla("Delete");
conferir("juntar com Delete", await salvo(), [["ab", []], ["cd", ["negrito"]]]);
await tecla("Control+z");
await tecla("Control+Home"); await tecla("ArrowRight"); for (let i = 0; i < 3; i++) await tecla("Shift+ArrowRight");
await digitar("X");
conferir("digitar por cima de duas linhas", await salvo(), [["a", []], ["Xd", ["negrito"]]]);
await tecla("Control+z");
await tecla("Control+Home"); await tecla("ArrowRight"); for (let i = 0; i < 3; i++) await tecla("Shift+ArrowRight");
await tecla("Enter");
conferir("Enter por cima de duas linhas", await salvo(), [["a\n", []], ["d", ["negrito"]]]);
await limpar();

// 10. tarefas e o selo do menu
await bt("Lista de tarefas"); await digitar("um"); await tecla("Enter"); await digitar("dois");
await salvo();
conferir("selo com 2", await selo(), "⚠ 2");
await pg.click(".pagina-diario span:text-is('☐') >> nth=0");
conferir("selo com 1", await selo(), "⚠ 1");
await tecla("Control+z"); await salvo();
conferir("desfaz a tarefa marcada", await selo(), "⚠ 2");
await tecla("Control+End"); await digitar(" x"); await pg.waitForTimeout(100);
conferir("Salvando…", await pg.$$eval(".folha.direita span", (s) => s.some((x) => x.textContent === "Salvando…")), true);
await pg.waitForTimeout(1100);
conferir("salvou sozinho", await pg.evaluate(() => localStorage.getItem("westsup.diario_de_bordo").includes("dois x")), true);
await pg.screenshot({ path: "/tmp/westsup_diario2.png" });
await pg.reload();
conferir("selo ao abrir o site", await selo(), "⚠ 2");
conferir("erros da página", erros, []);
await fechar();
console.log(falhas ? `${falhas} FALHA(S)` : "TUDO OK");
process.exit(falhas ? 1 : 0);
