// Funções básicas de texto (tradução fiel de nucleo/texto.py do WESTSUP).
//   limpar_linhas()  -> texto colado -> lista de linhas (tira só as linhas vazias do fim).
//   INVISIVEIS       -> caracteres que não aparecem na tela mas "sujam" a célula do Excel.
//   limpar_celula()  -> tira espaços das pontas e caracteres invisíveis de uma célula.
import { strip, S } from "./py.js";

export const MAX_LINHAS = 200;

export function limpar_linhas(texto) {
  const linhas = texto.replaceAll("\r\n", "\n").replaceAll("\r", "\n").split("\n");
  while (linhas.length && !strip(linhas[linhas.length - 1])) linhas.pop();
  return linhas;
}

export const INVISIVEIS = ["​", "‌", "‍", "⁠", "﻿", "­", "᠎", "‎", "‏"];

const RE_ESPACOS = new RegExp(`${S}+`, "gu");

export function limpar_celula(texto, juntar_espacos = false) {
  for (const c of INVISIVEIS) texto = texto.replaceAll(c, "");
  texto = strip(texto);
  if (juntar_espacos) texto = texto.replace(RE_ESPACOS, " ");
  return texto;
}
