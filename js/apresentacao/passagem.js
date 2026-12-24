// Passagem da apresentação para o programa: as peças voam para a frente, a cor cresce a partir do botão e a página
// do programa abre já com essa cor na tela (js/entrada.js). Só usa transform, para não pesar.
import { gsap } from "../vendor/gsap.js";

export function prepararEntrada({ aoSair }) {
  const cortina = document.querySelector(".cortina");
  let indo = false, buscado = false;
  const links = () => document.querySelectorAll("[data-entrar]");
  const buscar = () => {            // baixa o programa antes do clique
    if (buscado) return; buscado = true;
    for (const [href, as] of [["programa.html", "document"], ["css/tema.css", "style"], ["js/app.js", "script"]]) document.head.append(Object.assign(document.createElement("link"), { rel: "prefetch", href, as }));
  };
  document.addEventListener("pointerover", (e) => { if (e.target.closest?.("[data-entrar]")) buscar(); }, { passive: true });
  document.addEventListener("focusin", (e) => { if (e.target.closest?.("[data-entrar]")) buscar(); });
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-entrar]");
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    e.preventDefault(); if (indo) return; indo = true;
    const r = a.getBoundingClientRect(), x = e.clientX || r.left + r.width / 2, y = e.clientY || r.top + r.height / 2;
    const raio = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    gsap.set(cortina, { x, y, scale: 0, visibility: "visible" });
    const v = { m: 0 };
    gsap.timeline({ onComplete() { try { sessionStorage.setItem("westsup.transicao", "1"); } catch { /* segue sem a chegada animada */ } location.href = a.href; } })
      .to(v, { m: 1, duration: 0.75, ease: "power1.in", onUpdate: () => aoSair(v.m) }, 0)
      .to(cortina, { scale: (raio / 50) * 1.06, duration: 0.7, ease: "power3.in" }, 0.16);
  });
  // voltando pelo botão do navegador, a página reaparece do jeito que estava
  addEventListener("pageshow", (e) => { if (e.persisted) { indo = false; gsap.set(cortina, { visibility: "hidden", scale: 0 }); aoSair(0); } });
  return { links };
}
