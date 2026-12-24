# WESTSUP web

Versão em site do WESTSUP (central de ferramentas de cadastro de produtos), reescrita em
JavaScript puro a partir do WESTSUP em Python (`TESTE WESTSUP ALPHA_1.21.py`).

- **Sem servidor e sem instalação:** é um site estático. Todo o processamento (textos, fotos,
  planilhas) acontece no navegador de quem usa; nenhum arquivo é enviado para lugar nenhum.
- **Abre rápido:** cada módulo só é baixado quando é aberto (import dinâmico).
- **Mesmo resultado do Python:** a lógica de cada aba é uma tradução linha a linha da original, e
  os testes de paridade conferem que o JS dá exatamente a mesma saída que o Python.

## Estrutura

```
index.html, css/tema.css     casca do site (menu lateral, Início, guias) no tema "ônix e safira"
js/app.js, js/registro.js    janela principal e lista de módulos
js/nucleo/                   regras compartilhadas (Excel, texto, compatibilidade com o Python)
js/ui/                       componentes de tela (caixa estilo Excel, diálogos, sub-abas)
js/abas/abaNN/logica.js      regras da aba (tradução fiel do logica.py)
js/abas/abaNN/tela.js        tela da aba (equivalente ao interface.py)
testes/paridade/             compara JS x Python com as mesmas entradas
ferramentas/secoes.py        separa o .py único nas seções originais
```

## Teste de paridade

Precisa de Python 3 e Node 18+:

```
node testes/paridade/rodar.mjs "caminho/para/TESTE WESTSUP ALPHA_1.21.py" 3000
```

## Publicação (Cloudflare Pages)

Projeto do Pages ligado a este repositório, sem comando de build, pasta de saída `/`.
O ramo `main` é o site oficial; o ramo `dev` gera uma prévia.

## Publicação (GitHub Pages)

Versão pública (portfólio, sem login): https://guimaraesfilholuizeduardo-sudo.github.io/Westsup-web/ ,
publicada pelo workflow `.github/workflows/pages.yml` a cada push no `main` (só `index.html`, `robots.txt`,
`css/` e `js/`). No GitHub Pages não há o porteiro nem o `_headers`; a regra de conteúdo (CSP) vai também
numa meta tag do `index.html`.

## Situação dos módulos

| Módulo | Situação |
|---|---|
| 01 Concat de Tamanhos | pronto |
| 02 Concat de Descrições | pronto |
| 03 Limpar Espaços | pronto |
| 04 Renomear Imagens | pronto (Chrome/Edge gravam direto na pasta; outros navegadores baixam ZIP) |
| 05 Configurador de Descrição | pronto (base guardada no navegador; importa/exporta o base_informacoes.json do programa) |
| 08 Contabilizador + Diário de bordo | pronto (lançamentos e diário guardados no navegador; importa/exporta contabilizador.json e diario_de_bordo.json; exporta Excel) |
| 09 Engordando Imagens | pronto (enchimento idêntico byte a byte ao programa; conversões de formato com pixels iguais aos do Pillow; grava na pasta ou baixa ZIP) |
| 07 Renomear para Subir | pronto (motor de ligação de nomes idêntico ao programa; renomeia no lugar ou copia para "Salvar em", com desfazer) |
| 06 Fotos e Vistas | pronta: Conferência automática, Vitrine (miniaturas e análise de cores idênticas ao programa, Excel com fotos) e Renomeando vistas (regras idênticas; renomeia na pasta ou copia para 1 ou 2 destinos, com desfazer e relatório) e Separando vistas (copia ou move para os destinos A/B com o mesmo nome, com desfazer), Ajustando Stills e Ajustando vistas (JPG prontos idênticos byte a byte ao programa; pasta ou ZIP; ajuste fino), com a opção "Deixar o fundo da foto branco" do Stills (motor preciso: as funções do OpenCV e as contas do numpy refeitas em JS, seleção e foto pronta idênticas ao programa). e o editor "Conferir fundo branco" (varinha, pincel, laço e contornar o produto idênticos ao programa; zoom, vistas Original/Seleção/Resultado, desfazer, refazer a seleção automática, aprovar e navegar entre as fotos) |
| 10 Extraindo Fotos | pronto (acha as fotos dos SKUs/IDs nas pastas e entrega num ZIP; sem limite de 4 GB) |
| 11 Separando por Final | pronto (todas as fotos com os finais _01, _02…: copia para uma pasta e/ou baixa ZIP) |
| 06 · Bússola de SKUs (1.21) | pronta: organiza as linhas do Renomeando vistas pela lista de SKUs colada |

## Teste no navegador

`testes/navegador/*.mjs` abrem o site num Chrome automático (Playwright) e conferem as telas:

```
PW="$(npm root -g)/playwright" node testes/navegador/aba04.mjs
```

### Aba 06 (Fotos e Vistas)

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

- `functions/_middleware.js` (Cloudflare Pages Functions): confere o login do Cloudflare Access (JWT RS256: assinatura,
  aud, iss, validade) em todo pedido, esconde `testes/`, `ferramentas/` e `functions/`, e responde `/api/eu`
  (e-mail logado e se é administrador). Variáveis no Pages: `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, `ADMIN_EMAILS`.
  Sem as duas primeiras, o site abre sem conferir (só durante a configuração).
- `_headers`: CSP rígida (só arquivos do próprio site), HSTS, X-Frame-Options, Permissions-Policy, COOP/CORP, noindex.
  Os testes de tela rodam com essas mesmas regras (comum.mjs) e falham se o navegador bloquear algo.
- `robots.txt`: nada é indexado. Sem dependências externas (nenhum CDN, nenhum pacote npm no site).
