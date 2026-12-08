// Trabalhador em segundo plano do "Ajustando Stills" e do "Ajustando vistas" (a tela não trava; o Python
// usa uma thread). O trabalho em si está em ajustando_trabalho.js.
import { executar } from "./ajustando_trabalho.js";

self.onmessage = async (e) => {
  const { id, ...pedido } = e.data;
  try {
    const [resposta, bufs] = await executar(pedido);
    self.postMessage({ id, ...resposta }, bufs);
  } catch (erro) {
    self.postMessage({ id, erro: String((erro && erro.message) || erro) });
  }
};
