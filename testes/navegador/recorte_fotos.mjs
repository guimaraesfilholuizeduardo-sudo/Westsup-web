// Recorta fotos reais dos exemplos com "Limpar vãos" e confere pontos: o fundo por dentro do móvel sai, o brilho do verniz fica.
// Uso: PW="$(npm root -g)/playwright" node testes/navegador/recorte_fotos.mjs
import { abrirSite } from "./comum.mjs";
// foto: [pontos que são fundo], [pontos que são produto]
const CASOS = {
  "POL-0936_1.jpg": [[[260, 266], [309, 259], [361, 321], [20, 20]], [[240, 400], [290, 215]]],
  "CAD-1118_1.jpg": [[[269, 294], [350, 317], [300, 335], [258, 200], [220, 315]], [[300, 400]]],
  "CAD-1105_1.jpg": [[[296, 302], [379, 294], [308, 349]], [[230, 210]]],
  "COM-1815_1.jpg": [[[350, 520], [300, 540]], [[350, 300], [350, 150]]],
  "VAS-0422_1.jpg": [[[20, 300]], [[244, 260], [300, 250], [375, 397]]],
};
const { pg, erros, fechar } = await abrirSite({ largura: 800, altura: 600 });
let falhas = 0;
await Promise.all(Object.entries(CASOS).map(async ([nome, [fundo, produto]]) => {
  const r = await pg.evaluate(async ([nome, pts]) => {
    const arquivo = await (await fetch(`midia/exemplos/${nome}`)).blob();
    const w = new Worker("./js/abas/aba06/trabalhador_ajuste.js", { type: "module" });
    const { usar_mascara } = await import("./js/abas/aba06/logica_fundo_branco.js");
    const d = await new Promise((ok) => { w.onmessage = (e) => ok(e.data); w.postMessage({ id: 1, tipo: "analisar", arquivo, sens: 95, vaos: true }); });
    w.terminate();
    const m = usar_mascara(d.mascara);
    return pts.map(([x, y]) => (m.px[y * m.largura + x] > 127 ? 1 : 0));
  }, [nome, [...fundo, ...produto]]);
  const certo = r.every((v, i) => v === (i < fundo.length ? 0 : 1));
  if (!certo) falhas++;
  console.log(certo ? "OK   " : "FALHA", nome, r.join(" "));
}));
await fechar();
console.log("erros:", erros.length ? erros : "nenhum", "| falhas:", falhas);
process.exit(falhas || erros.length ? 1 : 0);
