// Aba 08 - Diário de bordo (equivalente a diario_de_bordo.py): agenda com uma página por dia.
// Página da esquerda: o dia, a semana, os lançamentos do Contabilizador e as tarefas pendentes.
// Página da direita: papel pautado com formatação (negrito, itálico, tamanhos, cores, marca-texto,
// alinhamento, recuo, listas •/1./☐, hora, divisor). O texto é salvo no MESMO formato do programa:
// {"segmentos": [[trecho, [tags]]...]} — então um diário importado do programa abre igual aqui.
import { el, botao } from "../../ui/dom.js";
import { perguntar, mostrarAviso } from "../../ui/dialogos.js";
import { strip, comparar, splitEspacos } from "../../nucleo/py.js";
import {
  DIAS_SEMANA, DIAS_CURTOS, MESES, somarDias, diaDaSemana, hojeIso, ddmm, ddmmaaaa, dias_uteis_da_semana,
  numero_semana, texto_semana, carregar_diario, salvar_diario, pendencias_do_diario, tarefas_pendentes_texto,
  texto_do_diario, splitlines, paraData,
} from "./logica.js";

const FONTES = ["Segoe UI", "Segoe Print", "Georgia", "Calibri", "Consolas", "Times New Roman"];
const CORES = [["Preto", "#2a2c30"], ["Azul", "#1f5fa8"], ["Vermelho", "#c0392b"], ["Verde", "#2e7d4f"], ["Laranja", "#d9771f"], ["Roxo", "#7b4fa8"], ["Cinza", "#7c7f86"]];
const MARCAS = [["Amarelo", "#fff2a8"], ["Verde", "#d4f2d0"], ["Rosa", "#f9d3e3"], ["Azul", "#d3e6fa"], ["Laranja", "#fde0c2"]];
const DE_LINHA = (t) => t === "alinha_c" || t === "alinha_d" || t.startsWith("recuo_") || t === "divisor";
const FITA = "#9c3b37";

// ---------------- tags -> estilo ----------------
function estiloDasTags(tags) {
  const s = {};
  const tam = tags.find((t) => t.startsWith("tam_"));
  let px = { tam_p: 12, tam_g: 19, tam_t: 24 }[tam] || 15;
  if (tags.includes("sobre") || tags.includes("sub")) { px = Math.max(9, px - 4); s.verticalAlign = tags.includes("sobre") ? "super" : "sub"; }
  s.fontSize = px + "px";
  if (tags.includes("negrito") || tam === "tam_t") s.fontWeight = "700";
  if (tags.includes("italico")) s.fontStyle = "italic";
  const deco = [tags.includes("sublinhado") && "underline", (tags.includes("tachado") || tags.includes("feito")) && "line-through"].filter(Boolean);
  if (deco.length) s.textDecoration = deco.join(" ");
  const fam = tags.find((t) => t.startsWith("fam_"));
  if (fam) s.fontFamily = `"${fam.slice(4)}"`;
  const cor = tags.find((t) => t.startsWith("cor_"));
  if (cor) s.color = cor.slice(4);
  if (tags.includes("caixa") || tags.includes("hora")) s.color = FITA;
  if (tags.includes("feito")) s.color = "#9a9690";
  if (tags.includes("divisor")) s.color = "#b9b2a4";
  const marca = tags.find((t) => t.startsWith("marca_"));
  if (marca) s.background = marca.slice(6);
  return s;
}

function span(texto, tags) {
  const e = el("span", { "data-tags": tags.join(" ") }, texto);
  Object.assign(e.style, estiloDasTags(tags));
  return e;
}
const tagsDe = (e) => (e?.dataset?.tags ? splitEspacos(e.dataset.tags) : []);

function estiloLinha(div, tags) {
  div.dataset.tags = tags.join(" ");
  div.style.textAlign = tags.includes("alinha_c") || tags.includes("divisor") ? "center" : tags.includes("alinha_d") ? "right" : "";
  const recuo = tags.find((t) => t.startsWith("recuo_"));
  div.style.paddingLeft = recuo ? `${36 * Number(recuo.slice(6))}px` : "";
}

// ---------------- segmentos <-> páginas ----------------
function segmentosParaDom(segmentos, pagina) {
  pagina.replaceChildren();
  let linha = el("div.linha-diario");
  let tagsLinha = null;
  const fechar = () => { estiloLinha(linha, tagsLinha || []); if (!linha.childNodes.length) linha.append(el("br")); pagina.append(linha); };
  for (const [texto, tags] of segmentos) {
    const partes = texto.split("\n");
    partes.forEach((parte, i) => {
      if (parte) {
        if (tagsLinha === null) tagsLinha = tags.filter(DE_LINHA);
        linha.append(span(parte, tags.filter((t) => !DE_LINHA(t))));
      }
      if (i < partes.length - 1) {
        if (tagsLinha === null) tagsLinha = tags.filter(DE_LINHA);
        fechar();
        linha = el("div.linha-diario"); tagsLinha = null;
      }
    });
  }
  fechar();
}

function domParaSegmentos(pagina) {
  const segs = [];
  const por = (texto, tags) => {
    if (!texto) return;
    const t = [...new Set(tags)].sort(comparar);
    const ult = segs[segs.length - 1];
    if (ult && ult[1].join("\u0000") === t.join("\u0000")) ult[0] += texto; else segs.push([texto, t]);
  };
  const linhas = [...pagina.children];
  linhas.forEach((linha, i) => {
    const tl = tagsDe(linha);
    for (const no of linha.childNodes) {
      if (no.nodeType === 3) por(no.textContent, tl);
      else if (no.nodeName !== "BR") por(no.textContent, [...tagsDe(no), ...tl]);
    }
    if (i < linhas.length - 1) por("\n", tl);
  });
  return segs;
}

const textoDaPagina = (pagina) => [...pagina.children].map((l) => l.textContent).join("\n");

// ---------------- janela ----------------
let aberto = null;

export function abrirDiarioDeBordo({ dia, lancamentosDoDia, aoMudar, aoListar }) {
  if (aberto) { aberto.abrirDia(dia); return; }
  let dias = carregar_diario();
  let atual = null;
  let agendado = null;

  const lblNumero = el("div", { style: { fontSize: "64px", fontWeight: "700", color: FITA, lineHeight: "1" } });
  const lblSemanaDia = el("div", { style: { fontSize: "18px", color: "#7c7466" } });
  const lblMes = el("div", { style: { color: "#7c7466", marginBottom: "12px" } });
  const semana = el("div", { style: { display: "flex", gap: "4px", margin: "6px 0 14px" } });
  const resumo = el("div", { style: { whiteSpace: "pre-line", fontSize: "13px" } });
  const pendencias = el("div", { style: { fontSize: "13px" } });
  const lblTitulo = el("div", { style: { fontSize: "20px", fontWeight: "700", color: "#2a2c30" } });
  const lblPendente = el("span", { style: { color: "#8a5a00", fontWeight: "700" } });
  const lblSalvo = el("span", { style: { color: "var(--ok)", fontSize: "12px" } });
  const lblPagina = el("span", { style: { color: "#7c7466", fontSize: "12px" } });
  const pagina = el("div.pagina-diario", { contentEditable: "true", spellcheck: true });

  const fundo = el("div.fundo-dialogo", { style: { placeItems: "stretch", padding: "18px" } });
  const titulo = (t) => el("div", { style: { fontWeight: "700", color: "#2a2c30", margin: "10px 0 4px", fontSize: "13px", letterSpacing: "1px" } }, t);

  // ---------- barra de formatação ----------
  const b = (texto, dica, acao) => el("button.ferr", { type: "button", title: dica, onmousedown: (e) => { e.preventDefault(); acao(); } }, texto);
  const selFonte = el("select", { title: "Tipo de letra", onchange: () => { aplicarGrupo("fam_", selFonte.value === FONTES[0] ? null : "fam_" + selFonte.value); pagina.focus(); } },
    FONTES.map((f) => el("option", { value: f }, f)));
  const selTam = el("select", { title: "Tamanho", onchange: () => { aplicarGrupo("tam_", selTam.value || null); pagina.focus(); } },
    [["Normal", ""], ["Pequeno", "tam_p"], ["Grande", "tam_g"], ["Título", "tam_t"]].map(([n, v]) => el("option", { value: v }, n)));
  const menuCores = (rotulo, lista, prefixo) => {
    const s = el("select", { title: rotulo, onchange: () => { aplicarGrupo(prefixo, s.value ? prefixo + s.value : null); s.value = "-"; pagina.focus(); } },
      el("option", { value: "-" }, rotulo), el("option", { value: "" }, "Sem " + rotulo.toLowerCase()), lista.map(([n, c]) => el("option", { value: c, style: { background: c } }, n)));
    s.value = "-";
    return s;
  };
  const barra = el("div.barra-diario", {},
    selFonte, selTam,
    b("N", "Negrito (Ctrl+B)", () => alternar("negrito")), b("I", "Itálico (Ctrl+I)", () => alternar("italico")),
    b("S", "Sublinhado (Ctrl+U)", () => alternar("sublinhado")), b("T̶", "Tachado", () => alternar("tachado")),
    b("x²", "Sobrescrito", () => alternar("sobre", "sub")), b("x₂", "Subscrito", () => alternar("sub", "sobre")),
    menuCores("Cor", CORES, "cor_"), menuCores("Marca-texto", MARCAS, "marca_"),
    b("⯇", "Alinhar à esquerda", () => alinhar(null)), b("≡", "Centralizar", () => alinhar("alinha_c")), b("⯈", "Alinhar à direita", () => alinhar("alinha_d")),
    b("⇤", "Diminuir recuo", () => recuo(-1)), b("⇥", "Aumentar recuo", () => recuo(1)),
    b("•", "Lista com marcadores", () => lista("•")), b("1.", "Lista numerada", () => lista("1")), b("☐", "Lista de tarefas", () => lista("☐")),
    b("🕑", "Inserir hora", inserirHora), b("──", "Inserir divisor", inserirDivisor), b("⌫", "Limpar formatação", limparFormatacao));

  const esquerda = el("div.folha.esquerda", {},
    lblNumero, lblSemanaDia, lblMes,
    el("div.linha", { style: { gap: "4px" } }, b("◀", "Dia útil anterior", () => andar(-1)), b("Hoje", "Hoje", irHoje), b("▶", "Próximo dia útil", () => andar(1))),
    titulo("ESTA SEMANA"), semana, titulo("LANÇAMENTOS DO DIA"), resumo, titulo("TAREFAS PENDENTES"), pendencias,
    el("div", { style: { marginTop: "16px", display: "flex", gap: "6px", flexWrap: "wrap" } },
      botao("📚  Todos os diários", () => { salvar(); aoListar && aoListar(); }), botao("✕  Fechar", fecharJanela)));
  const direita = el("div.folha.direita", {},
    el("div.linha", { style: { justifyContent: "space-between" } }, lblTitulo, lblPendente),
    barra, pagina, el("div.linha", { style: { justifyContent: "space-between", marginTop: "4px" } }, lblSalvo, lblPagina));
  fundo.append(el("div.agenda", {}, esquerda, direita));
  document.body.append(fundo);

  // ---------- dias ----------
  function abrirDia(d) {
    if (atual) salvar();
    atual = d;
    dias = carregar_diario();
    lblNumero.textContent = d.slice(8, 10);
    lblSemanaDia.textContent = DIAS_SEMANA[diaDaSemana(d)].toLowerCase();
    lblMes.textContent = `${MESES[Number(d.slice(5, 7)) - 1]} de ${d.slice(0, 4)}  ·  ${texto_semana(d)}`;
    lblTitulo.textContent = `${DIAS_SEMANA[diaDaSemana(d)]}, ${Number(d.slice(8, 10))} de ${MESES[Number(d.slice(5, 7)) - 1].toLowerCase()}`;
    lblPagina.textContent = `página ${Math.round((paraData(d) - Date.UTC(Number(d.slice(0, 4)), 0, 1)) / 86400000) + 1}`;
    segmentosParaDom(dias[d]?.segmentos || [], pagina);
    if (!strip(textoDaPagina(pagina))) segmentosParaDom([], pagina);
    preencherSemana(); preencherResumo(); preencherPendencias(); avisoPagina();
    lblSalvo.textContent = "";
    pagina.focus();
    const r = document.createRange(); r.selectNodeContents(pagina); r.collapse(false);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }

  function preencherSemana() {
    const pend = pendencias_do_diario(dias);
    semana.replaceChildren(...dias_uteis_da_semana(atual).map((d, n) => {
      const sinal = d in pend ? "⚠" : dias[d] ? "✎" : " ";
      const eh = d === atual;
      return el("button", { type: "button", onclick: () => abrirDia(d), style: { width: "52px", border: 0, cursor: "pointer", whiteSpace: "pre-line", padding: "4px 0",
        background: eh ? FITA : "#e6dfd0", color: eh ? "#fbf8f1" : "#2a2c30", fontWeight: eh ? "700" : "400" } }, `${DIAS_CURTOS[n]}\n${d.slice(8, 10)}\n${sinal}`);
    }));
  }
  function preencherResumo() {
    const itens = lancamentosDoDia ? lancamentosDoDia(atual) : [];
    if (!itens.length) { resumo.textContent = "Nenhuma ficha lançada neste dia."; return; }
    const linhas = itens.slice(0, 14).map((l) => `•  ${l.ficha}  —  ${l.categoria}  —  ${l.skus} SKUs`);
    if (itens.length > 14) linhas.push(`   … e mais ${itens.length - 14}`);
    linhas.push(`\nTotal: ${itens.reduce((s, l) => s + l.skus, 0)} SKUs em ${itens.length} lançamento(s)`);
    resumo.textContent = linhas.join("\n");
  }
  function preencherPendencias() {
    const pend = pendencias_do_diario(dias);
    const chaves = Object.keys(pend).sort(comparar);
    if (!chaves.length) { pendencias.replaceChildren(el("div", { style: { color: "#2e7d4f" } }, "✓ Nenhuma tarefa pendente.")); return; }
    pendencias.replaceChildren(...chaves.slice(0, 8).map((k) => el("div", { onclick: () => abrirDia(k), style: { cursor: "pointer", color: "#8a5a00", fontWeight: k === atual ? "700" : "400", padding: "1px 0" } },
      `⚠  ${DIAS_CURTOS[diaDaSemana(k)]} ${ddmm(k)}  —  ${pend[k].length} tarefa(s)` + (k === atual ? "   (esta página)" : ""))),
    ...(chaves.length > 8 ? [el("div", { style: { color: "#7c7466", fontSize: "12px" } }, `… e mais ${chaves.length - 8} dia(s)`)] : []));
  }
  function avisoPagina() {
    const qtd = tarefas_pendentes_texto(textoDaPagina(pagina)).length;
    lblPendente.textContent = qtd ? `⚠  ${qtd} tarefa(s) por fazer` : "";
  }
  function andar(passo) { let d = somarDias(atual, passo); while (diaDaSemana(d) > 4) d = somarDias(d, passo); abrirDia(d); }
  function irHoje() { let d = hojeIso(); while (diaDaSemana(d) > 4) d = somarDias(d, -1); abrirDia(d); }

  function salvar() {
    clearTimeout(agendado); agendado = null;
    if (!atual) return;
    dias = carregar_diario();
    if (strip(textoDaPagina(pagina))) {
      const agora = new Date(); const p = (n) => String(n).padStart(2, "0");
      dias[atual] = { segmentos: domParaSegmentos(pagina),
        atualizado: `${agora.getFullYear()}-${p(agora.getMonth() + 1)}-${p(agora.getDate())}T${p(agora.getHours())}:${p(agora.getMinutes())}:${p(agora.getSeconds())}` };
    } else delete dias[atual];
    try {
      salvar_diario(dias);
      const h = new Date();
      lblSalvo.textContent = `✓ Salvo às ${String(h.getHours()).padStart(2, "0")}:${String(h.getMinutes()).padStart(2, "0")}`;
    } catch (e) { lblSalvo.textContent = "Não salvou: " + e.message; }
    preencherSemana(); preencherPendencias();
    aoMudar && aoMudar();
  }
  function modificou() { avisoPagina(); clearTimeout(agendado); agendado = setTimeout(salvar, 1200); }

  function fecharJanela() { salvar(); fundo.remove(); document.removeEventListener("keydown", teclaGlobal, true); aberto = null; }
  function teclaGlobal(e) { if (e.key === "Escape") { e.preventDefault(); fecharJanela(); } }
  document.addEventListener("keydown", teclaGlobal, true);

  // ---------- edição ----------
  function linhaDe(no) { while (no && no.parentNode !== pagina) no = no.parentNode; return no; }
  function linhasSelecionadas() {
    const s = getSelection();
    if (!s.rangeCount) return [];
    const r = s.getRangeAt(0);
    const a = linhaDe(r.startContainer), z = linhaDe(r.endContainer);
    if (!a) return [];
    const todas = [...pagina.children];
    return todas.slice(todas.indexOf(a), todas.indexOf(z || a) + 1);
  }
  /** Separa os spans nas pontas da seleção e devolve os spans (ou textos) que estão dentro dela. */
  function spansSelecionados() {
    const s = getSelection();
    if (!s.rangeCount || s.isCollapsed) return [];
    const r = s.getRangeAt(0);
    const textos = [];
    const it = document.createNodeIterator(pagina, NodeFilter.SHOW_TEXT);
    for (let n = it.nextNode(); n; n = it.nextNode()) if (r.intersectsNode(n) && n.textContent) textos.push(n);
    const saida = [];
    for (let t of textos) {
      let ini = t === r.startContainer ? r.startOffset : 0;
      let fim = t === r.endContainer ? r.endOffset : t.length;
      if (ini >= fim) continue;
      if (t.parentNode.nodeName !== "SPAN") { const sp = span(t.textContent, []); t.replaceWith(sp); t = sp.firstChild; }
      const sp = t.parentNode;
      if (fim < t.length) { const resto = t.splitText(fim); const novo = span("", tagsDe(sp)); novo.firstChild?.remove(); novo.append(resto); sp.after(novo); }
      if (ini > 0) { const meio = t.splitText(ini); const novo = span("", tagsDe(sp)); novo.append(meio); sp.after(novo); saida.push(novo); }
      else saida.push(sp);
    }
    if (saida.length) {
      const r2 = document.createRange(); r2.setStartBefore(saida[0]); r2.setEndAfter(saida[saida.length - 1]);
      s.removeAllRanges(); s.addRange(r2);
    }
    return saida;
  }
  function trocarTags(sp, tags) { sp.dataset.tags = tags.join(" "); sp.removeAttribute("style"); Object.assign(sp.style, estiloDasTags(tags)); }
  function alternar(tag, tira = null) {
    const sps = spansSelecionados();
    if (!sps.length) return;
    const todos = sps.every((sp) => tagsDe(sp).includes(tag));
    for (const sp of sps) {
      let t = tagsDe(sp).filter((x) => x !== tag && x !== tira);
      if (!todos) t.push(tag);
      trocarTags(sp, t);
    }
    modificou();
  }
  function aplicarGrupo(prefixo, tag) {
    const sps = spansSelecionados();
    for (const sp of sps) trocarTags(sp, [...tagsDe(sp).filter((x) => !x.startsWith(prefixo)), ...(tag ? [tag] : [])]);
    if (sps.length) modificou();
  }
  function alinhar(tag) {
    for (const l of linhasSelecionadas()) estiloLinha(l, [...tagsDe(l).filter((x) => x !== "alinha_c" && x !== "alinha_d"), ...(tag ? [tag] : [])]);
    modificou();
  }
  function recuo(passo) {
    for (const l of linhasSelecionadas()) {
      const atualR = tagsDe(l).find((x) => x.startsWith("recuo_"));
      const n = Math.max(0, Math.min(6, (atualR ? Number(atualR.slice(6)) : 0) + passo));
      estiloLinha(l, [...tagsDe(l).filter((x) => !x.startsWith("recuo_")), ...(n ? [`recuo_${n}`] : [])]);
    }
    modificou();
  }
  const prefixo = (l) => (l.textContent.match(/^(• |☐ |☑ |\d+\. )/u) || [""])[0];
  function tirarPrefixo(l, p) {
    let falta = p.length;
    for (const sp of [...l.childNodes]) {
      if (!falta) break;
      const t = sp.textContent;
      if (t.length <= falta) { falta -= t.length; sp.remove(); } else { sp.textContent = t.slice(falta); falta = 0; }
    }
    for (const sp of l.querySelectorAll("span")) if (tagsDe(sp).includes("feito")) trocarTags(sp, tagsDe(sp).filter((x) => x !== "feito"));
  }
  function porPrefixo(l, tipo, numero) {
    l.querySelector("br")?.remove();
    if (tipo === "1") l.prepend(span(`${numero}. `, []));
    else if (tipo === "☐") l.prepend(span("☐", ["caixa"]), span(" ", []));
    else l.prepend(span("• ", []));
  }
  /** Se o cursor está no começo da linha (antes do marcador), leva-o para logo depois do marcador. */
  function cursorDepoisDoPrefixo(l) {
    const p = prefixo(l);
    const s = getSelection();
    if (!p || !s.rangeCount) return;
    const r = s.getRangeAt(0);
    if (!r.collapsed || linhaDe(r.startContainer) !== l) return;
    const antes = document.createRange(); antes.setStart(l, 0); antes.setEnd(r.startContainer, r.startOffset);
    if (antes.toString().length >= p.length) return;
    let falta = p.length;
    const it = document.createNodeIterator(l, NodeFilter.SHOW_TEXT);
    for (let t = it.nextNode(); t; t = it.nextNode()) {
      if (t.length >= falta) { const c = document.createRange(); c.setStart(t, falta); c.collapse(true); s.removeAllRanges(); s.addRange(c); return; }
      falta -= t.length;
    }
  }
  function lista(tipo) {
    const linhas = linhasSelecionadas();
    if (!linhas.length) return;
    const todos = linhas.every((l) => (tipo === "1" ? /^\d/u.test(prefixo(l)) : prefixo(l).startsWith(tipo)));
    let numero = 1;
    for (const l of linhas) {
      const p = prefixo(l);
      if (p) tirarPrefixo(l, p);
      if (todos) continue;
      porPrefixo(l, tipo, numero++);
    }
    for (const l of linhas) if (!l.childNodes.length) l.append(el("br"));
    if (linhas.length === 1) cursorDepoisDoPrefixo(linhas[0]);
    modificou();
  }
  function inserirNoCursor(nos) {
    const s = getSelection();
    if (!s.rangeCount) return;
    const r = s.getRangeAt(0);
    r.deleteContents();
    const frag = document.createDocumentFragment();
    nos.forEach((n) => frag.append(n));
    const ultimo = nos[nos.length - 1];
    r.insertNode(frag);
    r.setStartAfter(ultimo); r.collapse(true);
    s.removeAllRanges(); s.addRange(r);
  }
  function inserirHora() {
    const h = new Date();
    pagina.focus();
    inserirNoCursor([span(`[${String(h.getHours()).padStart(2, "0")}:${String(h.getMinutes()).padStart(2, "0")}] `, ["hora", "negrito"])]);
    modificou();
  }
  function inserirDivisor() {
    pagina.focus();
    const linhas = linhasSelecionadas();
    const depois = linhas[linhas.length - 1] || pagina.lastElementChild;
    const div = el("div.linha-diario", {}, span("─".repeat(30), []));
    estiloLinha(div, ["divisor"]);
    const nova = el("div.linha-diario", {}, el("br"));
    depois.after(div, nova);
    const r = document.createRange(); r.setStart(nova, 0); r.collapse(true);
    getSelection().removeAllRanges(); getSelection().addRange(r);
    modificou();
  }
  function limparFormatacao() {
    let sps = spansSelecionados();
    if (!sps.length) sps = linhasSelecionadas().flatMap((l) => [...l.querySelectorAll("span")]);
    for (const sp of sps) trocarTags(sp, tagsDe(sp).filter((t) => t === "caixa" || t === "feito"));
    for (const l of linhasSelecionadas()) estiloLinha(l, tagsDe(l).filter((t) => t.startsWith("recuo_")));
    modificou();
  }

  // estrutura: só div.linha-diario com spans dentro (o navegador às vezes cria outras coisas)
  function normalizar() {
    for (const no of [...pagina.childNodes]) {
      if (no.nodeType === 3) { const d = el("div.linha-diario", {}, span(no.textContent, [])); no.replaceWith(d); }
      else if (!no.classList?.contains("linha-diario")) { const d = el("div.linha-diario"); estiloLinha(d, []); d.append(span(no.textContent, [])); no.replaceWith(d); }
    }
    if (!pagina.children.length) pagina.append(el("div.linha-diario", {}, el("br")));
  }

  pagina.addEventListener("input", () => { normalizar(); modificou(); });
  pagina.addEventListener("paste", (e) => {
    e.preventDefault();
    const texto = (e.clipboardData.getData("text/plain") || "").replace(/\r\n?/g, "\n");
    const partes = texto.split("\n");
    if (partes.length === 1) { document.execCommand("insertText", false, texto); return; }
    partes.forEach((p, i) => { if (i) quebrarLinha(); if (p) document.execCommand("insertText", false, p); });
  });
  pagina.addEventListener("keydown", (e) => {
    const ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && e.key.toLowerCase() === "b") { e.preventDefault(); alternar("negrito"); }
    else if (ctrl && e.key.toLowerCase() === "i") { e.preventDefault(); alternar("italico"); }
    else if (ctrl && e.key.toLowerCase() === "u") { e.preventDefault(); alternar("sublinhado"); }
    else if (ctrl && e.key.toLowerCase() === "s") { e.preventDefault(); salvar(); }
    else if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enter(); }
  });

  /** Quebra a linha no cursor: a nova linha herda o alinhamento/recuo e o estilo do trecho. */
  function quebrarLinha() {
    const s = getSelection();
    if (!s.rangeCount) return null;
    const r = s.getRangeAt(0);
    r.deleteContents();
    const linha = linhaDe(r.startContainer) || pagina.lastElementChild;
    const fim = document.createRange();
    fim.setStart(r.startContainer, r.startOffset);
    fim.setEndAfter(linha.lastChild || linha);
    const resto = fim.extractContents();
    const nova = el("div.linha-diario");
    estiloLinha(nova, tagsDe(linha).filter((t) => t !== "divisor"));
    for (const n of [...resto.childNodes]) if (n.textContent) nova.append(n.nodeName === "SPAN" ? n : span(n.textContent, []));
    for (const sp of [...linha.querySelectorAll("span")]) if (!sp.textContent) sp.remove();
    if (!linha.childNodes.length) linha.append(el("br"));
    if (!nova.childNodes.length) nova.append(el("br"));
    linha.after(nova);
    const c = document.createRange(); c.setStart(nova, 0); c.collapse(true);
    s.removeAllRanges(); s.addRange(c);
    return [linha, nova];
  }

  function enter() {
    const [linha] = linhasSelecionadas();
    const p = linha ? prefixo(linha) : "";
    if (p && !strip(linha.textContent.slice(p.length))) {   // item vazio: termina a lista
      tirarPrefixo(linha, p);
      if (!linha.childNodes.length) linha.append(el("br"));
      modificou();
      return;
    }
    const par = quebrarLinha();
    if (par && p) {
      const nova = par[1];
      for (const sp of nova.querySelectorAll("span")) if (tagsDe(sp).includes("feito")) trocarTags(sp, tagsDe(sp).filter((x) => x !== "feito"));
      porPrefixo(nova, /^\d/u.test(p) ? "1" : "☐☑".includes(p[0]) ? "☐" : "•", parseInt(p, 10) + 1);
      cursorDepoisDoPrefixo(nova);
    }
    modificou();
  }

  // clique no ☐/☑ do começo da linha marca/desmarca a tarefa
  pagina.addEventListener("click", (e) => {
    const sp = e.target.closest?.("span");
    if (!sp || !["☐", "☑"].includes(sp.textContent) || !tagsDe(sp).includes("caixa")) return;
    const linha = linhaDe(sp);
    if (linha.firstChild !== sp) return;
    const feito = sp.textContent === "☐";
    sp.textContent = feito ? "☑" : "☐";
    for (const outro of [...linha.querySelectorAll("span")].slice(1)) {
      const t = tagsDe(outro).filter((x) => x !== "feito");
      trocarTags(outro, feito ? [...t, "feito"] : t);
    }
    salvar();
    avisoPagina();
  });

  aberto = { abrirDia };
  abrirDia(dia);
}

// ---------------- lista de todos os diários ----------------
export function abrirListaDiarios({ aoAbrir, aoMudar }) {
  const busca = el("input", { type: "text", size: 34, oninput: () => atualizar() });
  const lblTotal = el("span.sub.dir");
  const corpo = el("tbody");
  let selecionado = null;
  const fundo = el("div.fundo-dialogo", {},
    el("div.dialogo", { style: { maxWidth: "1000px", width: "92vw", height: "80vh" } },
      el("div.linha", { style: { justifyContent: "space-between" } }, el("h3", {}, "📚  Diários de bordo salvos"), botao("✕  Fechar", () => fundo.remove())),
      el("div.linha", { style: { marginBottom: "8px" } }, "Procurar no texto:", busca, lblTotal),
      el("div.rolagem-tabela", {}, el("table.tabela", {}, el("thead", {}, el("tr", {},
        ["Data", "Dia", "Semana", "Começo da anotação", "Pendentes", "Palavras", "Última alteração"].map((c) => el("th", {}, c)))), corpo)),
      el("div.barra", {}, botao("📖  Abrir este dia", abrir, "primario"), botao("Excluir anotação", excluir), botao("Atualizar", () => atualizar()),
        el("span.sub.dir", {}, "Dois cliques abre a página do dia."))));
  document.body.append(fundo);

  function atualizar() {
    const dias = carregar_diario();
    const b = strip(busca.value).toLowerCase();
    const linhas = [];
    for (const chave of Object.keys(dias).sort(comparar).reverse()) {
      const reg = dias[chave];
      const texto = texto_do_diario(reg);
      if (!strip(texto) || (b && !texto.toLowerCase().includes(b))) continue;
      const primeira = splitlines(texto).map((l) => strip(l)).find((l) => l) || "";
      const previa = [...primeira].length <= 90 ? primeira : [...primeira].slice(0, 87).join("") + "…";
      let alterado = reg.atualizado || "";
      const m = alterado.match(/^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/);
      if (m) alterado = `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}`;
      const pend = tarefas_pendentes_texto(texto).length;
      linhas.push({ chave, pend, valores: [ddmmaaaa(chave), DIAS_SEMANA[diaDaSemana(chave)], numero_semana(chave)[1], previa, pend ? `⚠ ${pend}` : "—", splitEspacos(texto).length, alterado] });
    }
    if (!linhas.some((l) => l.chave === selecionado)) selecionado = linhas[0]?.chave || null;
    corpo.replaceChildren(...linhas.map((l) => el("tr", {
      onclick: () => { selecionado = l.chave; atualizar(); }, ondblclick: () => { selecionado = l.chave; abrir(); },
      style: { cursor: "pointer", color: l.pend ? "var(--alerta)" : "", background: l.chave === selecionado ? "var(--selecao)" : "" } },
    l.valores.map((v) => el("td", {}, String(v))))));
    const total = Object.values(dias).filter((r) => strip(texto_do_diario(r))).length;
    lblTotal.textContent = b ? `${linhas.length} de ${total} dia(s) com anotação` : `${total} dia(s) com anotação`;
  }
  function abrir() { if (!selecionado) { mostrarAviso("Selecione um dia na lista"); return; } fundo.remove(); aoAbrir(selecionado); }
  async function excluir() {
    if (!selecionado) { mostrarAviso("Selecione um dia na lista"); return; }
    if (!await perguntar(`Apagar a anotação do dia ${ddmmaaaa(selecionado)}?\n\nIsso não tem volta.`)) return;
    const dias = carregar_diario();
    delete dias[selecionado];
    salvar_diario(dias);
    aoMudar && aoMudar();
    atualizar();
  }
  atualizar();
  busca.focus();
}
