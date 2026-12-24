// Faixa no alto de cada aba: o que ela faz, como usar e o exemplo pronto. O texto vem de guia.js.
import { el, botao } from "./dom.js";
import { GUIA } from "../guia.js";
import { mostrarAviso } from "./dialogos.js";

export function cartaoDoGuia(nome, tela, verExemplo = false) {
  const g = GUIA[nome];
  const idPassos = `passos-${g.id}`;
  const passos = el("ol.passos", { id: idPassos, hidden: true }, g.passos.map((p) => el("li", {}, p)));
  const btComo = botao("Como usar", () => {
    passos.hidden = !passos.hidden;
    btComo.setAttribute("aria-expanded", String(!passos.hidden));
    btComo.textContent = passos.hidden ? "Como usar" : "Esconder os passos";
  });
  btComo.setAttribute("aria-expanded", "false");
  btComo.setAttribute("aria-controls", idPassos);
  const btExemplo = botao("Ver com um exemplo", abrir, "exemplo-pronto");
  async function abrir() {
    btExemplo.disabled = true;
    try { (await import("../exemplos/janela.js")).abrirExemplo(nome, tela); }
    catch (e) { console.error(e); mostrarAviso("Não consegui abrir o exemplo. Confira a internet e tente de novo."); }
    btExemplo.disabled = false;
  }
  if (verExemplo) setTimeout(abrir, document.documentElement.classList.contains("chegando") ? 1100 : 50);
  return el("section.guia-aba", { "aria-label": `O que faz: ${nome}` },
    el("img", { src: `midia/pecas/${g.peca}.webp`, alt: "", width: "92", height: "92" }),
    el("div", {}, el("h3", {}, g.frase), el("p", {}, g.resolve)),
    el("div.acoes", {}, btComo, btExemplo), passos);
}
