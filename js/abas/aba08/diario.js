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
// o que faz parte do "estilo do que é digitado" (caixa, feito e hora não entram)
const DE_ESTADO = (t) => ["negrito", "italico", "sublinhado", "tachado", "sobre", "sub"].includes(t) || /^(tam|cor|marca|fam)_/.test(t);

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
  let estado = [];            // tags que valem para o próximo texto digitado (o "estado" do programa)
  let inicioDigitado = null;  // onde começou o que está sendo digitado
  let historico = [], passo = -1;   // desfazer / refazer: [{segs, cursor, tipo, hora}]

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
  const botoesEstado = {
    negrito: b("N", "Negrito (Ctrl+B)", () => alternar("negrito")), italico: b("I", "Itálico (Ctrl+I)", () => alternar("italico")),
    sublinhado: b("S", "Sublinhado (Ctrl+U)", () => alternar("sublinhado")), tachado: b("T̶", "Tachado (Ctrl+Shift+X)", () => alternar("tachado")),
    sobre: b("x²", "Sobrescrito", () => alternar("sobre", "sub")), sub: b("x₂", "Subscrito", () => alternar("sub", "sobre")),
  };
  const barra = el("div.barra-diario", {},
    b("↶", "Desfazer (Ctrl+Z)", () => andarHistorico(-1)), b("↷", "Refazer (Ctrl+Y)", () => andarHistorico(1)),
    selFonte, selTam, Object.values(botoesEstado),
    menuCores("Cor", CORES, "cor_"), menuCores("Marca-texto", MARCAS, "marca_"),
    b("⯇", "Alinhar à esquerda", () => alinhar(null)), b("≡", "Centralizar", () => alinhar("alinha_c")), b("⯈", "Alinhar à direita", () => alinhar("alinha_d")),
    b("⇤", "Diminuir recuo (Shift+Tab)", () => recuo(-1)), b("⇥", "Aumentar recuo (Tab)", () => recuo(1)),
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
    historico = []; passo = -1; registrar("abrir");
    lerEstado();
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
  function vaiSalvar() {
    lblSalvo.textContent = "Salvando…"; avisoPagina();
    clearTimeout(agendado); agendado = setTimeout(salvar, 900);
  }
  function modificou(tipo = "acao") { registrar(tipo); vaiSalvar(); }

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
    const linhas = todas.slice(todas.indexOf(a), todas.indexOf(z || a) + 1);
    // seleção que termina no comecinho de uma linha não pega essa linha
    if (linhas.length > 1 && posicaoDe(r.endContainer, r.endOffset) === inicioDaLinha(z)) linhas.pop();
    return linhas;
  }

  // ---------- posições (contadas em letras desde o começo da página; cada quebra de linha vale 1) ----------
  function inicioDaLinha(linha) {
    let n = 0;
    for (const l of pagina.children) { if (l === linha) break; n += l.textContent.length + 1; }
    return n;
  }
  function posicaoDe(no, off) {
    if (no === pagina) {
      const l = pagina.children[off];
      return l ? inicioDaLinha(l) : Math.max(0, textoDaPagina(pagina).length);
    }
    const linha = linhaDe(no);
    if (!linha) return 0;
    const r = document.createRange(); r.setStart(linha, 0); r.setEnd(no, off);
    return inicioDaLinha(linha) + r.toString().length;
  }
  function lerCursor() {
    const s = getSelection();
    if (!s.rangeCount || !pagina.contains(s.anchorNode)) return null;
    const r = s.getRangeAt(0);
    return [posicaoDe(r.startContainer, r.startOffset), posicaoDe(r.endContainer, r.endOffset)];
  }
  function pontoEm(pos) {
    let falta = pos, ultima = null;
    for (const l of pagina.children) {
      ultima = l;
      const tam = l.textContent.length;
      if (falta <= tam) {
        const it = document.createNodeIterator(l, NodeFilter.SHOW_TEXT);
        for (let t = it.nextNode(); t; t = it.nextNode()) { if (falta <= t.length) return [t, falta]; falta -= t.length; }
        return [l, 0];
      }
      falta -= tam + 1;
    }
    return [ultima, ultima.childNodes.length];
  }
  function porCursor([ini, fim]) {
    const r = document.createRange();
    r.setStart(...pontoEm(ini)); r.setEnd(...pontoEm(fim));
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }
  /** Tags da letra que fica logo antes de "pos" (na mesma linha), ou null. */
  function tagsAntes(pos) {
    const [no, off] = pontoEm(pos);
    return no.nodeType === 3 && off > 0 ? tagsDe(no.parentNode) : null;
  }

  // ---------- apagar passando de uma linha para outra ----------
  // (o Chrome junta as linhas perdendo a formatação da segunda; aqui cada pedaço fica com a sua)
  function apagarTrecho(ini, fim) {
    const pontoIni = pontoEm(ini), pontoFim = pontoEm(fim);
    const a = linhaDe(pontoIni[0]), z = linhaDe(pontoFim[0]);
    const cabeca = document.createRange(); cabeca.setStart(...pontoIni); cabeca.setEnd(a, a.childNodes.length);
    const cauda = document.createRange(); cauda.setStart(z, 0); cauda.setEnd(...pontoFim);
    cabeca.deleteContents(); cauda.deleteContents();
    if (!a.textContent) estiloLinha(a, tagsDe(z));
    while (a.nextElementSibling !== z) a.nextElementSibling.remove();
    a.append(...z.childNodes);
    z.remove();
    for (const n of [...a.childNodes]) if (!n.textContent) n.remove();
    if (!a.childNodes.length) a.append(el("br"));
    porCursor([ini, ini]);
  }
  const passaDeLinha = (ini, fim) => ini < fim && linhaDe(pontoEm(ini)[0]) !== linhaDe(pontoEm(fim)[0]);
  /** Se a seleção pega mais de uma linha, apaga-a (devolve true se apagou). */
  function apagarSelecaoDeLinhas() {
    const c = lerCursor();
    if (!c || !passaDeLinha(...c)) return false;
    apagarTrecho(...c);
    return true;
  }

  // ---------- estilo do que é digitado ----------
  /** Ao mudar o cursor de lugar, o estilo passa a ser o do texto ali (a letra antes do cursor). */
  function lerEstado() {
    const s = getSelection();
    if (!s.rangeCount || !pagina.contains(s.focusNode)) return;
    const pos = posicaoDe(s.focusNode, s.focusOffset);
    let tags = tagsAntes(pos);
    if (!tags) { const l = linhaDe(pontoEm(pos)[0]); tags = tagsDe(l?.querySelector("span")); }
    estado = tags.filter(DE_ESTADO);
    mostrarEstado();
  }
  function mostrarEstado() {
    for (const [nome, bt] of Object.entries(botoesEstado)) {
      bt.classList.toggle("ligado", estado.includes(nome));
      bt.setAttribute("aria-pressed", String(estado.includes(nome)));
    }
    selTam.value = estado.find((t) => t.startsWith("tam_")) || "";
    selFonte.value = (estado.find((t) => t.startsWith("fam_")) || "fam_" + FONTES[0]).slice(4);
  }
  /** O trecho recém-digitado fica com o estilo do estado, e não com o do vizinho. */
  function aplicarEstado(ini, fim) {
    if (fim <= ini) return;
    const [no] = pontoEm(fim);
    const antes = tagsAntes(ini) || [];
    const [prox, offProx] = pontoEm(fim);
    let depois = [];
    if (prox.nodeType === 3) depois = offProx < prox.length ? tagsDe(prox.parentNode) : tagsDe(prox.parentNode.nextSibling);
    const tags = [...estado, ...(antes.includes("feito") && depois.includes("feito") ? ["feito"] : [])];
    const iguais = (a, z) => a.length === z.length && a.every((t) => z.includes(t));
    if (no.nodeType === 3 && no.parentNode.nodeName === "SPAN" && no.parentNode.parentNode.parentNode === pagina && iguais(tagsDe(no.parentNode), tags)) return;
    porCursor([ini, fim]);
    for (const sp of spansSelecionados()) trocarTags(sp, tags);
    porCursor([fim, fim]);
  }

  // ---------- desfazer / refazer ----------
  function registrar(tipo) {
    const segs = domParaSegmentos(pagina);
    const chave = JSON.stringify(segs);
    const topo = historico[passo];
    if (topo && topo.chave === chave) return;
    historico.length = passo + 1;
    const novo = { segs, chave, cursor: lerCursor() || [0, 0], tipo, hora: Date.now() };
    // o que foi digitado de uma vez só se desfaz de uma vez só
    if (topo && (tipo === "digitar" || tipo === "apagar") && topo.tipo === tipo && novo.hora - topo.hora < 1000) historico[passo] = novo;
    else { historico.push(novo); if (historico.length > 300) historico.shift(); }
    passo = historico.length - 1;
  }
  function andarHistorico(d) {
    const h = historico[passo + d];
    if (!h) return;
    passo += d;
    h.hora = 0;                    // o que vier depois é um passo novo
    segmentosParaDom(h.segs, pagina);
    pagina.focus();
    porCursor(h.cursor);
    lerEstado();
    vaiSalvar();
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
    if (!sps.length) {             // sem seleção: vale para o que for digitado a partir daqui
      estado = estado.includes(tag) ? estado.filter((x) => x !== tag) : [...estado.filter((x) => x !== tira), tag];
      mostrarEstado();
      return;
    }
    const todos = tagsDe(sps[0]).includes(tag);
    for (const sp of sps) {
      let t = tagsDe(sp).filter((x) => x !== tag && x !== tira);
      if (!todos) t.push(tag);
      trocarTags(sp, t);
    }
    estado = [...estado.filter((x) => x !== tag && x !== tira), ...(todos ? [] : [tag])];
    mostrarEstado();
    modificou();
  }
  function aplicarGrupo(prefixo, tag) {
    estado = [...estado.filter((x) => !x.startsWith(prefixo)), ...(tag ? [tag] : [])];
    mostrarEstado();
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
    apagarSelecaoDeLinhas();
    const r = s.getRangeAt(0);
    r.deleteContents();
    // no meio de um trecho: divide o trecho, para o que entra ficar ao lado dele (e não dentro)
    const sp = r.startContainer.nodeType === 3 ? r.startContainer.parentNode : r.startContainer;
    if (sp.nodeName === "SPAN" && sp.parentNode?.parentNode === pagina) {
      const fim = document.createRange();
      fim.setStart(r.startContainer, r.startOffset); fim.setEnd(sp, sp.childNodes.length);
      const resto = fim.extractContents().textContent;
      if (resto) sp.after(span(resto, tagsDe(sp)));
      r.setStartAfter(sp); r.collapse(true);
      if (!sp.textContent) sp.remove();
    }
    linhaDe(r.startContainer)?.querySelector("br")?.remove();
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
    estado = [];
    mostrarEstado();
    modificou();
  }

  // estrutura: só div.linha-diario com spans dentro (o navegador às vezes cria outras coisas)
  function normalizar() {
    for (const no of [...pagina.childNodes]) {
      if (no.nodeType === 3) { const d = el("div.linha-diario", {}, span(no.textContent, [])); no.replaceWith(d); }
      else if (!no.classList?.contains("linha-diario")) { const d = el("div.linha-diario"); estiloLinha(d, []); d.append(span(no.textContent, [])); no.replaceWith(d); }
    }
    if (!pagina.children.length) pagina.append(el("div.linha-diario", {}, el("br")));
    // dentro da linha só vale <span data-tags> com texto: ao apagar e reescrever, o Chrome às vezes
    // embrulha os trechos em <font> ou cria spans por conta própria, e a formatação se perderia ao salvar
    const certo = (n) => n.nodeName === "BR" || (n.nodeName === "SPAN" && n.dataset.tags !== undefined && [...n.childNodes].every((x) => x.nodeType === 3));
    const tortas = [...pagina.children].filter((l) => ![...l.childNodes].every(certo));
    if (!tortas.length) return;
    const cursor = lerCursor();
    for (const l of tortas) {
      const nos = [];
      const it = document.createNodeIterator(l, NodeFilter.SHOW_TEXT);
      for (let t = it.nextNode(); t; t = it.nextNode()) {
        const dono = t.parentNode.closest("[data-tags]");
        if (t.length) nos.push(span(t.textContent, dono && dono !== l ? tagsDe(dono) : []));
      }
      l.replaceChildren(...(nos.length ? nos : [el("br")]));
    }
    if (cursor) porCursor(cursor);
  }

  // o que é digitado recebe o estilo marcado na barra (com acento, só depois que a letra fica pronta)
  const digitou = () => {
    const ini = inicioDigitado, c = lerCursor();
    inicioDigitado = null;
    if (ini !== null && c) aplicarEstado(ini, c[1]);
  };
  pagina.addEventListener("beforeinput", (e) => {
    if (e.inputType === "historyUndo" || e.inputType === "historyRedo") { e.preventDefault(); andarHistorico(e.inputType === "historyUndo" ? -1 : 1); }
    else if (e.inputType === "insertText" && !e.isComposing) { apagarSelecaoDeLinhas(); inicioDigitado = lerCursor()?.[0] ?? null; }
    else if (e.inputType.startsWith("delete") && !e.isComposing) {
      let [ini, fim] = lerCursor() || [0, 0];
      if (ini === fim) {             // no começo da linha, Backspace junta com a de cima; no fim, Delete junta com a de baixo
        const letras = textoDaPagina(pagina);
        if (e.inputType.endsWith("Backward") && letras[ini - 1] === "\n") ini--;
        else if (e.inputType.endsWith("Forward") && letras[fim] === "\n") fim++;
      }
      if (!passaDeLinha(ini, fim)) return;
      e.preventDefault();
      apagarTrecho(ini, fim);
      lerEstado();
      modificou("apagar");
    }
  });
  pagina.addEventListener("compositionstart", () => { inicioDigitado = lerCursor()?.[0] ?? null; });
  pagina.addEventListener("compositionend", () => { normalizar(); digitou(); modificou("digitar"); });
  pagina.addEventListener("input", (e) => {
    if (e.isComposing) { vaiSalvar(); return; }
    normalizar();
    if (e.inputType === "insertText") digitou();
    modificou(e.inputType?.startsWith("delete") ? "apagar" : "digitar");
  });
  pagina.addEventListener("mouseup", () => setTimeout(lerEstado, 0));   // o cursor só muda depois do mouseup
  pagina.addEventListener("keyup", (e) => {
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown", "Backspace", "Delete"].includes(e.key)) lerEstado();
  });
  pagina.addEventListener("paste", (e) => {
    e.preventDefault();
    const texto = (e.clipboardData.getData("text/plain") || "").replace(/\r\n?/g, "\n");
    const partes = texto.split("\n");
    apagarSelecaoDeLinhas();
    if (partes.length === 1) { document.execCommand("insertText", false, texto); return; }
    partes.forEach((p, i) => { if (i) quebrarLinha(); if (p) document.execCommand("insertText", false, p); });
  });
  pagina.addEventListener("keydown", (e) => {
    const ctrl = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    if (e.isComposing) return;
    if (ctrl && k === "z") { e.preventDefault(); andarHistorico(e.shiftKey ? 1 : -1); }
    else if (ctrl && k === "y") { e.preventDefault(); andarHistorico(1); }
    // Ctrl+T do programa: no navegador ele abre outra guia, então vale também Ctrl+Shift+X
    else if (ctrl && (k === "t" || (e.shiftKey && k === "x"))) { e.preventDefault(); alternar("tachado"); }
    else if (e.key === "Tab" && !ctrl && !e.altKey) {
      e.preventDefault();
      const [linha] = linhasSelecionadas();
      if (e.shiftKey) recuo(-1);
      else if (linha && prefixo(linha)) recuo(1);
      else { inserirNoCursor([span("\t", estado)]); modificou("digitar"); }
    }
    else if (ctrl && e.key.toLowerCase() === "b") { e.preventDefault(); alternar("negrito"); }
    else if (ctrl && e.key.toLowerCase() === "i") { e.preventDefault(); alternar("italico"); }
    else if (ctrl && e.key.toLowerCase() === "u") { e.preventDefault(); alternar("sublinhado"); }
    else if (ctrl && e.key.toLowerCase() === "s") { e.preventDefault(); salvar(); }
    else if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enter(); }
  });

  /** Quebra a linha no cursor: a nova linha herda o alinhamento/recuo e o estilo do trecho. */
  function quebrarLinha() {
    const s = getSelection();
    if (!s.rangeCount) return null;
    apagarSelecaoDeLinhas();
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
    registrar("acao");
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
