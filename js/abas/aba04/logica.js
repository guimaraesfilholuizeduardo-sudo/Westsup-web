// Aba 04 - Renomear Imagens: monta o plano "arquivo atual -> nome novo"
// (tradução fiel de abas/aba_04_renomear_imagens/logica.py).
import { comparar, splitext, int } from "../../nucleo/py.js";
import { limpar_celula } from "../../nucleo/texto.js";
import { EXTENSOES_IMAGEM, CARACTERES_PROIBIDOS, separar_sufixo, chave_codigo } from "../../nucleo/fotos.js";

export const MAX_LINHAS_IMAGENS = 500;

export function montar_plano(arquivos, refs, novos) {
  const avisos = [];
  const mapa = new Map();      // chave -> novos nomes
  const original = new Map();  // chave -> como foi digitada
  const total = Math.max(refs.length, novos.length);
  for (let i = 0; i < total; i++) {
    const ref = i < refs.length ? limpar_celula(refs[i]) : "";
    let novo = i < novos.length ? limpar_celula(novos[i]) : "";
    if (!ref && !novo) continue;
    if (!ref) { avisos.push(`Linha ${i + 1}: o novo nome "${novo}" está sem referência.`); continue; }
    if (!novo) { avisos.push(`Linha ${i + 1}: a referência "${ref}" está sem novo nome.`); continue; }
    if (novo.includes("/") || novo.includes("\\")) novo = novo.replaceAll("/", "_").replaceAll("\\", "_");
    if ([...CARACTERES_PROIBIDOS].some((c) => novo.includes(c))) {
      avisos.push(`Linha ${i + 1}: "${novo}" tem caractere proibido em nome de arquivo (${CARACTERES_PROIBIDOS}).`);
      continue;
    }
    const chave = chave_codigo(ref);
    if (!mapa.has(chave)) { mapa.set(chave, []); original.set(chave, ref); }
    if (!mapa.get(chave).includes(novo)) mapa.get(chave).push(novo);
  }

  const plano = [];
  const destinosUsados = [];
  const encontradas = [];
  const ordenados = [...arquivos].sort((a, b) => comparar(a.toLowerCase(), b.toLowerCase()));
  for (const arquivo of ordenados) {
    const [base, ext] = splitext(arquivo);
    if (!EXTENSOES_IMAGEM.includes(ext.toLowerCase())) continue;
    const [ref, numero] = separar_sufixo(base);
    let chave, sufixo;
    if (numero && mapa.has(chave_codigo(ref))) {
      chave = chave_codigo(ref);
      sufixo = "_" + String(int(numero));
    } else if (mapa.has(chave_codigo(base))) {
      chave = chave_codigo(base);
      sufixo = "";
    } else {
      continue;
    }
    if (!encontradas.includes(chave)) encontradas.push(chave);
    for (const novo of mapa.get(chave)) {
      const nomeFinal = novo + sufixo + ext;
      if (destinosUsados.includes(nomeFinal.toLowerCase())) {
        avisos.push(`"${arquivo}" viraria "${nomeFinal}", que já foi gerado por outra imagem. Pulada.`);
        continue;
      }
      destinosUsados.push(nomeFinal.toLowerCase());
      plano.push([arquivo, nomeFinal]);
    }
  }
  for (const chave of mapa.keys()) {
    if (!encontradas.includes(chave)) avisos.push(`Nenhuma imagem encontrada para a referência "${original.get(chave)}".`);
  }
  return [plano, avisos];
}
