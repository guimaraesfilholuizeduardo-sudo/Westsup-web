// Aba 06 - Sub-abas 5 "Ajustando Stills" (subaba_5_ajustando_stills.py) e 6 "Ajustando vistas"
// (subaba_6_ajustando_vistas.py). A mesma tela, como no programa (AjustadorVistas é filha de EnquadradorFotos):
//   stills: põe cada foto do produto no centro de um fundo liso, no tamanho e com a margem do site
//           (logica_enquadrar.js);
//   vistas: tira as bordas lisas da foto e faz o produto ocupar a foto inteira, com zoom, posição do corte e
//           ajuste fino por foto (logica_ajustar_vistas.js).
// As fotos prontas ficam com o MESMO NOME. "Salvar em" é opcional: vazio, elas saem num ZIP baixado.
// As originais não mudam. O trabalho pesado roda em segundo plano (trabalhador_ajuste.js).
import { el, botao, grupo } from "../../ui/dom.js";
import { info, aviso, perguntar, perguntarSimNaoCancelar, mostrarAviso } from "../../ui/dialogos.js";
import { escolherPasta, pedirEscrita, Pasta } from "../../nucleo/arquivos.js";
import { EXTENSOES_IMAGEM, ehImagem, compararNatural } from "../../nucleo/fotos.js";
import { comparar } from "../../nucleo/py.js";
import { criarZip, baixar, nomeDoZip } from "../../nucleo/zip.js";
import { identificar, float_py } from "../aba09/logica.js";
import { ENQUADRAR_PADRAO, FORMATOS, cor_rgb } from "./logica_enquadrar.js";
import { VISTAS_PADRAO } from "./logica_ajustar_vistas.js";
import { FUNDO_SENS_PADRAO } from "./logica_fundo_branco.js";
import { EditorFundo } from "./editor_fundo.js";

const msgErro = (e) => e?.message || String(e);
const splitBase = (nome) => { const k = nome.lastIndexOf("."); return k > 0 ? nome.slice(0, k) : nome; };

/** int() do Python para o que foi digitado (ValueError -> null). */
function int_py(texto) {
  const t = String(texto).trim();
  return /^[+-]?\d+(_\d+)*$/.test(t) ? parseInt(t.replace(/_/g, ""), 10) : null;
}
function float_ou_null(texto) {
  try { return float_py(texto); } catch { return null; }
}

// ---------------------------------------------------------------------------
// TRABALHADORES (as fotos são feitas em segundo plano, várias ao mesmo tempo)
// ---------------------------------------------------------------------------

class Ajudantes {
  constructor() {
    this.fila = []; this.livres = []; this.todos = []; this.pendentes = new Map(); this.id = 0; this.semWorker = false;
    const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
    try {
      for (let i = 0; i < n; i++) {
        const w = new Worker(new URL("./trabalhador_ajuste.js", import.meta.url), { type: "module" });
        w.onmessage = (e) => this._chegou(w, e.data);
        w.onerror = () => { this.semWorker = true; };
        this.todos.push(w); this.livres.push(w);
      }
    } catch { this.semWorker = true; }
  }
  /** Passa para a frente da fila os pedidos ainda não começados que passam no filtro. */
  priorizar(filtro) {
    const frente = this.fila.filter((t) => filtro(t.pedido));
    if (frente.length) this.fila = [...frente, ...this.fila.filter((t) => !filtro(t.pedido))];
  }
  pedir(pedido, prioridade = false) {
    return new Promise((resolver, rejeitar) => {
      const t = { id: ++this.id, pedido, resolver, rejeitar };
      if (prioridade) this.fila.unshift(t); else this.fila.push(t);
      this._andar();
    });
  }
  cancelar(filtro = () => true) {
    const ficam = [];
    for (const t of this.fila) { if (filtro(t.pedido)) t.rejeitar(new Error("cancelado")); else ficam.push(t); }
    this.fila = ficam;
  }
  _andar() {
    while (this.fila.length) {
      if (this.semWorker) { this._noPrincipal(this.fila.shift()); continue; }
      const w = this.livres.pop();
      if (!w) return;
      const t = this.fila.shift();
      this.pendentes.set(w, t);
      w.postMessage({ id: t.id, ...t.pedido });
    }
  }
  _chegou(w, r) {
    const t = this.pendentes.get(w);
    this.pendentes.delete(w);
    this.livres.push(w);
    if (t) { if (r.erro) t.rejeitar(new Error(r.erro)); else t.resolver(r); }
    this._andar();
  }
  async _noPrincipal(t) {
    try {
      const { executar } = await import("./ajustando_trabalho.js");
      t.resolver((await executar(t.pedido))[0]);
    } catch (e) { t.rejeitar(e); }
  }
  fechar() {
    this.cancelar();
    for (const w of this.todos) w.terminate();
    for (const t of this.pendentes.values()) t.rejeitar(new Error("cancelado"));
    this.pendentes.clear();
    this.todos = []; this.livres = [];
  }
}

// ---------------------------------------------------------------------------
// A TELA
// ---------------------------------------------------------------------------

export function montarAjustando(f, modo) {
  const STILLS = modo === "stills";
  const TITULO_ZIP = STILLS ? "Ajustando Stills" : "Ajustando Vistas";
  const PADRAO = STILLS ? ENQUADRAR_PADRAO : VISTAS_PADRAO;
  let ajudantes = null;
  const ajuda = () => (ajudantes ||= new Ajudantes());

  let itens = [];               // {chave, nome, pasta, obter, dir?, tamanho}
  let selecionado = -1;
  const ajustes = new Map();     // chave -> {rot, px, py} (ajuste fino de cada foto, só vistas)
  let ultimaInfo = {};
  let prontas = [];              // [{nome, dados | obter}] da última geração (vão para o "Baixar ZIP")
  let soZip = false, zipando = false, gerando = false;
  let geracao = 0, previaN = 0, agendado = null;
  // fundo branco (só stills): separação produto/fundo de cada foto (chave da foto -> estado)
  const fundos = new Map();
  const analisando = new Map();  // "chave|sens|vaos" -> Promise do estado
  let gerFundo = 0, agendadoFundo = null;
  let fbLigado = null, fbSens = null, fbVaos = null, fbDetalhes = null, lblFundo = null, btMarcadas = null;
  let editorFundo = null;         // janela "Conferir fundo branco" aberta
  const editorVivo = () => editorFundo !== null && editorFundo.vivo();
  const fecharEditor = () => { if (editorVivo()) editorFundo.fechar(); };

  // ---------------- pastas ----------------
  const origem = { pasta: null, campo: el("input", { type: "text", readOnly: true, placeholder: "nenhuma pasta escolhida" }) };
  const destino = { pasta: null, campo: el("input", { type: "text", readOnly: true, placeholder: "vazio = as fotos prontas saem num ZIP baixado" }) };
  const subpastas = el("input", { type: "checkbox" });
  const linhaPasta = (rotulo, s, gravar) => [
    el("span", {}, rotulo), s.campo,
    botao("Selecionar…", async () => {
      try {
        const p = await escolherPasta({ id: gravar ? "westsup-ajustados" : "westsup-originais", gravar });
        if (p) { s.pasta = p; s.campo.value = p.nome; }
      } catch (e) { aviso(msgErro(e)); }
    }, "mini"),
    botao("Limpar", () => { s.pasta = null; s.campo.value = ""; }, "mini"),
  ];
  const grade = el("div", { style: { display: "grid", gridTemplateColumns: "auto 1fr auto auto", gap: "3px 6px", alignItems: "center" } },
    ...linhaPasta("Fotos originais:", origem, false), ...linhaPasta("Salvar em:", destino, true));

  const zonaTexto = el("div", { style: { fontWeight: "700", textAlign: "center", padding: "10px 12px 6px" } });
  const escolherArquivos = el("input", { type: "file", multiple: true, accept: EXTENSOES_IMAGEM.join(","), style: { display: "none" },
    onchange: () => { const fs = [...escolherArquivos.files]; escolherArquivos.value = ""; soltos(fs.map(arquivoSolto)); } });
  const zona = el("div", { tabIndex: 0, style: { marginTop: "10px", background: "var(--campo)", border: "2px dashed var(--borda-forte)", borderRadius: "6px", cursor: "pointer" } },
    zonaTexto,
    el("div.linha", { style: { justifyContent: "center", paddingBottom: "10px", gap: "6px" } },
      botao("Adicionar fotos…", () => escolherArquivos.click()),
      botao("Colar (Ctrl+V)", () => colarDaAreaDeTransferencia()),
      botao("Limpar lista", () => limparLista())),
    escolherArquivos);
  zona.addEventListener("click", (e) => { if (e.target === zona || e.target === zonaTexto) zona.focus(); });

  f.append(grupo("Pastas",
    el("div", { style: { display: "flex", gap: "12px" } }, el("div", { style: { flex: "1", minWidth: "0" } }, grade),
      botao("Carregar fotos", () => carregar(), "primario")),
    el("label.check", { style: { marginTop: "4px" } }, subpastas, " Incluir subpastas"),
    el("div.sub", { style: { marginTop: "4px" } }, "As fotos prontas ficam com o MESMO NOME. \"Salvar em\" é opcional: vazio, " +
      "elas saem num ZIP baixado (pasta Downloads). As originais não mudam."),
    zona));

  // ---------------- configuração ----------------
  const campos = {};
  const entrada = (chave, largura = 7) => (campos[chave] = el("input", { type: "text", value: String(PADRAO[chave]), style: { width: `${largura * 11}px` },
    oninput: () => agendarPrevia() }));
  const rot = (t) => el("span", { style: { marginLeft: "16px" } }, t);
  const sub = (t) => el("span.sub", { style: { marginLeft: "4px" } }, t);
  const formato = el("select", {}, ...(STILLS ? FORMATOS : ["JPG", "Igual à original", "PNG"]).map((v) => el("option", { value: v }, v)));
  formato.value = PADRAO.formato;
  let cortar = null, posicao = null, corEscolhida = null, lblFino = null;

  if (STILLS) {
    cortar = el("input", { type: "checkbox", checked: true, onchange: () => agendarPrevia() });
    corEscolhida = el("input", { type: "color", value: "#ffffff", style: { width: "34px", height: "24px", padding: "0", border: "none", background: "none" },
      oninput: () => { campos.fundo.value = corEscolhida.value; agendarPrevia(); } });
    f.append(grupo("Como a foto pronta fica",
      el("div.linha", { style: { flexWrap: "wrap", gap: "4px 0" } },
        el("span", {}, "Tamanho final:"), sub(""), entrada("largura"), sub("x"), entrada("altura"), sub("pixels"),
        rot("Produto ocupa até:"), sub(""), entrada("pct_largura", 5), sub("% da largura"),
        rot("e até:"), sub(""), entrada("pct_altura", 5), sub("% da altura")),
      el("div.linha", { style: { flexWrap: "wrap", gap: "4px 0", marginTop: "4px" } },
        el("span", {}, "Cor do fundo:"), sub(""), entrada("fundo", 9), sub(""), corEscolhida,
        rot("Formato:"), sub(""), formato,
        rot("Qualidade JPG:"), sub(""), entrada("qualidade", 5), sub("(1 a 100)")),
      el("label.check", { style: { marginTop: "6px" } }, cortar,
        " Tirar as bordas brancas que a foto original já tiver (o produto fica sempre do mesmo tamanho)"),
      el("div.linha", { style: { marginTop: "8px" } },
        botao("Voltar ao padrão", () => padrao()), botao("Atualizar prévia", () => mostrarPrevia()),
        el("span.sub", {}, "Padrão = igual ao exemplo: 928 x 1152 px, fundo branco, produto no centro."))));
    campos.fundo.addEventListener("input", () => { try { corEscolhida.value = "#" + cor_rgb(campos.fundo.value).map((v) => v.toString(16).padStart(2, "0")).join(""); } catch { /* ainda digitando */ } });
    fbLigado = el("input", { type: "checkbox", onchange: () => mudouFundoBranco() });
    fbSens = el("input", { type: "text", value: String(FUNDO_SENS_PADRAO), style: { width: "56px", marginLeft: "6px" }, oninput: () => agendarParamFundo() });
    fbVaos = el("input", { type: "checkbox", onchange: () => agendarParamFundo() });
    lblFundo = el("span.sub", { style: { marginLeft: "8px" } });
    btMarcadas = botao("Conferir as marcadas", () => revisarFundo(true));
    fbDetalhes = el("div", { style: { display: "none" } },
      el("div.linha", { style: { marginTop: "8px" } }, el("span", { style: { color: "var(--ok)" } }, "Precisão: alta  ·  a borda do produto é preservada")),
      el("div.linha", { style: { marginTop: "8px" } }, el("span", {}, "Tolerância:"), fbSens,
        el("span.sub", { style: { marginLeft: "6px" } }, "(1 a 100 · maior = tira mais fundo · menor = protege partes do produto parecidas com o fundo)")),
      el("label.check", { style: { marginTop: "6px" } }, fbVaos,
        " Limpar também o fundo que aparece por dentro do produto (vãos: entre as pernas da cadeira, alça de caneca…)"),
      el("div.linha", { style: { marginTop: "8px" } }, botao("Conferir esta foto…", () => revisarFundo(false)), btMarcadas, lblFundo));
    f.append(grupo("Fundo branco",
      el("label.check", {}, fbLigado,
        " Deixar o fundo da foto branco  (o programa acha o produto e troca o fundo pela cor do fundo da foto pronta)"),
      fbDetalhes));
  } else {
    posicao = el("select", { onchange: () => agendarPrevia() }, ...["Centro", "Onde tem mais detalhe"].map((v) => el("option", { value: v }, v)));
    lblFino = el("span.sub", { style: { marginLeft: "8px" } });
    f.append(grupo("Como a vista pronta fica",
      el("div.linha", { style: { flexWrap: "wrap", gap: "4px 0" } },
        el("span", {}, "Tamanho final:"), sub(""), entrada("largura"), sub("x"), entrada("altura"), sub("pixels"),
        rot("Aproximar mais:"), sub(""), entrada("zoom", 5), sub("%  (0 = só tira as bordas)")),
      el("div.linha", { style: { flexWrap: "wrap", gap: "4px 0", marginTop: "4px" } },
        el("span", {}, "Posição do corte:"), sub(""), posicao,
        rot("Sensibilidade da borda:"), sub(""), entrada("tolerancia", 5), sub("(maior = só bordas bem lisas)")),
      el("div.linha", { style: { flexWrap: "wrap", gap: "4px 0", marginTop: "4px" } },
        el("span", {}, "Formato:"), sub(""), formato, rot("Qualidade JPG:"), sub(""), entrada("qualidade", 5), sub("(1 a 100)")),
      el("div.linha", { style: { marginTop: "8px" } },
        botao("Voltar ao padrão", () => padrao()), botao("Atualizar prévia", () => mostrarPrevia()),
        el("span.sub", {}, "O programa acha as bordas sozinho, tira, aproxima e enquadra o produto (padrão: 1080 x 1350 px, igual aos exemplos)."))));
    f.append(grupo("Ajuste fino da foto selecionada (opcional)",
      el("div.linha", { style: { flexWrap: "wrap", gap: "6px" } },
        botao("◀  Corte para a esquerda", () => mover(-0.1, 0), "mini"), botao("Corte para a direita  ▶", () => mover(0.1, 0), "mini"),
        botao("▲  Para cima", () => mover(0, -0.1), "mini"), botao("▼  Para baixo", () => mover(0, 0.1), "mini"),
        botao("⟳  Girar 90°", () => girar(), "mini"), botao("Voltar ao automático", () => desfazerAjuste(), "mini"), lblFino)));
  }

  function padrao() {
    for (const [k, c] of Object.entries(campos)) c.value = String(PADRAO[k]);
    formato.value = PADRAO.formato;
    if (STILLS) {
      cortar.checked = true; corEscolhida.value = "#ffffff";
      if (fbSens.value !== String(FUNDO_SENS_PADRAO) || fbVaos.checked) { fbSens.value = String(FUNDO_SENS_PADRAO); fbVaos.checked = false; agendarParamFundo(); }
    } else posicao.value = PADRAO.posicao;
    agendarPrevia();
  }

  /** Lê e confere os campos (mesmas regras e mensagens do programa). Retorna cfg ou levanta Error. */
  function config() {
    const largura = int_py(campos.largura.value), altura = int_py(campos.altura.value), qualidade = int_py(campos.qualidade.value);
    if (STILLS) {
      const pl = float_ou_null(campos.pct_largura.value.replace(/,/g, ".")), pa = float_ou_null(campos.pct_altura.value.replace(/,/g, "."));
      if (largura === null || altura === null || qualidade === null || pl === null || pa === null) throw new Error("Preencha tamanho, porcentagens e qualidade só com números.");
      if (!(largura >= 50 && largura <= 10000 && altura >= 50 && altura <= 10000)) throw new Error("O tamanho final deve ficar entre 50 e 10000 pixels.");
      if (!(pl >= 1 && pl <= 100 && pa >= 1 && pa <= 100)) throw new Error("As porcentagens devem ficar entre 1 e 100.");
      if (!(qualidade >= 1 && qualidade <= 100)) throw new Error("A qualidade do JPG deve ficar entre 1 e 100.");
      const [fundo_sens, fundo_vaos] = paramFundo();
      return { largura, altura, pct_largura: pl, pct_altura: pa, fundo: cor_rgb(campos.fundo.value), cortar_bordas: cortar.checked,
        formato: formato.value, qualidade, fundo_branco: fundoLigado(), fundo_sens, fundo_vaos, fundo_politica: "previa" };
    }
    const z = campos.zoom.value.replace(/,/g, ".");
    const zoom = z === "" ? 0 : float_ou_null(z), tolerancia = int_py(campos.tolerancia.value);
    if (largura === null || altura === null || qualidade === null || zoom === null || tolerancia === null) throw new Error("Preencha tamanho, aproximar, sensibilidade e qualidade só com números.");
    if (!(largura >= 50 && largura <= 10000 && altura >= 50 && altura <= 10000)) throw new Error("O tamanho final deve ficar entre 50 e 10000 pixels.");
    if (!(zoom >= 0 && zoom <= 300)) throw new Error("\"Aproximar mais\" deve ficar entre 0 e 300%.");
    if (!(tolerancia >= 1 && tolerancia <= 200)) throw new Error("A sensibilidade da borda deve ficar entre 1 e 200.");
    if (!(qualidade >= 1 && qualidade <= 100)) throw new Error("A qualidade do JPG deve ficar entre 1 e 100.");
    return { largura, altura, zoom, posicao: posicao.value, tolerancia, formato: formato.value, qualidade };
  }

  // ---------------- lista + prévia ----------------
  const corpoLista = el("tbody");
  const tabela = el("table.tabela", {}, el("thead", {}, el("tr", {}, el("th", {}, "Foto"), el("th", { style: { textAlign: "center" } }, "Tamanho original"), el("th", {}, "Pasta"),
    ...(STILLS ? [el("th", { style: { whiteSpace: "nowrap" } }, "Fundo branco")] : []))), corpoLista);
  const rolagem = el("div.rolagem-tabela", { tabIndex: 0, style: { flex: "0 0 440px", maxHeight: "430px", minHeight: "360px" } }, tabela);
  rolagem.addEventListener("keydown", (e) => {
    if (e.key === "Delete") { removerSelecionada(); e.preventDefault(); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!itens.length) return;
      selecionar(Math.max(0, Math.min(itens.length - 1, selecionado + (e.key === "ArrowDown" ? 1 : -1))));
      e.preventDefault();
    }
  });
  const previa = el("div", { style: { flex: "1", minWidth: "0", minHeight: "360px", background: "var(--fundo)", border: "1px solid var(--borda)", padding: "12px 16px", position: "relative" } });
  f.append(el("div", { style: { display: "flex", gap: "10px", marginTop: "8px", alignItems: "stretch" } }, rolagem, previa));

  const status = el("span.sub");
  const progresso = el("progress", { max: 1, value: 0, style: { width: "160px" } });
  const btZip = botao("Baixar ZIP", () => baixarZip());
  btZip.disabled = true;
  f.append(el("div.linha", { style: { marginTop: "10px" } }, botao("Gerar fotos prontas", () => gerar(), "primario"), btZip,
    el("span", { style: { flex: "1" } }), progresso, status));

  for (const alvo of [zona, rolagem]) {
    alvo.addEventListener("dragover", (e) => { e.preventDefault(); zona.style.borderColor = "var(--destaque)"; });
    alvo.addEventListener("dragleave", () => { zona.style.borderColor = "var(--borda-forte)"; });
    alvo.addEventListener("drop", (e) => { e.preventDefault(); zona.style.borderColor = "var(--borda-forte)"; soltou(e.dataTransfer); });
    alvo.addEventListener("paste", (e) => { e.preventDefault(); colou(e.clipboardData); });
  }

  function atualizarZona() {
    zonaTexto.textContent = (itens.length ? `📷  ${itens.length} foto(s) na lista  ·  ` : "📷  ") +
      "Arraste as fotos (ou pastas) para cá, ou copie no Explorador (Ctrl+C) e cole aqui (Ctrl+V)";
  }

  function desenharVazio() {
    previa.replaceChildren(el("div", { style: { color: "var(--suave)", whiteSpace: "pre-line", fontSize: "14px", lineHeight: "1.6" } },
      "1. Escolha a pasta \"Salvar em\" (ou deixe vazio para receber um ZIP em Downloads)\n" +
      "2. Traga as fotos: arraste para o campo, cole (Ctrl+V),\n" +
      "    use  Adicionar fotos…  ou escolha a pasta e clique em  Carregar fotos\n" +
      "3. Clique numa foto da lista para ver o antes e depois\n" +
      "4. Clique em  Gerar fotos prontas" +
      (STILLS ? "\n\nSe o fundo da foto não for branco (bege, cinza...), marque\n\"Deixar o fundo da foto branco\" antes de gerar." : "")));
  }

  function redesenharLista(selecionar_ = null) {
    corpoLista.replaceChildren(...itens.map((it, n) => {
      const tr = el("tr", { style: { cursor: "pointer" }, onclick: () => selecionar(n), ondblclick: () => { if (STILLS) revisarFundo(false); } },
        el("td", { title: it.nome, style: { maxWidth: "200px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, it.nome),
        el("td", { style: { textAlign: "center", whiteSpace: "nowrap" } }, it.tamanho ?? "…"),
        el("td", { style: { maxWidth: "110px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, it.pasta),
        ...(STILLS ? [el("td", { style: { whiteSpace: "nowrap" } })] : []));
      it.tr = tr;
      if (STILLS) atualizarLinhaFundo(it);
      return tr;
    }));
    status.textContent = `${itens.length} foto(s)`;
    atualizarZona();
    atualizarResumoFundo();
    if (itens.length) selecionar(Math.min(selecionar_ ?? 0, itens.length - 1));
    else { selecionado = -1; desenharVazio(); }
    lerTamanhos();
  }

  async function lerTamanhos() {
    for (const it of itens) {
      if (it.tamanho) continue;
      try {
        const file = await it.obter();
        let i;
        try { i = identificar(new Uint8Array(await file.slice(0, 1 << 20).arrayBuffer())); }
        catch { i = identificar(new Uint8Array(await file.arrayBuffer())); }
        it.tamanho = `${i.largura} x ${i.altura}`;
      } catch { it.tamanho = "não abre"; }
      if (it.tr?.isConnected) it.tr.children[1].textContent = it.tamanho;
    }
  }

  function selecionar(n) {
    selecionado = n;
    for (const [i, it] of itens.entries()) if (it.tr) it.tr.style.background = i === n ? "var(--selecao)" : "";
    itens[n]?.tr?.scrollIntoView({ block: "nearest" });
    mostrarPrevia();
  }

  // ---------------- trazer as fotos ----------------
  const arquivoSolto = (file) => ({ chave: `${file.name}|${file.size}|${file.lastModified}`, nome: file.name, pasta: "(solta)", obter: async () => file });

  async function fotosDaPasta(pasta, comSub) {
    const fotos = [];
    if (pasta.handle) {
      const andar = async (dir, rel) => {
        const arqs = [], dirs = [];
        for await (const [nome, h] of dir.entries()) (h.kind === "file" ? arqs : dirs).push([nome, h]);
        arqs.sort((a, b) => compararNatural(a[0], b[0]));
        for (const [nome, h] of arqs) {
          if (ehImagem(nome)) fotos.push({ chave: `${pasta.nome}/${rel}${nome}`, nome, pasta: rel ? rel.slice(0, -1).split("/").pop() : pasta.nome, obter: () => h.getFile(), dir });
        }
        if (comSub) { dirs.sort((a, b) => comparar(a[0], b[0])); for (const [nome, h] of dirs) await andar(h, `${rel}${nome}/`); }
      };
      await andar(pasta.handle, "");
      return fotos;
    }
    for (const x of await pasta.listar({ subpastas: comSub })) {
      if (!ehImagem(x.nome)) continue;
      const partes = x.caminho.split("/");
      fotos.push({ chave: x.caminho, nome: x.nome, pasta: partes[partes.length - 2] || pasta.nome, obter: x.obter });
    }
    return fotos;
  }

  async function carregar() {
    if (!origem.pasta) { aviso("Selecione a pasta das fotos originais (ou arraste / cole as fotos no campo de baixo)."); return; }
    let fotos;
    try { fotos = await fotosDaPasta(origem.pasta, subpastas.checked); } catch (e) { aviso(msgErro(e)); return; }
    if (!fotos.length) { info("Nenhuma foto nessa pasta."); return; }
    adicionar(fotos, true);
  }

  function adicionar(fotos, substituir = false) {
    if (substituir) { itens = []; esquecerFundos(); }
    const ja = new Set(itens.map((it) => it.chave));
    let novas = 0;
    for (const foto of fotos) {
      if (ja.has(foto.chave)) continue;
      ja.add(foto.chave);
      itens.push(foto);
      novas++;
    }
    redesenharLista(novas ? itens.length - novas : null);
    iniciarAnaliseFundo();
    if (!substituir) mostrarAviso(novas ? `✓ ${novas} foto(s) adicionada(s)` : "Essas fotos já estão na lista");
  }

  function soltos(fotos) {
    fotos = fotos.filter((x) => ehImagem(x.nome));
    if (!fotos.length) { mostrarAviso("⚠ Nenhuma foto no que foi solto"); return; }
    adicionar(fotos);
  }

  async function soltou(dt) {
    // pega tudo antes de qualquer await (depois o navegador apaga a lista do que foi arrastado)
    const itensDt = [...(dt?.items || [])].filter((i) => i.kind === "file");
    const handles = itensDt.map((i) => (i.getAsFileSystemHandle ? i.getAsFileSystemHandle() : null));
    const files = itensDt.map((i) => i.getAsFile());
    const fotos = [];
    for (let i = 0; i < itensDt.length; i++) {
      const h = await (handles[i] || Promise.resolve(null)).catch(() => null);
      if (h?.kind === "directory") fotos.push(...await fotosDaPasta(new Pasta({ handle: h, nome: h.name }), subpastas.checked));
      else if (files[i]) fotos.push(arquivoSolto(files[i]));
    }
    soltos(fotos);
  }

  function colou(cd) {
    const fs = [...(cd?.files || [])];
    if (!fs.length) {
      info("Não há fotos copiadas.\n\nNo Explorador de arquivos, selecione as fotos, aperte Ctrl+C e depois Ctrl+V aqui.");
      return;
    }
    soltos(fs.map(arquivoSolto));
  }

  async function colarDaAreaDeTransferencia() {
    // o botão não recebe os arquivos copiados no Explorador (só o Ctrl+V recebe): tenta imagens copiadas
    try {
      const fs = [];
      for (const item of await navigator.clipboard.read()) {
        const tipo = item.types.find((t) => t.startsWith("image/"));
        if (tipo) {
          const b = await item.getType(tipo);
          fs.push(new File([b], `colada_${fs.length + 1}.${tipo.split("/")[1]}`, { type: tipo, lastModified: Date.now() }));
        }
      }
      if (fs.length) { soltos(fs.map(arquivoSolto)); return; }
    } catch { /* sem permissão: explica abaixo */ }
    zona.focus();
    info("Para colar fotos copiadas no Explorador, clique no campo pontilhado e aperte Ctrl+V.");
  }

  function limparLista() {
    itens = []; ajustes.clear(); ultimaInfo = {};
    esquecerFundos();
    fecharEditor();
    corpoLista.replaceChildren();
    status.textContent = "";
    selecionado = -1;
    if (lblFino) lblFino.textContent = "";
    atualizarResumoFundo();
    atualizarZona();
    desenharVazio();
  }

  function removerSelecionada() {
    if (selecionado < 0 || !itens.length) return;
    itens.splice(selecionado, 1);
    redesenharLista(selecionado);
  }

  // ---------------- prévia (antes x depois) ----------------
  function agendarPrevia() {
    clearTimeout(agendado);
    agendado = setTimeout(mostrarPrevia, 350);
  }

  function erroNaPrevia(texto, cor) {
    previa.replaceChildren(el("div", { style: { color: cor, fontWeight: cor === "var(--alerta)" ? "700" : "400", whiteSpace: "pre-line" } }, texto));
  }

  function canvasDe(img) {
    const c = el("canvas", { width: img.largura, height: img.altura, style: { outline: "1px solid var(--borda-forte)", display: "block", margin: "0 auto" } });
    const d = new ImageData(img.largura, img.altura);
    for (let i = 0, n = img.largura * img.altura; i < n; i++) {
      d.data[i * 4] = img.px[i * 3]; d.data[i * 4 + 1] = img.px[i * 3 + 1]; d.data[i * 4 + 2] = img.px[i * 3 + 2]; d.data[i * 4 + 3] = 255;
    }
    c.getContext("2d").putImageData(d, 0, 0);
    return c;
  }

  async function mostrarPrevia() {
    clearTimeout(agendado);
    agendado = null;
    if (selecionado < 0 || !itens.length) { desenharVazio(); return; }
    let cfg;
    try { cfg = config(); } catch (e) { erroNaPrevia(msgErro(e), "var(--alerta)"); return; }
    const it = itens[selecionado];
    const n = ++previaN;
    const larg = Math.max(200, previa.clientWidth - 32), alt = Math.max(200, previa.clientHeight - 24);
    const caixa = [Math.floor((larg - 20) / 2), Math.max(60, alt - 60)];
    ajuda().cancelar((p) => p.tipo === "previa");
    let est = null, selecao = null, mascara = null;
    if (cfg.fundo_branco) {
      est = estadoFundo(it, cfg.fundo_sens, cfg.fundo_vaos);
      if (!est) {
        erroNaPrevia("Analisando a foto (fundo branco)…", "var(--suave)");
        try { est = await analisar(it, cfg.fundo_sens, cfg.fundo_vaos, true); } catch (e) { if (msgErro(e) === "cancelado") return; }
        if (n !== previaN) return;
        atualizarLinhaFundo(it);
        atualizarResumoFundo();
      }
      if (est && !est.pular) selecao = est.mascara;
      mascara = mascaraParaUsar(est, cfg.fundo_politica);
    }
    let r;
    try {
      const arquivo = await it.obter();
      r = await ajuda().pedir({ tipo: "previa", arquivo, modo, cfg, ajuste: { ...(ajustes.get(it.chave) || {}) }, caixa, mascara, selecao }, true);
    } catch (e) {
      if (msgErro(e) === "cancelado") return;
      if (n === previaN) erroNaPrevia(`Não consegui abrir a foto:\n${msgErro(e)}`, "var(--erro)");
      return;
    }
    if (n !== previaN) return;
    const esq = canvasDe(r.esquerda), dir = canvasDe(r.pronta);
    let tituloEsq = "Original", rodape = null;
    if (selecao) tituloEsq = "Seleção  (azul = fundo)";
    if (STILLS && cfg.fundo_branco) {
      const [texto, cor] = textoFundoLongo(est);
      rodape = el("div", { style: { color: cor, fontWeight: "700", fontSize: "12px", marginTop: "8px" } }, texto);
    }
    if (!STILLS) {
      ultimaInfo = r.info;
      const aj = ajustes.get(it.chave) || {};
      const partes = [];
      if (aj.rot) partes.push(`girada ${aj.rot}°`);
      if ("px" in aj || "py" in aj) partes.push("corte movido à mão");
      lblFino.textContent = "Esta foto: " + (partes.length ? partes.join(", ") : "automático");
      tituloEsq = r.info.rot ? "Produto girado  ·  área do corte" : "Original  ·  borda achada e área do corte";
      const esc = r.esquerda.largura / r.info.largura;
      const ctx = esq.getContext("2d");
      const [dx, dy] = r.info.rot ? [0, 0] : r.info.caixa.slice(0, 2);
      if (!r.info.rot) {
        const [x0, y0, x1, y1] = r.info.caixa;
        ctx.setLineDash([4, 3]); ctx.strokeStyle = "#f2b544"; ctx.lineWidth = 1;
        ctx.strokeRect(x0 * esc + 0.5, y0 * esc + 0.5, (x1 - x0) * esc - 1, (y1 - y0) * esc - 1);
      }
      const [jx0, jy0, jx1, jy1] = r.info.janela;
      ctx.setLineDash([]); ctx.strokeStyle = "#5b95ff"; ctx.lineWidth = 2;
      ctx.strokeRect((jx0 + dx) * esc + 1, (jy0 + dy) * esc + 1, (jx1 - jx0) * esc - 2, (jy1 - jy0) * esc - 2);
      rodape = el("div.sub", { style: { fontSize: "11px", marginTop: "6px" } }, "Amarelo = produto sem as bordas  ·  Azul = vai para a foto pronta");
    }
    const coluna = (titulo, cor, canvas) => el("div", { style: { flex: "1", minWidth: "0", textAlign: "center" } },
      el("div", { style: { fontWeight: "700", color: cor, marginBottom: "8px" } }, titulo), canvas);
    previa.replaceChildren(el("div", { style: { display: "flex", gap: "20px" } },
      coluna(tituloEsq, "var(--suave)", esq), coluna(`Pronta  ·  ${cfg.largura} x ${cfg.altura} px`, "var(--destaque)", dir)), ...(rodape ? [rodape] : []));
  }

  // ---------------- fundo branco (só stills) ----------------
  const fundoLigado = () => STILLS && fbLigado.checked;

  /** (tolerância, limpar vãos) escolhidos na tela. */
  function paramFundo() {
    if (!STILLS) return [FUNDO_SENS_PADRAO, false];
    const v = float_ou_null(fbSens.value.replace(/,/g, "."));
    const sens = v === null || !Number.isFinite(v) ? FUNDO_SENS_PADRAO : Math.trunc(v);
    return [Math.max(1, Math.min(100, sens)), fbVaos.checked];
  }

  function esquecerFundos() {
    fundos.clear();
    gerFundo++;
    if (ajudantes) ajudantes.cancelar((p) => p.tipo === "analisar" && !p.daGeracao);
  }

  /** Estado da foto, se já tiver para esta tolerância (ou se a pessoa mexeu nela). */
  function estadoFundo(it, sens, vaos) {
    const est = fundos.get(it.chave);
    return est && (est.manual || (est.sens === sens && est.vaos === vaos)) ? est : null;
  }

  /** Analisa a foto em segundo plano (uma vez só para cada tolerância). Retorna o estado. */
  function analisar(it, sens, vaos, prioridade = false, daGeracao = false) {
    const ja = estadoFundo(it, sens, vaos);
    if (ja) return Promise.resolve(ja);
    const k = `${it.chave}|${sens}|${vaos}`;
    if (analisando.has(k)) {
      if (prioridade) ajuda().priorizar((p) => p.tipo === "analisar" && p.chave === k);
      return analisando.get(k);
    }
    const promessa = (async () => {
      let novo;
      try {
        const arquivo = await it.obter();
        const r = await ajuda().pedir({ tipo: "analisar", chave: k, daGeracao, arquivo, sens, vaos }, prioridade);
        novo = { auto: r.mascara, mascara: r.mascara, status: r.status, motivo: r.motivo, sens_usada: r.sens_usada ?? sens };
      } catch (e) {
        if (msgErro(e) === "cancelado") throw e;
        novo = { auto: null, mascara: null, status: "erro", motivo: `não consegui abrir a foto (${msgErro(e)})` };
      }
      Object.assign(novo, { sens, vaos, manual: false, revisada: false, pular: false });
      const atual = fundos.get(it.chave);
      if (atual && atual.manual) return atual;     // a pessoa já mexeu nesta foto: fica como ela deixou
      fundos.set(it.chave, novo);
      return novo;
    })();
    analisando.set(k, promessa);
    promessa.then(() => analisando.delete(k), () => analisando.delete(k));
    return promessa;
  }

  /** Começa (ou recomeça) a análise de todas as fotos da lista. */
  function iniciarAnaliseFundo() {
    if (!fundoLigado()) return;
    const g = ++gerFundo;
    const [sens, vaos] = paramFundo();
    // o que ainda nem começou e era para outra tolerância não serve mais
    ajuda().cancelar((p) => p.tipo === "analisar" && !p.daGeracao && (p.sens !== sens || p.vaos !== vaos));
    for (const it of itens) {
      if (estadoFundo(it, sens, vaos)) continue;
      analisar(it, sens, vaos).then(() => {
        if (g !== gerFundo) return;
        atualizarLinhaFundo(it);
        atualizarResumoFundo();
        if (itens[selecionado] === it) agendarPrevia();
      }, () => {});
    }
    atualizarResumoFundo();
  }

  function mudouFundoBranco() {
    if (fbLigado.checked) {
      fbDetalhes.style.display = "";
      iniciarAnaliseFundo();
    } else {
      fbDetalhes.style.display = "none";
      gerFundo++;
      fecharEditor();
      if (ajudantes) ajudantes.cancelar((p) => p.tipo === "analisar" && !p.daGeracao);
    }
    atualizarColunaFundo();
    agendarPrevia();
  }

  function agendarParamFundo() {
    clearTimeout(agendadoFundo);
    agendadoFundo = setTimeout(() => {
      agendadoFundo = null;
      if (fundoLigado()) { iniciarAnaliseFundo(); atualizarColunaFundo(); agendarPrevia(); }
    }, 700);
  }

  /** Seleção para trocar o fundo desta foto, ou null = manter o fundo original. */
  function mascaraParaUsar(est, politica) {
    if (!est || est.pular || !est.mascara) return null;
    if (!est.revisada) {
      if (est.status === "falhou" || est.status === "erro") return null;
      if (est.status === "verificar" && politica === "so_ok") return null;
    }
    return est.mascara;
  }

  /** [texto da coluna, cor] desta foto. */
  function rotuloFundo(it) {
    if (!fundoLigado()) return ["", ""];
    const est = estadoFundo(it, ...paramFundo());
    if (!est) return ["… analisando", ""];
    if (est.pular) return ["— Fundo original", "var(--suave)"];
    if (est.status === "erro") return ["✕ Erro", "var(--erro)"];
    if (est.revisada) return ["✓ Conferida", "var(--destaque)"];
    return { ok: ["✓ OK", "var(--ok)"], verificar: ["⚠ Conferir", "var(--alerta)"], falhou: ["✕ Não separou", "var(--erro)"] }[est.status] || ["", ""];
  }

  /** Frase que explica a situação da foto (embaixo da prévia). */
  function textoFundoLongo(est, editor = false) {
    const dica = editor ? "" : "  Clique duas vezes na foto da lista para conferir e corrigir.";
    if (!est) return ["Analisando a foto…", "var(--suave)"];
    const motivo = est.motivo || "";
    if (est.pular) return ["— Esta foto fica com o fundo original (você escolheu)." + dica, "var(--suave)"];
    if (est.status === "erro") return [`✕ ${motivo.slice(0, 1).toUpperCase()}${motivo.slice(1)}.`, "var(--erro)"];
    if (est.revisada) return ["✓ Conferida por você: o fundo vai ser trocado com esta seleção." + (editor ? "" : "  Clique duas vezes para mexer de novo."), "var(--destaque)"];
    if (est.status === "ok") return ["✓ Produto e fundo separados sem problemas.", "var(--ok)"];
    if (est.status === "verificar") return [`⚠ Confira: ${motivo}.` + dica, "var(--alerta)"];
    return [`✕ Não consegui separar (${motivo}). Fica com o fundo original, a não ser que você corrija a seleção.` + dica, "var(--erro)"];
  }

  function atualizarLinhaFundo(it) {
    if (!STILLS) return;
    for (const x of itens) {
      if (x.chave !== it.chave || !x.tr) continue;
      const [texto, cor] = rotuloFundo(x);
      const td = x.tr.children[3];
      if (td) { td.textContent = texto; td.style.color = cor; }
    }
  }

  function atualizarColunaFundo() {
    if (!STILLS) return;
    for (const it of itens) atualizarLinhaFundo(it);
    atualizarResumoFundo();
  }

  function contarFundos() {
    const [sens, vaos] = paramFundo();
    const c = { ok: 0, verificar: 0, falhou: 0, conferida: 0, pular: 0, pendente: 0 };
    for (const it of itens) {
      const est = estadoFundo(it, sens, vaos);
      if (!est) c.pendente++;
      else if (est.pular) c.pular++;
      else if (est.revisada) c.conferida++;
      else if (est.status === "ok" || est.status === "verificar") c[est.status]++;
      else c.falhou++;
    }
    return c;
  }

  function atualizarResumoFundo() {
    if (!STILLS || !lblFundo) return;
    if (!fbLigado.checked || !itens.length) {
      lblFundo.textContent = "";
      btMarcadas.textContent = "Conferir as marcadas";
      return;
    }
    const c = contarFundos();
    const partes = [];
    for (const [chave, texto] of [["ok", "✓ {} OK"], ["conferida", "✓ {} conferida(s)"], ["verificar", "⚠ {} para conferir"],
      ["falhou", "✕ {} não separou"], ["pular", "— {} com o fundo original"], ["pendente", "analisando… faltam {}"]]) {
      if (c[chave]) partes.push(texto.replace("{}", c[chave]));
    }
    lblFundo.textContent = partes.join("   ·   ");
    const marcadas = c.verificar + c.falhou;
    btMarcadas.textContent = marcadas ? `Conferir as marcadas (${marcadas})` : "Conferir as marcadas";
  }

  function revisarFundo(marcadas) {
    if (!fundoLigado()) return;
    if (!itens.length) { info("Traga as fotos primeiro."); return; }
    if (marcadas) {
      const [sens, vaos] = paramFundo();
      const lista = itens.filter((it) => {
        const est = estadoFundo(it, sens, vaos);
        return est && !est.pular && !est.revisada && ["verificar", "falhou", "erro"].includes(est.status);
      });
      if (!lista.length) {
        info(contarFundos().pendente ? "Ainda estou analisando as fotos. Espere um pouco e tente de novo." : "Nenhuma foto marcada para conferir. ✓");
        return;
      }
    }
    let inicio;
    if (marcadas) {
      const [sens, vaos] = paramFundo();
      inicio = itens.find((it) => precisaConferir(it, sens, vaos));
    } else {
      inicio = selecionado >= 0 && itens[selecionado] ? itens[selecionado] : itens[0];
    }
    if (editorVivo()) {
      editorFundo.ckMarcadas.checked = marcadas;
      editorFundo.abrir(inicio);
      return;
    }
    editorFundo = new EditorFundo(donoDoEditor, inicio, marcadas);
  }

  /** Foto ainda não conferida e marcada com ⚠ / ✕. */
  function precisaConferir(it, sens, vaos) {
    if (sens === undefined) [sens, vaos] = paramFundo();
    const est = estadoFundo(it, sens, vaos);
    return Boolean(est && !est.pular && !est.revisada && ["verificar", "falhou", "erro"].includes(est.status));
  }

  /** O editor mudou a foto (seleção, conferida, manter fundo original...). */
  function salvarFundo(it, mudancas) {
    fundos.set(it.chave, { ...(fundos.get(it.chave) || {}), ...mudancas });
    atualizarLinhaFundo(it);
    atualizarResumoFundo();
    if (editorVivo()) return;     // a prévia é refeita quando o editor fechar (deixa o editor leve)
    if (selecionado >= 0 && itens[selecionado] && itens[selecionado].chave === it.chave) agendarPrevia();
  }

  const donoDoEditor = {
    itens: () => itens,
    paramFundo: () => paramFundo(),
    analisar: (it, sens, vaos, prioridade) => analisar(it, sens, vaos, prioridade),
    estadoAtual: (it) => fundos.get(it.chave) || null,
    salvarFundo,
    precisaConferir,
    textoFundoLongo,
    corFundo: () => { try { return cor_rgb(campos.fundo.value); } catch { return [255, 255, 255]; } },
    aoFechar: (ed) => {
      if (editorFundo === ed) editorFundo = null;
      atualizarColunaFundo();
      agendarPrevia();
    },
  };

  /** Antes de gerar: "todas", "so_ok" ou null (cancelou). */
  async function perguntarFundo() {
    const c = contarFundos();
    if (!(c.verificar || c.pendente || c.falhou)) return "todas";
    const partes = [];
    if (c.verificar) partes.push(`⚠ ${c.verificar} foto(s) marcadas para conferir que você ainda não conferiu`);
    if (c.pendente) partes.push(`${c.pendente} foto(s) ainda sendo analisadas (termino durante a geração)`);
    if (c.falhou) partes.push(`✕ ${c.falhou} foto(s) em que não consegui separar o fundo: ficam com o fundo original`);
    const texto = "Fundo branco:\n\n• " + partes.join("\n• ");
    if (!(c.verificar || c.pendente)) {
      return (await perguntar(texto + "\n\nPara corrigir essas, clique duas vezes nelas na lista antes de gerar.\n\nGerar assim mesmo?")) ? "todas" : null;
    }
    const resposta = await perguntarSimNaoCancelar(texto + "\n\nNas fotos com ⚠ (e nas que eu marcar com ⚠ durante a geração), " +
      "trocar o fundo mesmo assim?\n\nSim = trocar o fundo (com a seleção automática)\nNão = manter o fundo original nelas\n" +
      "Cancelar = voltar para conferir antes");
    if (resposta === null) return null;
    return resposta ? "todas" : "so_ok";
  }

  // ---------------- ajuste fino (só vistas) ----------------
  function selecionada() {
    if (selecionado < 0 || !itens.length) { mostrarAviso("Selecione uma foto na lista"); return null; }
    return itens[selecionado];
  }
  function ajusteDe(it) {
    if (!ajustes.has(it.chave)) ajustes.set(it.chave, {});
    return ajustes.get(it.chave);
  }
  function mover(dx, dy) {
    const it = selecionada();
    if (!it) return;
    const aj = ajusteDe(it), inf = ultimaInfo || {};
    if (dx) {
      if (!inf.pode_x) { mostrarAviso("Nesta foto o corte já pega a largura toda (aumente \"Aproximar mais\")"); return; }
      aj.px = Math.min(1.0, Math.max(0.0, (inf.px ?? 0.5) + dx));
    }
    if (dy) {
      if (!inf.pode_y) { mostrarAviso("Nesta foto o corte já pega a altura toda (aumente \"Aproximar mais\")"); return; }
      aj.py = Math.min(1.0, Math.max(0.0, (inf.py ?? 0.5) + dy));
    }
    mostrarPrevia();
  }
  function girar() {
    const it = selecionada();
    if (!it) return;
    const aj = ajusteDe(it);
    aj.rot = ((aj.rot || 0) + 90) % 360;
    delete aj.px; delete aj.py;
    mostrarPrevia();
  }
  function desfazerAjuste() {
    const it = selecionada();
    if (it) { ajustes.delete(it.chave); mostrarPrevia(); }
  }

  // ---------------- gerar ----------------
  async function gerar() {
    if (!itens.length) { info("Carregue as fotos primeiro."); return; }
    let cfg;
    try { cfg = config(); } catch (e) { aviso(msgErro(e)); return; }
    if (zipando) { info("Espere terminar o ZIP que está sendo criado."); return; }
    if (gerando) { info("Espere terminar a geração que está em andamento."); return; }
    const dest = destino.pasta;
    const so_zip = !dest || !dest.podeGravar;
    let texto, existentes = 0;
    if (so_zip) {
      texto = `Gerar ${itens.length} foto(s) de ${cfg.largura} x ${cfg.altura} px num ZIP baixado (pasta Downloads).\n\n` +
        "Os nomes continuam os mesmos e as originais não mudam.";
    } else {
      for (const it of itens) {
        if (it.dir && await dest.handle.isSameEntry(it.dir)) {
          aviso("A pasta \"Salvar em\" não pode ser a mesma pasta onde estão as fotos originais (as originais seriam trocadas). Escolha outra pasta.");
          return;
        }
      }
      if (!(await pedirEscrita(dest))) { aviso("Sem permissão para gravar na pasta \"Salvar em\"."); return; }
      const nomesDestino = new Set();
      for await (const [nome] of dest.handle.entries()) nomesDestino.add(splitBase(nome).toLowerCase());
      existentes = itens.filter((it) => nomesDestino.has(splitBase(it.nome).toLowerCase())).length;
      texto = `Gerar ${itens.length} foto(s) de ${cfg.largura} x ${cfg.altura} px em:\n${dest.nome}\n\nOs nomes continuam os mesmos e as originais não mudam.`;
    }
    if (cfg.fundo_branco) {
      const politica = await perguntarFundo();
      if (politica === null) return;
      cfg.fundo_politica = politica;
      texto += "\nO fundo das fotos vai ser trocado (fundo branco ligado).";
    }
    if (existentes) texto += `\n\n⚠ ${existentes} foto(s) com o mesmo nome já existem lá e serão substituídas.`;
    if (!(await perguntar(texto + "\n\nContinuar?"))) return;

    const g = ++geracao;
    gerando = true;
    soZip = so_zip;
    prontas = [];
    btZip.disabled = true;
    const lista = itens.map((it) => ({ ...it, ajuste: { ...(ajustes.get(it.chave) || {}) } }));
    const erros = [];
    let feitos = 0, prox = 0;
    const resultados = new Array(lista.length);
    const usados = new Set();
    progresso.max = lista.length; progresso.value = 0;
    const mostrar = () => { progresso.value = feitos + erros.length; status.textContent = `Gerando ${feitos + erros.length}/${lista.length}…`; };
    mostrar();
    // as fotos são feitas várias ao mesmo tempo, mas gravadas na ordem da lista (como o programa)
    const gravarEmOrdem = async () => {
      while (prox < lista.length && resultados[prox] !== undefined) {
        const it = lista[prox], r = resultados[prox];
        resultados[prox] = null;
        prox++;
        if (g !== geracao) return;
        try {
          if (r.erro) throw r.erro;
          const nome = splitBase(it.nome).toLowerCase();
          if (usados.has(nome)) throw new Error("outra foto com o mesmo nome já foi salva (subpastas diferentes)");
          usados.add(nome);
          if (so_zip) prontas.push({ nome: r.nome, dados: r.dados });
          else {
            await dest.gravar(r.nome, r.dados);
            const nomeSalvo = r.nome;
            prontas.push({ nome: nomeSalvo, obter: async () => (await dest.handle.getFileHandle(nomeSalvo)).getFile() });
          }
          feitos++;
        } catch (e) {
          erros.push(`${it.nome}: ${msgErro(e)}`);
        }
        mostrar();
      }
    };
    let fila = Promise.resolve();
    await Promise.all(lista.map(async (it, i) => {
      let r;
      try {
        const arquivo = await it.obter();
        let mascara = null;
        if (cfg.fundo_branco) {
          let est = null;
          try { est = await analisar(it, cfg.fundo_sens, cfg.fundo_vaos, false, true); } catch { est = null; }
          mascara = mascaraParaUsar(est, cfg.fundo_politica);
          atualizarLinhaFundo(it);
          atualizarResumoFundo();
        }
        r = await ajuda().pedir({ tipo: "gerar", arquivo, nome: it.nome, modo, cfg, ajuste: it.ajuste, mascara });
      } catch (e) { r = { erro: e }; }
      resultados[i] = r;
      fila = fila.then(gravarEmOrdem);
      await fila;
    }));
    if (g !== geracao) return;
    gerando = false;
    status.textContent = `✓ ${feitos} foto(s) prontas`;
    if (prontas.length) btZip.disabled = false;
    if (erros.length) await aviso("Algumas fotos não foram geradas:\n\n" + erros.slice(0, 15).join("\n"));
    if (soZip && prontas.length) baixarZip();
    else mostrarAviso(`✓ ${feitos} foto(s) prontas`);
  }

  // ---------------- ZIP ----------------
  async function baixarZip() {
    if (zipando) return;
    if (!prontas.length) { info("Gere as fotos prontas primeiro; o ZIP leva as fotos da última geração."); return; }
    zipando = true;
    btZip.disabled = true;
    status.textContent = `Criando o ZIP com ${prontas.length} foto(s)…`;
    try {
      const itensZip = [];
      for (const p of prontas) itensZip.push({ nome: p.nome, dados: p.dados || await p.obter() });
      const nome = nomeDoZip(TITULO_ZIP);
      baixar(await criarZip(itensZip), nome);
      status.textContent = `✓ ZIP baixado: ${nome}`;
      mostrarAviso(`✓ ZIP com ${prontas.length} foto(s) salvo em Downloads`);
    } catch (e) {
      status.textContent = "✕ o ZIP não foi criado";
      aviso(`Não consegui criar o ZIP:\n${msgErro(e)}`);
    } finally {
      zipando = false;
      btZip.disabled = false;
    }
  }

  atualizarZona();
  desenharVazio();
  return {
    parar() {
      fecharEditor();
      geracao++;
      gerando = false;
      gerFundo++;
      analisando.clear();
      clearTimeout(agendado);
      clearTimeout(agendadoFundo);
      if (ajudantes) ajudantes.fechar();
      ajudantes = null;
    },
  };
}
