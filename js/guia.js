// O que cada ferramenta resolve e como funciona, em tom neutro (sem "eu" e sem convidar a usar). Um lugar só: serve à apresentação (index.html) e às abas do programa (programa.html).
// A chave é o nome do módulo em registro.js. "peca" é o móvel 3D que representa a ferramenta (midia/pecas/<peca>.webp).
//
// TEMPO NA MÃO (estimativa, em segundos por item). Para mudar, troque só o número em "seg".
// Referência dada por quem fazia o trabalho: 200 descrições de até 200 caracteres levam cerca de 1h30, ou 27 s cada.
// As descrições do cadastro tinham até 300 caracteres: na mesma proporção, 40 s cada, ou 1h40 em uma série de 150.
// As outras seguem o Keystroke-Level Model (Card, Moran e Newell): tecla 0,28 s, apontar 1,1 s, clique 0,1 s,
// mão entre mouse e teclado 0,4 s, decisão 1,35 s. A conta de cada uma está ao lado do número.
//
// "subs": uma explicação por subaba, na mesma ordem dos botões da tela. "ex" é o exemplo em exemplos/dados.js; item e seg
// só aparecem quando são diferentes dos da ferramenta.
export const GUIA = {
  "Concat de Tamanhos": {
    id: "tamanhos", peca: "estante", frase: "Transforma colunas de medidas no texto pronto para o site.",
    resolve: "Largura, altura e profundidade chegavam em colunas separadas. A ferramenta junta tudo num texto só, no padrão do site, linha por linha.",
    passos: ["Dar nome a cada medida (Largura, Altura…) e escolher a unidade.", "Copiar cada coluna do Excel e colar no campo dela.", "O botão Gerar monta os textos, e a saída volta para a planilha.", "No Modo 2, o mesmo texto vira a versão curta: L 240 X A 78 X P 105 cm."],
    antes: ["240  |  78  |  105"], depois: ["- Largura: 240 cm <br> - Altura: 78 cm <br> - Profundidade: 105 cm"],
    item: ["produto", "produtos"], seg: 21,               // 60 caracteres digitados (16,8) + 3 decisões (4,1)
    subs: [
      { frase: "Modo 1: junta as colunas de medidas num texto só.", ex: "tamanhos",
        resolve: "Largura, altura e profundidade chegavam em colunas separadas. Aqui elas viram o texto completo, com o nome e a unidade de cada medida, linha por linha.",
        passos: ["Dar nome a cada medida (Largura, Altura…) e escolher a unidade.", "Copiar cada coluna do Excel e colar no campo dela.", "O botão Gerar monta os textos, e a saída volta para a planilha.", "A saída também vai sozinha para o Modo 2, pronta para a versão curta."] },
      { frase: "Modo 2: encurta o texto do Modo 1 para usar no filtro.", ex: "curtas", seg: 11,   // 24 caracteres (6,7) + 3 decisões (4,1)
        resolve: "O texto completo era longo demais para alguns campos. Aqui ele vira a versão curta, só com a letra de cada medida: L 240 X A 78 X P 105 cm.",
        passos: ["O resultado do Modo 1 já chega aqui sozinho, ou pode ser colado.", "Escolher quantas medidas são e a letra de cada uma, como L, A e P.", "O botão Gerar encurta tudo. Linha sem todas as medidas sai como #ERRO, para ser achada rápido."] },
    ],
  },
  "Concat de Descrições": {
    id: "descricoes", peca: "sofa", frase: "Arruma a descrição que veio de qualquer jeito.",
    resolve: "Descrição de fornecedor, de até 300 caracteres, vinha com bolinhas, espaços sobrando, aspas diferentes e linhas quebradas. A ferramenta deixa tudo no padrão do site: uma informação por tópico, com traço na frente, ponto e vírgula e <br> no fim de cada um e ponto final no último.",
    passos: ["Anexar o Excel com as descrições, uma por linha.", "A ferramenta acha a coluna da descrição e ajusta todas na hora.", "O mesmo Excel volta com a coluna Descrição pronta no fim.", "Para uma descrição só, dá para colar na tela."],
    antes: ["•  Estrutura em madeira  maciça.\n•\tNão molhar. Limpar com pano seco"], depois: [" - Estrutura em madeira maciça;<br> - Não molhar;<br> - Limpar com pano seco."],
    item: ["descrição", "descrições"], seg: 40, qtd: 150,  // ver a referência no começo do arquivo
    subs: [
      { frase: "Colar na tela: uma descrição para uma ou várias linhas.", ex: "descricoes_tela", item: ["variação", "variações"], seg: 12,   // 3 vezes copiar e colar (3 × 2,2) + 4 decisões (5,4)
        resolve: "Quando vários produtos usam o mesmo texto e só mudam na cor ou no tamanho, a descrição é colada uma vez e cada linha sai completa, já no padrão do site.",
        passos: ["Colar a descrição principal do jeito que ela veio.", "Outras colunas podem ir nos campos 1 a 7: elas entram antes da descrição, na ordem.", "O botão Ver descrição corrigida mostra os itens separados, para conferência.", "O botão Gerar monta as linhas, e a saída vai para o Excel."] },
      { frase: "Planilha do Excel: ajusta todas as descrições de um arquivo de uma vez.", ex: "descricoes",
        resolve: "Quando cada produto tem a sua descrição, colar uma por uma demora. Aqui entra o Excel inteiro, e ele volta com a descrição pronta de cada linha numa coluna nova.",
        passos: ["Anexar o Excel, pelo botão ou arrastando o arquivo.", "A coluna da descrição é achada sozinha. Se não for ela, dá para trocar.", "Outras colunas, como cor ou medida, podem entrar antes da descrição.", "O botão Baixar Excel pronto entrega o mesmo arquivo com uma coluna a mais. O resto não muda."] },
    ],
  },
  "Limpar Espaços": {
    id: "espacos", peca: "vaso", frase: "Tira espaços e caracteres invisíveis das células.",
    resolve: "Um espaço que ninguém vê no fim da célula já fazia a planilha não encontrar o código. A ferramenta limpa o começo e o fim de cada célula de uma vez.",
    passos: ["Copiar uma ou várias colunas do Excel e colar na entrada.", "Uma opção também junta espaços repetidos no meio do texto.", "O botão Limpar espaços devolve as células prontas para copiar."],
    antes: ["␣␣Mesa lateral␣", "CAD-1020␣␣"], depois: ["Mesa lateral", "CAD-1020"],
    item: ["célula", "células"], seg: 5,                  // decisão (1,35) + clique (1,2) + 8 teclas (2,2)
  },
  "Renomear Imagens": {
    id: "renomear", peca: "cadeira", frase: "Troca o nome de centenas de fotos usando duas colunas.",
    resolve: "Cada foto chegava com a referência do fornecedor e precisava de outro nome. Com a coluna antiga e a nova, a ferramenta copia todas já renomeadas.",
    passos: ["Escolher a pasta das fotos atuais e a de destino. Sem destino, sai um ZIP.", "Colar a referência atual de um lado e o novo nome do outro, linha com linha.", "O botão Renomear imagens faz as cópias. O final _1, _2 de cada foto é mantido e as originais não mudam."],
    antes: ["CAD-1020_1.jpg", "CAD-1020_2.jpg"], depois: ["cadeira-lina-vermelha_1.jpg", "cadeira-lina-vermelha_2.jpg"],
    item: ["foto", "fotos"], seg: 8,                      // 2 decisões (2,7) + apontar e clicar (1,2) + 2 trocas de mão (0,8) + 11 teclas (3,1)
  },
  "Configurador de Descrição": {
    id: "titulos", peca: "luminaria", frase: "Monta títulos curtos a partir de descrições longas.",
    resolve: "O título certo já estava dentro da descrição, no meio de outras palavras. Com as que importam marcadas, a ferramenta monta o título de todas as linhas.",
    passos: ["Colar as descrições, e as palavras mais repetidas aparecem como botões.", "Marcar as palavras principais e quantas palavras entram depois delas.", "O resultado atualiza sozinho e vai para o Excel.", "A Base de informações guarda dados de cada descrição para preencher colunas depois."],
    antes: ["LUMINARIA DE PISO ARCO COM CUPULA EM METAL AMARELA BIVOLT"], depois: ["Luminaria De Piso Arco"],
    item: ["título", "títulos"], seg: 12,                 // 3 decisões (4,1) + 25 caracteres (7) + clique (1,2)
    subs: [
      { frase: "Configurar descrição: monta títulos curtos a partir de textos longos.", ex: "titulos",
        resolve: "O título certo já estava dentro da descrição, no meio de outras palavras. Com as que importam marcadas, a ferramenta monta o título de todas as linhas.",
        passos: ["Colar as descrições, e as palavras mais repetidas aparecem como botões.", "Marcar as palavras principais e quantas palavras entram depois delas.", "O resultado atualiza sozinho e vai para o Excel."] },
      { frase: "Base de informações: guarda um dado de cada descrição e devolve quando for preciso.", ex: "base", item: ["busca", "buscas"], seg: 8,   // Ctrl+F, 8 teclas (2,2) + decisão (1,35) + copiar e colar (1,1) + 2 cliques (2,4) + mãos (0,8)
        resolve: "Procurar a cor ou o material de cada produto em outra planilha tomava tempo. A base aprende uma vez e preenche a coluna inteira nas próximas listas.",
        passos: ["Dar um nome à informação, como Cor ou Material.", "Colar a coluna de descrições e a coluna da informação, linha com linha.", "O botão Assimilar guarda a base neste navegador.", "Em Configurar descrição, colar a lista nova e o botão Trazer preenche a coluna."] },
    ],
  },
  "Fotos e Vistas": {
    id: "fotos", peca: "poltrona", frase: "Confere, organiza e ajusta as fotos dos produtos.",
    resolve: "Reúne o trabalho com fotos: conferir se a cor bate com a planilha, pôr as vistas em ordem, enquadrar o produto e deixar o fundo branco.",
    passos: ["Conferência automática: compara a cor de cada foto com a planilha e mostra o que não bate.", "Vitrine: põe todas as fotos lado a lado e exporta um Excel com as imagens.", "Renomeando e Separando vistas: ordena as fotos de cada código ou divide entre duas pastas.", "Ajustando Stills e Ajustando vistas: deixa tamanho e enquadramento iguais, com fundo branco nos Stills. Um editor manual apaga o que sobrar do fundo."],
    antes: ["Foto torta no quadro, com fundo colorido"], depois: ["Produto no centro, fundo branco, 928 x 1152 px"],
    item: ["foto", "fotos"], seg: 120,                    // recorte, centralização e exportação num editor de imagem: cerca de 2 min
    subs: [
      { frase: "Conferência automática: vê se a cor da foto bate com a planilha.", ex: "conferencia", seg: 9,   // achar e abrir a foto (3 decisões 4,1 + 2 cliques 2,4) + olhar e decidir (1,35) + fechar (1,2)
        resolve: "Conferir cor por cor, com a planilha de um lado e a foto do outro, era lento e deixava passar erro. A ferramenta olha a primeira foto de cada código, descobre as cores do produto e aponta só o que não bate.",
        passos: ["Escolher a pasta das fotos. O nome de cada foto precisa ter o código.", "Colar a coluna de códigos e a coluna de cores, linha com linha.", "O botão Conferir cores compara tudo, e o filtro Mostrar deixa só o que diverge.", "A situação volta para a planilha ou sai num Excel com as fotos."] },
      { frase: "Vitrine: mostra as fotos de cada produto lado a lado, como numa loja.", ex: "vitrine", item: ["produto", "produtos"], seg: 12,   // achar as fotos (3 decisões 4,1 + 8 teclas 2,2) + inserir na planilha (4 cliques 4,8) + espera (1)
        resolve: "Abrir pasta por pasta para ver como ficou cada produto cansava. Com os códigos colados, todas as fotos aparecem juntas, na ordem _1, _2, _3, e fica claro na hora quem está sem foto.",
        passos: ["Colar os códigos e escolher a pasta das fotos, ou trazer tudo da Conferência.", "O botão Carregar vitrine monta os cartões, com filtro por código, cor ou situação.", "Outras colunas da planilha também podem aparecer nos cartões.", "Dá para apresentar em tela cheia ou exportar um Excel com as fotos."] },
      { frase: "Renomeando vistas: põe as fotos de cada produto na ordem e com o nome certo.", ex: "vistas_nomes", seg: 8,   // mesma conta de Renomear Imagens
        resolve: "As vistas chegavam com números pulados e nomes diferentes. Aqui cada produto vira uma linha com as fotos dele, a ordem é acertada ali e todas saem como código_1, código_2, código_3.",
        passos: ["Escolher de 1 a 4 pastas e carregar as fotos.", "Acertar a ordem com as setas e desconsiderar as fotos que não entram.", "Quando os nomes vêm bagunçados, a Bússola de SKUs organiza pelos códigos certos.", "O botão Renomear fotos aplica tudo, e Desfazer última vez volta atrás."] },
      { frase: "Separando vistas: manda cada foto para uma de duas pastas.", ex: "vistas_separar", seg: 3,   // mesma conta de Separando por Final
        resolve: "Quando uma parte das fotos ia para um lugar e o resto para outro, a separação era uma por uma. Aqui cada foto é marcada com A ou B, e tudo vai de uma vez. Os nomes não mudam.",
        passos: ["Escolher as pastas das fotos e as duas pastas de destino, A e B.", "Carregar as fotos e marcar A, B ou desconsiderar em cada uma.", "Restantes → A e Restantes → B marcam de uma vez o que sobrou.", "O botão Enviar fotos copia para as pastas. Também dá para mover e para desfazer."] },
      { frase: "Ajustando Stills: centraliza o produto e deixa o fundo branco.", ex: "stills",
        resolve: "Still é a foto do produto sozinho. A ferramenta acha o produto, troca o fundo por branco e coloca todos no mesmo tamanho e na mesma posição do quadro. O que o recorte automático não pegar é corrigido à mão, num editor próprio.",
        passos: ["As fotos entram arrastadas, coladas com Ctrl+V ou pela pasta.", "Definir o tamanho final e marcar Deixar o fundo da foto branco, quando ele é colorido.", "Se sobrar um pedaço do fundo, dois cliques na foto abrem um editor manual. Nele, dá para apagar com pincel, varinha ou laço, ou trazer de volta o que foi apagado demais.", "O botão Gerar fotos prontas salva tudo. As originais não mudam."] },
      { frase: "Ajustando vistas: tira as bordas e faz a foto ocupar o quadro inteiro.", ex: "vistas_ajustar", seg: 60,   // cortar, enquadrar e exportar num editor de imagem, sem recorte de fundo: cerca de 1 min
        resolve: "Vista é a foto de detalhe ou de ambiente. Muitas vinham com faixas lisas em volta e em tamanhos diferentes. A ferramenta tira as faixas e enquadra todas em 1080 x 1350.",
        passos: ["As fotos entram arrastadas, coladas com Ctrl+V ou pela pasta.", "Definir o tamanho final, quanto aproximar e a posição do corte.", "Um clique na foto mostra o resultado e permite mover o corte ou girar só aquela.", "O botão Gerar fotos prontas salva tudo. As originais não mudam."] },
    ],
  },
  "Renomear para Subir": {
    id: "subir", peca: "cogumelo", frase: "Troca a referência do fornecedor pelo ID do site.",
    resolve: "Para subir as fotos, o nome precisava ter o ID do produto. A ferramenta acha a referência dentro do nome, troca pelo ID e separa os casos em dúvida para aprovação.",
    passos: ["Escolher de 1 a 4 pastas com as fotos.", "Colar a coluna de referências e a coluna de IDs, linha com linha.", "Conferir a prévia. Linhas em dúvida só entram depois de aprovadas, com duplo clique.", "O botão Renomear fotos aplica, e Desfazer última vez volta atrás."],
    antes: ["28116 HNV.PR (1).jpg", "28116 HNV.PR (2).jpg"], depois: ["540021_01.jpg", "540021_02.jpg"],
    item: ["foto", "fotos"], seg: 8,                      // mesma conta de Renomear Imagens
  },
  "Contabilizador": {
    id: "contas", peca: "comoda", frase: "Soma fichas e SKUs por dia, semana e categoria.",
    resolve: "Quanto foi cadastrado na semana? Responder exigia somar tudo de novo. Aqui cada ficha é lançada uma vez, e os totais e as médias ficam prontos.",
    passos: ["Escolher o dia no calendário e lançar o código da ficha, a categoria e quantos SKUs foram cadastrados.", "A tabela mostra por dia, por semana ou por categoria.", "O Diário de bordo guarda as pendências do dia.", "O resultado pode ser exportado para Excel."],
    antes: ["Seg: 42 SKUs em Sofás", "Ter: 35 SKUs em Mesas"], depois: ["Semana: 77 SKUs, 2 fichas", "Média: 38,5 por dia"],
    item: ["lançamento", "lançamentos"], seg: 14,         // achar linha e categoria (3 decisões, 4,1) + somar em 3 totais (3 × 3,3)
    subs: [
      { frase: "Lançamentos: cada ficha cadastrada, uma por linha.", ex: "contas",
        resolve: "É onde tudo começa. Cada ficha é lançada uma vez, e os totais do dia, da semana e do mês ficam prontos sozinhos.",
        passos: ["Escolher o dia no calendário.", "Preencher a ficha, a categoria e quantos SKUs foram cadastrados, e salvar.", "Dois cliques numa linha editam, e Delete exclui.", "O Diário de bordo guarda as pendências do dia."] },
      { frase: "Semana por dia: quanto saiu de cada categoria, de segunda a sexta.", ex: "contas_dias",
        resolve: "Um quadro só, com o dia em que cada categoria andou. Mostra o ritmo da semana sem somar nada.",
        passos: ["Escolher qualquer dia da semana no calendário.", "Cada categoria fica numa linha e cada dia numa coluna, com o total no fim.", "Semana anterior e Próxima semana servem para comparar."] },
      { frase: "Semanas: o total e a média de cada semana, uma embaixo da outra.", ex: "contas_semanas",
        resolve: "Compara uma semana com a outra. A média divide os SKUs só pelos dias em que houve cadastro, então feriado e folga não derrubam a conta.",
        passos: ["Em cima da tabela, escolher o período, como Mês do calendário ou todos os lançamentos.", "Cada semana mostra os dias com cadastro, as fichas, os SKUs e a média por dia.", "O resultado pode ser exportado para Excel."] },
      { frase: "Categorias: quanto cada tipo de produto pesa no total.", ex: "contas_categorias",
        resolve: "Responde onde o trabalho está concentrado: quantas fichas, quantos SKUs e a porcentagem de cada categoria no período.",
        passos: ["Em cima da tabela, escolher o período a analisar.", "As categorias aparecem da maior para a menor, com a porcentagem ao lado.", "A busca mostra uma ficha ou categoria só."] },
    ],
  },
  "Engordando Imagens": {
    id: "engordar", peca: "pufe", frase: "Deixa cada imagem com o tamanho mínimo exigido.",
    resolve: "Imagem leve demais podia ser recusada na hora de subir. A ferramenta aumenta o arquivo até o mínimo sem mudar o que aparece, e confere pixel por pixel antes de salvar.",
    passos: ["Escolher as pastas ou arrastar as imagens para a lista.", "Definir o tamanho mínimo (o padrão é 200 KB) e o formato.", "O botão Engordar imagens gera as novas. As originais não são alteradas."],
    antes: ["pufe-rosa_1.jpg, 38 KB"], depois: ["pufe-rosa_1.jpg, 200 KB"],
    item: ["imagem", "imagens"], seg: 35,                 // abrir, exportar com outra qualidade e conferir o tamanho: cerca de 35 s
  },
  "Extraindo Fotos": {
    id: "extrair", peca: "mesa", frase: "Separa só as fotos dos códigos de uma lista.",
    resolve: "Achar as fotos de alguns códigos no meio de milhares era procurar uma por uma. Com a lista colada, sai um ZIP só com elas.",
    passos: ["Escolher de 1 a 4 pastas de fotos.", "Colar um SKU ou ID por linha. ABC123 traz todas as fotos dele; ABC123_01 traz só a primeira.", "Conferir a prévia e aprovar as linhas em dúvida.", "O botão Baixar ZIP entrega as fotos, e Copiar o que faltou devolve a lista do que não foi achado."],
    antes: ["4 pastas misturadas", "Lista: MES-0310, LUM-0077"], depois: ["Um ZIP só com as fotos desses dois códigos"],
    item: ["código", "códigos"], seg: 12,                 // buscar no Explorador: 3 decisões (4,1) + 3 cliques (3,6) + 8 teclas (2,2) + espera (2)
  },
  "Separando por Final": {
    id: "final", peca: "espelho", frase: "Pega todas as fotos que terminam com _01, _02…",
    resolve: "Às vezes só a foto principal de cada produto interessava. A ferramenta separa todas as que terminam com o final digitado.",
    passos: ["Escolher de 1 a 4 pastas de fotos.", "Digitar o final do nome, como _01. Vários finais vão separados por vírgula.", "A prévia mostra quantas fotos cada final achou.", "O botão Separar fotos copia para uma pasta ou gera um ZIP."],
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
