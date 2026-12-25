// Aba 02 - Concat de Descrições: a tela (equivalente a abas/aba_02_concat_descricoes/interface.py).
import { el, botao, subabas } from "../../ui/dom.js";
import { CaixaTexto, GrupoRolagem, copiarParaExcel } from "../../ui/caixa_texto.js";
import { info, aviso, perguntar } from "../../ui/dialogos.js";
import { limpar_linhas, MAX_LINHAS } from "../../nucleo/texto.js";
import { strip } from "../../nucleo/py.js";
import { montarExcel } from "./tela_excel.js";
import { itens_descricao, formatar_descricao, concat_descricoes } from "./logica.js";

const QTD_CAMPOS = 7;

export function montar({ nome, fechar }) {
  const desc = new CaixaTexto("DESCRIÇÃO PRINCIPAL", { altura: 5, contador: false, quebrar: true, manterQuebras: true });
  const traco = el("input", { type: "checkbox", checked: true, onchange: () => { if (strip(saida.obter())) gerar(); } });
  const grupo = new GrupoRolagem();
  const campos = Array.from({ length: QTD_CAMPOS }, (_, i) => {
    const c = new CaixaTexto(`Campo ${i + 1}`, { altura: 5, aoCtrlEnter: () => gerar() });
    grupo.adicionar(c);
    return c;
  });
  const saida = new CaixaTexto("SAÍDA (pronta para colar no Excel)", { altura: 5 });
  grupo.adicionar(saida);

  async function gerar() {
    const descricao = desc.obter();
    const colunas = campos.map((c) => limpar_linhas(c.obter()));
    if (!strip(descricao) && !colunas.some((c) => c.length)) {
      info("Cole a descrição principal ou algum campo primeiro."); return;
    }
    for (let i = 0; i < colunas.length; i++) {
      if (colunas[i].length > MAX_LINHAS) {
        aviso(`O Campo ${i + 1} tem ${colunas[i].length} linhas. O limite é ${MAX_LINHAS}.\nReduza a seleção e cole novamente.`);
        return;
      }
    }
    const tamanhos = new Set();
    let detalhe = "";
    colunas.forEach((c, i) => { if (c.length) { detalhe += `\n  • Campo ${i + 1}: ${c.length} linhas`; tamanhos.add(c.length); } });
    if (tamanhos.size > 1) {
      if (!await perguntar("Os campos têm quantidades de linhas diferentes:" + detalhe +
        "\n\nOs valores que faltarem serão pulados. Gerar mesmo assim?")) return;
    }
    saida.definir(concat_descricoes(descricao, colunas, traco.checked));
  }

  function mostrarCorrigida() {
    const itens = itens_descricao(desc.obter());
    if (!itens.length) { info("Cole a descrição principal primeiro."); return; }
    const lista = itens.map((it, i) => `${i + 1}. ${it}\n`).join("");
    info(`A descrição foi separada em ${itens.length} item(ns):\n\n${lista}\nResultado:\n` + formatar_descricao(desc.obter()),
      "WESTSUP - Descrição corrigida");
  }

  function limpar() { desc.limpar(); campos.forEach((c) => c.limpar()); saida.limpar(); }

  campos.forEach((c) => { c.raiz.style.flex = "1"; });
  const abas = subabas(), tela = abas.adicionar("Colar na tela");
  tela.append(
    desc.raiz,
    el("div.linha", { style: { marginTop: "6px", justifyContent: "space-between" } },
      el("label.check", {}, traco, 'Começar cada linha com  " - "'), botao("Ver descrição corrigida", mostrarCorrigida)),
    el("div.sub", { style: { margin: "4px 0 10px" } },
      "Pode colar do jeito que vier (tópicos •, parágrafos, quebras de linha, aspas, símbolos, espaços sobrando, HTML): " +
      "tudo é corrigido para  item;<br> - item;<br> - item.   A descrição vai no final de cada linha."),
    el("div.sub", { style: { marginBottom: "6px" } },
      "Ordem da saída: Campo 1 → Campo 2 ... Campo 7 → Descrição principal.   Cada campo gera  \"valor;<br> - \"."),
    el("div", { style: { display: "flex", gap: "6px", flex: "1", minHeight: "150px" } }, campos.map((c) => c.raiz)),
    el("div", { style: { height: "10px" } }),
    el("div", { style: { display: "flex", flex: "1", minHeight: "150px" } }, Object.assign(saida.raiz, { style: "flex:1" })),
    el("div.barra", {}, botao("Gerar", gerar, "primario"), botao("Copiar resultado", () => copiarParaExcel(saida)),
      botao("Limpar", limpar), el("span.sub.dir", {}, "Ctrl+Enter também gera")));
  montarExcel(abas.adicionar("Planilha do Excel"));
  return el("div.aba", {},
    el("div.topo-aba", {}, el("h2", {}, nome), botao("✕  Fechar aba", fechar)), abas.raiz);
}
