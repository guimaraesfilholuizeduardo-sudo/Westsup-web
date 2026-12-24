// Janela principal do WESTSUP no navegador (equivalente a janela_principal.py):
// menu lateral, tela "Início" com um cartão por módulo e a área de abas.
import { el } from "./ui/dom.js";
import { APLICACOES } from "./registro.js";
import { modoColar, definirModoColar } from "./nucleo/excel.js";
import { mostrarAviso } from "./ui/dialogos.js";
import { seloDePendencias } from "./ui/selo_pendencias.js";

const guias = document.querySelector(".guias");
const paineis = document.querySelector(".paineis");
const nav = document.querySelector(".menu nav");
const abertas = [];   // {app, guia, painel}
const num = (n) => String(n + 1).padStart(2, "0");

function ativar(item) {
  for (const a of [inicio, ...abertas]) {
    const sim = a === item;
    a.guia.classList.toggle("ativa", sim);
    a.painel.classList.toggle("ativo", sim);
  }
  for (const b of nav.children) b.classList.toggle("ativo", !!item.app && b.dataset.nome === item.app.nome);
}

function fechar(item) {
  const i = abertas.indexOf(item);
  if (i < 0) return;
  abertas.splice(i, 1);
  item.guia.remove(); item.painel.remove();
  ativar(abertas[Math.min(i, abertas.length - 1)] || inicio);
}

async function abrirApp(app) {
  const painel = el("div.painel", {}, el("div.carregando", {}, "Carregando…"));
  const guia = el("button.guia", { type: "button" }, `${app.icone} ${app.nome}`);
  const item = { app, guia, painel };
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
    painel.replaceChildren(mod.montar({ nome: app.nome, fechar: () => fechar(item) }));
  } catch (e) {
    console.error(e);
    painel.replaceChildren(el("div.em-breve.erro", {}, "Não foi possível abrir este módulo: " + e.message));
  }
}

// ---------------- menu lateral ----------------
APLICACOES.forEach((app, n) => {
  nav.append(el("button.item-menu", { type: "button", "data-nome": app.nome, onclick: () => abrirApp(app) },
    el("span.num", {}, num(n)), el("span.ico", {}, app.icone), el("span", {}, app.nome),
    app.nome === "Contabilizador" ? seloDePendencias() : null,
    app.carregar ? null : el("span.breve", {}, "em breve")));
});

// ---------------- início ----------------
const inicio = {
  guia: el("button.guia", { type: "button" }, "Início"),
  painel: el("div.painel", {}, el("div.inicio", {},
    el("h1", {}, "WESTWING"), el("div.sub", {}, "Selecione um módulo para começar"),
    el("div.cartoes", {}, APLICACOES.map((app, n) => el("button.cartao", { type: "button", onclick: () => abrirApp(app) },
      el("div.num", {}, num(n) + (app.carregar ? "" : "  ·  em breve")),
      el("div.nome", {}, `${app.icone}  ${app.nome}`),
      el("div.desc", {}, app.descricao)))))),
};
inicio.guia.addEventListener("click", () => ativar(inicio));
guias.append(inicio.guia); paineis.append(inicio.painel);
ativar(inicio);

// ---------------- rodapé: relógio, tela cheia, modo de colar ----------------
const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
function relogio() {
  const d = new Date();
  document.querySelector(".relogio").textContent = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  document.querySelector(".data").textContent = `${DIAS[d.getDay()]}, ${String(d.getDate()).padStart(2, "0")} ${MESES[d.getMonth()]} ${d.getFullYear()}`;
}
relogio(); setInterval(relogio, 10000);

document.querySelector("#tela-cheia").addEventListener("click", () => {
  if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen();
});
const btColar = document.querySelector("#modo-colar");
const mostrarModo = () => { btColar.textContent = `⚙  Excel: " -" com ${modoColar() === "fixo" ? "espaço fixo" : "espaço normal"}`; };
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
