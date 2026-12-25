// As 200 descrições fictícias do exemplo e a correção delas pela regra de verdade da aba. Usado na página inicial e na janela de exemplo.
import { el } from "../ui/dom.js";
import { formatar_descricao } from "../abas/aba02/logica.js";

// ---------------- sorteio repetível: o exemplo é sempre o mesmo ----------------
export function sorteio(semente) {
  let s = semente;
  const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  return { r, de: (l) => l[Math.floor(r() * l.length)], int: (a, b) => a + Math.floor(r() * (b - a + 1)), chance: (p) => r() < p };
}
/** Pinta no texto de entrada o que está sobrando ou fora do padrão. */
export function pintar(texto, regra) {
  const partes = [];
  let fim = 0;
  for (const m of texto.matchAll(regra)) {
    if (m.index > fim) partes.push(texto.slice(fim, m.index));
    const visivel = m[0].replace(/\u00a0/g, "°").replace(/\t/g, "⇥").replace(/\u200b/g, "¦").replace(/ /g, "␣").replace(/\n/g, "↵\n");
    partes.push(el("span.sujo", {}, visivel));
    fim = m.index + m[0].length;
  }
  partes.push(texto.slice(fim));
  return partes;
}
const FRASES = [
  "Estrutura em madeira maciça", "Pés em metal com pintura eletrostática", "Assento em espuma D33", "Tecido com toque macio",
  "Acabamento fosco", "Não molhar", "Limpar com pano seco", "Montagem simples", "Suporta até 120 kg", "Produto artesanal",
  "Pode variar de cor", "Uso interno", "Acompanha manual", "Base com sapatas", "Encosto com costura dupla", "Evitar sol direto",
];
const SUJEIRAS = [
  [/[•●✓►]/u, "marcador trocado"], [/ {2,}/, "espaços a mais tirados"], [/\n/, "linhas juntadas com <br>"],
  [/\t/, "tabulação tirada"], [/[“”]/, "aspas corrigidas"], [/ [,;.]/, "pontuação corrigida"], [/\u00a0/, "espaço invisível tirado"],
];
export function textosDeDescricao() {
  const s = sorteio(23), textos = [];
  for (let i = 0; i < 200; i++) {
    const marca = s.de(["• ", "●  ", "✓ ", "► ", "- ", "•\t"]), itens = [], usadas = new Set();
    let tamanho = 0;
    while (tamanho < 105 && itens.length < 6) {
      let f = s.de(FRASES);
      if (usadas.has(f)) continue;
      usadas.add(f);
      if (s.chance(.35)) f = f.replace(" ", s.de(["  ", "   ", "\u00a0 "]));
      if (s.chance(.12)) f = `Linha “${s.de(["Lina", "Duna", "Orla"])}”`;
      f += s.de([".", ".", "", " ;", " .", ";"]);
      itens.push(marca + f + (s.chance(.2) ? "  " : ""));
      tamanho += f.length + 3;
    }
    textos.push(itens.join("\n"));
  }
  return textos;
}

export const pintarDescricao = (t) => pintar(t, /[•●✓►]\s*| {2,}|\u00a0 ?|[“”]| (?=[;.])|\t|\n/gu);
export function arrumarDescricao(t) {
  const depois = formatar_descricao(t);
  return { depois, notas: SUJEIRAS.filter(([re]) => re.test(t) && !re.test(depois)).map(([, n]) => n) };
}
