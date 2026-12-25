// Aba 02 - Concat de Descrições, subaba "Planilha do Excel": anexa o arquivo, ajusta todas as descrições na hora e devolve a
// mesma planilha com a coluna "Descrição pronta" no fim. Tudo no navegador.
import { el, botao } from "../../ui/dom.js";
import { aviso, info, mostrarAviso } from "../../ui/dialogos.js";
import { gradeDaPlanilha, abrirPlanilha } from "../../ui/planilha.js";
import { lerPlanilha, textoDaCelula } from "../../nucleo/ler_xlsx.js";
import { letraColuna } from "../../nucleo/xlsx.js";
import { preparar_para_excel, copiarTexto } from "../../nucleo/excel.js";
import { baixar } from "../../nucleo/zip.js";
import { reconhecer, ajustar_planilha, titulo_livre } from "./planilha.js";

const MAX_ANTES = 7;
const contar = (n, um, varios) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;

export function montarExcel(f) {
  let planilha = null, n = 0, titulo = -1, coluna = 0, antes = [], res = null, grade = null, pedido = 0;
  const entrada = el("input", { type: "file", accept: ".xlsx,.xlsm,.csv", hidden: true, onchange: () => { const a = entrada.files[0]; entrada.value = ""; if (a) anexar(a); } });
  const zona = el("div.solta-excel", {}, el("span.pl-icone", { "aria-hidden": "true" }),
    el("div", {}, el("b", {}, "Anexar a planilha com as descrições"), el("p", {}, "Clique em Escolher Excel ou arraste o arquivo para cá (.xlsx, .xlsm ou .csv). As descrições são ajustadas na hora e o arquivo não sai do seu computador.")),
    el("div.linha", {}, botao("Escolher Excel", () => entrada.click(), "primario"), botao("Usar o Excel de exemplo", exemplo)));

  const nomeArquivo = el("b"), resumo = el("p", { "aria-live": "polite" });
  const selFolha = el("select", { onchange: () => { n = Number(selFolha.value); abrirFolha(); } }), lblFolha = el("label", {}, "Folha ", selFolha);
  const selTitulo = el("select", { onchange: () => { titulo = Number(selTitulo.value); colunas(); ajustar(); } });
  const selColuna = el("select", { onchange: () => { coluna = Number(selColuna.value); antes = antes.filter((k) => k !== coluna); colunas(); ajustar(); } });
  const chips = el("div.linha.chips-colunas", { role: "group", "aria-label": "Colunas que entram antes da descrição" });
  const traco = el("input", { type: "checkbox", checked: true, onchange: ajustar });
  const lugar = el("div.pl-lugar");
  const btBaixar = botao("Baixar Excel pronto", salvar, "primario");
  const aberta = el("div.excel-aberto", { hidden: true },
    el("div.excel-topo", {}, el("span.pl-icone", { "aria-hidden": "true" }), el("div", {}, nomeArquivo, resumo),
      el("div.linha", {}, btBaixar, botao("Abrir em tela grande", ampliar), botao("Copiar só as descrições", copiar), botao("Trocar arquivo", () => entrada.click()))),
    el("div.linha.excel-opcoes", {}, lblFolha, el("label", {}, "Título das colunas ", selTitulo), el("label", {}, "Coluna da descrição ", selColuna),
      el("label.check", {}, traco, 'Começar com  " - "')),
    el("div.excel-antes", {}, el("span.sub", {}, `Colunas que entram antes da descrição, na ordem do clique (opcional, até ${MAX_ANTES}):`), chips), lugar);

  const folha = () => planilha.folhas[n];
  const nomeColuna = (k) => { const t = titulo >= 0 ? textoDaCelula(folha().linhas[titulo][k]).trim() : ""; return t ? `${letraColuna(k + 1)}: ${t.length > 32 ? t.slice(0, 32) + "…" : t}` : `Coluna ${letraColuna(k + 1)}`; };

  async function anexar(arquivo) {
    const este = ++pedido;
    try {
      const lida = await lerPlanilha(arquivo);
      if (este !== pedido) return;
      if (!lida.folhas.some((x) => x.linhas.length)) throw new Error("não há nada escrito na planilha");
      planilha = lida;
    } catch (e) { console.error(e); await aviso(`Não foi possível abrir "${arquivo.name}": ${e.message}.`); return; }
    // começa pela folha que tem uma coluna chamada Descrição; sem ela, pela primeira com conteúdo
    const com = planilha.folhas.map((x, i) => i).filter((i) => planilha.folhas[i].linhas.length && !planilha.folhas[i].oculta);
    const olhar = com.length ? com : planilha.folhas.map((x, i) => i).filter((i) => planilha.folhas[i].linhas.length);
    n = olhar.find((i) => { const r = reconhecer(planilha.folhas[i].linhas); return r.titulo >= 0 && /descri/i.test(textoDaCelula(planilha.folhas[i].linhas[r.titulo][r.coluna])); }) ?? olhar[0];
    selFolha.replaceChildren(...olhar.map((i) => el("option", { value: String(i) }, planilha.folhas[i].nome)));
    selFolha.value = String(n);
    lblFolha.hidden = olhar.length < 2;
    nomeArquivo.textContent = arquivo.name;
    zona.hidden = true; aberta.hidden = false;
    abrirFolha();
  }
  function abrirFolha() {
    ({ titulo, coluna } = reconhecer(folha().linhas));
    antes = [];
    selTitulo.replaceChildren(el("option", { value: "-1" }, "sem título"), ...folha().linhas.slice(0, 10).map((_, i) => el("option", { value: String(i) }, `na linha ${i + 1}`)));
    selTitulo.value = String(titulo);
    colunas(); ajustar();
  }
  function colunas() {
    const total = Math.max(1, ...folha().linhas.map((l) => l.length)), todas = Array.from({ length: total }, (_, k) => k);
    selColuna.replaceChildren(...todas.map((k) => el("option", { value: String(k) }, nomeColuna(k))));
    selColuna.value = String(coluna);
    chips.replaceChildren(...todas.filter((k) => k !== coluna).map((k) => {
      const ordem = antes.indexOf(k) + 1;
      return el("button.chip" + (ordem ? ".marcado" : ""), { type: "button", "aria-pressed": String(!!ordem), onclick: () => trocar(k) }, `${ordem ? `${ordem}º  ` : ""}${nomeColuna(k)}`);
    }));
    chips.parentNode.hidden = total < 2;
  }
  function trocar(k) {
    if (antes.includes(k)) antes = antes.filter((x) => x !== k);
    else if (antes.length < MAX_ANTES) antes.push(k);
    else { mostrarAviso(`São no máximo ${MAX_ANTES} colunas antes da descrição`); return; }
    const i = [...chips.children].indexOf(document.activeElement);
    colunas(); chips.children[i]?.focus();
    ajustar();
  }
  /** A folha com a coluna nova, para mostrar na tela (o arquivo baixado é feito em cima do original). */
  function folhaPronta() {
    const { linhas, larguras } = folha(), letras = (k) => Math.min(28, Math.max(7, ...linhas.slice(0, 100).map((l, i) => (i >= titulo ? textoDaCelula(l[k]).length : 0))));
    const nova = Math.max(...linhas.map((l) => l.length));
    const saida = linhas.map((l, i) => Array.from({ length: nova + 1 }, (_, k) => {
      const v = k === nova ? (i === titulo ? titulo_livre(l) : res.saidas[i]) : l[k] ?? null;
      return i === titulo ? { v, estilo: "cabecalho" } : { v, e: { quebra: k === nova || k === coluna, v: "top" } };
    }));
    const larg = Array.from({ length: nova + 1 }, (_, k) => (k === nova || k === coluna ? 60 : Math.max(larguras[k] || 0, letras(k) + 3)));
    return [{ nome: folha().nome, linhas: saida, larguras: larg }, { destaque: nova, fixas: titulo === 0 ? 1 : 0 }];
  }
  function ajustar() {
    res = ajustar_planilha(folha().linhas, { titulo, coluna, antes, traco: traco.checked });
    const { prontas, iguais, vazias } = res;
    const partes = [`${contar(prontas, "descrição pronta", "descrições prontas")} na última coluna`];
    if (iguais) partes.push(`${contar(iguais, "já estava certa", "já estavam certas")}`);
    if (vazias.length) partes.push(`${contar(vazias.length, "linha sem descrição", "linhas sem descrição")} (${vazias.slice(0, 5).join(", ")}${vazias.length > 5 ? "…" : ""})`);
    resumo.textContent = prontas ? partes.join("  ·  ") : "Nenhuma descrição nesta coluna. Escolha outra em Coluna da descrição.";
    resumo.className = prontas ? "ok" : "alerta";
    btBaixar.disabled = !prontas;
    grade?.encerrar();
    grade = gradeDaPlanilha(...folhaPronta());
    lugar.replaceChildren(grade.raiz);
  }
  async function salvar() {
    btBaixar.disabled = true;
    try {
      const { blob, nome } = await planilha.comColuna(n, coluna, titulo, titulo_livre(folha().linhas[titulo]), res.saidas);
      baixar(blob, nome);
      mostrarAviso(`✓ ${nome} salvo na pasta Downloads`, 4);
    } catch (e) { console.error(e); await aviso(`Não foi possível gerar o Excel: ${e.message}.`); }
    btBaixar.disabled = false;
  }
  function ampliar() {
    const [aba, opcoes] = folhaPronta();
    abrirPlanilha({ arquivo: nomeArquivo.textContent, legenda: resumo.textContent, abas: [aba], opcoes: [opcoes], baixar: salvar });
  }
  async function copiar() {
    const linhas = res.saidas.slice(titulo + 1);
    if (!res.prontas) { info("Ainda não há descrições prontas para copiar."); return; }
    await copiarTexto(preparar_para_excel(linhas), linhas);
    mostrarAviso(`✓ ${contar(linhas.length, "linha copiada", "linhas copiadas")}, na mesma ordem da planilha`, 4);
  }
  async function exemplo() {
    try { anexar(await (await import("../../exemplos/planilhas.js")).arquivoDeDescricoes()); }
    catch (e) { console.error(e); aviso("Não consegui abrir o exemplo. Confira a internet e tente de novo."); }
  }

  const raiz = el("div.excel-desc", {}, entrada, zona, aberta);
  raiz.addEventListener("dragover", (e) => { e.preventDefault(); raiz.classList.add("soltando"); });
  raiz.addEventListener("dragleave", (e) => { if (!raiz.contains(e.relatedTarget)) raiz.classList.remove("soltando"); });
  raiz.addEventListener("drop", (e) => { e.preventDefault(); raiz.classList.remove("soltando"); const a = e.dataTransfer.files[0]; if (a) anexar(a); });
  raiz.addEventListener("anexar", (e) => anexar(e.detail));   // o exemplo pronto entrega o arquivo dele por aqui
  f.append(raiz);
}
