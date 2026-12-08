// Caixa de texto estilo planilha (com números de linha) e cópia do resultado para o Excel.
// Equivalente a interface/caixa_texto.py:
//   - Ctrl+V: o texto colado passa por ler_colagem_excel (uma linha por célula) ou, com
//     manterQuebras, por ler_colagem_celula (texto corrido de UMA célula).
//   - Ctrl+C: com mais de uma linha selecionada, copia em texto + HTML no formato do Excel.
//   - Contador "n/limite" no canto, vermelho ao passar do limite.
//   - Grade: números de linha à esquerda; clicar/arrastar no número seleciona linhas inteiras.
import { el } from "./dom.js";
import { ler_colagem_excel, ler_colagem_celula, preparar_para_excel, html_excel, copiarTexto } from "../nucleo/excel.js";
import { limpar_linhas, MAX_LINHAS } from "../nucleo/texto.js";
import { info, mostrarAviso } from "./dialogos.js";

const ALTURA_LINHA = 22;

export class CaixaTexto {
  constructor(titulo, { contador = true, quebrar = false, limite = MAX_LINHAS, manterQuebras = false,
    altura = 6, aoCtrlEnter = null, somenteLeitura = false, aoMudar = null } = {}) {
    this.aoMudar = aoMudar;
    this.marcadas = new Set();   // linhas pintadas de vermelho (ex.: "não está na base")
    this.limite = limite;
    this.manterQuebras = manterQuebras;
    this.grade = !quebrar;
    this.grupo = null;
    this.lblTitulo = el("span.titulo", {}, titulo);
    this.lblContador = el("span.contador", {}, contador ? `0/${limite}` : "");
    this.mostrarContador = contador;
    this.texto = el("textarea", { spellcheck: false, wrap: quebrar ? "soft" : "off", readOnly: somenteLeitura });
    this.numeros = this.grade ? el("div.numeros") : null;
    this.raiz = el("div.caixa" + (quebrar ? ".corrido" : ""), {},
      el("div.cab", {}, this.lblTitulo, this.lblContador),
      el("div.corpo", { style: { minHeight: `${altura * ALTURA_LINHA + 2}px` } }, this.numeros, this.texto));

    const t = this.texto;
    t.addEventListener("paste", (e) => this._colar(e));
    t.addEventListener("copy", (e) => this._copiarSelecao(e));
    t.addEventListener("input", () => this._mudou());
    t.addEventListener("scroll", () => { this._desenhar(); this._avisarGrupo(); });
    for (const ev of ["focus", "blur", "keyup", "click", "select"]) t.addEventListener(ev, () => this._desenhar());
    t.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && aoCtrlEnter) { e.preventDefault(); aoCtrlEnter(); }
    });
    if (this.grade) {
      this.numeros.addEventListener("mousedown", (e) => this._clicarNumero(e));
      this.numeros.addEventListener("wheel", (e) => { t.scrollTop += e.deltaY; e.preventDefault(); }, { passive: false });
      new ResizeObserver(() => this._desenhar()).observe(t);
    }
  }

  // ---------------- grade estilo Excel ----------------
  _totalLinhas() {
    const linhas = this.texto.value.split("\n");
    let total = linhas.length;
    if (total > 1 && linhas[total - 1] === "") total -= 1;   // a linha vazia depois do último Enter não conta
    return total;
  }

  _linhaDoCursor() {
    return this.texto.value.slice(0, this.texto.selectionStart).split("\n").length;
  }

  _desenhar() {
    if (!this.grade) return;
    const t = this.texto;
    const primeira = Math.floor(t.scrollTop / ALTURA_LINHA);
    const visiveis = Math.ceil(t.clientHeight / ALTURA_LINHA) + 1;
    const atual = document.activeElement === t ? this._linhaDoCursor() : -1;
    const total = this._totalLinhas();
    this.numeros.style.minWidth = `${Math.max(30, String(total + 30).length * 8 + 16)}px`;
    const frag = document.createDocumentFragment();
    for (let n = primeira + 1; n <= primeira + visiveis; n++) {
      frag.append(el("div" + (n === atual ? ".atual" : "") + (this.marcadas.has(n) ? ".marcada" : ""), {}, String(n)));
    }
    this.numeros.replaceChildren(frag);
    this.numeros.scrollTop = 0;
    this.numeros.style.paddingTop = "0";
    this.numeros.firstChild && (this.numeros.firstChild.style.marginTop = `${-(t.scrollTop % ALTURA_LINHA)}px`);
  }

  _numeroNoY(y) {
    const caixa = this.numeros.getBoundingClientRect();
    return Math.max(1, Math.floor((y - caixa.top + this.texto.scrollTop) / ALTURA_LINHA) + 1);
  }

  _selecionarLinhas(de, ate) {
    const linhas = this.texto.value.split("\n");
    de = Math.min(de, linhas.length); ate = Math.min(ate, linhas.length);
    let ini = 0;
    for (let i = 0; i < de - 1; i++) ini += linhas[i].length + 1;
    let fim = ini;
    for (let i = de - 1; i < ate; i++) fim += linhas[i].length + (i < ate - 1 ? 1 : 0);
    this.texto.focus();
    this.texto.setSelectionRange(ini, fim);
    this._desenhar();
  }

  _clicarNumero(e) {
    e.preventDefault();
    const n0 = this._numeroNoY(e.clientY);
    this._selecionarLinhas(n0, n0);
    const mover = (ev) => {
      const n = this._numeroNoY(ev.clientY);
      this._selecionarLinhas(Math.min(n, n0), Math.max(n, n0));
    };
    const soltar = () => { removeEventListener("mousemove", mover); removeEventListener("mouseup", soltar); };
    addEventListener("mousemove", mover);
    addEventListener("mouseup", soltar);
  }

  // ---------------- rolagem sincronizada ----------------
  _avisarGrupo() {
    if (this.grupo && !this._sincronizando) this.grupo.sincronizar(this);
  }

  // ---------------- colar / copiar ----------------
  _colar(e) {
    const bruto = e.clipboardData?.getData("text/plain");
    if (bruto === undefined) return;
    e.preventDefault();
    const conteudo = this.manterQuebras ? ler_colagem_celula(bruto) : ler_colagem_excel(bruto);
    this.texto.focus();
    // execCommand mantém o Ctrl+Z funcionando; setRangeText é o plano B
    if (!document.execCommand("insertText", false, conteudo)) {
      this.texto.setRangeText(conteudo, this.texto.selectionStart, this.texto.selectionEnd, "end");
      this._mudou();
    }
  }

  _copiarSelecao(e) {
    const t = this.texto;
    const trecho = t.value.slice(t.selectionStart, t.selectionEnd);
    if (!trecho) return;
    const partes = trecho.split("\n");
    if (partes.length > 1) {
      const linhas = limpar_linhas(trecho);
      const { inicioHtml, fragmento, fimHtml } = html_excel(linhas);
      e.clipboardData.setData("text/plain", preparar_para_excel(linhas));
      e.clipboardData.setData("text/html", inicioHtml + fragmento + fimHtml);
      e.preventDefault();
    }
  }

  _mudou() {
    this._desenhar();
    if (this.aoMudar) this.aoMudar();
    if (!this.mostrarContador) return;
    const n = limpar_linhas(this.obter()).length;
    this.lblContador.textContent = `${n}/${this.limite}`;
    this.lblContador.classList.toggle("passou", n > this.limite);
  }

  // ---------------- uso pelas abas ----------------
  /** Pinta de vermelho os números das linhas dadas (começando em 1); lista vazia tira a marcação. */
  marcarLinhas(numeros) { this.marcadas = new Set(numeros); this._desenhar(); }
  definirTitulo(titulo) { this.lblTitulo.textContent = titulo; }
  obter() { return this.texto.value; }
  definir(linhas) { this.texto.value = linhas.join("\n"); this.texto.scrollTop = 0; this._mudou(); }
  limpar() { this.texto.value = ""; this._mudou(); }
}

/** Faz várias caixas rolarem juntas (a linha 1 de todas fica sempre alinhada). */
export class GrupoRolagem {
  constructor() { this.caixas = []; }
  adicionar(caixa) { caixa.grupo = this; this.caixas.push(caixa); }
  remover(caixa) { this.caixas = this.caixas.filter((c) => c !== caixa); }
  sincronizar(origem) {
    for (const c of this.caixas) {
      if (c === origem || c.texto.scrollTop === origem.texto.scrollTop) continue;
      c._sincronizando = true;
      c.texto.scrollTop = origem.texto.scrollTop;
      requestAnimationFrame(() => { c._sincronizando = false; });
    }
  }
}

/** Botões "Copiar resultado": copia todas as linhas no formato que o Excel cola. */
export async function copiarParaExcel(caixa) {
  const linhas = limpar_linhas(caixa.obter());
  if (!linhas.length) { await info("Não há resultado para copiar."); return; }
  await copiarTexto(preparar_para_excel(linhas), linhas);
  mostrarAviso(`✓ ${linhas.length} linha(s) copiadas. No Excel: Ctrl+Shift+V ou botão direito → Corresponder formatação de destino`, 4);
}
