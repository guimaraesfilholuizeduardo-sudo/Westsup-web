// Selo "⚠ N" do Contabilizador no menu: quantas tarefas do Diário de bordo ainda estão sem marcar
// (equivalente a _atualizar_pendencias, da janela principal). Some quando não há nenhuma.
import { el } from "./dom.js";
import { carregar_diario, pendencias_do_diario } from "../abas/aba08/logica.js";

export function seloDePendencias() {
  const selo = el("span.selo-pendencias");
  const atualizar = () => {
    const qtd = Object.values(pendencias_do_diario(carregar_diario())).reduce((s, l) => s + l.length, 0);
    selo.hidden = !qtd;
    selo.textContent = qtd ? `⚠ ${qtd}` : "";
    selo.title = qtd ? `${qtd} tarefa(s) sem marcar no Diário de bordo` : "";
  };
  addEventListener("westsup:diario", atualizar);
  addEventListener("storage", atualizar);      // o diário mudou em outra guia do navegador
  atualizar();
  return selo;
}
