// Mostra uma planilha dentro do site, no jeito do Excel: letras nas colunas, números nas linhas, folhas embaixo, fotos nas
// células e, em cima, o conteúdo inteiro da célula escolhida (clique ou setas).
//   gradeDaPlanilha(aba, opções)                    -> { raiz, encerrar() }   aba: o mesmo formato de nucleo/xlsx.js
//   abrirPlanilha({ arquivo, abas, legenda, baixar }) -> janela com a grade, as folhas e o botão Baixar Excel
import { el, botao } from "./dom.js";
import { ddmmaaaa } from "../abas/aba08/logica.js";
import { estiloDe, letraColuna } from "../nucleo/xlsx.js";
import { textoDaCelula } from "../nucleo/ler_xlsx.js";

const LINHAS_NA_TELA = 500;
const valorDe = (c) => (c && typeof c === "object" && "v" in c ? c.v : c);
const textoDe = (c) => { const v = valorDe(c); return v && typeof v === "object" ? ddmmaaaa(v.data) : textoDaCelula(v); };

/** destaque: número da coluna (a partir de 0) pintada como resultado; fixas: quantas linhas ficam presas no alto. */
export function gradeDaPlanilha({ linhas, larguras = [], alturas = {}, imagens = [], congelar = null }, { destaque = -1, fixas = Number(congelar?.match(/\d+$/)?.[0] || 1) - 1 } = {}) {
  const urls = [], nCol = Math.max(3, ...linhas.map((l) => l.length)), vistas = linhas.slice(0, LINHAS_NA_TELA);
  const largura = (k) => Math.round(Math.min(larguras[k] || 14, 70) * 7.6 + 8);
  const lugar = el("b", {}, ""), conteudo = el("div.pl-conteudo", {}, "Clique numa célula para ver o texto inteiro");
  const fotos = new Map(imagens.map((im) => [`${im.linha},${im.col}`, im]));
  let marcada = null;

  const cabeca = el("tr", {}, el("th.pl-n", {}, ""), Array.from({ length: nCol }, (_, k) => el("th", {}, letraColuna(k + 1))));
  const corpo = vistas.map((l, i) => {
    const tr = el("tr" + (i < fixas ? ".pl-fixa" : ""), {}, el("th.pl-n", {}, String(i + 1)));
    for (let k = 0; k < nCol; k++) {
      const c = l[k], e = estiloDe(c), v = valorDe(c), td = el("td", {}, el("div", {}, textoDe(c)));
      td.dataset.c = k; td.dataset.l = i;
      if (typeof v === "number") td.classList.add("pl-num");
      if (e.quebra) td.classList.add("pl-quebra");
      if (k === destaque && v && !e.fundo) td.classList.add("pl-nova");
      if (e.fundo) td.style.background = `#${e.fundo}`;
      if (e.cor) td.style.color = `#${e.cor}`;
      if (e.negrito) td.style.fontWeight = "700";
      if (e.h) td.style.textAlign = e.h;
      if (e.v) td.style.verticalAlign = e.v === "center" ? "middle" : e.v;
      if (typeof v === "string" && !e.quebra && l.slice(k + 1).every((x) => !textoDe(x))) td.classList.add("pl-passa");   // como no Excel, avança sobre as vazias
      const f = fotos.get(`${i},${k}`);
      if (f) {
        const u = URL.createObjectURL(new Blob([f.png], { type: "image/png" })); urls.push(u);
        td.firstChild.replaceChildren(el("img", { src: u, alt: "Foto do produto", width: String(f.largura), height: String(f.altura) }));
      }
      tr.append(td);
    }
    if (alturas[i + 1]) tr.style.height = `${Math.round(alturas[i + 1] * 4 / 3)}px`;
    return tr;
  });
  const tabela = el("table", { style: { width: `${46 + Array.from({ length: nCol }, (_, k) => largura(k)).reduce((a, b) => a + b, 0)}px` } },
    el("colgroup", {}, el("col", { style: { width: "46px" } }), Array.from({ length: nCol }, (_, k) => el("col", { style: { width: `${largura(k)}px` } }))),
    el("thead", {}, cabeca), el("tbody", {}, corpo));
  const rolagem = el("div.pl-rolagem", { tabIndex: 0, role: "region", "aria-label": "Células da planilha" }, tabela);

  function marcar(td) {
    if (!td) return;
    marcada?.classList.remove("pl-marcada");
    marcada = td; td.classList.add("pl-marcada");
    const c = Number(td.dataset.c), l = Number(td.dataset.l);
    lugar.textContent = letraColuna(c + 1) + (l + 1);
    conteudo.textContent = textoDe(linhas[l][c]) || (fotos.has(`${l},${c}`) ? "(foto)" : "(vazia)");
    conteudo.scrollTop = 0;
  }
  tabela.addEventListener("click", (e) => marcar(e.target.closest("td")));
  rolagem.addEventListener("keydown", (e) => {
    const passo = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (!passo) return;
    e.preventDefault();
    const c = marcada ? Number(marcada.dataset.c) + passo[0] : 0, l = marcada ? Number(marcada.dataset.l) + passo[1] : 0;
    const td = corpo[l]?.children[c + 1];
    if (td?.dataset.c) { marcar(td); td.scrollIntoView({ block: "nearest", inline: "nearest" }); }
  });
  // as linhas de título ficam presas embaixo das letras
  const prender = new ResizeObserver(() => {
    let topo = cabeca.offsetHeight;
    for (const tr of corpo.slice(0, fixas)) { for (const x of tr.children) x.style.top = `${topo}px`; topo += tr.offsetHeight; }
  });
  prender.observe(tabela);
  const raiz = el("div.planilha", {}, el("div.pl-barra", {}, lugar, conteudo), rolagem,
    linhas.length > vistas.length ? el("p.pl-resto", {}, `Aqui aparecem as primeiras ${LINHAS_NA_TELA} linhas. O arquivo tem as ${linhas.length.toLocaleString("pt-BR")}.`) : null);
  if (destaque >= 0) requestAnimationFrame(() => { rolagem.scrollLeft = tabela.offsetWidth; });   // começa mostrando o resultado
  return { raiz, encerrar() { prender.disconnect(); urls.forEach((u) => URL.revokeObjectURL(u)); } };
}

export function abrirPlanilha({ arquivo, abas, legenda = "", baixar, opcoes = [] }) {
  let grade = null;
  const lugar = el("div.pl-lugar"), folhas = el("div.pl-folhas", { role: "group", "aria-label": "Folhas da planilha" });
  const dlg = el("dialog.janela-planilha", { "aria-label": `Planilha ${arquivo}` },
    el("div.pl-topo", {}, el("span.pl-icone", { "aria-hidden": "true" }), el("div", {}, el("h2", {}, arquivo), el("p", {}, legenda)),
      botao("Baixar Excel", baixar, "primario"), el("button.ex-fechar", { type: "button", "aria-label": "Fechar a planilha", onclick: () => dlg.close() }, "✕")),
    lugar, folhas);
  function mostrar(i) {
    grade?.encerrar();
    grade = gradeDaPlanilha(abas[i], opcoes[i]);
    lugar.replaceChildren(grade.raiz);
    [...folhas.children].forEach((b, k) => b.setAttribute("aria-pressed", String(k === i)));
  }
  folhas.append(...abas.map((a, i) => el("button", { type: "button", onclick: () => mostrar(i) }, a.nome)));
  mostrar(0);
  dlg.addEventListener("close", () => { grade.encerrar(); dlg.remove(); });
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  document.body.append(dlg);
  dlg.showModal();
}
