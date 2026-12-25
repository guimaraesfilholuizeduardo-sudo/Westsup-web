# Como o WESTSUP funciona por dentro

Notas técnicas do projeto: estrutura, testes e publicação. Para conhecer o programa, comece pelo [README](../README.md).

O site é estático, em JavaScript puro (módulos ES), sem etapa de build. A lógica de cada aba é uma tradução da versão
em Python (`TESTE WESTSUP ALPHA_1.21.py`, que não está neste repositório), e os testes de paridade comparam as saídas das duas.

## Estrutura

```
index.html                   página inicial: antes e depois das descrições, três destaques, lista das outras ferramentas, como foi feito e contato
css/base.css                 cores, letra (Host Grotesk) e cortina comuns às duas páginas
css/apresentacao.css         visual da apresentação
js/apresentacao/             antes e depois do começo, cena 3D (móveis feitos em código), rolagem e passagem animada para o programa
js/guia.js                   o que cada ferramenta faz, como usar e o TEMPO NA MÃO estimado (campo "seg")
programa.html, css/tema.css  o programa (menu lateral, Início, guias)
js/app.js, js/registro.js    janela principal e lista de módulos
js/exemplos/                 exemplos prontos de cada aba: dados fictícios, ferramenta de verdade, tempo medido
js/vendor/                   three.js e GSAP guardados no próprio site (licenças no começo dos arquivos)
midia/                       retratos dos móveis (feitos por testes/navegador/catalogo.html) e, em exemplos/, fotos reais em domínio público (origem em FONTES.md; lista em js/exemplos/acervo.js)
js/nucleo/                   regras compartilhadas (Excel, texto, compatibilidade com o Python)
js/ui/                       componentes de tela (caixa estilo Excel, planilha na tela, diálogos, sub-abas)
js/abas/abaNN/logica.js      regras da aba (tradução fiel do logica.py)
js/abas/abaNN/tela.js        tela da aba (equivalente ao interface.py)
docs/                        esta página e as imagens do README (não vão para o site)
testes/paridade/             compara JS x Python com as mesmas entradas
ferramentas/secoes.py        separa o .py único nas seções originais
```

## Teste de paridade

Precisa de Python 3 e Node 18+:

```
node testes/paridade/rodar.mjs "caminho/para/TESTE WESTSUP ALPHA_1.21.py" 3000
```

## Publicação (GitHub Pages)

Endereço: https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/ (com W maiúsculo; com minúsculo dá 404).
O workflow `.github/workflows/pages.yml` publica a cada push no `main`, sem build: só `index.html`, `programa.html`,
`robots.txt`, `css/`, `js/` e `midia/`. O site é público, sem login. O que cada pessoa salva (base, lançamentos, diário) fica só no
navegador dela.

## Situação dos módulos

| Módulo | Situação |
|---|---|
| 01 Concat de Tamanhos | pronto |
| 02 Concat de Descrições | pronto; a subaba "Planilha do Excel" só existe no site: lê .xlsx, .xlsm e .csv e devolve o mesmo arquivo com a coluna "Descrição pronta" (`js/nucleo/ler_xlsx.js`) |
| 03 Limpar Espaços | pronto |
| 04 Renomear Imagens | pronto (Chrome/Edge gravam direto na pasta; outros navegadores baixam ZIP) |
| 05 Configurador de Descrição | pronto (base guardada no navegador; importa/exporta o base_informacoes.json do programa) |
| 08 Contabilizador + Diário de bordo | pronto (lançamentos e diário guardados no navegador; importa/exporta contabilizador.json e diario_de_bordo.json; exporta Excel) |
| 09 Engordando Imagens | pronto (enchimento idêntico byte a byte ao programa; conversões de formato com pixels iguais aos do Pillow; grava na pasta ou baixa ZIP) |
| 07 Renomear para Subir | pronto (motor de ligação de nomes idêntico ao programa; renomeia no lugar ou copia para "Salvar em", com desfazer) |
| 06 Fotos e Vistas | pronta: Conferência automática, Vitrine (miniaturas e análise de cores idênticas ao programa, Excel com fotos) e Renomeando vistas (regras idênticas; renomeia na pasta ou copia para 1 ou 2 destinos, com desfazer e relatório) e Separando vistas (copia ou move para os destinos A/B com o mesmo nome, com desfazer), Ajustando Stills e Ajustando vistas (JPG prontos idênticos byte a byte ao programa; pasta ou ZIP; ajuste fino), com a opção "Deixar o fundo da foto branco" do Stills (motor preciso: as funções do OpenCV e as contas do numpy refeitas em JS, seleção e foto pronta idênticas ao programa) e o editor "Conferir fundo branco" (varinha, pincel, laço e contornar o produto idênticos ao programa; zoom, vistas Original/Seleção/Resultado, desfazer, refazer a seleção automática, aprovar e navegar entre as fotos) |
| 10 Extraindo Fotos | pronto (acha as fotos dos SKUs/IDs nas pastas e entrega num ZIP; sem limite de 4 GB) |
| 11 Separando por Final | pronto (todas as fotos com os finais _01, _02…: copia para uma pasta e/ou baixa ZIP) |
| 06 · Bússola de SKUs (1.21) | pronta: organiza as linhas do Renomeando vistas pela lista de SKUs colada |

## Teste no navegador

`testes/navegador/*.mjs` abrem o site num Chrome automático (Playwright) e conferem as telas:

```
PW="$(npm root -g)/playwright" node testes/navegador/aba04.mjs
```

### Apresentação e exemplos

```
PW=... node testes/navegador/apresentacao.mjs [pasta]     # vários tamanhos de tela, passagem, voltar, sem animação, sem WebGL
PW=... node testes/navegador/exemplos.mjs [pasta] [cel]   # roda o exemplo pronto das 11 ferramentas (SO=fotos,contas limita)
PW=... node testes/navegador/editor_demo.mjs             # a demonstração do editor manual, com o mouse mexendo, clicando e saindo da janela
PW=... node testes/navegador/recorte_fotos.mjs           # o recorte em fotos reais: fundo por dentro do móvel sai, produto fica
```

### Excel

```
python3 testes/navegador/aba02_excel_gerar.py /tmp/x2 && PW=... node testes/navegador/aba02_excel.mjs /tmp/x2 && python3 testes/navegador/aba02_excel_gerar.py --conferir /tmp/x2   # descrições pelo Excel (precisa do LibreOffice)
PW=... node testes/navegador/exemplos_excel.mjs /tmp/ee && python3 testes/navegador/exemplos_excel_conferir.py /tmp/ee   # planilhas dos exemplos (SO=contas,fotos limita)
```

### Aba 06 (Fotos e Vistas)

Com "Limpar vãos" ligado, o site recorta mais do que o programa em Python: tira também o fundo que aparece por dentro do
móvel (`_vaos_lisos` e `_aparar_fundo` em `fundo_preciso.js`). Os testes de paridade desligam essa parte com
`ALEM_DO_PYTHON.vaos = false`. Limites: sombra forte no chão, entre as pernas, e foto sem fundo em volta do produto.

```
python3 testes/paridade/aba06_jpeg_python.py /tmp/jt && node testes/paridade/aba06_jpeg.mjs /tmp/jt
python3 testes/paridade/aba06_cores_python.py "<WESTSUP.py>" /tmp/jc && node testes/paridade/aba06_cores.mjs /tmp/jc
python3 -I testes/paridade/aba06_vistas_python.py "<WESTSUP.py>" /tmp/jv && node testes/paridade/aba06_vistas.mjs /tmp/jv
PW=... node testes/navegador/aba06_renomeando.mjs
PW=... node testes/navegador/aba06_separando.mjs
python3 -I testes/paridade/jpeg_encoder_python.py /tmp/je && node testes/paridade/jpeg_encoder.mjs /tmp/je   (gravador de JPG)
python3 -I testes/paridade/aba06_enquadrar_python.py "<WESTSUP.py>" /tmp/enq && node testes/paridade/aba06_enquadrar.mjs /tmp/enq && python3 -I testes/paridade/aba06_enquadrar_python.py --conferir /tmp/enq
python3 -I testes/paridade/aba06_ajustar_vistas_python.py "<WESTSUP.py>" /tmp/av && node testes/paridade/aba06_ajustar_vistas.mjs /tmp/av
PW=... node testes/navegador/aba06_ajustando.mjs "<WESTSUP.py>"   (Ajustando Stills e vistas na tela, com fundo branco e o editor: o Python refaz as correções e as fotos prontas são comparadas)
python3 testes/paridade/cv_python.py /tmp/cvp && node testes/paridade/cv.mjs /tmp/cvp   (funções do OpenCV: js/nucleo/cv.js)
python3 -I testes/paridade/aba06_fundo_python.py "<WESTSUP.py>" /tmp/fb 12 && node testes/paridade/aba06_fundo.mjs /tmp/fb   (motor preciso)
python3 -I testes/paridade/aba06_fundo_quadro_python.py "<WESTSUP.py>" /tmp/fq 8 && node testes/paridade/aba06_fundo_quadro.mjs /tmp/fq   (do arquivo à foto pronta)
python3 -I testes/paridade/aba06_editor_python.py "<WESTSUP.py>" /tmp/ped 8 && node testes/paridade/aba06_editor.mjs /tmp/ped   (desenho do Pillow, varinha e contornar do editor)
PW=... node testes/navegador/modulos.mjs   (todos os .js abrem no Chrome)
python3 testes/navegador/aba06_gerar.py "<WESTSUP.py>" /tmp/t06 && PW=... node testes/navegador/aba06.mjs /tmp/t06
```

### Paridade da aba 07

```
node testes/paridade/aba07.mjs "<WESTSUP.py>" 2000      # SEMENTE=n muda os casos
PW="$(npm root -g)/playwright" node testes/navegador/aba07.mjs
```

### Abas 10, 11, Bússola de SKUs e ZIP grande

```
node testes/paridade/aba10_11.mjs "<WESTSUP.py>" 1500   # SEMENTE=n muda os casos
node testes/paridade/zip.mjs /tmp                         # ZIP com 70 mil arquivos e com mais de 4 GB
PW=... node testes/navegador/aba10_11.mjs
```

### Aba 08 (Contabilizador e diário de bordo)

```
PW=... node testes/navegador/aba08.mjs
PW=... node testes/navegador/aba08_diario.mjs             # estilo ao digitar, desfazer/refazer, Tab, selo do menu
```

### Paridade da aba 09 (imagens)

```
node testes/paridade/aba09.mjs "<WESTSUP.py>"            # cabeçalhos, enchimento, textos (gera o acervo com o Pillow)
PW="$(npm root -g)/playwright" node testes/navegador/aba09_conversao.mjs <acervo> /tmp/saida09
python3 -I testes/paridade/aba09_pixels.py "<WESTSUP.py>" <acervo> /tmp/saida09   # pixels das conversões
PW="$(npm root -g)/playwright" node testes/navegador/aba09.mjs <acervo>       # tela
```

## Segurança

- CSP rígida na meta tag do `index.html` e do `programa.html`: só arquivos do próprio site, sem estilo nem script embutido. Os testes
  de tela rodam com essa regra e falham se o navegador bloquear algo.
- Nada vem de outro endereço (nenhum CDN). As únicas bibliotecas são three.js e GSAP, só na apresentação, em `js/vendor/`.
