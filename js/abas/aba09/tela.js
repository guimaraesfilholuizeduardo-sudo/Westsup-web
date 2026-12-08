// Aba 09 - Engordando Imagens: a tela e a gravação dos arquivos prontos
// (equivalente a abas/aba_09_engordando_imagens/interface.py).
// Tudo acontece neste computador, no navegador: nenhuma imagem é enviada para a internet.
// Com "Salvar prontas em" (Chrome/Edge) as imagens são gravadas direto na pasta; sem ela, saem num ZIP baixado.
import { el, botao, grupo } from "../../ui/dom.js";
import { CaixaTexto } from "../../ui/caixa_texto.js";
import { info, aviso, perguntar, mostrarAviso } from "../../ui/dialogos.js";
import { escolherPasta, pedirEscrita, podeGravarEmPasta, Pasta } from "../../nucleo/arquivos.js";
import { criarZip, baixar, nomeDoZip } from "../../nucleo/zip.js";
import { ehImagem, compararNatural, PASTA_VERSOES_ANTERIORES } from "../../nucleo/fotos.js";
import {
  FORMATOS_SAIDA, FORMATO_PADRAO, MINIMO_PADRAO_KB, texto_kb, minimo_bytes, nome_de_saida, ler_info,
  situacao_inicial, texto_resumo, situacao_pronta,
} from "./logica.js";

const PASTAS_INICIAIS = 4;
const CORES = { abaixo: "var(--alerta)", acima: "var(--suave)", pronta: "var(--ok)", erro: "var(--erro)", pulada: "var(--suave)" };

/** Lê tamanho, formato e dimensões sem abrir a imagem inteira (só o começo do arquivo, se der). */
async function lerInfoArquivo(arquivo) {
  let dados = new Uint8Array(await arquivo.slice(0, 1 << 20).arrayBuffer());
  let r = ler_info(dados);
  if (r.erro && arquivo.size > dados.length) r = ler_info(new Uint8Array(await arquivo.arrayBuffer()));
  r.bytes = arquivo.size;
  return r;
}

const agoraSelo = () => {
  const d = new Date(), p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
};

export function montar({ nome, fechar }) {
  let itens = [];          // {nome, pasta, caminho, obter, pastaHandle, chave, info, situacao, tag}
  let selecionados = new Set();
  let ultimoClique = null;
  let rodando = false, zipando = false;
  let prontas = [];        // [{nome, dados: Blob}] da última vez (vão para o "Baixar ZIP")
  let destino = null;
  let linhasRelatorio = [];

  // ---------------- pastas ----------------
  const pastas = [];       // {pasta: Pasta|null, campo}
  const gradePastas = el("div", { style: { display: "grid", gridTemplateColumns: "auto 1fr auto auto auto 1fr auto auto", gap: "4px 6px", alignItems: "center" } });
  function novaPasta() {
    const n = pastas.length + 1;
    const campo = el("input", { type: "text", readOnly: true, placeholder: "nenhuma pasta escolhida" });
    const p = { pasta: null, campo };
    pastas.push(p);
    gradePastas.append(el("span", { style: { marginLeft: n % 2 === 0 ? "14px" : "0" } }, `Pasta ${n}:`), campo,
      botao("Selecionar…", async () => {
        const escolhida = await escolherPasta({ id: "westsup-engordar" });
        if (escolhida) { p.pasta = escolhida; campo.value = escolhida.nome; }
      }, "mini"),
      botao("Limpar", () => { p.pasta = null; campo.value = ""; }, "mini"));
  }
  for (let i = 0; i < PASTAS_INICIAIS; i++) novaPasta();

  const subpastas = el("input", { type: "checkbox" });
  const minimoKb = el("input", { type: "text", size: 7, value: String(MINIMO_PADRAO_KB), oninput: () => atualizarSituacoes() });
  const formato = el("select", { onchange: () => atualizarSituacoes() }, Object.keys(FORMATOS_SAIDA).map((f) => el("option", { value: f }, f)));
  formato.value = FORMATO_PADRAO;
  const campoDestino = el("input", { type: "text", readOnly: true, style: { flex: "1" },
    placeholder: podeGravarEmPasta ? "(opcional: vazio = ZIP baixado na pasta Downloads)" : "este navegador baixa um ZIP" });

  const quadroPastas = grupo("Pastas", gradePastas,
    el("div.linha", { style: { marginTop: "6px" } },
      botao("+ Mais uma pasta", novaPasta, "mini"),
      el("label.check", { style: { marginLeft: "12px" } }, subpastas, "Incluir subpastas"),
      el("span", { style: { marginLeft: "18px" } }, "Tamanho mínimo:"), minimoKb, el("span.sub", {}, "KB"),
      el("span", { style: { marginLeft: "18px" } }, "Salvar como:"), formato,
      el("span", { style: { marginLeft: "auto" } }), botao("Carregar imagens das pastas", carregarPastas, "primario")),
    el("hr", { style: { border: 0, borderTop: "1px solid var(--borda)", margin: "8px 0" } }),
    el("div.linha", {}, "Salvar prontas em:", campoDestino,
      botao("Selecionar…", async () => {
        if (!podeGravarEmPasta) { info("Este navegador não grava direto em pastas. As imagens prontas sairão num ZIP baixado.\nPara gravar direto na pasta, use o Chrome ou o Edge."); return; }
        const p = await escolherPasta({ gravar: true, id: "westsup-engordar-destino" });
        if (p) { destino = p; campoDestino.value = p.nome; }
      }, "mini"),
      botao("Limpar", () => { destino = null; campoDestino.value = ""; }, "mini")));

  // ---------------- campo de soltar / colar ----------------
  const zonaTexto = el("div", { style: { flex: "1", fontWeight: "700", padding: "4px 12px" } });
  const escolherArquivos = el("input", { type: "file", multiple: true, accept: "image/*,.jfif,.tif,.tiff,.heic,.avif", style: { display: "none" },
    onchange: () => { const fs = [...escolherArquivos.files]; escolherArquivos.value = ""; adicionar(soltos(fs)); } });
  const zona = el("div", { tabIndex: 0, style: { display: "flex", alignItems: "center", background: "var(--campo)", border: "2px solid var(--borda-forte)",
    borderRadius: "6px", marginTop: "8px", padding: "6px 8px", cursor: "pointer" } },
  zonaTexto,
  botao("Adicionar imagens…", () => escolherArquivos.click()),
  botao("Colar (Ctrl+V)", colarBotao),
  botao("Remover selecionadas", removerSelecionadas),
  botao("Limpar lista", limparLista), escolherArquivos);
  zona.querySelectorAll("button").forEach((b) => { b.style.marginLeft = "6px"; });
  zona.addEventListener("dragover", (e) => { e.preventDefault(); zona.style.borderColor = "var(--destaque)"; });
  zona.addEventListener("dragleave", () => { zona.style.borderColor = "var(--borda-forte)"; });
  zona.addEventListener("drop", soltou);

  function atualizarZona() {
    zonaTexto.textContent = (itens.length ? `🖼  ${itens.length} imagem(ns) na lista  ·  ` : "🖼  ") +
      "Arraste imagens ou pastas para cá (quantas quiser), ou Ctrl+C no Explorador e Ctrl+V aqui";
  }

  // ---------------- lista ----------------
  const resumo = el("div.sub", { style: { margin: "8px 0 4px" } });
  const corpo = el("tbody");
  const tabela = el("table.tabela", {}, el("thead", {}, el("tr", {},
    ["Imagem", "Pasta", "Formato", "Dimensões", "Tamanho atual", "Situação"].map((c, i) => el("th", { style: { textAlign: [2, 3].includes(i) ? "center" : i === 4 ? "right" : "left" } }, c)))), corpo);
  const rolagem = el("div.rolagem-tabela", { tabIndex: 0, style: { minHeight: "180px" } }, tabela);
  rolagem.addEventListener("keydown", (e) => { if (e.key === "Delete") removerSelecionadas(); });
  for (const alvo of [rolagem]) {
    alvo.addEventListener("dragover", (e) => e.preventDefault());
    alvo.addEventListener("drop", soltou);
  }

  // ---------------- rodapé ----------------
  const btEngordar = botao("Engordar imagens", engordar, "primario");
  const btZip = botao("Baixar ZIP", baixarZip);
  btZip.disabled = true;
  const progresso = el("progress", { max: 1, value: 0, style: { width: "180px" } });
  const status = el("span.sub");
  const relatorio = new CaixaTexto("RELATÓRIO", { altura: 3, contador: false, quebrar: true });
  relatorio.definir(["O que aparece na imagem não muda: só entram dados extras que os programas não desenham, " +
    "e cada imagem é conferida pixel a pixel antes de salvar. As originais não são alteradas."]);

  const raiz = el("div.aba", {},
    el("div.topo-aba", {}, el("h2", {}, nome), botao("✕  Fechar aba", fechar)),
    quadroPastas, zona, resumo, rolagem,
    el("div", { style: { marginTop: "8px" } }, relatorio.raiz),
    el("div.barra", {}, btEngordar, btZip, el("span.dir"), progresso, status));
  rolagem.style.flex = "1";

  // Ctrl+V com a aba aberta: arquivos copiados no Explorador
  function aoColar(e) {
    if (!raiz.isConnected || !raiz.offsetParent) return;
    if (["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;
    const fs = [...(e.clipboardData?.files || [])];
    if (!fs.length) return;
    e.preventDefault();
    const imagens = soltos(fs);
    if (!imagens.length) { info("Não há imagens copiadas.\n\nNo Explorador de arquivos, selecione as imagens, aperte Ctrl+C e depois Ctrl+V aqui."); return; }
    adicionar(imagens);
  }
  document.addEventListener("paste", aoColar);

  // ---------------- entrada de imagens ----------------
  function soltos(arquivos) {
    return arquivos.filter((f) => ehImagem(f.name)).map((f) => ({ nome: f.name, pasta: "", caminho: f.name, obter: async () => f, arquivo: f }));
  }

  async function daPasta(pasta, comSub) {
    const lista = (await pasta.listar({ subpastas: comSub })).filter((a) => ehImagem(a.nome));
    // como o programa: dentro de cada pasta, ordem "natural" dos nomes
    const porPasta = new Map();
    for (const a of lista) {
      const dir = a.caminho.slice(0, a.caminho.length - a.nome.length);
      if (!porPasta.has(dir)) porPasta.set(dir, []);
      porPasta.get(dir).push(a);
    }
    const saida = [];
    for (const [dir, arqs] of porPasta) {
      arqs.sort((x, y) => compararNatural(x.nome, y.nome));
      const nomePasta = dir.split("/").filter(Boolean).pop() || "";
      for (const a of arqs) saida.push({ nome: a.nome, pasta: nomePasta, caminho: a.caminho, obter: a.obter, pastaHandle: a.pastaHandle || null });
    }
    return saida;
  }

  async function carregarPastas() {
    const escolhidas = pastas.filter((p) => p.pasta).map((p) => p.pasta);
    if (!escolhidas.length) { aviso("Selecione pelo menos uma pasta de imagens (ou arraste / cole as imagens no campo de baixo)."); return; }
    const imagens = [];
    for (const p of escolhidas) imagens.push(...await daPasta(p, subpastas.checked));
    if (!imagens.length) { info("Nenhuma imagem nessas pastas."); return; }
    adicionar(imagens);
  }

  async function soltou(e) {
    e.preventDefault();
    zona.style.borderColor = "var(--borda-forte)";
    const imagens = [];
    const itensDT = [...(e.dataTransfer?.items || [])].filter((i) => i.kind === "file");
    if (itensDT.length && itensDT[0].getAsFileSystemHandle) {
      const handles = await Promise.all(itensDT.map((i) => i.getAsFileSystemHandle()));
      for (const h of handles) {
        if (!h) continue;
        if (h.kind === "directory") imagens.push(...await daPasta(new Pasta({ handle: h, nome: h.name }), subpastas.checked));
        else if (ehImagem(h.name)) { const f = await h.getFile(); imagens.push(...soltos([f])); }
      }
    } else imagens.push(...soltos([...(e.dataTransfer?.files || [])]));
    if (!imagens.length) { mostrarAviso("⚠ Nenhuma imagem no que foi solto"); return; }
    adicionar(imagens);
  }

  async function colarBotao() {
    // o botão só consegue ler imagens copiadas como imagem (print, "copiar imagem"); arquivos do Explorador vêm pelo Ctrl+V
    try {
      const conteudo = await navigator.clipboard.read();
      const fs = [];
      let n = 0;
      for (const item of conteudo) {
        const tipo = item.types.find((t) => t.startsWith("image/"));
        if (tipo) fs.push(new File([await item.getType(tipo)], `colada_${++n}.${tipo.split("/")[1]}`, { type: tipo }));
      }
      if (fs.length) { adicionar(soltos(fs)); return; }
    } catch { /* sem permissão: cai na explicação */ }
    info("Para colar arquivos: no Explorador de arquivos, selecione as imagens, aperte Ctrl+C, clique aqui na lista e aperte Ctrl+V.");
  }

  async function adicionar(imagens) {
    if (rodando) { mostrarAviso("Espere terminar de engordar as imagens"); return; }
    const ja = new Set(itens.map((i) => i.chave));
    let novas = 0;
    status.textContent = "Lendo as imagens…";
    for (const im of imagens) {
      const arquivo = im.arquivo || await im.obter();
      const chave = `${im.caminho.toLowerCase()}|${arquivo.size}|${arquivo.lastModified}`;
      if (ja.has(chave)) continue;
      ja.add(chave);
      itens.push({ ...im, chave, info: await lerInfoArquivo(arquivo) });
      novas++;
    }
    status.textContent = "";
    redesenhar();
    mostrarAviso(novas ? `✓ ${novas} imagem(ns) adicionada(s)` : "Essas imagens já estão na lista");
  }

  function removerSelecionadas() {
    if (rodando || !selecionados.size) return;
    itens = itens.filter((_, i) => !selecionados.has(i));
    selecionados = new Set();
    redesenhar();
  }

  function limparLista() {
    if (rodando) return;
    itens = []; selecionados = new Set();
    relatorio.limpar(); status.textContent = ""; progresso.value = 0;
    redesenhar();
  }

  // ---------------- desenho da lista ----------------
  function linha(item, i) {
    const inf = item.info || {};
    const tr = el("tr", { style: { cursor: "default", color: CORES[item.tag] || "", background: selecionados.has(i) ? "var(--selecao)" : "" },
      onclick: (e) => clicar(e, i) },
    el("td", {}, item.nome), el("td", {}, item.pasta),
    el("td", { style: { textAlign: "center" } }, (inf.formato || "").replace("JPEG", "JPG")),
    el("td", { style: { textAlign: "center" } }, inf.largura ? `${inf.largura} x ${inf.altura}` : ""),
    el("td", { style: { textAlign: "right" } }, texto_kb(inf.bytes || 0)),
    el("td", {}, item.situacao));
    item.tr = tr;
    return tr;
  }
  function clicar(e, i) {
    if (e.shiftKey && ultimoClique !== null) {
      const [a, b] = [Math.min(ultimoClique, i), Math.max(ultimoClique, i)];
      if (!e.ctrlKey) selecionados = new Set();
      for (let k = a; k <= b; k++) selecionados.add(k);
    } else if (e.ctrlKey || e.metaKey) {
      if (selecionados.has(i)) selecionados.delete(i); else selecionados.add(i);
      ultimoClique = i;
    } else { selecionados = new Set([i]); ultimoClique = i; }
    itens.forEach((it, k) => { if (it.tr) it.tr.style.background = selecionados.has(k) ? "var(--selecao)" : ""; });
    rolagem.focus();
  }
  function redesenhar() {
    const minimo = minimo_bytes(minimoKb.value);
    for (const it of itens) [it.situacao, it.tag] = situacao_inicial(it.info, minimo);
    corpo.replaceChildren(...itens.map(linha));
    atualizarZona();
    atualizarResumo();
  }
  function marcar(i, texto, tag) {
    const it = itens[i];
    it.situacao = texto; it.tag = tag;
    if (it.tr) { it.tr.lastChild.textContent = texto; it.tr.style.color = CORES[tag] || ""; }
  }
  function atualizarSituacoes() {
    if (rodando) return;
    const minimo = minimo_bytes(minimoKb.value);
    itens.forEach((it, i) => { const [t, tag] = situacao_inicial(it.info, minimo); marcar(i, t, tag); });
    atualizarResumo();
  }
  function atualizarResumo() {
    resumo.textContent = texto_resumo(itens.map((i) => i.info?.bytes || 0), minimo_bytes(minimoKb.value));
  }

  // ---------------- engordar ----------------
  async function engordar() {
    if (rodando) return;
    if (!itens.length) { info("Ponha imagens na lista primeiro (pastas, arrastar ou colar)."); return; }
    if (zipando) { info("Espere terminar o ZIP que está sendo criado."); return; }
    const soZip = !destino;
    const minimo = minimo_bytes(minimoKb.value);
    if (minimo === null) { aviso("Digite o tamanho mínimo em KB, só com números (ex.: 200)."); return; }
    const fmt = formato.value || FORMATO_PADRAO;

    const plano = [], pulados = [];
    const usados = new Map();
    for (let n = 0; n < itens.length; n++) {
      const it = itens[n];
      const saida = nome_de_saida(it.nome, fmt);
      const chave = saida.toLowerCase();
      const mesmaPasta = !soZip && it.pastaHandle && destino.handle && await destino.handle.isSameEntry(it.pastaHandle);
      if (mesmaPasta && chave === it.nome.toLowerCase()) pulados.push([n, "pulada: o arquivo pronto seria a própria original (escolha outra pasta)"]);
      else if (usados.has(chave)) pulados.push([n, `pulada: mesmo nome final de "${itens[usados.get(chave)].nome}"`]);
      else { usados.set(chave, n); plano.push([n, it, saida]); }
    }
    if (!plano.length) {
      for (const [n, t] of pulados) marcar(n, "✕ " + t, "pulada");
      aviso("Nenhuma imagem pode ser salva nessa pasta (veja a coluna Situação).");
      return;
    }
    const onde = soZip ? "num ZIP baixado na pasta Downloads" : `em:\n${destino.nome}`;
    if (!await perguntar(`${plano.length} imagem(ns) serão salvas em ${fmt} com pelo menos ${texto_kb(minimo)} ${onde}\n\nAs originais não são alteradas. Continuar?`)) return;
    if (!soZip && !await pedirEscrita(destino)) { aviso("Sem permissão para gravar na pasta \"Salvar em\"."); return; }

    prontas = [];
    btZip.disabled = true;
    for (const [n, t] of pulados) marcar(n, "✕ " + t, "pulada");
    for (const [n] of plano) marcar(n, "na fila…", "acima");
    rodando = true;
    btEngordar.disabled = true;
    progresso.max = plano.length; progresso.value = 0;
    status.className = "sub"; status.textContent = `Engordando… 0/${plano.length}`;
    const r = { prontas: 0, engordadas: 0, convertidas: 0, guardadas: 0, erros: [], avisos: pulados.map(([, t]) => t), pastaAntigas: null, total: plano.length };
    const { preparar_imagem } = await import("./imagens.js");
    const selo = agoraSelo();
    let antigas = null;
    for (const [n, it, saida] of plano) {
      try {
        const original = new Uint8Array(await (await it.obter()).arrayBuffer());
        const pronto = await preparar_imagem(original, fmt, minimo);
        const blob = new Blob([pronto.dados]);
        if (!soZip) {
          if (await destino.existe(saida)) {
            // o arquivo que já estava no destino não é apagado: vai para _versoes_anteriores
            if (!antigas) antigas = await (await destino.subpasta(PASTA_VERSOES_ANTERIORES)).subpasta(selo);
            const velho = await (await destino.handle.getFileHandle(saida)).getFile();
            await antigas.gravar(saida, velho);
            r.guardadas++;
            r.pastaAntigas = `${destino.nome}\\${PASTA_VERSOES_ANTERIORES}\\${selo}`;
          }
          await destino.gravar(saida, blob);
        }
        prontas.push({ nome: saida, dados: blob });
        r.prontas++;
        r.engordadas += pronto.engordou ? 1 : 0;
        r.convertidas += pronto.convertida ? 1 : 0;
        for (const a of pronto.avisos) r.avisos.push(`"${it.nome}": ${a}`);
        marcar(n, situacao_pronta(pronto), "pronta");
      } catch (e) {
        let msg = String(e?.message || e || "Erro").replace(/^\w+Error: /, "");
        if (/^(UnidentifiedImageError|OSError)$/.test(msg)) msg = `não abre como imagem (${msg})`;
        r.erros.push(`"${it.nome}": ${msg}`);
        marcar(n, "✕ erro: " + msg, "erro");
      }
      const feitas = r.prontas + r.erros.length;
      progresso.value = feitas;
      status.textContent = `Engordando… ${feitas}/${r.total}`;
    }
    terminar(r, soZip);
  }

  function terminar(r, soZip) {
    rodando = false;
    btEngordar.disabled = false;
    const primeira = soZip ? `✓ ${r.prontas} de ${r.total} imagem(ns) prontas (vão num ZIP para Downloads)`
      : `✓ ${r.prontas} de ${r.total} imagem(ns) salvas em ${destino.nome}`;
    const linhas = [primeira,
      `• ${r.engordadas} engordada(s) até o mínimo; ${r.prontas - r.engordadas} já tinham o mínimo; ${r.convertidas} convertida(s) de formato.`];
    if (r.guardadas) linhas.push(`• ${r.guardadas} arquivo(s) que já estavam lá foram guardados em ${r.pastaAntigas}`);
    if (r.erros.length) { linhas.push(`• ${r.erros.length} erro(s):`); for (const e of r.erros) linhas.push("   - " + e); }
    if (r.avisos.length) { linhas.push(`• ${r.avisos.length} aviso(s):`); for (const a of r.avisos) linhas.push("   - " + a); }
    relatorio.definir(linhas);
    linhasRelatorio = linhas;
    status.className = r.erros.length ? "erro" : r.avisos.length ? "alerta" : "ok";
    status.textContent = `${r.prontas} pronta(s), ${r.erros.length} erro(s)`;
    if (prontas.length) btZip.disabled = false;
    if (soZip && prontas.length) baixarZip();
    else mostrarAviso(`✓ ${r.prontas} imagem(ns) prontas`);
  }

  async function baixarZip() {
    if (zipando || rodando) return;
    if (!prontas.length) { info("Engorde as imagens primeiro; o ZIP leva as imagens da última vez."); return; }
    zipando = true;
    btZip.disabled = true; btEngordar.disabled = true;
    status.className = "sub"; status.textContent = `Criando o ZIP com ${prontas.length} imagem(ns)…`;
    try {
      const nomeZip = nomeDoZip("Engordando Imagens");
      baixar(await criarZip(prontas), nomeZip);
      status.className = "ok"; status.textContent = `✓ ZIP baixado: ${nomeZip}`;
      const linhas = [...linhasRelatorio];
      linhas.splice(1, 0, `• ZIP com ${prontas.length} imagem(ns) baixado: ${nomeZip} (pasta Downloads)`);
      relatorio.definir(linhas);
      mostrarAviso(`✓ ZIP com ${prontas.length} imagem(ns) baixado`);
    } catch (e) {
      status.className = "erro"; status.textContent = "✕ o ZIP não foi criado";
      aviso(`Não consegui criar o ZIP:\n${e.message || e}`);
    } finally {
      zipando = false; btZip.disabled = false; btEngordar.disabled = false;
    }
  }

  redesenhar();
  return raiz;
}
