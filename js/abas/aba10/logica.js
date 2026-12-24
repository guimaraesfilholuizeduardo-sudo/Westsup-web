// Aba 10 - Extraindo Fotos: as regras (tradução fiel de abas/aba_10_extraindo_fotos/logica.py).
// Para cada linha colada (SKU e/ou ID), acha nas pastas as fotos daquele código:
//   ABC123     -> TODAS as fotos do código;    ABC123_01 -> SÓ a foto 01 do código.
// O motor é o mesmo da aba 07 (ligacao_de_nomes.js): pedaços inteiros do nome, dúvida vira "⚠ Conferir" e
// só entra aprovada, cópia idêntica com o mesmo nome vai uma vez só. Nada é mexido nas pastas.
import { limpar_celula } from "../../nucleo/texto.js";
import { strip, int, comparar, splitext, S, D } from "../../nucleo/py.js";
import { EXTENSOES_IMAGEM, _numero_de_foto, _chave_natural, compararListas } from "../../nucleo/fotos.js";
import {
  analisar_referencia, analisar_nome_de_foto, parece_notacao_cientifica, conferir_trecho, achar_fotos_repetidas,
  basename, ORDEM_ESTADO, MAX_PEDACOS_REFERENCIA,
} from "../../nucleo/ligacao_de_nomes.js";

export const TITULO_ZIP = "Extraindo Fotos";

// "_01" no fim de uma célula colada (número da foto pedido)
const RE_NUMERO_PEDIDO = new RegExp(`^([^\\n]*?)[${S.slice(1, -1)}_]*_(${D}{1,3})$`, "u");

/** Lê uma célula colada: {texto, codigo, numero (ou null = todas), erro}. */
export function ler_pedido(celula) {
  let texto = limpar_celula(String(celula), true);
  const pedido = { texto, codigo: texto, numero: null, erro: "" };
  if (!texto) return pedido;
  if (parece_notacao_cientifica(texto)) {
    pedido.erro = "Número estragado pelo Excel (ex.: 7,89E+12): formate a coluna como Número ou Texto";
    return pedido;
  }
  const [base, ext] = splitext(texto);
  if (EXTENSOES_IMAGEM.includes(ext.toLowerCase()) && strip(base)) texto = strip(base);
  let codigo = texto;
  const m = RE_NUMERO_PEDIDO.exec(texto);
  if (m && strip(m[1], " _-.") && _numero_de_foto(m[2])) {
    codigo = strip(m[1], " _-.");
    pedido.numero = int(m[2]);
  }
  pedido.codigo = codigo;
  if (!analisar_referencia(codigo).tok.length) pedido.erro = "Sem letras nem números para procurar";
  return pedido;
}

/** Procura, em cada foto, cada um dos códigos: Map(chave -> {fotos: [achado], parecidas: [[caminho, motivo]]}). */
function achar_fotos_dos_codigos(fotos, codigos) {
  const porTok = new Map(), porCompacto = new Map(), resultado = new Map();
  const empilhar = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
  for (const [chave, ref] of codigos) {
    empilhar(porTok, ref.tok.join("\u0000"), chave);
    if (ref.compacto) empilhar(porCompacto, ref.compacto, chave);
    resultado.set(chave, { fotos: [], parecidas: [] });
  }
  for (const [caminho, n_pasta, tamanho] of fotos) {
    const arquivo = basename(caminho);
    const nome = analisar_nome_de_foto(splitext(arquivo)[0]);
    const { tok, bruto } = nome;
    const total = tok.length;
    const candidatos = new Map();
    for (let i = 0; i < total; i++) {
      for (let j = i + 1; j <= Math.min(total, i + MAX_PEDACOS_REFERENCIA); j++) {
        const achou = new Set(porTok.get(tok.slice(i, j).join("\u0000")) || []);
        if (!tok.slice(i, j).some((t) => t.startsWith("#"))) for (const c of porCompacto.get(bruto.slice(i, j).join("")) || []) achou.add(c);
        for (const chave of achou) {
          const [estado, numero, , motivos] = conferir_trecho(nome, i, j, codigos.get(chave).forte);
          const atual = candidatos.get(chave);
          const melhor = !atual || ORDEM_ESTADO[estado] < ORDEM_ESTADO[atual.estado] ||
            (estado === atual.estado && j - i > atual.j - atual.i);
          if (melhor) candidatos.set(chave, { i, j, estado, numero, motivos });
        }
      }
    }
    for (const [chave, c] of candidatos) {
      if (c.estado === "parecida") { resultado.get(chave).parecidas.push([caminho, c.motivos[0]]); continue; }
      resultado.get(chave).fotos.push({
        caminho, n_pasta, tamanho, nome: arquivo, estado: c.estado, motivos: [...c.motivos], numero: c.numero,
        barras: bruto.filter((_, k) => tok[k].startsWith("#") && !(c.i <= k && k < c.j)),
      });
    }
  }
  return resultado;
}

/** Identidade de uma linha aprovada: se a linha colada ou as fotos dela mudarem, a aprovação some. */
export const chave_de_aprovacao_extracao = (item) => JSON.stringify([item.linha, item.texto, item.fotos.map((f) => f[0])]);

const rotulo_numero = (n) => "_" + String(n).padStart(2, "0");
const contar = (valores) => { const m = new Map(); for (const v of valores) m.set(v, (m.get(v) || 0) + 1); return m; };

/**
 * A prévia/plano: que fotos cada linha colada leva para o ZIP (planejar_extracao).
 * fotos: [[caminho, n_pasta, tamanho]] (LeitorDeFotos.listar); celulas: linhas coladas (TAB separa células);
 * resumo(caminho) -> Promise<hash>. Devolve {linhas, arquivos, avisos}, igual ao programa.
 */
export async function planejar_extracao(fotos, celulas, aprovadas = new Set(), resumo = null) {
  const tamanhos = new Map(fotos.map(([c, , t]) => [c, t]));
  const linhas = [], vistas = new Map(), codigos = new Map();
  celulas.forEach((bruto, k) => {
    const n = k + 1;
    const pedidos = String(bruto).split("\t").map(ler_pedido).filter((p) => p.texto);
    if (!pedidos.length) return;
    const item = { linha: n, texto: pedidos.map((p) => p.texto).join("  |  "), pedidos, estado: "ok", situacao: "",
      aprovada: false, ok: false, fotos: [], fora: [], notas: [] };
    linhas.push(item);
    const comErro = pedidos.filter((p) => p.erro);
    if (comErro.length) {
      item.estado = "erro";
      // igual ao programa: o texto depois do primeiro ": " da mensagem '"célula": erro'
      const primeira = `"${comErro[0].texto}": ${comErro[0].erro}`;
      item.situacao = "✕ " + primeira.slice(primeira.indexOf(": ") + 2);
      item.notas.push(...comErro.map((p) => `"${p.texto}": ${p.erro}`));
      return;
    }
    const chaveLinha = JSON.stringify(pedidos.map((p) => [analisar_referencia(p.codigo).chave, p.numero || 0])
      .sort((a, b) => comparar(a[0], b[0]) || a[1] - b[1]));
    if (vistas.has(chaveLinha)) {
      item.estado = "repetida";
      item.situacao = `Repetida (igual à linha ${vistas.get(chaveLinha)})`;
      item.notas.push("As fotos desta linha já vão pela outra linha.");
      return;
    }
    vistas.set(chaveLinha, n);
    for (const p of pedidos) {
      const ref = analisar_referencia(p.codigo);
      if (!codigos.has(ref.chave)) codigos.set(ref.chave, ref);
      p.chave = ref.chave;
    }
  });

  const achados = achar_fotos_dos_codigos(fotos, codigos);
  const ordem = new Map(fotos.map(([c], k) => [c, k]));

  for (const item of linhas) {
    if (item.estado === "erro" || item.estado === "repetida") continue;
    // códigos de barras colados nesta linha (ex.: o ID ao lado do SKU), pela chave GTIN
    const barrasDaLinha = new Set(item.pedidos.flatMap((p) => codigos.get(p.chave).tok.filter((t) => t.startsWith("#"))));
    const escolhidas = new Map(), parecidas = new Map(), doCodigo = new Map();
    for (const p of item.pedidos) {
      const grupo = achados.get(p.chave);
      doCodigo.set(p.texto, grupo.fotos);
      for (const [c, motivo] of grupo.parecidas) if (!parecidas.has(c)) parecidas.set(c, `parecida com "${p.codigo}": ${motivo}`);
      for (const a of grupo.fotos) {
        if (p.numero !== null && a.numero !== p.numero) continue;
        const atual = escolhidas.get(a.caminho);
        // a mesma foto achada por dois códigos da linha: vale a leitura sem dúvida
        if (!atual || (a.estado === "ok" && atual.estado !== "ok")) escolhidas.set(a.caminho, { ...a, motivos: [...a.motivos] });
      }
    }
    for (const c of escolhidas.keys()) parecidas.delete(c);
    const duvidar = (a, motivo) => { a.estado = "duvida"; a.motivos.push(motivo); };

    // códigos de barras do nome que não são os desta linha (só quando a linha tem um código de barras)
    if (barrasDaLinha.size) {
      for (const a of escolhidas.values()) {
        const outro = a.barras.find((b) => !barrasDaLinha.has(analisar_referencia(b).tok[0]));
        if (outro !== undefined) duvidar(a, `o nome tem o código ${outro}, que não é o desta linha`);
      }
    }

    // a mesma foto duas vezes (conteúdo idêntico E mesmo nome ou mesmo número): fica a primeira
    const emOrdem = [...escolhidas.keys()].sort((a, b) => ordem.get(a) - ordem.get(b));
    const repetidas = await achar_fotos_repetidas(emOrdem, tamanhos, resumo);
    for (const [c, f] of repetidas) {
      const a = escolhidas.get(c), b = escolhidas.get(f);
      if (a.nome.toLowerCase() !== b.nome.toLowerCase() && !(a.numero !== null && a.numero === b.numero)) repetidas.delete(c);
    }
    const vao = [];
    for (const [c, a] of escolhidas) {
      if (repetidas.has(c)) item.fora.push([c, `mesma foto (conteúdo idêntico) que ${basename(repetidas.get(c))}: vai uma vez só`]);
      else vao.push(a);
    }
    vao.sort((a, b) => (a.numero !== null) - (b.numero !== null) || (a.numero || 0) - (b.numero || 0) ||
      compararListas(_chave_natural(a.nome), _chave_natural(b.nome)) || a.n_pasta - b.n_pasta);

    // duas fotos DIFERENTES com o mesmo número ou com o mesmo nome: não dá para saber qual é a certa
    const porNumero = contar(vao.filter((a) => a.numero !== null).map((a) => a.numero));
    const porNome = contar(vao.map((a) => a.nome.toLowerCase()));
    for (const a of vao) {
      if (a.numero !== null && porNumero.get(a.numero) > 1) {
        duvidar(a, `há ${porNumero.get(a.numero)} fotos diferentes com o número ${rotulo_numero(a.numero)} deste código`);
      }
      const iguais = porNome.get(a.nome.toLowerCase());
      if (iguais > 1) duvidar(a, `há ${iguais} fotos diferentes com este mesmo nome em pastas diferentes`);
    }

    for (const a of vao) item.fotos.push([a.caminho, a.estado === "duvida" ? "⚠ " + a.motivos[0] : `pasta ${a.n_pasta + 1}`]);
    item.fora.push(...[...parecidas].sort((x, y) => compararListas(_chave_natural(basename(x[0])), _chave_natural(basename(y[0])))));

    const duvidas = vao.filter((a) => a.estado === "duvida");
    const numerados = item.pedidos.filter((p) => p.numero !== null);
    if (!vao.length) {
      item.estado = "erro";
      if (numerados.some((p) => doCodigo.get(p.texto).length)) {
        const p = numerados[0], todas = doCodigo.get(p.texto);
        const existentes = [...new Set(todas.map((a) => (a.numero !== null ? rotulo_numero(a.numero) : a.nome)))]
          .sort((a, b) => compararListas(_chave_natural(a), _chave_natural(b)));
        item.situacao = `✕ Sem a foto ${rotulo_numero(p.numero)}`;
        item.notas.push(`O código "${p.codigo}" tem ${todas.length} foto(s), mas nenhuma com o número ${rotulo_numero(p.numero)}: ` +
          existentes.slice(0, 12).join(", ") + (existentes.length > 12 ? "…" : ""));
        if (todas.every((a) => a.numero === null)) {
          item.notas.push("As fotos deste código não têm número _01, _02… no nome. Cole só o código (sem o _NN) para trazer todas.");
        }
      } else if (parecidas.size) {
        item.situacao = `✕ Sem fotos (${parecidas.size} parecida(s) de fora)`;
        item.notas.push("Nenhuma foto com este código exato. As parecidas (outro código que começa igual) não entram: veja o motivo de cada uma.");
      } else item.situacao = "✕ Sem fotos nas pastas";
      continue;
    }

    item.notas.push(`${vao.length} foto(s) para o ZIP` + (item.fora.length ? `, ${item.fora.length} de fora (veja o motivo de cada uma)` : ""));
    for (const p of numerados) item.notas.push(`"${p.texto}": só a foto ${rotulo_numero(p.numero)} do código "${p.codigo}".`);
    if (duvidas.length) {
      item.estado = "conferir";
      item.notas.push(...duvidas.map((a) => `⚠ ${a.nome} (pasta ${a.n_pasta + 1}): ` + a.motivos.join("; ")));
      item.aprovada = item.ok = aprovadas.has(chave_de_aprovacao_extracao(item));
      item.situacao = item.aprovada ? `✓ Conferida · ${vao.length} foto(s)` : `⚠ Conferir · ${vao.length} foto(s), ${duvidas.length} em dúvida`;
    } else {
      item.ok = true;
      item.situacao = `OK · ${vao.length} foto(s)`;
    }
  }

  let arquivos = [...new Set(linhas.filter((l) => l.ok).flatMap((l) => l.fotos.map((f) => f[0])))];
  // a mesma foto com o MESMO NOME em duas pastas, vinda de duas linhas: vai uma vez só (nomes diferentes vão sempre)
  const porNome = new Map();
  for (const c of arquivos) { const k = basename(c).toLowerCase(); if (!porNome.has(k)) porNome.set(k, []); porNome.get(k).push(c); }
  const iguais = new Set();
  for (const grupo of porNome.values()) {
    if (grupo.length > 1) for (const c of (await achar_fotos_repetidas(grupo, tamanhos, resumo)).keys()) iguais.add(c);
  }
  arquivos = arquivos.filter((c) => !iguais.has(c));
  const avisos = [];
  const mesmos = [...contar(arquivos.map((c) => basename(c).toLowerCase()))].filter(([, q]) => q > 1).map(([n]) => n).sort(comparar);
  if (mesmos.length) avisos.push(`⚠ ${mesmos.length} nome(s) aparecem em mais de uma foto diferente (ex.: ${mesmos[0]}): no ZIP a segunda ganha "(2)" no nome.`);
  return { linhas, arquivos, avisos };
}
