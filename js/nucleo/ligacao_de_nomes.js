// Ligação de nomes (equivalente a nucleo/ligacao_de_nomes.py): descobre, com segurança, a que linha
// da planilha (referência / ID) cada foto pertence. As regras e as mensagens são as mesmas do programa:
//   - a referência só "bate" com pedaços INTEIROS do nome ("2811" nunca acha "28111");
//   - códigos de barras (8+ dígitos) são comparados pela chave GTIN (sem zeros à esquerda e sem o
//     dígito verificador quando ele confere);
//   - o que vem colado antes/depois decide entre aceitar, ficar em dúvida ou ser "parecida" (outra referência);
//   - cada foto fica com UMA linha só; contradição vira conflito, nunca palpite.
import { limpar_celula } from "./texto.js";
import { strip, isdigit, int, splitext, D } from "./py.js";
import { _numero_de_foto } from "./fotos.js";
import { RE_COMBINANTE } from "./combinantes.js";

export const DIGITOS_CODIGO_DE_BARRAS = 8;
export const MAX_PEDACOS_REFERENCIA = 12;

const ESP = "[\\t\\n\\v\\f\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]";
const RE_COPIA_NO_FIM = new RegExp(`${ESP}*\\((${D}{1,3})\\)${ESP}*$`, "u");
const RE_PEDACO_NOME = /[\p{L}\p{N}]+/gu;
const RE_NOTACAO_CIENTIFICA = new RegExp(`^${D}+(?:[.,]${D}+)?[eE][+-]?${D}+\\n?$`, "u");
export const ORDEM_ESTADO = { ok: 0, duvida: 1, parecida: 2 };

const soAlgarismos = (s) => /^[0-9]+$/.test(s);
const tamanho = (s) => [...s].length;
export const basename = (c) => c.slice(c.lastIndexOf("/") + 1);
export const dirname = (c) => (c.includes("/") ? c.slice(0, c.lastIndexOf("/")) : "");

// ---------------------------------------------------------------------------
// CÓDIGOS DE BARRAS
// ---------------------------------------------------------------------------

export function gtin_valido(numero) {
  if (!soAlgarismos(numero) || ![8, 12, 13, 14].includes(numero.length)) return false;
  let soma = 0;
  const corpo = numero.slice(0, -1).split("").reverse();
  corpo.forEach((c, n) => { soma += Number(c) * (n % 2 === 0 ? 3 : 1); });
  return (10 - (soma % 10)) % 10 === Number(numero.at(-1));
}

export function chave_gtin(numero) {
  const corpo = gtin_valido(numero) ? numero.slice(0, -1) : numero;
  return "#" + (corpo.replace(/^0+/, "") || "0");
}

export function parece_notacao_cientifica(texto) {
  return RE_NOTACAO_CIENTIFICA.test(limpar_celula(String(texto)).replace(/ /g, ""));
}

// ---------------------------------------------------------------------------
// PEDAÇOS DE UM NOME
// ---------------------------------------------------------------------------

function texto_comparavel(texto) {
  return limpar_celula(String(texto)).normalize("NFKD").replace(RE_COMBINANTE, "").toLowerCase();
}

function tipo_do_pedaco(p) {
  if (soAlgarismos(p)) return "num";
  if ([...p].some((c) => isdigit(c))) return "mix";
  return "pal";
}

const pedaco_canonico = (p) => (soAlgarismos(p) && p.length >= DIGITOS_CODIGO_DE_BARRAS ? chave_gtin(p) : p);

function quebrar_em_pedacos(texto) {
  texto = texto_comparavel(texto);
  const pedacos = [], separadores = [];
  let fim = 0;
  for (const m of texto.matchAll(RE_PEDACO_NOME)) {
    pedacos.push(m[0]);
    separadores.push(texto.slice(fim, m.index));
    fim = m.index + m[0].length;
  }
  return [pedacos, separadores];
}

export function analisar_nome_de_foto(base) {
  let texto = limpar_celula(String(base));
  let copia = null;
  const m = RE_COPIA_NO_FIM.exec(texto);
  if (m && strip(texto.slice(0, m.index))) {
    copia = int(m[1]);
    texto = texto.slice(0, m.index);
  }
  const [pedacos, separadores] = quebrar_em_pedacos(texto);
  return { base, sem_copia: texto, copia, bruto: pedacos, sep: separadores,
    tok: pedacos.map(pedaco_canonico), tipo: pedacos.map(tipo_do_pedaco) };
}

export function analisar_referencia(ref) {
  const [pedacos] = quebrar_em_pedacos(ref);
  const tok = pedacos.map(pedaco_canonico);
  const temCodigo = tok.some((t) => t.startsWith("#"));
  const compacto = pedacos.join("");
  const forte = temCodigo || (tamanho(compacto) >= 5 && [...compacto].some((c) => isdigit(c)));
  return { tok, chave: tok.join(""), compacto: temCodigo ? "" : compacto, forte };
}

// ---------------------------------------------------------------------------
// O TRECHO ACHADO PODE SER A REFERÊNCIA?
// ---------------------------------------------------------------------------

const colado = (sep) => !!sep && [...sep].every((c) => c === "-" || c === ".");
const curto = (p, t) => t === "num" && p.length < DIGITOS_CODIGO_DE_BARRAS;

export function conferir_trecho(nome, i, j, forte) {
  const { tipo, bruto, sep } = nome;
  const total = bruto.length;
  let estado = "ok";
  const motivos = [];
  let numero = null, k_numero = null;
  const duvida = (t) => { estado = "duvida"; motivos.push(t); };
  const parecida = (t) => ["parecida", null, null, [t]];

  if (i > 0) {
    const a = i - 1;
    if (curto(bruto[a], tipo[a])) {
      if (_numero_de_foto(bruto[a]) && !colado(sep[i]) && tipo.slice(0, a).every((t) => t === "pal")) {
        numero = int(bruto[a]); k_numero = a;
        duvida(`o número da foto (${bruto[a]}) vem antes da referência`);
      } else return parecida(`"${bruto[a]}" vem colado antes da referência (pode ser outro código)`);
    } else if (tipo[a] === "mix") {
      if (colado(sep[i])) return parecida(`"${bruto[a]}" vem colado antes da referência (pode ser outro código)`);
      duvida(`"${bruto[a]}" vem antes da referência (pode fazer parte do código)`);
    } else if (tipo[a] === "pal" && colado(sep[i])) {
      duvida(`"${bruto[a]}${sep[i]}" vem grudado antes da referência (pode fazer parte do código)`);
    }
    if (!forte) duvida("a referência é curta e aparece no meio do nome");
  }

  const numeros = [];
  for (let k = j; k < total; k++) {
    if (curto(bruto[k], tipo[k])) {
      if (_numero_de_foto(bruto[k])) numeros.push(k);
      else if (k === j) return parecida(`depois da referência vem "${sep[k]}${bruto[k]}" (pode ser outra referência)`);
    } else if (k === j && tipo[k] === "mix") {
      if (colado(sep[k])) return parecida(`depois da referência vem "${sep[k]}${bruto[k]}" (pode ser outra referência)`);
      duvida(`depois da referência vem "${bruto[k]}" (pode ser outra variação do produto)`);
    } else if (k === j && tipo[k] === "pal" && colado(sep[k])) {
      duvida(`depois da referência vem "${sep[k]}${bruto[k]}" grudado (pode fazer parte do código)`);
    }
  }
  if (numeros.length) {
    const k = numeros.at(-1);
    if (numeros[0] === j && colado(sep[j])) {
      if (numeros.length > 1) return parecida(`depois da referência vem "${sep[j]}${bruto[j]}" e ainda outro número (deve ser outra referência)`);
      duvida(`o número da foto vem grudado com "${sep[j]}" (${sep[j]}${bruto[j]}): pode ser parte do código`);
    }
    if (numeros.length > 1) duvida(`há mais de um número depois da referência; usei o último (${bruto[k]}) como número da foto`);
    if (numero !== null) duvida("há número antes e depois da referência");
    numero = int(bruto[k]); k_numero = k;
  }
  return [estado, numero, k_numero, motivos];
}

function descricao_depois(nome, j, k_numero) {
  const { tipo } = nome;
  if (k_numero !== null || j >= tipo.length || tipo.slice(j).some((t) => t !== "pal")) return null;
  const original = nome.sem_copia.normalize("NFC");
  const achados = [...original.matchAll(RE_PEDACO_NOME)];
  const texto = achados.length === tipo.length ? original.slice(achados[j].index) : nome.bruto.slice(j).join(" ");
  return strip(texto, " _-.") || null;
}

// ---------------------------------------------------------------------------
// O MOTOR
// ---------------------------------------------------------------------------

/**
 * fotos: [[caminho, n_pasta, tamanho]] (caminho com "/"); linhas: [{linha, ref, id, buscar_id}].
 * Devolve {por_linha: Map(linha -> {fotos, conflitos, parecidas}), sobras, desalinhos}, igual ao programa.
 */
export function ligar_fotos_as_linhas(fotos, linhas) {
  const info = new Map();
  const porTok = new Map(), porCompacto = new Map(), porId = new Map();
  const empilhar = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
  for (const item of linhas) {
    const r = analisar_referencia(item.ref);
    const numId = limpar_celula(String(item.id));
    const chaveId = soAlgarismos(numId) && numId.length >= DIGITOS_CODIGO_DE_BARRAS ? chave_gtin(numId) : null;
    info.set(item.linha, { ref: r, id: numId, chave_id: chaveId });
    if (r.tok.length) {
      empilhar(porTok, r.tok.join("\u0000"), item.linha);
      if (r.compacto) empilhar(porCompacto, r.compacto, item.linha);
    }
    if (chaveId && item.buscar_id !== false) empilhar(porId, chaveId, item.linha);
  }
  const resultado = new Map([...info.keys()].map((n) => [n, { fotos: [], conflitos: [], parecidas: [] }]));
  const sobras = [], desalinhos = [];

  for (const foto of fotos) {
    const [caminho, n_pasta] = foto;
    const tam = foto.length > 2 ? foto[2] : null;
    const arquivo = basename(caminho);
    const [base, ext] = splitext(arquivo);
    const nome = analisar_nome_de_foto(base);
    const { tok, bruto } = nome;
    const total = tok.length;
    const candidatos = new Map();

    const guardar = (linha, via, i, j, estado, numero, k_numero, motivos) => {
      const atual = candidatos.get(linha);
      const novo = { via, i, j, estado, numero, k_numero, motivos };
      const chave = (c) => [ORDEM_ESTADO[c.estado], c.via !== "ref" ? 1 : 0, -(c.j - c.i)];
      if (!atual) { candidatos.set(linha, novo); return; }
      const a = chave(novo), b = chave(atual);
      for (let x = 0; x < 3; x++) { if (a[x] < b[x]) { candidatos.set(linha, novo); return; } if (a[x] > b[x]) return; }
    };

    // 1) a referência dentro do nome
    for (let i = 0; i < total; i++) {
      for (let j = i + 1; j <= Math.min(total, i + MAX_PEDACOS_REFERENCIA); j++) {
        const achou = new Set(porTok.get(tok.slice(i, j).join("\u0000")) || []);
        if (!tok.slice(i, j).some((t) => t.startsWith("#"))) for (const l of porCompacto.get(bruto.slice(i, j).join("")) || []) achou.add(l);
        for (const linha of achou) {
          const [estado, numero, k_numero, motivos] = conferir_trecho(nome, i, j, info.get(linha).ref.forte);
          guardar(linha, "ref", i, j, estado, numero, k_numero, motivos);
        }
      }
    }
    // 2) o ID dentro do nome
    for (let k = 0; k < total; k++) {
      for (const linha of porId.get(tok[k]) || []) {
        let [estado, numero, k_numero, motivos] = conferir_trecho(nome, k, k + 1, true);
        if (estado !== "parecida") {
          const pelaRef = candidatos.get(linha);
          if (!pelaRef) {
            const outros = [];
            for (let x = 0; x < total; x++) {
              if (x !== k && x !== k_numero && (nome.tipo[x] === "num" || nome.tipo[x] === "mix") && !tok[x].startsWith("#")) outros.push(bruto[x]);
            }
            if (outros.length) {
              estado = "duvida";
              motivos = [...motivos, `a referência desta linha não aparece no nome, que tem "${outros[0]}" (confira se é deste produto)`];
            }
          } else if (pelaRef.estado === "parecida") {
            estado = "duvida";
            motivos = [...motivos, "tem o ID desta linha, mas a referência aparece com outra coisa colada: " + pelaRef.motivos[0]];
          }
        }
        guardar(linha, "id", k, k + 1, estado, numero, k_numero, motivos);
      }
    }

    const validos = new Map([...candidatos].filter(([, c]) => c.estado !== "parecida"));
    if (!validos.size) {
      for (const [n, c] of candidatos) resultado.get(n).parecidas.push([caminho, c.motivos[0]]);
      sobras.push(caminho);
      continue;
    }

    // 3) códigos de barras do nome que são o ID de alguma linha
    const reivindicam = new Map();
    for (let k = 0; k < total; k++) for (const linha of porId.get(tok[k]) || []) if (!reivindicam.has(linha)) reivindicam.set(linha, k);

    let vencedor = null;
    if (validos.size === 1) vencedor = [...validos.keys()][0];
    else {
      const porRef = new Map([...validos].filter(([, c]) => c.via === "ref"));
      if (porRef.size === validos.size) {
        let maior = null, chaveMaior = null;
        for (const [n, c] of porRef) {
          const k = [c.j - c.i, tamanho(info.get(n).ref.chave)];
          if (maior === null || k[0] > chaveMaior[0] || (k[0] === chaveMaior[0] && k[1] > chaveMaior[1])) { maior = n; chaveMaior = k; }
        }
        const { i: mi, j: mj } = porRef.get(maior);
        if ([...porRef].every(([n, c]) => n === maior || (mi <= c.i && c.j <= mj && (c.j - c.i) < (mj - mi)))) vencedor = maior;
      }
    }
    if (vencedor !== null && [...reivindicam.keys()].some((n) => n !== vencedor)) vencedor = null;
    if (vencedor === null) {
      const envolvidas = [...new Set([...validos.keys(), ...reivindicam.keys()])].sort((a, b) => a - b);
      for (const n of envolvidas) {
        const outras = envolvidas.filter((x) => x !== n).map(String);
        let motivo;
        if (reivindicam.has(n) && validos.get(n)?.via !== "ref") motivo = `tem o código de barras (ID) desta linha, mas a referência da linha ${outras.join(", ")}`;
        else if (envolvidas.some((x) => x !== n && reivindicam.has(x))) {
          const alvo = envolvidas.filter((x) => x !== n && reivindicam.has(x)).map(String);
          motivo = `tem a referência desta linha, mas o código de barras (ID) da linha ${alvo.join(", ")}`;
        } else motivo = `também serve para a linha ${outras.join(", ")} (nenhuma referência contém a outra)`;
        resultado.get(n).conflitos.push([caminho, motivo]);
      }
      for (const [n, c] of validos) if (c.via === "ref") for (const x of reivindicam.keys()) if (x !== n) desalinhos.push([n, x]);
      continue;
    }

    const c = validos.get(vencedor);
    const dados = info.get(vencedor);
    let estado = c.estado;
    const motivos = [...c.motivos];
    let confere = null;
    if (dados.chave_id) {
      for (let k = 0; k < total; k++) {
        if ((c.i <= k && k < c.j && c.via === "ref") || !tok[k].startsWith("#")) continue;
        if (tok[k] === dados.chave_id) {
          if (confere !== "outro") confere = bruto[k].replace(/^0+/, "") === dados.id.replace(/^0+/, "") ? "igual" : "sem_verificador";
        } else {
          confere = "outro";
          estado = "duvida";
          motivos.push(`o nome tem o código ${bruto[k]}, que não é o ID desta linha (${dados.id})`);
        }
      }
      if (c.via === "id" && confere === null) confere = "igual";
    }
    const serie = bruto.filter((_, x) => x !== c.k_numero).join("_");
    let nota;
    if (c.via === "id") nota = "achada pelo ID";
    else if (confere === "igual") nota = "EAN do nome confere";
    else if (confere === "sem_verificador") nota = "EAN do nome confere (sem o último dígito)";
    else nota = "";
    if (estado === "duvida") nota = "⚠ " + motivos[0];
    resultado.get(vencedor).fotos.push({
      caminho, n_pasta, tamanho: tam, nome: arquivo, ext, via: c.via, estado, motivos, numero: c.numero,
      copia: nome.copia, serie, descricao: c.via === "ref" ? descricao_depois(nome, c.j, c.k_numero) : null,
      exato: c.i === 0 && c.j === total && nome.copia === null, confere_id: confere, nota,
    });
  }
  return { por_linha: resultado, sobras, desalinhos };
}

/**
 * {caminho repetido: caminho que fica} para arquivos de conteúdo idêntico.
 * resumo(caminho) -> Promise<texto> (ex.: SHA-256). Só lê os que têm o mesmo tamanho.
 */
export async function achar_fotos_repetidas(caminhos, tamanhos, resumo) {
  const porTamanho = new Map();
  for (const c of caminhos) {
    const t = tamanhos.get(c);
    if (t === undefined || t === null) continue;
    if (!porTamanho.has(t)) porTamanho.set(t, []);
    porTamanho.get(t).push(c);
  }
  const repetidas = new Map();
  for (const grupo of porTamanho.values()) {
    if (grupo.length < 2) continue;
    const primeiro = new Map();
    for (const c of grupo) {
      let r;
      try { r = await resumo(c); } catch { continue; }
      if (primeiro.has(r)) repetidas.set(c, primeiro.get(r));
      else primeiro.set(r, c);
    }
  }
  return repetidas;
}
