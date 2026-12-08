// Casos de teste da aba 05 (Configurador de Descrição e base de informações).
const PALAVRAS = ["TAPETE", "tapete", "Tecido", "HERAT", "NEW", "Calmaria", "13/09", "2,45X2,90", "GLAMOUR", "INOX",
  "FIRST", "CLASS", "triangular", "Ébano", "ÇAPA", "ß", "İstanbul", "ǅ", "-x", "+1", "=A", "@b", "  ", " ", "​", "\t", "Σ", "ΑΣ"];
function gerador(semente) {
  let s = semente >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function casosAba05(qtd) {
  const r = gerador(5);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const frase = (n = 7) => Array.from({ length: Math.floor(r() * n) }, () => pick(PALAVRAS)).join(pick([" ", " ", "  ", " "]));
  const lista = (n = 6, m = 7) => Array.from({ length: Math.floor(r() * n) }, () => frase(m));
  const casos = [];
  const add = (f, args) => casos.push({ f, args });
  add("configurar_descricoes", [["TAPETE TECIDO HERAT NEW CALMARIA 13/09 2,45X2,90", "TAPETE TECIDO GLAMOUR INOX 03/30 1,50X2,00",
    "TAPETE TECIDO FIRST CLASS TRIANGULAR 04/87"], ["HERAT", "NEW", "GLAMOUR", "FIRST", "CLASS"], 1]);
  for (let k = 0; k < qtd; k++) {
    const linhas = lista();
    add("capitalizar", [frase(3)]);
    add("contar_palavras", [linhas]);
    add("configurar_descricoes", [linhas, Array.from({ length: Math.floor(r() * 4) }, () => pick(PALAVRAS)), Math.floor(r() * 4)]);
    add("chave_descricao", [frase()]);
    const itens = lista(4, 4).map((d) => [d.toUpperCase(), { descricao: d, valor: pick(["Bege", "Azul", "x\ty"]) }]);
    const descs = lista(8, 4);
    const vals = Array.from({ length: Math.floor(r() * 8) }, () => pick(["Bege", "Azul", "", " Verde ", "a\t b \t", "\t", "Cinza\tM"]));
    add("__assimilar", [itens, descs, vals]);
    add("__buscar", [itens, [...lista(4, 4), ...itens.map((x) => " " + x[1].descricao.toLowerCase())]]);
  }
  return casos;
}
