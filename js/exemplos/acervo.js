// Fotos dos exemplos: acervo do Cooper Hewitt, Smithsonian Design Museum, em domínio público (CC0). A origem de cada
// uma está em midia/exemplos/FONTES.md. Códigos, nomes e cores são fictícios.
// [código, produto, linha, cor, quantas fotos]: os arquivos são CÓDIGO_1.jpg, CÓDIGO_2.jpg... e a miniatura fica em mini/.
export const PRODUTOS = [
  ["POL-0909", "Poltrona", "Concha", "Azul", 3], ["CAD-1020", "Cadeira", "Traço", "Amarelo", 3], ["CAD-1034", "Cadeira", "Pétala", "Vermelho", 3],
  ["CAD-1047", "Cadeira", "Lume", "Branco", 1], ["CAD-1105", "Cadeira", "Trama", "Grafite", 1], ["POL-0921", "Poltrona", "Brisa", "Preto", 1],
  ["CAD-1118", "Cadeira", "Arco", "Marrom", 1], ["COM-1801", "Cômoda", "Vale", "Marrom", 1], ["COM-1815", "Cômoda", "Serra", "Caramelo", 1],
  ["VAS-0415", "Vaso", "Gota", "Azul", 1], ["POL-0936", "Poltrona", "Ninho", "Amarelo", 6], ["VAS-0422", "Vaso", "Barro", "Azul-marinho", 1],
  ["VAS-0431", "Vaso", "Brasa", "Vermelho", 1], ["VAS-0439", "Vaso", "Lira", "Dourado", 1], ["CAD-1133", "Cadeira", "Balanço", "Natural", 4],
  ["POL-0944", "Poltrona", "Duna", "Verde", 4], ["CAD-1141", "Cadeira", "Laço", "Natural", 5], ["CAD-1152", "Cadeira", "Dobra", "Marrom", 4],
  ["CAD-1160", "Cadeira", "Escrita", "Natural", 3], ["BAN-0117", "Banco", "Curva", "Marrom", 3], ["ESC-2203", "Escrivaninha", "Orla", "Marrom", 5],
  ["ESC-2216", "Escrivaninha", "Vão", "Marrom", 4], ["POL-0957", "Poltrona", "Junco", "Marrom", 5], ["CAD-1187", "Cadeira", "Nuvem", "Azul", 2],
  ["CAD-1193", "Cadeira", "Farol", "Marrom", 2], ["CAD-1201", "Cadeira", "Lua", "Vermelho", 2], ["CAD-1214", "Cadeira", "Haste", "Marrom", 2],
  ["CAD-1220", "Cadeira", "Véu", "Marrom", 2], ["POL-0963", "Poltrona", "Folha", "Preto", 1], ["ARM-3107", "Armário", "Trama", "Marrom", 1],
  ["MES-0310", "Mesa", "Prumo", "Marrom", 1], ["ARM-3112", "Armário", "Degrau", "Preto", 1], ["CAD-1236", "Cadeira", "Régua", "Preto", 1],
  ["POL-0999", "Poltrona", "Remo", "Marrom", 1], ["CAD-1255", "Cadeira", "Flor", "Vinho", 1], ["ARM-3126", "Armário", "Costura", "Preto", 1],
  ["VAS-0446", "Vaso", "Névoa", "Lilás", 1], ["VAS-0453", "Vaso", "Lago", "Azul", 1], ["VAS-0467", "Vaso", "Areia", "Terracota", 1],
  ["VAS-0478", "Vaso", "Porto", "Azul", 1], ["VAS-0484", "Vaso", "Cacau", "Marrom", 1], ["CAD-1262", "Cadeira", "Nó", "Marrom", 1],
  ["POL-0975", "Poltrona", "Pátio", "Preto", 1], ["POL-0988", "Poltrona", "Canto", "Azul", 1], ["BAN-0102", "Banco", "Praia", "Cinza", 1],
  ["BAN-0125", "Banco", "Ripa", "Preto", 1], ["SOF-2210", "Sofá", "Lina", "Vinho", 1], ["ESC-2229", "Escrivaninha", "Ponte", "Marrom", 1],
];

/** Conferência automática: [foto, cor na planilha]. A última cor está errada de propósito, para a conferência pegar. */
export const CONFERIR = [
  ["POL-0909_1.jpg", "Azul"], ["CAD-1047_1.jpg", "Branco"], ["CAD-1105_1.jpg", "Grafite"], ["CAD-1118_1.jpg", "Marrom"], ["COM-1801_1.jpg", "Marrom"], ["COM-1815_1.jpg", "Caramelo"],
  ["VAS-0415_1.jpg", "Azul"], ["VAS-0431_1.jpg", "Vermelho"], ["VAS-0422_1.jpg", "Azul-marinho"], ["VAS-0439_1.jpg", "Dourado"], ["CAD-1133_4.jpg", "Natural"], ["CAD-1034_1.jpg", "Verde"],
];

/** Ajustando Stills: [foto, cor na planilha]. O Verde está errado de propósito. */
export const STILLS = [
  ["POL-0909_1.jpg", "Azul"], ["CAD-1020_1.jpg", "Madeira"], ["CAD-1034_1.jpg", "Verde"], ["CAD-1047_1.jpg", "Branco"], ["CAD-1105_1.jpg", "Grafite"], ["POL-0921_1.jpg", "Grafite"],
  ["CAD-1118_1.jpg", "Marrom"], ["COM-1801_1.jpg", "Marrom"], ["COM-1815_1.jpg", "Caramelo"], ["VAS-0415_1.jpg", "Azul"], ["POL-0936_1.jpg", "Madeira"], ["VAS-0422_1.jpg", "Azul-marinho"],
];

/** Ajustando vistas. */
export const VISTAS = [
  "POL-0936_5.jpg", "CAD-1220_2.jpg", "POL-0963_1.jpg", "CAD-1187_2.jpg", "CAD-1193_2.jpg", "CAD-1201_2.jpg",
  "ESC-2203_5.jpg", "ARM-3107_1.jpg", "MES-0310_1.jpg", "ARM-3112_1.jpg", "POL-0936_3.jpg", "CAD-1214_2.jpg",
];

/** Vitrine. */
export const VITRINE = [
  "POL-0944_1.jpg", "POL-0944_2.jpg", "POL-0944_3.jpg", "POL-0944_4.jpg", "POL-0936_1.jpg", "POL-0936_2.jpg",
  "POL-0936_4.jpg", "POL-0936_6.jpg", "CAD-1141_1.jpg", "CAD-1141_3.jpg", "CAD-1141_4.jpg", "CAD-1141_5.jpg",
  "CAD-1152_1.jpg", "CAD-1152_2.jpg", "CAD-1152_3.jpg", "CAD-1160_1.jpg", "CAD-1160_2.jpg", "CAD-1160_3.jpg",
  "BAN-0117_1.jpg", "BAN-0117_2.jpg", "BAN-0117_3.jpg", "CAD-1133_1.jpg", "CAD-1133_2.jpg", "CAD-1133_3.jpg",
  "POL-0909_1.jpg", "POL-0909_2.jpg", "POL-0909_3.jpg", "CAD-1020_1.jpg", "CAD-1020_2.jpg", "CAD-1020_3.jpg",
  "CAD-1034_1.jpg", "CAD-1034_2.jpg", "CAD-1034_3.jpg",
];

/** Renomeando vistas. */
export const ORDENAR = [
  "ESC-2203_1.jpg", "ESC-2203_2.jpg", "ESC-2203_3.jpg", "ESC-2203_4.jpg", "ESC-2216_1.jpg", "ESC-2216_2.jpg",
  "ESC-2216_3.jpg", "ESC-2216_4.jpg", "POL-0957_2.jpg", "POL-0957_3.jpg", "POL-0957_4.jpg", "POL-0957_5.jpg",
];

/** Separando vistas: em cada produto, a foto inteira e depois a de detalhe. */
export const SEPARAR = [
  "POL-0936_4.jpg", "POL-0936_5.jpg", "CAD-1152_2.jpg", "CAD-1152_4.jpg", "CAD-1187_1.jpg", "CAD-1187_2.jpg",
  "CAD-1193_1.jpg", "CAD-1193_2.jpg", "CAD-1201_1.jpg", "CAD-1201_2.jpg", "CAD-1214_1.jpg", "CAD-1214_2.jpg",
];

/** Engordando Imagens. */
export const ENGORDAR = [
  "CAD-1236_1.jpg", "POL-0999_1.jpg", "CAD-1255_1.jpg", "ARM-3126_1.jpg", "CAD-1152_1.jpg", "CAD-1141_2.jpg",
  "VAS-0446_1.jpg", "VAS-0453_1.jpg", "VAS-0467_1.jpg", "VAS-0478_1.jpg", "VAS-0484_1.jpg", "VAS-0422_1.jpg",
];
