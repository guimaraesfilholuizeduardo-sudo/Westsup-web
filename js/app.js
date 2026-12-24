// Janela principal do WESTSUP no navegador (equivalente a janela_principal.py):
// menu lateral, tela "Início" com um cartão por módulo e a área de abas.
import { el } from "./ui/dom.js";
import { APLICACOES } from "./registro.js";
import { modoColar, definirModoColar } from "./nucleo/excel.js";
import { mostrarAviso } from "./ui/dialogos.js";
import { seloDePendencias } from "./ui/selo_pendencias.js";
import { GUIA } from "./guia.js";
import { cartaoDoGuia } from "./ui/cartao_guia.js";

const guias = document.querySelector(".guias");
const paineis = document.querySelector(".paineis");
const nav = document.querySelector(".menu nav");
const abertas = [];   // {app, guia, painel}
const retrato = (app) => el("img", { src: `midia/pecas/${GUIA[app.nome]?.peca || "bola"}.webp`, alt: "", width: "240", height: "240" });

function ativar(item) {
  for (const a of [inicio, ...abertas]) {
    const sim = a === item;
    a.guia.classList.toggle("ativa", sim);
    a.painel.classList.toggle("ativo", sim);
  }
  for (const b of nav.children) b.classList.toggle("ativo", !!item.app && b.dataset.nome === item.app.nome);
  menuAberto(false);
}

function fechar(item) {
  const i = abertas.indexOf(item);
  if (i < 0) return;
  abertas.splice(i, 1);
  item.guia.remove(); item.painel.remove();
  ativar(abertas[Math.min(i, abertas.length - 1)] || inicio);
}

async function abrirApp(app, verExemplo = false) {
  const painel = el("div.painel", {}, el("div.carregando", {}, "Carregando…"));
  const guia = el("button.guia", { type: "button" }, app.nome);
  const item = { app, guia, painel, verExemplo };
  guia.addEventListener("click", () => ativar(item));
  guia.addEventListener("auxclick", (e) => { if (e.button === 1) fechar(item); });
  guia.addEventListener("contextmenu", (e) => { e.preventDefault(); fechar(item); });
  guias.append(guia); paineis.append(painel);
  abertas.push(item);
  ativar(item);
  if (!app.carregar) {
    painel.replaceChildren(el("div.aba", {}, el("div.topo-aba", {}, el("h2", {}, app.nome),
      el("button.btn", { type: "button", onclick: () => fechar(item) }, "✕  Fechar aba")),
      el("div.em-breve", {}, "Este módulo ainda está sendo convertido para o site. Por enquanto, use o WESTSUP no computador.")));
    return;
  }
  try {
    const mod = await app.carregar();
    const tela = mod.montar({ nome: app.nome, fechar: () => fechar(item) });
    painel.replaceChildren(...(GUIA[app.nome] ? [cartaoDoGuia(app.nome, tela, item.verExemplo)] : []), tela);
  } catch (e) {
    console.error(e);
    painel.replaceChildren(el("div.em-breve.erro", {}, "Não foi possível abrir este módulo: " + e.message));
  }
}

// ---------------- menu lateral ----------------
APLICACOES.forEach((app) => {
  nav.append(el("button.item-menu", { type: "button", "data-nome": app.nome, onclick: () => abrirApp(app) },
    el("span.ico", {}, retrato(app)), el("span", {}, app.nome),
    app.nome === "Contabilizador" ? seloDePendencias() : null,
    app.carregar ? null : el("span.breve", {}, "em breve")));
});

// ---------------- início ----------------
const inicio = {
  guia: el("button.guia", { type: "button" }, "Início"),
  painel: el("div.painel", {}, el("div.inicio", {},
    el("h1", {}, "O que vamos resolver?"),
    el("p.sub", {}, "Escolha uma ferramenta. Todas têm uma explicação e um exemplo pronto para você ver funcionando."),
    el("div.cartoes", {}, APLICACOES.map((app) => el("button.cartao", { type: "button", onclick: () => abrirApp(app) },
      el("span.foto", {}, retrato(app)),
      el("span.nome", {}, app.nome),
      el("span.desc", {}, GUIA[app.nome]?.frase || app.descricao))))))
};
inicio.guia.addEventListener("click", () => ativar(inicio));
guias.append(inicio.guia); paineis.append(inicio.painel);
ativar(inicio);

// ---------------- menu no celular ----------------
function menuAberto(sim) {
  document.body.classList.toggle("com-menu", sim);
  document.querySelector(".veu").hidden = !sim;
  document.querySelector(".abre-menu").setAttribute("aria-expanded", sim);
}
document.querySelector(".abre-menu").addEventListener("click", () => menuAberto(!document.body.classList.contains("com-menu")));
document.querySelector(".veu").addEventListener("click", () => menuAberto(false));
addEventListener("keydown", (e) => { if (e.key === "Escape") menuAberto(false); });

// ---------------- link direto: programa.html#descricoes abre a ferramenta já com o exemplo ----------------
function abrirPeloEndereco() {
  const id = decodeURIComponent(location.hash.slice(1));
  const app = id && APLICACOES.find((a) => GUIA[a.nome]?.id === id);
  if (!app) return;
  history.replaceState(null, "", location.pathname);
  abrirApp(app, true);
}
abrirPeloEndereco();
addEventListener("hashchange", abrirPeloEndereco);

// ---------------- chegada animada, vinda da apresentação ----------------
if (document.documentElement.classList.contains("chegando")) {
  requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.add("chegou")));
  setTimeout(() => document.documentElement.classList.remove("chegando", "chegou"), 1300);
}

// ---------------- rodapé: tela cheia, modo de colar ----------------
document.querySelector("#tela-cheia").addEventListener("click", () => {
  if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen();
});
const btColar = document.querySelector("#modo-colar");
const mostrarModo = () => { btColar.textContent = `Excel: " -" com ${modoColar() === "fixo" ? "espaço fixo" : "espaço normal"}`; };
btColar.addEventListener("click", () => {
  definirModoColar(modoColar() === "fixo" ? "normal" : "fixo");
  mostrarModo();
  mostrarAviso(modoColar() === "fixo"
    ? "Ao copiar, o \" -\" do começo vai com espaço fixo (funciona em qualquer colagem)."
    : "Ao copiar, o \" -\" vai com espaço normal (formate a coluna do Excel como Texto antes de colar valores).", 4);
});
mostrarModo();

// ---------------- quem está usando (login com Google pelo Cloudflare Access) ----------------
(async () => {
  let eu;
  try {
    const r = await fetch("/api/eu", { cache: "no-store", credentials: "same-origin" });
    if (!r.ok) return;
    eu = await r.json();
  } catch { return; }
  const rodape = document.querySelector(".rodape");
  if (!eu.protecao) {
    rodape.append(el("div.conta.alerta", { title: "O login com Google ainda não foi configurado no Cloudflare." }, "⚠ Site sem login (proteção desligada)"));
    return;
  }
  rodape.append(el("div.conta", {},
    el("div.email", { title: eu.email || "" }, eu.email || ""),
    eu.admin ? el("span.admin", {}, "ADMINISTRADOR") : null,
    el("a.sair", { href: "/cdn-cgi/access/logout" }, "Sair da conta")));
})();
