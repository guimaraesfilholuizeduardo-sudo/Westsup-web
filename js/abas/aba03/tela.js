// Aba 03 - Limpar Espaços: a tela (equivalente a abas/aba_03_limpar_espacos/interface.py).
import { el, botao, grupo } from "../../ui/dom.js";
import { CaixaTexto, GrupoRolagem, copiarParaExcel } from "../../ui/caixa_texto.js";
import { info, aviso } from "../../ui/dialogos.js";
import { limpar_linhas } from "../../nucleo/texto.js";
import { limpar_espacos, MAX_LINHAS_LIMPEZA } from "./logica.js";

export function montar({ nome, fechar }) {
  const juntar = el("input", { type: "checkbox" });
  const entrada = new CaixaTexto("ENTRADA (cole do Excel)", { limite: MAX_LINHAS_LIMPEZA, aoCtrlEnter: () => gerar() });
  const saida = new CaixaTexto("RESULTADO (pronto para colar no Excel)", { limite: MAX_LINHAS_LIMPEZA });
  const g = new GrupoRolagem(); g.adicionar(entrada); g.adicionar(saida);
  entrada.raiz.style.flex = saida.raiz.style.flex = "1";
  const status = el("span.sub.dir", {}, "Ctrl+Enter também limpa");

  function gerar() {
    const linhas = limpar_linhas(entrada.obter());
    if (!linhas.length) { info("Cole algum conteúdo na entrada primeiro."); return; }
    if (linhas.length > MAX_LINHAS_LIMPEZA) {
      aviso(`Você colou ${linhas.length} linhas. O limite é ${MAX_LINHAS_LIMPEZA}.\nReduza a seleção e cole novamente.`);
      return;
    }
    const [res, alteradas] = limpar_espacos(linhas, juntar.checked);
    saida.definir(res);
    status.className = "dir " + (alteradas ? "ok" : "sub");
    status.textContent = alteradas ? `✓ ${alteradas} célula(s) tinham espaços e foram limpas` : "Nenhum espaço sobrando foi encontrado";
  }

  function limpar() {
    entrada.limpar(); saida.limpar();
    status.className = "sub dir"; status.textContent = "Ctrl+Enter também limpa";
  }

  return el("div.aba", {},
    el("div.topo-aba", {}, el("h2", {}, nome), botao("✕  Fechar aba", fechar)),
    grupo("Configuração", el("label.check", {}, juntar, "Também trocar espaços repetidos no meio do texto por um só")),
    el("div.sub", { style: { margin: "10px 0 6px" } },
      `Remove espaços e caracteres invisíveis do começo e do fim de cada célula. Pode colar várias colunas de uma vez (até ${MAX_LINHAS_LIMPEZA} linhas).`),
    el("div", { style: { display: "flex", gap: "12px", flex: "1", minHeight: "300px" } }, entrada.raiz, saida.raiz),
    el("div.barra", {}, botao("Limpar espaços", gerar, "primario"), botao("Copiar resultado", () => copiarParaExcel(saida)),
      botao("Limpar campos", limpar), status));
}
