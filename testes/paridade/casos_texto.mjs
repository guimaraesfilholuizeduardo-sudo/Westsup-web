// Casos de teste das abas de texto (01, 02, 03 e núcleo Excel/texto).
// Mistura exemplos reais escritos à mão com milhares de textos aleatórios cheios de armadilhas
// (espaços estranhos, invisíveis, emojis, HTML, aspas tortas, números, abreviações...).
// O gerador é determinístico (semente fixa): a mesma execução sempre gera os mesmos casos.

function gerador(semente) {
  let s = semente >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PEDACOS = [
  "a", "b", "Mesa", "mesa", "cadeira", "Largura", "Altura", "Cor", "azul", "madeira", "pés", "Ç", "ã", "É", "ü",
  "ß", "İ", "ı", "ſ", "K", "Σ", "ª", "º", "°", "²", "①", "٣", "0", "1", "5", "12", "240", "1.5", "2,5", "-3", "+7", "-5,5",
  " ", " ", " ", "  ", "\t", "\n", "\r\n", "\r", " ", " ", " ", "　", " ", "\u0085", "\u001c", "\u000b", "\u000c",
  "​", "﻿", "­", "‎", "⁠", "\u0001", "\u0000", "️", "⃣", "́",
  "\"", "'", "“", "”", "‘", "’", "«", "»", "´", "`", "–", "—", "−", "…", "-", "+", "=", "@", "#", "*", ">", "·",
  ";", ":", ",", ".", "!", "?", "(", ")", "[", "]", "%", "/", "\\", "&", "<", ">",
  "•", "●", "▪", "➤", "✓", "✅", "→", "❯", "😀", "👍🏽", "❤️", "1️⃣", "®", "©", "™", "€", "$",
  "<br>", "<BR/>", "< br >", "<p>", "</p>", "<li>", "<div class='x'>", "<h2>", "<span>", "<b>", "<lİ>", "<lı>", "<pre>",
  "&amp;", "&nbsp;", "&nbsp", "&lt;", "&gt", "&#65;", "&#x41;", "&#128512;", "&#0;", "&#150;", "&#xD800;", "&notit;", "&ampx", "&zzz;",
  ";<br> - ", " <br> ", "- ", "1. ", "2) ", "a) ", "(3) ", "= ", "aprox. ", "ex. ", "Obs. ", "nº ", "etc. ", "www.loja.com",
  "Sr. ", "p.ex. ", ": ", " :", " ,", ",,", "..", "...", "?!", "cm", " cm",
];

function texto(r, max = 12) {
  const n = Math.floor(r() * max);
  let s = "";
  for (let i = 0; i < n; i++) s += PEDACOS[Math.floor(r() * PEDACOS.length)];
  return s;
}
const linhas = (r, max = 5, tam = 8) => Array.from({ length: Math.floor(r() * max) }, () => texto(r, tam));
const semQuebra = (s) => s.replace(/[\r\n]/g, " ");

const MANUAIS_DESC = [
  "LIMPEZA\n•\tEvite água fria. Seque bem.\n• Pode ir à lava-louças",
  "Feito em madeira. Pes de metal",
  "<p>Mesa de jantar&nbsp;em madeira maciça</p><ul><li>Tampo: 1,5 cm</li><li>Pés em aço</li></ul>",
  "Medidas aprox. 10 cm de altura. Ex. de uso: sala\n\n- item um\n- item dois;item três",
  "1. Primeiro passo:\nlimpar com pano úmido\n2) Segundo passo\na) detalhe extra",
  "“Produto artesanal” — cada peça é única… Pode variar!   Garantia de 3 meses?",
  "Cor:azul ,madeira ;  ( detalhe )  ,.  fim...",
  "✅ Resistente à água 💧\n✓ Fácil de montar\n➤ Acompanha manual",
  "Itens inclusos:\n2 cadeiras\n1 mesa",
  "Visite www.loja.com.br para mais. Versão 1.5 disponível.",
];

export function casosDasAbasDeTexto(qtd) {
  const r = gerador(20261208);
  const casos = [];
  const add = (f, args, extra = {}) => casos.push({ f, args, ...extra });

  // exemplos manuais
  for (const d of MANUAIS_DESC) {
    add("itens_descricao", [d]);
    add("formatar_descricao", [d]);
    add("concat_descricoes", [d, [["Cor: azul", "", "verde"], ["  2 lugares ", "x"]], true]);
    add("concat_descricoes", [d, [], false]);
  }
  add("modo1_concat", [[["240", "", "180"], ["78", "", "75"], ["105"]], ["Largura", "Altura", "Profundidade"], "cm"]);
  add("modo2_filter", [[" - Largura: 240 cm <br> - Altura: 78 cm <br> - Profundidade: 105 cm", "", "x"], ["L", "A", "P"], "cm"]);
  add("limpar_espacos", [["  Mesa \t 80 cm ", "- Largura", "-5", "@x"], false]);
  add("ler_colagem_excel", ["\"Mesa\nRedonda\"\tX\r\n"]);
  add("ler_colagem_celula", ["\"Linha 1\nLinha \"\"2\"\" ok\"\r\n"]);

  for (let k = 0; k < qtd; k++) {
    const t = texto(r, 14);
    const b = r() < 0.5;
    add("proteger_do_excel", [semQuebra(t)]);
    add("proteger_para_colar", [semQuebra(t)], { modo_colar: b ? "fixo" : "normal" });
    add("preparar_para_excel", [linhas(r).map(semQuebra)], { modo_colar: b ? "normal" : "fixo" });
    add("preparar_html_excel", [linhas(r).map(semQuebra)], { modo_colar: "fixo" });
    add("ler_colagem_excel", [t]);
    add("ler_colagem_celula", [t]);
    add("limpar_linhas", [t]);
    add("limpar_celula", [t, b]);
    const nCols = 1 + Math.floor(r() * 4);
    const cols = Array.from({ length: nCols }, () => linhas(r, 5, 4).map(semQuebra));
    const rot = Array.from({ length: nCols }, () => (r() < 0.8 ? ["Largura", "Altura", "Prof", " ", ""][Math.floor(r() * 5)] : semQuebra(texto(r, 3))));
    const m1 = (r() < 0.5) ? null : 1;
    add("modo1_concat", [cols, rot, b ? "cm" : semQuebra(texto(r, 2))]);
    void m1;
    add("modo2_filter", [linhas(r, 4, 10).map(semQuebra), ["L", "A", "P"].slice(0, 1 + Math.floor(r() * 3)), b ? "cm" : ""]);
    add("_limpar_item", [semQuebra(t), b]);
    add("_dividir_frases", [semQuebra(t).replace(/\s/g, " ")]);
    add("itens_descricao", [t]);
    add("formatar_descricao", [texto(r, 25)]);
    add("concat_descricoes", [texto(r, 10), Array.from({ length: Math.floor(r() * 3) }, () => linhas(r, 4, 4).map(semQuebra)), b]);
    add("limpar_espacos", [linhas(r, 4, 6).map(semQuebra), b]);
  }
  return casos;
}
