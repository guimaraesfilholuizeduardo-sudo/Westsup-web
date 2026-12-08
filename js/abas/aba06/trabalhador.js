// Trabalhador em segundo plano da aba 06: abre a foto já reduzida (abrir_miniatura) e, se pedido,
// analisa as cores. Assim a tela não trava com centenas de fotos (o Python usa uma thread).
import { abrir_miniatura } from "../../nucleo/miniatura.js";
import { analisar_cores } from "./logica_cores.js";

self.onmessage = async (e) => {
  const { id, arquivo, tamanho, analisar } = e.data;
  try {
    const dados = new Uint8Array(await arquivo.arrayBuffer());
    const mini = await abrir_miniatura(dados, tamanho);
    const analise = analisar ? analisar_cores(mini) : null;
    self.postMessage({ id, mini, analise }, [mini.px.buffer]);
  } catch (erro) {
    self.postMessage({ id, erro: String((erro && erro.message) || erro) });
  }
};
