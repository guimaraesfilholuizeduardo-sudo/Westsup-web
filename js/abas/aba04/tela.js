// Aba 04 - Renomear Imagens: a tela e a cópia dos arquivos
// (equivalente a abas/aba_04_renomear_imagens/interface.py).
// No Chrome/Edge as fotos renomeadas são gravadas direto na pasta de destino escolhida.
// Nos outros navegadores (ou sem pasta de destino) elas saem num ZIP baixado.
import { el, botao, grupo } from "../../ui/dom.js";
import { CaixaTexto, GrupoRolagem } from "../../ui/caixa_texto.js";
import { info, aviso, perguntar } from "../../ui/dialogos.js";
import { limpar_linhas } from "../../nucleo/texto.js";
import { escolherPasta, pedirEscrita, podeGravarEmPasta } from "../../nucleo/arquivos.js";
import { criarZip, baixar, nomeDoZip } from "../../nucleo/zip.js";
import { montar_plano, MAX_LINHAS_IMAGENS } from "./logica.js";

export function montar({ nome, fechar }) {
  let origem = null, destino = null;
  const lblOrigem = el("input", { type: "text", readOnly: true, placeholder: "nenhuma pasta escolhida", style: { flex: "1" } });
  const lblDestino = el("input", { type: "text", readOnly: true, style: { flex: "1" },
    placeholder: podeGravarEmPasta ? "nenhuma pasta escolhida (vazio = baixar ZIP)" : "este navegador baixa um ZIP" });

  async function escolherOrigem() {
    const p = await escolherPasta({ id: "westsup-origem" });
    if (p) { origem = p; lblOrigem.value = p.nome; }
  }
  async function escolherDestino() {
    if (!podeGravarEmPasta) { info("Este navegador não grava direto em pastas. As imagens renomeadas sairão num ZIP baixado.\nPara gravar direto na pasta, use o Chrome ou o Edge."); return; }
    const p = await escolherPasta({ gravar: true, id: "westsup-destino" });
    if (p) { destino = p; lblDestino.value = p.nome; }
  }

  const refs = new CaixaTexto("REFERÊNCIA ATUAL (como estão nomeadas)", { altura: 5, limite: MAX_LINHAS_IMAGENS });
  const novos = new CaixaTexto("NOVO NOME (como devem ficar)", { altura: 5, limite: MAX_LINHAS_IMAGENS });
  const g = new GrupoRolagem(); g.adicionar(refs); g.adicionar(novos);
  refs.raiz.style.flex = novos.raiz.style.flex = "1";
  const relatorio = new CaixaTexto("RELATÓRIO", { altura: 5, contador: false, quebrar: true });
  const status = el("span.sub.dir");

  function mostrarRelatorio(copiadas, jaExistiam, avisos) {
    const linhas = [`✓ ${copiadas} imagem(ns) renomeada(s) e copiada(s) para o destino.`];
    if (jaExistiam) linhas.push(`• ${jaExistiam} já existiam no destino e foram mantidas.`);
    if (avisos.length) {
      linhas.push(`• ${avisos.length} aviso(s):`);
      for (const a of avisos) linhas.push("   - " + a);
    }
    relatorio.definir(linhas);
    status.className = "dir " + (copiadas && !avisos.length ? "ok" : avisos.length ? "alerta" : "sub");
    status.textContent = `${copiadas} copiada(s), ${avisos.length} aviso(s)`;
  }

  async function renomear() {
    if (!origem) { aviso("Selecione a pasta das imagens atuais (origem)."); return; }
    if (destino && await origem.mesmaPasta(destino)) { aviso("A pasta de destino precisa ser diferente da pasta de origem."); return; }
    const r = limpar_linhas(refs.obter()), n = limpar_linhas(novos.obter());
    if (!r.length) { info("Cole as referências atuais primeiro."); return; }
    if (r.length > MAX_LINHAS_IMAGENS || n.length > MAX_LINHAS_IMAGENS) { aviso(`O limite é ${MAX_LINHAS_IMAGENS} linhas por campo.`); return; }
    if (r.length !== n.length) {
      if (!await perguntar(`Referências: ${r.length} linhas\nNovos nomes: ${n.length} linhas\n\nAs quantidades são diferentes. As linhas sem par serão ignoradas. Continuar?`)) return;
    }
    status.className = "sub dir"; status.textContent = "Lendo a pasta…";
    const lista = await origem.listar({ subpastas: false });
    const porNome = new Map(lista.map((a) => [a.nome, a]));
    const [plano, avisos] = montar_plano(lista.map((a) => a.nome), r, n);
    if (!plano.length) {
      mostrarRelatorio(0, 0, avisos);
      aviso("Nenhuma imagem da pasta de origem bateu com as referências.");
      return;
    }
    const ondeVai = destino ? destino.nome : "um ZIP na pasta Downloads";
    if (!await perguntar(`${plano.length} imagem(ns) serão copiadas com o novo nome para:\n${ondeVai}\n\nContinuar?`)) return;

    let copiadas = 0, jaExistiam = 0;
    if (destino) {
      if (!await pedirEscrita(destino)) { aviso("Sem permissão para gravar na pasta de destino."); return; }
      for (let i = 0; i < plano.length; i++) {
        const [arquivo, nomeFinal] = plano[i];
        if (await destino.existe(nomeFinal)) {
          jaExistiam++;
          avisos.push(`"${nomeFinal}" já existia no destino e não foi substituída.`);
          continue;
        }
        try {
          await destino.gravar(nomeFinal, await porNome.get(arquivo).obter());
          copiadas++;
        } catch (e) {
          avisos.push(`Erro ao copiar "${arquivo}": ${e.message}`);
        }
        if (i % 20 === 0) status.textContent = `Copiando… ${i + 1}/${plano.length}`;
      }
    } else {
      const itens = [];
      for (const [arquivo, nomeFinal] of plano) itens.push({ nome: nomeFinal, dados: await porNome.get(arquivo).obter() });
      status.textContent = "Montando o ZIP…";
      baixar(await criarZip(itens, (i, t) => { if (i % 20 === 0) status.textContent = `Compactando… ${i}/${t}`; }), nomeDoZip(nome));
      copiadas = itens.length;
    }
    mostrarRelatorio(copiadas, jaExistiam, avisos);
  }

  function limpar() { refs.limpar(); novos.limpar(); relatorio.limpar(); status.textContent = ""; }

  return el("div.aba", {},
    el("div.topo-aba", {}, el("h2", {}, nome), botao("✕  Fechar aba", fechar)),
    grupo("Pastas",
      el("div.linha", { style: { marginBottom: "6px" } }, el("span", { style: { width: "210px" } }, "Imagens atuais (origem):"), lblOrigem, botao("Selecionar pasta…", escolherOrigem)),
      el("div.linha", {}, el("span", { style: { width: "210px" } }, "Imagens renomeadas (destino):"), lblDestino,
        botao("Selecionar pasta…", escolherDestino), botao("Usar ZIP", () => { destino = null; lblDestino.value = ""; }, "mini"))),
    el("div.sub", { style: { margin: "10px 0 6px" } },
      "A linha 1 da referência vira a linha 1 do novo nome. O final _1, _2… é mantido, sempre sem zero na frente (_01 vira _1, _02 vira _2). " +
      "As originais não são alteradas: as renomeadas são copiadas para o destino."),
    el("div", { style: { display: "flex", gap: "12px", flex: "1", minHeight: "200px" } }, refs.raiz, novos.raiz),
    el("div.barra", {}, botao("Renomear imagens", renomear, "primario"), botao("Limpar campos", limpar), status),
    el("div", { style: { marginTop: "10px" } }, relatorio.raiz));
}
