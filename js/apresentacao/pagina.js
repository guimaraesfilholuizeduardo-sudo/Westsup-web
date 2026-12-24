// Página de apresentação: a história com o 3D, o catálogo, a lista de ferramentas e a passagem para o programa.
import { gsap, ScrollTrigger } from "../vendor/gsap.js";
import { GUIA, porExtenso } from "../guia.js";
import { prepararEntrada } from "./passagem.js";

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const cria = (tag, classe, texto) => { const e = document.createElement(tag); if (classe) e.className = classe; if (texto !== undefined) e.textContent = texto; return e; };
const reduzido = matchMedia("(prefers-reduced-motion: reduce)").matches;
const ferramentas = Object.entries(GUIA);

// ---------------- catálogo (nomes embaixo de cada peça) ----------------
const catalogo = $(".catalogo");
for (const [nome, g] of ferramentas) {
  const li = cria("li"), a = cria("a", "", nome); a.href = "#f-" + g.id; li.append(a); catalogo.append(li);
}
{ const li = cria("li"); li.append(cria("span", "", "Aqui entra a próxima")); catalogo.append(li); }

// ---------------- lista de ferramentas ----------------
const lista = $(".lista");
function abrirItem(item, sim) {
  for (const x of $$(".item", lista)) { const s = x === item && sim; x.classList.toggle("aberto", s); $(".abrir", x).setAttribute("aria-expanded", s); }
}
for (const [nome, g] of ferramentas) {
  const item = cria("article", "item"); item.id = "f-" + g.id;
  const h3 = cria("h3"), b = cria("button", "abrir"); b.type = "button"; b.setAttribute("aria-expanded", "false"); b.setAttribute("aria-controls", "d-" + g.id);
  const img = cria("img"); img.src = `midia/pecas/${g.peca}.webp`; img.alt = ""; img.width = img.height = 240; img.loading = "lazy";
  b.append(img, cria("span", "nome", nome), cria("span", "frase", g.frase), cria("span", "sinal"));
  h3.append(b);
  const dentro = cria("div", "dentro"), casca = cria("div"), miolo = cria("div", "miolo"), texto = cria("div"), par = cria("div", "par");
  dentro.id = "d-" + g.id;
  const n = 200, conta = cria("p", "conta", `${n} ${g.item[1]} na mão: cerca de ${porExtenso(n * g.seg)}.`);
  const ir = cria("a", "botao"); ir.href = `programa.html#${g.id}`; ir.dataset.entrar = ""; ir.append(cria("span", "", "Ver com um exemplo pronto"));
  texto.append(cria("p", "", g.resolve), conta, ir);
  for (const [t, linhas] of [["Antes", g.antes], ["Depois", g.depois]]) {
    const d = cria("div"), ul = cria("ul"); d.append(cria("b", "", t), ul); for (const l of linhas) ul.append(cria("li", "", l)); par.append(d);
  }
  miolo.append(texto, par); casca.append(miolo); dentro.append(casca); item.append(h3, dentro); lista.append(item);
  b.addEventListener("click", () => abrirItem(item, !item.classList.contains("aberto")));
}
abrirItem(lista.firstElementChild, true);
// o painel que abre muda a altura da página: as medidas de rolagem são refeitas
lista.addEventListener("transitionend", (e) => { if (e.propertyName === "grid-template-rows") ScrollTrigger.refresh(); });
const irPara = (id) => {
  const item = document.getElementById(id); if (!item) return;
  abrirItem(item, true); item.scrollIntoView({ behavior: reduzido ? "auto" : "smooth", block: "start" });
  $(".abrir", item).focus({ preventScroll: true });
};
catalogo.addEventListener("click", (e) => { const a = e.target.closest("a"); if (a) { e.preventDefault(); irPara(a.hash.slice(1)); } });

// ---------------- topo: some descendo, volta subindo ----------------
let yAntes = scrollY;
addEventListener("scroll", () => {
  const y = scrollY, topo = $(".topo");
  if (Math.abs(y - yAntes) < 6) return;
  topo.classList.toggle("escondido", y > yAntes && y > innerHeight * 0.4 && !topo.contains(document.activeElement)); yAntes = y;
  topo.classList.toggle("solto", y > ($(".jornada")?.offsetHeight || 0) - innerHeight * 0.5);
}, { passive: true });

// ---------------- 3D ----------------
gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });
let cena = null;
const passagem = prepararEntrada({ aoSair: (v) => cena?.mergulhar(v) });

function temWebGL() { try { const c = document.createElement("canvas"); return Boolean(c.getContext("webgl2")); } catch { return false; } }

async function ligar3D() {
  if (!temWebGL()) return;
  document.documentElement.classList.add("com-3d");
  const palco = $(".palco"), quadro = $(".quadro"), canvas = $("canvas", quadro), vao = $(".vao"), bolo = $(".bolo"), jornada = $(".jornada"), abertura = $(".abertura"), dica = $(".dica");
  const falas = $$(".fala"), celulas = $$("li", catalogo);

  // o vão embaixo do título é a janela por onde o estúdio aparece na abertura
  let recorte = { c: 0, l: 0, b: 0 };
  const retangulo = (el, base) => { const r = el.getBoundingClientRect(); return { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height }; };
  function medir() {
    const y = gsap.getProperty(abertura, "y"); gsap.set(abertura, { y: 0 });
    const base = palco.getBoundingClientRect(), v = retangulo(vao, base);
    gsap.set(abertura, { y });
    // tela em pé: o catálogo e o bolo começam logo abaixo da fala mais comprida, qualquer que seja o tamanho da letra
    const emPe = getComputedStyle(falas[0]).justifyContent === "flex-start";
    const topo = emPe ? Math.max(...falas.map((f) => f.lastElementChild.offsetTop + f.lastElementChild.offsetHeight)) + $(".historia").offsetTop + 16 : 0;
    catalogo.style.top = bolo.style.top = emPe ? topo + "px" : "";
    recorte = { c: v.y, l: v.x, b: base.height - v.y - v.h };
    return {
      largura: palco.clientWidth, altura: palco.clientHeight, heroi: v, bolo: retangulo(bolo, base),
      celulas: celulas.map((li) => { const r = retangulo(li, base), t = li.firstElementChild, f = parseFloat(getComputedStyle(t).fontSize); return { ...r, rotulo: Math.max(f * 1.3, Math.min(t.textContent.length * f * 0.52 > r.w - f * 1.6 ? f * 2.5 : f * 1.3, r.h * 0.34)) + f * 0.8 }; }),
    };
  }
  const aplicarRecorte = (k) => {
    const f = 1 - k;
    quadro.style.setProperty("--c", recorte.c * f + "px"); quadro.style.setProperty("--l", recorte.l * f + "px"); quadro.style.setProperty("--b", recorte.b * f + "px"); quadro.style.setProperty("--r", 28 * f + "px");
  };

  const { criarCena } = await import("./cena.js");
  await document.fonts.ready;
  let progresso = 0;
  const suave = (x) => x * x * (3 - 2 * x), faixa = (p, a, b) => Math.min(1, Math.max(0, (p - a) / (b - a)));
  cena = criarCena(canvas, { pecas: ferramentas.map(([, g]) => g.peca), medir, reduzido, aoMedir: () => aplicarRecorte(suave(faixa(progresso, 0.015, 0.13))) });

  // textos: cada fala entra, fica e sai conforme a rolagem
  const JANELAS = [[0.13, 0.31], [0.34, 0.765], [0.79, 1.2]];
  function quadroDoTexto(p) {
    progresso = p;
    const k = suave(faixa(p, 0.015, 0.13));
    aplicarRecorte(k);
    gsap.set(abertura, { y: -k * innerHeight * 0.55, autoAlpha: 1 - faixa(p, 0.03, 0.1) });
    gsap.set(dica, { autoAlpha: 1 - faixa(p, 0, 0.03) });
    falas.forEach((f, i) => {
      const [a, b] = JANELAS[i], entra = suave(faixa(p, a, a + 0.035)), sai = faixa(p, b - 0.03, b);
      gsap.set(f, { autoAlpha: entra * (1 - sai), y: (1 - entra) * 46 - sai * 46 });
      f.classList.toggle("ativa", entra * (1 - sai) > 0.6);
    });
    celulas.forEach((li, i) => { const ini = 0.52 + (i / 11) * 0.25; li.style.opacity = i < 11 ? faixa(p, ini + 0.07, ini + 0.1) : faixa(p, 0.87, 0.91); });
    catalogo.classList.toggle("vivo", p > 0.86);
    cena.progresso(p);
  }
  ScrollTrigger.create({ trigger: jornada, start: "top top", end: "bottom bottom", onUpdate: (s) => quadroDoTexto(s.progress), onRefresh: (s) => { cena.redimensionar(); quadroDoTexto(s.progress); } });
  quadroDoTexto(faixa(scrollY, jornada.offsetTop, jornada.offsetTop + jornada.offsetHeight - innerHeight));

  // só desenha com o palco na tela e a aba visível
  let visivel = true;
  const ajustar = () => cena.rodar(visivel && !document.hidden);
  new IntersectionObserver(([e]) => { visivel = e.isIntersecting; ajustar(); }).observe(palco);
  document.addEventListener("visibilitychange", ajustar);
  ajustar();
  let espera = 0; new ResizeObserver(() => { cancelAnimationFrame(espera); espera = requestAnimationFrame(() => { cena.redimensionar(); quadroDoTexto(progresso); }); }).observe(palco);

  palco.addEventListener("pointermove", (e) => { const b = palco.getBoundingClientRect(); cena.ponteiro(e.clientX - b.left, e.clientY - b.top); }, { passive: true });
  palco.addEventListener("pointerleave", () => cena.sairPonteiro());
  celulas.forEach((li, i) => { if (i > 10) return; for (const [ev, v] of [["pointerenter", i], ["pointerleave", -1], ["focusin", i], ["focusout", -1]]) li.addEventListener(ev, () => cena.focar(v)); });
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); document.documentElement.classList.remove("com-3d"); ScrollTrigger.refresh(); });
  quadro.classList.add("pronto");
  // chegou por um link para uma parte da página: a altura mudou agora, então vai de novo
  if (location.hash.startsWith("#f-")) irPara(location.hash.slice(1)); else if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  window.__apresentacao = { cena, passagem };
}
$$('a[href="#historia"]').forEach((a) => a.addEventListener("click", (e) => { if (!cena) return; e.preventDefault(); const j = $(".jornada"); scrollTo({ top: j.offsetTop + (j.offsetHeight - innerHeight) * 0.2, behavior: reduzido ? "auto" : "smooth" }); }));

ligar3D().catch((e) => { console.error(e); document.documentElement.classList.remove("com-3d"); ScrollTrigger.refresh(); });
