// Aba 07 - Renomear para Subir: o plano "referência -> ID" (equivalente a abas/aba_07_renomear_para_subir/logica.py).
// planejar_ids() monta a prévia e o plano sem mexer em nenhum arquivo; a gravação fica em tela.js.
import { normalizar_codigo, CARACTERES_PROIBIDOS, _chave_natural, compararListas } from "../../nucleo/fotos.js";
import { comparar } from "../../nucleo/py.js";
import {
  analisar_referencia, parece_notacao_cientifica, ligar_fotos_as_linhas, achar_fotos_repetidas,
  chave_gtin, gtin_valido, DIGITOS_CODIGO_DE_BARRAS, basename,
} from "../../nucleo/ligacao_de_nomes.js";

const soAlgarismos = (s) => /^[0-9]+$/.test(s);
const dois = (n, largura = 2) => String(n).padStart(largura, "0");

/** Compara tuplas do Python (listas de chave natural, números e textos). */
function compararTupla(a, b) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const x = a[i], y = b[i];
    let c;
    if (Array.isArray(x)) c = compararListas(x, y);
    else if (typeof x === "string") c = comparar(x, y);
    else c = x === y ? 0 : x < y ? -1 : 1;
    if (c) return c;
  }
  return a.length - b.length;
}

/** Decide o nome novo de cada foto de uma linha: [[achado, nome_novo]], modo, motivo. */
export function numerar_fotos(fotos, novo_id) {
  const numeradas = fotos.filter((f) => f.numero !== null);
  const semNumero = fotos.filter((f) => f.numero === null);
  let motivo = "";
  if (fotos.some((f) => f.copia !== null)) motivo = "o fornecedor numerou com (1), (2)… de download/cópia";
  else if (new Set(numeradas.map((f) => f.numero)).size !== numeradas.length) motivo = "há números de foto repetidos";
  else if (semNumero.some((f) => !(f.exato || f.descricao))) motivo = "há fotos sem número";
  else if (new Set(semNumero.map((f) => (f.descricao || "").toLowerCase())).size !== semNumero.length) motivo = "há mais de uma foto sem número";
  if (!motivo) {
    const nomes = fotos.map((f) => {
      const sufixo = f.numero !== null ? `_${dois(f.numero)}` : f.descricao ? "_" + f.descricao : "";
      return [f, novo_id + sufixo + f.ext];
    });
    nomes.sort((a, b) => compararListas(_chave_natural(a[1]), _chave_natural(b[1])));
    return [nomes, "manter", ""];
  }
  const ordem = [...fotos].sort((a, b) => compararTupla(
    [_chave_natural(a.serie), a.numero || 0, a.copia || 0, a.n_pasta, _chave_natural(a.nome)],
    [_chave_natural(b.serie), b.numero || 0, b.copia || 0, b.n_pasta, _chave_natural(b.nome)]));
  const largura = ordem.length > 99 ? 3 : 2;
  return [ordem.map((f, n) => [f, `${novo_id}_${dois(n + 1, largura)}${f.ext}`]), "sequencia", motivo];
}

const chave_do_id = (novo) => (soAlgarismos(novo) && novo.length >= DIGITOS_CODIGO_DE_BARRAS ? chave_gtin(novo) : novo.toLowerCase());

/** O que foi aprovado numa linha "conferir": se qualquer coisa mudar, a aprovação deixa de valer. */
export const chave_de_aprovacao = (item) => JSON.stringify([item.linha, item.ref, item.id, item.fotos]);

/**
 * Monta a prévia e o plano (igual ao planejar_ids do programa).
 * fotos: [[caminho, n_pasta, tamanho]] como o listar_fotos_das_pastas; resumo(caminho) -> Promise<hash>.
 * Devolve {linhas, plano, extras}.
 */
export async function planejar_ids(fotos, refs, ids, aprovadas = new Set(), resumo = null) {
  const total = Math.max(refs.length, ids.length);
  const linhas = [];
  for (let i = 0; i < total; i++) {
    const ref = i < refs.length ? normalizar_codigo(refs[i]) : "";
    let novo = i < ids.length ? normalizar_codigo(ids[i]) : "";
    if (novo && (novo.includes("/") || novo.includes("\\"))) novo = novo.replace(/[/\\]/g, "_");
    linhas.push({ linha: i + 1, ref, id: novo, estado: "", situacao: "", ok: false, aprovada: false,
      fotos: [], nota_foto: {}, fora: [], notas: [] });
  }

  // ---- 1) conferência das linhas coladas ----
  const analise = new Map(), idsPorRef = new Map(), refsPorId = new Map(), primeiraDaRef = new Map();
  for (const item of linhas) {
    if (!item.ref) continue;
    analise.set(item.linha, analisar_referencia(item.ref));
    const chave = analise.get(item.linha).chave;
    if (!idsPorRef.has(chave)) idsPorRef.set(chave, new Set());
    idsPorRef.get(chave).add(item.id ? chave_do_id(item.id) : "");
    if (item.id && chave) {
      const k = chave_do_id(item.id);
      if (!refsPorId.has(k)) refsPorId.set(k, new Map());
      if (!refsPorId.get(k).has(chave)) refsPorId.get(k).set(chave, item.linha);
    }
  }
  const participantes = [];
  for (const item of linhas) {
    const { ref, id: novo } = item;
    if (!ref && !novo) continue;
    let erro = "";
    const chave = ref ? analise.get(item.linha).chave : "";
    if (!ref) erro = "Sem referência";
    else if (parece_notacao_cientifica(ref) || (novo && parece_notacao_cientifica(novo))) {
      erro = "Número estragado pelo Excel (ex.: 7,89E+12)";
      item.notas.push("O Excel mostrou o número em notação científica e cortou dígitos. Formate a coluna como Texto (ou Número sem casas) e copie de novo.");
    } else if (!chave) erro = "Referência sem letras nem números";
    else if (!novo) erro = "Sem ID";
    else if ([...CARACTERES_PROIBIDOS].some((c) => novo.includes(c))) erro = `ID com caractere proibido (${CARACTERES_PROIBIDOS})`;
    else if ((idsPorRef.get(chave)?.size || 0) > 1) erro = "Referência repetida com IDs diferentes";
    else if (primeiraDaRef.has(chave)) {
      item.estado = "erro"; item.situacao = `Repetida (igual à linha ${primeiraDaRef.get(chave)})`;
      continue;
    } else {
      const outras = refsPorId.get(chave_do_id(novo)) || new Map();
      if (outras.size > 1) {
        const iguais = [...outras.values()].filter((n) => n !== item.linha).sort((a, b) => a - b);
        erro = `ID repetido (linha ${iguais.join(", ")} tem outra referência)`;
      }
    }
    if (chave && !primeiraDaRef.has(chave)) {
      primeiraDaRef.set(chave, item.linha);
      participantes.push({ linha: item.linha, ref, id: erro ? "" : novo, buscar_id: !erro });
    }
    if (erro) { item.estado = "erro"; item.situacao = erro; }
  }

  // ---- 2) ligação das fotos ----
  const ligacao = ligar_fotos_as_linhas(fotos, participantes);

  // ---- 3) cada linha ----
  const proibido = (s) => [...CARACTERES_PROIBIDOS].some((c) => s.includes(c));
  for (const item of linhas) {
    if (!item.ref && !item.id) continue;
    const res = ligacao.por_linha.get(item.linha);
    if (!res) continue;
    let achadas = [...res.fotos].sort((a, b) => compararTupla(
      [a.copia !== null ? 1 : 0, a.estado !== "ok" ? 1 : 0, a.n_pasta, _chave_natural(a.nome)],
      [b.copia !== null ? 1 : 0, b.estado !== "ok" ? 1 : 0, b.n_pasta, _chave_natural(b.nome)]));
    for (const [c, m] of res.conflitos) item.fora.push([c, "conflito: " + m]);
    for (const [c, m] of res.parecidas) item.fora.push([c, "parecida, ficou de fora: " + m]);
    const repetidas = resumo
      ? await achar_fotos_repetidas(achadas.map((f) => f.caminho), new Map(achadas.filter((f) => f.tamanho !== null).map((f) => [f.caminho, f.tamanho])), resumo)
      : new Map();
    if (repetidas.size) {
      for (const f of achadas) {
        if (repetidas.has(f.caminho)) item.fora.push([f.caminho, `repetida, ficou de fora: conteúdo idêntico ao de "${basename(repetidas.get(f.caminho))}"`]);
      }
      achadas = achadas.filter((f) => !repetidas.has(f.caminho));
    }

    if (item.estado === "erro") {
      if (achadas.length && item.id && !proibido(item.id)) {
        const [nomes] = numerar_fotos(achadas, item.id);
        item.fotos = nomes.map(([f, n]) => [f.caminho, n]);
        item.nota_foto = Object.fromEntries(nomes.map(([f]) => [f.caminho, "não será feita"]));
      } else {
        item.fora.unshift(...achadas.map((f) => [f.caminho, "achada, mas a linha tem problema: " + item.situacao]));
      }
      continue;
    }
    if (res.conflitos.length) {
      const [nomes] = achadas.length ? numerar_fotos(achadas, item.id) : [[]];
      item.fotos = nomes.map(([f, n]) => [f.caminho, n]);
      item.nota_foto = Object.fromEntries(nomes.map(([f]) => [f.caminho, "não será feita (conflito)"]));
      item.estado = "erro"; item.situacao = `✕ Conflito em ${res.conflitos.length} foto(s)`;
      item.notas.push("Alguma foto serve para mais de uma linha. Nada desta linha é renomeado até o conflito ser resolvido (veja as fotos de fora).");
      continue;
    }
    if (!achadas.length) {
      item.estado = "vazio";
      const p = res.parecidas.length;
      item.situacao = p ? `Sem fotos (${p} parecida(s) de fora)` : "Sem fotos nas pastas";
      continue;
    }
    const [nomes, modo, motivo] = numerar_fotos(achadas, item.id);
    item.fotos = nomes.map(([f, n]) => [f.caminho, n]);
    item.nota_foto = Object.fromEntries(nomes.map(([f]) => [f.caminho, f.nota]));
    const duvidas = achadas.filter((f) => f.estado === "duvida");
    const nId = item.id;
    const idSuspeito = soAlgarismos(nId) && (nId.length === 13 || nId.length === 14) && !gtin_valido(nId);
    if (modo === "sequencia") {
      item.notas.push(`Numeração refeita de 01 a ${dois(nomes.length)}: ${motivo}. Ordem: nome do arquivo sem o número (ordem natural) e depois o número; a foto sem "(N)" vem antes da "(1)".`);
    }
    const conta = (v) => achadas.filter((f) => f.confere_id === v).length;
    const igual = conta("igual"), semV = conta("sem_verificador");
    if (igual || semV) {
      let texto = `✓ O código de barras do nome confere com o ID em ${igual + semV} de ${achadas.length} foto(s)`;
      if (semV) texto += ` (${semV} com o código sem o último dígito)`;
      item.notas.push(texto + ".");
    }
    const peloId = achadas.filter((f) => f.via === "id").length;
    if (peloId) item.notas.push(`${peloId} foto(s) achada(s) pelo ID (a referência não aparece no nome delas).`);
    if (duvidas.length) {
      item.notas.push(`⚠ ${duvidas.length} foto(s) em dúvida: ` + duvidas.slice(0, 5).map((f) => `"${f.nome}": ${f.motivos[0]}`).join("; ") + (duvidas.length > 5 ? "…" : ""));
    }
    if (idSuspeito) item.notas.push(`⚠ O ID ${nId} parece um código de barras, mas o dígito verificador não confere: confira se não há dígito trocado.`);
    if (res.parecidas.length) item.notas.push(`⚠ ${res.parecidas.length} foto(s) com nome parecido ficaram de fora (veja abaixo): confira se não são deste produto.`);
    if (repetidas.size) item.notas.push(`${repetidas.size} foto(s) repetida(s) (conteúdo idêntico) ficaram de fora.`);
    const sufixo = modo === "sequencia" ? " · numeração refeita" : "";
    if (duvidas.length || idSuspeito || res.parecidas.length) {
      item.estado = "conferir";
      item.aprovada = aprovadas.has(chave_de_aprovacao(item));
      item.situacao = (item.aprovada ? `✓ Conferida · ${nomes.length} foto(s)` : `⚠ Conferir · ${nomes.length} foto(s)`) + sufixo;
    } else {
      item.estado = "ok";
      item.situacao = `OK · ${nomes.length} foto(s)` + sufixo;
    }
    item.ok = item.estado === "ok" || item.aprovada;
  }

  const plano = linhas.filter((l) => l.ok).flatMap((l) => l.fotos);

  // ---- 4) avisos gerais ----
  const avisos = [];
  const cont = new Map();
  for (const [a, b] of ligacao.desalinhos) cont.set(b - a, (cont.get(b - a) || 0) + 1);
  if (cont.size) {
    // most_common(1): maior contagem; no empate, o que apareceu primeiro
    let passo = null, vezes = 0;
    for (const [p, v] of cont) if (v > vezes) { passo = p; vezes = v; }
    const soma = [...cont.values()].reduce((s, v) => s + v, 0);
    if (vezes >= 3 && vezes >= 0.6 * soma) {
      avisos.push(`⚠ As colunas parecem DESALINHADAS: em ${vezes} foto(s), a referência de uma linha vem com o código de barras da linha ${passo > 0 ? "+" : "-"}${Math.abs(passo)}. Confira se REFERÊNCIA e ID começam na mesma linha.`);
    }
  }
  return { linhas, plano, extras: { sobras: ligacao.sobras, avisos } };
}
