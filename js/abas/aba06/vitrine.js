// Aba 06 - Sub-aba 2 "Vitrine" (subaba_2_vitrine.py): os produtos em cartões, como numa loja.
// Um cartão por produto (1ª foto, código e até 8 campos extras). Os produtos vêm de uma lista própria
// (códigos + pastas) ou da Conferência automática. 120 cartões por vez, filtros, tela cheia e Excel com
// TODAS as fotos de cada código.
import { el, botao, grupo } from "../../ui/dom.js";
import { CaixaTexto, GrupoRolagem } from "../../ui/caixa_texto.js";
import { info, aviso, perguntar, mostrarAviso } from "../../ui/dialogos.js";
import { limpar_linhas } from "../../nucleo/texto.js";
import { strip, S } from "../../nucleo/py.js";
import { escolherPasta } from "../../nucleo/arquivos.js";
import { indexar_entradas, fotos_do_codigo, normalizar_codigo, chave_codigo, MAX_PASTAS_VISTAS } from "../../nucleo/fotos.js";
import { MAX_LINHAS_CORES, SITUACOES, SITUACAO_DIVERGE, sem_acento } from "./logica_cores.js";
import { CORES_SITUACAO_TELA, lerPastas, trabalhadores, canvasDaFoto, texto_detectado, abrirFotos, extras_do_item, excelVitrine, basename } from "./comum.js";

const POR_PAGINA = 120;
const MAX_EXTRAS = 8;
const RE_SEPARA = new RegExp(`(?:${S}|[,;])+`, "u");

export function montarVitrine(f, estado) {
  let vtItens = [];
  let limite = POR_PAGINA;
  let geracao = 0;
  let agendado = null;
  const paineis = [];

  // ---------------- fonte própria ----------------
  const caixaCodigos = new CaixaTexto("", { limite: MAX_LINHAS_CORES, altura: 6 });
  const pastas = [];
  const grade = el("div", { style: { display: "grid", gridTemplateColumns: "auto 1fr auto auto", gap: "2px 6px", alignItems: "center" } });
  for (let n = 0; n < MAX_PASTAS_VISTAS; n++) {
    const campo = el("input", { type: "text", readOnly: true, placeholder: "nenhuma pasta escolhida" });
    const p = { pasta: null, campo };
    pastas.push(p);
    grade.append(el("span", {}, `Pasta ${n + 1}:`), campo,
      botao("Selecionar…", async () => {
        const e = await escolherPasta({ id: "westsup-vitrine" });
        if (e) { p.pasta = e; campo.value = e.nome; }
      }, "mini"),
      botao("Limpar", () => { p.pasta = null; campo.value = ""; }, "mini"));
  }
  const subpastas = el("input", { type: "checkbox", checked: true });
  const lblVitrine = el("span.sub");
  f.append(grupo("Fotos da vitrine (funciona sozinha, sem a Conferência)",
    el("div", { style: { display: "flex", gap: "14px" } },
      el("div", { style: { width: "300px", flex: "none", display: "flex", flexDirection: "column" } },
        el("div", {}, "Códigos EAN / SKU (um por linha, cole do Excel):"), caixaCodigos.raiz),
      el("div", { style: { flex: "1", minWidth: "0" } }, grade,
        el("label", { style: { display: "block", marginTop: "4px" } }, subpastas, " Incluir subpastas"),
        el("div.linha", { style: { marginTop: "6px" } },
          botao("Carregar vitrine", carregar, "primario"), botao("Trazer da Conferência", daConferencia), botao("Limpar vitrine", limparVitrine)),
        el("div.sub", { style: { marginTop: "6px" } }, "As fotos aparecem na ordem do nome: _1 primeiro, depois _2, _3…  " +
          "O número da foto é sempre o ÚLTIMO \"_\" do nome (00087_0110_99_1_0101_02 = 2ª foto do código 00087_0110_99_1_0101).  " +
          "Fotos do mesmo código em pastas diferentes ficam juntas.")))));

  // ---------------- filtros ----------------
  const filtroCodigos = el("input", { type: "text", style: { flex: "1" }, oninput: () => agendar() });
  const filtroCor = el("input", { type: "text", style: { width: "150px" }, oninput: () => agendar() });
  const filtroSituacao = el("select", { onchange: () => agendar() }, ["Todas", ...SITUACOES].map((s) => el("option", { value: s }, s)));
  const limparFiltros = () => { filtroCodigos.value = ""; filtroCor.value = ""; filtroSituacao.value = "Todas"; sincronizarFiltros(); redesenhar(); };
  f.append(grupo("Filtros",
    el("div.linha", {}, "Códigos:", filtroCodigos, el("span", { style: { marginLeft: "12px" } }, "Cor / texto:"), filtroCor,
      el("span", { style: { marginLeft: "12px" } }, "Situação:"), filtroSituacao, botao("Limpar filtros", limparFiltros)),
    el("div.sub", { style: { marginTop: "6px" } }, "Códigos: um ou vários, separados por espaço, vírgula ou ;  " +
      "(também acha pedaço do código).  Cor / texto: procura nos campos extras (e nas cores, se veio da Conferência).")));

  // ---------------- campos extras ----------------
  const extras = [];            // {nome: input, caixa, raiz}
  const grupoExtras = new GrupoRolagem();
  const areaExtras = el("div", { style: { display: "flex", gap: "8px", marginTop: "6px" } });
  let extrasVisiveis = true;
  const btVer = botao("Ocultar campos", alternarExtras);
  f.append(grupo("Informações extras nos cartões",
    el("div.linha", {}, botao("＋  Adicionar campo", () => adicionarExtra()), botao("－  Remover último", removerExtra), btVer,
      el("span.sub", { style: { marginLeft: "10px" } }, "Cole cada coluna na mesma ordem dos códigos da vitrine " +
        "(linha 1 = código da linha 1). Aparece nos cartões, no filtro e no Excel.")),
    areaExtras));

  function adicionarExtra(nome = "") {
    if (extras.length >= MAX_EXTRAS) { info(`O máximo é ${MAX_EXTRAS} campos extras.`); return; }
    if (!extrasVisiveis) alternarExtras();
    const entrada = el("input", { type: "text", value: nome || `Campo ${extras.length + 1}`, oninput: () => agendar() });
    const caixa = new CaixaTexto("", { limite: MAX_LINHAS_CORES, altura: 3, aoMudar: () => agendar(600) });
    const raiz = el("div", { style: { flex: "1", minWidth: "0", display: "flex", flexDirection: "column", gap: "4px" } }, entrada, caixa.raiz);
    areaExtras.append(raiz);
    grupoExtras.adicionar(caixa);
    extras.push({ nome: entrada, caixa, raiz });
    entrada.focus(); entrada.select();
  }
  async function removerExtra() {
    if (!extras.length) return;
    const ult = extras[extras.length - 1];
    if (strip(ult.caixa.obter()) && !await perguntar(`O campo "${ult.nome.value}" tem conteúdo colado. Remover mesmo assim?`)) return;
    extras.pop();
    grupoExtras.caixas = grupoExtras.caixas?.filter((c) => c !== ult.caixa);
    ult.raiz.remove();
    agendar();
  }
  function alternarExtras() {
    extrasVisiveis = !extrasVisiveis;
    areaExtras.style.display = extrasVisiveis ? "flex" : "none";
    btVer.textContent = extrasVisiveis ? "Ocultar campos" : "Mostrar campos";
  }
  /** [[nome, [linhas]]] de cada campo extra com nome. */
  const extrasValores = () => extras.map((x) => [strip(x.nome.value), x.caixa.obter().replaceAll("\r", "").split("\n")]).filter(([n]) => n);

  // ---------------- painel de cartões ----------------
  function novoPainel(pai, largura, tam) {
    const grade = el("div", { style: { display: "grid", gridTemplateColumns: `repeat(auto-fill, ${largura}px)`, gap: "12px", alignContent: "start", justifyContent: "start" } });
    const raiz = el("div", { style: { flex: "1", overflow: "auto", background: "var(--fundo)", border: "1px solid var(--borda)", padding: "8px", minHeight: "380px" } }, grade);
    pai.append(raiz);
    const painel = { raiz, grade, largura, tam, cartoes: new Map() };
    paineis.push(painel);
    return painel;
  }
  const corpo = el("div", { style: { display: "flex", flex: "1", minHeight: "380px", marginTop: "10px" } });
  f.append(corpo);
  const principal = novoPainel(corpo, 196, 176);
  f.append(el("div.linha", { style: { marginTop: "10px" } },
    botao("⛶  Vitrine em tela cheia", telaCheia, "primario"),
    botao("Exportar Excel com fotos (o que está na tela)", exportar),
    el("span", { style: { marginLeft: "auto" } }, lblVitrine)));

  // ---------------- carregar ----------------
  async function carregar() {
    const escolhidas = pastas.filter((p) => p.pasta).map((p) => p.pasta);
    if (!escolhidas.length) { await aviso("Selecione pelo menos uma pasta de fotos da vitrine."); return; }
    const codigos = limpar_linhas(caixaCodigos.obter());
    if (!codigos.some((c) => strip(c))) { await info("Cole os códigos EAN / SKU no campo da vitrine (um por linha)."); return; }
    const cientificos = codigos.filter((c) => /\d[.,]\d+E\+\d+/i.test(c));
    if (cientificos.length) {
      await aviso(`${cientificos.length} código(s) vieram do Excel em notação científica (ex.: ${cientificos[0]}), ` +
        "então não dá para achar as fotos.\n\nNo Excel, formate a coluna como Número sem casas decimais (ou Texto) e copie de novo.");
    }
    lblVitrine.textContent = "Procurando fotos…";
    let indice;
    try {
      const { entradas, arquivos } = await lerPastas(escolhidas, subpastas.checked);
      for (const [k, v] of arquivos) estado.arquivos.set(k, v);
      indice = indexar_entradas(entradas);
    } catch (e) {
      lblVitrine.textContent = "";
      await aviso(`Não consegui ler a pasta:\n${e.message || e}`);
      return;
    }
    const itens = codigos.map((bruto, i) => {
      const codigo = normalizar_codigo(bruto);
      return { _i: i, linha: i + 1, codigo, cor: "", vazio: !codigo, fotos: codigo ? fotos_do_codigo(indice, codigo) : [],
        situacao: "", explicacao: "", analise: null };
    });
    definir(itens);
    const sem = itens.filter((it) => !it.vazio && !it.fotos.length).length;
    if (sem) mostrarAviso(`⚠ ${sem} código(s) sem foto nessa pasta`, 3);
  }

  async function daConferencia() {
    if (!estado.itens.length) { await info("A Conferência ainda não tem resultado. Confira as cores lá primeiro."); return; }
    const itens = estado.itens.map((item, n) => ({ ...item, _i: n }));
    caixaCodigos.definir(itens.map((it) => it.codigo));
    if (!pastas.some((p) => p.pasta) && estado.pastaConferencia) {
      pastas[0].pasta = estado.pastaConferencia; pastas[0].campo.value = estado.pastaConferencia.nome;
    }
    definir(itens);
  }

  function limparVitrine() {
    geracao++;
    caixaCodigos.limpar();
    vtItens = [];
    redesenhar();
  }

  function definir(itens) {
    vtItens = itens;
    limite = POR_PAGINA;
    redesenhar();
    carregarMiniaturas();
  }

  function carregarMiniaturas() {
    const g = ++geracao;
    const tarefas = [...new Set(vtItens.filter((it) => it.fotos.length && !estado.miniaturas.has(it.fotos[0])).map((it) => it.fotos[0]))];
    if (!tarefas.length) return;
    let feitos = 0;
    const pool = trabalhadores();
    for (const caminho of tarefas) {
      (async () => {
        try {
          const { mini } = await pool.pedir(await estado.arquivos.get(caminho)(), 220, false);
          if (g !== geracao) return;
          estado.miniaturas.set(caminho, mini);
        } catch (e) {
          if (e.message === "cancelado" || g !== geracao) return;
        }
        feitos++;
        vtItens.forEach((it, i) => { if (it.fotos[0] === caminho) atualizarCartao(i); });
        lblVitrine.textContent = feitos < tarefas.length ? `Carregando fotos ${feitos}/${tarefas.length}…` : textoContagem();
      })();
    }
  }

  // ---------------- filtros e desenho ----------------
  function itensVitrine() {
    const codigos = filtroCodigos.value.split(RE_SEPARA).filter((c) => strip(c)).map((c) => c.toLowerCase());
    const cor = sem_acento(strip(filtroCor.value));
    const situacao = filtroSituacao.value;
    const campos = extrasValores();
    return vtItens.filter((item) => {
      if (item.vazio) return false;
      if (codigos.length && !codigos.some((c) => item.codigo.toLowerCase().includes(c) || chave_codigo(item.codigo).includes(chave_codigo(c)))) return false;
      if (cor) {
        let onde = item.cor + " " + texto_detectado(item);
        for (const [, valor] of extras_do_item(item, campos)) onde += " " + valor;
        if (!sem_acento(onde).includes(cor)) return false;
      }
      return situacao === "Todas" || item.situacao === situacao;
    });
  }
  const textoContagem = () => (vtItens.length ? `${itensVitrine().length} produto(s)` : "");

  function agendar(espera = 300) {
    clearTimeout(agendado);
    agendado = setTimeout(() => { sincronizarFiltros(); redesenhar(); }, espera);
  }

  function redesenhar() {
    agendado = null;
    const itens = vtItens.length ? itensVitrine() : [];
    const mostrar = itens.slice(0, limite);
    const campos = extrasValores();
    for (const p of paineis) desenharPainel(p, itens, mostrar, campos);
    const texto = !vtItens.length ? "" : `${itens.length} produto(s)` + (itens.length > mostrar.length ? ` · mostrando ${mostrar.length}` : "");
    lblVitrine.textContent = texto;
    if (cheia) cheia.lbl.textContent = texto;
  }

  function desenharPainel(painel, itens, mostrar, campos) {
    painel.cartoes = new Map();
    const filhos = [];
    if (!vtItens.length) {
      filhos.push(el("div", { style: { gridColumn: "1 / -1", padding: "20px", color: "var(--suave)", whiteSpace: "pre-line", fontSize: "15px" } },
        "Para montar a vitrine:\n\n1. Cole os códigos EAN / SKU no campo lá em cima (um por linha)\n2. Escolha a pasta das fotos\n" +
        "3. Clique em  Carregar vitrine\n\n(Ou use  Trazer da Conferência  para ver o resultado da conferência de cores.)"));
    } else {
      for (const item of mostrar) filhos.push(criarCartao(item, campos, painel));
      if (itens.length > mostrar.length) {
        filhos.push(el("div", { style: { gridColumn: "1 / -1" } },
          botao(`Mostrar mais (${itens.length - mostrar.length} restantes)`, () => { limite += POR_PAGINA; redesenhar(); })));
      }
      if (!itens.length) filhos.push(el("div", { style: { gridColumn: "1 / -1", color: "var(--suave)", fontSize: "15px", padding: "10px" } }, "Nenhum produto com esses filtros."));
    }
    painel.grade.replaceChildren(...filhos);
    painel.raiz.scrollTop = 0;
  }

  function criarCartao(item, campos, painel) {
    const i = item._i;
    const situacao = item.situacao;
    const [fundoSit, textoSit] = CORES_SITUACAO_TELA[situacao] || ["var(--cabecalho)", "var(--suave)"];
    const grande = painel.largura > 220;
    const foto = el("div", { style: { width: painel.tam + "px", height: painel.tam + "px", background: "var(--campo)", display: "grid", placeItems: "center", color: "var(--suave)", margin: "0 auto" } });
    painel.cartoes.set(i, foto);
    colocarFoto(item, foto, painel.tam);
    const rot = (texto, estilo = {}) => el("div", { style: { fontSize: grande ? "13px" : "12px", color: "var(--texto)", overflowWrap: "anywhere", ...estilo } }, texto);
    const partes = [foto, rot(item.codigo, { fontWeight: "700", fontSize: grande ? "15px" : "13px", marginTop: "4px" })];
    if (item.cor) partes.push(rot(`Planilha: ${item.cor}`));
    for (const [nome, valor] of extras_do_item(item, campos)) if (valor) partes.push(rot(`${nome}: ${valor}`));
    const detectado = texto_detectado(item);
    if (detectado) partes.push(rot(`Foto: ${detectado}`, { color: "var(--suave)", fontSize: "11px" }));
    const rodape = el("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "4px", fontSize: "11px" } });
    if (situacao) rodape.append(el("span", { style: { background: fundoSit, color: textoSit, fontWeight: "700", padding: "0 4px" } }, situacao));
    else if (!item.fotos.length) rodape.append(el("span", { style: { background: "var(--alerta-fundo)", color: "var(--alerta)", fontWeight: "700", padding: "0 4px" } }, "SEM FOTO"));
    else rodape.append(el("span"));
    rodape.append(el("span", { style: { color: "var(--suave)" } }, `${item.fotos.length} foto(s)`));
    partes.push(rodape);
    if (item.fotos.length) partes.push(rot(`1ª: ${basename(item.fotos[0])}`, { color: "var(--suave)", fontSize: "11px" }));
    return el("div", {
      style: { width: painel.largura + "px", background: "var(--painel)", border: `1px solid ${situacao === SITUACAO_DIVERGE ? textoSit : "var(--borda)"}`, padding: "8px", cursor: "pointer", borderRadius: "4px" },
      onclick: () => abrirFotos(item, estado.arquivos),
    }, ...partes);
  }

  function colocarFoto(item, lugar, tam) {
    if (!item.fotos.length) { lugar.replaceChildren("Sem foto"); return; }
    const mini = estado.miniaturas.get(item.fotos[0]);
    lugar.replaceChildren(mini ? canvasDaFoto(mini, tam) : "Carregando…");
  }
  function atualizarCartao(i) {
    for (const p of paineis) { const lugar = p.cartoes.get(i); if (lugar) colocarFoto(vtItens[i], lugar, p.tam); }
  }

  // ---------------- tela cheia ----------------
  let cheia = null;
  function sincronizarFiltros() {
    if (!cheia) return;
    const ativo = document.activeElement;
    for (const [a, b] of [[filtroCodigos, cheia.codigos], [filtroCor, cheia.cor], [filtroSituacao, cheia.situacao]]) {
      if (ativo === b) a.value = b.value; else b.value = a.value;
    }
  }
  function telaCheia() {
    if (cheia) return;
    const lbl = el("span.sub", { style: { marginLeft: "auto" } });
    const codigos = el("input", { type: "text", value: filtroCodigos.value, style: { width: "320px" }, oninput: () => agendar() });
    const cor = el("input", { type: "text", value: filtroCor.value, style: { width: "150px" }, oninput: () => agendar() });
    const situacao = el("select", { onchange: () => agendar() }, ["Todas", ...SITUACOES].map((s) => el("option", { value: s }, s)));
    situacao.value = filtroSituacao.value;
    const corpoCheio = el("div", { style: { flex: "1", display: "flex", minHeight: "0" } });
    const fechar = () => {
      document.removeEventListener("keydown", tecla, true);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      raiz.remove();
      paineis.splice(paineis.indexOf(painel), 1);
      cheia = null;
    };
    const tecla = (e) => { if (e.key === "Escape" && !document.querySelector(".fundo-dialogo")) { e.preventDefault(); fechar(); } };
    const raiz = el("div", { style: { position: "fixed", inset: "0", background: "var(--fundo)", zIndex: "30", display: "flex", flexDirection: "column", padding: "12px 16px 16px", gap: "8px" } },
      el("div.linha", {}, el("h2", { style: { margin: 0 } }, "Vitrine"), lbl,
        botao("Exportar Excel com fotos", exportar, "primario"), botao("✕  Sair da tela cheia  (Esc)", fechar)),
      el("div.linha", {}, "Códigos:", codigos, "Cor / texto:", cor, "Situação:", situacao,
        botao("Limpar filtros", () => { codigos.value = ""; cor.value = ""; situacao.value = "Todas"; filtroCodigos.value = ""; filtroCor.value = ""; filtroSituacao.value = "Todas"; redesenhar(); })),
      corpoCheio);
    document.body.append(raiz);
    document.addEventListener("keydown", tecla, true);
    raiz.requestFullscreen?.().catch(() => {});
    const painel = novoPainel(corpoCheio, 252, 232);
    cheia = { raiz, lbl, codigos, cor, situacao };
    redesenhar();
  }

  async function exportar() {
    const itens = itensVitrine();
    if (!itens.length) { await info("Não há produtos para exportar (confira as cores ou carregue as fotos primeiro, e veja os filtros)."); return; }
    try {
      await excelVitrine(itens, extrasValores(), { miniaturas: estado.miniaturas, arquivos: estado.arquivos, progresso: (t) => { lblVitrine.textContent = t; } });
      mostrarAviso(`✓ Excel salvo com ${itens.length} produto(s)`);
    } catch (e) {
      await aviso(`Erro ao gerar o Excel:\n${e.message || e}`);
    } finally {
      lblVitrine.textContent = textoContagem();
    }
  }

  redesenhar();
  return { mostrou: () => redesenhar(), parar: () => { geracao++; } };
}
