// Faixa no alto de cada aba: o que ela resolveu, como funciona e o exemplo pronto. O texto vem de guia.js.
// Quando a ferramenta tem subabas, texto, passos e exemplo mudam junto com elas. As versões ficam uma em cima da outra e só
// uma aparece: assim o quadro tem sempre a altura da maior, e os botões das subabas não saem do lugar na troca.
import { el, botao } from "./dom.js";
import { GUIA } from "../guia.js";
import { mostrarAviso } from "./dialogos.js";

let contador = 0;
export function cartaoDoGuia(nome, tela, verExemplo = false) {
  const g = GUIA[nome], versoes = g.subs || [g];
  const idPassos = `passos-${g.id}-${++contador}`;
  const textos = versoes.map((v) => el("div", {}, el("h3", {}, v.frase), el("p", {}, v.resolve)));
  const listas = versoes.map((v) => el("ol.passos", {}, v.passos.map((p) => el("li", {}, p))));
  const passos = el("div.pilha.pilha-passos", { id: idPassos, hidden: true }, listas);
  let atual = -1;
  function trocar(i) {
    if (i === atual || !versoes[i]) return;
    atual = i;
    for (const grupo of [textos, listas]) grupo.forEach((e, k) => e.classList.toggle("fora", k !== i));
  }
  trocar(0);
  tela.addEventListener("subaba", (e) => trocar(e.detail));

  const btComo = botao("Como funciona", () => {
    passos.hidden = !passos.hidden;
    btComo.setAttribute("aria-expanded", String(!passos.hidden));
    btComo.textContent = passos.hidden ? "Como funciona" : "Esconder os passos";
  });
  btComo.setAttribute("aria-expanded", "false");
  btComo.setAttribute("aria-controls", idPassos);
  const btExemplo = botao("Ver o exemplo rodando", () => abrir(g.subs?.[atual]), "exemplo-pronto");
  async function abrir(sub) {
    btExemplo.disabled = true;
    try { (await import("../exemplos/janela.js")).abrirExemplo(nome, tela, sub); }
    catch (e) { console.error(e); mostrarAviso("Não consegui abrir o exemplo. Confira a internet e tente de novo."); }
    btExemplo.disabled = false;
  }
  // vindo da apresentação, abre o exemplo geral da ferramenta
  if (verExemplo) setTimeout(abrir, document.documentElement.classList.contains("chegando") ? 1100 : 50);
  return el("section.guia-aba", { "aria-label": `O que faz: ${nome}` },
    el("img", { src: `midia/pecas/${g.peca}.webp`, alt: "", width: "92", height: "92" }),
    el("div.pilha", { "aria-live": "polite" }, textos),
    el("div.acoes", {}, btComo, btExemplo), passos);
}
