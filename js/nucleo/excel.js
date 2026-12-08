// Troca de dados com o Excel: proteção contra fórmulas e copiar/colar no formato do Excel.
// Tradução fiel de nucleo/excel.py do WESTSUP (mesmas regras, mesmos resultados).
//
//   proteger_do_excel()   -> põe um espaço antes de "- ..." no texto GERADO pelas abas.
//   proteger_para_colar() -> proteção aplicada na hora de COPIAR (espaço fixo ou normal).
//   preparar_para_excel() -> linhas -> texto com TAB/\r\n que o Excel espera ao colar.
//   preparar_html_excel() -> linhas -> tabela HTML (libera as opções de colagem do Excel).
//   ler_colagem_excel()   -> texto colado do Excel -> uma linha por linha da planilha.
//   ler_colagem_celula()  -> colagem de UMA célula com parágrafos (mantém as quebras).
//   copiarTexto()         -> área de transferência do navegador (texto + HTML).

import { D, S, strip as pyStrip } from "./py.js";

export const INICIO_DE_FORMULA = ["-", "+", "=", "@"];
const comecaComFormula = (s) => INICIO_DE_FORMULA.some((c) => s.startsWith(c));

const RE_NUMERO = new RegExp(`^[-+]?${D}+(?:[.,]${D}+)?$`, "u");
const RE_NUMERO_ESPACOS = new RegExp(`^${S}*[-+]?${D}+(?:[.,]${D}+)?${S}*$`, "u");

export function proteger_do_excel(celula) {
  if (comecaComFormula(celula) && !RE_NUMERO.test(celula)) return " " + celula;
  return celula;
}

export const ESPACO_FIXO = " ";

// "fixo" (padrão) ou "normal" — trocado pelo rodapé do menu, guardado no navegador.
let MODO_COLAR = "fixo";
try { MODO_COLAR = localStorage.getItem("westsup.modo_colar") || "fixo"; } catch { /* node */ }
export function modoColar() { return MODO_COLAR; }
export function definirModoColar(modo) {
  MODO_COLAR = modo;
  try { localStorage.setItem("westsup.modo_colar", modo); } catch { /* node */ }
}

function lstripEspacos(s) {
  let i = 0;
  while (i < s.length && (s[i] === " " || s[i] === ESPACO_FIXO)) i++;
  return s.slice(i);
}

export function proteger_para_colar(celula) {
  if (RE_NUMERO_ESPACOS.test(celula)) return celula;   // número (-5) continua número
  const semEspaco = lstripEspacos(celula);
  if (comecaComFormula(semEspaco)) return (MODO_COLAR === "fixo" ? ESPACO_FIXO : " ") + semEspaco;
  return celula;
}

export function preparar_para_excel(linhas) {
  const saida = [];
  for (const linha of linhas) {
    const celulas = [];
    for (let celula of linha.split("\t")) {
      celula = proteger_para_colar(celula);
      if (celula.startsWith('"')) celula = '"' + celula.replaceAll('"', '""') + '"';
      celulas.push(celula);
    }
    saida.push(celulas.join("\t"));
  }
  return saida.join("\r\n") + "\r\n";
}

function _fim_do_campo_entre_aspas(texto, inicio) {
  let i = inicio + 1;
  while (i < texto.length) {
    if (texto[i] === '"') {
      if (i + 1 < texto.length && texto[i + 1] === '"') { i += 2; continue; }
      return i;
    }
    i += 1;
  }
  return -1;
}

export function ler_colagem_excel(texto) {
  // índices aqui são por unidade UTF-16; como só procuramos ", TAB e \n (todos BMP), o resultado
  // é o mesmo do Python (que conta por caractere).
  texto = texto.replaceAll("\r\n", "\n").replaceAll("\r", "\n");
  if (texto.includes('"')) {
    const partes = [];
    let i = 0;
    let inicioCampo = true;
    while (i < texto.length) {
      const c = texto[i];
      if (c === '"' && inicioCampo) {
        const fim = _fim_do_campo_entre_aspas(texto, i);
        const depois = (fim > 0 && fim < texto.length - 1) ? texto[fim + 1] : "";
        let interno = fim > 0 ? texto.slice(i + 1, fim) : "";
        if (fim > 0 && interno.includes("\n") && ["", "\t", "\n"].includes(depois)) {
          interno = interno.replaceAll('""', '"');
          interno = pyStrip(interno.replace(/[ \t]*\n[ \t]*/g, " "));
          partes.push(interno);
          i = fim + 1;
          inicioCampo = false;
          continue;
        }
      }
      partes.push(c);
      inicioCampo = c === "\t" || c === "\n";
      i += 1;
    }
    texto = partes.join("");
  }
  while (texto.endsWith("\n")) texto = texto.slice(0, -1);
  return texto;
}

function _html_escapar_celula(celula) {
  celula = celula.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return celula.replace(/^ +| +$| {2,}/g, (m) => "<span style='mso-spacerun:yes'>" + m + "</span>");
}

/** Igual ao Python, mas devolve só o HTML (o navegador monta o cabeçalho CF_HTML sozinho). */
export function html_excel(linhas) {
  const corpo = [];
  for (const linha of linhas) {
    const celulas = [];
    for (let celula of linha.split("\t")) {
      celula = proteger_para_colar(celula);
      const sem = lstripEspacos(celula);
      const protegida = celula !== sem && comecaComFormula(sem);
      const formato = protegida ? "\\@" : "General";
      const textoHtml = _html_escapar_celula(celula).replaceAll(ESPACO_FIXO, "&nbsp;");
      celulas.push(`<td style='mso-number-format:"${formato}"'>` + textoHtml + "</td>");
    }
    corpo.push("<tr>" + celulas.join("") + "</tr>");
  }
  const inicioHtml = '<html><head><meta http-equiv=Content-Type content="text/html; charset=utf-8"></head><body>';
  const fragmento = "<!--StartFragment--><table>" + corpo.join("") + "</table><!--EndFragment-->";
  return { inicioHtml, fragmento, fimHtml: "</body></html>" };
}

/** CF_HTML completo, idêntico ao do Python (usado nos testes de paridade). */
export function preparar_html_excel(linhas) {
  const { inicioHtml, fragmento, fimHtml } = html_excel(linhas);
  const bytes = (s) => new TextEncoder().encode(s).length;
  const pad = (n) => String(n).padStart(10, "0");
  const cab = (a, b, c, d) => `Version:0.9\r\nStartHTML:${pad(a)}\r\nEndHTML:${pad(b)}\r\nStartFragment:${pad(c)}\r\nEndFragment:${pad(d)}\r\n`;
  const iniHtml = bytes(cab(0, 0, 0, 0));
  const iniFrag = iniHtml + bytes(inicioHtml);
  const fimFrag = iniFrag + bytes(fragmento);
  const fimTotal = fimFrag + bytes(fimHtml);
  return cab(iniHtml, fimTotal, iniFrag, fimFrag) + inicioHtml + fragmento + fimHtml;
}

export function ler_colagem_celula(texto) {
  texto = texto.replaceAll("\r\n", "\n").replaceAll("\r", "\n");
  while (texto.endsWith("\n")) texto = texto.slice(0, -1);
  if (texto.length >= 2 && texto.startsWith('"') && texto.endsWith('"') && texto.includes("\n")) {
    texto = texto.slice(1, -1).replaceAll('""', '"');
  }
  return texto;
}

/** Copia texto (e opcionalmente a tabela HTML) para a área de transferência do navegador. */
export async function copiarTexto(texto, linhasHtml = null) {
  try {
    if (linhasHtml && window.ClipboardItem) {
      const { inicioHtml, fragmento, fimHtml } = html_excel(linhasHtml);
      const html = inicioHtml + fragmento + fimHtml;
      await navigator.clipboard.write([new ClipboardItem({
        "text/plain": new Blob([texto], { type: "text/plain" }),
        "text/html": new Blob([html], { type: "text/html" }),
      })]);
      return true;
    }
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    // plano B: textarea escondida + execCommand
    const t = document.createElement("textarea");
    t.value = texto;
    t.style.position = "fixed"; t.style.opacity = "0";
    document.body.appendChild(t);
    t.select();
    const ok = document.execCommand("copy");
    t.remove();
    return ok;
  }
}
