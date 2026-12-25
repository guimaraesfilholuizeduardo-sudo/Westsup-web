// O editor manual de fundo (a janela "Conferir fundo branco" do Ajustando Stills) dentro do exemplo pronto.
//   faixaDoEditor(ex): a faixa que avisa que ele existe e o mostra em ação, apagando uma sobra de verdade.
//   abrirEditorNasFotos(...): abre o editor nas fotos do exemplo, para corrigir qualquer uma à mão.
import { el, botao } from "../ui/dom.js";
import { EditorFundo, textoFundoLongo } from "../abas/aba06/editor_fundo.js";
import { executar } from "../abas/aba06/ajustando_trabalho.js";

const SOBRA = "COM-1815_1.jpg";   // com a tolerância padrão da aba (50), sobra uma mancha do fundo nesta foto
const menosMovimento = matchMedia("(prefers-reduced-motion: reduce)");
const semMouse = matchMedia("(pointer: coarse)");

/** janela: {esconder, voltar} do exemplo. fotos: [{nome, arquivo, estado}]. aoMudar(i, estado): foto corrigida à mão. */
export function abrirEditorNasFotos(janela, fotos, inicio, aoMudar) {
  const itens = fotos.map((f, i) => ({ chave: String(i), i, nome: f.nome, obter: async () => f.arquivo }));
  const estados = fotos.map((f) => ({ ...f.estado })), mudadas = new Set();
  janela.esconder();
  return new EditorFundo({
    itens: () => itens,
    paramFundo: () => [estados[0].sens, estados[0].vaos],
    analisar: async (it) => estados[it.i],
    estadoAtual: (it) => estados[it.i],
    salvarFundo(it, mudancas) { Object.assign(estados[it.i], mudancas); mudadas.add(it.i); },
    precisaConferir: (it) => { const e = estados[it.i]; return !e.pular && !e.revisada && e.status !== "ok"; },
    textoFundoLongo,
    corFundo: () => [255, 255, 255],
    aoFechar() { janela.voltar(); for (const i of mudadas) aoMudar?.(i, estados[i]); },
  }, itens[inicio]);
}

export function faixaDoEditor(ex) {
  const bt = botao("Ver o editor em ação", async () => {
    bt.disabled = true; bt.textContent = "Abrindo…";
    try {
      const r = await fetch(`midia/exemplos/${SOBRA}`);
      if (!r.ok) throw new Error("a foto não carregou");
      const arquivo = await r.blob();
      const [a] = await executar({ tipo: "analisar", arquivo, sens: 50, vaos: false });
      const estado = { auto: a.mascara, mascara: a.mascara, status: a.status, motivo: a.motivo, sens: 50, sens_usada: a.sens_usada ?? 50, vaos: false };
      if (bt.isConnected) demonstrar(abrirEditorNasFotos(ex.janela, [{ nome: SOBRA, arquivo, estado }], 0));
    } catch (e) { console.error(e); frase.textContent = `O editor não abriu: ${e?.message || e}. Clique para tentar de novo.`; }
    bt.disabled = false; bt.textContent = "Ver o editor em ação";
  });
  const frase = el("span", {}, "Quando o recorte automático deixa um pedaço do fundo, ele é apagado com pincel, varinha ou laço. Se apagar demais, dá para trazer o produto de volta.");
  return el("div.ex-editor", {}, el("div", {}, el("b", {}, "Também tem um editor manual"), frase), bt);
}

/** Mostra o editor apagando a sobra com o pincel, nos mesmos comandos de quem usa o mouse. Mexer o mouse não muda nada; um clique ou uma tecla interrompe. */
async function demonstrar(ed) {
  const passo = el("p", { "aria-live": "polite" });
  ed.raiz.prepend(el("div.demo-editor", {}, passo));
  let parou = false;
  const tamanho = ed.tamPincel;
  /** Solta o pincel da demonstração, guarda o que ela já pintou e devolve o editor para a pessoa. */
  const soltar = () => {
    if (!ed.demonstrando) return;
    ed.demonstrando = false;
    const noMeio = ed._pintando !== null;
    ed._pintando = null; ed._tracos = []; ed._mouse = null;
    ed.tamPincel = tamanho; ed.inPincel.value = String(tamanho);
    if (!ed.vivo()) return;
    if (noMeio) ed._mudou();
    ed._desenharCima();
  };
  const interromper = () => { parou = true; soltar(); };   // roda antes do clique ou da tecla chegar ao editor
  ed.raiz.addEventListener("mousedown", interromper, { capture: true });
  ed.raiz.addEventListener("wheel", interromper, { capture: true, passive: true });
  window.addEventListener("keydown", interromper, { capture: true });
  const vivo = () => ed.vivo() && !parou;
  const espera = (ms) => new Promise((ok) => setTimeout(ok, menosMovimento.matches ? Math.min(ms, 900) : ms));
  const quadro = () => new Promise((ok) => requestAnimationFrame(ok));
  const livre = semMouse.matches ? "No computador, o pincel é usado com o mouse." : "Agora o pincel está livre: pinte para apagar e use o botão direito para trazer de volta.";

  passo.textContent = "O azul é o que vai ficar branco. À esquerda da cômoda, o recorte automático deixou um pedaço do fundo.";
  while (vivo() && !ed.mascara && !ed.erro) await espera(80);
  await espera(2600);
  if (vivo() && ed.mascara) {
    passo.textContent = "Com o pincel, a sobra é apagada à mão.";
    ed._escolher("modo", "fundo"); ed._escolher("ferramenta", "pincel");
    ed._guardarDesfazer();
    ed.demonstrando = true;
    for (const { raio, pontos } of tracos(ed)) {
      if (!vivo()) break;
      ed.tamPincel = raio * 2 * ed.escala;     // máscara e foto mostrada têm o mesmo tamanho
      ed._pintando = 0;
      ed._ultimo = pontos[0]; ed._ultimoTela = ed._paraTela(...pontos[0]);
      const passada = Math.max(2, raio * 0.45);
      for (const [x, y] of pontos) {
        // anda até o próximo ponto em passos curtos, para o traço ser visto
        const [x0, y0] = ed._ultimo, n = Math.max(1, Math.ceil(Math.hypot(x - x0, y - y0) / passada));
        for (let k = 1; k <= n && vivo(); k++) {
          const mx = x0 + (x - x0) * k / n, my = y0 + (y - y0) * k / n;
          ed._mouse = ed._paraTela(mx, my);
          ed._pincelar(mx, my, ...ed._mouse);
          if (!menosMovimento.matches) await quadro();
        }
      }
      if (!vivo()) break;      // interrompida: o pincel já foi solto
      ed._pintando = null; ed._tracos = [];
      ed._mudou();
    }
    soltar();
    await espera(900);
    if (vivo()) { ed._escolher("ver", "resultado"); passo.textContent = "A sobra saiu e o fundo ficou branco."; await espera(3200); }
  }
  ed.raiz.removeEventListener("mousedown", interromper, { capture: true });
  ed.raiz.removeEventListener("wheel", interromper, { capture: true });
  window.removeEventListener("keydown", interromper, { capture: true });
  if (ed.vivo()) { passo.textContent = livre; if (!parou) ed._escolher("ver", "selecao"); }
}

/** Onde pintar: cada mancha solta da seleção (tudo menos a maior, que é o produto), em vaivém, sem encostar no produto. */
function tracos(ed) {
  const { px, largura: w, altura: h } = ed.mascara, dono = new Int32Array(w * h), manchas = [null];
  for (let i = 0; i < w * h; i++) {
    if (px[i] < 128 || dono[i]) continue;
    const id = manchas.length, fila = [i], m = { id, n: 0, linhas: new Map() };
    dono[i] = id;
    while (fila.length) {
      const j = fila.pop(), x = j % w, y = (j - x) / w, l = m.linhas.get(y);
      m.n++;
      if (l) { l[0] = Math.min(l[0], x); l[1] = Math.max(l[1], x); } else m.linhas.set(y, [x, x]);
      for (const k of [x ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) if (k >= 0 && k < w * h && !dono[k] && px[k] >= 128) { dono[k] = id; fila.push(k); }
    }
    manchas.push(m);
  }
  const ordem = manchas.slice(1).sort((a, b) => b.n - a.n), produto = ordem[0];
  const encosta = (cx, cy, r) => {
    for (let y = Math.max(0, Math.ceil(cy - r)); y <= Math.min(h - 1, cy + r); y++) for (let x = Math.max(0, Math.ceil(cx - r)); x <= Math.min(w - 1, cx + r); x++) {
      if (dono[y * w + x] === produto.id && (x - cx) ** 2 + (y - cy) ** 2 <= r * r) return true;
    }
    return false;
  };
  const saida = [];
  for (const m of ordem.slice(1, 25)) {
    const ys = [...m.linhas.keys()].sort((a, b) => a - b), topo = ys[0], fim = ys.at(-1);
    for (let raio = Math.min(34, Math.max(5, Math.ceil((fim - topo) / 2) + 3)); raio >= 2; raio = Math.floor(raio * 0.7)) {
      const pontos = [];
      for (let y = Math.min(topo + raio * 0.7, (topo + fim) / 2), ida = true; ; y += raio * 1.3, ida = !ida) {
        const faixa = ys.filter((v) => Math.abs(v - y) <= raio * 0.75).map((v) => m.linhas.get(v));
        if (faixa.length) { const a = Math.min(...faixa.map((f) => f[0])), b = Math.max(...faixa.map((f) => f[1])); pontos.push(...(ida ? [[a, y], [b, y]] : [[b, y], [a, y]])); }
        if (y + raio * 0.7 >= fim) break;
      }
      if (pontos.length && !pontos.some(([x, y]) => encosta(x, y, raio + 2))) { saida.push({ raio, pontos }); break; }
    }
  }
  return saida;
}
