// Gera planilhas .xlsx no navegador (o que o Python faz com o openpyxl), sem bibliotecas externas.
// Suporta o que o WESTSUP usa: várias abas, textos, números, datas, estilos (negrito, cores, bordas,
// alinhamento, formato de texto "@"), largura de coluna, altura de linha, congelar painéis, filtro nos
// cabeçalhos e fotos (PNG) presas a uma célula (âncora de duas células, como no openpyxl).
//
//   criarXlsx([{ nome, linhas, larguras, alturas, congelar, filtro, imagens }]) -> Blob
//   Cada célula de "linhas" pode ser: texto, número, null, { data: "AAAA-MM-DD" },
//   { v: valor, estilo: "titulo" | "cabecalho" | "total" } ou { v: valor, e: {estilo livre} }:
//       e = { negrito, cor: "FFFFFF", tamanho, fundo: "1F2A44", borda: "D0D5DD", h: "center", v: "center",
//             quebra: true, formato: "@" }
//   alturas: { númeroDaLinha (1 = primeira): altura em pontos }
//   imagens: [{ png: Uint8Array, col, linha (0 = primeira), x, y, largura, altura (em pixels) }]
import { criarZip } from "./zip.js";

const NOMEADOS = {
  titulo: { negrito: true, tamanho: 12 },
  cabecalho: { negrito: true, cor: "FFFFFF", fundo: "1F2A44", h: "center" },
  total: { negrito: true, fundo: "DDEBF7" },
};

/** Estilo de uma célula de "linhas" (serve também para mostrar a planilha na tela, em ui/planilha.js). */
export const estiloDe = (valor) => (valor && typeof valor === "object" && "v" in valor ? valor.e || NOMEADOS[valor.estilo] || {} : {});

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

/** Tabela de estilos montada conforme as células usam. */
class Estilos {
  constructor() {
    this.fontes = ['<font><sz val="11"/><name val="Calibri"/></font>'];
    this.fundos = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
    this.bordas = ["<border/>"];
    this.xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
    this.indice = new Map();
  }
  pos(lista, xml) {
    let i = lista.indexOf(xml);
    if (i < 0) { lista.push(xml); i = lista.length - 1; }
    return i;
  }
  xf(e) {
    const chave = JSON.stringify(e, Object.keys(e).sort());
    if (this.indice.has(chave)) return this.indice.get(chave);
    let fonte = 0, fundo = 0, borda = 0, fmt = 0;
    if (e.negrito || e.cor || e.tamanho) {
      fonte = this.pos(this.fontes, `<font>${e.negrito ? "<b/>" : ""}<sz val="${e.tamanho || 11}"/>${e.cor ? `<color rgb="FF${e.cor}"/>` : ""}<name val="Calibri"/></font>`);
    }
    if (e.fundo) fundo = this.pos(this.fundos, `<fill><patternFill patternType="solid"><fgColor rgb="FF${e.fundo}"/></patternFill></fill>`);
    if (e.borda) {
      const lado = (n) => `<${n} style="thin"><color rgb="FF${e.borda}"/></${n}>`;
      borda = this.pos(this.bordas, `<border>${lado("left")}${lado("right")}${lado("top")}${lado("bottom")}<diagonal/></border>`);
    }
    if (e.formato === "@") fmt = 49;
    else if (e.formato === "data") fmt = 164;
    const alin = e.h || e.v || e.quebra
      ? `<alignment${e.h ? ` horizontal="${e.h}"` : ""}${e.v ? ` vertical="${e.v}"` : ""}${e.quebra ? ' wrapText="1"' : ""}/>` : "";
    const xml = `<xf numFmtId="${fmt}" fontId="${fonte}" fillId="${fundo}" borderId="${borda}" xfId="0"` +
      `${fmt ? ' applyNumberFormat="1"' : ""}${fonte ? ' applyFont="1"' : ""}${fundo ? ' applyFill="1"' : ""}` +
      `${borda ? ' applyBorder="1"' : ""}${alin ? ' applyAlignment="1">' + alin + "</xf>" : "/>"}`;
    this.xfs.push(xml);
    this.indice.set(chave, this.xfs.length - 1);
    return this.xfs.length - 1;
  }
  xml() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<numFmts count="1"><numFmt numFmtId="164" formatCode="DD/MM/YYYY"/></numFmts>' +
      `<fonts count="${this.fontes.length}">${this.fontes.join("")}</fonts>` +
      `<fills count="${this.fundos.length}">${this.fundos.join("")}</fills>` +
      `<borders count="${this.bordas.length}">${this.bordas.join("")}</borders>` +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      `<cellXfs count="${this.xfs.length}">${this.xfs.join("")}</cellXfs>` +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  }
}

function celula(ref, valor, estilos) {
  let e = {};
  if (valor && typeof valor === "object" && "v" in valor) {
    e = valor.e ? { ...valor.e } : { ...(NOMEADOS[valor.estilo] || {}) };
    valor = valor.v;
  }
  if (valor && typeof valor === "object" && valor.data) e.formato = "data";
  const s = Object.keys(e).length ? estilos.xf(e) : 0;
  const atr = s ? ` s="${s}"` : "";
  if (valor === null || valor === undefined || valor === "") return s ? `<c r="${ref}"${atr}/>` : "";
  if (typeof valor === "object" && valor.data) return `<c r="${ref}"${atr}><v>${serialExcel(valor.data)}</v></c>`;
  if (typeof valor === "number") return `<c r="${ref}"${atr}><v>${valor}</v></c>`;
  return `<c r="${ref}"${atr} t="inlineStr"><is><t xml:space="preserve">${esc(valor)}</t></is></c>`;
}

function planilha({ linhas, larguras = [], alturas = {}, congelar = null, filtro = null, imagens = [] }, estilos) {
  let xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">';
  if (congelar) {
    const m = congelar.match(/^([A-Z]+)(\d+)$/);
    let col = 0;
    for (const ch of m[1]) col = col * 26 + ch.charCodeAt(0) - 64;
    const xs = col - 1, ys = Number(m[2]) - 1;
    const painel = xs && ys ? "bottomRight" : ys ? "bottomLeft" : "topRight";
    xml += `<sheetViews><sheetView workbookViewId="0"><pane${xs ? ` xSplit="${xs}"` : ""}${ys ? ` ySplit="${ys}"` : ""} topLeftCell="${congelar}" activePane="${painel}" state="frozen"/></sheetView></sheetViews>`;
  }
  if (larguras.length) xml += "<cols>" + larguras.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("") + "</cols>";
  xml += "<sheetData>";
  linhas.forEach((linha, i) => {
    const alt = alturas[i + 1];
    xml += `<row r="${i + 1}"${alt ? ` ht="${alt}" customHeight="1"` : ""}>` +
      linha.map((v, j) => celula(letraColuna(j + 1) + (i + 1), v, estilos)).join("") + "</row>";
  });
  xml += "</sheetData>";
  if (filtro) xml += `<autoFilter ref="${filtro}"/>`;
  if (imagens.length) xml += '<drawing r:id="rId1"/>';
  return xml + "</worksheet>";
}

const EMU = 9525;   // pixels_to_EMU do openpyxl
function desenho(imagens, primeira) {
  const marca = (col, colOff, linha, linhaOff) =>
    `<xdr:col>${col}</xdr:col><xdr:colOff>${Math.round(colOff * EMU)}</xdr:colOff><xdr:row>${linha}</xdr:row><xdr:rowOff>${Math.round(linhaOff * EMU)}</xdr:rowOff>`;
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    imagens.map((im, k) => `<xdr:twoCellAnchor editAs="twoCell"><xdr:from>${marca(im.col, im.x, im.linha, im.y)}</xdr:from>` +
      `<xdr:to>${marca(im.col, im.x + im.largura, im.linha, im.y + im.altura)}</xdr:to>` +
      `<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${k + 2}" name="Image ${primeira + k}"/><xdr:cNvPicPr/></xdr:nvPicPr>` +
      `<xdr:blipFill><a:blip r:embed="rId${k + 1}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>` +
      `<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${im.largura * EMU}" cy="${im.altura * EMU}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr>` +
      "</xdr:pic><xdr:clientData/></xdr:twoCellAnchor>").join("") + "</xdr:wsDr>";
}

export async function criarXlsx(abas) {
  const enc = new TextEncoder();
  const arq = (nome, texto) => ({ nome, dados: enc.encode(texto) });
  const estilos = new Estilos();
  const folhas = abas.map((a) => planilha(a, estilos));
  const extras = [];
  const overrides = [];
  let nImg = 1;
  abas.forEach((a, i) => {
    if (!a.imagens?.length) return;
    const d = i + 1;
    overrides.push(`<Override PartName="/xl/drawings/drawing${d}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`);
    extras.push(arq(`xl/worksheets/_rels/sheet${i + 1}.xml.rels`, '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing${d}.xml"/></Relationships>`));
    const rels = [];
    a.imagens.forEach((im, k) => {
      const nome = `image${nImg + k}.png`;
      extras.push({ nome: `xl/media/${nome}`, dados: im.png });
      rels.push(`<Relationship Id="rId${k + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${nome}"/>`);
    });
    extras.push(arq(`xl/drawings/_rels/drawing${d}.xml.rels`, '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + rels.join("") + "</Relationships>"));
    extras.push(arq(`xl/drawings/drawing${d}.xml`, desenho(a.imagens, nImg)));
    nImg += a.imagens.length;
  });
  const nomes = abas.map((a) => a.nome.slice(0, 31));
  const definidos = abas.map((a, i) => a.filtro
    ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${esc(nomes[i].replace(/'/g, "''"))}'!${a.filtro.replace(/([A-Z]+)(\d+)/g, "$$$1$$$2")}</definedName>` : "").join("");
  const itens = [
    arq("[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      '<Default Extension="png" ContentType="image/png"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      abas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("") +
      overrides.join("") + "</Types>"),
    arq("_rels/.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    arq("xl/workbook.xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
      nomes.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("") + "</sheets>" +
      (definidos ? `<definedNames>${definidos}</definedNames>` : "") + "</workbook>"),
    arq("xl/_rels/workbook.xml.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      abas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("") +
      `<Relationship Id="rId${abas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    ...folhas.map((x, i) => arq(`xl/worksheets/sheet${i + 1}.xml`, x)),
    arq("xl/styles.xml", estilos.xml()),
    ...extras,
  ];
  const zip = await criarZip(itens.map((x) => ({ ...x, data: Date.now() })));
  return new Blob([zip], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
