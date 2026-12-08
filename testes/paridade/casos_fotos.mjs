// Casos de teste dos nomes de fotos (núcleo de fotos e aba 04).
const PEDACOS = ["7893024204584", "3064", "100", "_", "_", "_", "1", "2", "01", "02", "001", "10", "99", "123", "0110",
  " ", " ", "  ", "-", ".", "(", ")", "(2)", " (3)", "Verso", "verso", "Dobra", "AMB", "STILL", "Copia", "copy", "SKU",
  "MESA", "234A8899N00", "HNV.PR", "/", "\\", "'", "\"", "²", "٣", " ", "​", "x", "É", "ç"];
const NOMES_REAIS = ["3064_100_1", "2113_101_4", "3064_100", "00087_0110_99_1_0101_02", "7893024204584_1",
  "7893024204584_Dobra", "7893024204584 Verso 2", "7893024507685 (3)", "7893024204584_01 (1)", "234A8899N00_verso_02",
  "SKU_MESA-01_2", "MESA-01", "MESA.3", "X_2", "01 - Copia", "AMB 3", "foto_10", "foto_2"];
const EXTS = [".jpg", ".JPG", ".jpeg", ".png", ".webp", ".txt", ".heic", "", ".tif", ".gif"];

function gerador(semente) {
  let s = semente >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function casosDeFotos(qtd) {
  const r = gerador(42);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const nome = () => (r() < 0.3 ? pick(NOMES_REAIS) : Array.from({ length: 1 + Math.floor(r() * 6) }, () => pick(PEDACOS)).join(""));
  const casos = [];
  const add = (f, args) => casos.push({ f, args });
  for (const n of NOMES_REAIS) { add("referencia_da_foto", [n, false]); add("referencia_da_foto", [n, true]); }
  add("montar_plano", [["234_01.jpg", "234.jpg", "999_1.jpg"], ["234"], ["SOFA"]]);
  for (let k = 0; k < qtd; k++) {
    const n = nome();
    add("referencia_da_foto", [n, r() < 0.5]);
    add("separar_sufixo", [n]);
    add("chave_codigo", [n]);
    add("normalizar_codigo", [r() < 0.3 ? "7893024507685.0" : n]);
    add("_numero_de_foto", [pick(["1", "01", "001", "100", "²", "٣", "12", ""])]);
    // nomes de arquivo de verdade no Windows não têm "\\" (o teste roda no Linux, onde o Python não o trata como pasta)
    const arquivos = Array.from({ length: Math.floor(r() * 8) }, () => (nome() + pick(EXTS)).replaceAll("\\", "-"));
    const refs = Array.from({ length: Math.floor(r() * 4) }, () => (r() < 0.5 ? nome() : arquivos.length ? arquivos[0].split(/[._ ]/)[0] : nome()));
    const novos = Array.from({ length: Math.floor(r() * 4) }, () => pick(["SOFA", "MESA/2", "a:b", "", "Novo Nome", "X"]));
    add("montar_plano", [arquivos, refs, novos]);
    if (k % 5 === 0) {
      const pastas = Array.from({ length: 1 + Math.floor(r() * 3) }, () => {
        const vistos = new Set();
        return Array.from({ length: Math.floor(r() * 7) }, () => (nome() + pick(EXTS)).replaceAll("/", "-").replaceAll("\\", "-"))
          .filter((x) => x && x !== "." && x !== ".." && !vistos.has(x.toLowerCase()) && vistos.add(x.toLowerCase()));
      });
      add("__indexar", [pastas]);
    }
    add("__ordenar_natural", [Array.from({ length: Math.floor(r() * 6) }, () => nome().replace(/[²٣]/g, "7"))]);
  }
  return casos;
}
