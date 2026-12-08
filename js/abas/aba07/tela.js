// Aba 07 - Renomear para Subir: a tela (equivalente a abas/aba_07_renomear_para_subir/interface.py).
// Pastas das fotos, colunas REFERÊNCIA e ID, prévia (antes -> depois) e os botões Renomear / Desfazer.
// No Chrome/Edge as fotos são renomeadas (ou copiadas para "Salvar em") direto nas pastas do computador.
import { el, botao, grupo } from "../../ui/dom.js";
import { CaixaTexto, GrupoRolagem } from "../../ui/caixa_texto.js";
import { info, aviso, perguntar, mostrarAviso } from "../../ui/dialogos.js";
import { limpar_linhas } from "../../nucleo/texto.js";
import { comparar, splitext, strip } from "../../nucleo/py.js";
import { escolherPasta, pedirEscrita, podeGravarEmPasta } from "../../nucleo/arquivos.js";
import { EXTENSOES_IMAGEM, MAX_PASTAS_VISTAS, PASTA_VERSOES_ANTERIORES } from "../../nucleo/fotos.js";
import { basename, dirname } from "../../nucleo/ligacao_de_nomes.js";
import { planejar_ids, chave_de_aprovacao } from "./logica.js";

const MAX_LINHAS = 2000;
const CORES = { ok: "var(--ok)", aprovada: "var(--destaque)", conferir: "var(--alerta)", problema: "var(--erro)",
  foto: "var(--suave)", foto_duvida: "var(--alerta)", fora: "var(--erro)" };
const quatro = (n) => String(n).padStart(4, "0");
const selo = () => {
  const d = new Date(), p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
};

async function existe(dir, nome) {
  try { await dir.getFileHandle(nome); return true; } catch { return false; }
}

/** Renomeia (ou move para outra pasta) um arquivo. Usa move() quando o navegador tem; senão copia e apaga o antigo. */
async function moverArquivo(dir, nome, novoNome, novaPasta = dir) {
  const h = await dir.getFileHandle(nome);
  if (typeof h.move === "function") {
    try {
      if (novaPasta === dir) await h.move(novoNome); else await h.move(novaPasta, novoNome);
      return;
    } catch (e) {
      if (e.name !== "NotSupportedError" && e.name !== "TypeError" && e.name !== "NotAllowedError") throw e;
    }
  }
  const arquivo = await h.getFile();
  const nh = await novaPasta.getFileHandle(novoNome, { create: true });
  const w = await nh.createWritable();
  await w.write(arquivo);
  await w.close();
  await dir.removeEntry(nome);
}

export function montar({ nome, fechar }) {
  let linhas = [], plano = [], extras = { sobras: [], avisos: [] };
  let aprovadas = new Set();
  let desfazer = null;
  let agendado = null;
  let listagem = null;        // cache da leitura das pastas
  let selecionado = null;     // id da linha da prévia selecionada
  const abertas = new Map();
  const arquivos = new Map(); // caminho -> {dir, nome, chaveDir, arquivo}
  const resumos = new Map();

  // ---------------- pastas ----------------
  const pastas = [];
  const grade = el("div", { style: { display: "grid", gridTemplateColumns: "auto 1fr auto auto auto 1fr auto auto", gap: "4px 6px", alignItems: "center" } });
  for (let n = 0; n < MAX_PASTAS_VISTAS; n++) {
    const campo = el("input", { type: "text", readOnly: true, placeholder: "nenhuma pasta escolhida" });
    const p = { pasta: null, campo };
    pastas.push(p);
    grade.append(el("span", { style: { marginLeft: n % 2 ? "14px" : "0" } }, `Pasta ${n + 1}:`), campo,
      botao("Selecionar…", async () => {
        const e = await escolherPasta({ gravar: podeGravarEmPasta, id: "westsup-subir" });
        if (e) { p.pasta = e; campo.value = e.nome; listagem = null; agendar(100); }
      }, "mini"),
      botao("Limpar", () => { p.pasta = null; campo.value = ""; listagem = null; agendar(100); }, "mini"));
  }
  let destino = null;
  const campoDestino = el("input", { type: "text", readOnly: true, style: { flex: "1" }, placeholder: "(vazio = renomeia dentro das próprias pastas)" });
  const subpastas = el("input", { type: "checkbox", onchange: () => { listagem = null; agendar(500); } });
  const quadro = grupo("Pastas das fotos (de 1 a 4)", grade,
    el("div.linha", { style: { marginTop: "8px" } }, "Salvar em:", campoDestino,
      botao("Selecionar…", async () => {
        if (!podeGravarEmPasta) { info("Este navegador não grava em pastas. Use o Chrome ou o Edge para renomear as fotos."); return; }
        const e = await escolherPasta({ gravar: true, id: "westsup-subir-destino" });
        if (e) { destino = e; campoDestino.value = e.nome; }
      }, "mini"),
      botao("Limpar", () => { destino = null; campoDestino.value = ""; }, "mini")),
    el("div.linha", { style: { marginTop: "6px" } }, el("label.check", {}, subpastas, "Incluir subpastas")),
    el("div.sub", { style: { marginTop: "4px" } }, "\"Salvar em\" é opcional: preenchido, as fotos são COPIADAS para lá já com o nome novo (as originais não mudam). Vazio: renomeia dentro das próprias pastas."));

  const explicacao = el("div.sub", { style: { margin: "10px 0 6px" } },
    "Linha 1 da referência ↔ linha 1 do ID. A referência pode ser só PARTE do nome da foto: \"28116\" ou \"28116 HNV.PR\" acham " +
    "\"28116 HNV.PR - 7899652980883(2).jpg\" (e nunca \"281160…\"). O código de barras do nome é conferido com o ID; contradição vira ⚠ ou ✕, " +
    "nunca palpite. Numeração certa do fornecedor é mantida (234_10 → ID_10); senão, 01, 02, 03…");

  // ---------------- colunas ----------------
  const caixaRefs = new CaixaTexto("REFERÊNCIA DO FORNECEDOR", { altura: 18, limite: MAX_LINHAS, aoMudar: () => agendar(700) });
  const caixaIds = new CaixaTexto("ID (NOVO NOME)", { altura: 18, limite: MAX_LINHAS, aoMudar: () => agendar(700) });
  const g = new GrupoRolagem(); g.adicionar(caixaRefs); g.adicionar(caixaIds);

  // ---------------- prévia ----------------
  const filtro = el("select", { onchange: () => preencher() }, ["Todas as linhas", "Só com problema", "Só OK"].map((t) => el("option", { value: t }, t)));
  const lblAvisos = el("div", { style: { color: "var(--alerta)", fontWeight: "700", fontSize: "12px", display: "none", margin: "4px 0", whiteSpace: "pre-line" } });
  const corpo = el("tbody");
  const tabela = el("table.tabela", {}, el("thead", {}, el("tr", {}, ["Linha / foto", "Referência", "ID / nome novo", "Situação"].map((c) => el("th", {}, c)))), corpo);
  const rolagem = el("div.rolagem-tabela", { style: { flex: "1", minHeight: "0" } }, tabela);
  const lblDetalhe = el("div.sub", { style: { marginTop: "6px", whiteSpace: "pre-line", height: "6.5em", overflowY: "auto", flex: "none" } });
  const previa = el("div", { style: { display: "flex", flexDirection: "column", minWidth: "0" } },
    el("div.linha", { style: { justifyContent: "space-between" } }, el("b", { style: { color: "var(--rotulo)", fontSize: "12px" } }, "PRÉVIA (antes → depois)"), filtro),
    lblAvisos, rolagem, lblDetalhe);

  // altura fixa: as colunas coladas preenchem a altura (sem isso a grade e as caixas crescem uma pela outra)
  const area = el("div", { style: { display: "grid", gridTemplateColumns: "2fr 2fr 5fr", gap: "6px", height: "480px", minHeight: "0" } }, caixaRefs.raiz, caixaIds.raiz, previa);
  for (const c of [caixaRefs.raiz, caixaIds.raiz, previa]) c.style.minHeight = "0";

  // ---------------- botões ----------------
  const btAprovar = botao("Aprovar todas ⚠", aprovarTodas);
  const btDesfazer = botao("Desfazer última vez", desfazerUltima);
  btAprovar.disabled = btDesfazer.disabled = true;
  const status = el("span.sub.dir");
  const raiz = el("div.aba", {},
    el("div.topo-aba", {}, el("h2", {}, nome), botao("✕  Fechar aba", fechar)),
    quadro, explicacao, area,
    el("div.barra", {}, botao("Renomear fotos", renomear, "primario"), botao("Atualizar prévia", () => { listagem = null; atualizar(false); }),
      btAprovar, btDesfazer, botao("Limpar colunas", () => { caixaRefs.limpar(); caixaIds.limpar(); atualizar(true); }), status));

  // ---------------- leitura das pastas ----------------
  function escolhidas() {
    return pastas.filter((p) => p.pasta).map((p) => p.pasta);
  }

  /** As fotos das pastas, na mesma ordem do programa (nome em minúsculas; subpasta entra onde aparece). */
  async function listarFotos() {
    const lista = escolhidas();
    // pasta repetida ou dentro de outra: as fotos dela não se repetem
    const unicas = [];
    for (const p of lista) { let rep = false; for (const u of unicas) if (await u.handle.isSameEntry(p.handle)) rep = true; if (!rep) unicas.push(p); }
    const canon = [];
    for (let i = 0; i < unicas.length; i++) {
      canon[i] = `${i}:`;
      for (let j = 0; j < unicas.length; j++) {
        if (i === j) continue;
        const r = await unicas[j].handle.resolve(unicas[i].handle).catch(() => null);
        if (r && r.length) { canon[i] = `${j}:${r.join("/")}/`; break; }
      }
    }
    const nomesUsados = new Map();
    const fotos = [], vistos = new Set();
    arquivos.clear();
    for (let n = 0; n < unicas.length; n++) {
      const p = unicas[n];
      let rotulo = p.nome;
      nomesUsados.set(p.nome, (nomesUsados.get(p.nome) || 0) + 1);
      if (nomesUsados.get(p.nome) > 1) rotulo = `${p.nome} (${nomesUsados.get(p.nome)})`;
      const ler = async (dir, rel) => {
        const entradas = [];
        for await (const [nm, h] of dir.entries()) entradas.push([nm, h]);
        entradas.sort((a, b) => comparar(a[0].toLowerCase(), b[0].toLowerCase()));
        for (const [nm, h] of entradas) {
          if (h.kind === "directory") { if (subpastas.checked) await ler(h, rel + nm + "/"); continue; }
          if (!EXTENSOES_IMAGEM.includes(splitext(nm)[1].toLowerCase()) || nm.startsWith("~westsup_")) continue;
          const chave = (canon[n] + rel + nm).toLowerCase();
          if (vistos.has(chave)) continue;
          vistos.add(chave);
          const arquivo = await h.getFile();
          const caminho = `${rotulo}/${rel}${nm}`;
          arquivos.set(caminho, { dir, nome: nm, chaveDir: (canon[n] + rel).toLowerCase(), arquivo });
          fotos.push([caminho, n, arquivo.size]);
        }
      };
      await ler(p.handle, "");
    }
    return fotos;
  }

  async function resumo(caminho) {
    const a = arquivos.get(caminho).arquivo;
    const chave = `${caminho}|${a.size}|${a.lastModified}`;
    if (!resumos.has(chave)) {
      const h = await crypto.subtle.digest("SHA-256", await a.arrayBuffer());
      resumos.set(chave, [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join(""));
    }
    return resumos.get(chave);
  }

  // ---------------- prévia ----------------
  function agendar(espera = 500) {
    clearTimeout(agendado);
    agendado = setTimeout(() => atualizar(true), espera);
  }

  async function atualizar(silencioso = false) {
    agendado = null;
    const refs = limpar_linhas(caixaRefs.obter()), ids = limpar_linhas(caixaIds.obter());
    if (!escolhidas().length || !(refs.some((r) => strip(r)) || ids.some((i) => strip(i)))) {
      linhas = []; plano = []; extras = { sobras: [], avisos: [] };
      preencher();
      if (!silencioso) info("Escolha a pasta das fotos e cole as referências e os IDs.");
      return false;
    }
    try {
      if (!listagem) { status.textContent = "Lendo as pastas…"; listagem = await listarFotos(); }
      ({ linhas, plano, extras } = await planejar_ids(listagem, refs, ids, aprovadas, resumo));
    } catch (e) {
      listagem = null;
      if (!silencioso) aviso(`Não consegui ler a pasta:\n${e.message || e}`);
      status.textContent = "";
      return false;
    }
    aprovadas = new Set(linhas.filter((l) => l.aprovada).map(chave_de_aprovacao));
    preencher();
    return true;
  }

  function linhaTabela(id, celulas, cor, { nivel = 0, pai = false, aberta = false, dado }) {
    const [texto, ...resto] = celulas;
    const seta = pai ? (aberta ? "▾ " : "▸ ") : "";
    const tr = el("tr", { style: { color: cor, cursor: "default", background: id === selecionado ? "var(--selecao)" : "" },
      onclick: () => { if (pai) { abertas.set(id, !aberta); } selecionado = id; preencher(); },
      ondblclick: () => duploClique(dado) },
    el("td", { style: { paddingLeft: `${6 + nivel * 18}px`, whiteSpace: "nowrap" } }, seta + texto), ...resto.map((c) => el("td", {}, c)));
    tr.dataset.id = id;
    return tr;
  }

  const itens = new Map();
  function preencher() {
    itens.clear();
    const filtroAtual = filtro.value;
    let ok = 0, conferir = 0, problemas = 0;
    const trs = [];
    for (const item of linhas) {
      if (!item.ref && !item.id) continue;
      if (item.ok) ok++; else if (item.estado === "conferir") conferir++; else problemas++;
      if (filtroAtual === "Só com problema" && item.estado === "ok") continue;
      if (filtroAtual === "Só OK" && !item.ok) continue;
      const tag = item.estado === "ok" ? "ok" : item.estado === "conferir" ? (item.aprovada ? "aprovada" : "conferir") : "problema";
      const id = `L${item.linha}`;
      const aberta = abertas.has(id) ? abertas.get(id) : ["conferir", "erro"].includes(item.estado) && !!(item.fotos.length || item.fora.length);
      itens.set(id, ["linha", item]);
      trs.push(linhaTabela(id, [`Linha ${item.linha}`, item.ref, item.id, item.situacao], CORES[tag], { pai: true, aberta, dado: ["linha", item] }));
      if (!aberta) continue;
      item.fotos.forEach(([c, novo], n) => {
        const nota = item.nota_foto[c] || "";
        const fid = `F${item.linha}_${n}`;
        itens.set(fid, ["foto", item, c, novo, nota]);
        trs.push(linhaTabela(fid, [basename(c), "", `→  ${novo}`, nota], CORES[nota.startsWith("⚠") ? "foto_duvida" : "foto"], { nivel: 1, dado: ["foto", item, c] }));
      });
      item.fora.forEach(([c, motivo], n) => {
        const fid = `X${item.linha}_${n}`;
        itens.set(fid, ["fora", item, c, motivo]);
        trs.push(linhaTabela(fid, [basename(c), "", "✕  fica de fora", motivo], CORES.fora, { nivel: 1, dado: ["fora", item, c] }));
      });
    }
    const sobras = extras.sobras || [];
    if (sobras.length && filtroAtual !== "Só OK" && linhas.length) {
      const aberta = abertas.get("SOBRAS") || false;
      itens.set("SOBRAS", ["sobras", sobras]);
      trs.push(linhaTabela("SOBRAS", [`Sem linha (${sobras.length})`, "", "", "fotos que nenhuma linha pegou"], CORES.conferir, { pai: true, aberta, dado: ["sobras"] }));
      if (aberta) sobras.forEach((c, n) => {
        itens.set(`S${n}`, ["sobra", c]);
        trs.push(linhaTabela(`S${n}`, [basename(c), "", "", basename(dirname(c))], CORES.foto, { nivel: 1, dado: ["sobra", c] }));
      });
    }
    const topo = rolagem.scrollTop;
    corpo.replaceChildren(...trs);
    rolagem.scrollTop = topo;
    const avisos = extras.avisos || [];
    lblAvisos.style.display = avisos.length ? "" : "none";
    lblAvisos.textContent = avisos.join("\n");
    btAprovar.disabled = !linhas.some((l) => l.estado === "conferir" && !l.aprovada);
    const partes = [];
    if (linhas.length) {
      partes.push(`${ok} linha(s) prontas  ·  ${plano.length} foto(s) para renomear`);
      if (conferir) partes.push(`⚠ ${conferir} para conferir`);
      if (problemas) partes.push(`✕ ${problemas} com problema`);
      if (sobras.length) partes.push(`${sobras.length} foto(s) sem linha`);
    }
    status.textContent = partes.join("   ·   ");
    mostrarDetalhe();
  }

  function mostrarDetalhe() {
    const dado = selecionado ? itens.get(selecionado) : null;
    let texto;
    if (!dado) texto = "Clique numa linha ou foto da prévia para ver os detalhes.  Duplo clique numa linha ⚠ Conferir aprova a linha (depois de conferir as fotos); duplo clique numa foto abre a foto.";
    else if (dado[0] === "linha") {
      const item = dado[1];
      texto = `Linha ${item.linha}:  ${item.ref}  →  ${item.id || "(sem ID)"}   ·   ${item.situacao}`;
      if (item.notas.length) texto += "\n" + item.notas.map((n) => "• " + n).join("\n");
      if (item.estado === "conferir") texto += item.aprovada ? "\nAprovada por você: entra na renomeação (duplo clique para desaprovar)." : "\nConfira as fotos e dê duplo clique nesta linha para aprovar.";
    } else if (dado[0] === "foto") {
      const [, , c, novo, nota] = dado;
      texto = `${basename(c)}  →  ${novo}\nPasta: ${dirname(c)}` + (nota ? `\n${nota}` : "");
    } else if (dado[0] === "fora") {
      const [, , c, motivo] = dado;
      texto = `${basename(c)}  (fica como está)\nPasta: ${dirname(c)}\n${motivo}`;
    } else if (dado[0] === "sobras") texto = `${dado[1].length} foto(s) das pastas não ficaram com nenhuma linha: nenhuma referência nem ID colado aparece no nome delas. Elas não são mexidas.`;
    else texto = `${basename(dado[1])}\nPasta: ${dirname(dado[1])}\nNenhuma linha pegou esta foto.`;
    lblDetalhe.textContent = texto;
  }

  async function duploClique(dado) {
    if (!dado) return;
    if (dado[0] === "linha") {
      const item = dado[1];
      if (item.estado !== "conferir") return;
      const chave = chave_de_aprovacao(item);
      if (aprovadas.has(chave)) aprovadas.delete(chave); else aprovadas.add(chave);
      await atualizar(true);
      return;
    }
    const c = dado[0] === "sobra" ? dado[1] : dado[2];
    const a = c && arquivos.get(c);
    if (a) window.open(URL.createObjectURL(a.arquivo), "_blank");
  }

  async function aprovarTodas() {
    const pendentes = linhas.filter((l) => l.estado === "conferir" && !l.aprovada);
    if (!pendentes.length) return;
    if (!await perguntar(`Aprovar as ${pendentes.length} linha(s) ⚠ Conferir?\n\nElas entram na renomeação COM as fotos em dúvida. Faça isso só depois de conferir na prévia.`)) return;
    for (const l of pendentes) aprovadas.add(chave_de_aprovacao(l));
    await atualizar(true);
  }

  // ---------------- renomear ----------------
  async function renomear() {
    if (!podeGravarEmPasta) { info("Para renomear as fotos nas pastas, use o Chrome ou o Edge (este navegador não grava em pastas)."); return; }
    listagem = null;
    if (!await atualizar(false)) return;
    if (!plano.length) { info("Nenhuma foto para renomear (veja a coluna Situação da prévia)."); return; }
    const problemas = linhas.filter((l) => (l.ref || l.id) && !l.ok && l.estado !== "conferir").length;
    const conferir = linhas.filter((l) => l.estado === "conferir" && !l.ok).length;
    let texto;
    if (destino) {
      for (const [c] of plano) {
        if (await destino.handle.isSameEntry(arquivos.get(c).dir)) {
          aviso("\"Salvar em\" não pode ser a pasta onde as fotos estão. Deixe vazio para renomear no lugar, ou escolha outra pasta.");
          return;
        }
      }
      texto = `COPIAR ${plano.length} foto(s) já com o ID para:\n${destino.nome}\n\nAs fotos originais não mudam.`;
    } else {
      texto = `Renomear ${plano.length} foto(s) dentro das pastas:\n${escolhidas().map((p) => p.nome).join("\n")}\n\nO número de cada foto é mantido, com 2 dígitos (_01, _02…).`;
    }
    if (conferir) texto += `\n\n⚠ ${conferir} linha(s) para conferir ficam de fora (aprove na prévia com duplo clique, ou em "Aprovar todas ⚠").`;
    if (problemas) texto += `\n\n✕ ${problemas} linha(s) com problema ficam de fora (veja a prévia).`;
    if (!await perguntar(texto + "\n\nContinuar?")) return;
    for (const p of destino ? [destino] : escolhidas()) {
      if (!await pedirEscrita(p)) { aviso(`Sem permissão para gravar na pasta "${p.nome}".`); return; }
    }
    status.textContent = destino ? "Copiando…" : "Renomeando…";
    let feitos, avisos, acao;
    if (destino) { [feitos, avisos] = await copiarPlano(); acao = "copiada(s)"; }
    else { [feitos, avisos] = await renomearNoLugar(); acao = "renomeada(s)"; }
    btDesfazer.disabled = !desfazer;
    mostrarAviso(`✓ ${feitos} foto(s) ${acao}`);
    if (avisos.length) aviso(`${feitos} foto(s) ${acao}, com avisos:\n\n` + avisos.slice(0, 15).join("\n") + (avisos.length > 15 ? "\n…" : ""));
    listagem = null;
    await atualizar(true);
  }

  /** Igual ao renomear_plano_no_lugar: duas etapas (nome temporário e depois o final). */
  async function renomearNoLugar() {
    const avisos = [];
    const alvos = new Map();
    const proprios = new Set(plano.map(([c]) => arquivos.get(c).chaveDir + arquivos.get(c).nome.toLowerCase()));
    const validos = [];
    for (const [c, novo] of plano) {
      const a = arquivos.get(c);
      const chave = a.chaveDir + novo.toLowerCase();
      if (alvos.has(chave)) { avisos.push(`"${a.nome}" viraria "${novo}", que já vai ser usado por "${basename(alvos.get(chave))}". Ficou como estava.`); continue; }
      if (await existe(a.dir, novo) && !proprios.has(chave)) { avisos.push(`Já existe "${novo}" na pasta. "${a.nome}" ficou como estava.`); continue; }
      alvos.set(chave, c);
      if (a.nome !== novo) validos.push([a, novo]);
    }
    const temporarios = [];
    for (let n = 0; n < validos.length; n++) {
      const [a, novo] = validos[n];
      const temp = `~westsup_id_${quatro(n)}_${a.nome}`;
      try { await moverArquivo(a.dir, a.nome, temp); temporarios.push([temp, a, novo]); }
      catch (e) { avisos.push(`Não consegui renomear "${a.nome}": ${e.message || e}`); }
    }
    let feitos = 0;
    const volta = [];
    for (const [temp, a, novo] of temporarios) {
      try { await moverArquivo(a.dir, temp, novo); feitos++; volta.push([a.dir, novo, a.nome]); }
      catch (e) {
        try { await moverArquivo(a.dir, temp, a.nome); } catch { /* fica com o nome temporário */ }
        avisos.push(`Não consegui renomear "${a.nome}" para "${novo}": ${e.message || e}`);
      }
    }
    if (volta.length) desfazer = ["renomeio", volta];
    return [feitos, avisos];
  }

  /** Igual ao copiar_plano_para: o que já existia no destino vai para _versoes_anteriores\<data e hora>. */
  async function copiarPlano() {
    const avisos = [], criados = [], movidos = [];
    let guarda = null;
    const usados = new Set();
    let feitos = 0;
    for (const [c, novo] of plano) {
      const a = arquivos.get(c);
      if (usados.has(novo.toLowerCase())) { avisos.push(`"${a.nome}" viraria "${novo}", que já foi gerado por outra foto (pastas diferentes). Pulada.`); continue; }
      usados.add(novo.toLowerCase());
      if (await existe(destino.handle, novo)) {
        try {
          if (!guarda) guarda = await (await destino.handle.getDirectoryHandle(PASTA_VERSOES_ANTERIORES, { create: true })).getDirectoryHandle(selo(), { create: true });
          await moverArquivo(destino.handle, novo, novo, guarda);
          movidos.push([guarda, novo]);
        } catch (e) { avisos.push(`"${novo}" já existe no destino e não consegui tirar o antigo: ${e.message || e}`); continue; }
      }
      try {
        const h = await destino.handle.getFileHandle(novo, { create: true });
        const w = await h.createWritable();
        await w.write(a.arquivo);
        await w.close();
        criados.push(novo);
        feitos++;
      } catch (e) { avisos.push(`Não consegui copiar "${a.nome}": ${e.message || e}`); }
    }
    if (criados.length || movidos.length) desfazer = ["copia", destino.handle, criados, movidos, guarda];
    return [feitos, avisos];
  }

  async function desfazerUltima() {
    if (!desfazer) return;
    let feitos = 0;
    const avisos = [];
    let mensagem;
    if (desfazer[0] === "copia") {
      const [, dir, criados, movidos, guarda] = desfazer;
      if (!await perguntar(`Apagar as ${criados.length} cópia(s) feitas na última vez?\n\n(As fotos originais não são mexidas.)`)) return;
      for (const n of criados) {
        try { if (await existe(dir, n)) { await dir.removeEntry(n); feitos++; } } catch (e) { avisos.push(`"${n}": ${e.message || e}`); }
      }
      for (const [g, n] of movidos) {
        try { if (await existe(g, n) && !await existe(dir, n)) await moverArquivo(g, n, n, dir); } catch (e) { avisos.push(`"${n}": ${e.message || e}`); }
      }
      if (guarda) {
        // só apaga as pastas de guarda se ficaram vazias
        try {
          const vers = await dir.getDirectoryHandle(PASTA_VERSOES_ANTERIORES);
          let vazia = true; for await (const _ of guarda.keys()) { vazia = false; break; }
          if (vazia) { await vers.removeEntry(guarda.name); let v2 = true; for await (const _ of vers.keys()) { v2 = false; break; } if (v2) await dir.removeEntry(PASTA_VERSOES_ANTERIORES); }
        } catch { /* fica */ }
      }
      mensagem = `✓ ${feitos} cópia(s) apagada(s)`;
    } else {
      const [, volta] = desfazer;
      if (!await perguntar(`Voltar os ${volta.length} nomes originais?`)) return;
      const temporarios = [];
      for (let n = 0; n < volta.length; n++) {
        const [dir, final, original] = volta[n];
        const temp = `~westsup_volta_${quatro(n)}_${final}`;
        try { await moverArquivo(dir, final, temp); temporarios.push([dir, temp, final, original]); }
        catch (e) { avisos.push(`"${final}": ${e.message || e}`); }
      }
      for (const [dir, temp, final, original] of temporarios) {
        if (await existe(dir, original)) {
          await moverArquivo(dir, temp, final);
          avisos.push(`"${original}" já existe de novo; "${final}" ficou como está.`);
          continue;
        }
        try { await moverArquivo(dir, temp, original); feitos++; } catch (e) { avisos.push(`"${final}": ${e.message || e}`); }
      }
      mensagem = `✓ ${feitos} nome(s) original(is) de volta`;
    }
    desfazer = null;
    btDesfazer.disabled = true;
    mostrarAviso(mensagem);
    if (avisos.length) aviso(avisos.slice(0, 15).join("\n"));
    listagem = null;
    await atualizar(true);
  }

  preencher();
  return raiz;
}
