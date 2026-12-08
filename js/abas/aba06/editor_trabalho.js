// O trabalho pesado do editor "Conferir fundo branco" (usado pelo trabalhador_editor.js e, se o navegador
// não tiver Worker, direto na tela). Guarda a foto aberta (foto mostrada e foto da análise) entre os pedidos:
//   {tipo: "abrir", arquivo, guardada}           -> {foto, mascara, tamanhoMed}
//   {tipo: "varinha", mascara, mx, my, produto, sens} -> {mascara}
//   {tipo: "contornar", pontos, sens}             -> {mascara, aviso}
//   {tipo: "refazer", sens, vaos}                 -> {mascara, guardada, status, motivo, sens_usada}
//   {tipo: "no_tamanho", guardada}                -> {mascara}
//   {tipo: "resultado", mascara, cor}             -> {img}
// mascara = seleção L (255 = produto) no tamanho da foto mostrada; guardada = seleção em bits (guardar_mascara).
import { abrirComoPillow } from "../../nucleo/miniatura.js";
import { imagem, miniatura } from "../../nucleo/pillow.js";
import { clarear, subtrair } from "../../nucleo/desenho.js";
import { detectar } from "./fundo_preciso.js";
import { BRANCO, fundo_abrir, usar_mascara, guardar_mascara, mascara_no_tamanho, area_parecida, fundo_recortar,
  aplicar_fundo_branco } from "./logica_fundo_branco.js";

let foto = null, med = null;

const tamanhoFoto = () => [foto.largura, foto.altura];

/** Faz o pedido. Retorna [resposta, buffers que podem ser transferidos]. */
export async function executar(p) {
  if (p.tipo === "abrir") {
    foto = med = null;
    const dados = new Uint8Array(await p.arquivo.arrayBuffer());
    med = await fundo_abrir(dados);
    // foto em pé, até 1600 px (draft 1600 + thumbnail LANCZOS, como o editor do programa)
    foto = miniatura(await abrirComoPillow(dados, [1600, 1600], BRANCO), [1600, 1600], "lanczos");
    const g = usar_mascara(p.guardada);
    const mascara = g ? mascara_no_tamanho(g, tamanhoFoto()) : imagem(foto.largura, foto.altura, 1, new Uint8Array(foto.largura * foto.altura).fill(255));
    const copia = imagem(foto.largura, foto.altura, 3, foto.px.slice());
    return [{ foto: copia, mascara, tamanhoMed: [med.largura, med.altura] }, [copia.px.buffer, mascara.px.buffer]];
  }
  if (!foto) throw new Error("a foto não está aberta");
  if (p.tipo === "varinha") {
    const m = p.mascara, w = med.largura, h = med.altura;
    const x = Math.min(w - 1, Math.max(0, Math.trunc(p.mx * w / m.largura)));
    const y = Math.min(h - 1, Math.max(0, Math.trunc(p.my * h / m.altura)));
    const area = mascara_no_tamanho(area_parecida(med, x, y, p.sens), [m.largura, m.altura]);
    const nova = p.produto ? clarear(m, area) : subtrair(m, area);
    return [{ mascara: nova }, [nova.px.buffer]];
  }
  if (p.tipo === "contornar") {
    const [nova, aviso] = fundo_recortar(med, p.pontos, p.sens);
    const m = mascara_no_tamanho(nova, tamanhoFoto());
    return [{ mascara: m, aviso }, [m.px.buffer]];
  }
  if (p.tipo === "refazer") {
    const r = detectar(med, p.sens, p.vaos);
    const m = mascara_no_tamanho(r.mascara, tamanhoFoto());
    const g = guardar_mascara(r.mascara);
    return [{ mascara: m, guardada: g, status: r.status, motivo: r.motivo, sens_usada: r.sens_usada }, [m.px.buffer, g.bits.buffer]];
  }
  if (p.tipo === "no_tamanho") {
    const m = mascara_no_tamanho(usar_mascara(p.guardada), tamanhoFoto());
    return [{ mascara: m }, [m.px.buffer]];
  }
  if (p.tipo === "resultado") {
    const [img] = aplicar_fundo_branco(foto, p.mascara, p.cor);
    return [{ img }, [img.px.buffer]];
  }
  throw new Error("pedido desconhecido: " + p.tipo);
}
