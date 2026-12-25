// O norte de quem rola a página: a trena que sai conforme se desce (com o nome da parte atual) e a força da curva da tela.
import { gsap } from "../vendor/gsap.js";

const limitar = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const cria = (tag, classe, texto) => { const e = document.createElement(tag); if (classe) e.className = classe; if (texto) e.textContent = texto; return e; };

// paradas: [{ nome, y() }], de cima para baixo. A trena divide o caminho em partes iguais, uma por parada.
export function criarTrena(paradas, reduzido) {
  const nav = cria("nav", "trena"), fita = cria("span", "fita"), ponta = cria("span", "ponta"), aviso = cria("span", "aviso-parte"), ol = cria("ol");
  nav.setAttribute("aria-label", "Partes da página");
  const links = paradas.map((p, i) => {
    const li = cria("li"), b = cria("button"); b.type = "button"; b.append(cria("span", "", p.nome)); li.style.top = (i / (paradas.length - 1)) * 100 + "%";
    b.addEventListener("click", () => scrollTo({ top: ys[i], behavior: reduzido ? "auto" : "smooth" }));
    li.append(b); ol.append(li); return b;
  });
  aviso.setAttribute("aria-hidden", "true");
  nav.append(fita, ol, ponta, aviso); document.body.append(nav);
  let ys = [], atual = -1, some = 0;
  function mover() {
    const y = scrollY, n = ys.length;
    let i = 0; while (i < n - 2 && y >= ys[i + 1]) i++;
    const pos = limitar((i + limitar((y - ys[i]) / Math.max(1, ys[i + 1] - ys[i]))) / (n - 1));
    nav.style.setProperty("--p", pos.toFixed(4));
    const novo = Math.min(n - 1, Math.floor(pos * (n - 1) + 0.65));
    if (novo !== atual) { links[atual]?.removeAttribute("aria-current"); links[novo].setAttribute("aria-current", "true"); aviso.textContent = paradas[novo].nome; atual = novo; }
  }
  const medir = () => { const fim = document.documentElement.scrollHeight - innerHeight; ys = paradas.map((p) => Math.min(fim, Math.max(0, p.y()))); ys[ys.length - 1] = fim;
    // em tela alta, as últimas partes cabem juntas: cada parada fica um pouco antes da seguinte para não coincidirem
    for (let i = ys.length - 2; i > 0; i--) ys[i] = Math.min(ys[i], Math.max(0, ys[i + 1] - 80));
    mover(); };
  addEventListener("scroll", () => { mover(); nav.classList.add("andando"); clearTimeout(some); some = setTimeout(() => nav.classList.remove("andando"), 1500); }, { passive: true });
  medir();
  return { medir };
}

// Curva da tela: quanto mais rápido se rola, mais ela arqueia; parou, volta a ficar reta. aoMudar recebe pixels, com sinal.
export function criarCurva(aoMudar) {
  let antes = scrollY, vel = 0, curva = 0, ultimo = 0;
  gsap.ticker.add((_, ms) => {
    const dt = Math.min(0.05, Math.max(0.004, ms / 1000)), y = scrollY;
    vel += (limitar((y - antes) / dt / 2200, -1, 1) - vel) * (1 - Math.exp(-12 * dt)); antes = y;
    curva += (vel - curva) * (1 - Math.exp(-(Math.abs(vel) > Math.abs(curva) ? 14 : 5) * dt));
    const px = Math.abs(curva) < 0.004 ? 0 : curva * Math.min(110, innerHeight * 0.12);
    if (px !== ultimo) { ultimo = px; aoMudar(px); }
  });
}

// Retângulo arredondado com as bordas de cima e de baixo em arco. desvio(nx) diz quanto cada ponto desce (nx de -1 a 1).
export function folhaCurva(x0, y0, x1, y1, r, L, desvio) {
  const n = (v) => v.toFixed(1), d = (x) => desvio((x / L) * 2 - 1);
  const a = x0 + r, b = x1 - r, meio = (a + b) / 2, da = d(a), db = d(b), dm = 2 * d(meio) - (da + db) / 2;
  return `path("M${n(a)} ${n(y0 + da)}Q${n(meio)} ${n(y0 + dm)} ${n(b)} ${n(y0 + db)}Q${n(x1)} ${n(y0 + d(x1))} ${n(x1)} ${n(y0 + r + d(x1))}`
    + `L${n(x1)} ${n(y1 - r + d(x1))}Q${n(x1)} ${n(y1 + d(x1))} ${n(b)} ${n(y1 + db)}Q${n(meio)} ${n(y1 + dm)} ${n(a)} ${n(y1 + da)}`
    + `Q${n(x0)} ${n(y1 + d(x0))} ${n(x0)} ${n(y1 - r + d(x0))}L${n(x0)} ${n(y0 + r + d(x0))}Q${n(x0)} ${n(y0 + d(x0))} ${n(a)} ${n(y0 + da)}Z")`;
}
