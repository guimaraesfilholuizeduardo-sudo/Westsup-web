// Aba 03 - Limpar Espaços (tradução fiel de abas/aba_03_limpar_espacos/logica.py).
import { limpar_celula } from "../../nucleo/texto.js";
import { proteger_do_excel } from "../../nucleo/excel.js";

export const MAX_LINHAS_LIMPEZA = 500;

export function limpar_espacos(linhas, juntar_espacos = false) {
  const saida = [];
  let alteradas = 0;
  for (const linha of linhas) {
    const limpas = linha.split("\t").map((celula) => {
      const nova = proteger_do_excel(limpar_celula(celula, juntar_espacos));
      if (nova !== celula) alteradas += 1;
      return nova;
    });
    saida.push(limpas.join("\t"));
  }
  return [saida, alteradas];
}
