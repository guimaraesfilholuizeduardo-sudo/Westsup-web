// Aba 06 - Sub-aba 3 "Renomeando vistas" (subaba_3_renomeando_vistas.py): dá às fotos de cada produto
// os nomes codigo_1, codigo_2...
// Junta as fotos de até 4 pastas pelo código no nome e mostra cada referência numa linha, com as
// miniaturas na ordem atual. Dá para reordenar, desconsiderar fotos ou referências, seguir a ordem de uma
// lista colada da planilha, filtrar e trabalhar em tela cheia.
//   - sem destino: renomeia dentro das próprias pastas (REFERÊNCIA_1, _2... na ordem da tela);
//   - com 1 ou 2 destinos: COPIA as fotos válidas, já renomeadas (as originais não mudam). Com os dois,
//     cada foto escolhe para onde vai (D1, D2 ou os dois). Fotos antigas dessas referências no destino
//     vão para "_versoes_anteriores".
// "Bússola de SKUs": com os SKUs colados, as fotos são juntadas SÓ por eles (23322_00, 23322_2 e
// 23322_1-scaled viram uma linha); foto de nenhum SKU colado fica de fora e aparece no resumo.
// Tudo pode ser desfeito com "Desfazer". Gera um relatório em Excel.
// No navegador, gravar nas pastas precisa do Chrome ou do Edge; nos outros, as fotos renomeadas saem
// num ZIP baixado.
import { el, botao, grupo } from "../../ui/dom.js";
import { CaixaTexto } from "../../ui/caixa_texto.js";
import { info, aviso, perguntar, mostrarAviso } from "../../ui/dialogos.js";
import { limpar_linhas } from "../../nucleo/texto.js";
import { strip } from "../../nucleo/py.js";
import { escolherPasta, pedirEscrita, podeGravarEmPasta } from "../../nucleo/arquivos.js";
import { chave_codigo, normalizar_codigo, MAX_PASTAS_VISTAS, PASTA_VERSOES_ANTERIORES } from "../../nucleo/fotos.js";
import { copiarTexto } from "../../nucleo/excel.js";
import { criarZip, baixar } from "../../nucleo/zip.js";
import { listarArquivos, moverArquivo, copiarArquivo, pastaDeGuarda, desfazerCopia, desfazerRenomeio, quatro } from "../../nucleo/operacoes.js";
import { MAX_LINHAS_CORES } from "./logica_cores.js";
import {
  MINIMO_VISTAS, OPCOES_FILTRO, agrupar_vistas_pastas, agrupar_vistas_bussola, nomes_finais_vistas, planejar_renomeio, fotos_antigas_no_destino,
  validas, questoes, aplicar_ordem, relatorio_vistas, basename, dirname,
} from "./logica_vistas.js";
import { ListaVistas, vb, lerPasta } from "./lista_vistas.js";
import { trabalhadores, abrirFotos } from "./comum.js";

const TAM_VISTA = 104;
const msgErro = (e) => e?.message || String(e);
const VAZIO = "Selecione as pastas e clique em  Carregar fotos.\n\nCada linha mostra um EAN/SKU com as fotos dele. " +
  "Ordene com ← →, desconsidere o que não quiser mexer e clique em  Renomear fotos.";

export function montarRenomeando(f, estado) {
  const dono = {
    grupos: [],
    miniatura: (c) => minis.get(c),
    pedirMiniaturas: (cs) => pedirMiniaturas(cs),
    visiveis: () => visiveis(),
    criarLinha: (i, lista) => criarLinha(i, lista),
    abrirFoto: (c) => abrirFotos({ codigo: basename(c), fotos: [c] }, obterArquivos),
  };
  const minis = new Map();              // caminho -> miniatura (false = erro)
  let carregadas = [];                  // [{pasta, rotulo, nome, dir, files}]
  let arquivos = new Map();             // caminho -> {pasta (índice), nome}
  let ordem = [];
  let bussola = [];                     // SKUs colados (vazio = desligada)
  let foraBussola = [], duvidasBussola = [];
  const btsBussola = [];
  let desfazer = null;
  let geracao = 0;
  const paineis = [];
  const btsDesfazer = [];

  const obterArquivos = { get: (c) => () => arquivoDe(c) };
  async function arquivoDe(c) {
    const a = arquivos.get(c);
    const p = carregadas[a.pasta];
    if (p.dir) return (await p.dir.getFileHandle(a.nome)).getFile();
    return p.files.get(a.nome);
  }

  // ---------------- pastas ----------------
  const slots = [];
  const gradePastas = el("div", { style: { display: "grid", gridTemplateColumns: "auto 1fr auto auto auto 1fr auto auto", gap: "3px 6px", alignItems: "center" } });
  const novoSlot = (rotulo, gravar) => {
    const campo = el("input", { type: "text", readOnly: true, placeholder: "nenhuma pasta escolhida" });
    const s = { pasta: null, campo };
    gradePastas.append(el("span", {}, rotulo), campo,
      botao("Selecionar…", async () => {
        const p = await escolherPasta({ id: gravar ? "westsup-destino" : "westsup-vistas", gravar });
        if (p) { s.pasta = p; campo.value = p.nome; if (gravar) destinosMudaram(); }
      }, "mini"),
      botao("Limpar", () => { s.pasta = null; campo.value = ""; if (gravar) destinosMudaram(); }, "mini"));
    return s;
  };
  for (let n = 0; n < MAX_PASTAS_VISTAS; n++) slots.push(novoSlot(`Pasta ${n + 1}:`, false));
  const destinos = [novoSlot("Destino 1:", true), novoSlot("Destino 2:", true)];
  const hifen = el("input", { type: "checkbox" });
  const ultimo = el("input", { type: "checkbox", checked: true, onchange: () => mudouNumeracao() });
  const ajudaUltimo = el("div.sub", { style: { marginTop: "2px" } });
  f.append(grupo("Pastas das fotos (de 1 a 4) e destino",
    el("div", { style: { display: "flex", gap: "12px" } },
      el("div", { style: { flex: "1", minWidth: "0" } }, gradePastas),
      el("div", { style: { display: "flex", flexDirection: "column", gap: "6px" } },
        el("button.btn.primario", { type: "button", style: { flex: "1" }, onclick: () => carregar() }, "Carregar fotos"), botaoBussola())),
    el("div.linha", { style: { marginTop: "6px", gap: "28px" } },
      el("label", {}, hifen, " Considerar \"-1\", \"-2\" no fim do nome como número da foto"),
      el("label", {}, ultimo, " Considerar o último \"_\" como numeração (ordem e nome)")),
    el("div.sub", { style: { marginTop: "4px" } }, "Destinos são opcionais. Com destino: as fotos renomeadas são COPIADAS para lá " +
      "(para os dois, se preencher os dois) e as originais não mudam.  Sem destino: renomeia dentro de cada pasta.  " +
      "Fotos do mesmo EAN/SKU em pastas diferentes viram uma linha só." +
      (podeGravarEmPasta ? "" : "  (Este navegador não grava em pastas: as fotos renomeadas saem num ZIP baixado.)")),
    ajudaUltimo));

  // ---------------- filtros ----------------
  const filtros = [];        // os <select> (sub-aba e tela cheia) ficam iguais
  const buscas = [];
  const resumos = [];
  let agendado = null;
  function barraFiltros(extra = []) {
    const sel = el("select", { onchange: () => { for (const s of filtros) s.value = sel.value; desenharTudo(false); } },
      OPCOES_FILTRO.map((o) => el("option", { value: o }, o)));
    sel.value = filtros[0]?.value || "Todas";
    const busca = el("input", { type: "text", style: { width: "190px" }, value: buscas[0]?.value || "",
      oninput: () => { for (const b of buscas) if (b !== busca) b.value = busca.value; clearTimeout(agendado); agendado = setTimeout(() => desenharTudo(false), 300); } });
    const resumo = el("span.sub", { style: { marginLeft: "auto" } });
    filtros.push(sel); buscas.push(busca); resumos.push(resumo);
    return el("div.linha", {}, "Mostrar:", sel, el("span", { style: { marginLeft: "12px" } }, "Buscar:"), busca,
      botao("📋  Ordem da planilha…", ordemDialogo), botaoBussola(), ...extra, resumo);
  }
  f.append(el("div", { style: { marginTop: "8px" } }, barraFiltros()));

  const corpo = el("div", { style: { display: "flex", flex: "1", minHeight: "380px", marginTop: "8px" } });
  f.append(corpo);
  const principal = new ListaVistas(dono, TAM_VISTA, VAZIO);
  paineis.push(principal);
  corpo.append(principal.raiz);

  const status = el("span.sub", { style: { marginLeft: "auto" } });
  const btsDestino = [botao("Restantes → D1", () => restantes("1")), botao("Restantes → D2", () => restantes("2")), botao("Limpar destinos", limparDestinos)];
  const btDesfazer = botao("Desfazer última vez", desfazerUltima);
  btDesfazer.disabled = true;
  btsDesfazer.push(btDesfazer);
  f.append(el("div.linha", { style: { marginTop: "10px" } },
    botao("Renomear fotos", renomear, "primario"), botao("⛶  Tela cheia", telaCheia), btDesfazer,
    botao("Gerar relatório (Excel)", relatorio),
    botao("Considerar todas", () => marcarTodas(false)), botao("Desconsiderar todas", () => marcarTodas(true)),
    ...btsDestino, status));

  // ---------------- carregar ----------------
  const escolhaAtiva = () => !!(destinos[0].pasta && destinos[1].pasta);
  const variasPastas = () => carregadas.length > 1;
  const numeroPasta = (c) => (arquivos.get(c)?.pasta ?? -1) + 1;

  async function pastasEscolhidas() {
    const pastas = [], erros = [];
    for (let n = 0; n < slots.length; n++) {
      const p = slots[n].pasta;
      if (!p) continue;
      let repetida = false;
      for (const q of pastas) if (p === q || (p.handle && q.handle && await p.handle.isSameEntry(q.handle))) repetida = true;
      if (repetida) { erros.push(`Pasta ${n + 1} é igual a outra já escolhida (foi ignorada).`); continue; }
      pastas.push(p);
    }
    return [pastas, erros];
  }

  async function carregar(manterEstado = false) {
    if (!slots.some((s) => s.pasta) && estado.pastaConferencia) {
      slots[0].pasta = estado.pastaConferencia; slots[0].campo.value = estado.pastaConferencia.nome;   // usa a pasta da Conferência
    }
    const [pastas, erros] = await pastasEscolhidas();
    if (erros.length && !manterEstado) await aviso(erros.join("\n"));
    if (!pastas.length) { if (!erros.length) await aviso("Selecione pelo menos uma pasta de fotos."); return; }
    const ignorados = new Set(), fotosIgnoradas = new Set(), destinosAntes = new Map();
    if (manterEstado) {
      for (const g of dono.grupos) {
        if (g.ignorar) ignorados.add(chave_codigo(g.ref));
        for (const c of g.ignoradas) fotosIgnoradas.add(c.toLowerCase());
        for (const [c, alvos] of g.destinos || []) destinosAntes.set(c.toLowerCase(), new Set(alvos));
      }
    }
    let lidas;
    try {
      lidas = [];
      const usados = new Map();
      for (const p of pastas) {
        const r = await lerPasta(p);
        const k = (usados.get(p.nome) || 0) + 1;
        usados.set(p.nome, k);
        lidas.push({ pasta: p, nome: p.nome, rotulo: k > 1 ? `${p.nome} (${k})` : p.nome, ...r });
      }
    } catch (e) { await aviso(`Não consegui ler a pasta:\n${msgErro(e)}`); return; }
    carregadas = lidas;
    arquivos = new Map();
    lidas.forEach((p, n) => { for (const nome of p.nomes) arquivos.set(p.rotulo + "/" + nome, { pasta: n, nome }); });
    const listas = lidas.map((p) => ({ caminho: p.rotulo, arquivos: p.nomes }));
    let agrupados;
    foraBussola = []; duvidasBussola = [];
    if (bussola.length) ({ grupos: agrupados, fora: foraBussola, duvidas: duvidasBussola } = agrupar_vistas_bussola(listas, bussola, ultimo.checked));
    else agrupados = agrupar_vistas_pastas(listas, hifen.checked, ultimo.checked);
    dono.grupos = agrupados.map((g) => ({
      ...g,
      ignorar: ignorados.has(chave_codigo(g.ref)),
      ignoradas: new Set(g.fotos.filter((c) => fotosIgnoradas.has(c.toLowerCase()))),
      destinos: new Map(g.fotos.filter((c) => destinosAntes.has(c.toLowerCase())).map((c) => [c, destinosAntes.get(c.toLowerCase())])),
    }));
    for (const p of paineis) p.cacheNomes.clear();
    dono.grupos = aplicar_ordem(dono.grupos, ordem);
    desenharTudo(manterEstado);
    carregarMiniaturas();
  }

  const nomes = (ref, fotos) => nomes_finais_vistas(ref, fotos, !ultimo.checked, hifen.checked);

  function mudouNumeracao() {
    ajudaUltimo.textContent = ultimo.checked
      ? "Ligado: o \"_2\" do fim é o número da foto e define a ordem (EAN_2 = 2ª foto). Renomeia para EAN_1, EAN_2… nessa ordem."
      : "Desligado: as fotos continuam na mesma linha do EAN, mas o \"_2\" não define a ordem e fica no nome; o programa numera depois dele: EAN_2 → EAN_2_1, EAN_2_2…";
    if (dono.grupos.length && carregadas.length) carregar(true);
  }
  mudouNumeracao();

  // ---------------- miniaturas (as que estão na tela furam a fila) ----------------
  let normais = [], prioridade = [], emVoo = 0, total = 0, feitos = 0;
  const pedidos = new Set();
  function carregarMiniaturas() {
    geracao++;
    pedidos.clear();
    normais = [];
    for (const g of dono.grupos) for (const c of g.fotos) if (!minis.has(c)) normais.push(c);
    prioridade = [];
    total = normais.length; feitos = 0;
    status.textContent = total ? `Carregando fotos 0/${total}…` : "";
    andar();
  }
  function pedirMiniaturas(cs) {
    prioridade.unshift(...cs);
    andar();
  }
  function andar() {
    const g = geracao;
    while (emVoo < 8 && (prioridade.length || normais.length)) {
      const c = prioridade.length ? prioridade.shift() : normais.shift();
      if (pedidos.has(c) || minis.has(c) || !arquivos.has(c)) continue;
      pedidos.add(c);
      emVoo++;
      (async () => {
        let mini = false;
        try { ({ mini } = await trabalhadores().pedir(await arquivoDe(c), 220, false)); }
        catch (e) { if (e.message === "cancelado") { emVoo--; return; } }
        emVoo--;
        if (g === geracao) {
          minis.set(c, mini);
          feitos++;
          for (const p of paineis) p.fotoChegou(c, mini === false);
          status.textContent = feitos >= total ? "" : `Carregando fotos ${feitos}/${total}…`;
        }
        andar();
      })();
    }
  }

  // ---------------- filtro e resumo ----------------
  const destinosDaFoto = (g, c) => g.destinos.get(c) || new Set();
  function semDestino() {
    if (!escolhaAtiva()) return 0;
    let n = 0;
    for (const g of dono.grupos) if (!g.ignorar && !g.fantasma) for (const c of validas(g)) if (!destinosDaFoto(g, c).size) n++;
    return n;
  }
  function visiveis() {
    const filtro = filtros[0].value;
    const busca = strip(buscas[0].value).toLowerCase();
    const out = [];
    dono.grupos.forEach((g, i) => {
      if (busca && !g.ref.toLowerCase().includes(busca) && !chave_codigo(g.ref).includes(chave_codigo(busca))) return;
      if (filtro.startsWith("Com menos") && validas(g).length >= MINIMO_VISTAS) return;
      if (filtro === "Desconsideradas" && !g.ignorar) return;
      if (filtro === "Com vistas desconsideradas" && !g.ignoradas.size) return;
      if (filtro === "Com algum problema" && !questoes(g).length) return;
      if (filtro === "Que serão renomeadas" && (g.ignorar || g.fantasma)) return;
      if (filtro === "Só as da lista colada" && (!ordem.length || g.fora_lista)) return;
      if (filtro === "Da lista, sem fotos" && !g.fantasma) return;
      if (filtro === "Fora da lista colada" && !g.fora_lista) return;
      if (filtro.startsWith("Com fotos sem destino") && (!escolhaAtiva() || g.ignorar || g.fantasma ||
        validas(g).every((c) => destinosDaFoto(g, c).size))) return;
      out.push(i);
    });
    return out;
  }
  function atualizarResumo() {
    const reais = dono.grupos.filter((g) => !g.fantasma);
    const poucas = reais.filter((g) => validas(g).length < MINIMO_VISTAS).length;
    const ignoradas = reais.filter((g) => g.ignorar).length;
    const vistasIgn = reais.reduce((s, g) => s + g.ignoradas.size, 0);
    const fotos = reais.filter((g) => !g.ignorar).reduce((s, g) => s + validas(g).length, 0);
    const semFotos = dono.grupos.length - reais.length;
    const fora = reais.filter((g) => g.fora_lista).length;
    const partes = [`${reais.length} referência(s)` + (bussola.length ? " · 🧭 bússola" : ordem.length ? " · ordem da planilha" : "")];
    if (duvidasBussola.length) partes.push(`⚠ ${duvidasBussola.length} foto(s) com 2 SKUs possíveis (de fora)`);
    if (foraBussola.length) partes.push(`${foraBussola.length} foto(s) fora da bússola`);
    if (semFotos) partes.push(`✕ ${semFotos} da lista sem fotos`);
    if (fora) partes.push(`${fora} fora da lista`);
    if (poucas) partes.push(`⚠ ${poucas} com menos de ${MINIMO_VISTAS} vistas`);
    if (ignoradas) partes.push(`${ignoradas} desconsiderada(s)`);
    if (vistasIgn) partes.push(`${vistasIgn} vista(s) desconsiderada(s)`);
    partes.push(`${fotos} foto(s) para renomear`);
    const sd = semDestino();
    if (sd) partes.push(`⚠ ${sd} sem destino`);
    for (const r of resumos) r.textContent = partes.join("   ·   ");
  }
  function desenharTudo(manterPosicao = true) {
    atualizarResumo();
    for (const p of paineis) p.atualizar(manterPosicao);
    const ativa = escolhaAtiva();
    for (const b of btsDestino) b.style.display = ativa ? "" : "none";
  }
  function desenharLinha(i) { for (const p of paineis) p.redesenharLinha(i); }
  function depoisDeMexer(i) {
    if (filtros[0].value !== "Todas") desenharTudo(); else desenharLinha(i);
    atualizarResumo();
  }
  function destinosMudaram() { desenharTudo(); }

  // ---------------- uma linha ----------------
  function criarLinha(i, lista) {
    const g = dono.grupos[i];
    const v = validas(g);
    const poucas = v.length < MINIMO_VISTAS;
    const escolha = escolhaAtiva();
    const classes = ["linha-vista", g.ignorar ? "ignorada" : "", g.fantasma ? "fantasma" : (!g.ignorar && poucas ? "poucas" : "")].filter(Boolean).join(".");
    const ref = el("div.ref", { title: "2 cliques copia o código", ondblclick: () => copiarRef(g.ref, ref) }, g.ref);
    const esq = el("div.esq", {}, el("div.topo", {}, `Linha ${String(i + 1).padStart(2, "0")}`, el("i", {}, "2 cliques no código copia")), ref);
    const fotos = el("div.fotos", { style: { gridTemplateColumns: `repeat(auto-fill, ${lista.larguraCelula}px)` } });
    const linha = el("div." + classes, {}, esq, fotos);
    if (g.fantasma) {
      esq.append(el("div", {}, el("span.etiqueta.erro", {}, "✕ Sem fotos nas pastas")));
      fotos.append(el("div", { style: { alignSelf: "center", color: "var(--suave)", fontSize: "13px", gridColumn: "1 / -1", padding: "20px 0" } },
        "Esta referência está na lista colada, mas nenhuma foto com esse código foi encontrada nas pastas carregadas."));
      return linha;
    }
    if (g.fora_lista) esq.append(el("div", { style: { color: "var(--suave)", fontStyle: "italic", fontSize: "11px" } }, "Fora da lista colada"));
    esq.append(poucas ? el("div", {}, el("span.etiqueta.alerta", {}, `⚠ ${v.length} vista(s) — mínimo ${MINIMO_VISTAS}`))
      : el("div", { style: { color: "var(--ok)" } }, `${v.length} vistas`));
    if (g.ignoradas.size) esq.append(el("div", { style: { color: "var(--suave)", fontSize: "11px" } }, `${g.ignoradas.size} vista(s) desconsiderada(s)`));
    if (variasPastas()) {
      const deOnde = [...new Set(g.fotos.map(numeroPasta))].sort((a, b) => a - b);
      esq.append(el("div", { style: { color: deOnde.length > 1 ? "var(--destaque)" : "var(--suave)", fontSize: "11px" } }, "Fotos de: " + deOnde.map((n) => `Pasta ${n}`).join(", ")));
    }
    if (g.ignorar) esq.append(el("div", { style: { color: "var(--suave)", fontSize: "11px", fontWeight: "700" } }, "DESCONSIDERADA — não será renomeada"));
    esq.append(vb(g.ignorar ? "↺  Considerar de novo" : "✕  Desconsiderar", () => alternar(i), g.ignorar ? "grosso" : "grosso perigo", false, { width: "168px", marginTop: "4px" }));
    if (escolha && !g.ignorar) {
      esq.append(el("div", { style: { display: "flex", gap: "4px", marginTop: "6px" } },
        vb("Tudo → D1", () => tudo(i, "1"), "", false, { width: "82px", fontWeight: "700" }),
        vb("Tudo → D2", () => tudo(i, "2"), "", false, { width: "82px", fontWeight: "700" })),
      vb("Limpar destinos da linha", () => tudo(i, null), "", false, { width: "168px" }));
    }

    const novos = new Map(v.map((c, k) => [c, nomes(g.ref, v)[k]]));
    const porDestino = {};
    if (escolha) {
      for (const k of ["1", "2"]) {
        const fk = v.filter((c) => destinosDaFoto(g, c).has(k));
        const nk = nomes(g.ref, fk);
        porDestino[k] = new Map(fk.map((c, n) => [c, nk[n]]));
      }
    }
    g.fotos.forEach((caminho, pos) => {
      const apagada = g.ignoradas.has(caminho);
      const alvos = escolha && !apagada && !g.ignorar ? destinosDaFoto(g, caminho) : new Set();
      const caixa = lista.caixaFoto(i, caminho, apagada, alvos.size ? (alvos.has("1") ? "d1" : "d2") : "");
      let rotulo;
      if (apagada) rotulo = el("span.etiqueta.neutra", {}, "DESCONSIDERADA");
      else if (escolha && !g.ignorar) {
        if (!alvos.size) rotulo = el("span.etiqueta.alerta", {}, "SEM DESTINO");
        else {
          const partes = ["1", "2"].filter((k) => alvos.has(k)).map((k) => `D${k} ${porDestino[k].get(caminho).slice(g.ref.length)}`);
          rotulo = el("div.rotulo", { style: { color: alvos.size === 2 ? "var(--titulo)" : alvos.has("1") ? "var(--destaque)" : "var(--destino-b)" } }, partes.join("  ·  "));
        }
      } else {
        const ordemTxt = `${v.indexOf(caminho) + 1}ª`;
        rotulo = el("div.rotulo" + (g.ignorar ? ".apagado" : ""), {}, g.ignorar ? ordemTxt : `${ordemTxt}  →  ${novos.get(caminho).slice(g.ref.length)}`);
      }
      const prefixo = variasPastas() ? `P${numeroPasta(caminho)} · ` : "";
      const celula = el("div.celula-vista", {}, caixa, el("div", { style: { marginTop: "5px" } }, rotulo),
        el("div.arquivo", { title: basename(caminho) }, lista.caber(prefixo, basename(caminho))),
        el("div.bts", {}, vb("←", () => mover(i, pos, -1), "seta", pos === 0), vb("→", () => mover(i, pos, 1), "seta", pos === g.fotos.length - 1)),
        vb(apagada ? "↺  Usar de novo" : "✕  Desconsiderar", () => alternarFoto(i, caminho), "", false, { width: "120px", marginTop: "6px" }));
      if (escolha && !apagada && !g.ignorar) {
        const larg = (lista.larguraCelula - 14) / 2 + "px";
        celula.append(el("div.bts", {},
          vb("→ D1", () => escolherDestinoFoto(i, caminho, "1"), alvos.has("1") ? "ativo-a" : "", false, { width: larg }),
          vb("→ D2", () => escolherDestinoFoto(i, caminho, "2"), alvos.has("2") ? "ativo-b" : "", false, { width: larg })));
      }
      fotos.append(celula);
    });
    return linha;
  }

  async function copiarRef(ref, alvo) {
    await copiarTexto(ref);
    mostrarAviso(`✓ Copiado: ${ref}`);
    alvo.style.color = "var(--ok)";
    setTimeout(() => { alvo.style.color = ""; }, 700);
  }

  // ---------------- ações das linhas ----------------
  function mover(i, pos, direcao) {
    const fotos = dono.grupos[i].fotos;
    const novo = pos + direcao;
    if (novo >= 0 && novo < fotos.length) { [fotos[pos], fotos[novo]] = [fotos[novo], fotos[pos]]; desenharLinha(i); }
  }
  function alternarFoto(i, c) {
    const g = dono.grupos[i];
    if (g.ignoradas.has(c)) g.ignoradas.delete(c); else g.ignoradas.add(c);
    depoisDeMexer(i);
  }
  function alternar(i) { dono.grupos[i].ignorar = !dono.grupos[i].ignorar; depoisDeMexer(i); }
  function marcarTodas(ignorar) { for (const i of visiveis()) dono.grupos[i].ignorar = ignorar; desenharTudo(); }
  function escolherDestinoFoto(i, c, d) {
    const g = dono.grupos[i];
    const atual = new Set(destinosDaFoto(g, c));
    if (atual.has(d)) atual.delete(d); else atual.add(d);
    if (atual.size) g.destinos.set(c, atual); else g.destinos.delete(c);
    depoisDeMexer(i);
  }
  function tudo(i, d) {
    const g = dono.grupos[i];
    g.destinos = d === null ? new Map() : new Map(validas(g).map((c) => [c, new Set([d])]));
    depoisDeMexer(i);
  }
  function restantes(d) {
    let n = 0;
    for (const i of visiveis()) {
      const g = dono.grupos[i];
      if (g.ignorar || g.fantasma) continue;
      for (const c of validas(g)) if (!destinosDaFoto(g, c).size) { g.destinos.set(c, new Set([d])); n++; }
    }
    desenharTudo();
    mostrarAviso(`✓ ${n} foto(s) sem destino → Destino ${d}`);
  }
  async function limparDestinos() {
    if (!await perguntar("Tirar a escolha de destino (D1/D2) de todas as fotos da lista?")) return;
    for (const i of visiveis()) dono.grupos[i].destinos = new Map();
    desenharTudo();
  }

  // ---------------- ordem da planilha ----------------
  function ordemDialogo() {
    const caixa = new CaixaTexto("REFERÊNCIAS (cole da planilha)", { limite: MAX_LINHAS_CORES, altura: 16 });
    if (ordem.length) caixa.definir(ordem);
    let fecharJanela = null;
    function aplicar() {
      const refs = [], vistos = new Set();
      for (const linha of limpar_linhas(caixa.obter())) {
        const ref = normalizar_codigo(linha);
        if (ref && !vistos.has(ref.toLowerCase())) { vistos.add(ref.toLowerCase()); refs.push(ref); }
      }
      ordem = refs;
      fecharJanela();
      reordenar();
      if (refs.length) {
        const sem = dono.grupos.filter((g) => g.fantasma).length;
        const fora = dono.grupos.filter((g) => g.fora_lista).length;
        let texto = `✓ Ordem da planilha: ${refs.length} referência(s)`;
        if (sem) texto += ` · ${sem} sem fotos`;
        if (fora) texto += ` · ${fora} fora da lista (no final)`;
        mostrarAviso(texto, 4);
      }
    }
    fecharJanela = janelaDeLista({ titulo: "Ordem da planilha", caixa, ajuda: "Cole a coluna de referências (EAN/SKU) na ordem da planilha. " +
      "As linhas da tela vão seguir essa ordem.\n• Referência sem fotos nas pastas: aparece marcada como \"Sem fotos\".\n" +
      "• Com fotos, mas fora da lista: vai para o final.",
    botoes: [botao("Aplicar ordem", aplicar, "primario"), botao("Voltar à ordem alfabética", () => { ordem = []; fecharJanela(); reordenar(); })] });
  }

  /** Janela com uma caixa para colar uma coluna do Excel. Devolve a função que a fecha. */
  function janelaDeLista({ titulo, ajuda, caixa, botoes, largura = "460px" }) {
    const fecharJanela = () => { fundo.remove(); document.removeEventListener("keydown", tecla, true); };
    const tecla = (e) => { if (e.key === "Escape" && [...document.querySelectorAll(".fundo-dialogo")].at(-1) === fundo) { e.preventDefault(); fecharJanela(); } };
    const fundo = el("div.fundo-dialogo", {},
      el("div.dialogo", { style: { width: largura, height: "620px", maxHeight: "92vh", display: "flex", flexDirection: "column" } },
        el("h3", {}, titulo),
        el("div.sub", { style: { whiteSpace: "pre-line", margin: "4px 0 8px" } }, ajuda),
        el("div", { style: { flex: "1", display: "flex", flexDirection: "column", minHeight: "0" } }, caixa.raiz),
        el("div.linha", { style: { marginTop: "10px" } }, ...botoes, el("span", { style: { flex: "1" } }), botao("Cancelar", fecharJanela))));
    document.addEventListener("keydown", tecla, true);
    document.body.append(fundo);
    caixa.texto.focus();
    return fecharJanela;
  }

  // ---------------- bússola de SKUs ----------------
  function botaoBussola() {
    const b = botao("", bussolaDialogo);
    btsBussola.push(b);
    atualizarBotoesBussola();
    return b;
  }
  /** O botão mostra se a bússola está ligada (e com quantos SKUs). */
  function atualizarBotoesBussola() {
    for (const b of btsBussola) {
      b.textContent = bussola.length ? `🧭  Bússola: ${bussola.length} SKU(s)` : "🧭  Bússola de SKUs…";
      b.classList.toggle("primario", bussola.length > 0);
    }
  }
  function bussolaDialogo() {
    const caixa = new CaixaTexto("SKUs (cole da planilha)", { limite: MAX_LINHAS_CORES, altura: 14 });
    if (bussola.length) caixa.definir(bussola);
    async function ligar() {
      const skus = [], vistos = new Set();
      for (const linha of limpar_linhas(caixa.obter())) {
        for (const celula of linha.split("\t")) {          // várias colunas coladas: cada célula vale
          const sku = normalizar_codigo(celula), chave = chave_codigo(sku);
          if (sku && !vistos.has(chave)) { vistos.add(chave); skus.push(sku); }
        }
      }
      if (!skus.length) { await aviso("Cole pelo menos um SKU para ligar a bússola."); return; }
      fecharJanela();
      await mudarBussola(skus);
    }
    const fecharJanela = janelaDeLista({ titulo: "🧭  Bússola de SKUs", caixa, largura: "540px",
      ajuda: "Cole a coluna de SKUs / EANs do Excel. Com a bússola ligada, o programa para de adivinhar o código pelo \"_\" e junta numa " +
        "linha só TODAS as fotos de cada SKU colado, ignorando o que vem depois dele no nome.\n" +
        "• 23322 junta 23322_00, 23322_2 e 23322_1-scaled.\n" +
        "• Só pedaços inteiros: 23322 nunca pega 123322 nem 23322A; 3064 não pega 3064_100_1.\n" +
        "• Foto que não é de nenhum SKU colado fica de fora (o resumo mostra quantas).\n• A ordem das linhas segue a lista colada.",
      botoes: [botao("Ligar bússola", ligar, "primario"), botao("Desligar bússola", () => { fecharJanela(); mudarBussola([]); })] });
  }
  /** Liga (skus preenchido) ou desliga (vazio) a bússola e recarrega as fotos. */
  async function mudarBussola(skus) {
    const ligando = skus.length > 0;
    if (!ligando && !bussola.length) return;
    // a ordem tinha vindo da bússola: volta à alfabética
    if (!ligando && ordem.length === bussola.length && ordem.every((r, k) => r === bussola[k])) ordem = [];
    bussola = skus;
    if (ligando) ordem = [...skus];        // as linhas seguem a lista colada (SKU sem foto = "Sem fotos")
    atualizarBotoesBussola();
    if (dono.grupos.length || carregadas.length || slots.some((x) => x.pasta)) await carregar(dono.grupos.length > 0);
    else reordenar();
    if (!ligando) { mostrarAviso("Bússola desligada: o código volta a sair do nome da foto"); return; }
    const reais = dono.grupos.filter((g) => !g.fantasma);
    mostrarAviso(`🧭 Bússola ligada: ${skus.length} SKU(s) · ${reais.length} com fotos · ${dono.grupos.length - reais.length} sem fotos · ` +
      `${reais.reduce((t, g) => t + g.fotos.length, 0)} foto(s) ligadas`, 5);
    const partes = [];
    const exemplos = (lista, n) => lista.slice(0, n).map((c) => "   " + basename(c)).join("\n") + (lista.length > n ? "\n   …" : "");
    if (duvidasBussola.length) partes.push(`⚠ ${duvidasBussola.length} foto(s) servem para mais de um SKU colado e ficaram de fora (renomeie ou confira):\n` + exemplos(duvidasBussola, 10));
    if (foraBussola.length) partes.push(`${foraBussola.length} foto(s) das pastas não são de nenhum SKU colado e ficaram de fora. Exemplos:\n` + exemplos(foraBussola, 8));
    if (partes.length && dono.grupos.length) await info(partes.join("\n\n"));
  }
  function reordenar() { dono.grupos = aplicar_ordem(dono.grupos, ordem); desenharTudo(false); }

  // ---------------- tela cheia ----------------
  let cheia = null;
  function telaCheia() {
    if (cheia) return;
    principal.pausada = true;
    const bd = botao("Desfazer última vez", desfazerUltima);
    bd.disabled = !desfazer;
    btsDesfazer.push(bd);
    const extras = escolhaAtiva() ? [botao("Restantes → D1", () => restantes("1")), botao("Restantes → D2", () => restantes("2"))] : [];
    const painel = new ListaVistas(dono, 168, VAZIO);
    const tecla = (e) => {
      if (e.key === "Escape" && !document.querySelector(".fundo-dialogo")) { e.preventDefault(); fecharCheia(); }
      else if (e.key === "PageDown") painel.raiz.scrollBy(0, painel.raiz.clientHeight * 0.9);
      else if (e.key === "PageUp") painel.raiz.scrollBy(0, -painel.raiz.clientHeight * 0.9);
    };
    const raiz = el("div.tela-cheia-vistas", {},
      el("div.linha", {}, el("h2", { style: { margin: 0, marginRight: "auto" } }, "Renomeando vistas"),
        ...extras, botao("Gerar relatório (Excel)", relatorio), bd, botao("Renomear fotos", renomear, "primario"),
        botao("✕  Sair da tela cheia  (Esc)", () => fecharCheia())),
      barraFiltros([botao("Considerar todas", () => marcarTodas(false)), botao("Desconsiderar todas", () => marcarTodas(true))]),
      painel.raiz);
    cheia = { raiz, painel, tecla, bd };
    paineis.push(painel);
    document.addEventListener("keydown", tecla, true);
    document.body.append(raiz);
    atualizarResumo();
    painel.atualizar();
  }
  function fecharCheia() {
    if (!cheia) return;
    document.removeEventListener("keydown", cheia.tecla, true);
    cheia.raiz.remove();
    paineis.splice(paineis.indexOf(cheia.painel), 1);
    btsDesfazer.splice(btsDesfazer.indexOf(cheia.bd), 1);
    filtros.pop(); buscas.pop(); resumos.pop(); btsBussola.pop();
    cheia = null;
    principal.pausada = false;
    principal.atualizar(true);   // mostra o que mudou na tela cheia
  }

  // ---------------- relatório ----------------
  async function relatorio() {
    if (!dono.grupos.length) { await info("Carregue as fotos de uma pasta primeiro."); return; }
    try {
      const blob = await relatorio_vistas(carregadas.map((p) => p.nome), dono.grupos,
        (c) => carregadas[arquivos.get(c).pasta].nome, destinos.filter((d) => d.pasta).map((d) => d.pasta.nome).join("  |  "));
      baixar(blob, "relatorio_de_vistas.xlsx");
      mostrarAviso("✓ Relatório salvo");
    } catch (e) { await aviso(`Erro ao gerar o relatório:\n${msgErro(e)}`); }
  }

  // ---------------- renomear / desfazer ----------------
  function ligarDesfazer(ligado) { for (const b of btsDesfazer) b.disabled = !ligado; }

  async function destinosEscolhidos() {
    const out = [];
    for (const d of destinos) {
      if (!d.pasta) continue;
      let repetido = false;
      for (const o of out) if (o === d.pasta || (o.handle && d.pasta.handle && await o.handle.isSameEntry(d.pasta.handle))) repetido = true;
      if (!repetido) out.push(d.pasta);
    }
    return out;
  }

  async function renomear() {
    if (!dono.grupos.length) { await info("Carregue as fotos primeiro."); return; }
    const grupos = dono.grupos.filter((g) => !g.ignorar && validas(g).length).map((g) => [g.ref, validas(g)]);
    if (!grupos.length) { await info("Todas as linhas (ou todas as vistas) estão desconsideradas."); return; }
    const dests = await destinosEscolhidos();
    for (const d of dests) {
      for (const p of carregadas) {
        if (p.dir && d.handle && await p.dir.isSameEntry(d.handle)) {
          await aviso(`O destino "${d.nome}" é uma das pastas de origem.\n\nPara renomear dentro das próprias pastas, deixe os destinos vazios. ` +
            "Para copiar, escolha outra pasta de destino.");
          return;
        }
      }
    }
    let porDestino;
    if (escolhaAtiva() && dests.length === 2) {
      porDestino = dests.map((d, k) => [d, dono.grupos.filter((g) => !g.ignorar && !g.fantasma)
        .map((g) => [g.ref, validas(g).filter((c) => destinosDaFoto(g, c).has(String(k + 1)))]).filter(([, fs]) => fs.length)]);
      if (!porDestino.some(([, gd]) => gd.length)) {
        await info("Nenhuma foto foi marcada para o Destino 1 ou o Destino 2.\n\nEmbaixo de cada foto use → D1 / → D2 (ou \"Restantes → D1/D2\").");
        return;
      }
    } else porDestino = dests.map((d) => [d, grupos]);

    const destino = dests[0];
    let mudam = 0;
    if (!destino) {
      for (const [ref, fotos] of grupos) nomes(ref, fotos).forEach((n, k) => { if (basename(fotos[k]) !== n) mudam++; });
      if (!mudam) { await info("As fotos já estão com os nomes certos. Nada para renomear."); return; }
    }
    const poucas = grupos.filter(([, fs]) => fs.length < MINIMO_VISTAS).length;
    const ignoradas = dono.grupos.filter((g) => g.ignorar).length;
    const vistasIgn = dono.grupos.filter((g) => !g.ignorar).reduce((s, g) => s + g.ignoradas.size, 0);
    const sd = semDestino();
    let texto;
    if (destino) {
      texto = "COPIAR as fotos, já renomeadas:\n" + porDestino.map(([d, gd]) =>
        `• ${gd.reduce((s, [, fs]) => s + fs.length, 0)} foto(s) de ${gd.length} referência(s) → ${d.nome}`).join("\n") +
        (escolhaAtiva() ? "\n\nCada destino é numerado separado (_1, _2… na ordem da tela)." : "") +
        (sd ? `\n⚠ ${sd} foto(s) sem destino não serão copiadas.` : "") +
        "\n\nSó vão as fotos válidas, na ordem da tela. As desconsideradas NÃO são copiadas. As fotos originais ficam como estão.";
    } else {
      texto = `Renomear ${mudam} foto(s) de ${grupos.length} referência(s) dentro de ${carregadas.length > 1 ? "cada pasta" : "pasta"}:\n` +
        carregadas.map((p) => p.nome).join("\n") + "\n\nElas ficam como REFERÊNCIA_1, _2, _3… na ordem da tela.";
      if (!carregadas.every((p) => p.dir)) texto += "\n\n(Este navegador não grava na pasta: as fotos renomeadas vão num ZIP baixado.)";
    }
    if (ignoradas) texto += `\n\n${ignoradas} referência(s) desconsiderada(s) não serão mexidas.`;
    if (vistasIgn) texto += `\n${vistasIgn} vista(s) desconsiderada(s) ficam de fora.`;
    if (poucas) texto += `\n\n⚠ ${poucas} das referências têm menos de ${MINIMO_VISTAS} fotos.`;
    if (!await perguntar(texto + "\n\nContinuar?")) return;

    let feitos = 0, avisos = [], acao;
    if (destino && dests.some((d) => !d.handle)) { await aviso("Este navegador não grava em pastas de destino. Use o Chrome ou o Edge, ou deixe os destinos vazios (as fotos saem num ZIP)."); return; }
    if (destino) {
      for (const [d] of porDestino) if (!await pedirEscrita(d)) { await aviso(`Sem permissão para gravar em "${d.nome}".`); return; }
      const todasRefs = dono.grupos.filter((g) => !g.fantasma).map((g) => g.ref);
      const antigasPor = [];
      let nAntigas = 0, exemplo = [];
      for (const [d, gd] of porDestino) {
        const antigas = gd.length ? fotos_antigas_no_destino(gd.map(([r]) => r), await listarArquivos(d.handle), todasRefs) : [];
        antigasPor.push(antigas);
        nAntigas += antigas.length;
        exemplo = exemplo.concat(antigas);
      }
      if (nAntigas && !await perguntar(`Os destinos já têm ${nAntigas} foto(s) dessas referências, de uma cópia anterior ` +
        `(ex.: ${exemplo.slice(0, 3).join(", ")}).\n\nElas vão para a subpasta "${PASTA_VERSOES_ANTERIORES}" (não são apagadas) ` +
        "e cada destino fica exatamente como está na tela: sem as desconsideradas e na ordem atual.\n\nContinuar?")) return;
      const copias = { criados: [], movidos: [], guardas: [] };
      for (let k = 0; k < porDestino.length; k++) {
        const [d, gd] = porDestino[k];
        if (!gd.length) continue;
        const av = [];
        const dir = d.handle;
        if (antigasPor[k].length) {
          const guarda = await pastaDeGuarda(dir);
          copias.guardas.push({ destino: dir, guarda });
          for (const nome of antigasPor[k]) {
            try { await moverArquivo(dir, nome, nome, guarda); copias.movidos.push({ guarda, nome, dir }); }
            catch (e) { av.push(`Não consegui tirar a foto antiga "${nome}" do destino: ${msgErro(e)}`); }
          }
        }
        for (const [ref, fotos] of gd) {
          const finais = nomes(ref, fotos);
          for (let n = 0; n < fotos.length; n++) {
            try {
              await copiarArquivo(await arquivoDe(fotos[n]), dir, finais[n]);
              copias.criados.push({ dir, nome: finais[n] });
              feitos++;
            } catch (e) { av.push(`Não consegui copiar "${basename(fotos[n])}": ${msgErro(e)}`); }
          }
        }
        avisos = avisos.concat(dests.length > 1 ? av.map((a) => `${d.nome}: ${a}`) : av);
      }
      if (copias.criados.length || copias.movidos.length) { desfazer = ["copia", copias, porDestino.map(([d]) => d.nome)]; ligarDesfazer(true); }
      mostrarAviso(`✓ ${feitos} foto(s) copiada(s) renomeada(s)` + (dests.length > 1 ? ` (${dests.length} destinos)` : " para o destino"));
      acao = "copiada(s)";
    } else if (!carregadas.every((p) => p.dir)) {
      // navegador sem acesso de escrita a pastas: as fotos renomeadas saem num ZIP
      const itens = [];
      for (const [ref, fotos] of grupos) {
        const finais = nomes(ref, fotos);
        fotos.forEach((c, n) => itens.push({ nome: (carregadas.length > 1 ? dirname(c) + "/" : "") + finais[n], obter: c }));
      }
      for (const it of itens) it.dados = await arquivoDe(it.obter);
      status.textContent = "Montando o ZIP…";
      baixar(await criarZip(itens), "fotos_renomeadas.zip");
      status.textContent = "";
      mostrarAviso(`✓ ${itens.length} foto(s) renomeada(s) no ZIP baixado`);
      return;
    } else {
      for (const p of carregadas) if (!await pedirEscrita(p.pasta)) { await aviso(`Sem permissão para gravar em "${p.nome}".`); return; }
      for (const p of carregadas) p.nomes = await listarArquivos(p.dir);   // como está agora no disco
      const existentes = new Map(carregadas.map((p) => [p.rotulo, new Set(p.nomes.map((n) => n.toLowerCase()))]));
      const { plano, avisos: av } = planejar_renomeio(grupos, existentes, !ultimo.checked, hifen.checked);
      avisos = av;
      const porRotulo = new Map(carregadas.map((p) => [p.rotulo, p.dir]));
      const temporarios = [];
      for (let n = 0; n < plano.length; n++) {
        const [original, alvo] = plano[n];
        const dir = porRotulo.get(dirname(original));
        const temp = `~westsup_${quatro(n)}_${basename(original)}`;
        try { await moverArquivo(dir, basename(original), temp); temporarios.push([dir, temp, original, alvo]); }
        catch (e) { avisos.push(`Não consegui renomear "${basename(original)}": ${msgErro(e)}`); }
      }
      const volta = [];
      for (const [dir, temp, original, alvo] of temporarios) {
        try { await moverArquivo(dir, temp, basename(alvo)); feitos++; volta.push({ dir, final: basename(alvo), original: basename(original) }); }
        catch (e) {
          try { await moverArquivo(dir, temp, basename(original)); } catch { /* fica com o nome temporário */ }
          avisos.push(`Não consegui renomear "${basename(original)}" para "${basename(alvo)}": ${msgErro(e)}`);
        }
      }
      esquecerMiniaturas();
      if (volta.length) { desfazer = ["renomeio", volta]; ligarDesfazer(true); }
      await carregar(true);
      mostrarAviso(`✓ ${feitos} foto(s) renomeada(s)`);
      acao = "renomeada(s)";
    }
    if (avisos.length) await aviso(`${feitos} foto(s) ${acao}, com avisos:\n\n` + avisos.slice(0, 15).join("\n") + (avisos.length > 15 ? "\n…" : ""));
  }

  /** As miniaturas guardadas pelo nome antigo não valem mais depois de renomear. */
  function esquecerMiniaturas() { minis.clear(); }

  async function desfazerUltima() {
    if (!desfazer) return;
    let feitos, avisos, mensagem;
    if (desfazer[0] === "copia") {
      const [, copias, nomesDest] = desfazer;
      let texto = `Apagar as ${copias.criados.length} cópia(s) feitas na última vez em:\n` + nomesDest.map((d) => `• ${d}`).join("\n") + "?";
      if (copias.movidos.length) texto += `\n\nAs ${copias.movidos.length} foto(s) antigas voltam para os destinos.`;
      if (!await perguntar(texto + "\n\n(As fotos originais não são mexidas.)")) return;
      [feitos, avisos] = await desfazerCopia(copias.criados, copias.movidos, copias.guardas);
      mensagem = `✓ ${feitos} cópia(s) apagada(s)`;
    } else {
      const [, volta] = desfazer;
      if (!await perguntar(`Voltar os ${volta.length} nomes originais da última renomeação?`)) return;
      [feitos, avisos] = await desfazerRenomeio(volta);
      esquecerMiniaturas();
      await carregar(true);
      mensagem = `✓ ${feitos} nome(s) original(is) de volta`;
    }
    desfazer = null;
    ligarDesfazer(false);
    mostrarAviso(mensagem);
    if (avisos.length) await aviso(avisos.slice(0, 15).join("\n"));
  }

  desenharTudo();
  return { parar: () => { geracao++; fecharCheia(); } };
}
