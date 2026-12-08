// Acesso às pastas do computador pelo navegador.
//
// No Chrome e no Edge (File System Access API) o site pode LER e GRAVAR direto numa pasta escolhida
// pela pessoa: é o jeito mais parecido com o programa em Python. Nos outros navegadores só dá para
// LER (seleção de pasta pelo <input webkitdirectory>) e o resultado sai num ZIP baixado.
//
//   podeGravarEmPasta          -> true no Chrome/Edge.
//   escolherPasta({gravar})    -> abre o seletor e devolve uma Pasta (ou null se cancelar).
//   pastaDeHandle(handle)      -> Pasta a partir de algo arrastado para a tela.
//   Pasta.listar({subpastas})  -> [{nome, caminho, pasta, obter(): Promise<File>}] (caminho relativo, com "/").
//   Pasta.existe(nome) / gravar(nome, blob) / subpasta(nome) / mesmaPasta(outra)
import { comparar } from "./py.js";

export const podeGravarEmPasta = typeof window !== "undefined" && "showDirectoryPicker" in window;

export class Pasta {
  constructor({ handle = null, arquivos = null, nome }) {
    this.handle = handle;            // FileSystemDirectoryHandle (Chrome/Edge)
    this.arquivos = arquivos;        // File[] com webkitRelativePath (outros navegadores, só leitura)
    this.nome = nome;
  }

  get podeGravar() { return !!this.handle; }

  async listar({ subpastas = false } = {}) {
    const saida = [];
    if (this.handle) {
      const andar = async (dir, prefixo) => {
        const filhos = [];
        for await (const [nome, h] of dir.entries()) filhos.push([nome, h]);
        filhos.sort((a, b) => comparar(a[0], b[0]));
        for (const [nome, h] of filhos) {
          if (h.kind === "file") saida.push({ nome, caminho: prefixo + nome, pastaHandle: dir, obter: () => h.getFile(), handle: h });
        }
        if (subpastas) for (const [nome, h] of filhos) if (h.kind === "directory") await andar(h, prefixo + nome + "/");
      };
      await andar(this.handle, this.nome + "/");
      return saida;
    }
    for (const f of this.arquivos) {
      const caminho = f.webkitRelativePath || f.name;
      const partes = caminho.split("/");
      if (!subpastas && partes.length > 2) continue;
      saida.push({ nome: f.name, caminho, obter: async () => f });
    }
    return saida.sort((a, b) => comparar(a.caminho, b.caminho));
  }

  async existe(nome) {
    if (!this.handle) return false;
    try { await this.handle.getFileHandle(nome); return true; } catch { return false; }
  }

  async gravar(nome, dados) {
    const h = await this.handle.getFileHandle(nome, { create: true });
    const w = await h.createWritable();
    await w.write(dados);
    await w.close();
  }

  async subpasta(nome) {
    return new Pasta({ handle: await this.handle.getDirectoryHandle(nome, { create: true }), nome });
  }

  async mesmaPasta(outra) {
    if (this.handle && outra?.handle) return this.handle.isSameEntry(outra.handle);
    return false;
  }
}

/** Abre o seletor de pasta. gravar=true pede permissão de escrita (Chrome/Edge). */
export async function escolherPasta({ gravar = false, id = "westsup" } = {}) {
  if (podeGravarEmPasta) {
    try {
      const handle = await window.showDirectoryPicker({ id, mode: gravar ? "readwrite" : "read" });
      return new Pasta({ handle, nome: handle.name });
    } catch (e) {
      if (e.name === "AbortError") return null;
      throw e;
    }
  }
  return new Promise((resolver) => {
    const input = document.createElement("input");
    input.type = "file";
    input.webkitdirectory = true;
    input.multiple = true;
    input.addEventListener("change", () => {
      const arquivos = [...input.files];
      if (!arquivos.length) { resolver(null); return; }
      resolver(new Pasta({ arquivos, nome: (arquivos[0].webkitRelativePath || "").split("/")[0] || "pasta" }));
    });
    input.addEventListener("cancel", () => resolver(null));
    input.click();
  });
}

/** Garante permissão de escrita numa pasta já escolhida (o Chrome pode pedir de novo). */
export async function pedirEscrita(pasta) {
  if (!pasta?.handle) return false;
  const opcoes = { mode: "readwrite" };
  if ((await pasta.handle.queryPermission(opcoes)) === "granted") return true;
  return (await pasta.handle.requestPermission(opcoes)) === "granted";
}

/** Pastas arrastadas para a tela (Chrome/Edge): devolve as Pastas. */
export async function pastasArrastadas(evento) {
  const pastas = [];
  for (const item of evento.dataTransfer?.items || []) {
    if (item.kind !== "file" || !item.getAsFileSystemHandle) continue;
    const h = await item.getAsFileSystemHandle();
    if (h?.kind === "directory") pastas.push(new Pasta({ handle: h, nome: h.name }));
  }
  return pastas;
}
