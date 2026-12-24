// Confere o ZIP do site com o leitor de ZIP do Python: normal, com mais de 65.535 arquivos e com mais de 4 GB (ZIP64).
// Uso: node testes/paridade/zip.mjs [pasta com 5 GB livres]     (sem a pasta, pula o de 4 GB)
import { execFileSync } from "node:child_process";
import { createWriteStream, mkdtempSync, rmSync } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { criarZip } from "../../js/nucleo/zip.js";

const PY = `
import sys,zipfile
z=zipfile.ZipFile(sys.argv[1]); n=z.namelist()
ok = z.read(n[-1]) == b"ultimo" and (sys.argv[2] == "leve" or z.testzip() is None)
print(len(n), n[0], n[-1], "OK" if ok else "RUIM")`;
let falhas = 0;
async function conferir(nome, itens, modo, base = tmpdir()) {
  const pasta = mkdtempSync(join(base, "westsup_zip_"));
  try {
    const c = join(pasta, "a.zip");
    await pipeline(Readable.fromWeb((await criarZip(itens)).stream()), createWriteStream(c));
    const r = execFileSync("python3", ["-I", "-c", PY, c, modo], { encoding: "utf8" }).trim();
    const ok = r.endsWith("OK") && r.startsWith(itens.length + " ");
    if (!ok) falhas++;
    console.log(ok ? "✓" : "✗", nome, r);
  } finally { rmSync(pasta, { recursive: true }); }
}
const ultimo = { nome: "último.jpg", dados: new Blob(["ultimo"]) };
await conferir("normal", [{ nome: "Sofá.jpg", dados: new Blob(["abc"]) }, { nome: "b.png", dados: new Uint8Array([1, 2]) }, ultimo], "tudo");
await conferir("70 mil arquivos", [...Array.from({ length: 70000 }, (_, i) => ({ nome: `f${i}.jpg`, dados: new Uint8Array([i & 255]) })), ultimo], "leve");
if (process.argv[2]) {
  const grande = new Blob([new Uint8Array(300 << 20)]);
  await conferir("mais de 4 GB", [...Array.from({ length: 15 }, (_, i) => ({ nome: `g${i}.jpg`, dados: grande })), ultimo], "leve", process.argv[2]);
}
process.exit(falhas ? 1 : 0);
