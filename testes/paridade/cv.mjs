// Confere js/nucleo/cv.js com as respostas do OpenCV gravadas por cv_python.py.
// Uso: node testes/paridade/cv.mjs <pasta> [funcao]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as cv from "../../js/nucleo/cv.js";

const pasta = process.argv[2];
const so = process.argv[3];
const casos = JSON.parse(readFileSync(join(pasta, "casos.json"), "utf8"));
const TIPOS = { uint8: Uint8Array, float32: Float32Array, int32: Int32Array };

function ler(e) {
  const b = readFileSync(join(pasta, e.arq));
  const T = TIPOS[e.tipo];
  const d = new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  return { w: e.w, h: e.h, c: e.c, d };
}

function rodar(f, p, ent) {
  switch (f) {
    case "medianBlur": return [cv.medianBlur(ent[0], p.k)];
    case "gaussianBlur": return [cv.gaussianBlur(ent[0], p.sigma)];
    case "sobel8": return [cv.sobel8(ent[0], p.dx)];
    case "erode": return [cv.erode(ent[0], p.k)];
    case "dilate": return [cv.dilate(ent[0], p.k)];
    case "componentes": { const r = cv.componentes(ent[0], p.viz); return [{ d: r.rotulos }, { d: r.areas }]; }
    case "componentesSo": { const r = cv.componentes(ent[0], p.viz); return [{ d: r.rotulos }]; }
    case "distanceTransform3": return [cv.distanceTransform3(ent[0])];
    case "watershed": return [cv.watershed(ent[0], ent[1])];
    case "pyrDown": return [cv.pyrDown(ent[0])];
    case "pyrUp": return [cv.pyrUp(ent[0], p.dw, p.dh)];
    case "resizeLinearF32": return [cv.resizeLinearF32(ent[0], p.dw, p.dh)];
    case "resizeLinearU8": return [cv.resizeLinearU8(ent[0], p.dw, p.dh)];
    case "resizeAreaF32": return [cv.resizeAreaF32(ent[0], p.dw, p.dh)];
  }
  throw new Error("função desconhecida " + f);
}

// rótulos: os mesmos pedaços, com a numeração que for (o fundo é sempre 0)
function mesmosPedacos(cvR, jsR, cvA, jsA) {
  if (cvR.length !== jsR.length) return "tamanho";
  const ida = new Map(), volta = new Map();
  for (let i = 0; i < cvR.length; i++) {
    const a = cvR[i], b = jsR[i];
    if ((a === 0) !== (b === 0)) return `fundo diferente em i=${i}`;
    if (ida.has(a) ? ida.get(a) !== b : volta.has(b)) return `pedaço diferente em i=${i}`;
    ida.set(a, b); volta.set(b, a);
  }
  if (cvA) {
    if (cvA.length !== jsA.length) return `qtd de pedaços ${cvA.length} != ${jsA.length}`;
    if (cvA[0] !== jsA[0]) return `área do fundo ${cvA[0]} != ${jsA[0]}`;
    for (const [a, b] of ida) if (cvA[a] !== jsA[b]) return `área do pedaço ${a}`;
  }
  return null;
}
// distâncias: com IPP o OpenCV soma em float32 numa ordem que muda o último bit em alguns pixels; o motor só
// compara a distância com 6, 8, 10 e 15, e nenhuma soma de 0.955 e 1.3693 chega a 0,01 desses números
function mesmasDistancias(cvD, jsD) {
  if (cvD.length !== jsD.length) return "tamanho";
  for (let i = 0; i < cvD.length; i++) {
    if (Math.abs(cvD[i] - jsD[i]) > 1e-3 * Math.max(1, cvD[i])) return `i=${i}: cv=${cvD[i]} js=${jsD[i]}`;
    for (const t of [6, 8, 10, 15]) if ((cvD[i] > t) !== (jsD[i] > t)) return `limite ${t} em i=${i}`;
  }
  return null;
}

const resumo = {};
for (const caso of casos) {
  if (so && caso.funcao !== so) continue;
  const ent = caso.entradas.map(ler);
  const esperado = caso.saidas.map(ler);
  let obtido;
  try { obtido = rodar(caso.funcao, caso.params, ent); } catch (e) { obtido = null; console.log("ERRO", caso.funcao, e.message); }
  const r = (resumo[caso.funcao] ??= { casos: 0, iguais: 0, dif: 0, total: 0, max: 0, ex: null });
  r.casos++;
  let igual = true;
  const especial = caso.funcao.startsWith("componentes") ? mesmosPedacos(esperado[0].d, obtido?.[0]?.d ?? [], esperado[1]?.d, obtido?.[1]?.d)
    : caso.funcao === "distanceTransform3" ? mesmasDistancias(esperado[0].d, obtido?.[0]?.d ?? []) : undefined;
  if (especial !== undefined) {
    if (especial === null) r.iguais++;
    else r.ex ??= `${caso.funcao} ${esperado[0].w}x${esperado[0].h}: ${especial}`;
    continue;
  }
  esperado.forEach((es, k) => {
    const ob = obtido?.[k]?.d;
    if (!ob || ob.length !== es.d.length) { igual = false; r.ex ??= `${caso.funcao} ${JSON.stringify(caso.params)} ${es.w}x${es.h}x${es.c}: tamanho ${ob?.length} != ${es.d.length}`; return; }
    for (let i = 0; i < es.d.length; i++) {
      r.total++;
      const a = es.d[i], b = ob[i];
      if (a !== b && !(Number.isNaN(a) && Number.isNaN(b))) {
        r.dif++; igual = false;
        const df = Math.abs(a - b);
        if (df > r.max) r.max = df;
        r.ex ??= `${caso.funcao} ${JSON.stringify(caso.params)} ${es.w}x${es.h}x${es.c} i=${i} (x=${Math.floor(i / es.c) % es.w}, y=${Math.floor(i / es.c / es.w)}, ch=${i % es.c}): cv=${a} js=${b}`;
      }
    }
  });
  if (igual) r.iguais++;
}
let tudo = true;
for (const [f, r] of Object.entries(resumo)) {
  if (r.iguais !== r.casos) tudo = false;
  console.log(`${f.padEnd(20)} ${r.iguais}/${r.casos} casos idênticos; ${r.dif}/${r.total} valores diferentes, dif. máx ${r.max}`);
  if (r.ex) console.log("   ex.:", r.ex);
}
console.log(tudo ? "TUDO IDÊNTICO" : "HÁ DIFERENÇAS");
process.exitCode = tudo ? 0 : 1;
