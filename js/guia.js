// O que cada ferramenta faz e como usar. Um lugar só: serve à apresentação (index.html) e às abas do programa (programa.html).
// A chave é o nome do módulo em registro.js. "peca" é o móvel 3D que representa a ferramenta (midia/pecas/<peca>.webp).
//
// TEMPO NA MÃO (estimativa, em segundos por item). Para mudar, troque só o número em "seg".
// Referência dada por quem fazia o trabalho: 200 descrições de até 200 caracteres levam cerca de 1h30, ou 27 s cada.
// As outras seguem o Keystroke-Level Model (Card, Moran e Newell): tecla 0,28 s, apontar 1,1 s, clique 0,1 s,
// mão entre mouse e teclado 0,4 s, decisão 1,35 s. A conta de cada uma está ao lado do número.
export const GUIA = {
  "Concat de Tamanhos": {
    id: "tamanhos", peca: "estante", frase: "Transforma colunas de medidas no texto pronto para o site.",
    resolve: "Largura, altura e profundidade chegam em colunas separadas. A ferramenta junta tudo num texto só, no padrão do site, linha por linha.",
    passos: ["Dê nome a cada medida (Largura, Altura…) e escolha a unidade.", "Copie cada coluna do Excel e cole no campo dela.", "Clique em Gerar e copie a saída de volta para a planilha.", "No Modo 2, o mesmo texto vira a versão curta: L 240 X A 78 X P 105 cm."],
    antes: ["240  |  78  |  105"], depois: ["- Largura: 240 cm <br> - Altura: 78 cm <br> - Profundidade: 105 cm"],
    item: ["produto", "produtos"], seg: 21,               // 60 caracteres digitados (16,8) + 3 decisões (4,1)
  },
  "Concat de Descrições": {
    id: "descricoes", peca: "sofa", frase: "Arruma a descrição que veio de qualquer jeito.",
    resolve: "Descrição de fornecedor vem com bolinhas, espaços sobrando, aspas diferentes e linhas quebradas. A ferramenta corrige e deixa tudo no formato de tópicos do site.",
    passos: ["Cole a descrição principal do jeito que ela veio.", "Se quiser, cole outras colunas nos campos 1 a 7: elas entram antes da descrição, na ordem.", "Clique em Gerar e confira os itens separados.", "Copie a saída e cole no Excel."],
    antes: ["•  Estrutura em madeira  maciça.\n•\tNão molhar. Limpar com pano seco"], depois: [" - Estrutura em madeira maciça;<br> - Não molhar;<br> - Limpar com pano seco."],
    item: ["descrição", "descrições"], seg: 27,           // referência: 200 em 1h30
  },
  "Limpar Espaços": {
    id: "espacos", peca: "vaso", frase: "Tira espaços e caracteres invisíveis das células.",
    resolve: "Um espaço que ninguém vê no fim da célula já faz a planilha não encontrar o código. A ferramenta limpa o começo e o fim de cada célula de uma vez.",
    passos: ["Copie uma ou várias colunas do Excel e cole na entrada.", "Marque a opção de juntar espaços repetidos no meio do texto, se precisar.", "Clique em Limpar espaços e copie o resultado."],
    antes: ["␣␣Mesa lateral␣", "CAD-1020␣␣"], depois: ["Mesa lateral", "CAD-1020"],
    item: ["célula", "células"], seg: 5,                  // decisão (1,35) + clique (1,2) + 8 teclas (2,2)
  },
  "Renomear Imagens": {
    id: "renomear", peca: "cadeira", frase: "Troca o nome de centenas de fotos usando duas colunas.",
    resolve: "Cada foto chega com a referência do fornecedor e precisa de outro nome. Você cola a coluna antiga e a nova, e a ferramenta copia todas já renomeadas.",
    passos: ["Escolha a pasta das fotos atuais e a pasta de destino (ou deixe vazio para baixar um ZIP).", "Cole a referência atual de um lado e o novo nome do outro, linha com linha.", "Clique em Renomear imagens. O final _1, _2 de cada foto é mantido e as originais não mudam."],
    antes: ["CAD-1020_1.jpg", "CAD-1020_2.jpg"], depois: ["cadeira-lina-vermelha_1.jpg", "cadeira-lina-vermelha_2.jpg"],
    item: ["foto", "fotos"], seg: 8,                      // 2 decisões (2,7) + apontar e clicar (1,2) + 2 trocas de mão (0,8) + 11 teclas (3,1)
  },
  "Configurador de Descrição": {
    id: "titulos", peca: "luminaria", frase: "Monta títulos curtos a partir de descrições longas.",
    resolve: "O título certo já está dentro da descrição, no meio de outras palavras. Você marca as palavras que importam e a ferramenta monta o título de todas as linhas.",
    passos: ["Cole as descrições. As palavras mais repetidas aparecem como botões.", "Clique nas palavras principais e diga quantas palavras quer depois delas.", "O resultado atualiza sozinho. Copie e cole no Excel.", "Na Base de informações, guarde dados de cada descrição para preencher colunas depois."],
    antes: ["LUMINARIA DE PISO ARCO COM CUPULA EM METAL AMARELA BIVOLT"], depois: ["Luminaria De Piso Arco"],
    item: ["título", "títulos"], seg: 12,                 // 3 decisões (4,1) + 25 caracteres (7) + clique (1,2)
  },
  "Fotos e Vistas": {
    id: "fotos", peca: "poltrona", frase: "Confere, organiza e ajusta as fotos dos produtos.",
    resolve: "Reúne o trabalho com fotos: conferir se a cor bate com a planilha, pôr as vistas em ordem, enquadrar o produto e deixar o fundo branco.",
    passos: ["Conferência automática: escolha a pasta, cole códigos e cores, e veja o que não bate.", "Vitrine: veja todas as fotos lado a lado e exporte um Excel com as imagens.", "Renomeando e Separando vistas: ordene as fotos de cada código ou envie para duas pastas.", "Ajustando Stills e Ajustando vistas: tamanho, centro e fundo branco iguais em todas."],
    antes: ["Foto torta no quadro, com fundo colorido"], depois: ["Produto no centro, fundo branco, 928 x 1152 px"],
    item: ["foto", "fotos"], seg: 120,                    // recorte, centralização e exportação num editor de imagem: cerca de 2 min
  },
  "Renomear para Subir": {
    id: "subir", peca: "cogumelo", frase: "Troca a referência do fornecedor pelo ID do site.",
    resolve: "Para subir as fotos, o nome precisa ter o ID do produto. A ferramenta acha a referência dentro do nome, troca pelo ID e separa os casos em dúvida para você aprovar.",
    passos: ["Escolha de 1 a 4 pastas com as fotos.", "Cole a coluna de referências e a coluna de IDs, linha com linha.", "Confira a prévia. Linhas marcadas para conferir só entram com a sua aprovação (duplo clique).", "Clique em Renomear fotos. Se mudar de ideia, use Desfazer última vez."],
    antes: ["28116 HNV.PR (1).jpg", "28116 HNV.PR (2).jpg"], depois: ["540021_01.jpg", "540021_02.jpg"],
    item: ["foto", "fotos"], seg: 8,                      // mesma conta de Renomear Imagens
  },
  "Contabilizador": {
    id: "contas", peca: "comoda", frase: "Soma fichas e SKUs por dia, semana e categoria.",
    resolve: "Quanto foi cadastrado na semana? Você lança cada ficha uma vez e os totais, as médias e o diário do dia ficam prontos.",
    passos: ["Escolha o dia no calendário e lance o código da ficha, a categoria e quantos SKUs cadastrou.", "Troque a tabela para ver por dia, por semana ou por categoria.", "Use o Diário de bordo para anotar pendências do dia.", "Exporte para Excel quando precisar mandar o resultado."],
    antes: ["Seg: 42 SKUs em Sofás", "Ter: 35 SKUs em Mesas"], depois: ["Semana: 77 SKUs, 2 fichas", "Média: 38,5 por dia"],
    item: ["lançamento", "lançamentos"], seg: 14,         // achar linha e categoria (3 decisões, 4,1) + somar em 3 totais (3 × 3,3)
  },
  "Engordando Imagens": {
    id: "engordar", peca: "pufe", frase: "Deixa cada imagem com o tamanho mínimo exigido.",
    resolve: "O site pode recusar imagem leve demais. A ferramenta aumenta o arquivo até o mínimo sem mudar o que aparece, e confere pixel por pixel antes de salvar.",
    passos: ["Escolha as pastas ou arraste as imagens para a lista.", "Defina o tamanho mínimo (o padrão é 200 KB) e o formato.", "Clique em Engordar imagens. As originais não são alteradas."],
    antes: ["pufe-rosa_1.jpg, 38 KB"], depois: ["pufe-rosa_1.jpg, 200 KB"],
    item: ["imagem", "imagens"], seg: 35,                 // abrir, exportar com outra qualidade e conferir o tamanho: cerca de 35 s
  },
  "Extraindo Fotos": {
    id: "extrair", peca: "mesa", frase: "Separa só as fotos dos códigos que você colar.",
    resolve: "Achar as fotos de alguns códigos no meio de milhares é procurar uma por uma. Você cola a lista e recebe um ZIP só com elas.",
    passos: ["Escolha de 1 a 4 pastas de fotos.", "Cole um SKU ou ID por linha. ABC123 traz todas as fotos dele; ABC123_01 traz só a primeira.", "Confira a prévia e aprove as linhas em dúvida.", "Clique em Baixar ZIP. O botão Copiar o que faltou devolve a lista do que não foi achado."],
    antes: ["4 pastas misturadas", "Lista: MES-0310, LUM-0077"], depois: ["Um ZIP só com as fotos desses dois códigos"],
    item: ["código", "códigos"], seg: 12,                 // buscar no Explorador: 3 decisões (4,1) + 3 cliques (3,6) + 8 teclas (2,2) + espera (2)
  },
  "Separando por Final": {
    id: "final", peca: "espelho", frase: "Pega todas as fotos que terminam com _01, _02…",
    resolve: "Quando só a foto principal de cada produto interessa, a ferramenta separa todas as que terminam com o final que você digitar.",
    passos: ["Escolha de 1 a 4 pastas de fotos.", "Digite o final do nome, como _01. Para vários, separe por vírgula.", "Veja na prévia quantas fotos cada final achou.", "Clique em Separar fotos para copiar para uma pasta ou baixar um ZIP."],
    antes: ["ESP-0140_01.jpg", "ESP-0140_02.jpg", "ESP-0141_01.jpg"], depois: ["ESP-0140_01.jpg", "ESP-0141_01.jpg"],
    item: ["foto", "fotos"], seg: 3,                      // decisão (1,35) + Ctrl e clique (1,5)
  },
};

/** Tempo por extenso: 5400 -> "1 h 30 min". */
export function porExtenso(seg) {
  if (seg < 0.1) return "menos de 0,1 s";
  if (seg < 10) return `${seg.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} s`;
  if (seg < 60) return `${Math.round(seg)} s`;
  const min = Math.round(seg / 60), h = Math.floor(min / 60), r = min % 60;
  return h ? `${h} h${r ? ` ${r} min` : ""}` : `${min} min`;
}
