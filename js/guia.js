// O que cada ferramenta faz e como usar. Um lugar só: serve à apresentação (index.html) e às abas do programa (programa.html).
// A chave é o nome do módulo em registro.js. "peca" é o móvel 3D que representa a ferramenta (midia/pecas/<peca>.webp).
//
// TEMPO NA MÃO (estimativa, em segundos por item). Para mudar, troque só o número em "seg".
// Referência dada por quem fazia o trabalho: 200 descrições de até 200 caracteres levam cerca de 1h30, ou 27 s cada.
// As outras seguem o Keystroke-Level Model (Card, Moran e Newell): tecla 0,28 s, apontar 1,1 s, clique 0,1 s,
// mão entre mouse e teclado 0,4 s, decisão 1,35 s. A conta de cada uma está ao lado do número.
//
// "subs": uma explicação por subaba, na mesma ordem dos botões da tela. "ex" é o exemplo em exemplos/dados.js; item e seg
// só aparecem quando são diferentes dos da ferramenta.
export const GUIA = {
  "Concat de Tamanhos": {
    id: "tamanhos", peca: "estante", frase: "Transforma colunas de medidas no texto pronto para o site.",
    resolve: "Largura, altura e profundidade chegam em colunas separadas. A ferramenta junta tudo num texto só, no padrão do site, linha por linha.",
    passos: ["Dê nome a cada medida (Largura, Altura…) e escolha a unidade.", "Copie cada coluna do Excel e cole no campo dela.", "Clique em Gerar e copie a saída de volta para a planilha.", "No Modo 2, o mesmo texto vira a versão curta: L 240 X A 78 X P 105 cm."],
    antes: ["240  |  78  |  105"], depois: ["- Largura: 240 cm <br> - Altura: 78 cm <br> - Profundidade: 105 cm"],
    item: ["produto", "produtos"], seg: 21,               // 60 caracteres digitados (16,8) + 3 decisões (4,1)
    subs: [
      { frase: "Modo 1: junta as colunas de medidas num texto só.", ex: "tamanhos",
        resolve: "Largura, altura e profundidade chegam em colunas separadas. Aqui elas viram o texto completo, com o nome e a unidade de cada medida, linha por linha.",
        passos: ["Dê nome a cada medida (Largura, Altura…) e escolha a unidade.", "Copie cada coluna do Excel e cole no campo dela.", "Clique em Gerar e copie a saída de volta para a planilha.", "A saída também vai sozinha para o Modo 2, pronta para a versão curta."] },
      { frase: "Modo 2: encurta o texto do Modo 1 para usar no filtro.", ex: "curtas", seg: 11,   // 24 caracteres (6,7) + 3 decisões (4,1)
        resolve: "O texto completo é longo demais para alguns campos. Aqui ele vira a versão curta, só com a letra de cada medida: L 240 X A 78 X P 105 cm.",
        passos: ["Cole o resultado do Modo 1. Se você acabou de gerar lá, ele já está aqui.", "Escolha quantas medidas são e a letra de cada uma, como L, A e P.", "Clique em Gerar e copie. Linha sem todas as medidas sai como #ERRO, para você achar rápido."] },
    ],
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
    subs: [
      { frase: "Configurar descrição: monta títulos curtos a partir de textos longos.", ex: "titulos",
        resolve: "O título certo já está dentro da descrição, no meio de outras palavras. Você marca as palavras que importam e a ferramenta monta o título de todas as linhas.",
        passos: ["Cole as descrições. As palavras mais repetidas aparecem como botões.", "Clique nas palavras principais e diga quantas palavras quer depois delas.", "O resultado atualiza sozinho. Copie e cole no Excel."] },
      { frase: "Base de informações: guarda um dado de cada descrição e devolve quando você precisar.", ex: "base", item: ["busca", "buscas"], seg: 8,   // Ctrl+F, 8 teclas (2,2) + decisão (1,35) + copiar e colar (1,1) + 2 cliques (2,4) + mãos (0,8)
        resolve: "Procurar a cor ou o material de cada produto em outra planilha toma tempo. Você ensina a base uma vez, e ela preenche a coluna inteira nas próximas listas.",
        passos: ["Dê um nome à informação, como Cor ou Material.", "Cole a coluna de descrições e a coluna da informação, linha com linha.", "Clique em Assimilar. A base fica guardada neste navegador.", "Em Configurar descrição, cole a lista nova e clique em Trazer para preencher a coluna."] },
    ],
  },
  "Fotos e Vistas": {
    id: "fotos", peca: "poltrona", frase: "Confere, organiza e ajusta as fotos dos produtos.",
    resolve: "Reúne o trabalho com fotos: conferir se a cor bate com a planilha, pôr as vistas em ordem, enquadrar o produto e deixar o fundo branco.",
    passos: ["Conferência automática: escolha a pasta, cole códigos e cores, e veja o que não bate.", "Vitrine: veja todas as fotos lado a lado e exporte um Excel com as imagens.", "Renomeando e Separando vistas: ordene as fotos de cada código ou envie para duas pastas.", "Ajustando Stills e Ajustando vistas: tamanho, centro e fundo branco iguais em todas."],
    antes: ["Foto torta no quadro, com fundo colorido"], depois: ["Produto no centro, fundo branco, 928 x 1152 px"],
    item: ["foto", "fotos"], seg: 120,                    // recorte, centralização e exportação num editor de imagem: cerca de 2 min
    subs: [
      { frase: "Conferência automática: vê se a cor da foto bate com a planilha.", ex: "conferencia", seg: 9,   // achar e abrir a foto (3 decisões 4,1 + 2 cliques 2,4) + olhar e decidir (1,35) + fechar (1,2)
        resolve: "Uma cor errada na planilha vira reclamação de cliente. A ferramenta olha a primeira foto de cada código, descobre as cores do produto e aponta só o que não bate.",
        passos: ["Escolha a pasta das fotos. O nome de cada foto precisa ter o código.", "Cole a coluna de códigos e a coluna de cores, linha com linha.", "Clique em Conferir cores e use Mostrar para ver só o que diverge.", "Copie a situação para a planilha ou exporte um Excel com as fotos."] },
      { frase: "Vitrine: mostra as fotos de cada produto lado a lado, como numa loja.", ex: "vitrine", item: ["produto", "produtos"], seg: 12,   // achar as fotos (3 decisões 4,1 + 8 teclas 2,2) + inserir na planilha (4 cliques 4,8) + espera (1)
        resolve: "Abrir pasta por pasta para ver como ficou cada produto cansa. Você cola os códigos e vê todas as fotos juntas, na ordem _1, _2, _3, e percebe na hora quem está sem foto.",
        passos: ["Cole os códigos e escolha a pasta das fotos, ou clique em Trazer da Conferência.", "Clique em Carregar vitrine e filtre por código, cor ou situação.", "Se quiser, adicione campos com outras colunas da planilha nos cartões.", "Abra em tela cheia para apresentar ou exporte um Excel com as fotos."] },
      { frase: "Renomeando vistas: põe as fotos de cada produto na ordem e com o nome certo.", ex: "vistas_nomes", seg: 8,   // mesma conta de Renomear Imagens
        resolve: "As vistas chegam com números pulados e nomes diferentes. Aqui cada produto vira uma linha com as fotos dele, você acerta a ordem e todas saem como código_1, código_2, código_3.",
        passos: ["Escolha de 1 a 4 pastas e clique em Carregar fotos.", "Acerte a ordem com as setas e desconsidere as fotos que não quer usar.", "Se os nomes vierem bagunçados, ligue a Bússola de SKUs e cole os códigos certos.", "Clique em Renomear fotos. Para voltar atrás, use Desfazer última vez."] },
      { frase: "Separando vistas: manda cada foto para uma de duas pastas.", ex: "vistas_separar", seg: 3,   // mesma conta de Separando por Final
        resolve: "Quando uma parte das fotos vai para um lugar e o resto para outro, você escolhe A ou B embaixo de cada foto e envia tudo de uma vez. Os nomes não mudam.",
        passos: ["Escolha as pastas das fotos e as duas pastas de destino, A e B.", "Clique em Carregar fotos e marque A, B ou desconsiderar em cada uma.", "Use Restantes → A ou Restantes → B para marcar de uma vez o que sobrou.", "Clique em Enviar fotos. Por padrão ela copia; dá para mover e dá para desfazer."] },
      { frase: "Ajustando Stills: centraliza o produto e deixa o fundo branco.", ex: "stills",
        resolve: "Still é a foto do produto sozinho. A ferramenta acha o produto, troca o fundo por branco e coloca todos no mesmo tamanho e na mesma posição do quadro.",
        passos: ["Arraste as fotos, cole com Ctrl+V ou escolha a pasta.", "Confira o tamanho final e marque Deixar o fundo da foto branco, se ele for colorido.", "Clique numa foto para ver o antes e depois, e corrija o recorte se precisar.", "Clique em Gerar fotos prontas. As originais não mudam."] },
      { frase: "Ajustando vistas: tira as bordas e faz a foto ocupar o quadro inteiro.", ex: "vistas_ajustar", seg: 60,   // cortar, enquadrar e exportar num editor de imagem, sem recorte de fundo: cerca de 1 min
        resolve: "Vista é a foto de detalhe ou de ambiente. Muitas vêm com faixas lisas em volta e em tamanhos diferentes. A ferramenta tira as faixas e enquadra todas em 1080 x 1350.",
        passos: ["Arraste as fotos, cole com Ctrl+V ou escolha a pasta.", "Defina o tamanho final, quanto aproximar e a posição do corte.", "Clique numa foto para ver o resultado. Mova o corte ou gire só aquela, se precisar.", "Clique em Gerar fotos prontas. As originais não mudam."] },
    ],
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
    subs: [
      { frase: "Lançamentos: cada ficha que você cadastrou, uma por linha.", ex: "contas",
        resolve: "É onde tudo começa. Você lança cada ficha uma vez, e os totais do dia, da semana e do mês ficam prontos sozinhos.",
        passos: ["Escolha o dia no calendário.", "Preencha a ficha, a categoria e quantos SKUs cadastrou, e salve.", "Dê dois cliques numa linha para editar, ou use Delete para excluir.", "Use o Diário de bordo para anotar as pendências do dia."] },
      { frase: "Semana por dia: quanto saiu de cada categoria, de segunda a sexta.", ex: "contas_dias",
        resolve: "Mostra num quadro só em que dia cada categoria andou. Serve para ver o ritmo da semana sem somar nada.",
        passos: ["Escolha no calendário qualquer dia da semana que quer ver.", "Leia cada categoria na linha e cada dia na coluna. O total fica no fim.", "Use Semana anterior e Próxima semana para comparar."] },
      { frase: "Semanas: o total e a média de cada semana, uma embaixo da outra.", ex: "contas_semanas",
        resolve: "Compara uma semana com a outra. A média divide os SKUs só pelos dias em que houve cadastro, então feriado e folga não derrubam a conta.",
        passos: ["Em cima da tabela, escolha o período, como Mês do calendário ou todos os lançamentos.", "Veja os dias com cadastro, as fichas, os SKUs e a média por dia de cada semana.", "Exporte para Excel quando precisar mandar o resultado."] },
      { frase: "Categorias: quanto cada tipo de produto pesa no total.", ex: "contas_categorias",
        resolve: "Responde onde o trabalho está concentrado: quantas fichas, quantos SKUs e a porcentagem de cada categoria no período.",
        passos: ["Em cima da tabela, escolha o período que quer analisar.", "Leia as categorias da maior para a menor, com a porcentagem ao lado.", "Use a busca para olhar uma ficha ou categoria só."] },
    ],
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
