// Trabalhador em segundo plano do editor "Conferir fundo branco" (a tela não trava enquanto a varinha, o
// contorno ou a seleção automática fazem as contas). O trabalho em si está em editor_trabalho.js.
import { executar } from "./editor_trabalho.js";

let fila = Promise.resolve();
self.onmessage = (e) => {
  const { id, ...pedido } = e.data;
  // um pedido de cada vez, na ordem em que chegaram (a foto aberta é guardada entre eles)
  fila = fila.then(async () => {
    try {
      const [resposta, bufs] = await executar(pedido);
      self.postMessage({ id, ...resposta }, bufs);
    } catch (erro) {
      self.postMessage({ id, erro: String((erro && erro.message) || erro) });
    }
  });
};
