// Aba 06 - Sub-aba 4 "Separando vistas" (subaba_4_separando_vistas.py): manda cada foto para o
// Destino A ou B, com o MESMO NOME.
// Junta as fotos de até 4 pastas pelo código (EAN/SKU) e mostra cada referência numa linha (a mesma lista
// do Renomeando vistas, no modo "separar"). Para cada foto: → A, → B ou Desconsiderar (ou a linha
// inteira). "Enviar" copia - ou move, no modo Ctrl+X - cada foto para o destino, mantendo o nome. Se o
// destino já tem um arquivo com o mesmo nome, o antigo vai para "_versoes_anteriores". "Desfazer" volta o
// último envio. Gravar em pastas precisa do Chrome ou do Edge.
import { el, botao, grupo } from "../../ui/dom.js";
import { info, aviso, perguntar, mostrarAviso } from "../../ui/dialogos.js";
import { strip } from "../../nucleo/py.js";
import { escolherPasta, pedirEscrita } from "../../nucleo/arquivos.js";
import { chave_codigo, MAX_PASTAS_VISTAS, PASTA_VERSOES_ANTERIORES } from "../../nucleo/fotos.js";
import { copiarTexto } from "../../nucleo/excel.js";
import { listarArquivos, moverArquivo, copiarArquivo, pastaDeGuarda, desfazerCopia } from "../../nucleo/operacoes.js";
import { agrupar_vistas_pastas, basename } from "./logica_vistas.js";
import { ListaVistas, vb, lerPasta } from "./lista_vistas.js";
import { trabalhadores, abrirFotos } from "./comum.js";

const FILTROS = ["Todas", "Com fotos sem escolha", "Com fotos para A", "Com fotos para B", "Com desconsideradas", "Tudo escolhido"];
const VAZIO = "Selecione as pastas e clique em  Carregar fotos.\n\nCada linha mostra um EAN/SKU com as fotos dele. " +
  "Embaixo de cada foto escolha para onde ela vai (Destino A ou B) ou Desconsiderar, e clique em  Enviar fotos.";
const msgErro = (e) => e?.message || String(e);
const copiaGrupos = (gs) => gs.map((g) => ({ ...g, fotos: [...g.fotos], destino: new Map(g.destino) }));

export function montarSeparando(f, estado) {
  const dono = {
    grupos: [],
    miniatura: (c) => minis.get(c),
    pedirMiniaturas: (cs) => { prioridade.unshift(...cs); andar(); },
    visiveis: () => visiveis(),
    criarLinha: (i, lista) => criarLinha(i, lista),
    abrirFoto: (c) => abrirFotos({ codigo: basename(c), fotos: [c] }, { get: (x) => () => arquivoDe(x) }),
  };
  const minis = new Map();
  let carregadas = [], arquivos = new Map();
  let desfazer = null, desfazerMover = false, gruposAntes = null;
  let geracao = 0;
  const paineis = [], btsDesfazer = [], btsEnviar = [];

  async function arquivoDe(c) {
    const a = arquivos.get(c);
    const p = carregadas[a.pasta];
    return p.dir ? (await p.dir.getFileHandle(a.nome)).getFile() : p.files.get(a.nome);
  }

  // ---------------- pastas ----------------
  const grade = el("div", { style: { display: "grid", gridTemplateColumns: "auto 1fr auto auto auto 1fr auto auto", gap: "3px 6px", alignItems: "center" } });
  const novoSlot = (rotulo, gravar, cor = null) => {
    const campo = el("input", { type: "text", readOnly: true, placeholder: "nenhuma pasta escolhida" });
    const s = { pasta: null, campo };
    grade.append(el("span", { style: cor ? { color: cor, fontWeight: "700" } : {} }, rotulo), campo,
      botao("Selecionar…", async () => {
        const p = await escolherPasta({ id: gravar ? "westsup-destino" : "westsup-vistas", gravar });
        if (p) { s.pasta = p; campo.value = p.nome; if (gravar) desenharTudo(); }
      }, "mini"),
      botao("Limpar", () => { s.pasta = null; campo.value = ""; if (gravar) desenharTudo(); }, "mini"));
    return s;
  };
  const slots = [];
  for (let n = 0; n < MAX_PASTAS_VISTAS; n++) slots.push(novoSlot(`Pasta ${n + 1}:`, false));
  const destinos = { A: novoSlot("Destino A:", true, "var(--destaque)"), B: novoSlot("Destino B:", true, "var(--destino-b)") };
  const hifen = el("input", { type: "checkbox" });
  const mover = el("input", { type: "checkbox", onchange: () => modoMudou() });
  const avisoModo = el("span", { style: { color: "var(--alerta)", fontWeight: "700", fontSize: "12px" } });
  const ajuda = el("div.sub", { style: { marginTop: "4px" } });
  f.append(grupo("Pastas das fotos (de 1 a 4) e os 2 destinos",
    el("div", { style: { display: "flex", gap: "12px" } }, el("div", { style: { flex: "1", minWidth: "0" } }, grade),
      botao("Carregar fotos", () => carregar(), "primario")),
    el("div.linha", { style: { marginTop: "6px", gap: "28px" } },
      el("span.sub", {}, "Os nomes das fotos NÃO são alterados: cada foto vai para o destino com o mesmo nome que tem."),
      el("label", {}, hifen, " \"-1\", \"-2\" no fim = número da foto")),
    el("div.linha", { style: { marginTop: "4px", gap: "28px" } },
      el("label", {}, mover, " Mover as fotos (Ctrl+X) em vez de copiar — elas SAEM da pasta de origem"), avisoModo),
    ajuda));

  // ---------------- filtros ----------------
  const filtros = [], buscas = [], resumos = [];
  let agendado = null;
  function barraFiltros() {
    const sel = el("select", { onchange: () => { for (const s of filtros) s.value = sel.value; desenharTudo(false); } },
      FILTROS.map((o) => el("option", { value: o }, o)));
    sel.value = filtros[0]?.value || "Todas";
    const busca = el("input", { type: "text", style: { width: "180px" }, value: buscas[0]?.value || "",
      oninput: () => { for (const b of buscas) if (b !== busca) b.value = busca.value; clearTimeout(agendado); agendado = setTimeout(() => desenharTudo(false), 300); } });
    const resumo = el("span.sub", { style: { marginLeft: "auto" } });
    filtros.push(sel); buscas.push(busca); resumos.push(resumo);
    return el("div.linha", {}, "Mostrar:", sel, el("span", { style: { marginLeft: "12px" } }, "Buscar:"), busca, resumo);
  }
  f.append(el("div", { style: { marginTop: "8px" } }, barraFiltros()));
  const corpo = el("div", { style: { display: "flex", flex: "1", minHeight: "380px", marginTop: "8px" } });
  f.append(corpo);
  const principal = new ListaVistas(dono, 104, VAZIO);
  paineis.push(principal);
  corpo.append(principal.raiz);

  const status = el("span.sub", { style: { marginLeft: "auto" } });
  function botoes(cheia = false) {
    const enviar = botao(mover.checked ? "Mover fotos (Ctrl+X)" : "Enviar fotos", enviarFotos, "primario");
    btsEnviar.push(enviar);
    const bd = botao("Desfazer último envio", desfazerUltimo);
    bd.disabled = !desfazer;
    btsDesfazer.push(bd);
    return [enviar, ...(cheia ? [] : [botao("⛶  Tela cheia", telaCheia)]), bd,
      botao("Restantes → A", () => restantes("A")), botao("Restantes → B", () => restantes("B")), botao("Limpar escolhas", limparEscolhas)];
  }
  f.append(el("div.linha", { style: { marginTop: "10px" } }, ...botoes(), status));

  function modoMudou() {
    for (const b of btsEnviar) b.textContent = mover.checked ? "Mover fotos (Ctrl+X)" : "Enviar fotos";
    avisoModo.textContent = mover.checked ? "⚠ MODO MOVER LIGADO: as fotos saem das pastas de origem" : "";
    ajuda.textContent = "Embaixo de cada foto escolha: Enviar para o Destino A, Enviar para o Destino B ou Desconsiderar " +
      "(clicar de novo desmarca). As fotos são " + (mover.checked
      ? "MOVIDAS (Ctrl+X) para o destino escolhido e saem da pasta de origem. O botão Desfazer devolve cada uma para o lugar e o nome de antes."
      : "COPIADAS para o destino escolhido e as originais não mudam.");
    desenharTudo();
  }

  // ---------------- carregar ----------------
  async function carregar(manter = false) {
    const pastas = [], erros = [];
    for (let n = 0; n < slots.length; n++) {
      const p = slots[n].pasta;
      if (!p) continue;
      let repetida = false;
      for (const q of pastas) if (p === q || (p.handle && q.handle && await p.handle.isSameEntry(q.handle))) repetida = true;
      if (repetida) erros.push(`Pasta ${n + 1} é igual a outra já escolhida (foi ignorada).`); else pastas.push(p);
    }
    if (erros.length) await aviso(erros.join("\n"));
    if (!pastas.length) { if (!erros.length) await aviso("Selecione pelo menos uma pasta de fotos."); return; }
    const antes = new Map();
    if (manter) for (const g of dono.grupos) for (const [c, v] of g.destino) antes.set(c.toLowerCase(), v);
    const lidas = [], usados = new Map();
    try {
      for (const p of pastas) {
        const k = (usados.get(p.nome) || 0) + 1;
        usados.set(p.nome, k);
        lidas.push({ pasta: p, nome: p.nome, rotulo: k > 1 ? `${p.nome} (${k})` : p.nome, ...await lerPasta(p) });
      }
    } catch (e) { await aviso(`Não consegui ler a pasta:\n${msgErro(e)}`); return; }
    carregadas = lidas;
    arquivos = new Map();
    lidas.forEach((p, n) => { for (const nome of p.nomes) arquivos.set(p.rotulo + "/" + nome, { pasta: n, nome }); });
    dono.grupos = agrupar_vistas_pastas(lidas.map((p) => ({ caminho: p.rotulo, arquivos: p.nomes })), hifen.checked).map((g) => ({
      ...g, destino: new Map(g.fotos.filter((c) => antes.has(c.toLowerCase())).map((c) => [c, antes.get(c.toLowerCase())])),
    }));
    gruposAntes = null;
    for (const p of paineis) p.cacheNomes.clear();
    desenharTudo(manter);
    carregarMiniaturas();
  }

  // ---------------- miniaturas ----------------
  let normais = [], prioridade = [], emVoo = 0, total = 0, feitos = 0;
  const pedidos = new Set();
  function carregarMiniaturas() {
    geracao++;
    pedidos.clear();
    normais = dono.grupos.flatMap((g) => g.fotos).filter((c) => !minis.has(c));
    prioridade = [];
    total = normais.length; feitos = 0;
    status.textContent = total ? `Carregando fotos 0/${total}…` : "";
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

  // ---------------- filtro / resumo ----------------
  const nomeDestino = (l) => destinos[l].pasta?.nome || `Destino ${l}`;
  function visiveis() {
    const filtro = filtros[0].value;
    const busca = strip(buscas[0].value).toLowerCase();
    const out = [];
    dono.grupos.forEach((g, i) => {
      if (busca && !g.ref.toLowerCase().includes(busca) && !chave_codigo(g.ref).includes(chave_codigo(busca))) return;
      const valores = [...g.destino.values()];
      const sem = g.fotos.length - valores.length;
      if (filtro === "Com fotos sem escolha" && !sem) return;
      if (filtro === "Com fotos para A" && !valores.includes("A")) return;
      if (filtro === "Com fotos para B" && !valores.includes("B")) return;
      if (filtro === "Com desconsideradas" && !valores.includes("X")) return;
      if (filtro === "Tudo escolhido" && sem) return;
      out.push(i);
    });
    return out;
  }
  function atualizarResumo() {
    let a = 0, b = 0, x = 0, sem = 0;
    for (const g of dono.grupos) for (const c of g.fotos) {
      const v = g.destino.get(c);
      if (v === "A") a++; else if (v === "B") b++; else if (v === "X") x++; else sem++;
    }
    const partes = [`${dono.grupos.length} referência(s)`, `A (${nomeDestino("A")}): ${a}`, `B (${nomeDestino("B")}): ${b}`, `✕ ${x}`];
    if (sem) partes.push(`⚠ ${sem} sem escolha`);
    for (const r of resumos) r.textContent = partes.join("   ·   ");
  }
  function desenharTudo(manterPosicao = true) {
    atualizarResumo();
    for (const p of paineis) p.atualizar(manterPosicao);
  }
  function depoisDeMudar(i) {
    if (filtros[0].value !== "Todas") desenharTudo(); else for (const p of paineis) p.redesenharLinha(i);
    atualizarResumo();
  }

  // ---------------- uma linha ----------------
  function criarLinha(i, lista) {
    const g = dono.grupos[i];
    const qtd = { A: 0, B: 0, X: 0 };
    for (const v of g.destino.values()) qtd[v]++;
    const sem = g.fotos.length - qtd.A - qtd.B - qtd.X;
    const ref = el("div.ref", { title: "2 cliques copia o código", ondblclick: async () => {
      await copiarTexto(g.ref); mostrarAviso(`✓ Copiado: ${g.ref}`); ref.style.color = "var(--ok)"; setTimeout(() => { ref.style.color = ""; }, 700);
    } }, g.ref);
    const esq = el("div.esq", {}, el("div.topo", {}, `Linha ${String(i + 1).padStart(2, "0")}`, el("i", {}, "2 cliques no código copia")), ref,
      el("div", { style: { display: "flex", gap: "14px", fontWeight: "700" } },
        el("span", { style: { color: "var(--destaque)" } }, `A: ${qtd.A}`), el("span", { style: { color: "var(--destino-b)" } }, `B: ${qtd.B}`),
        el("span", { style: { color: "var(--suave)", fontWeight: "400" } }, `✕: ${qtd.X}`)),
      sem ? el("div", {}, el("span.etiqueta.alerta", {}, `⚠ ${sem} foto(s) sem escolha`)) : el("div", { style: { color: "var(--ok)" } }, "✓ tudo escolhido"));
    if (carregadas.length > 1) {
      const deOnde = [...new Set(g.fotos.map((c) => arquivos.get(c).pasta + 1))].sort((a, b) => a - b);
      esq.append(el("div", { style: { color: "var(--suave)", fontSize: "11px" } }, "Fotos de: " + deOnde.map((n) => `Pasta ${n}`).join(", ")));
    }
    esq.append(el("div", { style: { display: "flex", gap: "4px", marginTop: "4px" } },
      vb("Tudo → A", () => tudo(i, "A"), "", false, { width: "82px", height: "26px", fontWeight: "700" }),
      vb("Tudo → B", () => tudo(i, "B"), "", false, { width: "82px", height: "26px", fontWeight: "700" })),
      vb("Limpar escolhas da linha", () => tudo(i, null), "", false, { width: "168px" }));
    const fotos = el("div.fotos", { style: { gridTemplateColumns: `repeat(auto-fill, ${lista.larguraCelula}px)` } });
    const linha = el("div.linha-vista" + (sem ? ".poucas" : ""), {}, esq, fotos);
    const nomes = { A: nomeDestino("A"), B: nomeDestino("B") };
    g.fotos.forEach((caminho, pos) => {
      const alvo = g.destino.get(caminho);
      const caixa = lista.caixaFoto(i, caminho, alvo === "X", alvo === "A" ? "d1" : alvo === "B" ? "d2" : "");
      const legenda = alvo === "A" || alvo === "B"
        ? el("div.rotulo", { style: { color: alvo === "A" ? "var(--destaque)" : "var(--destino-b)" } }, `VAI PARA ${alvo}`)
        : el("span.etiqueta." + (alvo === "X" ? "neutra" : "alerta"), {}, alvo === "X" ? "DESCONSIDERADA" : "SEM ESCOLHA");
      const prefixo = carregadas.length > 1 ? `P${arquivos.get(caminho).pasta + 1} · ` : "";
      const larg = { width: lista.larguraCelula - 10 + "px", marginTop: "2px", fontWeight: "700" };
      fotos.append(el("div.celula-vista", {}, caixa, el("div", { style: { marginTop: "5px" } }, legenda),
        el("div.arquivo", { title: basename(caminho) }, lista.caber(prefixo, basename(caminho))),
        el("div.bts", {}, vb("←", () => moverFoto(i, pos, -1), "seta", pos === 0), vb("→", () => moverFoto(i, pos, 1), "seta", pos === g.fotos.length - 1)),
        el("div", { style: { display: "flex", flexDirection: "column", marginTop: "4px" } },
          vb(lista.caber("Enviar p/ ", nomes.A), () => escolher(i, caminho, "A"), alvo === "A" ? "ativo-a" : "", false, larg),
          vb(lista.caber("Enviar p/ ", nomes.B), () => escolher(i, caminho, "B"), alvo === "B" ? "ativo-b" : "", false, larg),
          vb("Desconsiderar", () => escolher(i, caminho, "X"), alvo === "X" ? "ativo-x" : "perigo", false, larg))));
    });
    return linha;
  }

  // ---------------- ações ----------------
  function escolher(i, c, alvo) {
    const g = dono.grupos[i];
    if (g.destino.get(c) === alvo) g.destino.delete(c); else g.destino.set(c, alvo);   // clicar de novo desmarca
    depoisDeMudar(i);
  }
  function tudo(i, alvo) {
    const g = dono.grupos[i];
    g.destino = alvo === null ? new Map() : new Map(g.fotos.map((c) => [c, alvo]));
    depoisDeMudar(i);
  }
  function moverFoto(i, pos, direcao) {
    const fotos = dono.grupos[i].fotos;
    const novo = pos + direcao;
    if (novo >= 0 && novo < fotos.length) { [fotos[pos], fotos[novo]] = [fotos[novo], fotos[pos]]; depoisDeMudar(i); }
  }
  function restantes(alvo) {
    let n = 0;
    for (const i of visiveis()) {
      const g = dono.grupos[i];
      for (const c of g.fotos) if (!g.destino.has(c)) { g.destino.set(c, alvo); n++; }
    }
    desenharTudo();
    mostrarAviso(`✓ ${n} foto(s) sem escolha → ${nomeDestino(alvo)}`);
  }
  async function limparEscolhas() {
    if (!await perguntar("Limpar a escolha (A, B ou ✕) de todas as fotos que estão na lista?")) return;
    for (const i of visiveis()) dono.grupos[i].destino = new Map();
    desenharTudo();
  }

  // ---------------- enviar / desfazer ----------------
  const ligarDesfazer = (ligado) => { for (const b of btsDesfazer) b.disabled = !ligado; };

  async function enviarFotos() {
    if (!dono.grupos.length) { await info("Carregue as fotos primeiro."); return; }
    const envios = new Map();
    for (const letra of ["A", "B"]) {
      const grupos = dono.grupos.map((g) => [g.ref, g.fotos.filter((c) => g.destino.get(c) === letra)]).filter(([, fs]) => fs.length);
      if (!grupos.length) continue;
      const destino = destinos[letra].pasta;
      if (!destino) { await aviso(`Há fotos marcadas para o Destino ${letra}, mas a pasta dele não foi escolhida.`); return; }
      if (!destino.handle) { await aviso("Este navegador não grava em pastas. Use o Chrome ou o Edge para enviar as fotos."); return; }
      for (const p of carregadas) {
        if (p.dir && await p.dir.isSameEntry(destino.handle)) { await aviso(`O Destino ${letra} é uma das pastas de origem. Escolha outra pasta.`); return; }
      }
      envios.set(letra, [destino, grupos]);
    }
    if (!envios.size) { await info("Nenhuma foto foi marcada para A ou B."); return; }
    if (envios.size === 2 && await envios.get("A")[0].handle.isSameEntry(envios.get("B")[0].handle)) {
      await aviso("O Destino A e o Destino B são a mesma pasta. Escolha pastas diferentes.");
      return;
    }
    const sem = dono.grupos.reduce((s, g) => s + g.fotos.filter((c) => !g.destino.has(c)).length, 0);
    const moverAgora = mover.checked;
    let texto = "";
    for (const [letra, [destino, grupos]] of envios) {
      texto += `• ${grupos.reduce((s, [, fs]) => s + fs.length, 0)} foto(s) de ${grupos.length} referência(s) → ${letra}: ${destino.nome}\n`;
    }
    texto += moverAgora
      ? "\n⚠ MODO MOVER (Ctrl+X): as fotos SAEM das pastas de origem e vão para o destino, com o MESMO NOME.\nAs desconsideradas e as sem escolha ficam onde estão."
      : "\nAs fotos são COPIADAS com o MESMO NOME (as originais não mudam).";
    if (sem) texto += `\n\n⚠ ${sem} foto(s) sem escolha não serão enviadas.`;
    if (!await perguntar(texto + (moverAgora ? "\n\nMover?" : "\n\nEnviar?"))) return;

    for (const [, [destino]] of envios) if (!await pedirEscrita(destino)) { await aviso(`Sem permissão para gravar em "${destino.nome}".`); return; }
    if (moverAgora) for (const p of carregadas) if (!await pedirEscrita(p.pasta)) { await aviso(`Sem permissão para gravar em "${p.nome}".`); return; }
    let repetidas = 0;
    for (const [, [destino, grupos]] of envios) {
      const la = new Set((await listarArquivos(destino.handle)).map((n) => n.toLowerCase()));
      for (const [, fs] of grupos) repetidas += fs.filter((c) => la.has(basename(c).toLowerCase())).length;
    }
    if (repetidas && !await perguntar(`Os destinos já têm ${repetidas} arquivo(s) com o mesmo nome dessas fotos.\n\n` +
      `Os arquivos antigos vão para a subpasta "${PASTA_VERSOES_ANTERIORES}" (não são apagados nem sobrescritos).\n\nContinuar?`)) return;

    const antes = copiaGrupos(dono.grupos);
    const lote = { criados: [], movidos: [], guardas: [] };
    let feitosTotal = 0;
    const avisos = [], saiu = new Set();
    for (const [letra, [destino, grupos]] of envios) {
      // enviar_fotos_mesmo_nome
      const dir = destino.handle;
      let guarda = null;
      const usados = new Set();
      for (const origem of grupos.flatMap(([, fs]) => fs)) {
        const nome = basename(origem);
        const chave = nome.toLowerCase();
        if (usados.has(chave)) { avisos.push(`${letra}: "${nome}" já foi enviada de outra pasta com o mesmo nome; esta ficou onde está.`); continue; }
        usados.add(chave);
        try {
          await dir.getFileHandle(nome);   // já existe no destino: o antigo vai para _versoes_anteriores
          try {
            if (!guarda) { guarda = await pastaDeGuarda(dir); lote.guardas.push({ destino: dir, guarda }); }
            await moverArquivo(dir, nome, nome, guarda);
            lote.movidos.push({ guarda, nome, dir });
          } catch (e) { avisos.push(`${letra}: "${nome}" já existe no destino e não consegui tirar a antiga: ${msgErro(e)}`); continue; }
        } catch { /* não existe: segue */ }
        try {
          const a = arquivos.get(origem);
          const p = carregadas[a.pasta];
          if (moverAgora) {
            await moverArquivo(p.dir, a.nome, nome, dir);
            lote.criados.push({ dir, nome, origem: { dir: p.dir, nome: a.nome } });
            saiu.add(origem);
          } else {
            await copiarArquivo(await arquivoDe(origem), dir, nome);
            lote.criados.push({ dir, nome });
          }
          feitosTotal++;
        } catch (e) { avisos.push(`${letra}: Não consegui ${moverAgora ? "mover" : "copiar"} "${nome}": ${msgErro(e)}`); }
      }
    }
    desfazer = lote;
    desfazerMover = moverAgora;
    gruposAntes = moverAgora ? antes : null;
    if (saiu.size) {   // as movidas saem da lista (já não estão mais nas pastas)
      dono.grupos = dono.grupos.map((g) => ({ ...g, fotos: g.fotos.filter((c) => !saiu.has(c)),
        destino: new Map([...g.destino].filter(([c]) => !saiu.has(c))) })).filter((g) => g.fotos.length);
      desenharTudo();
    }
    ligarDesfazer(true);
    mostrarAviso(`✓ ${feitosTotal} foto(s) ${moverAgora ? "movida(s)" : "enviada(s)"}`);
    if (avisos.length) await aviso("Avisos:\n\n" + avisos.slice(0, 15).join("\n"));
  }

  async function desfazerUltimo() {
    if (!desfazer) return;
    const total = desfazer.criados.length;
    const pergunta = desfazerMover
      ? `Devolver as ${total} foto(s) movidas na última vez para as pastas de origem (com o nome de antes) e devolver as fotos antigas dos destinos?`
      : `Apagar as ${total} foto(s) enviadas na última vez e devolver as fotos antigas dos destinos?\n\n(As originais não são mexidas.)`;
    if (!await perguntar(pergunta)) return;
    const [feitosD, avisos] = await desfazerCopia(desfazer.criados, desfazer.movidos, desfazer.guardas);
    desfazer = null;
    if (desfazerMover && gruposAntes) { dono.grupos = gruposAntes; gruposAntes = null; desenharTudo(); }   // a lista volta a ser como era
    else if (desfazerMover && carregadas.length) await carregar(true);
    ligarDesfazer(false);
    mostrarAviso(`✓ ${feitosD} foto(s) ${desfazerMover ? "devolvida(s)" : "desfeita(s)"}`);
    if (avisos.length) await aviso(avisos.slice(0, 15).join("\n"));
  }

  // ---------------- tela cheia ----------------
  let cheia = null;
  function telaCheia() {
    if (cheia) return;
    principal.pausada = true;
    const painel = new ListaVistas(dono, 168, VAZIO);
    const nEnviar = btsEnviar.length, nDesfazer = btsDesfazer.length;
    const bts = botoes(true);
    const tecla = (e) => {
      if (e.key === "Escape" && !document.querySelector(".fundo-dialogo")) { e.preventDefault(); fecharCheia(); }
      else if (e.key === "PageDown") painel.raiz.scrollBy(0, painel.raiz.clientHeight * 0.9);
      else if (e.key === "PageUp") painel.raiz.scrollBy(0, -painel.raiz.clientHeight * 0.9);
    };
    const raiz = el("div.tela-cheia-vistas", {},
      el("div.linha", {}, el("h2", { style: { margin: 0, marginRight: "auto" } }, "Separando vistas"), ...bts,
        botao("✕  Sair da tela cheia  (Esc)", () => fecharCheia())),
      barraFiltros(), painel.raiz);
    cheia = { raiz, painel, tecla, nEnviar, nDesfazer };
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
    btsEnviar.length = cheia.nEnviar;
    btsDesfazer.length = cheia.nDesfazer;
    filtros.pop(); buscas.pop(); resumos.pop();
    cheia = null;
    principal.pausada = false;
    principal.atualizar(true);
  }

  modoMudou();
  return { parar: () => { geracao++; fecharCheia(); } };
}
