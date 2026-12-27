<h1 align="center">WESTSUP: Plataforma de Automação</h1>

<p align="center"><b>Ferramentas criadas para agilizar o cadastro de produtos.</b><br>
Medidas, descrições, planilhas e fotos que antes eram tratadas à mão, item por item.</p>

<p align="center">
  <a href="https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/"><img src="docs/imagens/botao-site.png" height="46" alt="Ver o site"></a>
  &nbsp;
  <a href="https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html"><img src="docs/imagens/botao-programa.png" height="46" alt="Ver a demonstração"></a>
</p>

<p align="center">
  <a href="https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/"><img src="docs/imagens/inicio.webp" width="960" alt="Começo do site: uma descrição com os erros marcados em amarelo, ao lado da versão corrigida, e o tempo de fazer 150 à mão"></a>
</p>

## O que é

O WESTSUP nasceu na rotina de cadastro da Westwing. Para um produto entrar no site, era preciso juntar medidas, arrumar a descrição,
dar nome a cada foto, conferir a cor e deixar o fundo branco. Feito à mão, item por item, isso atrasava tudo o que vinha depois.

Fui resolvendo um ponto de cada vez, no meio do próprio trabalho: cada atraso virou uma ferramenta, até virar um programa só.
Ele foi criado em Python, com apoio de inteligência artificial no desenvolvimento, e depois foi reescrito em JavaScript para rodar no navegador.

É um projeto independente. As ferramentas seguem as regras e os formatos usados ali; em outra empresa, o processo de
cadastro pode ser bem diferente.

Nas ferramentas que recebem colunas do Excel ou geram uma planilha, o exemplo traz os arquivos, que abrem no próprio site ou podem ser baixados.

O código está aberto para leitura, e cada ferramenta tem um exemplo pronto no
[site](https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/). Os produtos, códigos e textos dos exemplos são fictícios.
As fotos são reais, do acervo em domínio público do Cooper Hewitt, Smithsonian Design Museum ([origem de cada uma](midia/exemplos/FONTES.md)).

## Três ferramentas em destaque

### Fotos e Vistas

As fotos chegavam com fundo colorido, em tamanhos diferentes e com o produto fora do centro. A ferramenta recorta o produto, deixa o fundo
branco, centraliza, põe todas em 928 × 1152 px e confere a cor com a da planilha. Quando a cor não bate, ela avisa.

<a href="https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html#fotos"><img src="docs/imagens/exemplo-fotos.webp" alt="Exemplo de Fotos e Vistas: fotos com fundo cinza ao lado das fotos prontas com fundo branco"></a>

Quando o recorte automático deixa um pedaço do fundo, um editor manual resolve: dá para apagar com pincel, varinha ou laço e trazer de volta
o que foi apagado demais.

<a href="https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html#fotos"><img src="docs/imagens/editor-manual.webp" alt="Editor manual de fundo: o pincel apaga o pedaço que o recorte automático deixou ao lado de uma cômoda"></a>

### Concat de Descrições

Toda descrição precisava sair no mesmo formato. Eram textos de até 300 caracteres, e cada um chegava de um jeito. O padrão do site:

- Uma informação por tópico, com traço na frente e letra maiúscula.
- Cada tópico termina com ponto e vírgula e `<br>`, o código que pula a linha.
- O último tópico termina com ponto final.
- Nada de emojis, marcadores diferentes ou espaços sobrando.

As descrições entram pelo Excel: a planilha é anexada, a ferramenta acha a coluna e ajusta todas, e o mesmo arquivo volta com a coluna
**Descrição pronta** no fim. O resto da planilha não muda.

<a href="https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html#descricoes"><img src="docs/imagens/exemplo-descricoes.webp" alt="Exemplo de Concat de Descrições: texto original com erros marcados, texto corrigido e lista do que mudou"></a>

### Renomear para Subir

Para subir as fotos, o nome precisava ter o ID do produto. A ferramenta acha a referência dentro do nome que o fornecedor deu e faz a troca.
O que gera dúvida espera aprovação, e dá para desfazer.

<a href="https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html#subir"><img src="docs/imagens/exemplo-subir.webp" alt="Exemplo de Renomear para Subir: nome do fornecedor ao lado do nome com o ID do produto"></a>

### Quanto tempo cada tarefa leva

| Tarefa do exemplo | À mão (estimativa) | Com a ferramenta |
|---|---:|---:|
| Ajustar 12 fotos: fundo, centro, tamanho e cor | 24 min | 22 s |
| Corrigir 150 descrições de até 300 caracteres | 1 h 40 min | menos de 0,1 s |
| Trocar o nome de 92 fotos pelo ID do produto | 12 min | menos de 0,1 s |

O tempo à mão é uma estimativa. O da ferramenta foi medido ao gerar as imagens desta página e muda conforme o computador.

## As outras oito

| | O que faz | |
|:---:|---|---|
| <img src="midia/pecas/estante.webp" width="72" alt=""> | **Concat de Tamanhos**<br>Transforma colunas de medidas no texto pronto para o site. | [ver exemplo](https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html#tamanhos) |
| <img src="midia/pecas/vaso.webp" width="72" alt=""> | **Limpar Espaços**<br>Tira espaços e caracteres invisíveis das células. | [ver exemplo](https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html#espacos) |
| <img src="midia/pecas/luminaria.webp" width="72" alt=""> | **Configurador de Descrição**<br>Monta títulos curtos a partir de descrições longas. | [ver exemplo](https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html#titulos) |
| <img src="midia/pecas/cadeira.webp" width="72" alt=""> | **Renomear Imagens**<br>Troca o nome de centenas de fotos usando duas colunas. | [ver exemplo](https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html#renomear) |
| <img src="midia/pecas/pufe.webp" width="72" alt=""> | **Engordando Imagens**<br>Deixa cada imagem com o tamanho mínimo exigido. | [ver exemplo](https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html#engordar) |
| <img src="midia/pecas/mesa.webp" width="72" alt=""> | **Extraindo Fotos**<br>Separa só as fotos dos códigos de uma lista. | [ver exemplo](https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html#extrair) |
| <img src="midia/pecas/espelho.webp" width="72" alt=""> | **Separando por Final**<br>Pega todas as fotos que terminam com _01, _02… | [ver exemplo](https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html#final) |
| <img src="midia/pecas/comoda.webp" width="72" alt=""> | **Contabilizador**<br>Soma fichas e SKUs por dia, semana e categoria. | [ver exemplo](https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html#contas) |

<a href="https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html"><img src="docs/imagens/programa.webp" alt="Tela inicial do programa, com o menu das onze ferramentas"></a>

## Como foi feito

- **Tudo roda no navegador.** Textos, planilhas e fotos são processados no próprio computador. Nada é enviado para um servidor.
- **Mesmo resultado do programa original.** As regras foram reescritas de Python para JavaScript e comparadas com a versão original em testes automáticos.
- **JavaScript puro.** Sem framework e sem etapa de build. Leitura e gravação de Excel, ZIP e JPG e o tratamento das fotos foram escritos no próprio projeto.
- **3D feito em código.** Os móveis que aparecem no site são modelados em JavaScript com [three.js](https://threejs.org/) e animados com [GSAP](https://gsap.com/).

A demonstração funciona melhor no Chrome e no Edge do computador, que conseguem gravar direto na pasta escolhida. Nos outros
navegadores, quase todas as ferramentas de fotos entregam um ZIP; só a Renomear para Subir precisa de um dos dois.

## Por dentro do repositório

| Onde | O que tem |
|---|---|
| [`index.html`](index.html) e [`js/apresentacao/`](js/apresentacao) | A página inicial |
| [`programa.html`](programa.html) e [`js/abas/`](js/abas) | O programa, uma pasta por ferramenta |
| [`js/nucleo/`](js/nucleo) | O motor: Excel, ZIP, JPG, cores e fundo branco |
| [`js/exemplos/`](js/exemplos) | Os exemplos prontos, com dados fictícios |
| [`testes/`](testes) | Comparação com o Python e testes de tela |
| [`docs/DESENVOLVIMENTO.md`](docs/DESENVOLVIMENTO.md) | Estrutura completa, como testar e como publicar |

## Também fiz o Easy SKU

Antes do WESTSUP eu desenvolvi o Easy SKU para a Telhanorte e usava no meu trabalho lá. Ele conta os SKUs
cadastrados no dia, na semana e no mês, prevê como a semana deve fechar e corrige as descrições que chegavam fora do padrão, no mínimo 50 por planilha.
Com ele foram gerenciados e cadastrados mais de 7.000 SKUs.

<img src="docs/imagens/easy-sku.webp" alt="Painel do Easy SKU com dados inventados: SKUs de hoje, da semana e do mês, a previsão da semana e um gráfico por semana">

Os números da imagem são de um exemplo fictício.

Os dois programas estão juntos no meu [Portfólio de Automações e Ferramentas](https://guimaraesfilholuizeduardo-sudo.github.io/portfolio/), onde o Easy SKU também abre funcionando.

---

<p align="center">Criado por <b>Luiz Eduardo Guimarães Filho</b><br>
<a href="https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/">Site</a> · <a href="https://www.linkedin.com/in/luiz-eduardo-guimaraes-filho-a8502330a">LinkedIn</a> · <a href="mailto:guimaraesfilholuizeduardo@gmail.com">guimaraesfilholuizeduardo@gmail.com</a></p>
