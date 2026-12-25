// Aba 06 - Janela "Conferir fundo branco" (editor_fundo_branco.py): ver e corrigir à mão a separação
// produto x fundo.
//
// Aberta pelo "Ajustando Stills" (dois cliques numa foto da lista, "Conferir esta foto…" ou "Conferir as
// marcadas"). Mostra a foto (até 1600 px) em três vistas - Original, Seleção (o fundo pintado de azul e a borda
// do produto em amarelo) e Resultado (com o fundo já trocado) - com zoom (Ctrl + rodinha) e arrasto (rodinha
// apertada). Ferramentas: varinha, pincel, laço e "contornar o produto". Também: refazer a seleção automática
// com outra tolerância (e "Limpar vãos"), desfazer (Ctrl+Z), voltar ao automático, "Manter o fundo original
// nesta foto" e "Aprovar e ir para a próxima" (Enter). Cada mudança já fica guardada na foto.
//
// O pincel e o laço são feitos aqui mesmo (rápidos); a varinha, o contorno, a seleção automática e a vista
// "Resultado" rodam em segundo plano (trabalhador_editor.js), com as mesmas contas do programa.
import { el, botao } from "../../ui/dom.js";
import { mostrarAviso } from "../../ui/dialogos.js";
import { imagem, redimensionar } from "../../nucleo/pillow.js";
import { linha, elipse } from "../../nucleo/desenho.js";
import { rint } from "../../nucleo/cv.js";
import { desenhar_selecao, guardar_mascara, fundo_laco } from "./logica_fundo_branco.js";

const COR_OK = "#3ccf8e", COR_ERRO = "#f2726b";
const FERRAMENTAS = [["varinha", "Varinha"], ["pincel", "Pincel"], ["laco", "Laço"], ["contornar", "Contornar o produto"]];
const DICAS = {
  varinha: "Varinha: clique numa área e ela pega tudo o que tem cor parecida, sem passar das bordas " +
    "(a tolerância controla o quanto ela pega).",
  pincel: "Pincel: pinte por cima com o mouse apertado. A rodinha do mouse muda o tamanho do pincel.",
  laco: "Laço: clique ponto a ponto em volta de uma área e feche com duplo clique (ou Enter). " +
    "O que ficar dentro vira o que está marcado em \"O clique marca como\".",
  contornar: "Contornar: clique ponto a ponto em volta do produto, com folga, e feche com duplo clique " +
    "(ou Enter). O que ficar fora vira fundo; dentro, o programa separa o fundo que sobrou.",
};

// ---------------------------------------------------------------------------
// trabalhador em segundo plano (um só, guarda a foto aberta)
// ---------------------------------------------------------------------------
class Trabalhador {
  constructor() {
    this.id = 0; this.pendentes = new Map(); this.w = null;
    try {
      this.w = new Worker(new URL("./trabalhador_editor.js", import.meta.url), { type: "module" });
      this.w.onmessage = (e) => {
        const { id, ...r } = e.data;
        const p = this.pendentes.get(id);
        this.pendentes.delete(id);
        if (p) { if (r.erro) p[1](new Error(r.erro)); else p[0](r); }
      };
    } catch { this.w = null; }
    this.direto = null;
  }
  async pedir(pedido, bufs = []) {
    if (!this.w) {
      this.direto ||= (await import("./editor_trabalho.js")).executar;
      return (await this.direto(pedido))[0];
    }
    return new Promise((resolver, rejeitar) => {
      const id = ++this.id;
      this.pendentes.set(id, [resolver, rejeitar]);
      this.w.postMessage({ id, ...pedido }, bufs);
    });
  }
  fechar() {
    if (this.w) this.w.terminate();
    for (const [, [, rejeitar]] of this.pendentes) rejeitar(new Error("fechado"));
    this.pendentes.clear();
  }
}

const copiaL = (m) => imagem(m.largura, m.altura, 1, m.px.slice());

/** Frase que explica a situação da foto (embaixo da prévia). */
export function textoFundoLongo(est, editor = false) {
  const dica = editor ? "" : "  Clique duas vezes na foto da lista para conferir e corrigir.";
  if (!est) return ["Analisando a foto…", "var(--suave)"];
  const motivo = est.motivo || "";
  if (est.pular) return ["— Esta foto fica com o fundo original (você escolheu)." + dica, "var(--suave)"];
  if (est.status === "erro") return [`✕ ${motivo.slice(0, 1).toUpperCase()}${motivo.slice(1)}.`, "var(--erro)"];
  if (est.revisada) return ["✓ Conferida por você: o fundo vai ser trocado com esta seleção." + (editor ? "" : "  Clique duas vezes para mexer de novo."), "var(--destaque)"];
  if (est.status === "ok") return ["✓ Produto e fundo separados sem problemas.", "var(--ok)"];
  if (est.status === "verificar") return [`⚠ Confira: ${motivo}.` + dica, "var(--alerta)"];
  return [`✕ Não consegui separar (${motivo}). Fica com o fundo original, a não ser que você corrija a seleção.` + dica, "var(--erro)"];
}

/** RGB do Pillow -> canvas. */
function canvasDe(img) {
  const c = document.createElement("canvas");
  c.width = img.largura; c.height = img.altura;
  const ctx = c.getContext("2d");
  const dados = ctx.createImageData(img.largura, img.altura);
  const d = dados.data, p = img.px;
  for (let i = 0, j = 0; i < p.length; i += 3, j += 4) { d[j] = p[i]; d[j + 1] = p[i + 1]; d[j + 2] = p[i + 2]; d[j + 3] = 255; }
  ctx.putImageData(dados, 0, 0);
  return c;
}

/**
 * dono (a tela do "Ajustando Stills") oferece: itens(), paramFundo(), analisar(it, sens, vaos, prioridade),
 * estadoAtual(it), salvarFundo(it, mudancas), precisaConferir(it, sens, vaos), textoFundoLongo(est, editor),
 * corFundo(), aoFechar().
 */
export class EditorFundo {
  constructor(dono, item, soMarcadas = false) {
    this.dono = dono;
    this.trab = new Trabalhador();
    this.ferramenta = "varinha"; this.modo = "fundo"; this.ver = "selecao";
    this.tamPincel = 28;
    this.item = null;
    this.foto = null; this.mascara = null; this.tamanhoMed = null;
    this.fotoCanvas = null;
    this.escala = 1.0; this._encaixe = 1.0; this._zoom = 1.0; this._ox = 0; this._oy = 0;
    this._arraste = null;
    this._resultado = null;   // {versao, cor, canvas}
    this._calcResultado = null;
    this.versao = 0;          // muda a cada mudança da seleção
    this.erro = null;
    this.desfazer = [];
    this.pontos = [];
    this.demonstrando = false;   // a demonstração do exemplo está pintando: o mouse da pessoa não entra no traço
    this._pintando = null; this._ultimo = null; this._ultimoTela = [0, 0]; this._tracos = [];
    this._mouse = null;
    this._agendado = null; this._agendadoTam = null;
    this._ultimaPintura = null;  // {canvas, x, y}: o último desenho (para arrastar sem esperar)
    this.ocupado = 0; this.abrindo = 0; this._vivo = true;

    // ---------------- montagem ----------------
    const bf = (texto, fn) => botao(texto, fn, "ferramenta");
    this.lblNome = el("span.sub", { style: { marginLeft: "16px", fontSize: "13px", whiteSpace: "pre" } });
    this.lblZoom = el("span.sub", { style: { marginRight: "8px" } });
    this.btsVer = {};
    for (const [k, t] of [["selecao", "Seleção"], ["resultado", "Resultado"], ["original", "Original"]]) {
      this.btsVer[k] = bf(t, () => this._escolher("ver", k));
    }
    const topo = el("div.linha", { style: { flexWrap: "nowrap" } },
      el("span", { style: { fontSize: "17px", fontWeight: "700", color: "var(--titulo)" } }, "Conferir fundo branco"), this.lblNome,
      el("span", { style: { flex: "1" } }),
      this.lblZoom, bf("Ajustar à tela  (Ctrl+0)", () => this._ajustarATela()),
      el("span", { style: { marginLeft: "18px" } }, "Ver:"), this.btsVer.selecao, this.btsVer.resultado, this.btsVer.original,
      botao("Fechar  (Esc)", () => this.fechar()));
    this.lblStatus = el("div", { style: { background: "var(--painel)", padding: "7px 12px", fontWeight: "600", whiteSpace: "pre-wrap" } });

    this.btsFerr = {};
    for (const [k, t] of FERRAMENTAS) this.btsFerr[k] = bf(t, () => this._escolher("ferramenta", k));
    this.btsModo = {
      fundo: bf("Fundo (fica branco)", () => this._escolher("modo", "fundo")),
      produto: bf("Produto (fica na foto)", () => this._escolher("modo", "produto")),
    };
    const sep = () => el("span", { style: { width: "1px", alignSelf: "stretch", background: "var(--borda-forte)", margin: "0 8px" } });
    const barra1 = el("div.linha", {}, el("span", {}, "Ferramenta:"), ...Object.values(this.btsFerr), sep(),
      el("span", {}, "O clique marca como:"), this.btsModo.fundo, this.btsModo.produto);

    this.inPincel = el("input", { type: "range", min: "4", max: "160", step: "1", value: "28", style: { width: "120px" },
      oninput: () => { this.tamPincel = Number(this.inPincel.value); } });
    this.inSens = el("input", { type: "range", min: "1", max: "100", step: "1", value: "50", style: { width: "140px" },
      oninput: () => { this.lblSens.textContent = String(this._sens()); } });
    this.lblSens = el("span", { style: { display: "inline-block", width: "3em" } });
    this.ckVaos = el("input", { type: "checkbox", onchange: () => this._refazer() });
    const barra2 = el("div.linha", {}, el("span", {}, "Pincel:"), this.inPincel,
      el("span", { style: { marginLeft: "18px" } }, "Tolerância:"), this.inSens, this.lblSens,
      bf("Refazer a seleção automática", () => this._refazer()),
      el("label.check", { style: { marginLeft: "12px" } }, this.ckVaos, "Limpar vãos"), sep(),
      bf("↶ Desfazer  (Ctrl+Z)", () => this._desfazer()), bf("Voltar ao automático", () => this._voltarAuto()));

    this.canvas = el("canvas", { style: { position: "absolute", inset: "0", width: "100%", height: "100%" } });
    this.cima = el("canvas", { style: { position: "absolute", inset: "0", width: "100%", height: "100%", pointerEvents: "none" } });
    this.area = el("div", { tabIndex: 0, style: { position: "relative", flex: "1", minHeight: "120px", background: "#0b0d10", cursor: "crosshair", outline: "none", overflow: "hidden" } },
      this.canvas, this.cima);
    this.lblDica = el("div.sub", { style: { padding: "2px 0 0" } });

    this.ckMarcadas = el("input", { type: "checkbox", checked: soMarcadas });
    this.btPular = botao("", () => this._pular());
    const baixo = el("div.linha", {},
      botao("◀  Anterior", () => this._navegar(-1)), botao("Próxima  ▶", () => this._navegar(1)),
      el("label.check", { style: { marginLeft: "14px" } }, this.ckMarcadas, "Só as marcadas (⚠ / ✕ ainda não conferidas)"),
      el("span", { style: { flex: "1" } }), this.btPular,
      botao("✓  Aprovar e ir para a próxima  (Enter)", () => this._aprovar(), "primario"));

    this.raiz = el("div.tela-cheia-vistas.editor-fundo", {}, topo, this.lblStatus, barra1, barra2, this.area, this.lblDica, baixo);
    this.raiz.__editor = this;     // para os testes automáticos

    // ---------------- mouse e teclado ----------------
    const a = this.area;
    a.addEventListener("contextmenu", (e) => e.preventDefault());
    a.addEventListener("mousedown", (e) => this._mouseDown(e));
    this._mm = (e) => this._mouseMove(e);
    this._mu = (e) => this._mouseUp(e);
    window.addEventListener("mousemove", this._mm);
    window.addEventListener("mouseup", this._mu);
    a.addEventListener("mouseleave", () => { if (this.demonstrando) return; this._mouse = null; this._desenharCima(); });
    a.addEventListener("wheel", (e) => {
      e.preventDefault();
      const dir = e.deltaY < 0 ? 1 : -1;
      if (e.ctrlKey) this._zoomRodinha(dir, e);
      else this._rodinha(dir, e);
    }, { passive: false });
    this._tecla = (e) => this._teclado(e);
    document.addEventListener("keydown", this._tecla, true);
    this._obs = new ResizeObserver(() => this._agendarTamanho());
    this._obs.observe(a);

    document.body.append(this.raiz);
    this._pintarBotoes();
    this.abrir(item);
    a.focus();
  }

  // ---------------- abrir / mostrar ----------------
  vivo() { return this._vivo; }

  fechar() {
    if (!this._vivo) return;
    this._vivo = false;
    document.removeEventListener("keydown", this._tecla, true);
    window.removeEventListener("mousemove", this._mm);
    window.removeEventListener("mouseup", this._mu);
    this._obs.disconnect();
    clearTimeout(this._agendado); clearTimeout(this._agendadoTam);
    this.trab.fechar();
    this.raiz.remove();
    this.dono.aoFechar(this);
  }

  _sens() { return Math.max(1, Math.min(100, rint(Number(this.inSens.value)))); }

  _ocupar(sim) {
    this.ocupado += sim ? 1 : -1;
    this.raiz.style.cursor = this.ocupado ? "wait" : "";
    this.area.style.cursor = this.ocupado ? "wait" : "crosshair";
  }

  async abrir(item) {
    this._cancelarContorno();
    this.item = item;
    this.desfazer = [];
    const itens = this.dono.itens();
    const pos = itens.findIndex((x) => x.chave === item.chave) + 1;
    this.lblNome.textContent = `${item.nome}   ·   foto ${pos} de ${itens.length}`;
    const meu = ++this.abrindo;
    this.foto = this.mascara = this.fotoCanvas = null;
    this.erro = null;
    this._resultado = null; this._ultimaPintura = null;
    this._limparFoto("Abrindo a foto…");
    this._atualizarStatus();
    this._ocupar(true);
    try {
      const [sens, vaos] = this.dono.paramFundo();
      const est = await this.dono.analisar(item, sens, vaos, true);
      if (meu !== this.abrindo || !this._vivo) return;
      const arquivo = await item.obter();
      const r = await this.trab.pedir({ tipo: "abrir", arquivo, guardada: est.mascara || null });
      if (meu !== this.abrindo || !this._vivo) return;
      this.foto = r.foto; this.mascara = r.mascara; this.tamanhoMed = r.tamanhoMed;
      this.fotoCanvas = canvasDe(this.foto);
      this.versao++;
      this.inSens.value = String(est.sens_usada ?? est.sens ?? sens);
      this.ckVaos.checked = Boolean(est.vaos ?? vaos);
    } catch (e) {
      if (meu !== this.abrindo || !this._vivo) return;
      this.erro = `Não consegui abrir esta foto: ${e?.message || e}`;
      this.foto = this.mascara = this.fotoCanvas = null;
    } finally {
      this._ocupar(false);
    }
    this.lblSens.textContent = String(this._sens());
    this._ajustarTela(false);
    this._atualizarStatus();
  }

  _tamanhoArea() {
    const r = this.area.getBoundingClientRect();
    return [Math.max(100, Math.floor(r.width)), Math.max(100, Math.floor(r.height))];
  }

  _limparFoto(texto = "", cor = "#98a3b6") {
    const [l, a] = this._tamanhoArea();
    for (const c of [this.canvas, this.cima]) { c.width = l; c.height = a; }
    const ctx = this.canvas.getContext("2d");
    ctx.clearRect(0, 0, l, a);
    if (texto) { ctx.fillStyle = cor; ctx.font = "15px Segoe UI, system-ui, sans-serif"; ctx.fillText(texto, 20, 30); }
    this._desenharCima();
  }

  _agendarTamanho() {
    clearTimeout(this._agendadoTam);
    this._agendadoTam = setTimeout(() => this._ajustarTela(), 120);
  }

  /** Calcula quanto a foto precisa diminuir para caber na tela. manterZoom=false volta a mostrar a foto inteira. */
  _ajustarTela(manterZoom = true) {
    this._agendadoTam = null;
    if (!this._vivo) return;
    if (!this.foto || !this.mascara) {
      this._limparFoto(this.erro || (this.ocupado ? "Abrindo a foto…" : ""), this.erro ? COR_ERRO : "#98a3b6");
      this.lblZoom.textContent = "";
      return;
    }
    const [largura, altura] = this._tamanhoArea();
    const [l0, a0] = [this.canvas.width, this.canvas.height];
    this._encaixe = Math.min((largura - 24) / this.foto.largura, (altura - 24) / this.foto.altura);
    if (!manterZoom) this._zoom = 1.0;
    let fx, fy;
    if (this.escala > 0 && manterZoom) {
      fx = (l0 / 2 - this._ox) / this.escala; fy = (a0 / 2 - this._oy) / this.escala;
    } else {
      fx = this.foto.largura / 2; fy = this.foto.altura / 2;
    }
    for (const c of [this.canvas, this.cima]) { c.width = largura; c.height = altura; }
    this.escala = this._encaixe * this._zoom;
    this._ox = largura / 2 - fx * this.escala; this._oy = altura / 2 - fy * this.escala;
    this._limitar();
    this._render();
  }

  /** Não deixa a foto "fugir" da tela: se cabe, fica no meio; se não cabe, não sobra buraco. */
  _limitar() {
    const largura = this.canvas.width, altura = this.canvas.height;
    const lf = this.foto.largura * this.escala, af = this.foto.altura * this.escala;
    this._ox = lf <= largura ? (largura - lf) / 2 : Math.min(0.0, Math.max(largura - lf, this._ox));
    this._oy = af <= altura ? (altura - af) / 2 : Math.min(0.0, Math.max(altura - af, this._oy));
    this.lblZoom.textContent = `Zoom ${Math.round(this._zoom * 100)}%`;
  }

  _zoomRodinha(dir, e) {
    const [x, y] = this._xy(e);
    this._darZoom(dir > 0 ? 1.25 : 1 / 1.25, x, y);
    this._mouseMove(e);
  }

  _darZoom(fator, x, y) {
    if (!this.foto) return;
    const maximo = Math.max(1.0, 40.0 / this._encaixe);       // até 40 pixels de tela por pixel da foto
    const novo = Math.min(maximo, Math.max(1.0, this._zoom * fator));
    if (novo === this._zoom) return;
    const fx = (x - this._ox) / this.escala, fy = (y - this._oy) / this.escala;
    this._zoom = novo;
    this.escala = this._encaixe * novo;
    this._ox = x - fx * this.escala; this._oy = y - fy * this.escala;
    this._limitar();
    this._desenharCima();
    this._agendarRender(15);
  }

  _ajustarATela() { if (this.foto) this._ajustarTela(false); }

  _corFundo() { return this.dono.corFundo(); }

  _agendarRender(espera = 30) {
    if (!this._agendado) this._agendado = setTimeout(() => this._render(), espera);
  }

  /** Foto inteira com o fundo trocado (calculada em segundo plano; guardada enquanto a seleção não muda). */
  _fotoResultado() {
    const cor = this._corFundo().join(",");
    const r = this._resultado;
    if (r && (r.versao === this.versao && r.cor === cor)) return r.canvas;
    if (r && this._pintando !== null) return r.canvas;
    if (!this._calcResultado || this._calcResultado.versao !== this.versao || this._calcResultado.cor !== cor) {
      const pedido = { versao: this.versao, cor };
      this._calcResultado = pedido;
      const item = this.item;
      this.trab.pedir({ tipo: "resultado", mascara: copiaL(this.mascara), cor: this._corFundo() }).then((res) => {
        if (this._calcResultado !== pedido) return;
        this._calcResultado = null;
        if (this.item !== item) return;
        this._resultado = { versao: pedido.versao, cor, canvas: canvasDe(res.img) };
        if (this.ver === "resultado") this._render();
      }, () => { if (this._calcResultado === pedido) this._calcResultado = null; });
    }
    return null;
  }

  /** Desenha só o pedaço da foto que aparece na tela (o zoom pode ser bem grande). */
  _render() {
    clearTimeout(this._agendado);
    this._agendado = null;
    if (!this._vivo || !this.foto || !this.mascara) return;
    const largura = this.canvas.width, altura = this.canvas.height;
    const W = this.foto.largura, H = this.foto.altura, e = this.escala;
    const x0 = Math.max(0.0, -this._ox / e), y0 = Math.max(0.0, -this._oy / e);
    const x1 = Math.min(W, (largura - this._ox) / e), y1 = Math.min(H, (altura - this._oy) / e);
    const ctx = this.canvas.getContext("2d");
    ctx.clearRect(0, 0, largura, altura);
    this._ultimaPintura = null;
    if (x1 <= x0 || y1 <= y0) return;
    const caixa = [x0, y0, x1, y1];
    const tam = [Math.max(1, rint((x1 - x0) * e)), Math.max(1, rint((y1 - y0) * e))];
    const nitida = e >= 3;
    const est = this.dono.estadoAtual(this.item) || {};
    let pintura, aviso = "";
    if (this.ver === "resultado" && !est.pular) {
      const res = this._fotoResultado();
      if (res) pintura = this._pedacoCanvas(res, caixa, tam, nitida);
      else { pintura = this._pedacoCanvas(this.fotoCanvas, caixa, tam, nitida); aviso = "Calculando o resultado…"; }
    } else if (this.ver === "selecao") {
      const img = redimensionar(this.foto, tam, nitida ? "nearest" : "bilinear", caixa);
      const m = redimensionar(this.mascara, tam, "bilinear", caixa);
      pintura = canvasDe(desenhar_selecao(img, m));
    } else {
      pintura = this._pedacoCanvas(this.fotoCanvas, caixa, tam, nitida);
    }
    const px = rint(this._ox + x0 * e), py = rint(this._oy + y0 * e);
    ctx.drawImage(pintura, px, py);
    this._ultimaPintura = { canvas: pintura, x: px, y: py };
    if (aviso) {
      ctx.font = "600 14px Segoe UI, system-ui, sans-serif";
      const lw = ctx.measureText(aviso).width + 24;
      ctx.fillStyle = "#000a"; ctx.fillRect(12, 12, lw, 30);
      ctx.fillStyle = "#e7ebf3"; ctx.fillText(aviso, 24, 32);
    }
  }

  /** Pedaço de um canvas (foto inteira) já no tamanho da tela. */
  _pedacoCanvas(origem, [x0, y0, x1, y1], [l, a], nitida) {
    const c = document.createElement("canvas");
    c.width = l; c.height = a;
    const ctx = c.getContext("2d");
    ctx.imageSmoothingEnabled = !nitida;
    if (!nitida) ctx.imageSmoothingQuality = "medium";
    ctx.drawImage(origem, x0, y0, x1 - x0, y1 - y0, 0, 0, l, a);
    return c;
  }

  _atualizarStatus() {
    const est = this.item ? this.dono.estadoAtual(this.item) : null;
    let texto, cor;
    if (this.erro) { texto = "✕ " + this.erro; cor = COR_ERRO; }
    else [texto, cor] = this.dono.textoFundoLongo(est, true);
    const legenda = this.erro ? "" : "      (Seleção: azul = fundo que vai ficar branco · contorno amarelo = borda do produto)";
    this.lblStatus.textContent = texto + legenda;
    this.lblStatus.style.color = cor;
    this.btPular.textContent = est && est.pular ? "Trocar o fundo desta foto" : "Manter o fundo original nesta foto";
  }

  _escolher(qual, valor) {
    this[qual] = valor;
    if (qual === "ferramenta") { this._cancelarContorno(); }
    this._pintarBotoes();
    this._desenharCima();
    if (qual === "ver") this._render();
  }

  _pintarBotoes() {
    for (const [atual, botoes] of [[this.ferramenta, this.btsFerr], [this.modo, this.btsModo], [this.ver, this.btsVer]]) {
      for (const [k, b] of Object.entries(botoes)) b.classList.toggle("ativo", k === atual);
    }
    const extra = ["varinha", "pincel"].includes(this.ferramenta)
      ? "   ·   Botão direito do mouse faz o contrário."
      : "   ·   Botão direito (ou Backspace) apaga o último ponto · Esc cancela.";
    this.lblDica.textContent = DICAS[this.ferramenta] + extra +
      "   ·   Ctrl + rodinha: zoom · aperte a rodinha e arraste para mover a imagem · " +
      "Ctrl+Z desfaz · Enter aprova · PageUp / PageDown trocam de foto.";
  }

  // ---------------- mouse ----------------
  _xy(e) {
    const r = this.area.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }
  _paraFoto(x, y) { return [(x - this._ox) / this.escala, (y - this._oy) / this.escala]; }
  _paraTela(fx, fy) { return [this._ox + fx * this.escala, this._oy + fy * this.escala]; }
  _fotoParaMascara(fx, fy) { return [fx * this.mascara.largura / this.foto.largura, fy * this.mascara.altura / this.foto.altura]; }
  _paraMascara(x, y) { return this._fotoParaMascara(...this._paraFoto(x, y)); }

  _mouseDown(e) {
    this.area.focus();
    const [x, y] = this._xy(e);
    if (e.button === 1) {        // rodinha apertada: mover a imagem
      e.preventDefault();
      this._arraste = [x, y, this._ox, this._oy];
      this.area.style.cursor = "move";
      return;
    }
    if (e.button !== 0 && e.button !== 2) return;
    e.preventDefault();
    if (e.button === 0 && e.detail >= 2) { this._fecharContorno(); return; }   // duplo clique
    this._apertou(x, y, e.button === 2);
  }

  async _apertou(x, y, inverter) {
    if (this.ocupado || !this.mascara || !this.foto) return;
    if (this.ferramenta === "laco" || this.ferramenta === "contornar") {
      if (inverter) this._apagarPonto(); else this._adicionarPonto(x, y);
      return;
    }
    const produto = (this.modo === "produto") !== inverter;
    const [mx, my] = this._paraMascara(x, y);
    const w = this.mascara.largura, h = this.mascara.altura;
    if (this.ferramenta === "varinha") {
      if (!(mx >= 0 && mx < w && my >= 0 && my < h)) return;
      this._guardarDesfazer();
      const item = this.item;
      this._ocupar(true);
      try {
        const r = await this.trab.pedir({ tipo: "varinha", mascara: copiaL(this.mascara), mx, my, produto, sens: this._sens() });
        if (this.item !== item || !this._vivo) return;
        this.mascara = r.mascara;
      } catch (erro) {
        if (this._vivo) mostrarAviso(`Não consegui: ${erro?.message || erro}`, 4);
        return;
      } finally {
        this._ocupar(false);
      }
      this._mudou();
    } else {
      this._guardarDesfazer();
      this._pintando = produto ? 255 : 0;
      this._ultimo = [mx, my];
      this._ultimoTela = [x, y];
      this._pincelar(mx, my, x, y);
    }
  }

  _pincelar(mx, my, x, y) {
    const raio = Math.max(0.5, this.tamPincel / 2 / this.escala * this.mascara.largura / this.foto.largura);
    if (this._ultimo[0] !== mx || this._ultimo[1] !== my) {
      linha(this.mascara, [this._ultimo[0], this._ultimo[1], mx, my], this._pintando, Math.max(1, rint(raio * 2)));
    }
    elipse(this.mascara, [mx - raio, my - raio, mx + raio, my + raio], this._pintando);
    this._ultimo = [mx, my];
    // traço provisório na tela (o desenho certo vem quando soltar o botão)
    this._tracos.push([this._ultimoTela[0], this._ultimoTela[1], x + 0.01, y, Math.max(1.0, this.tamPincel), this._pintando === 0 ? "#2f6fd6" : "#5cbf8a"]);
    this._ultimoTela = [x, y];
    this._desenharCima();
  }

  _mouseMove(e) {
    if (!this._vivo || this.demonstrando) return;
    const [x, y] = this._xy(e);
    if (this._arraste) { this._mover(x, y); return; }
    if (this._pintando !== null) this._pincelar(...this._paraMascara(x, y), x, y);
    const r = this.area.getBoundingClientRect();
    const dentro = e.clientX >= r.left && e.clientX < r.right && e.clientY >= r.top && e.clientY < r.bottom;
    this._mouse = dentro ? [x, y] : null;
    this._desenharCima();
  }

  _mouseUp(e) {
    if (!this._vivo || this.demonstrando) return;
    if (e.button === 1 && this._arraste) {
      this._arraste = null;
      this.area.style.cursor = this.ocupado ? "wait" : "crosshair";
      this._agendarRender(15);
      return;
    }
    if (this._pintando !== null && (e.button === 0 || e.button === 2)) {
      this._pintando = null;
      this._tracos = [];
      this._mudou();
    }
  }

  _mover(x, y) {
    if (!this.foto) return;
    const [x0, y0, ox, oy] = this._arraste;
    const antes = [this._ox, this._oy];
    this._ox = ox + x - x0; this._oy = oy + y - y0;
    this._limitar();
    const p = this._ultimaPintura;
    if (p) {
      p.x += this._ox - antes[0]; p.y += this._oy - antes[1];
      const ctx = this.canvas.getContext("2d");
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.drawImage(p.canvas, p.x, p.y);
    }
    this._desenharCima();
    this._agendarRender(120);
  }

  _rodinha(dir, e) {
    if (this.ferramenta === "pincel") {
      this.tamPincel = Math.max(4, Math.min(160, this.tamPincel + 4 * dir));
      this.inPincel.value = String(this.tamPincel);
      this._mouseMove(e);
    }
  }

  /** Camada de cima: traço provisório do pincel, contorno sendo desenhado e o "cursor" do pincel. */
  _desenharCima() {
    const c = this.cima, ctx = c.getContext("2d");
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (const [x0, y0, x1, y1, larg, cor] of this._tracos) {
      ctx.strokeStyle = cor; ctx.lineWidth = larg;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    if (this.pontos.length && this.foto) {
      const cor = this.ferramenta === "contornar" || this.modo === "produto" ? COR_OK : "#ff7b72";
      const pts = this.pontos.map((p) => this._paraTela(...p));
      if (this._mouse && (this.ferramenta === "laco" || this.ferramenta === "contornar")) pts.push(this._mouse);
      ctx.strokeStyle = cor; ctx.lineWidth = 2; ctx.lineCap = "butt"; ctx.lineJoin = "miter";
      if (pts.length >= 2) {
        ctx.beginPath(); ctx.moveTo(...pts[0]);
        for (const p of pts.slice(1)) ctx.lineTo(...p);
        ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(pts[0][0], pts[0][1], 6, 0, 2 * Math.PI); ctx.stroke();
    }
    if (this.ferramenta === "pincel" && this.foto && this._mouse) {
      const [x, y] = this._mouse, r = this.tamPincel / 2;
      ctx.lineWidth = 1;
      ctx.strokeStyle = "#ffffff"; ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.stroke();
      ctx.strokeStyle = "#000000"; ctx.beginPath(); ctx.arc(x, y, r + 1, 0, 2 * Math.PI); ctx.stroke();
    }
  }

  _guardarDesfazer() {
    this.desfazer.push(copiaL(this.mascara));
    this.desfazer.splice(0, Math.max(0, this.desfazer.length - 20));
  }

  /** Guarda a seleção corrigida na foto (vale para o "Gerar"). */
  _mudou() {
    this.versao++;
    this.dono.salvarFundo(this.item, { mascara: guardar_mascara(this.mascara), manual: true, revisada: true, pular: false });
    this._render();
    this._atualizarStatus();
  }

  // ---------------- laço / contornar ----------------
  _adicionarPonto(x, y) {
    if (this.pontos.length >= 3) {
      const [x0, y0] = this._paraTela(...this.pontos[0]);
      if (Math.abs(x - x0) <= 10 && Math.abs(y - y0) <= 10) { this._fecharContorno(); return; }
    }
    this.pontos.push(this._paraFoto(x, y));
    this._desenharCima();
  }

  _cancelarContorno() {
    this.pontos = [];
    if (this.cima) this._desenharCima();
  }

  _apagarPonto() {
    if (this.pontos.length) { this.pontos.pop(); this._desenharCima(); }
  }

  async _fecharContorno() {
    if (!["laco", "contornar"].includes(this.ferramenta) || this.pontos.length < 3 || !this.mascara || this.ocupado) return;
    const pontos = this.pontos.map(([fx, fy]) => this._fotoParaMascara(fx, fy));
    this._cancelarContorno();
    this._guardarDesfazer();
    if (this.ferramenta === "laco") {
      this.mascara = fundo_laco(this.mascara, pontos, this.modo === "produto");
    } else {
      const item = this.item;
      this._ocupar(true);
      let r;
      try {
        const [w, h] = this.tamanhoMed;
        const fx = w / this.mascara.largura, fy = h / this.mascara.altura;
        r = await this.trab.pedir({ tipo: "contornar", pontos: pontos.map(([x, y]) => [x * fx, y * fy]), sens: this._sens() });
      } catch (erro) {
        if (this._vivo) mostrarAviso(`Não consegui: ${erro?.message || erro}`, 4);
        return;
      } finally {
        this._ocupar(false);
      }
      if (this.item !== item || !this._vivo) return;
      this.mascara = r.mascara;
      if (r.aviso) mostrarAviso(r.aviso, 5);
    }
    this._mudou();
  }

  // ---------------- botões ----------------
  _desfazer() {
    if (this.pontos.length) { this._apagarPonto(); return; }
    if (this.ocupado) return;
    if (!this.desfazer.length) { mostrarAviso("Nada para desfazer"); return; }
    this.mascara = this.desfazer.pop();
    this._mudou();
  }

  /** Faz a seleção automática de novo com a tolerância / vãos desta janela. */
  async _refazer() {
    if (!this.foto || this.ocupado) return;
    this._guardarDesfazer();
    const item = this.item;
    const pedida = this._sens(), vaos = this.ckVaos.checked;
    this._ocupar(true);
    let r;
    try {
      r = await this.trab.pedir({ tipo: "refazer", sens: pedida, vaos });
    } catch (erro) {
      if (this._vivo) mostrarAviso(`Não consegui: ${erro?.message || erro}`, 4);
      return;
    } finally {
      this._ocupar(false);
    }
    if (this.item !== item || !this._vivo) return;
    this.mascara = r.mascara;
    this.versao++;
    this.inSens.value = String(r.sens_usada ?? pedida);
    this.lblSens.textContent = String(this._sens());
    this.dono.salvarFundo(item, { auto: r.guardada, mascara: r.guardada, status: r.status, motivo: r.motivo, sens: pedida,
      sens_usada: this._sens(), vaos, manual: true, revisada: false, pular: false });
    this._render();
    this._atualizarStatus();
  }

  async _voltarAuto() {
    const est = this.item ? this.dono.estadoAtual(this.item) : null;
    if (!est || !est.auto || !this.foto || this.ocupado) return;
    this._guardarDesfazer();
    const item = this.item;
    this._ocupar(true);
    let r;
    try {
      r = await this.trab.pedir({ tipo: "no_tamanho", guardada: est.auto });
    } catch { return; } finally { this._ocupar(false); }
    if (this.item !== item || !this._vivo) return;
    this.mascara = r.mascara;
    this.versao++;
    this.dono.salvarFundo(item, { mascara: est.auto, revisada: false, pular: false });
    this._render();
    this._atualizarStatus();
  }

  _aprovar() {
    if (!this.item || !this.mascara || this.ocupado) return;
    this.dono.salvarFundo(this.item, { mascara: guardar_mascara(this.mascara), manual: true, revisada: true, pular: false });
    this._proxima();
  }

  _pular() {
    if (!this.item || this.ocupado) return;
    const est = this.dono.estadoAtual(this.item) || {};
    const manter = !est.pular;
    this.dono.salvarFundo(this.item, { pular: manter, manual: true, revisada: true });
    if (manter) this._proxima();
    else { this._render(); this._atualizarStatus(); }
  }

  _teclado(e) {
    if (!this._vivo) return;
    if (document.querySelector(".fundo-dialogo")) return;     // uma mensagem aberta por cima
    const k = e.key;
    if (e.ctrlKey && (k === "0" || e.code === "Numpad0")) { e.preventDefault(); this._ajustarATela(); return; }
    if (e.ctrlKey && (k === "z" || k === "Z")) { e.preventDefault(); this._desfazer(); return; }
    if (k === "Enter") {
      e.preventDefault();
      if (this.pontos.length) this._fecharContorno(); else this._aprovar();
      return;
    }
    if (k === "Escape") {
      e.preventDefault();
      if (this.pontos.length) this._cancelarContorno(); else this.fechar();
      return;
    }
    if (k === "Backspace") { e.preventDefault(); this._apagarPonto(); return; }
    if (k === "PageUp") { e.preventDefault(); this._navegar(-1); return; }
    if (k === "PageDown") { e.preventDefault(); this._navegar(1); }
  }

  // ---------------- navegar entre as fotos ----------------
  _listaNav() {
    const itens = this.dono.itens();
    if (!this.ckMarcadas.checked) return itens;
    const [sens, vaos] = this.dono.paramFundo();
    const atual = this.item ? this.item.chave : null;
    return itens.filter((it) => it.chave === atual || this.dono.precisaConferir(it, sens, vaos));
  }

  _posicao(lista) {
    const atual = this.item ? this.item.chave : null;
    return lista.findIndex((it) => it.chave === atual);
  }

  _navegar(passo) {
    if (this.ocupado && this.foto) return;
    const lista = this._listaNav();
    const i = this._posicao(lista) + passo;
    if (i >= 0 && i < lista.length) this.abrir(lista[i]);
    else mostrarAviso(passo > 0 ? "Esta é a última foto" : "Esta é a primeira foto");
  }

  _proxima() {
    const lista = this._listaNav();
    const i = this._posicao(lista);
    if (i + 1 < lista.length) { this.abrir(lista[i + 1]); return; }
    if (this.ckMarcadas.checked) {
      const atual = this.item.chave;
      const outras = lista.filter((it) => it.chave !== atual);
      if (outras.length) { this.abrir(outras[0]); return; }
    }
    this._render();
    this._atualizarStatus();
    const faltam = this.dono.itens().filter((it) => this.dono.precisaConferir(it)).length;
    mostrarAviso(!faltam ? "✓ Pronto: não falta conferir nenhuma foto marcada" : `Fim da lista · ainda faltam ${faltam} marcada(s)`, 4);
  }
}
