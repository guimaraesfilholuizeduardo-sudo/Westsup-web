// Aba 10 - Extraindo Fotos: a tela (equivalente a abas/aba_10_extraindo_fotos/interface.py).
// Pastas, coluna de SKU / ID, prévia (as fotos de cada linha e as que ficam de fora, com o motivo) e o ZIP.
// As fotos das pastas não são mexidas: as escolhidas são copiadas para um ZIP baixado pelo navegador.
import { el, botao, grupo } from "../../ui/dom.js";
import { CaixaTexto } from "../../ui/caixa_texto.js";
import { info, aviso, perguntar, mostrarAviso } from "../../ui/dialogos.js";
import { pastasDeFotos } from "../../ui/pastas_de_fotos.js";
import { limpar_linhas } from "../../nucleo/texto.js";
import { strip } from "../../nucleo/py.js";
import { copiarTexto } from "../../nucleo/excel.js";
import { criarZip, baixar, nomeDoZip, nomesUnicos } from "../../nucleo/zip.js";
import { LeitorDeFotos } from "../../nucleo/leitor_de_fotos.js";
import { basename, dirname } from "../../nucleo/ligacao_de_nomes.js";
import { planejar_extracao, chave_de_aprovacao_extracao, TITULO_ZIP } from "./logica.js";

const MAX_LINHAS = 2000;
const CORES = { ok: "var(--ok)", aprovada: "var(--destaque)", conferir: "var(--alerta)", problema: "var(--erro)",
  repetida: "var(--apagado)", foto: "var(--suave)", foto_duvida: "var(--alerta)", fora: "var(--erro)" };
const AJUDA = "Clique numa linha ou foto da prévia para ver os detalhes.  Duplo clique numa linha ⚠ Conferir aprova a linha " +
  "(depois de conferir as fotos); duplo clique numa foto abre a foto.";

export function montar({ nome, fechar }) {
  let linhas = [], arquivos = [], avisos = [];
  let aprovadas = new Set();
  let agendado = null, geracao = 0, ultima = null;
  let listagem = null;            // leitura das pastas já feita (refeita quando uma pasta muda)
  let selecionado = null;
  let zipando = false, ultimoZip = null;
  const abertas = new Map();      // id da linha -> aberta/fechada (só as que a pessoa mexeu)
  const itens = new Map();        // id da linha da tabela -> o que ela mostra
  const leitor = new LeitorDeFotos();

  // ---------------- tela ----------------
  const pastas = pastasDeFotos("westsup-extrair", () => { listagem = null; agendar(100); });
  const subpastas = el("input", { type: "checkbox", onchange: () => { listagem = null; agendar(100); } });
  const quadro = grupo("Pastas das fotos (de 1 a 4)", pastas.raiz,
    el("div.linha", { style: { marginTop: "6px" } }, el("label.check", {}, subpastas, "Incluir subpastas")),
    el("div.sub", { style: { marginTop: "4px" } }, "As fotos das pastas não são mexidas: as escolhidas são COPIADAS para um ZIP " +
      "baixado pelo navegador, com o nome que já têm."));
  const explicacao = el("div.sub", { style: { margin: "10px 0 6px" } },
    "Cole um SKU ou ID por linha. Só o código (ABC123) traz TODAS as fotos dele: ABC123.jpg, ABC123_01, ABC123_02, ABC123_Dobra…  " +
    "Com o número (ABC123_01) traz SÓ a foto _01. O código é comparado por pedaços inteiros do nome (\"2811\" nunca pega \"28111\"; " +
    "\"3064\" não pega \"3064_100_1\"); dúvida vira ⚠ e só entra aprovada. SKU e ID lado a lado (2 colunas do Excel) também valem.");
  const caixa = new CaixaTexto("SKU / ID (cole do Excel)", { altura: 18, limite: MAX_LINHAS, aoMudar: () => agendar(700) });

  const filtro = el("select", { onchange: () => preencher() }, ["Todas as linhas", "Só com problema", "Só OK"].map((t) => el("option", { value: t }, t)));
  const lblAvisos = el("div", { style: { color: "var(--alerta)", fontWeight: "700", fontSize: "12px", display: "none", margin: "4px 0", whiteSpace: "pre-line" } });
  const corpo = el("tbody");
  const rolagem = el("div.rolagem-tabela", { style: { minHeight: "0", marginTop: "4px" } }, el("table.tabela", {},
    el("thead", {}, el("tr", {}, ["Linha / foto", "SKU / ID colado", "Vai para o ZIP?", "Situação"].map((c) => el("th", {}, c)))), corpo));
  const lblDetalhe = el("div.sub", { style: { marginTop: "6px", whiteSpace: "pre-line", height: "6.5em", overflowY: "auto", flex: "none" } });
  const previa = el("div", { style: { display: "flex", flexDirection: "column", minWidth: "0", minHeight: "0" } },
    el("div.linha", { style: { justifyContent: "space-between" } }, el("b", { style: { color: "var(--rotulo)", fontSize: "12px" } }, "PRÉVIA (o que vai para o ZIP)"), filtro),
    lblAvisos, rolagem, lblDetalhe);
  caixa.raiz.style.minHeight = "0";
  const area = el("div", { style: { display: "grid", gridTemplateColumns: "2fr 7fr", gap: "8px", height: "500px", minHeight: "0" } }, caixa.raiz, previa);

  const btZip = botao("⤓  Baixar ZIP", baixarZip, "primario");
  const btAprovar = botao("Aprovar todas ⚠", aprovarTodas);
  const btDeNovo = botao("Baixar o ZIP de novo", () => baixar(ultimoZip.blob, ultimoZip.nome));
  const btFaltou = botao("Copiar o que faltou", copiarFaltou);
  btAprovar.disabled = btDeNovo.disabled = btFaltou.disabled = true;
  const status = el("span.sub.dir");
  const raiz = el("div.aba", {},
    el("div.topo-aba", {}, el("h2", {}, nome), botao("✕  Fechar aba", fechar)),
    quadro, explicacao, area,
    el("div.barra", {}, btZip, botao("Atualizar prévia", () => { listagem = null; atualizar(false); }), btAprovar, btDeNovo, btFaltou,
      botao("Limpar coluna", () => { caixa.limpar(); atualizar(true); }), status));

  // ---------------- prévia ----------------
  function agendar(espera) {
    clearTimeout(agendado);
    agendado = setTimeout(() => atualizar(true), espera);
  }

  /** Recalcula o plano e redesenha. Se outra atualização começar no meio, vale o resultado dela. */
  function atualizar(silencioso = false) {
    clearTimeout(agendado);
    ultima = recalcular(silencioso, ++geracao);
    return ultima;
  }

  async function recalcular(silencioso, minha) {
    const celulas = limpar_linhas(caixa.obter());
    const escolhidas = pastas.escolhidas();
    if (!escolhidas.length || !celulas.some((c) => strip(c))) {
      linhas = []; arquivos = []; avisos = [];
      preencher();
      if (!silencioso) info("Escolha a pasta das fotos e cole os SKUs / IDs.");
      return false;
    }
    let plano;
    try {
      if (!listagem) { if (!zipando) status.textContent = "Lendo as pastas…"; listagem = leitor.listar(escolhidas, subpastas.checked); }
      const fotos = await listagem;
      if (minha !== geracao) return ultima;
      plano = await planejar_extracao(fotos, celulas, aprovadas, (c) => leitor.resumo(c));
    } catch (e) {
      if (minha !== geracao) return ultima;
      listagem = null;
      linhas = []; arquivos = []; avisos = [];
      preencher();
      status.textContent = "✕ Não consegui ler a pasta";
      if (!silencioso) aviso(`Não consegui ler a pasta:\n${e.message || e}`);
      return false;
    }
    if (minha !== geracao) return ultima;
    ({ linhas, arquivos, avisos } = plano);
    // aprovação que não corresponde mais a nada (linha ou fotos mudaram) é esquecida
    aprovadas = new Set(linhas.filter((l) => l.aprovada).map(chave_de_aprovacao_extracao));
    preencher();
    return true;
  }

  /** Linhas que NÃO vão para o ZIP (sem fotos, com erro, ou ⚠ sem aprovação). */
  const faltaram = () => linhas.filter((l) => l.estado !== "repetida" && !l.ok);

  function linhaTabela(id, celulas, cor, dado, seta = null) {
    itens.set(id, dado);
    const [texto, ...resto] = celulas;
    const tr = el("tr", { style: { color: cor, cursor: "default", background: id === selecionado ? "var(--selecao)" : "" },
      onclick: () => selecionar(id), ondblclick: () => duploClique(dado) },
    el("td", { style: { paddingLeft: dado[0] === "linha" ? "6px" : "30px", whiteSpace: "nowrap" } }, seta, texto),
    ...resto.map((c) => el("td", {}, c)));
    tr.dataset.id = id;
    return tr;
  }

  function preencher() {
    itens.clear();
    const mostrar = filtro.value;
    let ok = 0, conferir = 0, problemas = 0;
    const trs = [];
    for (const item of linhas) {
      if (item.ok) ok++; else if (item.estado === "conferir") conferir++; else if (item.estado === "erro") problemas++;
      if (mostrar === "Só com problema" && (item.estado === "ok" || item.estado === "repetida")) continue;
      if (mostrar === "Só OK" && !item.ok) continue;
      const cor = item.estado === "conferir" ? (item.aprovada ? "aprovada" : "conferir") : item.estado === "erro" ? "problema" : item.estado;
      const id = `L${item.linha}`;
      const temFilhos = item.fotos.length + item.fora.length > 0;
      const aberta = abertas.get(id) ?? (item.estado === "conferir" || (item.estado === "erro" && item.fora.length > 0));
      const alternar = (e) => { e.stopPropagation(); abertas.set(id, !aberta); selecionado = id; preencher(); };
      const seta = temFilhos ? el("span", { style: { cursor: "pointer", padding: "4px 7px 4px 2px" }, title: aberta ? "Fechar" : "Ver as fotos",
        onclick: alternar, ondblclick: (e) => e.stopPropagation() }, aberta ? "▾" : "▸") : null;
      const vai = item.ok ? `sim · ${item.fotos.length}` : item.estado === "conferir" ? "não (aprove)" : "não";
      trs.push(linhaTabela(id, [`Linha ${item.linha}`, item.texto, vai, item.situacao], CORES[cor], ["linha", item], seta));
      if (!aberta) continue;
      item.fotos.forEach(([c, nota], n) => trs.push(linhaTabela(`F${item.linha}_${n}`, [basename(c), "", item.ok ? "sim" : "aguarda", nota],
        CORES[nota.startsWith("⚠") ? "foto_duvida" : "foto"], ["foto", item, c, nota])));
      item.fora.forEach(([c, motivo], n) => trs.push(linhaTabela(`X${item.linha}_${n}`, [basename(c), "", "✕ de fora", motivo], CORES.fora, ["fora", item, c, motivo])));
    }
    const topo = rolagem.scrollTop;
    corpo.replaceChildren(...trs);
    rolagem.scrollTop = topo;
    lblAvisos.style.display = avisos.length ? "" : "none";
    lblAvisos.textContent = avisos.join("\n");
    btAprovar.disabled = !linhas.some((l) => l.estado === "conferir" && !l.aprovada);
    btFaltou.disabled = !faltaram().length;
    const partes = [];
    if (linhas.length) {
      partes.push(`${ok} linha(s) prontas  ·  ${arquivos.length} foto(s) no ZIP`);
      if (conferir) partes.push(`⚠ ${conferir} para conferir`);
      if (problemas) partes.push(`✕ ${problemas} sem fotos / com erro`);
    }
    if (!zipando) status.textContent = partes.join("   ·   ");
    mostrarDetalhe();
  }

  function selecionar(id) {
    selecionado = id;
    for (const tr of corpo.children) tr.style.background = tr.dataset.id === id ? "var(--selecao)" : "";
    mostrarDetalhe();
  }

  function mostrarDetalhe() {
    const dado = itens.get(selecionado);
    let texto = AJUDA;
    if (dado?.[0] === "linha") {
      const item = dado[1];
      texto = `Linha ${item.linha}:  ${item.texto}   ·   ${item.situacao}`;
      if (item.notas.length) texto += "\n" + item.notas.slice(0, 12).map((n) => "• " + n).join("\n");
      if (item.notas.length > 12) texto += `\n• … e mais ${item.notas.length - 12}`;
      if (item.estado === "conferir") texto += item.aprovada ? "\nAprovada por você: vai para o ZIP (duplo clique para desaprovar)."
        : "\nConfira as fotos (duplo clique abre) e dê duplo clique nesta linha para aprovar.";
    } else if (dado) {
      const [tipo, , c, nota] = dado;
      texto = `${basename(c)}${tipo === "fora" ? "  (NÃO vai para o ZIP)" : ""}\nPasta: ${dirname(c)}`;
      if (tipo === "fora" || nota.startsWith("⚠")) texto += `\n${nota}`;
    }
    lblDetalhe.textContent = texto;
  }

  function duploClique(dado) {
    if (dado[0] !== "linha") { leitor.abrir(dado[2]); return; }
    const item = dado[1];
    if (item.estado !== "conferir") return;
    const chave = chave_de_aprovacao_extracao(item);
    if (!aprovadas.delete(chave)) aprovadas.add(chave);
    atualizar(true);
  }

  async function aprovarTodas() {
    const pendentes = linhas.filter((l) => l.estado === "conferir" && !l.aprovada);
    if (!pendentes.length) return;
    if (!await perguntar(`Aprovar as ${pendentes.length} linha(s) ⚠ Conferir?\n\nElas vão para o ZIP COM as fotos em dúvida. Faça isso só depois de conferir na prévia.`)) return;
    for (const l of pendentes) aprovadas.add(chave_de_aprovacao_extracao(l));
    await atualizar(true);
  }

  async function copiarFaltou() {
    const lista = faltaram();
    if (!lista.length) return;
    await copiarTexto(lista.map((l) => l.pedidos.map((p) => p.texto).join("\t")).join("\n"));
    mostrarAviso(`✓ ${lista.length} código(s) que faltaram copiados`);
  }

  // ---------------- ZIP ----------------
  async function baixarZip() {
    if (zipando) return;
    zipando = true;
    btZip.disabled = true;
    let final = null;
    try {
      listagem = null;        // confere as pastas como estão agora
      if (!await atualizar(false)) return;
      if (!arquivos.length) { await info("Nenhuma foto para pôr no ZIP (veja a coluna Situação da prévia)."); return; }
      const lista = [...arquivos], fotos = lista.map((c) => leitor.arquivos.get(c).arquivo);
      const fora = faltaram();
      if (fora.length) {
        const conferir = fora.filter((l) => l.estado === "conferir").length;
        let texto = `${lista.length} foto(s) vão para o ZIP.`;
        if (conferir) texto += `\n\n⚠ ${conferir} linha(s) para conferir ficam de fora (aprove na prévia com duplo clique, ou em "Aprovar todas ⚠").`;
        if (fora.length - conferir) texto += `\n\n✕ ${fora.length - conferir} linha(s) sem fotos / com erro ficam de fora.`;
        if (!await perguntar(texto + "\n\n(\"Copiar o que faltou\" copia esses códigos para o Excel.)\n\nCriar o ZIP assim mesmo?")) return;
      }
      const nomes = nomesUnicos(lista.map(basename));
      status.textContent = `Criando o ZIP com ${lista.length} foto(s)…`;
      const blob = await criarZip(fotos.map((dados, k) => ({ nome: nomes[k], dados })), (n, t) => { status.textContent = `Criando o ZIP… ${n}/${t}`; });
      ultimoZip = { blob, nome: nomeDoZip(TITULO_ZIP) };
      baixar(blob, ultimoZip.nome);
      btDeNovo.disabled = false;
      final = `✓ ZIP com ${lista.length} foto(s): ${ultimoZip.nome}`;
      mostrarAviso(`✓ ZIP com ${lista.length} foto(s) baixado (pasta Downloads)`, 4);
    } catch (e) {
      await aviso(`Não consegui criar o ZIP:\n${e.message || e}`);
    } finally {
      zipando = false;
      btZip.disabled = false;
      preencher();
      if (final) status.textContent = final;
    }
  }

  preencher();
  return raiz;
}
