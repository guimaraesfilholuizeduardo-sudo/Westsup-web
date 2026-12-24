// Aba 11 - Separando por Final: a tela (equivalente a abas/aba_11_separando_por_final/interface.py).
// Pastas, "Salvar em" (opcional), final do nome (_01, _02...), prévia com filtro e a cópia e/ou o ZIP.
// As fotos das pastas não mudam: as escolhidas são COPIADAS para o destino (nunca sobrescreve) e/ou vão num ZIP.
import { el, botao, grupo } from "../../ui/dom.js";
import { info, aviso, perguntar, mostrarAviso } from "../../ui/dialogos.js";
import { pastasDeFotos } from "../../ui/pastas_de_fotos.js";
import { escolherPasta, pedirEscrita, podeGravarEmPasta } from "../../nucleo/arquivos.js";
import { copiarArquivo } from "../../nucleo/operacoes.js";
import { criarZip, baixar, nomeDoZip } from "../../nucleo/zip.js";
import { LeitorDeFotos, resumoDoArquivo } from "../../nucleo/leitor_de_fotos.js";
import { basename } from "../../nucleo/ligacao_de_nomes.js";
import { ler_finais, planejar_por_final, copiar_para_destino_por_final, TITULO_ZIP_POR_FINAL } from "./logica.js";

const LINHAS_DE_UMA_VEZ = 1500;     // a tabela mostra até aqui; o resto aparece com um clique

export function montar({ nome, fechar }) {
  let itens = [], resumo = [], avisos = [];
  let agendado = null, geracao = 0, ultima = null;
  let listagem = null, rodando = false, ultimoZip = null, destino = null, mostrarTudo = false;
  const leitor = new LeitorDeFotos();

  // ---------------- pastas e destino ----------------
  const pastas = pastasDeFotos("westsup-final", () => { listagem = null; agendar(100); });
  const subpastas = el("input", { type: "checkbox", onchange: () => { listagem = null; agendar(100); } });
  const zip = el("input", { type: "checkbox", onchange: () => atualizarBotao() });
  const campoDestino = el("input", { type: "text", readOnly: true, style: { flex: "1" }, placeholder: "(vazio = as fotos saem só num ZIP)", "aria-label": "Salvar em" });
  const definirDestino = (p) => { destino = p; campoDestino.value = p ? p.nome : ""; atualizarBotao(); };
  const quadro = grupo("Pastas das fotos (de 1 a 4)", pastas.raiz,
    el("div.linha", { style: { marginTop: "6px", gap: "18px" } }, el("label.check", {}, subpastas, "Incluir subpastas"),
      el("label.check", {}, zip, "Baixar também como ZIP"),
      el("span.sub", { style: { marginLeft: "auto" } }, "As fotos das pastas não mudam: as escolhidas são COPIADAS.")),
    el("div.linha", { style: { marginTop: "8px", paddingTop: "8px", borderTop: "1px solid var(--borda)" } }, "Salvar em:", campoDestino,
      botao("Selecionar…", async () => {
        if (!podeGravarEmPasta) { info("Este navegador não grava em pastas. Use o Chrome ou o Edge, ou deixe vazio para baixar as fotos num ZIP."); return; }
        try { const p = await escolherPasta({ gravar: true, id: "westsup-final-destino" }); if (p) definirDestino(p); }
        catch (e) { aviso(`Não consegui abrir a pasta:\n${e.message || e}`); }
      }, "mini"),
      botao("Limpar", () => definirDestino(null), "mini")),
    el("div.sub", { style: { marginTop: "4px" } }, "Destino final (opcional). Vazio = as fotos saem só num ZIP baixado pelo navegador."));

  // ---------------- final do nome ----------------
  const final = el("input", { type: "text", value: "_01", style: { width: "220px", fontSize: "16px", fontWeight: "700" }, "aria-label": "Termina com",
    oninput: () => agendar(400), onkeydown: (e) => { if (e.key === "Enter") { listagem = null; atualizar(false); } } });
  const flexivel = el("input", { type: "checkbox", onchange: () => agendar(100) });
  const lblResumo = el("b", { style: { marginLeft: "auto" } });
  const lblAvisos = el("div", { style: { color: "var(--alerta)", fontWeight: "700", fontSize: "12px", display: "none", marginTop: "4px", whiteSpace: "pre-line" } });
  const quadroFinal = grupo("Final do nome da foto",
    el("div.linha", {}, "Termina com:", final, el("label.check", {}, flexivel, "Aceitar _1 e _001 como _01"), lblResumo),
    el("div.sub", { style: { marginTop: "4px" } }, "Vários finais: separe por vírgula (_01, _02). \"_01\" pega ABC123_01.jpg; nunca ABC_101 nem ABC_01_02. " +
      "Cópias \"(2)\" ficam de fora, com o motivo."), lblAvisos);
  quadroFinal.style.marginTop = "8px";

  // ---------------- prévia ----------------
  const filtro = el("select", { onchange: () => preencher() }, ["Todas", "Só as que vão", "Só as de fora"].map((t) => el("option", { value: t }, t)));
  const corpo = el("tbody");
  const rolagem = el("div.rolagem-tabela", { style: { minHeight: "220px", flex: "1 1 0" } }, el("table.tabela", {},
    el("thead", {}, el("tr", {}, ["Foto", "Final", "Pasta", "Situação"].map((c) => el("th", {}, c)))), corpo));

  // ---------------- rodapé ----------------
  const btSeparar = botao("", separar, "primario");
  const btDeNovo = botao("Baixar o ZIP de novo", () => baixar(ultimoZip.blob, ultimoZip.nome));
  btDeNovo.disabled = true;
  const progresso = el("progress", { max: 1, value: 0, style: { width: "160px", visibility: "hidden" } });
  const status = el("span.sub");
  const raiz = el("div.aba", {},
    el("div.topo-aba", {}, el("h2", {}, nome), botao("✕  Fechar aba", fechar)),
    quadro, quadroFinal,
    el("div.linha", { style: { margin: "8px 0 4px" } }, el("b", { style: { color: "var(--rotulo)", fontSize: "12px", marginRight: "auto" } }, "PRÉVIA (o que vai ser separado)"),
      botao("Atualizar prévia", () => { listagem = null; atualizar(false); }, "mini"), filtro),
    rolagem,
    el("div.barra", {}, btSeparar, btDeNovo, el("span.dir"), progresso, status));

  function escrever(texto, cor = "var(--suave)") { status.textContent = texto; status.style.color = cor; }

  /** O texto do botão principal diz o que vai acontecer (copiar, ZIP ou os dois). */
  function atualizarBotao() {
    btSeparar.textContent = destino ? (zip.checked ? "⤓  Copiar e baixar ZIP" : "⤓  Copiar para o destino") : "⤓  Baixar ZIP";
  }

  function agendar(espera) {
    clearTimeout(agendado);
    agendado = setTimeout(() => atualizar(true), espera);
  }

  /** Refaz a prévia. Se outra atualização começar no meio, vale o resultado dela. */
  function atualizar(silencioso = false) {
    clearTimeout(agendado);
    ultima = recalcular(silencioso, ++geracao);
    return ultima;
  }

  async function recalcular(silencioso, minha) {
    const escolhidas = pastas.escolhidas();
    const { finais, avisos: avisosFinais } = ler_finais(final.value);
    if (!escolhidas.length || !finais.length) {
      itens = []; resumo = []; avisos = avisosFinais;
      preencher();
      if (!silencioso) info("Escolha a pasta das fotos e digite o final (ex.: _01).");
      return false;
    }
    let plano;
    try {
      if (!listagem) { if (!rodando) escrever("Lendo as pastas…"); listagem = leitor.listar(escolhidas, subpastas.checked); }
      const fotos = await listagem;
      if (minha !== geracao) return ultima;
      plano = await planejar_por_final(fotos, finais, flexivel.checked, (c) => leitor.resumo(c));
    } catch (e) {
      if (minha !== geracao) return ultima;
      listagem = null;
      itens = []; resumo = []; avisos = avisosFinais;
      preencher();
      escrever("✕ Não consegui ler a pasta", "var(--erro)");
      if (!silencioso) aviso(`Não consegui ler a pasta:\n${e.message || e}`);
      return false;
    }
    if (minha !== geracao) return ultima;
    itens = plano.itens; resumo = plano.resumo; avisos = [...avisosFinais, ...plano.avisos];
    mostrarTudo = false;
    preencher();
    return true;
  }

  function preencher() {
    const visiveis = itens.filter((a) => (filtro.value === "Só as que vão" ? a.vai : filtro.value === "Só as de fora" ? !a.vai : true));
    const mostradas = mostrarTudo ? visiveis : visiveis.slice(0, LINHAS_DE_UMA_VEZ);
    const trs = mostradas.map((a) => el("tr", { style: { color: !a.vai ? "var(--erro)" : a.motivo ? "var(--alerta)" : "var(--ok)", cursor: "default" },
      title: a.caminho + "\n(duplo clique abre a foto)", ondblclick: () => leitor.abrir(a.caminho) },
    [a.nome, a.final, String(a.n_pasta + 1), a.vai ? a.motivo || "✓ vai" : "✕ de fora: " + a.motivo].map((c) => el("td", {}, c))));
    const linhaInteira = (conteudo) => el("tr", {}, el("td", { colSpan: 4, style: { color: "var(--suave)" } }, conteudo));
    if (mostradas.length < visiveis.length) {
      trs.push(linhaInteira(botao(`Mostrar as outras ${visiveis.length - mostradas.length} foto(s)`, () => { mostrarTudo = true; preencher(); }, "mini")));
    }
    if (!itens.length) trs.push(linhaInteira(pastas.escolhidas().length && resumo.length ? "Nenhuma foto das pastas termina com esse final." : "Escolha as pastas e digite o final do nome."));
    corpo.replaceChildren(...trs);
    const vao = itens.filter((a) => a.vai).length, fora = itens.length - vao;
    lblResumo.textContent = resumo.map(([f, q]) => `${f}: ${q}`).join("   ·   ");
    lblResumo.style.color = vao ? "var(--ok)" : "var(--erro)";
    lblAvisos.style.display = avisos.length ? "" : "none";
    lblAvisos.textContent = avisos.join("\n");
    if (!rodando) {
      const partes = itens.length ? [`${vao} foto(s) para separar`] : [];
      if (fora) partes.push(`${fora} de fora`);
      escrever(partes.join("   ·   "));
    }
  }

  // ---------------- separar ----------------
  async function separar() {
    if (rodando) return;
    rodando = true;
    btSeparar.disabled = true;
    let fim = null;
    try {
      listagem = null;        // confere as pastas como estão agora
      if (await atualizar(false)) fim = await executar(itens, destino);
    } catch (e) {
      await aviso(`Não consegui separar as fotos:\n${e.message || e}`);
    } finally {
      rodando = false;
      btSeparar.disabled = false;
      progresso.style.visibility = "hidden";
      preencher();
      if (fim) escrever(...fim);
    }
  }

  /** Copia para "Salvar em" (se houver) e/ou cria o ZIP. Devolve [texto, cor] do status final, ou null. */
  async function executar(lista, pastaDestino) {
    const vao = lista.filter((a) => a.vai);
    if (!vao.length) { await info("Nenhuma foto para separar (veja a prévia)."); return null; }
    const fazerZip = zip.checked || !pastaDestino;
    const arquivos = new Map(vao.map((a) => [a, leitor.arquivos.get(a.caminho)]));
    if (pastaDestino) {
      for (const p of pastas.escolhidas()) {
        if (await pastaDestino.mesmaPasta(p)) { await aviso("\"Salvar em\" é uma das pastas das fotos. Escolha outra pasta de destino."); return null; }
      }
    }
    const onde = [];
    if (pastaDestino) onde.push(`copiadas para:\n${pastaDestino.nome}`);
    if (fazerZip) onde.push("compactadas num ZIP baixado pelo navegador");
    if (!await perguntar(`${vao.length} foto(s) serão ${onde.join("\ne ")}.\n\nAs fotos das pastas não mudam. Continuar?`)) return null;
    progresso.max = vao.length;
    progresso.value = 0;
    progresso.style.visibility = "visible";

    let textoCopia = "", comErro = false;
    if (pastaDestino) {
      if (!await pedirEscrita(pastaDestino)) { await aviso(`Sem permissão para gravar na pasta "${pastaDestino.nome}".`); return null; }
      escrever(`Copiando ${vao.length} foto(s)…`);
      const dir = pastaDestino.handle;
      const r = await copiar_para_destino_por_final(lista, {
        // com "Incluir subpastas", o destino pode estar dentro de uma das pastas
        ehOrigem: async (a) => a.nome_saida.toLowerCase() === a.nome.toLowerCase() && dir.isSameEntry(arquivos.get(a).dir),
        async ler(nomeArquivo) {
          let h;
          try { h = await dir.getFileHandle(nomeArquivo); } catch (e) { if (e.name === "NotFoundError") return null; throw e; }
          const arquivo = await h.getFile();
          return { tamanho: arquivo.size, resumo: () => resumoDoArquivo(arquivo) };
        },
        gravar: (nomeArquivo, a) => copiarArquivo(arquivos.get(a).arquivo, dir, nomeArquivo),
      }, (c) => leitor.resumo(c), (n) => { progresso.value = n; });
      textoCopia = `✓ ${r.copiadas} foto(s) copiadas para o destino`;
      if (r.ja_estavam) textoCopia += ` · ${r.ja_estavam} já estavam lá (iguais, puladas)`;
      if (r.erros.length) textoCopia += ` · ✕ ${r.erros.length} com erro`;
      comErro = r.erros.length > 0;
      const partes = [];
      if (r.renomeadas.length) {
        partes.push(`${r.renomeadas.length} foto(s) ganharam "(2)" porque já havia no destino um arquivo DIFERENTE com o mesmo nome, por exemplo:\n` +
          r.renomeadas.slice(0, 5).map(([o, n]) => `  ${basename(o)} → ${n}`).join("\n"));
      }
      if (comErro) partes.push("Não consegui copiar:\n" + r.erros.slice(0, 5).map(([o, e]) => `  ${basename(o)}: ${e}`).join("\n"));
      if (partes.length) await aviso(partes.join("\n\n"));
    }
    if (!fazerZip) { mostrarAviso(textoCopia, 4); return [textoCopia, comErro ? "var(--erro)" : "var(--ok)"]; }

    escrever(`Criando o ZIP com ${vao.length} foto(s)…`);
    progresso.value = 0;
    try {
      const blob = await criarZip(vao.map((a) => ({ nome: a.nome_saida, dados: arquivos.get(a).arquivo })), (n) => { progresso.value = n; });
      ultimoZip = { blob, nome: nomeDoZip(TITULO_ZIP_POR_FINAL) };
      baixar(blob, ultimoZip.nome);
    } catch (e) {
      await aviso(`Não consegui criar o ZIP:\n${e.message || e}`);
      return [textoCopia || "✕ o ZIP não foi criado", "var(--erro)"];
    }
    btDeNovo.disabled = false;
    mostrarAviso(`✓ ZIP com ${vao.length} foto(s) baixado (pasta Downloads)`, 4);
    return [(textoCopia ? textoCopia + "   ·   " : "") + `✓ ZIP com ${vao.length} foto(s): ${ultimoZip.nome}`, comErro ? "var(--erro)" : "var(--ok)"];
  }

  atualizarBotao();
  preencher();
  return raiz;
}
