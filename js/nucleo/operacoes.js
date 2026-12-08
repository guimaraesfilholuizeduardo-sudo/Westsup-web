// Operações em pastas do computador pelo navegador (Chrome/Edge, File System Access API), no lugar de
// os.rename / shutil.copy2 / shutil.move do Python. Usadas pelas sub-abas de vistas da aba 06.
// Também ficam aqui os "desfazer" (desfazer_copia e desfazer_renomeacao_multi de nucleo/fotos.py).
import { comparar } from "./py.js";
import { PASTA_VERSOES_ANTERIORES } from "./fotos.js";

const dois = (n) => String(n).padStart(2, "0");
/** "2026-12-08_14-05-09" (strftime("%Y-%m-%d_%H-%M-%S")): nome da pasta dentro de _versoes_anteriores. */
export function selo(d = new Date()) {
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}_${dois(d.getHours())}-${dois(d.getMinutes())}-${dois(d.getSeconds())}`;
}
export const quatro = (n) => String(n).padStart(4, "0");
const msg = (e) => e?.message || String(e);

export async function existe(dir, nome) {
  try { await dir.getFileHandle(nome); return true; } catch { return false; }
}

/** Nomes dos ARQUIVOS da pasta (sem subpastas), em ordem (os.listdir + isfile). */
export async function listarArquivos(dir) {
  const nomes = [];
  for await (const [nome, h] of dir.entries()) if (h.kind === "file") nomes.push(nome);
  return nomes.sort(comparar);
}

/** Renomeia (ou move para outra pasta). Usa move() quando o navegador tem; senão copia e apaga. */
export async function moverArquivo(dir, nome, novoNome, novaPasta = dir) {
  const h = await dir.getFileHandle(nome);
  if (typeof h.move === "function") {
    try {
      if (novaPasta === dir) await h.move(novoNome); else await h.move(novaPasta, novoNome);
      return;
    } catch (e) {
      if (e.name !== "NotSupportedError" && e.name !== "TypeError" && e.name !== "NotAllowedError") throw e;
    }
  }
  await copiarArquivo(await h.getFile(), novaPasta, novoNome);
  await dir.removeEntry(nome);
}

/** Grava o conteúdo de um File (ou Blob) na pasta com esse nome (substitui, como shutil.copy2). */
export async function copiarArquivo(arquivo, dir, nome) {
  const nh = await dir.getFileHandle(nome, { create: true });
  const w = await nh.createWritable();
  await w.write(arquivo);
  await w.close();
}

/** Pasta nova com data e hora dentro de _versoes_anteriores do destino. */
export async function pastaDeGuarda(destino) {
  const vers = await destino.getDirectoryHandle(PASTA_VERSOES_ANTERIORES, { create: true });
  return vers.getDirectoryHandle(selo(), { create: true });
}

async function vazia(dir) {
  for await (const _ of dir.keys()) return false;
  return true;
}

/**
 * Desfaz uma cópia (ou movimentação) para um destino (desfazer_copia).
 * criados: [{dir, nome}] cópias (são apagadas) ou [{dir, nome, origem: {dir, nome}}] fotos movidas (voltam).
 * movidos: [{guarda, nome, dir}] fotos antigas que foram para _versoes_anteriores (voltam para dir).
 * guardas: pastas com data e hora criadas; são apagadas se ficarem vazias (e _versoes_anteriores também).
 */
export async function desfazerCopia(criados, movidos = [], guardas = []) {
  let feitos = 0;
  const avisos = [];
  for (const c of criados) {
    try {
      if (c.origem) {
        if (await existe(c.origem.dir, c.origem.nome)) {
          avisos.push(`"${c.origem.nome}" já existe de novo na origem; "${c.nome}" ficou no destino.`);
        } else if (await existe(c.dir, c.nome)) {
          await moverArquivo(c.dir, c.nome, c.origem.nome, c.origem.dir);
          feitos++;
        }
      } else if (await existe(c.dir, c.nome)) {
        await c.dir.removeEntry(c.nome);
        feitos++;
      }
    } catch (e) { avisos.push(`"${c.nome}": ${msg(e)}`); }
  }
  for (const m of movidos) {
    try {
      if (await existe(m.guarda, m.nome) && !await existe(m.dir, m.nome)) await moverArquivo(m.guarda, m.nome, m.nome, m.dir);
    } catch (e) { avisos.push(`"${m.nome}": ${msg(e)}`); }
  }
  for (const { destino, guarda } of guardas) {
    try {
      const vers = await destino.getDirectoryHandle(PASTA_VERSOES_ANTERIORES);
      if (await vazia(guarda)) {
        await vers.removeEntry(guarda.name);
        if (await vazia(vers)) await destino.removeEntry(PASTA_VERSOES_ANTERIORES);
      }
    } catch { /* fica */ }
  }
  return [feitos, avisos];
}

/**
 * Volta os nomes originais (desfazer_renomeacao_multi): [{dir, final, original}], em duas etapas
 * (nome temporário ~westsup_volta_... e depois o original), para trocas A<->B não apagarem nada.
 */
export async function desfazerRenomeio(volta) {
  const avisos = [], temporarios = [];
  for (let n = 0; n < volta.length; n++) {
    const { dir, final, original } = volta[n];
    const temp = `~westsup_volta_${quatro(n)}_${final}`;
    try { await moverArquivo(dir, final, temp); temporarios.push({ dir, temp, final, original }); }
    catch (e) { avisos.push(`"${final}": ${msg(e)}`); }
  }
  let feitos = 0;
  for (const { dir, temp, final, original } of temporarios) {
    if (await existe(dir, original)) {
      await moverArquivo(dir, temp, final);
      avisos.push(`"${original}" já existe de novo; "${final}" ficou como está.`);
      continue;
    }
    try { await moverArquivo(dir, temp, original); feitos++; } catch (e) { avisos.push(`"${final}": ${msg(e)}`); }
  }
  return [feitos, avisos];
}
