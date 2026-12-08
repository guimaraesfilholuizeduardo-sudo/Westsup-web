// Aba 06 - Lógica da "Conferência automática" (tradução fiel de logica_cores.py): que cor tem o produto
// da foto e se ela confere com a planilha.
//     analisar_cores(): miniatura (110 px) -> fundo pela mediana da beirada -> pixels do produto
//                       -> 6 cores (quantize MEDIANCUT do Pillow) -> nome da cor de referência mais parecida (Lab).
//     avaliar_cor():    cor da planilha (famílias) x famílias da foto -> Confere / Verificar / Diverge ...
import { miniatura, quantizarMedianCut, coresUsadas, imagem } from "../../nucleo/pillow.js";
import { round_py } from "../aba09/logica.js";

export const MAX_LINHAS_CORES = 2000;

// cores de referência: [nome, [R, G, B], família]
export const CORES_REFERENCIA = [
  ["Branco", [246, 246, 246], "branco"], ["Off white", [238, 233, 220], "branco"],
  ["Gelo", [232, 236, 238], "branco"],
  ["Creme", [238, 226, 196], "bege"], ["Bege", [214, 194, 164], "bege"],
  ["Areia", [196, 178, 148], "bege"], ["Nude", [222, 186, 160], "bege"],
  ["Fendi", [165, 148, 128], "bege"], ["Cru", [228, 214, 186], "bege"],
  ["Cinza claro", [204, 204, 204], "cinza"], ["Cinza", [150, 150, 150], "cinza"],
  ["Grafite", [78, 80, 84], "cinza"], ["Prata", [190, 192, 196], "cinza"],
  ["Preto", [24, 24, 24], "preto"],
  ["Marrom", [110, 74, 50], "marrom"], ["Chocolate", [72, 46, 32], "marrom"],
  ["Caramelo", [176, 116, 62], "marrom"], ["Madeira", [150, 108, 70], "marrom"],
  ["Terracota", [184, 94, 64], "laranja"], ["Laranja", [236, 128, 40], "laranja"],
  ["Cobre", [176, 108, 72], "laranja"], ["Salmão", [240, 150, 122], "laranja"],
  ["Amarelo", [242, 208, 56], "amarelo"], ["Mostarda", [196, 156, 40], "amarelo"],
  ["Dourado", [200, 166, 82], "amarelo"],
  ["Vermelho", [198, 34, 40], "vermelho"], ["Vinho", [108, 24, 40], "vermelho"],
  ["Rosa", [234, 150, 172], "rosa"], ["Rosa claro", [246, 206, 212], "rosa"],
  ["Pink", [226, 60, 140], "rosa"],
  ["Lilás", [190, 160, 212], "roxo"], ["Roxo", [108, 50, 140], "roxo"],
  ["Azul", [40, 90, 180], "azul"], ["Azul claro", [150, 190, 230], "azul"],
  ["Azul marinho", [26, 36, 76], "azul"], ["Jeans", [70, 100, 140], "azul"],
  ["Petróleo", [22, 82, 92], "azul"], ["Turquesa", [58, 178, 178], "azul"],
  ["Verde", [50, 140, 72], "verde"], ["Verde claro", [152, 200, 142], "verde"],
  ["Verde musgo", [88, 98, 50], "verde"], ["Verde oliva", [120, 120, 62], "verde"],
  ["Verde escuro", [26, 70, 42], "verde"], ["Verde menta", [170, 224, 196], "verde"],
];

// nomes que podem aparecer na planilha -> família (sem acento, minúsculas). A ordem é a do Python.
export const SINONIMOS_COR = {
  "branco": "branco", "branca": "branco", "white": "branco", "off white": "branco",
  "offwhite": "branco", "off-white": "branco", "gelo": "branco", "perola": "branco",
  "neve": "branco",
  "bege": "bege", "beige": "bege", "creme": "bege", "marfim": "bege", "cru": "bege",
  "natural": "bege", "linho": "bege", "areia": "bege", "fendi": "bege", "nude": "bege",
  "camurca": "bege", "palha": "bege", "champagne": "bege", "taupe": "bege", "kaki": "bege",
  "caqui": "bege", "khaki": "bege", "vanilla": "bege", "baunilha": "bege",
  "cinza": "cinza", "grey": "cinza", "gray": "cinza", "grafite": "cinza", "chumbo": "cinza",
  "prata": "cinza", "prateado": "cinza", "cimento": "cinza", "mescla": "cinza",
  "fume": "cinza", "concreto": "cinza", "silver": "cinza",
  "preto": "preto", "preta": "preto", "black": "preto", "onix": "preto", "ebano": "preto",
  "marrom": "marrom", "brown": "marrom", "cafe": "marrom", "chocolate": "marrom",
  "tabaco": "marrom", "castanho": "marrom", "caramelo": "marrom", "conhaque": "marrom",
  "madeira": "marrom", "nogueira": "marrom", "amadeirado": "marrom", "imbuia": "marrom",
  "capuccino": "marrom", "cappuccino": "marrom", "mocha": "marrom", "avela": "marrom",
  "terracota": "laranja", "laranja": "laranja", "orange": "laranja", "ferrugem": "laranja",
  "cobre": "laranja", "tijolo": "laranja", "salmao": "laranja", "coral": "laranja",
  "pessego": "laranja", "telha": "laranja", "cobreado": "laranja",
  "amarelo": "amarelo", "amarela": "amarelo", "yellow": "amarelo", "mostarda": "amarelo",
  "ouro": "amarelo", "dourado": "amarelo", "gold": "amarelo", "ocre": "amarelo",
  "vermelho": "vermelho", "vermelha": "vermelho", "red": "vermelho", "vinho": "vermelho",
  "bordo": "vermelho", "marsala": "vermelho", "cereja": "vermelho", "rubi": "vermelho",
  "rosa": "rosa", "pink": "rosa", "blush": "rosa", "rose": "rosa", "magenta": "rosa",
  "fucsia": "rosa", "goiaba": "rosa",
  "lilas": "roxo", "lavanda": "roxo", "roxo": "roxo", "roxa": "roxo", "violeta": "roxo",
  "uva": "roxo", "berinjela": "roxo", "purple": "roxo", "ameixa": "roxo",
  "azul": "azul", "blue": "azul", "marinho": "azul", "navy": "azul", "royal": "azul",
  "celeste": "azul", "jeans": "azul", "indigo": "azul", "petroleo": "azul",
  "turquesa": "azul", "tiffany": "azul", "anil": "azul", "cobalto": "azul",
  "verde": "verde", "green": "verde", "musgo": "verde", "oliva": "verde", "militar": "verde",
  "menta": "verde", "esmeralda": "verde", "jade": "verde", "salvia": "verde",
  "pistache": "verde", "limao": "verde", "bandeira": "verde",
};

export const PALAVRAS_MULTICOR = ["colorido", "colorida", "multicolor", "multicolorido", "multicores",
  "estampado", "estampada", "estampa", "mesclado", "mesclada", "sortido",
  "sortida", "listrado", "listrada", "xadrez", "geometrico", "florido",
  "floral", "tie dye", "degrade", "variado", "variada", "colors"];

// famílias parecidas: se a foto der uma e a planilha outra, fica "Verificar" (não "Diverge")
export const FAMILIAS_VIZINHAS = [
  ["branco", "bege"], ["branco", "cinza"], ["bege", "marrom"], ["bege", "cinza"],
  ["bege", "amarelo"], ["bege", "rosa"], ["bege", "laranja"], ["cinza", "preto"],
  ["cinza", "azul"], ["marrom", "laranja"], ["marrom", "preto"], ["marrom", "vermelho"],
  ["laranja", "vermelho"], ["laranja", "rosa"], ["laranja", "amarelo"],
  ["vermelho", "rosa"], ["vermelho", "roxo"], ["rosa", "roxo"], ["roxo", "azul"],
  ["azul", "verde"], ["verde", "amarelo"], ["verde", "cinza"], ["amarelo", "marrom"],
  ["preto", "azul"], ["preto", "verde"], ["preto", "roxo"],
];
const vizinhas = (a, b) => a !== b && FAMILIAS_VIZINHAS.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

export const SITUACAO_OK = "Confere";
export const SITUACAO_DIVERGE = "Diverge";
export const SITUACAO_VERIFICAR = "Verificar";
export const SITUACAO_SEM_FOTO = "Sem foto";
export const SITUACAO_COR_DESCONHECIDA = "Cor não reconhecida";
export const SITUACAO_ERRO = "Erro na foto";
export const SITUACOES = [SITUACAO_OK, SITUACAO_DIVERGE, SITUACAO_VERIFICAR, SITUACAO_SEM_FOTO,
  SITUACAO_COR_DESCONHECIDA, SITUACAO_ERRO];
export const CORES_SITUACAO = {   // [fundo, texto]
  [SITUACAO_OK]: ["#0e2a20", "#3ccf8e"], [SITUACAO_DIVERGE]: ["#33171a", "#f2726b"],
  [SITUACAO_VERIFICAR]: ["#2e2310", "#f2b544"], [SITUACAO_SEM_FOTO]: ["#1a2030", "#a2acbe"],
  [SITUACAO_COR_DESCONHECIDA]: ["#231b40", "#b9a3ff"], [SITUACAO_ERRO]: ["#1a2030", "#a2acbe"],
};

export function sem_acento(texto) {
  return texto.normalize("NFD").replace(/\p{Mn}/gu, "").toLowerCase();
}

const escapar = (s) => s.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&");
const NOMES_POR_TAMANHO = Object.keys(SINONIMOS_COR).sort((a, b) => b.length - a.length);
const RE_NOMES = new Map(NOMES_POR_TAMANHO.map((n) => [n, new RegExp(`(?<![a-z])${escapar(n)}(?![a-z])`, "g")]));
const RE_MULTI = PALAVRAS_MULTICOR.map((p) => new RegExp(`(?<![a-z])${escapar(p)}(?![a-z])`));

/** 'Off White / Bege' -> [Set{branco, bege}, false]; 'Estampado azul' -> [Set{azul}, true] */
export function familias_da_planilha(texto) {
  let t = " " + sem_acento(texto).replace(/[^a-z0-9 \-]+/g, " ") + " ";
  const familias = new Set();
  for (const nome of NOMES_POR_TAMANHO) {
    const re = RE_NOMES.get(nome);
    re.lastIndex = 0;
    if (re.test(t)) {
      familias.add(SINONIMOS_COR[nome]);
      re.lastIndex = 0;
      t = t.replace(re, " ");
    }
  }
  let multi = false;
  for (const re of RE_MULTI) if (re.test(t)) multi = true;
  return [familias, multi];
}

export function _rgb_para_lab(rgb) {
  const linear = (c) => { c = c / 255.0; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const [r, g, b] = rgb.map(linear);
  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  const y = (r * 0.2126 + g * 0.7152 + b * 0.0722);
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = (t) => (t > 0.008856 ? t ** (1 / 3) : 7.787 * t + 16 / 116);
  const fx = f(x), fy = f(y), fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

const LAB_REFERENCIA = CORES_REFERENCIA.map(([nome, rgb, familia]) => [nome, _rgb_para_lab(rgb), familia, rgb]);

/** RGB -> [nome, família] da cor de referência mais parecida (a claridade pesa menos). */
export function nomear_cor(rgb) {
  const [l1, a1, b1] = _rgb_para_lab(rgb);
  let melhor = null;
  for (const [nome, [l2, a2, b2], familia] of LAB_REFERENCIA) {
    const d = (0.55 * (l1 - l2)) ** 2 + (a1 - a2) ** 2 + (b1 - b2) ** 2;
    if (melhor === null || d < melhor[0]) melhor = [d, nome, familia];
  }
  return [melhor[1], melhor[2]];
}

/** Miniatura RGB -> {cores: [{nome, familia, pct, rgb}...], fundo: "liso"|"complexo"} */
export function analisar_cores(img) {
  const pequena = miniatura(img, [110, 110]);
  const w = pequena.largura, h = pequena.altura;
  const pixels = new Array(w * h);
  for (let i = 0; i < w * h; i++) pixels[i] = [pequena.px[i * 3], pequena.px[i * 3 + 1], pequena.px[i * 3 + 2]];

  // 1) cor do fundo = mediana da borda da foto
  const borda = Math.max(2, Math.trunc(Math.min(w, h) * 0.05));
  const pixBorda = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x < borda || y < borda || x >= w - borda || y >= h - borda) pixBorda.push(pixels[y * w + x]);
    }
  }
  const fundo = [0, 1, 2].map((i) => {
    const canal = pixBorda.map((c) => c[i]).sort((a, b) => a - b);
    return canal[Math.floor(canal.length / 2)];
  });
  const dist = (a, b) => ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2) ** 0.5;
  let parecidos = 0;
  for (const p of pixBorda) if (dist(p, fundo) < 30) parecidos++;
  const fundoLiso = parecidos >= pixBorda.length * 0.6;
  const lFundo = _rgb_para_lab(fundo)[0];

  // 2) separa o produto do fundo
  let produto = [];
  if (fundoLiso) {
    for (const p of pixels) {
      if (dist(p, fundo) < 38) continue;
      if (lFundo > 80) {
        const lab = _rgb_para_lab(p);
        const croma = (lab[1] ** 2 + lab[2] ** 2) ** 0.5;
        if (croma < 7 && lab[0] > lFundo - 22) continue;
      }
      produto.push(p);
    }
    if (produto.length < pixels.length * 0.04) produto = new Array(50).fill(fundo);
  } else {
    for (let y = Math.trunc(h * 0.2); y < Math.trunc(h * 0.8); y++) {
      for (let x = Math.trunc(w * 0.2); x < Math.trunc(w * 0.8); x++) produto.push(pixels[y * w + x]);
    }
  }

  // 3) agrupa as cores do produto
  const tira = imagem(produto.length, 1, 3);
  produto.forEach((p, i) => tira.px.set(p, i * 3));
  const { paleta, indices } = quantizarMedianCut(tira, 6);
  const contagens = coresUsadas(indices);
  const total = contagens.reduce((s, [n]) => s + n, 0) || 1;
  const porNome = new Map();
  for (const [n, indice] of contagens) {
    const rgb = paleta[indice];
    const [nome, familia] = nomear_cor(rgb);
    if (!porNome.has(nome)) porNome.set(nome, { nome, familia, pct: 0.0, rgb, _peso: 0 });
    const item = porNome.get(nome);
    item.pct += (100.0 * n) / total;
    if (n > item._peso) { item._peso = n; item.rgb = rgb; }
  }
  const cores = [...porNome.values()].sort((a, b) => b.pct - a.pct);
  for (const c of cores) { delete c._peso; c.pct = round_py(c.pct); }
  return { cores, fundo: fundoLiso ? "liso" : "complexo" };
}

/** Compara a cor escrita na planilha com a análise da foto. Retorna [situacao, explicacao]. */
export function avaliar_cor(texto_planilha, analise) {
  const [esperadas, multi] = familias_da_planilha(texto_planilha);
  const familias = new Map();
  for (const c of analise.cores) familias.set(c.familia, (familias.get(c.familia) || 0) + c.pct);
  if (!familias.size) return [SITUACAO_ERRO, "Não foi possível ler as cores da foto"];
  let principal = null;
  for (const [f, p] of familias) if (principal === null || p > familias.get(principal)) principal = f;
  const nomePrincipal = analise.cores[0].nome;
  const acima = (lim) => new Set([...familias].filter(([, p]) => p >= lim).map(([f]) => f));
  const fortes = acima(20), presentes = acima(10);
  const detalhe = analise.cores.slice(0, 3).map((c) => `${c.nome} ${c.pct}%`).join(", ");
  const cruza = (a, b) => [...a].some((x) => b.has(x));

  if (!esperadas.size && !multi) return [SITUACAO_COR_DESCONHECIDA, `O programa não conhece a cor "${texto_planilha}". Foto: ${detalhe}`];

  if (multi) {
    if (acima(12).size >= 2) {
      if (!esperadas.size || cruza(esperadas, presentes)) return [SITUACAO_OK, `Produto de várias cores. Foto: ${detalhe}`];
    }
    if (esperadas.size && esperadas.has(principal)) return [SITUACAO_OK, `Foto: ${detalhe}`];
    return [SITUACAO_VERIFICAR, `Planilha diz várias cores/estampa. Foto: ${detalhe}`];
  }

  if (esperadas.has(principal)) return [SITUACAO_OK, `Foto: ${detalhe}`];
  if (cruza(esperadas, fortes)) return [SITUACAO_OK, `A cor aparece, mas a principal da foto é ${nomePrincipal}. Foto: ${detalhe}`];

  let parecida = false;
  for (const e of esperadas) if (vizinhas(principal, e)) parecida = true;
  if (parecida || cruza(esperadas, presentes)) return [SITUACAO_VERIFICAR, `Cor parecida, confira. Foto: ${detalhe}`];
  if (analise.fundo === "complexo") return [SITUACAO_VERIFICAR, `Foto com ambiente/fundo colorido, confira. Foto: ${detalhe}`];
  return [SITUACAO_DIVERGE, `A foto parece ${nomePrincipal}. Foto: ${detalhe}`];
}
