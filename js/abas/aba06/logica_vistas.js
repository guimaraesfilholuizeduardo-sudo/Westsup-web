// Aba 06 - Lógica das vistas (tradução fiel de logica_vistas.py): agrupar as fotos por código, nomes
// finais (_1, _2...), plano de renomear, fotos antigas no destino e o relatório em Excel.
// Aqui só ficam as REGRAS (sem disco). Quem lê as pastas e grava é a tela (vistas_pastas.js), porque no
// navegador o acesso às pastas é por "handles".
// Os caminhos são textos "pasta/arquivo.jpg" (a pasta é o rótulo da pasta escolhida).
import { strip, int, comparar, splitext, S, D } from "../../nucleo/py.js";
import { EXTENSOES_IMAGEM, referencia_da_foto, chave_codigo, _chave_natural, compararListas } from "../../nucleo/fotos.js";
import { criarXlsx } from "../../nucleo/xlsx.js";

export const MINIMO_VISTAS = 3;

export const basename = (c) => c.slice(c.lastIndexOf("/") + 1);
export const dirname = (c) => (c.includes("/") ? c.slice(0, c.lastIndexOf("/")) : "");

/** Compara tuplas do Python (números, textos e listas por posição). */
export function compararTuplas(a, b) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const x = a[i], y = b[i];
    let c;
    if (Array.isArray(x)) c = compararListas(x, y);
    else if (typeof x === "string") c = comparar(x, y);
    else c = x < y ? -1 : x > y ? 1 : 0;
    if (c) return c;
  }
  return a.length - b.length;
}

const PADROES_NUMERO = [
  new RegExp(`_${S}*(${D}{1,3})${S}*$`, "u"),
  new RegExp(`\\((${D}{1,3})\\)${S}*$`, "u"),
  new RegExp(`[${S.slice(1, -1)}\\-.](${D}{1,3})${S}*$`, "u"),
];

/** O número que já está no nome, do jeito que está escrito ('2', '02'), ou null. */
export function numero_original_da_foto(nome_sem_extensao, aceitar_hifen = false) {
  const [, numero] = referencia_da_foto(nome_sem_extensao, aceitar_hifen);
  if (numero === null) return null;
  const base = strip(nome_sem_extensao);
  for (const padrao of PADROES_NUMERO) {
    const m = base.match(padrao);
    if (m && int(m[1]) === numero) return m[1];
  }
  return String(numero);
}

/** Ordem das fotos -> novos nomes: ref_1.jpg, ref_2.png... (mantém a extensão). */
export function nomes_finais_vistas(ref, fotos, manter_numero = false, aceitar_hifen = false) {
  return fotos.map((arquivo, i) => {
    const [base, ext] = splitext(basename(arquivo));
    const antigo = manter_numero ? numero_original_da_foto(base, aceitar_hifen) : null;
    return antigo ? `${ref}_${int(antigo)}_${i + 1}${ext}` : `${ref}_${i + 1}${ext}`;
  });
}

/**
 * Junta as fotos de várias pastas pelo EAN/SKU (agrupar_vistas_pastas).
 * pastas: [{caminho: "rótulo da pasta", arquivos: [nomes dos ARQUIVOS da pasta, sem subpastas]}]
 * Retorna [{ref, fotos: ["rótulo/arquivo"]}].
 */
export function agrupar_vistas_pastas(pastas, aceitar_hifen = false, ordenar_por_numero = true) {
  const grupos = new Map();
  pastas.forEach((pasta, indice) => {
    for (const arquivo of pasta.arquivos) {
      const caminho = pasta.caminho + "/" + arquivo;
      const [base, ext] = splitext(arquivo);
      if (!EXTENSOES_IMAGEM.includes(ext.toLowerCase()) || arquivo.startsWith("~westsup_")) continue;
      const [ref, numero] = referencia_da_foto(base, aceitar_hifen);
      const chave = chave_codigo(ref);
      if (!grupos.has(chave)) grupos.set(chave, { ref, fotos: [] });
      let ordem;
      if (numero !== null) ordem = numero;
      else if (chave_codigo(base) === chave) ordem = -1;   // só o código: vem primeiro
      else ordem = 10000;                                  // com descrição (Dobra, Verso...)
      if (ordenar_por_numero) grupos.get(chave).fotos.push([ordem, indice, arquivo.toLowerCase(), caminho]);
      else grupos.get(chave).fotos.push([indice, ordem === -1 ? -1 : 0, _chave_natural(arquivo), caminho]);
    }
  });
  return [...grupos.keys()].sort(comparar).map((chave) => {
    const g = grupos.get(chave);
    g.fotos.sort(compararTuplas);
    return { ref: g.ref, fotos: g.fotos.map((f) => f[3]) };
  });
}

/**
 * O que renomear_vistas_multi faria, sem mexer em nada: [[original, alvo]] e os avisos de conflito.
 * existentes: Map(rótulo da pasta -> Set dos nomes de arquivo em minúsculas) — o Windows não
 * diferencia maiúsculas, então "já existe" é sem diferenciar.
 */
export function planejar_renomeio(grupos, existentes, manter_numero = false, aceitar_hifen = false) {
  const avisos = [], plano = [];
  for (const [ref, fotos] of grupos) {
    const finais = nomes_finais_vistas(ref, fotos, manter_numero, aceitar_hifen);
    const proprios = new Set(fotos.map((c) => c.toLowerCase()));
    const alvos = fotos.map((c, k) => dirname(c) + "/" + finais[k]);
    let conflito = null;
    for (const alvo of alvos) {
      if ((existentes.get(dirname(alvo)) || new Set()).has(basename(alvo).toLowerCase()) && !proprios.has(alvo.toLowerCase())) conflito = alvo;
    }
    if (conflito) {
      avisos.push(`${ref}: já existe outro arquivo "${basename(conflito)}" em ${dirname(conflito)}. Essa referência não foi renomeada.`);
      continue;
    }
    fotos.forEach((original, k) => { if (basename(original) !== basename(alvos[k])) plano.push([original, alvos[k]]); });
  }
  return { plano, avisos };
}

/** Fotos (nomes) do destino que são dessas referências (fotos_antigas_no_destino). */
export function fotos_antigas_no_destino(refsGrupos, arquivosDestino, refs_extras = []) {
  const refs = new Set([...refsGrupos, ...refs_extras].map((r) => chave_codigo(r)));
  const antigas = [];
  for (const arquivo of [...arquivosDestino].sort((a, b) => comparar(a.toLowerCase(), b.toLowerCase()))) {
    const [base, ext] = splitext(arquivo);
    if (!EXTENSOES_IMAGEM.includes(ext.toLowerCase())) continue;
    let [ref] = referencia_da_foto(base);
    if (!refs.has(chave_codigo(ref))) [ref] = referencia_da_foto(ref);   // EAN_2_1 -> EAN_2 -> EAN
    if (refs.has(chave_codigo(ref))) antigas.push(arquivo);
  }
  return antigas;
}

// ---------------- regras da tela (RenomeandoVistasMixin) ----------------
export const validas = (g) => g.fotos.filter((a) => !g.ignoradas.has(a));

export function questoes(g) {
  if (g.fantasma) return ["Sem fotos nas pastas"];
  const q = [];
  if (g.fora_lista) q.push("Fora da lista colada");
  if (g.ignorar) q.push("Desconsiderado");
  const n = validas(g).length;
  if (n < MINIMO_VISTAS) q.push(`Faltando vistas (${n} de ${MINIMO_VISTAS})`);
  if (g.ignoradas.size) q.push(`${g.ignoradas.size} vista(s) desconsiderada(s)`);
  return q;
}

/** Ordem da lista colada; sem lista: alfabética (_rv_aplicar_ordem). */
export function aplicar_ordem(grupos, ordem) {
  const reais = grupos.filter((g) => !g.fantasma);
  for (const g of reais) delete g.fora_lista;
  const porRef = (a, b) => comparar(a.ref.toLowerCase(), b.ref.toLowerCase());
  if (!ordem.length) return [...reais].sort(porRef);
  const por_ref = new Map(reais.map((g) => [chave_codigo(g.ref), g]));
  const nova = [], usados = new Set();
  for (const ref of ordem) {
    const chave = chave_codigo(ref);
    if (!chave || usados.has(chave)) continue;
    usados.add(chave);
    nova.push(por_ref.get(chave) || { ref, fotos: [], ignorar: false, ignoradas: new Set(), destinos: new Map(), fantasma: true });
  }
  const resto = reais.filter((g) => !usados.has(chave_codigo(g.ref))).sort(porRef);
  for (const g of resto) g.fora_lista = true;
  return nova.concat(resto);
}

export const OPCOES_FILTRO = ["Todas", `Com menos de ${MINIMO_VISTAS} fotos`, "Desconsideradas",
  "Com vistas desconsideradas", "Com algum problema", "Que serão renomeadas",
  "Só as da lista colada", "Da lista, sem fotos", "Fora da lista colada",
  "Com fotos sem destino (D1/D2)"];

// ---------------- relatório (gerar_relatorio_vistas) ----------------
const FINO = "D0D5DD";
const CORES_QUESTAO = [["Sem fotos", "FDE2E2", "B42318"], ["Desconsiderado", "E5E7EB", "374151"],
  ["Faltando", "FFF1D6", "9A5B00"], ["vista", "EDE7F6", "5B3E96"]];
const CAB = { negrito: true, cor: "FFFFFF", fundo: "1F2A44", h: "center", v: "center", borda: FINO };

function pintado(texto, base) {
  for (const [chave, fundo, cor] of CORES_QUESTAO) if (texto.includes(chave)) return { ...base, fundo, cor, negrito: true };
  return base;
}

const doisDigitos = (n) => String(n).padStart(2, "0");
export function agoraTexto(d = new Date()) {
  return `${doisDigitos(d.getDate())}/${doisDigitos(d.getMonth() + 1)}/${d.getFullYear()} ${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}`;
}

/**
 * Planilha do relatório. pastas: nomes das pastas carregadas; nomePasta(caminho) = nome real da pasta
 * da foto (para "pasta/arquivo" quando há várias). Retorna a lista de abas para criarXlsx.
 */
export function abas_relatorio_vistas(pastas, grupos, nomePasta, destino = "", agora = agoraTexto()) {
  const varias = pastas.length > 1;
  const nome = (c) => (varias ? `${nomePasta(c)}/${basename(c)}` : basename(c));
  const poucas = grupos.filter((g) => validas(g).length < MINIMO_VISTAS && !g.fantasma);
  const sem_fotos = grupos.filter((g) => g.fantasma);
  const fora_lista = grupos.filter((g) => g.fora_lista);
  const desconsideradas = grupos.filter((g) => g.ignorar);
  const com_vistas_ign = grupos.filter((g) => g.ignoradas.size);
  const problemas = grupos.map((g, i) => [i, g]).filter(([, g]) => questoes(g).length);

  const resumo = [[{ v: "RELATÓRIO DE VISTAS", e: { negrito: true, tamanho: 14, cor: "1F2A44" } }]];
  const linhas = pastas.map((p, n) => [varias ? `Pasta ${n + 1}` : "Pasta", p]);
  linhas.push(["Pasta de destino", destino || "(nenhuma: renomeia nas próprias pastas)"]);
  linhas.push(["Gerado em", agora], ["", ""],
    ["Total de referências com fotos", grupos.length - sem_fotos.length],
    ["Referências da planilha sem nenhuma foto", sem_fotos.length],
    ["Referências com fotos fora da lista colada", fora_lista.length],
    [`Referências sem ${MINIMO_VISTAS} vistas (faltando vistas)`, poucas.length],
    ["Itens (referências) desconsiderados", desconsideradas.length],
    ["Referências com vistas desconsideradas", com_vistas_ign.length],
    ["Vistas desconsideradas (fotos)", grupos.reduce((s, g) => s + g.ignoradas.size, 0)],
    ["Referências com algum problema", problemas.length],
    ["Total de fotos" + (varias ? " nas pastas" : " na pasta"), grupos.reduce((s, g) => s + g.fotos.length, 0)]);
  for (const [rotulo, valor] of linhas) resumo.push([{ v: rotulo, e: { negrito: true } }, { v: valor, e: { h: "left" } }]);

  const cab = (t) => t.map((v) => ({ v, e: CAB }));
  const cel = (v, e = {}) => ({ v, e: { v: "center", quebra: true, borda: FINO, ...e } });

  const prob = [cab(["Linha", "Referência", "Questão", "Vistas válidas", "Vistas desconsideradas", "Total de fotos"])];
  for (const [i, g] of problemas) {
    const questao = questoes(g).join("; ");
    prob.push([cel(i + 1), cel(g.ref, { formato: "@" }), cel(questao, pintado(questao, {})), cel(validas(g).length),
      cel(g.fotos.filter((a) => g.ignoradas.has(a)).map(nome).join(", ")), cel(g.fotos.length)]);
  }
  if (!problemas.length) prob.push(["", "Nenhuma referência com problema", "", "", "", ""]);

  const todas = [cab(["Linha", "Referência", "Situação", "Vistas válidas", "Ordem das vistas", "Vistas desconsideradas"])];
  grupos.forEach((g, i) => {
    const q = questoes(g);
    const situacao = q.length ? q.join("; ") : "OK";
    const v = validas(g);
    todas.push([cel(i + 1), cel(g.ref, { formato: "@" }), cel(situacao, q.length ? pintado(situacao, {}) : { negrito: true, cor: "1A7F37" }),
      cel(v.length), cel(v.map((a, n) => `${n + 1}: ${nome(a)}`).join(", ")),
      cel(g.fotos.filter((a) => g.ignoradas.has(a)).map(nome).join(", "))]);
  });

  return [
    { nome: "Resumo", linhas: resumo, larguras: [46, 60] },
    { nome: "Problemas", linhas: prob, larguras: [8, 26, 52, 14, 60, 13], congelar: "A2", filtro: `A1:F${Math.max(2, prob.length)}` },
    { nome: "Todas as referências", linhas: todas, larguras: [8, 26, 52, 14, 70, 50], congelar: "A2", filtro: `A1:F${Math.max(2, todas.length)}` },
  ];
}

export const relatorio_vistas = (...args) => criarXlsx(abas_relatorio_vistas(...args));
