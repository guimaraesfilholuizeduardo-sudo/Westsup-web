<h1 align="center">WESTSUP</h1>

<p align="center"><b>Onze ferramentas que tiram do caminho o que atrasa o cadastro de móveis e decoração.</b><br>
Descrições, medidas, planilhas e fotos, direto no navegador.</p>

<p align="center">
  <a href="https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/"><img src="docs/imagens/botao-site.png" height="46" alt="Abrir o site"></a>
  &nbsp;
  <a href="https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html"><img src="docs/imagens/botao-programa.png" height="46" alt="Ir direto para o programa"></a>
</p>

<p align="center">
  <a href="https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/"><img src="docs/imagens/passeio.gif" width="960" alt="Passeio pelo site: móveis em 3D se juntam numa pilha e cada um vira uma ferramenta do programa"></a>
</p>

## O que é

Para um produto entrar num site de móveis, alguém precisa juntar medidas, arrumar a descrição, dar nome a cada foto,
conferir a cor e deixar o fundo branco. Feito à mão, item por item, isso atrasa tudo o que vem depois.

O WESTSUP nasceu dentro dessa rotina, para resolver problemas reais da operação. Cada atraso virou uma ferramenta, uma
de cada vez, até tudo ficar no mesmo lugar. Começou como um programa em Python para computador e hoje é este site, que
abre sem instalar nada.

**Este repositório é a vitrine do projeto:** dá para ler o código, ver como foi feito e testar tudo no
[site](https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/). Todos os produtos, códigos e fotos que aparecem nos exemplos são fictícios.

## Veja funcionando

Cada ferramenta tem um exemplo pronto: você clica, ela roda de verdade na sua frente e mostra o que mudou.

**200 descrições bagunçadas, arrumadas de uma vez.** Os erros aparecem marcados de um lado e o texto pronto do outro.

<a href="https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html#descricoes"><img src="docs/imagens/exemplo-descricoes.webp" alt="Exemplo de Concat de Descrições: texto original com erros marcados, texto corrigido e lista do que mudou"></a>

**Fotos com fundo branco, produto no centro e cor conferida.** Quando a cor da foto não bate com a planilha, ela avisa.

<a href="https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html#fotos"><img src="docs/imagens/exemplo-fotos.webp" alt="Exemplo de Fotos e Vistas: fotos com fundo colorido ao lado das fotos prontas com fundo branco"></a>

| Tarefa do exemplo | Na mão (estimativa) | Com o WESTSUP |
|---|---:|---:|
| Arrumar 200 descrições | 1 h 30 min | menos de 0,1 s |
| Achar as fotos de 38 códigos entre 1.045 arquivos | 8 min | menos de 0,1 s |
| Ajustar 8 fotos: fundo, centro, tamanho e cor | 16 min | 24 s |

O tempo na mão é uma estimativa. O tempo do WESTSUP foi medido ao gerar as imagens desta página e muda conforme o computador; o site mede de novo no seu.

## As ferramentas

### Textos e planilhas

| | O que faz | |
|:---:|---|---|
| <img src="midia/pecas/estante.webp" width="72" alt=""> | **Concat de Tamanhos**<br>Transforma colunas de medidas no texto pronto para o site. | [ver exemplo](https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html#tamanhos) |
| <img src="midia/pecas/sofa.webp" width="72" alt=""> | **Concat de Descrições**<br>Arruma a descrição que veio de qualquer jeito. | [ver exemplo](https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html#descricoes) |
| <img src="midia/pecas/vaso.webp" width="72" alt=""> | **Limpar Espaços**<br>Tira espaços e caracteres invisíveis das células. | [ver exemplo](https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html#espacos) |
| <img src="midia/pecas/luminaria.webp" width="72" alt=""> | **Configurador de Descrição**<br>Monta títulos curtos a partir de descrições longas. | [ver exemplo](https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html#titulos) |

### Fotos

| | O que faz | |
|:---:|---|---|
| <img src="midia/pecas/poltrona.webp" width="72" alt=""> | **Fotos e Vistas**<br>Confere, organiza e ajusta as fotos dos produtos. | [ver exemplo](https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html#fotos) |
| <img src="midia/pecas/cadeira.webp" width="72" alt=""> | **Renomear Imagens**<br>Troca o nome de centenas de fotos usando duas colunas. | [ver exemplo](https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html#renomear) |
| <img src="midia/pecas/cogumelo.webp" width="72" alt=""> | **Renomear para Subir**<br>Troca a referência do fornecedor pelo ID do site. | [ver exemplo](https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html#subir) |
| <img src="midia/pecas/pufe.webp" width="72" alt=""> | **Engordando Imagens**<br>Deixa cada imagem com o tamanho mínimo exigido. | [ver exemplo](https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html#engordar) |
| <img src="midia/pecas/mesa.webp" width="72" alt=""> | **Extraindo Fotos**<br>Separa só as fotos dos códigos que você colar. | [ver exemplo](https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html#extrair) |
| <img src="midia/pecas/espelho.webp" width="72" alt=""> | **Separando por Final**<br>Pega todas as fotos que terminam com _01, _02… | [ver exemplo](https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html#final) |

### Acompanhamento

| | O que faz | |
|:---:|---|---|
| <img src="midia/pecas/comoda.webp" width="72" alt=""> | **Contabilizador**<br>Soma fichas e SKUs por dia, semana e categoria. | [ver exemplo](https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html#contas) |

<a href="https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/programa.html"><img src="docs/imagens/programa.webp" alt="Tela inicial do programa, com o menu das onze ferramentas"></a>

## Como foi feito

- **Seus arquivos ficam com você.** Textos, planilhas e fotos são processados no próprio navegador. Nada é enviado para um servidor.
- **Mesmo resultado do programa original.** As regras foram reescritas de Python para JavaScript e comparadas com a versão original em testes automáticos.
- **JavaScript puro.** Sem framework e sem etapa de build. Leitura e gravação de Excel, ZIP e JPG e o tratamento das fotos foram escritos no próprio projeto.
- **3D feito em código.** Os móveis da apresentação são modelados em JavaScript com [three.js](https://threejs.org/) e animados com [GSAP](https://gsap.com/).

Funciona melhor no Chrome e no Edge do computador, que conseguem gravar direto na pasta escolhida. Nos outros
navegadores, quase todas as ferramentas de fotos entregam um ZIP; só a Renomear para Subir precisa de um dos dois.

## Por dentro do repositório

| Onde | O que tem |
|---|---|
| [`index.html`](index.html) e [`js/apresentacao/`](js/apresentacao) | A apresentação, com a cena 3D |
| [`programa.html`](programa.html) e [`js/abas/`](js/abas) | O programa, uma pasta por ferramenta |
| [`js/nucleo/`](js/nucleo) | O motor: Excel, ZIP, JPG, cores e fundo branco |
| [`js/exemplos/`](js/exemplos) | Os exemplos prontos, com dados fictícios |
| [`testes/`](testes) | Comparação com o Python e testes de tela |
| [`docs/DESENVOLVIMENTO.md`](docs/DESENVOLVIMENTO.md) | Estrutura completa, como testar e como publicar |

---

<p align="center">Criado por <b>Luiz Guimarães</b> · <a href="https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/">guimaraesfilholuizeduardo-sudo.github.io/Westsup-web</a></p>
