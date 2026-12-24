// Lê as fotos de até 4 pastas escolhidas (listar_fotos_das_pastas do programa) e guarda o que as abas
// precisam para copiar, renomear ou pôr no ZIP. Usado pelas abas 07, 10 e 11.
//   leitor.listar(pastas, subpastas) -> [[caminho, n_pasta, tamanho]], na mesma ordem do programa;
//   leitor.arquivos                  -> Map(caminho -> {dir, nome, chaveDir, arquivo});
//   leitor.resumo(caminho)           -> Promise<SHA-256 do conteúdo> (cada foto só é lida de novo se mudar).
// Nos navegadores que não abrem pastas direto (Firefox, Safari), a lista vem do <input webkitdirectory>.
import { comparar, splitext } from "./py.js";
import { EXTENSOES_IMAGEM } from "./fotos.js";

const LEITURAS_JUNTAS = 32;

/** Monta "pastas" navegáveis (como as do Chrome) a partir da lista de File com webkitRelativePath. */
function arvoreDeArquivos(arquivos) {
  const novaPasta = () => { const filhos = new Map(); return { kind: "directory", filhos, async *entries() { yield* filhos; } }; };
  const raiz = novaPasta();
  for (const f of arquivos) {
    const partes = (f.webkitRelativePath || f.name).split("/");
    let no = raiz;
    for (const p of partes.slice(1, -1)) {
      if (!no.filhos.has(p)) no.filhos.set(p, novaPasta());
      no = no.filhos.get(p);
    }
    no.filhos.set(f.name, { kind: "file", getFile: async () => f });
  }
  return raiz;
}

async function mesmaPasta(a, b) {
  return a === b || !!(a.handle && b.handle && await a.handle.isSameEntry(b.handle));
}

export async function resumoDoArquivo(arquivo) {
  const h = await crypto.subtle.digest("SHA-256", await arquivo.arrayBuffer());
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export class LeitorDeFotos {
  constructor() {
    this.arquivos = new Map();
    this._resumos = new Map();
  }

  async listar(pastas, subpastas = false) {
    // pasta repetida ou dentro de outra: as fotos dela não se repetem
    const unicas = [];
    for (const p of pastas) {
      let repetida = false;
      for (const u of unicas) if (await mesmaPasta(u, p)) repetida = true;
      if (!repetida) unicas.push(p);
    }
    const canon = unicas.map((_, i) => `${i}:`);
    for (let i = 0; i < unicas.length; i++) {
      let maior = 0;      // a pasta mais de fora: assim todas usam o mesmo ponto de partida
      for (let j = 0; j < unicas.length; j++) {
        if (i === j || !unicas[i].handle || !unicas[j].handle) continue;
        const r = await unicas[j].handle.resolve(unicas[i].handle).catch(() => null);
        if (r && r.length > maior) { maior = r.length; canon[i] = `${j}:${r.join("/")}/`; }
      }
    }
    const rotulos = new Set(), achadas = [], vistos = new Set();
    for (let n = 0; n < unicas.length; n++) {
      const p = unicas[n];
      let rotulo = p.nome;
      for (let k = 2; rotulos.has(rotulo); k++) rotulo = `${p.nome} (${k})`;
      rotulos.add(rotulo);
      const ler = async (dir, rel, principal) => {
        const entradas = [];
        try { for await (const [nome, h] of dir.entries()) entradas.push([nome, h]); }
        catch (e) { if (principal) throw e; return; }        // subpasta sem permissão: pulada
        entradas.sort((a, b) => comparar(a[0].toLowerCase(), b[0].toLowerCase()));
        for (const [nome, h] of entradas) {
          if (h.kind === "directory") { if (subpastas) await ler(h, `${rel}${nome}/`, false); continue; }
          if (!EXTENSOES_IMAGEM.includes(splitext(nome)[1].toLowerCase()) || nome.startsWith("~westsup_")) continue;
          const chaveDir = (canon[n] + rel).toLowerCase(), chave = chaveDir + nome.toLowerCase();
          if (vistos.has(chave)) continue;
          vistos.add(chave);
          achadas.push({ caminho: `${rotulo}/${rel}${nome}`, n_pasta: n, dir, nome, chaveDir, h });
        }
      };
      await ler(p.handle || arvoreDeArquivos(p.arquivos), "", true);
    }
    // várias leituras ao mesmo tempo (o tamanho de cada foto vem do arquivo)
    const lidos = new Array(achadas.length);
    let proxima = 0;
    await Promise.all(Array.from({ length: LEITURAS_JUNTAS }, async () => {
      while (proxima < achadas.length) {
        const k = proxima++;
        try { lidos[k] = await achadas[k].h.getFile(); } catch { /* sumiu no meio da leitura: fica de fora */ }
      }
    }));
    this.arquivos = new Map();
    const fotos = [];
    achadas.forEach((a, k) => {
      if (!lidos[k]) return;
      this.arquivos.set(a.caminho, { dir: a.dir, nome: a.nome, chaveDir: a.chaveDir, arquivo: lidos[k] });
      fotos.push([a.caminho, a.n_pasta, lidos[k].size]);
    });
    return fotos;
  }

  async resumo(caminho) {
    const a = this.arquivos.get(caminho).arquivo;
    const chave = `${caminho}|${a.size}|${a.lastModified}`;
    if (!this._resumos.has(chave)) this._resumos.set(chave, await resumoDoArquivo(a));
    return this._resumos.get(chave);
  }

  /** Abre a foto numa guia nova do navegador. */
  abrir(caminho) {
    const a = this.arquivos.get(caminho);
    if (!a) return;
    const url = URL.createObjectURL(a.arquivo);
    window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
}
