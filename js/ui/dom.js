// Atalho para criar elementos: el("div.classe", {atributos}, filhos...)
export function el(tag, attrs = {}, ...filhos) {
  const [nome, ...classes] = tag.split(".");
  const e = document.createElement(nome || "div");
  if (classes.length) e.className = classes.join(" ");
  if (attrs instanceof Node || typeof attrs === "string" || Array.isArray(attrs)) { filhos.unshift(attrs); attrs = {}; }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "style" && typeof v === "object") Object.assign(e.style, v);
    else if (k in e && typeof v !== "string") e[k] = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const f of filhos.flat()) if (f !== null && f !== undefined && f !== false) e.append(f);
  return e;
}

export const botao = (texto, onclick, classe = "") => el("button.btn" + (classe ? "." + classe : ""), { type: "button", onclick }, texto);

/** Grupo com título (equivalente ao ttk.LabelFrame). */
export const grupo = (titulo, ...filhos) => el("fieldset.grupo", {}, el("legend", {}, titulo), ...filhos);

/** Conta para o quadro de explicação (cartao_guia.js) qual sub-aba está aberta. */
export const avisarSubaba = (alvo, i) => alvo.dispatchEvent(new CustomEvent("subaba", { bubbles: true, detail: i }));

/** Sub-abas (equivalente ao ttk.Notebook interno). Devolve {raiz, adicionar(nome) -> div}.
 *  aoMostrar(i) é chamada quando o usuário troca de sub-aba (como o <<NotebookTabChanged>>). */
export function subabas(aoMostrar = null) {
  const barra = el("div.subabas");
  const corpo = el("div", { style: { display: "flex", flexDirection: "column", flex: "1", minHeight: "0" } });
  const raiz = el("div", { style: { display: "flex", flexDirection: "column", flex: "1", minHeight: "0" } }, barra, corpo);
  const itens = [];
  let atual = -1;
  function mostrar(i) {
    itens.forEach((it, k) => { it.b.classList.toggle("ativa", k === i); it.c.style.display = k === i ? "flex" : "none"; });
    if (i !== atual) { atual = i; if (aoMostrar) aoMostrar(i); avisarSubaba(raiz, i); }
  }
  return {
    raiz,
    mostrar,
    adicionar(nome) {
      const c = el("div.conteudo-subaba");
      const i = itens.length;
      const b = el("button.subaba", { type: "button", onclick: () => mostrar(i) }, nome);
      itens.push({ b, c });
      barra.append(b); corpo.append(c);
      mostrar(0);
      return c;
    },
  };
}
