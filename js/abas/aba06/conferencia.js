// Aba 06 - Sub-aba 1 "Conferência automática" (subaba_1_conferencia.py): a cor da foto confere com a
// cor da planilha? Pasta das fotos + colunas CÓDIGO e COR coladas -> tabela com a situação de cada linha,
// prévia, copiar situação para o Excel e Excel com fotos.
import { el, botao, grupo } from "../../ui/dom.js";
import { CaixaTexto, GrupoRolagem } from "../../ui/caixa_texto.js";
import { info, aviso, perguntar, mostrarAviso } from "../../ui/dialogos.js";
import { limpar_linhas, limpar_celula } from "../../nucleo/texto.js";
import { escolherPasta } from "../../nucleo/arquivos.js";
import { indexar_entradas, fotos_do_codigo, normalizar_codigo } from "../../nucleo/fotos.js";
import { preparar_para_excel, copiarTexto } from "../../nucleo/excel.js";
import {
  MAX_LINHAS_CORES, SITUACOES, SITUACAO_OK, SITUACAO_DIVERGE, SITUACAO_VERIFICAR,
  SITUACAO_SEM_FOTO, SITUACAO_ERRO, avaliar_cor,
} from "./logica_cores.js";
import { CORES_SITUACAO_TELA, lerPastas, trabalhadores, canvasDaFoto, texto_detectado, abrirFotos, excelConferencia } from "./comum.js";

export function montarConferencia(f, estado) {
  let pasta = null;
  let geracao = 0, trabalhando = false, analisando = false, feitos = 0, total = 0;
  const linhasTabela = new Map();   // i -> <tr>
  let selecionado = null;

  // ---------------- fotos ----------------
  const campoPasta = el("input", { type: "text", readOnly: true, style: { flex: "1" }, placeholder: "nenhuma pasta escolhida" });
  const subpastas = el("input", { type: "checkbox", checked: true });
  f.append(grupo("Fotos",
    el("div.linha", {}, "Pasta das fotos:", campoPasta,
      botao("Selecionar pasta…", async () => {
        const p = await escolherPasta({ id: "westsup-fotos" });
        if (p) { pasta = p; campoPasta.value = p.nome; estado.pastaConferencia = p; }
      }),
      el("label", { style: { marginLeft: "12px" } }, subpastas, " Incluir subpastas")),
    el("div.sub", { style: { marginTop: "6px" } }, "As fotos devem ter o código no nome: 7893024507685_1.jpg, 7893024507685_2.jpg… " +
      "(a 1ª foto de cada código é a usada na conferência)")));

  // ---------------- colunas + resultado ----------------
  const caixaCodigos = new CaixaTexto("CÓDIGO (EAN/SKU)", { limite: MAX_LINHAS_CORES, altura: 14 });
  const caixaCores = new CaixaTexto("COR (planilha)", { limite: MAX_LINHAS_CORES, altura: 14 });
  const gr = new GrupoRolagem();
  gr.adicionar(caixaCodigos); gr.adicionar(caixaCores);

  const filtro = el("select", { onchange: () => preencherTabela() },
    ["Todas", ...SITUACOES].map((s) => el("option", { value: s }, s)));
  const lblResumo = el("span.sub", { style: { marginLeft: "auto" } });
  const corpoTabela = el("tbody");
  const tabela = el("table.tabela", {},
    el("thead", {}, el("tr", {}, ["#", "Código", "Cor na planilha", "Cor na foto", "Situação", "Fotos"].map((t, k) =>
      el("th", { style: { textAlign: [0, 4, 5].includes(k) ? "center" : "left", width: ["44px", "", "", "", "120px", "56px"][k] } }, t)))),
    corpoTabela);
  const previaFoto = el("div", {
    style: { width: "120px", height: "120px", flex: "none", display: "grid", placeItems: "center", background: "var(--campo)", border: "1px solid var(--borda-forte)", color: "var(--suave)", textAlign: "center", cursor: "pointer", fontSize: "12px" },
    onclick: () => abrirSelecionado(),
  }, "Selecione\numa linha");
  previaFoto.style.whiteSpace = "pre-line";
  const previaTexto = el("div", { style: { whiteSpace: "pre-line" } });
  const previaCores = el("div", { style: { display: "flex", gap: "6px", marginTop: "6px", flexWrap: "wrap" } });
  const resultado = el("div", { style: { display: "flex", flexDirection: "column", minWidth: "0", minHeight: "0" } },
    el("div.linha", {}, el("b", { style: { color: "var(--rotulo)", fontSize: "12px" } }, "RESULTADO"),
      el("span", { style: { marginLeft: "16px" } }, "Mostrar:"), filtro, lblResumo),
    el("div.rolagem-tabela", { style: { marginTop: "4px", minHeight: "260px" } }, tabela),
    el("div", { style: { display: "flex", gap: "10px", marginTop: "8px" } }, previaFoto,
      el("div", { style: { flex: "1", minWidth: "0" } }, previaTexto, previaCores)));
  f.append(el("div", { style: { display: "grid", gridTemplateColumns: "2fr 2fr 7fr", gap: "10px", marginTop: "10px", flex: "1", minHeight: "420px" } },
    caixaCodigos.raiz, caixaCores.raiz, resultado));

  // ---------------- botões ----------------
  const progresso = el("progress", { max: 1, value: 0, style: { width: "160px" } });
  const lblProgresso = el("span.sub");
  f.append(el("div.linha", { style: { marginTop: "10px" } },
    botao("Conferir cores", () => iniciar(true), "primario"),
    botao("Copiar situação", copiarSituacao),
    botao("Exportar Excel com fotos", exportar),
    botao("Limpar", limpar),
    el("span", { style: { marginLeft: "auto" } }, lblProgresso), progresso));

  // ---------------- montar a lista e analisar ----------------
  async function iniciar(analisar = true) {
    if (!pasta) { await aviso("Selecione a pasta onde estão as fotos."); return; }
    const codigos = limpar_linhas(caixaCodigos.obter());
    const cores = limpar_linhas(caixaCores.obter());
    if (!codigos.length) { await info("Cole a coluna de códigos (EAN/SKU) primeiro."); return; }
    if (codigos.length > MAX_LINHAS_CORES || cores.length > MAX_LINHAS_CORES) { await aviso(`O limite é ${MAX_LINHAS_CORES} linhas.`); return; }
    if (analisar && codigos.length !== cores.length) {
      if (!await perguntar(`Códigos: ${codigos.length} linhas\nCores: ${cores.length} linhas\n\n` +
        "As colunas não têm o mesmo tamanho, então podem não estar batendo. Continuar?")) return;
    }
    const cientificos = codigos.filter((c) => /\d[.,]\d+E\+\d+/i.test(c));
    if (cientificos.length) {
      await aviso(`${cientificos.length} código(s) vieram do Excel em notação científica ` +
        `(ex.: ${cientificos[0]}), então não dá para achar as fotos.\n\n` +
        "No Excel, formate a coluna de EAN como Número sem casas decimais (ou Texto) e copie de novo.");
    }
    lblProgresso.textContent = "Procurando fotos…";
    let indice;
    try {
      const { entradas, arquivos } = await lerPastas([pasta], subpastas.checked);
      for (const [k, v] of arquivos) estado.arquivos.set(k, v);
      indice = indexar_entradas(entradas);
    } catch (e) {
      lblProgresso.textContent = "";
      await aviso(`Não consegui ler a pasta:\n${e.message || e}`);
      return;
    }
    geracao++;
    trabalhadores().cancelar();
    const itens = [];
    const n = Math.max(codigos.length, cores.length);
    for (let i = 0; i < n; i++) {
      const codigo = i < codigos.length ? normalizar_codigo(codigos[i]) : "";
      const cor = i < cores.length ? limpar_celula(cores[i]) : "";
      const item = { _i: i, linha: i + 1, codigo, cor, vazio: !codigo, fotos: codigo ? fotos_do_codigo(indice, codigo) : [],
        situacao: "", explicacao: "", analise: null };
      if (!item.vazio && !item.fotos.length) { item.situacao = SITUACAO_SEM_FOTO; item.explicacao = "Nenhuma foto com esse código na pasta"; }
      itens.push(item);
    }
    estado.itens = itens;
    selecionado = null;
    mostrarPrevia();
    preencherTabela();
    iniciarTrabalho(analisar);
  }

  function iniciarTrabalho(analisar) {
    const tarefas = [];
    estado.itens.forEach((item, i) => { if (item.fotos.length) tarefas.push([i, item.fotos[0]]); });
    const g = geracao;
    progresso.max = Math.max(1, tarefas.length); progresso.value = 0;
    feitos = 0; total = tarefas.length; analisando = analisar;
    if (!tarefas.length) { fimTrabalho(); return; }
    trabalhando = true;
    lblProgresso.textContent = (analisar ? "Conferindo" : "Carregando fotos") + "…";
    const pool = trabalhadores();
    let restantes = tarefas.length;
    for (const [i, caminho] of tarefas) {
      (async () => {
        let mini = estado.miniaturas.get(caminho), analise = analisar ? estado.analises.get(caminho) : null, erro = null;
        try {
          if (!mini || (analisar && !analise)) {
            const r = await pool.pedir(await estado.arquivos.get(caminho)(), 220, analisar && !analise);
            mini = mini || r.mini;
            analise = analise || r.analise;
          }
        } catch (e) { erro = e.message || String(e); }
        if (g !== geracao) return;
        if (erro === "cancelado") return;
        const item = estado.itens[i];
        feitos++;
        if (!erro) {
          estado.miniaturas.set(caminho, mini);
          if (analise) {
            estado.analises.set(caminho, analise);
            item.analise = analise;
            [item.situacao, item.explicacao] = avaliar_cor(item.cor, analise);
          }
        } else {
          item.situacao = SITUACAO_ERRO;
          item.explicacao = `Não foi possível abrir a foto: ${erro}`;
        }
        atualizarLinha(i);
        progresso.value = feitos;
        lblProgresso.textContent = `${analisando ? "Conferindo" : "Carregando"} ${feitos}/${total}…`;
        if (--restantes === 0) fimTrabalho();
      })();
    }
  }

  function fimTrabalho() {
    trabalhando = false;
    progresso.value = progresso.max;
    lblProgresso.textContent = "Pronto";
    for (const i of linhasTabela.keys()) atualizarLinha(i);
    atualizarResumo();
  }

  // ---------------- tabela ----------------
  function valoresLinha(item) {
    const situacao = item.situacao || (item.fotos.length && trabalhando ? "…" : "");
    return [item.linha, item.codigo, item.cor, texto_detectado(item), situacao, item.codigo ? item.fotos.length : ""];
  }
  const passaFiltro = (item) => (item.vazio ? filtro.value === "Todas" : filtro.value === "Todas" || item.situacao === filtro.value);

  function novaLinha(i) {
    const tr = el("tr", { style: { cursor: "default" }, onclick: () => { selecionado = i; marcarSelecao(); mostrarPrevia(); }, ondblclick: () => abrirSelecionado() });
    linhasTabela.set(i, tr);
    pintarLinha(i);
    return tr;
  }
  function pintarLinha(i) {
    const tr = linhasTabela.get(i), item = estado.itens[i];
    const cores = CORES_SITUACAO_TELA[item.situacao];
    tr.style.background = i === selecionado ? "var(--selecao)" : cores ? cores[0] : "";
    tr.style.color = cores ? cores[1] : "";
    tr.replaceChildren(...valoresLinha(item).map((v, k) => el("td", { style: { textAlign: [0, 4, 5].includes(k) ? "center" : "left" } }, String(v))));
  }
  function marcarSelecao() { for (const i of linhasTabela.keys()) pintarLinha(i); }

  function preencherTabela() {
    linhasTabela.clear();
    const trs = [];
    estado.itens.forEach((item, i) => { if (passaFiltro(item)) trs.push(novaLinha(i)); });
    corpoTabela.replaceChildren(...trs);
    atualizarResumo();
  }
  function atualizarLinha(i) {
    const tr = linhasTabela.get(i);
    if (tr) {
      if (passaFiltro(estado.itens[i])) pintarLinha(i);
      else { tr.remove(); linhasTabela.delete(i); }
    }
    if (selecionado === i) mostrarPrevia();
  }
  function atualizarResumo() {
    const contagem = {};
    for (const item of estado.itens) if (item.situacao) contagem[item.situacao] = (contagem[item.situacao] || 0) + 1;
    const simbolos = { [SITUACAO_OK]: "✓", [SITUACAO_DIVERGE]: "✗", [SITUACAO_VERIFICAR]: "?" };
    lblResumo.textContent = SITUACOES.filter((s) => contagem[s]).map((s) => `${simbolos[s] || "•"} ${contagem[s]} ${s.toLowerCase()}`).join("   ");
  }
  const itensDaTabela = () => [...linhasTabela.keys()].map((i) => estado.itens[i]).filter((it) => !it.vazio);

  // ---------------- prévia ----------------
  function mostrarPrevia() {
    previaCores.replaceChildren();
    if (selecionado === null || !estado.itens[selecionado]) {
      previaFoto.replaceChildren("Selecione\numa linha"); previaTexto.textContent = ""; return;
    }
    const item = estado.itens[selecionado];
    const mini = item.fotos.length ? estado.miniaturas.get(item.fotos[0]) : null;
    previaFoto.replaceChildren(mini ? canvasDaFoto(mini, 120) : "Sem foto");
    const linhas = [`Linha ${item.linha}  ·  ${item.codigo}  ·  ${item.fotos.length} foto(s)`, `Planilha: ${item.cor || "(vazio)"}`];
    if (item.situacao) linhas.push(`${item.situacao}: ${item.explicacao}`);
    if (item.fotos.length) linhas.push("Clique na foto para ver todas");
    previaTexto.textContent = linhas.join("\n");
    if (item.analise) {
      for (const c of item.analise.cores.slice(0, 5)) {
        const largura = Math.max(46, Math.trunc(c.pct * 4));
        previaCores.append(el("div", { style: { width: largura + "px" } },
          el("div", { style: { height: "18px", background: `rgb(${c.rgb.join(",")})`, border: "1px solid var(--borda)" } }),
          el("div", { style: { fontSize: "11px", color: "var(--suave)", whiteSpace: "nowrap" } }, `${c.nome} ${c.pct}%`)));
      }
    }
  }
  function abrirSelecionado() {
    if (selecionado !== null && estado.itens[selecionado]) abrirFotos(estado.itens[selecionado], estado.arquivos);
  }

  // ---------------- copiar / exportar / limpar ----------------
  async function copiarSituacao() {
    if (!estado.itens.length) { await info("Confira as cores primeiro."); return; }
    const linhas = estado.itens.map((item) => {
      if (item.vazio) return "";
      if (item.situacao === SITUACAO_DIVERGE && item.analise) return `${item.situacao} (foto: ${item.analise.cores[0].nome})`;
      return item.situacao;
    });
    while (linhas.length && !linhas[linhas.length - 1]) linhas.pop();
    await copiarTexto(preparar_para_excel(linhas), linhas);
    mostrarAviso(`✓ ${linhas.length} linha(s) copiadas, na mesma ordem dos códigos`);
  }

  async function exportar() {
    const itens = itensDaTabela();
    if (!itens.length) { await info("Não há produtos para exportar (confira as cores ou carregue as fotos primeiro, e veja os filtros)."); return; }
    try {
      await excelConferencia(itens, { miniaturas: estado.miniaturas, arquivos: estado.arquivos, progresso: (t) => { lblProgresso.textContent = t; } });
      mostrarAviso(`✓ Excel salvo com ${itens.length} produto(s)`);
    } catch (e) {
      await aviso(`Erro ao gerar o Excel:\n${e.message || e}`);
    } finally {
      lblProgresso.textContent = "";
    }
  }

  function limpar() {
    geracao++;
    trabalhando = false;
    trabalhadores().cancelar();
    caixaCodigos.limpar(); caixaCores.limpar();
    estado.itens = [];
    selecionado = null;
    corpoTabela.replaceChildren(); linhasTabela.clear();
    mostrarPrevia();
    lblResumo.textContent = ""; lblProgresso.textContent = "";
    progresso.value = 0;
  }

  return { parar: () => { geracao++; } };
}
