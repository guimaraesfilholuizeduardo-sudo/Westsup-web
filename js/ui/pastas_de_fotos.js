// Os 4 campos "Pasta 1..4" das abas que só LEEM fotos (10 e 11), em grade 2 x 2.
import { el, botao } from "./dom.js";
import { escolherPasta } from "../nucleo/arquivos.js";
import { aviso } from "./dialogos.js";
import { MAX_PASTAS_VISTAS } from "../nucleo/fotos.js";

/** {raiz, escolhidas() -> [Pasta]}. id: lembra a última pasta aberta no Chrome; aoMudar(): trocou ou limpou uma pasta. */
export function pastasDeFotos(id, aoMudar) {
  const pastas = [];
  const raiz = el("div", { style: { display: "grid", gridTemplateColumns: "auto 1fr auto auto auto 1fr auto auto", gap: "4px 6px", alignItems: "center" } });
  for (let n = 0; n < MAX_PASTAS_VISTAS; n++) {
    const campo = el("input", { type: "text", readOnly: true, placeholder: "nenhuma pasta escolhida", "aria-label": `Pasta ${n + 1}` });
    const definir = (p) => { pastas[n] = p; campo.value = p ? p.nome : ""; aoMudar(); };
    pastas.push(null);
    raiz.append(el("span", { style: { marginLeft: n % 2 ? "14px" : "0" } }, `Pasta ${n + 1}:`), campo,
      botao("Selecionar…", async () => {
        try { const p = await escolherPasta({ id }); if (p) definir(p); }
        catch (e) { aviso(`Não consegui abrir a pasta:\n${e.message || e}`); }
      }, "mini"),
      botao("Limpar", () => { if (pastas[n]) definir(null); }, "mini"));
  }
  return { raiz, escolhidas: () => pastas.filter(Boolean) };
}
