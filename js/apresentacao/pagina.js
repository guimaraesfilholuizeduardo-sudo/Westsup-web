// Página inicial: o antes e depois no começo, os destaques, a lista das outras ferramentas e a passagem para o programa.
import { gsap } from "../vendor/gsap.js";
import { GUIA, porExtenso } from "../guia.js";
import { textosDeDescricao, pintarDescricao, arrumarDescricao } from "../exemplos/descricoes.js";
import { prepararEntrada } from "./passagem.js";
import { criarTrena, criarCurva, folhaCurva } from "./rumo.js";

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const cria = (tag, classe, texto) => { const e = document.createElement(tag); if (classe) e.className = classe; if (texto !== undefined) e.textContent = texto; return e; };
const reduzido = matchMedia("(prefers-reduced-motion: reduce)").matches;
const DESTAQUES = ["Fotos e Vistas", "Concat de Descrições", "Renomear para Subir"];
const ferramentas = Object.entries(GUIA), quantos = (g) => g.qtd ?? 200;
const junto = (t) => t.replace(/ /g, "\u00a0");          // o tempo não se parte no fim da linha
const contaDe = (g) => `${quantos(g)} ${g.item[1]} à mão: cerca de ${junto(porExtenso(quantos(g) * g.seg))} (estimativa).`;

// ---------------- antes e depois: a regra de verdade da aba, rodando em 150 textos fictícios ----------------
{
  const g = GUIA["Concat de Descrições"], textos = textosDeDescricao(), MOSTRA = [2, 7, 61, 12];
  const suja = $(".suja pre"), limpa = $(".limpa pre"); let atual = 0;
  const mostrar = (animar) => {
    const t = textos[MOSTRA[atual]], linhas = arrumarDescricao(t).depois.split(/(?<=<br>)/).map((l) => cria("span", "linha", l));
    suja.replaceChildren(...pintarDescricao(t)); limpa.replaceChildren(...linhas);
    if (animar && !reduzido) gsap.from(linhas, { autoAlpha: 0, x: -14, duration: 0.4, stagger: 0.09, delay: 0.25, ease: "power2.out" });
  };
  mostrar(true);
  $(".outra").addEventListener("click", () => { atual = (atual + 1) % MOSTRA.length; mostrar(true); });
  $(".mao").textContent = porExtenso(quantos(g) * g.seg); $(".nota-mao").textContent = `Estimativa: ${g.seg} s por descrição`;
  const t0 = performance.now(); for (const t of textos) arrumarDescricao(t);
  $(".regra").textContent = porExtenso((performance.now() - t0) / 1000);
}
for (const p of $$("[data-conta]")) p.textContent = contaDe(GUIA[p.dataset.conta]);

// ---------------- lista de ferramentas ----------------
const lista = $(".lista");
function abrirItem(item, sim) {
  for (const x of $$(".item", lista)) { const s = x === item && sim; x.classList.toggle("aberto", s); $(".abrir", x).setAttribute("aria-expanded", s); }
}
for (const [nome, g] of ferramentas) {
  if (DESTAQUES.includes(nome)) continue;
  const item = cria("article", "item"); item.id = "f-" + g.id;
  const h3 = cria("h3"), b = cria("button", "abrir"); b.type = "button"; b.setAttribute("aria-expanded", "false"); b.setAttribute("aria-controls", "d-" + g.id);
  const img = cria("img"); img.src = `midia/pecas/${g.peca}.webp`; img.alt = ""; img.width = img.height = 240; img.loading = "lazy";
  b.append(img, cria("span", "nome", nome), cria("span", "frase", g.frase), cria("span", "sinal"));
  h3.append(b);
  const dentro = cria("div", "dentro"), casca = cria("div"), miolo = cria("div", "miolo"), texto = cria("div"), par = cria("div", "par");
  dentro.id = "d-" + g.id;
  const conta = cria("p", "conta", contaDe(g));
  const ir = cria("a", "botao"); ir.href = `programa.html#${g.id}`; ir.dataset.entrar = ""; ir.append(cria("span", "", "Ver o exemplo rodando"));
  texto.append(cria("p", "", g.resolve), conta, ir);
  for (const [t, linhas] of [["Antes", g.antes], ["Depois", g.depois]]) {
    const d = cria("div"), ul = cria("ul"); d.append(cria("b", "", t), ul); for (const l of linhas) ul.append(cria("li", "", l)); par.append(d);
  }
  miolo.append(texto, par); casca.append(miolo); dentro.append(casca); item.append(h3, dentro); lista.append(item);
  b.addEventListener("click", () => abrirItem(item, !item.classList.contains("aberto")));
}
// ---------------- topo: some descendo, volta subindo ----------------
let yAntes = scrollY;
addEventListener("scroll", () => {
  const y = scrollY, topo = $(".topo");
  if (Math.abs(y - yAntes) < 6) return;
  topo.classList.toggle("escondido", y > yAntes && y > innerHeight * 0.4 && !topo.contains(document.activeElement)); yAntes = y;
  topo.classList.toggle("solto", y > 20);
}, { passive: true });

// ---------------- norte da rolagem: trena, tela que curva e lista que rola como um cilindro ----------------
let cena = null;
const secao = (s, folga = 0) => () => $(s).getBoundingClientRect().top + scrollY + folga;
const trena = criarTrena([
  { nome: "Início", y: () => 0 }, { nome: "A origem", y: secao(".origem") }, { nome: "Destaques", y: secao(".destaques") },
  { nome: "As outras oito", y: secao(".ferramentas") }, { nome: "Como foi feito", y: secao(".por-dentro", -70) }, { nome: "Contato", y: () => document.documentElement.scrollHeight },
], reduzido);
const itens = $$(".item", lista), folha = $(".folha-escura");
let tops = [];
function girarLista() {
  if (reduzido) return;
  const A = innerHeight, y = scrollY;
  itens.forEach((it, i) => {
    const t = Math.min(1, Math.max(0, ((tops[i] - y) / A - 0.68) / 0.34)), s = t > 0 ? `perspective(900px) rotateX(${(-46 * t * t).toFixed(2)}deg)` : "";
    if (it.dataset.t !== s) { it.dataset.t = s; it.style.transform = s; }
  });
}
function medirPagina() { tops = itens.map((it) => { let t = 0; for (let e = it; e; e = e.offsetParent) t += e.offsetTop; return t; }); trena.medir(); girarLista(); }
addEventListener("scroll", girarLista, { passive: true });
if (!reduzido) criarCurva((px) => {
  cena?.curvar(px * 0.5);
  const r = folha.getBoundingClientRect();
  if (!px || r.bottom < 0 || r.top > innerHeight) { folha.style.clipPath = ""; return; }
  const L = folha.offsetWidth, a = Math.abs(px) * 0.7, d = (nx) => (px > 0 ? a * nx * nx : a * (1 - nx * nx));
  folha.style.clipPath = folhaCurva(0, 0, L, folha.offsetHeight - a, 28, L, d);
});
new ResizeObserver(medirPagina).observe(document.body);

// ---------------- 3D: a pilha de móveis ao lado do texto. Só é baixada quando está para aparecer ----------------
const passagem = prepararEntrada({ aoSair: (v) => cena?.mergulhar(v) });
function temWebGL() { try { return Boolean(document.createElement("canvas").getContext("webgl2")); } catch { return false; } }

async function ligar3D() {
  const quadro = $(".quadro"), canvas = $("canvas", quadro), { criarCena } = await import("./cena.js");
  const medir = () => {
    const w = quadro.clientWidth, h = quadro.clientHeight, area = { x: w * 0.04, y: h * 0.05, w: w * 0.92, h: h * 0.9 };
    // o catálogo da cena não é usado aqui: a pilha fica sempre junta
    return { largura: w, altura: h, heroi: area, bolo: area, celulas: ferramentas.map(() => ({ x: 0, y: 0, w: 100, h: 100, rotulo: 20 })) };
  };
  cena = criarCena(canvas, { pecas: ferramentas.map(([, g]) => g.peca), medir, reduzido });
  let visivel = true;
  const ajustar = () => cena?.rodar(visivel && !document.hidden);
  new IntersectionObserver(([e]) => { visivel = e.isIntersecting; ajustar(); }).observe(quadro);
  document.addEventListener("visibilitychange", ajustar);
  ajustar();
  new ResizeObserver(() => cena?.redimensionar()).observe(quadro);
  quadro.addEventListener("pointermove", (e) => { const b = quadro.getBoundingClientRect(); cena?.ponteiro(e.clientX - b.left, e.clientY - b.top); }, { passive: true });
  quadro.addEventListener("pointerleave", () => cena?.sairPonteiro());
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); quadro.classList.remove("pronto"); cena = null; });
  quadro.classList.add("pronto");
  window.__apresentacao = { cena, passagem };
}
if (temWebGL()) {
  const perto = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    perto.disconnect(); ligar3D().catch((erro) => console.error("3D desligado:", erro));
  }, { rootMargin: "500px 0px" });
  perto.observe($(".quadro"));
}
medirPagina();
