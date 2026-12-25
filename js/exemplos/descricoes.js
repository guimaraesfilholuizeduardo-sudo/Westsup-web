// As 150 descrições fictícias do exemplo e a correção delas pela regra de verdade da aba. Usado na página inicial e na janela de exemplo.
import { el } from "../ui/dom.js";
import { concat_descricoes } from "../abas/aba02/logica.js";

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
  "Estrutura em madeira maciça com acabamento fosco", "Pés em metal com pintura eletrostática preta", "Assento em espuma D33 com percinta elástica",
  "Revestimento em tecido de toque macio", "Encosto com costura dupla e zíper escondido", "Limpar com pano seco, sem produto abrasivo",
  "Não molhar nem deixar em área externa", "Montagem simples, com manual e ferragens", "Suporta até 120 kg por assento",
  "Produto artesanal, cada peça sai um pouco diferente", "A cor pode variar conforme a luz do ambiente", "Base com sapatas que protegem o piso",
  "Evitar sol direto para o tecido não desbotar", "Indicado para sala, quarto ou escritório",
];
const SUJEIRAS = [
  [/[•●✓►]/u, "marcador trocado"], [/ {2,}/, "espaços a mais tirados"], [/\n/, "linhas juntadas com <br>"],
  [/\t/, "tabulação tirada"], [/[“”]/, "aspas corrigidas"], [/ [,;.]/, "pontuação corrigida"], [/\u00a0/, "espaço invisível tirado"],
];
export function textosDeDescricao() {
  const s = sorteio(23), textos = [];
  for (let i = 0; i < 150; i++) {
    const marca = s.de(["• ", "●  ", "✓ ", "► ", "- ", "•\t"]), itens = [], usadas = new Set();
    let tamanho = 3;                                   // o texto pronto fica em até 300 caracteres
    while (tamanho < 225) {
      let f = s.de(FRASES);
      if (usadas.has(f)) continue;
      usadas.add(f);
      if (s.chance(.35)) f = f.replace(" ", s.de(["  ", "   ", "\u00a0 "]));
      if (!usadas.has("linha") && s.chance(.12)) { usadas.add("linha"); f = `Peça da linha “${s.de(["Lina", "Duna", "Orla"])}”, vendida avulsa`; }
      f += s.de([".", ".", "", " ;", " .", ";"]);
      itens.push(marca + f + (s.chance(.2) ? "  " : ""));
      tamanho += f.length + 8;
    }
    textos.push(itens.join("\n"));
  }
  return textos;
}

export const pintarDescricao = (t) => pintar(t, /[•●✓►]\s*| {2,}|\u00a0 ?|[“”]| (?=[;.])|\t|\n/gu);
export function arrumarDescricao(t) {
  const [depois] = concat_descricoes(t, []);   // como sai da aba: com " - " no começo
  return { depois, notas: SUJEIRAS.filter(([re]) => re.test(t) && !re.test(depois)).map(([, n]) => n) };
}
