// Aba 11 - Separando por Final: as regras (tradução fiel de abas/aba_11_separando_por_final/logica.py).
// Separa, das pastas escolhidas, TODAS as fotos cujo nome (sem a extensão) termina exatamente com o final
// digitado: "_01" pega ABC123_01.jpg; nunca ABC_101, ABC_01_02 nem ABC_010. Cópia de download ("ABC_01 (2)")
// fica de fora com o motivo. Nada é mexido nas pastas.
import { strip, rstrip, splitext, isdigitTexto, intGrande, S, D } from "../../nucleo/py.js";
import { EXTENSOES_IMAGEM, _chave_natural, compararListas } from "../../nucleo/fotos.js";
import { basename } from "../../nucleo/ligacao_de_nomes.js";

export const TITULO_ZIP_POR_FINAL = "Separando por Final";

const RE_SEPARA_FINAIS = new RegExp(`[,;${S.slice(1, -1)}]+`, "u");
const RE_FINAL_NUMERO = new RegExp(`^([^\\n]*\\P{Nd})(${D}+)$`, "u");
const COPIA_NUMERADA = `(?:${S}*\\(${D}+\\))?`;
// marca de cópia no fim do nome: " (2)", "(3)", " - Copia", " - Cópia (2)", " copy"
const RE_MARCA_DE_COPIA = new RegExp(`(?:${S}*\\(${D}+\\)|${S}*-${S}*c[oó]pia${COPIA_NUMERADA}|${S}+copy${COPIA_NUMERADA})$`, "iu");
const escapar = (t) => t.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");

/** Lê o campo "Final do nome": {finais, avisos}. "_01, _02.jpg  _01" -> ["_01", "_02"]. */
export function ler_finais(texto) {
  const finais = [], vistos = new Set(), avisos = [];
  for (const parte of String(texto || "").split(RE_SEPARA_FINAIS)) {
    let final = strip(parte);
    const [base, ext] = splitext(final);
    if (EXTENSOES_IMAGEM.includes(ext.toLowerCase()) && base) final = base;
    if (!final || vistos.has(final.toLowerCase())) continue;
    vistos.add(final.toLowerCase());
    finais.push(final);
    if (isdigitTexto(final)) avisos.push(`"${final}" sem o _ também pega nomes como ABC1${final}. Para só a foto ${final}, digite _${final}.`);
  }
  return { finais, avisos };
}

/** Diz se um nome (sem extensão, minúsculo) termina com o final. */
function regra_do_final(final, numero_flexivel) {
  const m = numero_flexivel ? RE_FINAL_NUMERO.exec(final) : null;
  // "_01" -> "_" + zeros à esquerda + "1" no fim: pega _1, _01, _001; nunca _11 nem _101
  if (m) return new RegExp(`${escapar(m[1].toLowerCase())}0*${intGrande(m[2])}$`, "u");
  return new RegExp(`${escapar(final.toLowerCase())}$`, "u");
}

/**
 * A prévia (planejar_por_final). fotos: [[caminho, n_pasta, tamanho]]; resumo(caminho) -> Promise<hash>.
 * Devolve {itens: [{caminho, n_pasta, tamanho, nome, final, vai, motivo, nome_saida}], resumo: [[final, quantas]], avisos}.
 */
export async function planejar_por_final(fotos, finais, numero_flexivel, resumo) {
  const regras = finais.map((f) => [f, regra_do_final(f, numero_flexivel)]);
  const achar = (base) => regras.find(([, regra]) => regra.test(base))?.[0];
  const itens = [];
  for (const [caminho, n_pasta, tamanho] of fotos) {
    const nome = basename(caminho);
    const semExtensao = rstrip(splitext(nome)[0]);
    const base = semExtensao.toLowerCase();
    let final = achar(base);
    if (final !== undefined) { itens.push({ caminho, n_pasta, tamanho, nome, final, vai: true, motivo: "", nome_saida: nome }); continue; }
    const semCopia = base.replace(RE_MARCA_DE_COPIA, "");
    if (semCopia === base) continue;
    final = achar(rstrip(semCopia));
    if (final === undefined) continue;
    const marca = strip([...semExtensao].slice([...semCopia].length).join(""));
    itens.push({ caminho, n_pasta, tamanho, nome, final, vai: false, nome_saida: "",
      motivo: `termina com "${marca}" depois do ${final} (cópia de download?): não termina com o final` });
  }
  const chaves = new Map(itens.map((a) => [a, _chave_natural(a.nome)]));
  itens.sort((a, b) => compararListas(chaves.get(a), chaves.get(b)) || a.n_pasta - b.n_pasta);

  // mesmo nome em mais de uma pasta: idêntico vai uma vez só; diferente vai com "(2)"
  const porNome = new Map();
  for (const a of itens) if (a.vai) { const k = a.nome.toLowerCase(); if (!porNome.has(k)) porNome.set(k, []); porNome.get(k).push(a); }
  let nomesDiferentes = 0;
  for (const grupo of porNome.values()) {
    if (grupo.length < 2) continue;
    grupo.sort((a, b) => a.n_pasta - b.n_pasta);
    const vistos = new Map();
    for (const a of grupo) {
      let chave;
      try { chave = `${a.tamanho}|${await resumo(a.caminho)}`; } catch { chave = `erro|${a.caminho}`; }
      if (vistos.has(chave)) {
        a.vai = false;
        a.motivo = `mesma foto (conteúdo idêntico) que a da pasta ${vistos.get(chave).n_pasta + 1}: vai uma vez só`;
      } else vistos.set(chave, a);
    }
    if (vistos.size > 1) nomesDiferentes++;
  }
  const usados = new Set();
  for (const a of itens) {
    if (!a.vai) continue;
    const [base, ext] = splitext(a.nome);
    let saida = a.nome;
    for (let n = 2; usados.has(saida.toLowerCase()); n++) saida = `${base} (${n})${ext}`;
    usados.add(saida.toLowerCase());
    a.nome_saida = saida;
    if (saida !== a.nome) a.motivo = `⚠ outra foto DIFERENTE tem o mesmo nome: esta vai como "${saida}"`;
  }
  const avisos = [];
  if (nomesDiferentes) avisos.push(`⚠ ${nomesDiferentes} nome(s) aparecem em pastas diferentes com fotos DIFERENTES: as duas vão, a segunda com "(2)" no nome. Confira na prévia.`);
  return { itens, resumo: finais.map((f) => [f, itens.filter((a) => a.vai && a.final === f).length]), avisos };
}

/**
 * Copia as fotos que vão para o destino (copiar_para_destino_por_final). Nunca sobrescreve: igual já existente
 * é pulada; diferente ganha "(2)", "(3)"...
 * destino: {ehOrigem(item) -> bool, ler(nome) -> {tamanho, resumo()} ou null, gravar(nome, item)} (todas assíncronas).
 */
export async function copiar_para_destino_por_final(itens, destino, resumo, progresso = null) {
  const vao = itens.filter((a) => a.vai);
  const r = { copiadas: 0, ja_estavam: 0, renomeadas: [], erros: [] };
  for (let n = 0; n < vao.length; n++) {
    const a = vao[n];
    try {
      if (await destino.ehOrigem(a)) r.ja_estavam++;
      else {
        const [base, ext] = splitext(a.nome_saida);
        let alvo = a.nome_saida, pulou = false;
        for (let k = 2; ; k++) {
          const ja = await destino.ler(alvo);
          if (!ja) break;
          if (ja.tamanho === a.tamanho && await ja.resumo() === await resumo(a.caminho)) { pulou = true; break; }
          alvo = `${base} (${k})${ext}`;
        }
        if (pulou) r.ja_estavam++;
        else {
          await destino.gravar(alvo, a);
          r.copiadas++;
          if (alvo !== a.nome_saida) r.renomeadas.push([a.caminho, alvo]);
        }
      }
    } catch (e) { r.erros.push([a.caminho, e?.message || String(e)]); }
    if (progresso) progresso(n + 1, vao.length);
  }
  return r;
}
