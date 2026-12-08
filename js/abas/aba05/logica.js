// Aba 05 - Configurador de Descrição: regras dos títulos e da base de informações
// (tradução fiel de abas/aba_05_configurador_descricao/logica.py e base_de_informacoes.py).
import { strip, splitEspacos, primeiroCaractere } from "../../nucleo/py.js";
import { limpar_celula } from "../../nucleo/texto.js";
import { proteger_do_excel } from "../../nucleo/excel.js";

export const MAX_LINHAS_CONFIG = 500;
export const MAX_LINHAS_BASE = 10000;

export function capitalizar(palavra) {
  if (!palavra) return palavra;
  const c = primeiroCaractere(palavra);
  return c.toUpperCase() + palavra.slice(c.length).toLowerCase();
}

export function contar_palavras(linhas) {
  const contagem = new Map();
  for (const linha of linhas) {
    const vistas = new Set();
    for (const palavra of splitEspacos(limpar_celula(linha))) {
      const chave = palavra.toUpperCase();
      if (vistas.has(chave)) continue;
      vistas.add(chave);
      contagem.set(chave, (contagem.get(chave) || 0) + 1);
    }
  }
  // Map guarda a ordem da 1ª aparição; sort é estável (empate = ordem em que apareceu)
  return [...contagem.entries()].sort((a, b) => b[1] - a[1]);
}

export function configurar_descricao(linha, selecionadas, qtd_depois) {
  const palavras = splitEspacos(limpar_celula(linha));
  const maiusculas = palavras.map((p) => p.toUpperCase());
  const posicoes = [];
  for (const sel of selecionadas) {
    const pos = maiusculas.indexOf(sel.toUpperCase());
    if (pos < 0) continue;
    if (!posicoes.includes(pos)) posicoes.push(pos);
  }
  if (!posicoes.length) return null;
  posicoes.sort((a, b) => a - b);
  const ultima = posicoes[posicoes.length - 1];
  const escolhidas = posicoes.map((p) => palavras[p]);
  for (let p = ultima + 1; p < Math.min(ultima + 1 + qtd_depois, palavras.length); p++) escolhidas.push(palavras[p]);
  return escolhidas.map(capitalizar).join(" ");
}

export function configurar_descricoes(linhas, selecionadas, qtd_depois) {
  const saida = [];
  let semPalavras = 0;
  for (const linha of linhas) {
    if (!strip(linha)) { saida.push(""); continue; }
    const nova = configurar_descricao(linha, selecionadas, qtd_depois);
    if (nova === null) { saida.push(""); semPalavras++; } else saida.push(proteger_do_excel(nova));
  }
  return [saida, semPalavras];
}

// ---------------- base de informações ----------------
export const chave_descricao = (texto) => limpar_celula(texto, true).toUpperCase();

/** itens: Map(chave -> {descricao, valor}) — é alterado. Devolve o resumo (igual ao Python). */
export function assimilar_informacoes(itens, descricoes, valores) {
  const resumo = { novas: 0, atualizadas: 0, iguais: 0, sem_valor: 0, sem_descricao: 0, conflitos: [] };
  const nesta = new Map();
  const total = Math.max(descricoes.length, valores.length);
  for (let i = 0; i < total; i++) {
    const descricao = limpar_celula(i < descricoes.length ? descricoes[i] : "", true);
    const valor = strip((i < valores.length ? valores[i] : "").split("\t").map((p) => limpar_celula(p)).join("\t"), "\t");
    if (!descricao && !valor) continue;
    if (!descricao) { resumo.sem_descricao++; continue; }
    if (!valor) { resumo.sem_valor++; continue; }
    const chave = chave_descricao(descricao);
    if (nesta.has(chave) && nesta.get(chave).valor !== valor) {
      resumo.conflitos.push(`Linha ${i + 1}: "${descricao}" aparece de novo com "${valor}" (antes era "${nesta.get(chave).valor}"). Ficou o da linha ${i + 1}.`);
    }
    nesta.set(chave, { descricao, valor });
  }
  for (const [chave, novo] of nesta) {
    if (!itens.has(chave)) resumo.novas++;
    else if (itens.get(chave).valor !== novo.valor) resumo.atualizadas++;
    else resumo.iguais++;
    itens.set(chave, novo);
  }
  return resumo;
}

export function buscar_informacoes(itens, linhas) {
  const saida = [], naoEncontradas = [];
  linhas.forEach((linha, i) => {
    if (!strip(linha)) { saida.push(""); return; }
    const chave = chave_descricao(linha);
    if (itens.has(chave)) saida.push(itens.get(chave).valor);
    else { saida.push(""); naoEncontradas.push(i + 1); }
  });
  return [saida, naoEncontradas];
}

// No site a base fica guardada no próprio navegador (localStorage), no MESMO formato JSON do
// arquivo ~/.westsup/base_informacoes.json do programa — dá para importar e exportar esse arquivo.
const CHAVE_LS = "westsup.base_informacoes";

export function baseDeJson(texto) {
  const dados = JSON.parse(texto);
  return [dados.nome || "Cor", new Map(Object.entries(dados.itens || {}))];
}
export const baseParaJson = (nome, itens) => JSON.stringify({ nome, itens: Object.fromEntries(itens) }, null, 1);

export function carregar_base() {
  try {
    const t = localStorage.getItem(CHAVE_LS);
    return t ? baseDeJson(t) : ["Cor", new Map()];
  } catch { return ["Cor", new Map()]; }
}
export function salvar_base(nome, itens) { localStorage.setItem(CHAVE_LS, baseParaJson(nome, itens)); }
