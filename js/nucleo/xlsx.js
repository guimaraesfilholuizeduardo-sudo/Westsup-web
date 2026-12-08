// Gera planilhas .xlsx no navegador (o que o Python faz com o openpyxl), sem bibliotecas externas.
// Suporta o que o WESTSUP usa: várias abas, textos, números, datas, negrito, cor de fundo,
// largura de coluna e congelar painéis.
//
//   criarXlsx([{ nome, linhas, larguras, congelar }]) -> Blob
//   Cada célula de "linhas" pode ser: texto, número, null, { data: "AAAA-MM-DD" } ou
//   { v: valor, estilo: "titulo" | "cabecalho" | "total" }.
import { criarZip } from "./zip.js";

const ESTILOS = { normal: 0, titulo: 1, cabecalho: 2, total: 3, data: 4, total_data: 5 };

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="DD/MM/YYYY"/></numFmts>
<fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="12"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF1F2A44"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFDDEBF7"/></patternFill></fill></fills>
<borders count="1"><border/></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="6">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="0" fontId="3" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="164" fontId="3" fillId="3" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]))
  // caracteres de controle não são aceitos no XML
  .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "");

export function letraColuna(n) {   // 1 -> A
  let s = "";
  while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

/** Data "AAAA-MM-DD" -> número de série do Excel. */
export function serialExcel(iso) {
  const [a, m, d] = iso.split("-").map(Number);
  return (Date.UTC(a, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000;
}

function celula(ref, valor) {
  let estilo = "normal";
  if (valor && typeof valor === "object" && "v" in valor) { estilo = valor.estilo || "normal"; valor = valor.v; }
  if (valor === null || valor === undefined || valor === "") {
    return estilo === "normal" ? "" : `<c r="${ref}" s="${ESTILOS[estilo]}"/>`;
  }
  if (typeof valor === "object" && valor.data) {
    const s = estilo === "total" ? ESTILOS.total_data : ESTILOS.data;
    return `<c r="${ref}" s="${s}"><v>${serialExcel(valor.data)}</v></c>`;
  }
  const s = ESTILOS[estilo] ? ` s="${ESTILOS[estilo]}"` : "";
  if (typeof valor === "number") return `<c r="${ref}"${s}><v>${valor}</v></c>`;
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${esc(valor)}</t></is></c>`;
}

function planilha({ linhas, larguras = [], congelar = null }) {
  let xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">';
  if (congelar) {
    const m = congelar.match(/^([A-Z]+)(\d+)$/);
    const linha = Number(m[2]) - 1;
    xml += `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${linha}" topLeftCell="${congelar}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`;
  }
  if (larguras.length) xml += "<cols>" + larguras.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("") + "</cols>";
  xml += "<sheetData>";
  linhas.forEach((linha, i) => {
    xml += `<row r="${i + 1}">` + linha.map((v, j) => celula(letraColuna(j + 1) + (i + 1), v)).join("") + "</row>";
  });
  return xml + "</sheetData></worksheet>";
}

export async function criarXlsx(abas) {
  const enc = new TextEncoder();
  const arq = (nome, texto) => ({ nome, dados: enc.encode(texto) });
  const itens = [
    arq("[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      abas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("") +
      "</Types>"),
    arq("_rels/.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    arq("xl/workbook.xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
      abas.map((a, i) => `<sheet name="${esc(a.nome.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("") + "</sheets></workbook>"),
    arq("xl/_rels/workbook.xml.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      abas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("") +
      `<Relationship Id="rId${abas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    arq("xl/styles.xml", STYLES_XML),
    ...abas.map((a, i) => arq(`xl/worksheets/sheet${i + 1}.xml`, planilha(a))),
  ];
  const zip = await criarZip(itens.map((x) => ({ ...x, data: Date.now() })));
  return new Blob([zip], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
