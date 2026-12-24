// Aba 08 - Contabilizador: a tela (equivalente a abas/aba_08_contabilizador/interface.py e calendario.py).
// Os lançamentos ficam guardados neste navegador, no mesmo formato do contabilizador.json do programa
// (dá para importar e exportar). O Diário de bordo abre por cima da tela (diario.js).
import { el, botao, grupo, avisarSubaba } from "../../ui/dom.js";
import { info, aviso, perguntar, mostrarAviso } from "../../ui/dialogos.js";
import { limpar_celula } from "../../nucleo/texto.js";
import { strip, isdigitTexto, int, comparar } from "../../nucleo/py.js";
import { preparar_para_excel, copiarTexto } from "../../nucleo/excel.js";
import { baixar } from "../../nucleo/zip.js";
import { criarXlsx } from "../../nucleo/xlsx.js";
import {
  DIAS_SEMANA, DIAS_CURTOS, MESES, somarDias, diaDaSemana, hojeIso, ddmm, ddmmaaaa, segunda_da_semana,
  dias_uteis_da_semana, numero_semana, texto_semana, somar, tabela_semana, resumo_semanas, resumo_categorias,
  carregar_contabil, salvar_contabil, carregar_diario, salvar_diario, pendencias_do_diario,
} from "./logica.js";

const PERIODOS = ["Dia selecionado", "Semana selecionada", "Mês do calendário", "Tudo"];
const hojeUtil = () => { let d = hojeIso(); while (diaDaSemana(d) > 4) d = somarDias(d, -1); return d; };

export function montar({ nome, fechar }) {
  let lancamentos = carregar_contabil();
  let editando = null;
  let dia = hojeUtil();
  let mes = dia.slice(0, 7) + "-01";
  let notas = carregar_diario();
  let pendentes = pendencias_do_diario(notas);
  let abaAtual = 0;
  let selecionado = null;   // id do lançamento marcado na tabela

  // ---------------- cartões ----------------
  const cartoes = {};
  const linhaCartoes = el("div", { style: { display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "8px" } },
    ["Hoje", "Esta semana", "Este mês", "Dia selecionado"].map((n) => {
      const valor = el("div", { style: { color: "var(--destaque)", fontSize: "26px", fontWeight: "700" } }, "0");
      const detalhe = el("div.sub", { style: { fontSize: "11px" } });
      cartoes[n] = { valor, detalhe };
      return el("div.grupo", { style: { margin: 0, padding: "8px 12px" } },
        el("div.sub", { style: { fontSize: "11px", fontWeight: "700" } }, n.toUpperCase()), valor, detalhe);
    }));

  // ---------------- calendário ----------------
  const faixa = el("button", { type: "button", onclick: abrirPendencia, style: { display: "none", width: "100%", textAlign: "left",
    background: "var(--alerta-fundo)", color: "var(--alerta)", fontWeight: "700", border: 0, padding: "6px 8px", marginBottom: "8px", cursor: "pointer" } });
  const lblMes = el("b", { style: { flex: "1", textAlign: "center", color: "var(--titulo)" } });
  const gradeCal = el("div", { style: { display: "grid", gridTemplateColumns: "38px repeat(5, 54px)", gap: "2px" } });
  const calendario = el("div.grupo", { style: { margin: 0, padding: "8px" } },
    el("div.linha", { style: { marginBottom: "6px" } }, botao("◀", () => mudarMes(-1), "mini"), lblMes,
      botao("▶", () => mudarMes(1), "mini"), botao("Hoje", () => escolher(hojeUtil()), "mini")),
    gradeCal,
    el("div.sub", { style: { fontSize: "10px", marginTop: "6px" } }, "Verde = SKUs  ·  ✎ = anotação  ·  ⚠ = tarefa sem marcar  ·  2 cliques abre o diário"));

  function mudarMes(passo) {
    let a = Number(mes.slice(0, 4)), m = Number(mes.slice(5, 7)) + passo;
    if (m < 1) { a--; m = 12; } else if (m > 12) { a++; m = 1; }
    mes = `${String(a).padStart(4, "0")}-${String(m).padStart(2, "0")}-01`;
    desenharCalendario();
  }

  const skusDoDia = (d) => lancamentos.filter((l) => l.data === d).reduce((s, l) => s + l.skus, 0);
  const marcaDoDia = (d) => (d in pendentes ? "⚠" : d in notas ? "✎" : "");

  function desenharCalendario() {
    lblMes.textContent = `${MESES[Number(mes.slice(5, 7)) - 1]} ${mes.slice(0, 4)}`;
    const celulas = [el("div.sub", { style: { fontSize: "10px", textAlign: "center" } }, "Sem."),
      ...DIAS_CURTOS.slice(0, 5).map((n) => el("div.sub", { style: { fontWeight: "700", textAlign: "center" } }, n))];
    const hoje = hojeIso();
    const ultimo = somarDias(somarDias(mes.slice(0, 8) + "28", 4).slice(0, 8) + "01", -1);
    let seg = segunda_da_semana(mes);
    while (comparar(seg, ultimo) <= 0) {
      const mesma = segunda_da_semana(dia) === seg;
      const s = seg;
      celulas.push(el("button", { type: "button", onclick: () => semanaEscolhida(s), style: { border: 0, cursor: "pointer", fontSize: "11px", fontWeight: "700",
        background: mesma ? "var(--selecao)" : "transparent", color: mesma ? "var(--destaque)" : "var(--suave)" } }, String(numero_semana(seg)[1])));
      for (let n = 0; n < 5; n++) {
        const d = somarDias(seg, n);
        const fora = d.slice(0, 7) !== mes.slice(0, 7);
        const escolhido = d === dia;
        const fundo = escolhido ? "var(--primario)" : mesma ? "var(--selecao)" : "var(--campo)";
        const cor = escolhido ? "#fff" : fora ? "var(--borda-forte)" : "var(--texto)";
        const skus = skusDoDia(d);
        const marca = marcaDoDia(d);
        const rodape = (skus ? String(skus) : "") + (marca ? " " + marca : "");
        celulas.push(el("button", { type: "button", onclick: () => escolher(d), ondblclick: () => abrirDiario(d),
          style: { background: fundo, color: cor, border: `1px solid ${d === hoje ? "var(--destaque)" : fundo}`, cursor: "pointer", padding: "2px 0", lineHeight: "1.1" } },
          el("div", { style: { fontWeight: "700" } }, String(Number(d.slice(8, 10)))),
          el("div", { style: { fontSize: "10px", fontWeight: "700", minHeight: "12px", color: escolhido ? "#fff" : marca === "⚠" ? "var(--alerta)" : "var(--ok)" } }, rodape || " ")));
      }
      seg = somarDias(seg, 7);
    }
    gradeCal.replaceChildren(...celulas);
  }

  function escolher(d) {
    dia = d;
    mes = d.slice(0, 7) + "-01";
    btDiario.textContent = `📖  Diário de bordo  ·  ${DIAS_CURTOS[diaDaSemana(d)]} ${ddmm(d)}`;
    lblDia.textContent = `${DIAS_SEMANA[diaDaSemana(d)]}, ${ddmmaaaa(d)}\n${texto_semana(d)}`;
    atualizar();
  }

  function semanaEscolhida(segunda) { periodo.value = "Semana selecionada"; escolher(segunda); mostrarAba(1); }

  function atualizarFaixa() {
    const dias = Object.keys(pendentes);
    if (!dias.length) { faixa.style.display = "none"; return; }
    const tarefas = dias.reduce((s, k) => s + pendentes[k].length, 0);
    faixa.textContent = `⚠  ${tarefas} tarefa(s) sem marcar em ${dias.length} dia(s) do diário  ·  clique para abrir`;
    faixa.style.display = "";
  }

  function abrirPendencia() {
    const dias = Object.keys(pendentes).sort(comparar);
    if (dias.length) { escolher(dias[0]); abrirDiario(dias[0]); }
  }

  // ---------------- diário (abre por cima) ----------------
  async function abrirDiario(d) {
    const { abrirDiarioDeBordo } = await import("./diario.js");
    abrirDiarioDeBordo({ dia: d, lancamentosDoDia: (x) => lancamentos.filter((l) => l.data === x), aoMudar: diarioMudou, aoListar: abrirLista });
  }
  async function abrirLista() {
    const { abrirListaDiarios } = await import("./diario.js");
    abrirListaDiarios({ aoAbrir: (d) => { escolher(d); abrirDiario(d); }, aoMudar: diarioMudou });
  }
  function diarioMudou() {
    notas = carregar_diario();
    pendentes = pendencias_do_diario(notas);
    atualizarFaixa();
    desenharCalendario();
  }

  // ---------------- formulário ----------------
  const lblDia = el("div", { style: { color: "var(--destaque)", fontWeight: "700", whiteSpace: "pre-line", marginBottom: "6px" } });
  const ficha = el("input", { type: "text", size: 24 });
  const listaCategorias = el("datalist", { id: "westsup-categorias-" + Math.random().toString(36).slice(2) });
  const categoria = el("input", { type: "text", size: 24, list: listaCategorias.id });
  const skus = el("input", { type: "text", size: 8 });
  const obs = el("input", { type: "text", size: 24 });
  const btSalvar = botao("＋  Adicionar", salvar, "primario");
  const btCancelar = botao("Cancelar edição", cancelarEdicao);
  btCancelar.style.display = "none";
  const legendaForm = el("legend", {}, "Novo lançamento");
  for (const w of [ficha, categoria, skus]) w.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); salvar(); } });
  const campo = (rotulo, input) => el("label.linha", { style: { justifyContent: "space-between", margin: "3px 0", flexWrap: "nowrap" } }, rotulo, input);
  const form = el("fieldset.grupo", { style: { marginTop: "10px" } }, legendaForm, lblDia,
    campo("Código da ficha:", ficha), campo("Categoria:", categoria), listaCategorias, campo("SKUs cadastrados:", skus), campo("Observação:", obs),
    el("div.linha", { style: { marginTop: "8px" } }, btSalvar, btCancelar),
    el("div.sub", { style: { marginTop: "6px" } }, "Enter adiciona. O dia é o que está marcado no calendário."));

  const btDiario = botao("📖  Diário de bordo", () => abrirDiario(dia), "primario");
  btDiario.style.width = "100%"; btDiario.style.marginTop = "8px";
  const btLista = botao("📚  Ver todos os diários salvos", abrirLista);
  btLista.style.width = "100%"; btLista.style.marginTop = "4px";
  const arquivoImportar = el("input", { type: "file", accept: ".json", style: { display: "none" }, onchange: importar });

  // ---------------- tabelas ----------------
  const periodo = el("select", { onchange: () => atualizar() }, PERIODOS.map((p) => el("option", { value: p }, p)));
  periodo.value = "Semana selecionada";
  const busca = el("input", { type: "text", size: 20, oninput: () => atualizar() });
  const lblPeriodo = el("span.sub.dir");
  const lblTotal = el("span.sub.dir");
  const TABS = [
    { titulo: "Lançamentos", colunas: ["Data", "Dia", "Semana", "Ficha", "Categoria", "SKUs", "Observação"] },
    { titulo: "Semana por dia", colunas: ["Categoria", "Seg", "Ter", "Qua", "Qui", "Sex", "Total"] },
    { titulo: "Semanas", colunas: ["Semana", "Período", "Dias com cadastro", "Fichas", "SKUs", "Média por dia"] },
    { titulo: "Categorias", colunas: ["Categoria", "Fichas", "SKUs", "% dos SKUs"] },
  ];
  const barraAbas = el("div.subabas");
  for (const [i, t] of TABS.entries()) {
    t.rotulo = el("div.sub", { style: { margin: "6px 0 4px" } });
    t.cabeca = el("tr");
    t.corpo = el("tbody");
    t.botoes = el("div.barra", { style: { marginTop: "6px" } });
    t.quadro = el("div", { style: { display: "none", flexDirection: "column", flex: "1", minHeight: "0" } },
      t.rotulo, el("div.rolagem-tabela", { style: { minHeight: "320px" } }, el("table.tabela", {}, el("thead", {}, t.cabeca), t.corpo)), t.botoes);
    t.botao = el("button.subaba", { type: "button", onclick: () => mostrarAba(i) }, t.titulo);
    barraAbas.append(t.botao);
  }
  TABS[0].botoes.append(botao("Editar", editar), botao("Excluir", excluir));
  TABS[1].botoes.append(botao("◀  Semana anterior", () => escolher(somarDias(segunda_da_semana(dia), -7))),
    botao("Próxima semana  ▶", () => escolher(somarDias(segunda_da_semana(dia), 7))));
  function mostrarAba(i) {
    abaAtual = i;
    TABS.forEach((t, k) => { t.botao.classList.toggle("ativa", k === i); t.quadro.style.display = k === i ? "flex" : "none"; });
    avisarSubaba(barraAbas, i);
  }

  // linhas da tabela: [valores...] e marca de total
  function preencher(t, cabecalho, linhas) {
    t.cabecalho = cabecalho;
    t.linhas = linhas;
    t.cabeca.replaceChildren(...cabecalho.map((c) => el("th", {}, c)));
    t.corpo.replaceChildren(...linhas.map((l) => {
      const tr = el("tr", { style: l.total ? { background: "var(--selecao)", color: "var(--titulo)", fontWeight: "700" } : {} },
        l.valores.map((v) => el("td", {}, String(v))));
      if (l.id) {
        tr.style.cursor = "pointer";
        if (l.id === selecionado) tr.style.background = "var(--selecao)";
        tr.addEventListener("click", () => { selecionado = l.id; atualizar(); });
        tr.addEventListener("dblclick", () => { selecionado = l.id; editar(); });
      }
      return tr;
    }));
  }

  function doPeriodo() {
    let itens, texto;
    const p = periodo.value;
    if (p === "Dia selecionado") { itens = lancamentos.filter((l) => l.data === dia); texto = ddmmaaaa(dia); }
    else if (p === "Semana selecionada") { const ds = new Set(dias_uteis_da_semana(dia)); itens = lancamentos.filter((l) => ds.has(l.data)); texto = texto_semana(dia); }
    else if (p === "Mês do calendário") { itens = lancamentos.filter((l) => l.data.slice(0, 7) === mes.slice(0, 7)); texto = `${MESES[Number(mes.slice(5, 7)) - 1]} ${mes.slice(0, 4)}`; }
    else { itens = [...lancamentos]; texto = "Todos os lançamentos"; }
    const b = strip(busca.value).toLowerCase();
    if (b) itens = itens.filter((l) => l.ficha.toLowerCase().includes(b) || l.categoria.toLowerCase().includes(b));
    itens.sort((a, c) => comparar(a.data, c.data) || comparar(a.criado || "", c.criado || ""));
    return [itens, texto];
  }

  function atualizar() {
    const [itens, texto] = doPeriodo();
    lblPeriodo.textContent = texto;
    const [tSkus, tFichas, qtd] = somar(itens);
    lblTotal.textContent = `${qtd} lançamento(s)  ·  ${tFichas} ficha(s)  ·  ${tSkus} SKUs`;

    preencher(TABS[0], TABS[0].colunas, [...itens].reverse().map((l) => ({ id: l.id,
      valores: [ddmmaaaa(l.data), DIAS_CURTOS[diaDaSemana(l.data)], numero_semana(l.data)[1], l.ficha, l.categoria, l.skus, l.obs || ""] })));
    TABS[0].rotulo.textContent = `${texto}  ·  duplo clique para editar, Delete para excluir`;

    const [dias, linhas, totais] = tabela_semana(lancamentos, dia);
    const linhasSemana = linhas.map(([cat, v, t]) => ({ valores: [cat, ...v.map((x) => x || ""), t] }));
    if (linhas.length) linhasSemana.push({ total: true, valores: ["TOTAL", ...totais, totais.reduce((a, b) => a + b, 0)] });
    preencher(TABS[1], ["Categoria", ...dias.map((d, n) => `${DIAS_CURTOS[n]} ${ddmm(d)}`), "Total"], linhasSemana);
    const ds = new Set(dias);
    const [sSkus, sFichas] = somar(lancamentos.filter((l) => ds.has(l.data)));
    TABS[1].rotulo.textContent = `${texto_semana(dia)}  ·  ${sFichas} ficha(s)  ·  ${sSkus} SKUs  ·  categorias x dias trabalhados`;

    preencher(TABS[2], TABS[2].colunas, resumo_semanas(periodo.value !== "Dia selecionado" ? itens : lancamentos).map(([seg, diasCom, f, k]) => ({
      valores: [numero_semana(seg)[1], `${ddmm(seg)} a ${ddmmaaaa(somarDias(seg, 4))}`, `${diasCom} de 5`, f, k, diasCom ? textoFloat(arredondar1(k / diasCom)) : 0] })));
    TABS[2].rotulo.textContent = "Uma linha por semana (segunda a sexta)  ·  média = SKUs ÷ dias com cadastro";

    const cats = resumo_categorias(itens).map(([c, f, k]) => ({ valores: [c, f, k, tSkus ? `${arredondar1(100 * k / tSkus).toFixed(1)}%` : "-"] }));
    if (itens.length) cats.push({ total: true, valores: ["TOTAL", tFichas, tSkus, "100%"] });
    preencher(TABS[3], TABS[3].colunas, cats);
    TABS[3].rotulo.textContent = texto;

    const categorias = [...new Set(lancamentos.map((l) => l.categoria))].sort((a, b) => comparar(a.toLowerCase(), b.toLowerCase()));
    listaCategorias.replaceChildren(...categorias.map((c) => el("option", { value: c })));
    atualizarCartoes();
    desenharCalendario();
  }

  function atualizarCartoes() {
    const hoje = hojeIso();
    const semana = new Set(dias_uteis_da_semana(hoje));
    const grupos = {
      "Hoje": [lancamentos.filter((l) => l.data === hoje), ddmm(hoje)],
      "Esta semana": [lancamentos.filter((l) => semana.has(l.data)), `Semana ${numero_semana(hoje)[1]}`],
      "Este mês": [lancamentos.filter((l) => l.data.slice(0, 7) === hoje.slice(0, 7)), MESES[Number(hoje.slice(5, 7)) - 1]],
      "Dia selecionado": [lancamentos.filter((l) => l.data === dia), ddmmaaaa(dia)],
    };
    for (const [n, [itens, det]] of Object.entries(grupos)) {
      const [k, f] = somar(itens);
      cartoes[n].valor.textContent = `${k} SKUs`;
      cartoes[n].detalhe.textContent = `${f} ficha(s)  ·  ${det}`;
    }
  }

  // ---------------- lançar / editar / excluir ----------------
  async function salvar() {
    const f = limpar_celula(ficha.value);
    let cat = limpar_celula(categoria.value, true);
    const textoSkus = strip(skus.value).replaceAll(".", "").replaceAll(",", "");
    if (!f) { await aviso("Preencha o código da ficha."); ficha.focus(); return; }
    if (!cat) { await aviso("Preencha a categoria."); categoria.focus(); return; }
    if (!isdigitTexto(textoSkus) || !/^\p{Nd}+$/u.test(textoSkus) || int(textoSkus) <= 0) {
      await aviso('Em "SKUs cadastrados" coloque um número maior que zero.'); skus.focus(); return;
    }
    const igual = lancamentos.find((l) => l.categoria.toLowerCase() === cat.toLowerCase());
    if (igual) cat = igual.categoria;
    const repetida = lancamentos.filter((l) => l.ficha.toLowerCase() === f.toLowerCase() && l.id !== editando);
    if (repetida.length && !await perguntar(`A ficha "${f}" já foi lançada em ${ddmmaaaa(repetida[0].data)} (${repetida[0].skus} SKUs).\n\nLançar mesmo assim?`)) return;
    let msg;
    if (editando) {
      for (const l of lancamentos) if (l.id === editando) Object.assign(l, { data: dia, ficha: f, categoria: cat, skus: int(textoSkus), obs: strip(obs.value) });
      msg = "✓ Lançamento alterado";
    } else {
      const agora = new Date();
      const p = (n, t = 2) => String(n).padStart(t, "0");
      const local = `${agora.getFullYear()}-${p(agora.getMonth() + 1)}-${p(agora.getDate())}T${p(agora.getHours())}:${p(agora.getMinutes())}:${p(agora.getSeconds())}.${p(agora.getMilliseconds(), 3)}000`;
      lancamentos.push({ id: local.replace(/\D/g, ""), criado: local, data: dia, ficha: f, categoria: cat, skus: int(textoSkus), obs: strip(obs.value) });
      msg = `✓ ${f}: ${textoSkus} SKUs em ${ddmm(dia)}`;
    }
    if (!gravar()) return;
    cancelarEdicao();
    categoria.value = cat;
    atualizar();
    mostrarAviso(msg);
    ficha.focus();
  }

  function gravar() {
    try { salvar_contabil(lancamentos); return true; }
    catch (e) { aviso(`Não consegui salvar os lançamentos:\n${e.message}`); return false; }
  }

  function doSelecionado() {
    const l = lancamentos.find((x) => x.id === selecionado);
    if (!l) mostrarAviso("Selecione um lançamento na lista");
    return l;
  }
  function editar() {
    const l = doSelecionado();
    if (!l) return;
    editando = l.id;
    ficha.value = l.ficha; categoria.value = l.categoria; skus.value = String(l.skus); obs.value = l.obs || "";
    legendaForm.textContent = "Editando lançamento";
    btSalvar.textContent = "Salvar alteração";
    btCancelar.style.display = "";
    escolher(l.data);
  }
  function cancelarEdicao() {
    editando = null;
    ficha.value = ""; skus.value = ""; obs.value = "";
    legendaForm.textContent = "Novo lançamento";
    btSalvar.textContent = "＋  Adicionar";
    btCancelar.style.display = "none";
  }
  async function excluir() {
    const l = doSelecionado();
    if (!l) return;
    if (!await perguntar(`Excluir o lançamento da ficha "${l.ficha}" (${l.skus} SKUs, ${ddmmaaaa(l.data)})?`)) return;
    lancamentos = lancamentos.filter((x) => x.id !== l.id);
    selecionado = null;
    if (gravar()) { atualizar(); mostrarAviso("✓ Lançamento excluído"); }
  }

  // ---------------- copiar / exportar / importar ----------------
  async function copiarTabela() {
    const t = TABS[abaAtual];
    if (!t.linhas?.length) { mostrarAviso("A tabela está vazia"); return; }
    const texto = [t.cabecalho.join("\t"), ...t.linhas.map((l) => l.valores.map(String).join("\t"))];
    await copiarTexto(preparar_para_excel(texto), texto);
    mostrarAviso(`✓ Tabela copiada (${t.linhas.length} linha(s))`);
  }

  async function exportar() {
    if (!lancamentos.length) { info("Ainda não há lançamentos."); return; }
    const [itens, texto] = doPeriodo();
    const tit = (t) => [{ v: t, estilo: "titulo" }];
    const cab = (c) => c.map((v) => ({ v, estilo: "cabecalho" }));
    const tot = (l) => (l[0] === "TOTAL" ? l.map((v) => ({ v, estilo: "total" })) : l);
    const [dias, linhas, totais] = tabela_semana(lancamentos, dia);
    const [skP, fiP] = somar(itens);
    const abas = [
      { nome: "Lançamentos", larguras: [12, 10, 9, 20, 24, 9, 30], congelar: "A3", linhas: [tit(`Lançamentos  ·  ${texto}`),
        cab(["Data", "Dia", "Semana", "Ficha", "Categoria", "SKUs", "Observação"]),
        ...itens.map((l) => [{ data: l.data }, DIAS_SEMANA[diaDaSemana(l.data)], numero_semana(l.data)[1], l.ficha, l.categoria, l.skus, l.obs || ""])] },
      { nome: "Semana por dia", larguras: [24, 11, 11, 11, 11, 11, 10], congelar: "A3", linhas: [tit(texto_semana(dia)),
        cab(["Categoria", ...dias.map((d, n) => `${DIAS_CURTOS[n]} ${ddmm(d)}`), "Total"]),
        ...linhas.map(([c, v, t]) => [c, ...v, t]), ...(linhas.length ? [tot(["TOTAL", ...totais, totais.reduce((a, b) => a + b, 0)])] : [])] },
      { nome: "Semanas", larguras: [9, 12, 12, 17, 9, 10, 14], congelar: "A3", linhas: [tit("Todas as semanas (segunda a sexta)"),
        cab(["Semana", "De", "Até", "Dias com cadastro", "Fichas", "SKUs", "Média por dia"]),
        ...resumo_semanas(lancamentos).map(([s, d, f, k]) => [numero_semana(s)[1], { data: s }, { data: somarDias(s, 4) }, d, f, k, d ? arredondar1(k / d) : 0])] },
      { nome: "Categorias", larguras: [26, 9, 10, 12], congelar: "A3", linhas: [tit(`Categorias  ·  ${texto}`),
        cab(["Categoria", "Fichas", "SKUs", "% dos SKUs"]),
        ...resumo_categorias(itens).map(([c, f, k]) => [c, f, k, skP ? arredondar1(100 * k / skP) : 0]),
        ...(itens.length ? [tot(["TOTAL", fiP, skP, 100])] : [])] },
    ];
    baixar(await criarXlsx(abas), `contabilizador_${hojeIso()}.xlsx`);
    mostrarAviso("✓ Excel salvo na pasta Downloads");
  }

  function exportarJson() {
    baixar(new Blob([JSON.stringify({ versao: 1, lancamentos }, null, 1)], { type: "application/json" }), "contabilizador.json");
    baixar(new Blob([JSON.stringify({ versao: 1, dias: carregar_diario() }, null, 1)], { type: "application/json" }), "diario_de_bordo.json");
  }

  async function importar() {
    const arquivos = [...arquivoImportar.files];
    arquivoImportar.value = "";
    for (const arq of arquivos) {
      try {
        const dados = JSON.parse(await arq.text());
        if (Array.isArray(dados.lancamentos)) {
          if (lancamentos.length && !await perguntar(`Trocar os ${lancamentos.length} lançamento(s) deste navegador pelos ${dados.lancamentos.length} de "${arq.name}"?`)) continue;
          lancamentos = dados.lancamentos; gravar();
        } else if (dados.dias && typeof dados.dias === "object") {
          if (Object.keys(notas).length && !await perguntar(`Trocar o diário deste navegador pelo de "${arq.name}" (${Object.keys(dados.dias).length} dia(s))?`)) continue;
          salvar_diario(dados.dias); diarioMudou();
        } else throw new Error("não é um contabilizador.json nem um diario_de_bordo.json");
        mostrarAviso(`✓ "${arq.name}" importado`);
      } catch (e) { aviso(`Não foi possível importar "${arq.name}":\n${e.message}`); }
    }
    atualizar();
  }

  document.addEventListener("keydown", (e) => {
    if (document.querySelector(".fundo-dialogo")) return;      // o Delete do diário (ou de outra janela) não é da tabela
    if (e.key === "Delete" && abaAtual === 0 && raiz.isConnected && raiz.offsetParent && !["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) excluir();
  });

  const raiz = el("div.aba", {},
    el("div.topo-aba", {}, el("h2", {}, nome), botao("✕  Fechar aba", fechar)),
    linhaCartoes,
    el("div", { style: { display: "flex", gap: "12px", marginTop: "10px", alignItems: "flex-start" } },
      el("div", { style: { width: "340px", flex: "none" } }, faixa, calendario, btDiario, btLista, form,
        el("div.linha", { style: { marginTop: "8px" } }, botao("Importar do programa…", () => arquivoImportar.click(), "mini"),
          botao("Exportar dados (.json)", exportarJson, "mini"), arquivoImportar)),
      el("div", { style: { flex: "1", minWidth: "0", display: "flex", flexDirection: "column" } },
        el("div.linha", {}, "Período:", periodo, "Buscar ficha/categoria:", busca, lblPeriodo),
        el("div", { style: { marginTop: "8px" } }, barraAbas), ...TABS.map((t) => t.quadro),
        el("div.barra", {}, botao("Exportar Excel", exportar, "primario"), botao("Copiar tabela (para o Excel)", copiarTabela), lblTotal))));

  mostrarAba(0);
  atualizarFaixa();
  escolher(dia);
  setTimeout(() => ficha.focus(), 0);
  return raiz;
}

/** round(x, 1) do Python: arredonda o valor exato do número; empate exato vai para o par. */
export function arredondar1(x) {
  const t = x * 10;
  if (!Number.isInteger(t) && Number.isInteger(t * 2) && (t * 2) / 20 === x) {
    const n = Math.floor(t);
    return (n % 2 === 0 ? n : n + 1) / 10;
  }
  return Number(x.toFixed(1));
}

/** Como o Python mostra um float (3.0 em vez de 3). */
export const textoFloat = (x) => (Number.isInteger(x) ? x.toFixed(1) : String(x));
