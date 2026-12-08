// Mensagens e perguntas (equivalentes ao messagebox do tkinter) e o aviso rápido do canto.
import { el, botao } from "./dom.js";

function abrir(titulo, mensagem, botoes) {
  return new Promise((resolver) => {
    const fechar = (valor) => { fundo.remove(); document.removeEventListener("keydown", tecla, true); resolver(valor); };
    const bts = botoes.map(([texto, valor, classe]) => botao(texto, () => fechar(valor), classe));
    const fundo = el("div.fundo-dialogo", {},
      el("div.dialogo", { role: "dialog" }, el("h3", {}, titulo), el("div.msg", {}, mensagem), el("div.botoes", {}, bts)));
    function tecla(e) {
      if (e.key === "Escape") { e.preventDefault(); fechar(botoes[botoes.length - 1][1] === true ? false : botoes[botoes.length - 1][1]); }
    }
    document.addEventListener("keydown", tecla, true);
    document.body.append(fundo);
    bts[0].focus();
  });
}

export const info = (mensagem, titulo = "WESTSUP") => abrir(titulo, mensagem, [["OK", undefined, "primario"]]);
export const aviso = (mensagem, titulo = "WESTSUP") => abrir("⚠ " + titulo, mensagem, [["OK", undefined, "primario"]]);
export const perguntar = (mensagem, titulo = "WESTSUP") => abrir(titulo, mensagem, [["Sim", true, "primario"], ["Não", false]]);
/** askyesnocancel: true (Sim), false (Não) ou null (Cancelar / Esc). */
export const perguntarSimNaoCancelar = (mensagem, titulo = "WESTSUP") =>
  abrir(titulo, mensagem, [["Sim", true, "primario"], ["Não", false], ["Cancelar", null]]);

let atual = null;
/** Aviso rápido no canto inferior direito, que some sozinho (mostrar_aviso do Python). */
export function mostrarAviso(texto, segundos = 2.5) {
  if (atual) atual.remove();
  atual = el("div.aviso", {}, texto);
  document.body.append(atual);
  const este = atual;
  setTimeout(() => { este.remove(); if (atual === este) atual = null; }, segundos * 1000);
}
