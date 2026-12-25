// As planilhas de Excel dos exemplos: a de entrada (o que se copia ou anexa) e a pronta (o que a ferramenta gera ou o que
// volta para o Excel). Dá para abrir no próprio site (ui/planilha.js) ou baixar. Dados fictícios.
// Num exemplo: planilhas: { entrada: {arquivo, abas}, saida: {arquivo, abas() } }, no formato de nucleo/xlsx.js.
import { criarXlsx, letraColuna } from "../nucleo/xlsx.js";
import { sorteio, textosDeDescricao } from "./descricoes.js";

/** Uma folha simples: títulos no alto, presos e com filtro. quebra: colunas (a partir de 0) com texto longo. */
export function folha(nome, titulos, linhas, larguras, quebra = []) {
  const celula = (v, k) => (quebra.includes(k) ? { v, e: { v: "top", quebra: true } } : quebra.length ? { v, e: { v: "top" } } : v);
  return { nome, larguras, congelar: "A2", filtro: `A1:${letraColuna(titulos.length)}${linhas.length + 1}`,
    linhas: [titulos.map((v) => ({ v, estilo: "cabecalho" })), ...linhas.map((l) => l.map(celula))] };
}

const PRODUTOS = [["Sofá", "SOF", ["Lina", "Duna", "Nuvem"]], ["Poltrona", "POL", ["Concha", "Ninho", "Brisa"]], ["Cadeira", "CAD", ["Pétala", "Traço", "Lume"]], ["Banco", "BAN", ["Praia", "Ripa", "Curva"]], ["Pufe", "PUF", ["Bolha", "Tambor"]]];
/** As 150 descrições do exemplo, com código e produto, como chegariam numa planilha. */
export function folhaDeDescricoes(prontas = null) {
  const s = sorteio(29);
  const linhas = textosDeDescricao().map((t, i) => {
    const [nome, sigla, familias] = s.de(PRODUTOS);
    return [`${sigla}-${1001 + i}`, `${nome} ${s.de(familias)}`, t, ...(prontas ? [prontas[i]] : [])];
  });
  return folha("Descrições", ["Código", "Produto", "Descrição", ...(prontas ? ["Descrição pronta"] : [])], linhas, [13, 20, 60, ...(prontas ? [60] : [])], [2, 3]);
}
export const ARQUIVO_DESCRICOES = "descricoes_de_exemplo.xlsx";
export const arquivoDeDescricoes = async () => new File([await criarXlsx([folhaDeDescricoes()])], ARQUIVO_DESCRICOES);
