// Aba 06 - ListaVistas (lista_vistas.py): a lista de referências com miniaturas das sub-abas
// "Renomeando vistas" e "Separando vistas". Uma linha por referência, com as fotos lado a lado.
// A lista não guarda os dados: pede ao "dono" (a sub-aba) quais linhas mostrar (dono.visiveis()) e como
// desenhar cada linha (dono.criarLinha(i, lista)). As miniaturas que aparecem na tela carregam primeiro
// (dono.pedirMiniaturas). As linhas fora da tela não são pintadas pelo navegador (content-visibility).
import { el } from "../../ui/dom.js";
import { canvasDaFoto } from "./comum.js";
import { listarArquivos } from "../../nucleo/operacoes.js";

let medidor = null;

export class ListaVistas {
  constructor(dono, tamFoto, vazio) {
    this.dono = dono;
    this.tam = tamFoto;
    this.grande = tamFoto > 140;
    this.textoVazio = vazio;
    this.raiz = el("div.lista-vistas");
    this.linhas = new Map();          // i -> elemento da linha
    this.fotos = new Map();           // caminho -> [{lugar, apagada}]
    this.pausada = false;
    this.pendente = false;
    this.cacheNomes = new Map();
    this.observador = new IntersectionObserver((entradas) => {
      const querem = [];
      for (const e of entradas) {
        if (!e.isIntersecting) continue;
        const g = this.dono.grupos[Number(e.target.dataset.i)];
        if (g) for (const c of g.fotos) if (!this.dono.miniatura(c)) querem.push(c);
      }
      if (querem.length) this.dono.pedirMiniaturas(querem);
    }, { root: this.raiz, rootMargin: "60% 0px" });
  }

  get larguraCelula() { return this.tam + 22; }

  /** Recalcula a lista (filtro, busca) e redesenha tudo. */
  atualizar(manterPosicao = false) {
    if (this.pausada) { this.pendente = true; return; }
    this.pendente = false;
    const topo = manterPosicao ? this.raiz.scrollTop : 0;
    this.observador.disconnect();
    this.linhas = new Map();
    this.fotos = new Map();
    if (!this.dono.grupos.length) {
      this.raiz.replaceChildren(el("div.vazio", {}, this.textoVazio));
      return;
    }
    const filhos = [];
    for (const i of this.dono.visiveis()) {
      const linha = this._linha(i);
      filhos.push(linha);
    }
    if (!filhos.length) filhos.push(el("div.vazio", {}, "Nenhuma referência com esse filtro."));
    this.raiz.replaceChildren(...filhos);
    this.raiz.scrollTop = topo;
  }

  _linha(i) {
    const linha = this.dono.criarLinha(i, this);
    linha.dataset.i = i;
    if (this.grande) linha.classList.add("grande");
    this.linhas.set(i, linha);
    this.observador.observe(linha);
    return linha;
  }

  redesenharLinha(i) {
    if (this.pausada) { this.pendente = true; return; }
    const velha = this.linhas.get(i);
    if (!velha) return;
    this.observador.unobserve(velha);
    for (const [c, lista] of this.fotos) {
      const resto = lista.filter((f) => f.i !== i);
      if (resto.length) this.fotos.set(c, resto); else this.fotos.delete(c);
    }
    velha.replaceWith(this._linha(i));
  }

  /** Caixa da foto (tam x tam): mostra a miniatura quando ela chegar. */
  caixaFoto(i, caminho, apagada, classe = "") {
    const lugar = el("div.caixa-foto" + (classe ? "." + classe : ""), {
      style: { width: this.tam + "px", height: this.tam + "px" },
      ondblclick: () => this.dono.abrirFoto(caminho),
      title: "2 cliques abre a foto",
    });
    const mini = this.dono.miniatura(caminho);
    if (mini === false) lugar.textContent = "Erro ao abrir";
    else if (mini) lugar.append(canvasDaFoto(mini, this.tam, apagada));
    else lugar.textContent = "Carregando…";
    if (!this.fotos.has(caminho)) this.fotos.set(caminho, []);
    this.fotos.get(caminho).push({ lugar, apagada, i });
    return lugar;
  }

  caminhosNaTela() { return new Set(this.fotos.keys()); }

  /** A miniatura terminou de carregar: põe a imagem nas fotos que estão na tela. */
  fotoChegou(caminho, erro = false) {
    for (const { lugar, apagada } of this.fotos.get(caminho) || []) {
      if (erro) { lugar.textContent = "Erro ao abrir"; continue; }
      const mini = this.dono.miniatura(caminho);
      if (mini) lugar.replaceChildren(canvasDaFoto(mini, this.tam, apagada));
    }
  }

  /** Corta o nome no meio (abc…xyz.jpg) até caber embaixo da foto (_caber). */
  caber(prefixo, nome) {
    const chave = prefixo + "\u0000" + nome;
    if (this.cacheNomes.has(chave)) return this.cacheNomes.get(chave);
    if (!medidor) medidor = document.createElement("canvas").getContext("2d");
    medidor.font = `${this.grande ? 11 : 10}px "Segoe UI", system-ui, sans-serif`;
    const maximo = this.larguraCelula - 8;
    const letras = [...nome];
    let texto = prefixo + nome;
    let corte = letras.length;
    while (medidor.measureText(texto).width > maximo && corte > 6) {
      corte--;
      const metade = Math.floor(corte / 2);
      texto = prefixo + letras.slice(0, metade).join("") + "…" + letras.slice(letras.length - (corte - metade)).join("");
    }
    this.cacheNomes.set(chave, texto);
    return texto;
  }
}

/** Botão pequeno das linhas (os botões desenhados no Canvas do Python). */
export function vb(texto, acao, classe = "", desligado = false, estilo = null) {
  return el("button.vb" + (classe ? "." + classe.split(" ").join(".") : ""), {
    type: "button", disabled: desligado, onclick: desligado ? null : acao, style: estilo, title: texto,
  }, texto);
}

/** Pasta escolhida -> {pasta, rotulo, nomes, dir}. Nos navegadores sem acesso a pastas, só leitura. */
export async function lerPasta(pasta) {
  if (pasta.handle) return { nomes: await listarArquivos(pasta.handle), dir: pasta.handle };
  const nomes = [], files = new Map();
  for (const f of pasta.arquivos) {
    const partes = (f.webkitRelativePath || f.name).split("/");
    if (partes.length > 2) continue;
    nomes.push(f.name); files.set(f.name, f);
  }
  return { nomes: nomes.sort(), dir: null, files };
}

