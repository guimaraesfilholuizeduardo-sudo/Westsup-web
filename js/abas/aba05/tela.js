// Aba 05 - Configurador de Descrição: a tela e as duas sub-abas
// (equivalente a abas/aba_05_configurador_descricao/interface.py).
// A base de informações fica guardada neste navegador e pode ser importada/exportada no mesmo
// formato do arquivo base_informacoes.json do programa.
import { el, botao, grupo, subabas } from "../../ui/dom.js";
import { CaixaTexto, GrupoRolagem, copiarParaExcel } from "../../ui/caixa_texto.js";
import { info, aviso, perguntar } from "../../ui/dialogos.js";
import { limpar_linhas } from "../../nucleo/texto.js";
import { strip, comparar } from "../../nucleo/py.js";
import { baixar } from "../../nucleo/zip.js";
import {
  MAX_LINHAS_CONFIG, MAX_LINHAS_BASE, capitalizar, contar_palavras, configurar_descricoes,
  chave_descricao, assimilar_informacoes, buscar_informacoes, carregar_base, salvar_base, baseDeJson, baseParaJson,
} from "./logica.js";

const MAX_CHIPS = 300;

export function montar({ nome, fechar }) {
  let selecionadas = [];
  let palavras = [];
  let agendado = null;
  let infosAtivas = false;
  let [nomeBase, baseItens] = carregar_base();

  const sa = subabas();
  const f = sa.adicionar("Configurar descrição");
  const fb = sa.adicionar("Base de informações");

  // ---------------- sub-aba "Configurar descrição" ----------------
  const busca = el("input", { type: "text", size: 24, oninput: () => desenharChips() });
  const infoPalavras = el("span.sub", { style: { marginLeft: "10px" } }, "Cole as descrições abaixo");
  const chips = el("div.chips");
  const lblSel = el("b", { style: { color: "var(--destaque)", marginLeft: "6px" } }, "(nenhuma)");
  const qtdDepois = el("select", { onchange: () => gerar(true) },
    Array.from({ length: 21 }, (_, i) => el("option", { value: i }, String(i))));
  qtdDepois.value = "1";
  f.append(grupo("Escolha as palavras principais (clique para marcar/desmarcar)",
    el("div.linha", {}, "Buscar palavra:", busca, infoPalavras),
    el("div", { style: { marginTop: "8px" } }, chips),
    el("div.linha", { style: { marginTop: "8px", justifyContent: "space-between" } },
      el("span", {}, el("span", { style: { color: "var(--rotulo)", fontWeight: "600", fontSize: "12px" } }, "Selecionadas:"), lblSel),
      botao("Limpar seleção", () => { selecionadas = []; desenharChips(); atualizarSelecao(); })),
    el("div.linha", { style: { marginTop: "8px" } }, "Copiar quantas palavras após a seleção?", qtdDepois,
      el("span.sub", {}, "(cada linha usa só as selecionadas que tiver; conta a partir da última delas)"))));

  const entrada = new CaixaTexto("DESCRIÇÕES (cole do Excel)", { altura: 5, limite: MAX_LINHAS_CONFIG,
    aoCtrlEnter: () => gerar(), aoMudar: () => { clearTimeout(agendado); agendado = setTimeout(analisar, 400); } });
  const saida = new CaixaTexto("RESULTADO (pronto para colar)", { altura: 5, limite: MAX_LINHAS_CONFIG });
  const infosOut = new CaixaTexto("", { altura: 5, limite: MAX_LINHAS_CONFIG });
  const g = new GrupoRolagem(); [entrada, saida, infosOut].forEach((c) => g.adicionar(c));
  entrada.raiz.style.flex = "5"; saida.raiz.style.flex = "4"; infosOut.raiz.style.flex = "2";
  const status = el("div.sub", { style: { textAlign: "right", marginTop: "6px" } }, "O resultado atualiza sozinho ao escolher as palavras");
  const btTrazer = botao("", () => trazerInfos(), "primario");
  const btCopiarInfo = botao("", () => copiarParaExcel(infosOut));
  f.append(
    el("div", { style: { display: "flex", gap: "12px", flex: "1", minHeight: "220px", marginTop: "10px" } }, entrada.raiz, saida.raiz, infosOut.raiz),
    status,
    el("div.barra", {}, botao("Gerar", () => gerar(), "primario"), botao("Copiar resultado", () => copiarParaExcel(saida)),
      botao("Limpar", limparTudo), el("span", { style: { width: "1px", alignSelf: "stretch", background: "var(--borda-forte)", margin: "0 8px" } }),
      btTrazer, btCopiarInfo));

  function definirStatus(texto, classe = "sub") { status.className = classe; status.style.textAlign = "right"; status.style.marginTop = "6px"; status.textContent = texto; }

  function analisar() {
    agendado = null;
    palavras = contar_palavras(limpar_linhas(entrada.obter()));
    const existentes = new Set(palavras.map((p) => p[0]));
    selecionadas = selecionadas.filter((p) => existentes.has(p));
    desenharChips();
    atualizarSelecao();
    if (infosAtivas) trazerInfos(true);
  }

  function desenharChips() {
    const filtro = strip(busca.value).toUpperCase();
    let mostradas = 0, totalFiltradas = 0;
    const frag = document.createDocumentFragment();
    for (const [palavra, qtd] of palavras) {
      if (filtro && !palavra.includes(filtro)) continue;
      totalFiltradas++;
      if (mostradas >= MAX_CHIPS) continue;
      const marcada = selecionadas.includes(palavra);
      frag.append(el("button.chip" + (marcada ? ".marcado" : ""), { type: "button", onclick: () => alternar(palavra) }, palavra, el("small", {}, String(qtd))));
      mostradas++;
    }
    chips.replaceChildren(frag);
    if (!palavras.length) infoPalavras.textContent = "Cole as descrições abaixo";
    else if (totalFiltradas > mostradas) infoPalavras.textContent = `Mostrando ${mostradas} de ${totalFiltradas} palavras (use a busca). O número = em quantas linhas a palavra aparece.`;
    else infoPalavras.textContent = `${totalFiltradas} palavras. O número = em quantas linhas a palavra aparece.`;
  }

  function alternar(palavra) {
    if (selecionadas.includes(palavra)) selecionadas = selecionadas.filter((p) => p !== palavra);
    else selecionadas.push(palavra);
    desenharChips();
    atualizarSelecao();
  }

  function atualizarSelecao() {
    lblSel.textContent = selecionadas.length ? selecionadas.map(capitalizar).join(" + ") : "(nenhuma)";
    gerar(true);
  }

  function gerar(silencioso = false) {
    const linhas = limpar_linhas(entrada.obter());
    if (!linhas.length) { if (!silencioso) info("Cole as descrições primeiro."); return; }
    if (linhas.length > MAX_LINHAS_CONFIG) {
      if (!silencioso) aviso(`Você colou ${linhas.length} linhas. O limite é ${MAX_LINHAS_CONFIG}.\nReduza a seleção e cole novamente.`);
      return;
    }
    if (!selecionadas.length) {
      saida.limpar();
      if (!silencioso) info("Clique em pelo menos uma palavra principal.");
      return;
    }
    const [res, semPalavras] = configurar_descricoes(linhas, selecionadas, Number(qtdDepois.value));
    saida.definir(res);
    if (semPalavras) definirStatus(`⚠ ${semPalavras} linha(s) não têm nenhuma palavra selecionada e ficaram vazias`, "alerta");
    else definirStatus(`✓ ${res.length} linha(s) geradas`, "ok");
  }

  function limparTudo() {
    entrada.limpar(); saida.limpar(); infosOut.limpar(); entrada.marcarLinhas([]);
    clearTimeout(agendado);
    infosAtivas = false; busca.value = ""; selecionadas = []; palavras = [];
    desenharChips(); lblSel.textContent = "(nenhuma)";
    definirStatus("O resultado atualiza sozinho ao escolher as palavras");
  }

  function nomeInfo() { return strip(inputNome.value) || "Informação"; }

  function trazerInfos(silencioso = false) {
    const n = nomeInfo();
    const linhas = limpar_linhas(entrada.obter());
    if (!baseItens.size) {
      if (!silencioso) info('A base de informações está vazia.\nVá na sub-aba "Base de informações", cole as colunas e clique em Assimilar.');
      return;
    }
    if (!linhas.length) { infosOut.limpar(); if (!silencioso) info("Cole as descrições primeiro."); return; }
    const [res, nao] = buscar_informacoes(baseItens, linhas);
    infosOut.definir(res);
    infosAtivas = true;
    entrada.marcarLinhas(nao);
    if (nao.length) {
      const quais = nao.length <= 8 ? nao.join(", ") : nao.slice(0, 8).join(", ") + "…";
      definirStatus(`⚠ ${n}: ${nao.length} descrição(ões) não estão na base (linhas ${quais}, em vermelho) e ficaram vazias`, "alerta");
    } else definirStatus(`✓ ${n}: todas as ${res.length} linha(s) encontradas na base`, "ok");
  }

  // ---------------- sub-aba "Base de informações" ----------------
  const inputNome = el("input", { type: "text", value: nomeBase, size: 18, oninput: () => { atualizarNomes(); salvar(); } });
  const baseDesc = new CaixaTexto("DESCRIÇÕES (coluna do Excel)", { altura: 6, limite: MAX_LINHAS_BASE });
  const baseValores = new CaixaTexto("", { altura: 6, limite: MAX_LINHAS_BASE });
  const gb = new GrupoRolagem(); gb.adicionar(baseDesc); gb.adicionar(baseValores);
  baseDesc.raiz.style.flex = "3"; baseValores.raiz.style.flex = "2";
  const lblQtd = el("span.sub");
  const buscaBase = el("input", { type: "text", style: { flex: "1" }, oninput: () => mostrarBase() });
  const thValor = el("th", { style: { width: "35%" } });
  const corpoTabela = el("tbody");
  const statusBase = el("span.sub");
  const arquivoImportar = el("input", { type: "file", accept: ".json,application/json", style: { display: "none" }, onchange: importar });

  fb.append(
    grupo("Configuração", el("div.linha", {}, "Nome da informação:", inputNome,
      el("span.sub", {}, 'Ex.: Cor, Material, Marca… (é o nome que aparece no botão "Trazer")'))),
    el("div.sub", { style: { margin: "10px 0 6px" } },
      "Cole a coluna de descrições e a coluna correspondente (linha 1 com linha 1) e clique em Assimilar. " +
      "A base fica guardada neste navegador até você clicar em Limpar infos, mesmo fechando o site."),
    el("div", { style: { display: "flex", gap: "12px", flex: "1", minHeight: "260px" } },
      baseDesc.raiz, baseValores.raiz,
      el("div", { style: { flex: "4", display: "flex", flexDirection: "column", minWidth: "0", marginLeft: "4px" } },
        el("div.linha", { style: { justifyContent: "space-between", fontSize: "12px" } },
          el("span", { style: { color: "var(--rotulo)", fontWeight: "600" } }, "GUARDADO NA BASE"), lblQtd),
        el("div.linha", { style: { margin: "4px 0" } }, "Buscar:", buscaBase),
        el("div.rolagem-tabela", {}, el("table.tabela", {}, el("thead", {}, el("tr", {}, el("th", {}, "Descrição"), thValor)), corpoTabela)))),
    el("div.barra", {}, botao("Assimilar", assimilar, "primario"),
      botao("Limpar campos", () => { baseDesc.limpar(); baseValores.limpar(); }),
      botao("Importar do programa…", () => arquivoImportar.click()), botao("Exportar", exportar), arquivoImportar,
      el("span.dir", {}, statusBase), botao("🗑  Limpar infos", limparInfos, "perigo")));

  function atualizarNomes() {
    const n = nomeInfo();
    btTrazer.textContent = `Trazer ${n.toLowerCase()}`;
    btCopiarInfo.textContent = `Copiar ${n.toLowerCase()}`;
    infosOut.definirTitulo(n.toUpperCase());
    baseValores.definirTitulo(`${n.toUpperCase()} (coluna do Excel)`);
    thValor.textContent = n;
  }

  function salvar() {
    try { salvar_base(strip(inputNome.value) || "Cor", baseItens); }
    catch (e) { aviso(`Não foi possível guardar a base neste navegador:\n${e.message}\n\nAs informações continuam valendo enquanto a página estiver aberta.`); }
  }

  function mostrarBase() {
    const filtro = strip(buscaBase.value) ? chave_descricao(buscaBase.value) : "";
    const chaves = [...baseItens.keys()].sort(comparar);
    const frag = document.createDocumentFragment();
    let mostrados = 0;
    for (const chave of chaves) {
      const item = baseItens.get(chave);
      if (filtro && !chave.includes(filtro) && !item.valor.toUpperCase().includes(filtro)) continue;
      if (mostrados < 2000) frag.append(el("tr", {}, el("td", {}, item.descricao), el("td", {}, item.valor.replaceAll("\t", " | "))));
      mostrados++;
    }
    corpoTabela.replaceChildren(frag);
    lblQtd.textContent = filtro ? `${mostrados} de ${baseItens.size} produto(s)` : `${baseItens.size} produto(s)`;
  }

  async function assimilar() {
    const descs = limpar_linhas(baseDesc.obter()), vals = limpar_linhas(baseValores.obter());
    const n = nomeInfo();
    if (!descs.length && !vals.length) { info(`Cole a coluna de descrições e a coluna de ${n.toLowerCase()} primeiro.`); return; }
    if (descs.length > MAX_LINHAS_BASE || vals.length > MAX_LINHAS_BASE) { aviso(`O limite é ${MAX_LINHAS_BASE} linhas por vez.`); return; }
    if (descs.length !== vals.length) {
      if (!await perguntar(`Descrições: ${descs.length} linhas\n${n}: ${vals.length} linhas\n\nAs colunas não têm o mesmo tamanho, então podem não estar batendo.\nAs linhas sem par serão ignoradas. Assimilar mesmo assim?`)) return;
    }
    const resumo = assimilar_informacoes(baseItens, descs, vals);
    salvar();
    mostrarBase();
    if (infosAtivas) trazerInfos(true);
    const guardadas = resumo.novas + resumo.atualizadas + resumo.iguais;
    const texto = `✓ ${guardadas} linha(s) assimiladas: ${resumo.novas} nova(s), ${resumo.atualizadas} atualizada(s)`;
    statusBase.className = "ok"; statusBase.textContent = texto;
    const avisos = [];
    if (resumo.sem_valor) avisos.push(`• ${resumo.sem_valor} descrição(ões) sem ${n.toLowerCase()} foram ignoradas.`);
    if (resumo.sem_descricao) avisos.push(`• ${resumo.sem_descricao} ${n.toLowerCase()}(s) sem descrição foram ignoradas.`);
    if (resumo.conflitos.length) {
      avisos.push(`• ${resumo.conflitos.length} descrição(ões) repetidas com valores diferentes:`);
      for (const c of resumo.conflitos.slice(0, 10)) avisos.push("   " + c);
      if (resumo.conflitos.length > 10) avisos.push("   …");
    }
    if (avisos.length) { statusBase.className = "alerta"; aviso(texto + "\n\n" + avisos.join("\n")); }
  }

  async function limparInfos() {
    if (!baseItens.size) { info("A base já está vazia."); return; }
    if (!await perguntar(`Apagar as ${baseItens.size} informação(ões) guardadas na base?\n\nIsso não mexe na sub-aba Configurar descrição.`)) return;
    baseItens = new Map();
    salvar(); mostrarBase();
    statusBase.className = "sub"; statusBase.textContent = "Base apagada";
    if (infosAtivas) { infosOut.limpar(); entrada.marcarLinhas([]); infosAtivas = false; }
  }

  async function importar() {
    const arq = arquivoImportar.files[0];
    arquivoImportar.value = "";
    if (!arq) return;
    try {
      const [nm, itens] = baseDeJson(await arq.text());
      if (baseItens.size && !await perguntar(`Trocar a base atual (${baseItens.size} produto(s)) pela do arquivo (${itens.size} produto(s))?`)) return;
      baseItens = itens; inputNome.value = nm;
      atualizarNomes(); salvar(); mostrarBase();
      statusBase.className = "ok"; statusBase.textContent = `✓ ${itens.size} produto(s) importados de "${arq.name}"`;
    } catch (e) { aviso(`Não foi possível ler "${arq.name}" como base de informações:\n${e.message}`); }
  }

  function exportar() {
    baixar(new Blob([baseParaJson(strip(inputNome.value) || "Cor", baseItens)], { type: "application/json" }), "base_informacoes.json");
  }

  atualizarNomes();
  mostrarBase();
  return el("div.aba", {}, el("div.topo-aba", {}, el("h2", {}, nome), botao("✕  Fechar aba", fechar)), sa.raiz);
}
