// Aba 06 - Fotos e Vistas: a aba em si, que junta as 6 sub-abas (equivalente a aba_fotos_e_vistas.py).
// A Conferência automática e a Vitrine dividem os mesmos dados (estado): os produtos colados, as
// miniaturas e as análises de cores, como no programa (self.itens, self.miniaturas, self.analises).
import { el, botao, subabas } from "../../ui/dom.js";
import { montarConferencia } from "./conferencia.js";
import { montarVitrine } from "./vitrine.js";
import { montarRenomeando } from "./renomeando.js";
import { montarSeparando } from "./separando.js";
import { trabalhadores } from "./comum.js";

const SUBABAS = ["Conferência automática", "Vitrine", "Renomeando vistas", "Separando vistas", "Ajustando Stills", "Ajustando vistas"];

export function montar({ nome, fechar }) {
  const estado = { itens: [], miniaturas: new Map(), analises: new Map(), arquivos: new Map(), pastaConferencia: null };
  let vitrine = null;
  const sa = subabas((i) => { if (i === 1 && vitrine) vitrine.mostrou(); });
  const paginas = SUBABAS.map((n) => sa.adicionar(n));

  const conferencia = montarConferencia(paginas[0], estado);
  vitrine = montarVitrine(paginas[1], estado);
  const renomeando = montarRenomeando(paginas[2], estado);
  const separando = montarSeparando(paginas[3], estado);
  for (const p of paginas.slice(4)) {
    p.append(el("div.grupo", { style: { padding: "18px" } },
      el("b", {}, "Esta parte ainda está sendo convertida para o site."),
      el("div.sub", { style: { marginTop: "6px" } }, "Enquanto isso, use o programa WESTSUP no computador para ela.")));
  }

  function sair() {
    conferencia.parar();
    vitrine.parar();
    renomeando.parar();
    separando.parar();
    trabalhadores().fechar();
    fechar();
  }
  return el("div.aba", {}, el("div.topo-aba", {}, el("h2", {}, nome), botao("✕  Fechar aba", sair)), sa.raiz);
}
