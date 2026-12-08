// Aba 01 - Concat de Tamanhos: a tela (equivalente a abas/aba_01_concat_tamanhos/interface.py).
//   Modo 1 · CONCAT DE TAMANHOS: nome de cada medida + uma caixa de colagem por medida + SAÍDA.
//   Modo 2 · FILTER SG: letras + unidade, ENTRADA (resultado do Modo 1) e SAÍDA.
import { el, botao, grupo, subabas } from "../../ui/dom.js";
import { CaixaTexto, GrupoRolagem, copiarParaExcel } from "../../ui/caixa_texto.js";
import { info, aviso, perguntar } from "../../ui/dialogos.js";
import { limpar_linhas, MAX_LINHAS } from "../../nucleo/texto.js";
import { strip, primeiroCaractere, upper } from "../../nucleo/py.js";
import { modo1_concat, modo2_filter, MAX_MEDIDAS } from "./logica.js";

export function montar({ nome, fechar }) {
  const sa = subabas();
  const raiz = el("div.aba", {},
    el("div.topo-aba", {}, el("h2", {}, nome), botao("✕  Fechar aba", fechar)), sa.raiz);

  // ---------------- MODO 1 ----------------
  const f1 = sa.adicionar("Modo 1 · CONCAT DE TAMANHOS");
  const m1Unid = el("input", { type: "text", value: "cm", size: 8 });
  const lblQtd = el("span.sub");
  const cfgCampos = el("div", { style: { display: "grid", gridAutoFlow: "column", gridTemplateRows: "repeat(3, auto)", gap: "6px 18px", justifyContent: "start" } });
  f1.append(grupo("Configuração",
    el("div.linha", {}, "Unidade (depois do valor):", m1Unid,
      el("span", { style: { width: "16px" } }), botao("＋  Adicionar medida", () => adicionarCampo("")),
      botao("－  Remover última", removerCampo), lblQtd),
    el("div.sub", { style: { margin: "8px 0 4px" } }, "Nome de cada medida (texto antes dos ':'). Deixe em branco para ignorar."),
    cfgCampos));
  f1.append(el("div.sub", { style: { margin: "10px 0 6px" } },
    "Cole cada coluna do Excel no campo correspondente. A linha 1 de cada campo vira a linha 1 da saída."));
  const area1 = el("div", { style: { display: "flex", gap: "6px", flex: "1", minHeight: "260px" } });
  f1.append(area1);

  const g1 = new GrupoRolagem();
  const rot = [];   // {input, rotulo}
  const ins = [];   // CaixaTexto
  const out1 = new CaixaTexto("SAÍDA (pronta para colar no Excel)");
  g1.adicionar(out1);

  function adicionarCampo(nomeCampo) {
    const i = rot.length;
    if (i >= MAX_MEDIDAS) { info(`O máximo é ${MAX_MEDIDAS} medidas.`); return; }
    const input = el("input", { type: "text", value: nomeCampo, size: 20, oninput: atualizarTitulos });
    const rotulo = el("label.linha", {}, `Campo ${i + 1}:`, input);
    cfgCampos.append(rotulo);
    rot.push({ input, rotulo });
    const caixa = new CaixaTexto("", { aoCtrlEnter: gerar1 });
    g1.adicionar(caixa);
    ins.push(caixa);
    reorganizar();
    if (!nomeCampo) input.focus();
  }

  async function removerCampo() {
    if (rot.length <= 1) { info("É preciso ter pelo menos uma medida."); return; }
    const caixa = ins[ins.length - 1];
    if (strip(caixa.obter())) {
      if (!await perguntar(`O Campo ${ins.length} tem conteúdo colado. Remover mesmo assim?`)) return;
    }
    rot.pop().rotulo.remove();
    ins.pop();
    g1.remover(caixa);
    caixa.raiz.remove();
    reorganizar();
  }

  function reorganizar() {
    const n = ins.length;
    area1.replaceChildren(...ins.map((c) => { c.raiz.style.flex = "1"; return c.raiz; }), out1.raiz);
    out1.raiz.style.flex = String(Math.max(3, n));
    out1.raiz.style.marginLeft = "4px";
    lblQtd.textContent = `${n} medida(s)`;
    atualizarTitulos();
  }

  function atualizarTitulos() {
    rot.forEach(({ input }, i) => {
      const nm = strip(input.value);
      ins[i].definirTitulo(nm ? `${i + 1} · ${nm}` : `${i + 1} · (ignorado)`);
    });
  }

  async function gerar1() {
    const rotulos = [], colunas = [];
    rot.forEach(({ input }, i) => {
      const r = strip(input.value);
      if (!r) return;
      rotulos.push(r);
      colunas.push(limpar_linhas(ins[i].obter()));
    });
    if (!rotulos.length) { info("Preencha o nome de pelo menos um campo na Configuração."); return; }
    if (!colunas.some((c) => c.length)) { info("Cole algum conteúdo nos campos primeiro."); return; }
    for (let k = 0; k < rotulos.length; k++) {
      if (colunas[k].length > MAX_LINHAS) {
        aviso(`O campo "${rotulos[k]}" tem ${colunas[k].length} linhas. O limite é ${MAX_LINHAS}.\nReduza a seleção e cole novamente.`);
        return;
      }
    }
    const tamanhos = new Set(colunas.map((c) => c.length));
    if (tamanhos.size > 1) {
      const detalhe = rotulos.map((r, k) => `\n  • ${r}: ${colunas[k].length} linhas`).join("");
      if (!await perguntar("Os campos têm quantidades de linhas diferentes:" + detalhe +
        "\n\nOs valores que faltarem ficarão em branco. Gerar mesmo assim?")) return;
    }
    const saida = modo1_concat(colunas, rotulos, strip(m1Unid.value));
    out1.definir(saida);
    receberDoModo1(rotulos, saida);
  }

  function limpar1() { ins.forEach((c) => c.limpar()); out1.limpar(); }

  for (const n of ["Largura", "Altura", "Profundidade"]) adicionarCampo(n);
  f1.append(el("div.barra", {}, botao("Gerar", gerar1, "primario"), botao("Copiar resultado", () => copiarParaExcel(out1)),
    botao("Limpar", limpar1), el("span.sub.dir", {}, "Ctrl+Enter também gera")));

  // ---------------- MODO 2 ----------------
  const f2 = sa.adicionar("Modo 2 · FILTER SG");
  const m2Qtd = el("select", {}, Array.from({ length: MAX_MEDIDAS }, (_, i) => el("option", { value: i + 1 }, String(i + 1))));
  m2Qtd.value = "3";
  const m2Unid = el("input", { type: "text", value: "cm", size: 8 });
  const padrao = ["L", "A", "P"];
  const letras = Array.from({ length: MAX_MEDIDAS }, (_, i) => {
    const input = el("input", { type: "text", value: padrao[i] || "", size: 3, style: { textAlign: "center", width: "40px" } });
    return { input, caixa: el("span.linha", { style: { gap: "3px" } }, el("span.sub", {}, String(i + 1)), input) };
  });
  const atualizarLetras = () => letras.forEach((l, i) => { l.caixa.style.display = i < Number(m2Qtd.value) ? "" : "none"; });
  m2Qtd.addEventListener("change", atualizarLetras);
  atualizarLetras();
  f2.append(grupo("Configuração",
    el("div.linha", {}, "Quantidade de variações:", m2Qtd, el("span", { style: { width: "16px" } }), "Unidade final:", m2Unid),
    el("div.linha", { style: { marginTop: "8px" } }, "Letras das variações:", ...letras.map((l) => l.caixa))));
  f2.append(el("div.sub", { style: { margin: "10px 0 6px" } }, "Cole aqui o resultado do Modo 1. Saída: L 240 X A 78 X P 105 cm"));
  const in2 = new CaixaTexto("ENTRADA (resultado do Modo 1)", { aoCtrlEnter: () => gerar2() });
  const out2 = new CaixaTexto("SAÍDA (pronta para colar no Excel)");
  const g2 = new GrupoRolagem(); g2.adicionar(in2); g2.adicionar(out2);
  in2.raiz.style.flex = out2.raiz.style.flex = "1";
  f2.append(el("div", { style: { display: "flex", gap: "12px", flex: "1", minHeight: "260px" } }, in2.raiz, out2.raiz));
  f2.append(el("div.barra", {}, botao("Gerar", () => gerar2(), "primario"), botao("Copiar resultado", () => copiarParaExcel(out2)),
    botao("Limpar", () => { in2.limpar(); out2.limpar(); }), el("span.sub.dir", {}, "Ctrl+Enter também gera")));

  function receberDoModo1(rotulos, saida) {
    m2Qtd.value = String(Math.max(1, Math.min(rotulos.length, MAX_MEDIDAS)));
    letras.forEach((l, i) => { l.input.value = i < rotulos.length ? upper(primeiroCaractere(rotulos[i])) : ""; });
    atualizarLetras();
    m2Unid.value = strip(m1Unid.value);
    in2.definir(saida);
    gerar2(true);
  }

  function gerar2(silencioso = false) {
    const linhas = limpar_linhas(in2.obter());
    if (!linhas.length) { if (!silencioso) info("Cole algum conteúdo na entrada primeiro."); return; }
    if (linhas.length > MAX_LINHAS) {
      aviso(`Você colou ${linhas.length} linhas. O limite é ${MAX_LINHAS}.\nReduza a seleção e cole novamente.`);
      return;
    }
    const ls = letras.slice(0, Number(m2Qtd.value)).map((l) => strip(l.input.value)).filter((x) => x);
    if (!ls.length) { if (!silencioso) info("Preencha pelo menos uma letra na Configuração."); return; }
    const [saida, erros] = modo2_filter(linhas, ls, strip(m2Unid.value));
    out2.definir(saida);
    if (erros) {
      aviso(`${erros} linha(s) não bateram com o formato esperado e ficaram como #ERRO.\nConfira se a quantidade de variações é a mesma usada no Modo 1.`);
    }
  }

  return raiz;
}
