// O trabalho pesado do "Ajustando Stills" e do "Ajustando vistas" (usado pelo trabalhador em segundo plano
// e, se o navegador não tiver Worker, direto na tela):
//   {tipo: "gerar", arquivo, nome, modo, cfg, ajuste}   -> {nome, dados}
//   {tipo: "previa", arquivo, modo, cfg, ajuste, caixa, mascara, selecao} -> {esquerda, pronta, info, tamanhoPronta}
//   {tipo: "analisar", arquivo, sens, vaos}             -> {mascara (guardada em bits), status, motivo, sens_usada}
// mascara = seleção para trocar o fundo (fundo branco; null = manter o fundo); selecao = seleção para desenhar
// na prévia (as duas guardadas em bits, como guardar_mascara).
import { abrirComoPillow } from "../../nucleo/miniatura.js";
import { redimensionar, tamanhoMiniatura } from "../../nucleo/pillow.js";
import { identificar } from "../aba09/logica.js";
import { metadados } from "../aba09/imagens.js";
import { enquadrar_rgb, salvar_enquadrada } from "./logica_enquadrar.js";
import { ajustar_vista } from "./logica_ajustar_vistas.js";
import { analisar_fundo_arquivo, enquadrar_com_fundo_branco, desenhar_selecao, guardar_mascara, usar_mascara } from "./logica_fundo_branco.js";

const BRANCO = [255, 255, 255];

/** Faz a foto pronta. rascunho = [l, a] abre o JPG já reduzido (como o draft da prévia do programa). */
async function processar(dados, modo, cfg, ajuste, rascunho = null, mascara = null, selecao = null) {
  const info = identificar(dados);
  if (modo === "stills") {
    // com fundo branco a transparência vai para cima do branco (_foto_em_pe_rgb), antes de trocar o fundo
    const branca = mascara || selecao ? await abrirComoPillow(dados, rascunho, BRANCO, info) : null;
    if (mascara) {
      return { img: branca, info, pronta: enquadrar_com_fundo_branco(branca, usar_mascara(mascara), cfg.largura, cfg.altura,
        cfg.pct_largura, cfg.pct_altura, cfg.fundo, cfg.cortar_bordas) };
    }
    const iguais = cfg.fundo.every((v, k) => v === BRANCO[k]);
    const img = branca && iguais ? branca : await abrirComoPillow(dados, rascunho, cfg.fundo, info);
    return { img: branca || img, info, pronta: enquadrar_rgb(img, cfg.largura, cfg.altura, cfg.pct_largura, cfg.pct_altura, cfg.fundo, cfg.cortar_bordas) };
  }
  const img = await abrirComoPillow(dados, rascunho, BRANCO, info);
  const r = ajustar_vista(img, cfg.largura, cfg.altura, cfg.zoom, cfg.posicao, cfg.tolerancia, ajuste);
  return { img, info, pronta: r.pronta, vista: r.info };
}

/** Reduz para caber na caixa da prévia (só para mostrar). */
function reduzida(img, [l, a]) {
  const t = tamanhoMiniatura(img.largura, img.altura, [Math.max(1, l), Math.max(1, a)]);
  return t ? redimensionar(img, t, "bilinear", null, 2.0) : img;
}

/** Faz o pedido. Retorna [resposta, buffers que podem ser transferidos]. */
export async function executar(pedido) {
  const { tipo, arquivo, nome, modo, cfg, ajuste } = pedido;
  const dados = new Uint8Array(await arquivo.arrayBuffer());
  if (tipo === "analisar") {
    const r = await analisar_fundo_arquivo(dados, pedido.sens, pedido.vaos);
    const g = guardar_mascara(r.mascara);
    return [{ mascara: g, status: r.status, motivo: r.motivo, sens_usada: r.sens_usada }, [g.bits.buffer]];
  }
  if (tipo === "gerar") {
    const { pronta, info } = await processar(dados, modo, cfg, ajuste, null, pedido.mascara);
    const { icc } = await metadados(info);
    const r = await salvar_enquadrada(pronta, nome, cfg.formato, cfg.qualidade, icc);
    return [{ nome: r.nome, dados: r.dados }, [r.dados.buffer]];
  }
  const { img, pronta, vista } = await processar(dados, modo, cfg, ajuste, [1600, 1600], pedido.mascara, pedido.selecao);
  let base = img, info = null;
  if (vista) {
    base = vista.rot ? vista.produto : vista.imagem;
    info = { caixa: vista.caixa, rot: vista.rot, janela: vista.janela, px: vista.px, py: vista.py,
      pode_x: vista.pode_x, pode_y: vista.pode_y, largura: base.largura };
  }
  let esquerda = reduzida(base, pedido.caixa);
  if (pedido.selecao) esquerda = desenhar_selecao(esquerda, usar_mascara(pedido.selecao));
  const direita = reduzida(pronta, pedido.caixa);
  const bufs = [esquerda.px.buffer];
  if (direita.px.buffer !== esquerda.px.buffer) bufs.push(direita.px.buffer);
  return [{ esquerda, pronta: direita, info, tamanhoPronta: [pronta.largura, pronta.altura] }, bufs];
}
