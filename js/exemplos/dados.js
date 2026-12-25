// Os exemplos prontos de cada ferramenta. Códigos, nomes e textos são FICTÍCIOS; as fotos são reais, em domínio público (acervo.js).
// O resultado nunca é escrito à mão: cada exemplo chama a mesma função que a aba usa.
// Formato: {titulos, manchete, historia, acao, nota, linhas: [{antes}], rodar() -> [{depois, notas, tipo}], resumo(res), naFerramenta(tela),
// planilhas: {entrada, saida}} (ver planilhas.js; só nas ferramentas que recebem colunas do Excel ou geram um Excel)
import { el } from "../ui/dom.js";
import { modo1_concat, modo2_filter } from "../abas/aba01/logica.js";
import { sorteio, pintar, textosDeDescricao, pintarDescricao, arrumarDescricao } from "./descricoes.js";
import { limpar_espacos } from "../abas/aba03/logica.js";
import { montar_plano } from "../abas/aba04/logica.js";
import { configurar_descricoes, contar_palavras, assimilar_informacoes, buscar_informacoes } from "../abas/aba05/logica.js";
import { planejar_ids } from "../abas/aba07/logica.js";
import { somar, tabela_semana, resumo_semanas, resumo_categorias, ddmm, somarDias, DIAS_CURTOS, texto_semana } from "../abas/aba08/logica.js";
import { planejar_extracao } from "../abas/aba10/logica.js";
import { ler_finais, planejar_por_final } from "../abas/aba11/logica.js";
import { agrupar_vistas_pastas, planejar_renomeio, basename } from "../abas/aba06/logica_vistas.js";
import { abas_do_contabilizador } from "../abas/aba08/planilha.js";
import { concat_descricoes } from "../abas/aba02/logica.js";
import { abas_relatorio_vistas } from "../abas/aba06/logica_vistas.js";
import { folha, folhaDeDescricoes, arquivoDeDescricoes, ARQUIVO_DESCRICOES } from "./planilhas.js";
import { PRODUTOS, ORDENAR, SEPARAR } from "./acervo.js";
import { exemploFotos, exemploVistas, exemploConferencia, exemploVitrine, exemploEngordar } from "./fotos.js";

const MOVEIS = [
  ["Sofá", "SOF", ["Lina", "Duna", "Nuvem", "Praia"], [180, 260], [74, 92], [88, 110]],
  ["Poltrona", "POL", ["Concha", "Ninho", "Brisa"], [70, 92], [76, 104], [72, 90]],
  ["Cadeira", "CAD", ["Pétala", "Traço", "Lume"], [42, 58], [78, 96], [46, 60]],
  ["Mesa", "MES", ["Orla", "Círculo", "Vão"], [80, 240], [72, 78], [80, 110]],
  ["Luminária", "LUM", ["Arco", "Lua", "Farol"], [22, 45], [40, 175], [22, 45]],
  ["Estante", "EST", ["Trama", "Degrau"], [80, 180], [160, 220], [30, 42]],
  ["Cômoda", "COM", ["Vale", "Serra"], [90, 160], [80, 105], [42, 52]],
  ["Vaso", "VAS", ["Barro", "Gota"], [14, 30], [20, 52], [14, 30]],
  ["Espelho", "ESP", ["Sol", "Janela"], [50, 90], [60, 180], [3, 6]],
  ["Pufe", "PUF", ["Bolha", "Tambor"], [38, 60], [36, 46], [38, 60]],
];
const CORES = ["Vermelho", "Verde", "Amarelo", "Azul", "Lilás", "Terracota", "Natural", "Preto"];
const MATERIAIS = ["Madeira Maciça", "Metal", "Linho", "Veludo", "Bouclé", "Cerâmica", "Vidro", "Carvalho"];
const semAcento = (t) => t.normalize("NFD").replace(/\p{Mn}/gu, "");

const numeroDe = (t) => Number(t.replace(",", "."));
const preencher = (caixa, texto) => { caixa.value = texto; caixa.dispatchEvent(new Event("input", { bubbles: true })); };
const gerarNaTela = (raiz) => { raiz.querySelector(".btn.primario").click(); raiz.scrollIntoView({ block: "start" }); };

// ---------------- 01 medidas ----------------
function tamanhos() {
  const s = sorteio(11), colunas = [[], [], []], nomes = [];
  for (let i = 0; i < 200; i++) {
    const [nome, , linhas, l, a, p] = s.de(MOVEIS);
    nomes.push(`${nome} ${s.de(linhas)}`);
    [l, a, p].forEach((f, k) => { const v = s.int(...f); colunas[k].push(s.chance(.18) ? `${v},5` : String(v)); });
  }
  return {
    manchete: "200 produtos com as medidas soltas em 3 colunas",
    historia: "Cada produto precisava de um texto com largura, altura e profundidade no padrão do site. Na mão, era digitar tudo isso 200 vezes.",
    acao: "Juntar as medidas", titulos: ["Produto e colunas L, A, P", "Pronto para o site"],
    nota: "Produtos fictícios.",
    planilhas: {
      entrada: { arquivo: "medidas.xlsx", abas: [folha("Medidas", ["Produto", "Largura", "Altura", "Profundidade"], nomes.map((n, i) => [n, ...colunas.map((c) => numeroDe(c[i]))]), [24, 12, 12, 14])] },
      saida: { arquivo: "medidas_prontas.xlsx", abas() {
        const longas = modo1_concat(colunas, ["Largura", "Altura", "Profundidade"], "cm"), [curtas] = modo2_filter(longas, ["L", "A", "P"], "cm");
        return [folha("Medidas", ["Produto", "Largura", "Altura", "Profundidade", "Texto para o site", "Versão curta"], nomes.map((n, i) => [n, ...colunas.map((c) => numeroDe(c[i])), longas[i], curtas[i]]), [24, 12, 12, 14, 62, 32])];
      } },
    },
    linhas: nomes.map((n, i) => ({ antes: [el("b", {}, n), `\n${colunas.map((c) => c[i]).join("   |   ")}`] })),
    rodar() {
      const longas = modo1_concat(colunas, ["Largura", "Altura", "Profundidade"], "cm");
      const [curtas] = modo2_filter(longas, ["L", "A", "P"], "cm");
      return longas.map((t, i) => ({ depois: [t, el("br"), el("b", {}, curtas[i])], notas: ["3 colunas viraram 1", "nomes e unidade incluídos", "versão curta pronta"] }));
    },
    resumo: (r) => `${r.length} produtos com o texto longo e o curto prontos.`,
    naFerramenta(tela) {
      const c = tela.querySelectorAll(".conteudo-subaba")[0];
      const caixas = c.querySelectorAll("textarea");
      colunas.forEach((v, i) => preencher(caixas[i], v.join("\n")));
      gerarNaTela(c);
    },
  };
}

/** Modo 2: o texto longo vira o curto. */
function curtas() {
  const s = sorteio(13), colunas = [[], [], []];
  for (let i = 0; i < 200; i++) { const [, , , ...f] = s.de(MOVEIS); f.forEach((x, k) => colunas[k].push(String(s.int(...x)))); }
  const longas = modo1_concat(colunas, ["Largura", "Altura", "Profundidade"], "cm");
  return {
    manchete: "200 textos de medidas longos demais para o filtro",
    historia: "O campo do filtro só aceita a versão curta. Na mão, era ler cada texto, achar os três números e digitar tudo de novo.",
    acao: "Encurtar os 200", titulos: ["Texto do Modo 1", "Versão curta"],
    nota: "Medidas fictícias.",
    planilhas: {
      entrada: { arquivo: "textos_de_medidas.xlsx", abas: [folha("Medidas", ["Texto do Modo 1"], longas.map((t) => [t]), [66])] },
      saida: { arquivo: "medidas_curtas.xlsx", abas: () => [folha("Medidas", ["Texto do Modo 1", "Versão curta"], modo2_filter(longas, ["L", "A", "P"], "cm")[0].map((c, i) => [longas[i], c]), [66, 32])] },
    },
    linhas: longas.map((t) => ({ antes: t })),
    rodar: () => modo2_filter(longas, ["L", "A", "P"], "cm")[0].map((d, i) => ({ depois: d, notas: [`${longas[i].length - d.length} caracteres a menos`, "medidas iguais"] })),
    resumo: (r) => `${r.length} versões curtas prontas para colar.`,
    naFerramenta(tela) {
      tela.querySelectorAll(".subaba")[1].click();
      const c = tela.querySelectorAll(".conteudo-subaba")[1];
      preencher(c.querySelector("textarea"), longas.join("\n"));
      gerarNaTela(c);
    },
  };
}

// ---------------- 02 descrições ----------------
function descricoes() {
  const textos = textosDeDescricao();
  return {
    manchete: "150 descrições que teriam de ser arrumadas uma a uma",
    historia: "Chegaram com bolinhas, espaços sobrando, aspas diferentes e linhas quebradas. Cada uma tem até 300 caracteres e precisa sair no padrão do site: tópicos com traço na frente, ponto e vírgula e <br> no fim de cada um e ponto final no último.",
    acao: "Ajustar as 150", titulos: ["Como chegou", "Como saiu"],
    nota: "Textos fictícios. Na ferramenta, o Excel é anexado e volta com as descrições prontas numa coluna nova.",
    planilhas: { entrada: { arquivo: ARQUIVO_DESCRICOES, abas: [folhaDeDescricoes()] }, saida: { arquivo: "descricoes_prontas.xlsx", abas: () => [folhaDeDescricoes(textos.map((t) => arrumarDescricao(t).depois))] } },
    linhas: textos.map((t) => ({ antes: pintarDescricao(t) })),
    rodar: () => textos.map(arrumarDescricao),
    resumo: (r) => `${r.length} descrições ajustadas, com ${r.reduce((n, x) => n + x.notas.length, 0)} tipos de correção marcados ao lado.`,
    async naFerramenta(tela) {
      tela.querySelectorAll(".subaba")[1].click();
      tela.querySelector(".excel-desc").dispatchEvent(new CustomEvent("anexar", { detail: await arquivoDeDescricoes() }));
      tela.querySelector(".subabas").scrollIntoView({ block: "start" });
    },
    textos,
  };
}

/** Colar na tela: uma descrição só, igual para todas as variações, com a cor e o tamanho de cada uma na frente. */
function descricoes_tela() {
  const s = sorteio(31), descricao = textosDeDescricao()[4], cores = [], tamanhos = [];
  for (const cor of CORES) for (const t of ["2 lugares", "3 lugares", "4 lugares", "Módulo de canto", "Chaise"]) { cores.push(s.chance(.3) ? ` ${cor}  ` : cor); tamanhos.push(s.chance(.2) ? `${t} ` : t); }
  const rodarTudo = () => concat_descricoes(descricao, [cores, tamanhos]);
  const titulos = ["Cor", "Tamanho"], linhas = cores.map((c, i) => [c, tamanhos[i]]);
  return {
    manchete: `${cores.length} variações do mesmo sofá, com uma descrição só`,
    historia: "O texto é igual para todas, mas a cor e o tamanho mudam em cada linha. Na mão, era colar a descrição e completar uma por uma.",
    acao: `Montar as ${cores.length}`, titulos: ["Cor e tamanho", "Descrição da variação"],
    nota: "Produto fictício. Para uma descrição diferente em cada linha, vale a Planilha do Excel, na subaba ao lado.",
    planilhas: { entrada: { arquivo: "variacoes.xlsx", abas: [folha("Variações", titulos, linhas, [18, 18])] },
      saida: { arquivo: "variacoes_prontas.xlsx", abas: () => [folha("Variações", [...titulos, "Descrição pronta"], rodarTudo().map((t, i) => [...linhas[i], t]), [18, 18, 90], [2])] } },
    linhas: linhas.map(([c, t]) => ({ antes: [el("b", {}, c.trim()), `\n${t.trim()}`] })),
    rodar: () => rodarTudo().map((t, i) => ({ depois: t, notas: ["cor e tamanho na frente", ...(linhas[i].some((v) => v !== v.trim()) ? ["espaços a mais tirados"] : [])] })),
    resumo: (r) => `${r.length} descrições montadas, cada uma com a sua cor e o seu tamanho.`,
    naFerramenta(tela) {
      tela.querySelectorAll(".subaba")[0].click();
      const c = tela.querySelector(".conteudo-subaba"), caixas = c.querySelectorAll("textarea");
      preencher(caixas[0], descricao); preencher(caixas[1], cores.join("\n")); preencher(caixas[2], tamanhos.join("\n"));
      gerarNaTela(c);
    },
  };
}

// ---------------- 03 espaços ----------------
function espacos() {
  const s = sorteio(37), celulas = [];
  for (let i = 0; i < 300; i++) {
    const [nome, sigla, linhas] = s.de(MOVEIS);
    const t = s.chance(.5) ? `${sigla}-${s.int(1000, 9999)}` : `${nome} ${s.de(linhas)}`;
    const sobra = () => s.de(["", " ", "  ", "\u00a0", "\u200b", " \u00a0"]);
    celulas.push(s.chance(.25) ? t : sobra() + (s.chance(.25) ? t.replace(" ", "   ") : t) + sobra());
  }
  return {
    manchete: "300 células com espaços que ninguém vê",
    historia: "Um espaço no fim já faz o Excel dizer que o código não existe. Aqui eles aparecem pintados: na planilha, só dava para descobrir clicando célula por célula.",
    acao: "Limpar as 300", titulos: ["Célula original", "Célula limpa"],
    nota: "Símbolos usados aqui: ␣ espaço, ° espaço que não quebra, ¦ caractere invisível.",
    planilhas: { entrada: { arquivo: "celulas_com_espacos.xlsx", abas: [folha("Células", ["Célula original"], celulas.map((t) => [t]), [36])] },
      saida: { arquivo: "celulas_limpas.xlsx", abas: () => [folha("Células", ["Célula original", "Célula limpa"], limpar_espacos(celulas, true)[0].map((d, i) => [celulas[i], d]), [36, 36])] } },
    linhas: celulas.map((t) => ({ antes: pintar(t, /^[ \u00a0\u200b]+|[ \u00a0\u200b]+$| {2,}/gu) })),
    rodar() {
      const [saida] = limpar_espacos(celulas, true);
      return saida.map((d, i) => (d === celulas[i] ? { depois: d, notas: ["já estava certa"], tipo: "igual" }
        : { depois: d, notas: [`${celulas[i].length - d.length} caractere(s) a mais`] }));
    },
    resumo: (r) => `${r.filter((x) => x.tipo !== "igual").length} células corrigidas; as outras ${r.filter((x) => x.tipo === "igual").length} já estavam certas e ficaram iguais.`,
    naFerramenta(tela) {
      const juntar = tela.querySelector("input[type=checkbox]");
      juntar.checked = true;
      preencher(tela.querySelector("textarea"), celulas.join("\n"));
      gerarNaTela(tela);
    },
  };
}

// ---------------- nomes de fotos ----------------
function produtos(semente, qtd) {
  const s = sorteio(semente), lista = [], usados = new Set();
  while (lista.length < qtd) {
    const [nome, sigla, linhas] = s.de(MOVEIS), codigo = `${sigla}-${s.int(1000, 9999)}`;
    if (usados.has(codigo)) continue;
    usados.add(codigo);
    lista.push({ nome, linha: s.de(linhas), cor: s.de(CORES), codigo, fotos: s.int(3, 5) });
  }
  return { s, lista };
}
/** Os produtos que têm foto de verdade (acervo.js), numa ordem misturada, e cada foto com a sua miniatura. */
const comFoto = (semente) => { const s = sorteio(semente); return PRODUTOS.map(([codigo, nome, linha, cor, fotos]) => ({ codigo, nome, linha, cor, fotos, ordem: s.int(0, 9999) })).sort((a, b) => a.ordem - b.ordem); };
const mini = (arquivo) => el("img", { src: `midia/exemplos/mini/${arquivo.replace(".jpg", ".webp")}`, alt: "", loading: "lazy" });
const nomeComFoto = (arquivo, ...texto) => el("div.ex-nome", {}, mini(arquivo), el("span", {}, texto));
const fotosComNome = (lista) => el("div.ex-tira", {}, lista.map(([arquivo, nome]) => el("div", {}, mini(arquivo), el("span", {}, nome))));
const CREDITO = "Fotos do acervo do Cooper Hewitt, Smithsonian Design Museum (CC0).";
const semConteudoIgual = async (caminho) => caminho;   // as fotos do exemplo são só nomes: nenhuma é cópia de outra

function renomear() {
  const lista = comFoto(41);
  const arquivos = lista.flatMap((p) => Array.from({ length: p.fotos }, (_, k) => `${p.codigo}_${k + 1}.jpg`));
  const novos = lista.map((p, i) => `${semAcento(`${p.nome} ${p.linha} ${p.cor}`).toLowerCase().replace(/ /g, "-")}-${String(i + 1).padStart(2, "0")}`);
  return {
    manchete: `${arquivos.length} fotos com a referência do fornecedor`,
    historia: `São ${lista.length} produtos, com 1 a 6 fotos cada. Cada arquivo precisa do nome novo do produto sem perder o número da foto.`,
    acao: "Renomear todas", titulos: ["Nome atual", "Nome novo"],
    nota: `Na ferramenta, as fotos saem de uma pasta de verdade e as originais continuam lá. Nomes fictícios. ${CREDITO}`,
    planilhas: { entrada: { arquivo: "nomes_novos.xlsx", abas: [folha("Nomes", ["Referência atual", "Novo nome"], lista.map((p, i) => [p.codigo, novos[i]]), [20, 44])] } },
    linhas: arquivos.map((a) => ({ antes: nomeComFoto(a, a) })),
    rodar() {
      const plano = new Map(montar_plano(arquivos, lista.map((p) => p.codigo), novos)[0]);
      return arquivos.map((a) => ({ depois: plano.get(a), notas: ["nome trocado", `final ${a.match(/_\d+/)[0]} mantido`] }));
    },
    resumo: (r) => `${r.length} fotos com nome novo, na ordem certa.`,
  };
}

// ---------------- 05 títulos ----------------
function titulos() {
  const s = sorteio(53), textos = [];
  const extras = ["PARA SALA", "BIVOLT", "SEM MONTAGEM", "USO INTERNO", "COM PES EM MADEIRA", "LINHA NOVA", "CAIXA FECHADA", "ENTREGA DESMONTADO"];
  for (let i = 0; i < 200; i++) {
    const [nome, , linhas] = s.de(MOVEIS);
    textos.push([s.chance(.4) ? s.de(["NOVO", "LANCAMENTO", "PROMO"]) : "", nome, s.de(linhas), "em", s.de(MATERIAIS), s.de(CORES), s.de(extras), s.de(extras)].filter(Boolean).join(" ").toUpperCase());
  }
  // as palavras principais: os tipos de móvel que a própria ferramenta achou entre as mais repetidas
  const tipos = MOVEIS.map((m) => m[0].toUpperCase());
  const montar = () => configurar_descricoes(textos, contar_palavras(textos).map(([p]) => p).filter((p) => tipos.includes(p)), 3)[0];
  return {
    manchete: "200 descrições em maiúsculas, com o título perdido no meio",
    historia: "O título certo é o tipo do móvel mais as três palavras seguintes. Na mão, era ler cada linha, achar o começo, copiar e trocar as maiúsculas.",
    acao: "Montar os títulos", titulos: ["Descrição longa", "Título"],
    nota: "Produtos fictícios. Palavras marcadas: os 10 tipos de móvel. Palavras depois delas: 3.",
    planilhas: { entrada: { arquivo: "descricoes_longas.xlsx", abas: [folha("Títulos", ["Descrição longa"], textos.map((t) => [t]), [70])] },
      saida: { arquivo: "titulos_prontos.xlsx", abas: () => [folha("Títulos", ["Descrição longa", "Título"], montar().map((d, i) => [textos[i], d]), [70, 36])] } },
    linhas: textos.map((t) => ({ antes: t })),
    rodar() {
      const saida = montar();
      return saida.map((d, i) => ({ depois: d, notas: [`${textos[i].split(" ").length - d.split(" ").length} palavras a mais tiradas`, "maiúsculas acertadas"] }));
    },
    resumo: (r) => `${r.length} títulos prontos para colar na planilha.`,
    naFerramenta(tela) {
      const c = tela.querySelector(".conteudo-subaba");
      preencher(c.querySelector("textarea"), textos.join("\n"));
      const qtd = c.querySelector("select");
      qtd.value = "3";
      // a aba separa as palavras sozinha 0,4 s depois de receber o texto; então os tipos são marcados
      setTimeout(() => { for (const t of tipos) [...c.querySelectorAll(".chip")].find((b) => b.firstChild.data === t)?.click(); }, 600);
      c.scrollIntoView({ block: "start" });
    },
  };
}

/** Base de informações: aprende a cor de 120 produtos e preenche uma lista nova, fora de ordem. */
function base() {
  const s = sorteio(59), cores = new Map();
  while (cores.size < 120) { const [nome, , linhas] = s.de(MOVEIS); cores.set(`${nome} ${s.de(linhas)} ${s.de(MATERIAIS)} ${s.int(1, 9)}`, s.de(CORES)); }
  const ensino = [...cores.keys()];
  const lista = Array.from({ length: 150 }, () => { const d = s.de(ensino); return s.chance(.4) ? d.toUpperCase() : s.chance(.3) ? ` ${d} ` : d; });
  lista.splice(12, 0, "Mesa Que Ainda Não Está Na Base");
  function buscar() {
    const itens = new Map();
    assimilar_informacoes(itens, ensino, ensino.map((d) => cores.get(d)));
    return buscar_informacoes(itens, lista)[0];
  }
  return {
    manchete: "Uma lista nova com 151 produtos, sem a cor de nenhum",
    historia: "A base já aprendeu a cor de 120 produtos. A lista nova vem em outra ordem, com repetidos, maiúsculas e espaços sobrando. Na mão, era procurar um por um na planilha antiga.",
    acao: "Trazer as cores", titulos: ["Descrição na lista nova", "Cor que a base devolveu"],
    nota: "Produtos fictícios. O exemplo usa uma base separada, só dele.",
    planilhas: { entrada: { arquivo: "base_e_lista_nova.xlsx", abas: [folha("Lista nova", ["Descrição"], lista.map((t) => [t]), [48]), folha("Base já aprendida", ["Descrição", "Cor"], ensino.map((d) => [d, cores.get(d)]), [48, 16])] },
      saida: { arquivo: "lista_com_cores.xlsx", abas: () => [folha("Lista nova", ["Descrição", "Cor"], buscar().map((c, i) => [lista[i], c]), [48, 16])] } },
    linhas: lista.map((t) => ({ antes: t })),
    rodar() {
      const saida = buscar();
      return saida.map((d, i) => (d ? { depois: d, notas: ["achada na base", ...(cores.has(lista[i]) ? [] : ["mesmo escrita diferente"])] }
        : { depois: "Não está na base", notas: ["fica vazia e marcada em vermelho"], tipo: "duvida" }));
    },
    resumo: (r) => `${r.filter((x) => x.tipo !== "duvida").length} cores preenchidas e ${r.filter((x) => x.tipo === "duvida").length} produto novo avisado.`,
  };
}

// ---------------- 06 vistas (nomes) ----------------
const codigoDe = (arquivo) => arquivo.slice(0, -6);
const porProduto = (arquivos) => [...new Set(arquivos.map(codigoDe))].map((codigo) => ({ codigo, fotos: arquivos.filter((a) => codigoDe(a) === codigo) }));
function vistas_nomes() {
  // cada fornecedor escreve de um jeito: números pulados, (1), ou a palavra do ângulo no fim
  const jeitos = [(c, k) => `${c}_${k * 2 + 1}.jpg`, (c, k) => `${c} (${k + 1}).jpg`, (c, k) => `${c}_${k + 1} ${["Frente", "Lado", "Verso", "Detalhe"][k]}.jpg`];
  const lista = porProduto(ORDENAR).map((p, i) => ({ ...p, chegou: p.fotos.map((f, k) => [f, jeitos[i](p.codigo, k)]) }));
  const arquivos = lista.flatMap((p) => p.chegou.map(([, n]) => n)), fotoDe = new Map(lista.flatMap((p) => p.chegou.map(([f, n]) => [n, f])));
  return {
    quantidade: arquivos.length,
    manchete: `${arquivos.length} vistas com números pulados e nomes de todo jeito`,
    historia: `São ${lista.length} produtos. Um veio com _1, _3, _5, outro com (1) e outro com a palavra do ângulo no fim. O site espera código_1, código_2, código_3.`,
    acao: "Pôr em ordem", titulos: ["Como as fotos chegaram", "Como ficam"],
    nota: `Aqui vale a ordem do número; na ferramenta, a ordem pode ser mudada olhando as miniaturas. Nomes fictícios. ${CREDITO}`,
    planilhas: { saida: { arquivo: "relatorio_de_vistas.xlsx", abas: () => abas_relatorio_vistas(["fotos"], agrupar_vistas_pastas([{ caminho: "fotos", arquivos }]).map((g) => ({ ...g, ignoradas: new Set() })), () => "fotos") } },
    linhas: lista.map((p) => ({ antes: fotosComNome(p.chegou) })),
    rodar() {
      const grupos = agrupar_vistas_pastas([{ caminho: "fotos", arquivos }]);
      const { plano } = planejar_renomeio(grupos.map((g) => [g.ref, g.fotos]), new Map([["fotos", new Set(arquivos.map((a) => a.toLowerCase()))]]));
      const novo = new Map(plano), por = new Map(grupos.map((g) => [g.ref, g]));
      return lista.map((p) => {
        const { fotos } = por.get(p.codigo), trocadas = fotos.filter((f) => novo.has(f)).length;
        return { depois: fotosComNome(fotos.map((f) => [fotoDe.get(basename(f)), basename(novo.get(f) || f)])), notas: [`${fotos.length} fotos na ordem`, trocadas ? `${trocadas} ${trocadas === 1 ? "nome trocado" : "nomes trocados"}` : "nomes já certos"] };
      });
    },
    resumo: (r) => `${arquivos.length} fotos de ${r.length} produtos em sequência, sem número pulado.`,
  };
}
function vistas_separar() {
  const lista = porProduto(SEPARAR).map((p) => ({ codigo: p.codigo, fotos: p.fotos.map((f, k) => [f, `${p.codigo}_${k + 1}.jpg`]) }));
  const arquivos = lista.flatMap((p) => p.fotos.map(([, n]) => n)), fotoDe = new Map(lista.flatMap((p) => p.fotos.map(([f, n]) => [n, f])));
  return {
    quantidade: arquivos.length,
    manchete: `${arquivos.length} fotos para dividir em duas pastas`,
    historia: "A foto do produto inteiro vai para a pasta Principal e a de detalhe vai para a pasta Detalhes. Na mão, era selecionar com Ctrl, recortar, colar e torcer para não errar.",
    acao: "Dividir as fotos", titulos: ["Fotos do produto", "Para onde vão"],
    nota: `Na ferramenta, a escolha entre A e B é feita foto por foto, vendo a miniatura. Aqui a escolha já vem feita. Nomes fictícios. ${CREDITO}`,
    linhas: lista.map((p) => ({ antes: fotosComNome(p.fotos) })),
    rodar() {
      const por = new Map(agrupar_vistas_pastas([{ caminho: "fotos", arquivos }]).map((g) => [g.ref, g.fotos.map(basename)]));
      return lista.map((p) => { const [a, ...b] = por.get(p.codigo); return { depois: [nomeComFoto(fotoDe.get(a), el("b", {}, "A, Principal"), `\n${a}`), b.map((n) => nomeComFoto(fotoDe.get(n), el("b", {}, "B, Detalhes"), `\n${n}`))].flat(), notas: ["1 para A", `${b.length} para B`, "nomes mantidos"] }; });
    },
    resumo: (r) => `${r.length} fotos na pasta A e ${arquivos.length - r.length} na pasta B, com os mesmos nomes.`,
  };
}

// ---------------- 07 referência -> ID ----------------
function subir() {
  const s = sorteio(67), lista = comFoto(68);
  const fotos = [], ids = [], fotoDe = new Map();
  lista.forEach((p, i) => {
    ids.push(String(540021 + i * 7));
    const jeito = s.int(0, 2);
    for (let k = 1; k <= p.fotos; k++) {
      const nome = jeito === 0 ? `${p.codigo} (${k}).jpg` : jeito === 1 ? `${p.codigo}_${k}.jpg` : `foto ${p.codigo} ${semAcento(p.linha)}_${k}.jpg`;
      fotos.push([`fotos/${nome}`, 0, 1000 + fotos.length]);
      fotoDe.set(`fotos/${nome}`, `${p.codigo}_${k}.jpg`);
    }
  });
  return {
    manchete: `${fotos.length} fotos com a referência, e o site só aceita o ID`,
    historia: "Cada fornecedor escreve o nome de um jeito: com (1), com _1 ou com texto antes. A ferramenta acha a referência no meio do nome e põe o ID do produto.",
    acao: "Trocar pelos IDs", titulos: ["Nome do fornecedor", "Nome com o ID"],
    nota: `Casos em dúvida nunca passam sozinhos: na ferramenta, eles esperam aprovação. Referências e IDs fictícios. ${CREDITO}`,
    planilhas: { entrada: { arquivo: "referencias_e_ids.xlsx", abas: [folha("IDs", ["Referência", "ID no site"], lista.map((p, i) => [p.codigo, ids[i]]), [20, 16])] } },
    linhas: fotos.map(([c]) => ({ antes: nomeComFoto(fotoDe.get(c), c.slice(6)) })),
    async rodar() {
      const { linhas } = await planejar_ids(fotos, lista.map((p) => p.codigo), ids, new Set(), semConteudoIgual);
      const novo = new Map();
      for (const l of linhas) for (const [c, n] of l.fotos) novo.set(c, { n, ok: l.ok, ref: l.ref });
      return fotos.map(([c]) => {
        const a = novo.get(c);
        if (!a) return { depois: "Sem ligação segura", notas: ["ficou de fora, para conferir"], tipo: "duvida" };
        return { depois: a.n, notas: a.ok ? [`${a.ref} virou ID`, "numeração em ordem"] : ["em dúvida: pede aprovação"], tipo: a.ok ? "feita" : "duvida" };
      });
    },
    resumo: (r) => { const d = r.filter((x) => x.tipo === "duvida").length; return `${r.length - d} fotos prontas para subir${d ? ` e ${d} separadas para você conferir` : ""}.`; },
  };
}

// ---------------- 08 contas ----------------
function lancamentosDeExemplo() {
  const s = sorteio(71), lanc = [], inicio = "2026-08-03";   // uma segunda-feira
  const cats = ["Sofás", "Mesas", "Cadeiras", "Luminárias", "Decoração"];
  for (let sem = 0; sem < 12; sem++) for (let d = 0; d < 5; d++) {
    for (let k = s.int(1, 3); k > 0; k--) lanc.push({ data: somarDias(inicio, sem * 7 + d), ficha: `F-${1000 + lanc.length}`, categoria: s.de(cats), skus: s.int(4, 48) });
  }
  return { lanc, inicio, cats, semanas: Array.from({ length: 12 }, (_, i) => somarDias(inicio, i * 7)) };
}
const umaCasa = (n) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const NOTA_CONTAS = "Fichas e números fictícios. Eles não entram nos lançamentos salvos.";
/** O mesmo Excel de "Exportar Excel": lançamentos, semana por dia, semanas e categorias. */
const planilhaDeContas = (lanc, inicio) => ({ saida: { arquivo: "contabilizador.xlsx", abas: () => abas_do_contabilizador(lanc, inicio, lanc, "Todos os lançamentos") } });
const escrito = (l) => `${ddmm(l.data)}  ${l.ficha}  ${l.categoria}: ${l.skus}`;

function contas_dias() {
  const { lanc, inicio, cats } = lancamentosDeExemplo(), semana = lanc.filter((l) => l.data < somarDias(inicio, 7));
  const linhas = cats.filter((c) => semana.some((l) => l.categoria === c));
  return {
    quantidade: semana.length,
    manchete: `Uma semana com ${semana.length} lançamentos misturados`,
    historia: "Quanto saiu de cada categoria em cada dia? Na mão, era filtrar a planilha categoria por categoria e somar.",
    acao: "Montar a semana", titulos: ["Lançamentos da categoria", "De segunda a sexta"], nota: NOTA_CONTAS, planilhas: planilhaDeContas(lanc, inicio),
    linhas: linhas.map((c) => ({ antes: [el("b", {}, c), `\n${semana.filter((l) => l.categoria === c).map(escrito).join("\n")}`] })),
    rodar() {
      const por = new Map(tabela_semana(semana, inicio)[1].map((l) => [l[0], l]));
      return linhas.map((c) => { const [, v, t] = por.get(c), maior = v.indexOf(Math.max(...v)); return { depois: [v.map((x, i) => `${DIAS_CURTOS[i]} ${x || "-"}`).join("   "), "\n", el("b", {}, `Total: ${t} SKUs`)], notas: [`dia mais forte: ${DIAS_CURTOS[maior]}`] }; });
    },
    resumo: () => `${texto_semana(inicio)}: ${somar(semana)[0]} SKUs divididos por categoria e por dia.`,
  };
}
function contas_semanas() {
  const { lanc, inicio, semanas } = lancamentosDeExemplo();
  return {
    quantidade: lanc.length,
    manchete: `12 semanas para comparar, com ${lanc.length} lançamentos`,
    historia: "Qual semana rendeu mais? Na mão, era somar cada uma, contar os dias trabalhados e dividir.",
    acao: "Comparar as semanas", titulos: ["Semana", "Total e média"], nota: NOTA_CONTAS, planilhas: planilhaDeContas(lanc, inicio),
    linhas: semanas.map((seg) => ({ antes: [el("b", {}, texto_semana(seg)), `\n${lanc.filter((l) => l.data >= seg && l.data < somarDias(seg, 7)).map((l) => l.skus).join(" + ")}`] })),
    rodar() {
      const por = new Map(resumo_semanas(lanc).map((r) => [r[0], r])), maior = Math.max(...[...por.values()].map((r) => r[3]));
      return semanas.map((seg) => { const [, dias, fichas, skus] = por.get(seg); return { depois: [el("b", {}, `${skus} SKUs`), `\n${fichas} fichas em ${dias} dias`], notas: [`média de ${umaCasa(skus / dias)} por dia`, ...(skus === maior ? ["semana que mais rendeu"] : [])] }; });
    },
    resumo: () => `12 semanas somadas: ${somar(lanc)[0].toLocaleString("pt-BR")} SKUs no total.`,
  };
}
function contas_categorias() {
  const { lanc, inicio, cats } = lancamentosDeExemplo();
  return {
    quantidade: lanc.length,
    manchete: `${lanc.length} lançamentos, e a pergunta é onde o trabalho está`,
    historia: "Sofás ou decoração: o que ocupou mais tempo? Na mão, era separar por categoria, somar e calcular a porcentagem.",
    acao: "Somar por categoria", titulos: ["SKUs lançados na categoria", "Peso no total"], nota: NOTA_CONTAS, planilhas: planilhaDeContas(lanc, inicio),
    linhas: cats.map((c) => ({ antes: [el("b", {}, c), `\n${lanc.filter((l) => l.categoria === c).map((l) => l.skus).join(" + ")}`] })),
    rodar() {
      const r = resumo_categorias(lanc), por = new Map(r.map((x) => [x[0], x])), total = somar(lanc)[0];
      return cats.map((c) => { const [, fichas, skus] = por.get(c); return { depois: [el("b", {}, `${umaCasa((100 * skus) / total)}% do total`), `\n${skus.toLocaleString("pt-BR")} SKUs em ${fichas} fichas`], notas: [`${r.findIndex((x) => x[0] === c) + 1}º lugar`] }; });
    },
    resumo: () => { const [c, , k] = resumo_categorias(lanc)[0]; return `${c} foi a categoria com mais SKUs: ${k.toLocaleString("pt-BR")}.`; },
  };
}

function contas() {
  const { lanc, inicio, semanas } = lancamentosDeExemplo();
  const daSemana = (seg) => lanc.filter((l) => l.data >= seg && l.data < somarDias(seg, 7));
  return {
    quantidade: lanc.length,
    manchete: `${lanc.length} lançamentos soltos em 12 semanas de trabalho`,
    historia: "Quantos SKUs saíram em cada semana, em cada dia e em cada categoria? Na mão, era somar tudo de novo a cada pergunta.",
    acao: "Somar tudo", titulos: ["Lançamentos da semana", "Total pronto", "Detalhe"],
    nota: NOTA_CONTAS, planilhas: planilhaDeContas(lanc, inicio),
    linhas: semanas.map((seg) => ({ antes: daSemana(seg).map((l) => `${ddmm(l.data)}  ${l.ficha}  ${l.categoria}: ${l.skus}`).join("\n") })),
    rodar() {
      const resumo = new Map(resumo_semanas(lanc).map((r) => [r[0], r]));
      return semanas.map((seg) => {
        const [, dias, fichas, skus] = resumo.get(seg), [, porCat, totais] = tabela_semana(lanc, seg);
        return {
          depois: [el("b", {}, `${texto_semana(seg)}: ${skus} SKUs`), `\n${porCat.map(([c, , t]) => `${c}: ${t}`).join("\n")}`],
          notas: [`${fichas} fichas em ${dias} dias`, `média de ${(skus / dias).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} por dia`, ...totais.map((t, i) => `${DIAS_CURTOS[i]} ${t}`)],
        };
      });
    },
    resumo: () => { const [skus, fichas] = somar(lanc); return `${skus.toLocaleString("pt-BR")} SKUs em ${fichas} fichas, somados por dia, semana e categoria.`; },
  };
}

// ---------------- 10 extrair ----------------
function extrair() {
  const reais = comFoto(83), { s, lista: outros } = produtos(83, 212);
  const lista = [...reais, ...outros.filter((o) => !reais.some((r) => r.codigo === o.codigo))].map((p) => ({ ...p, ordem: s.int(0, 9999) })).sort((a, b) => a.ordem - b.ordem);
  const fotos = [];
  lista.forEach((p) => { const pasta = s.int(0, 3); for (let k = 1; k <= p.fotos; k++) fotos.push([`pasta ${pasta + 1}/${p.codigo}_${String(k).padStart(2, "0")}.jpg`, pasta, 1000 + fotos.length]); });
  const pedidos = reais.map((p, i) => (i % 4 === 1 ? `${p.codigo}_01` : p.codigo));
  const fotoDe = (caminho) => basename(caminho).replace(/_0(\d)\.jpg$/, "_$1.jpg");
  pedidos.splice(9, 0, "ZZZ-0000");   // um código que não existe, para mostrar o aviso
  return {
    manchete: `${pedidos.length} códigos para achar no meio de ${fotos.length.toLocaleString("pt-BR")} fotos`,
    historia: "As fotos estão espalhadas em 4 pastas. Na mão, era pesquisar um código de cada vez, copiar e voltar.",
    acao: "Achar as fotos", titulos: ["Código pedido", "Fotos achadas", "Situação"],
    nota: `Na ferramenta, as fotos achadas saem juntas num ZIP. Códigos fictícios. ${CREDITO}`,
    planilhas: { entrada: { arquivo: "codigos_pedidos.xlsx", abas: [folha("Pedidos", ["SKU ou ID"], pedidos.map((p) => [p]), [22])] } },
    linhas: pedidos.map((p) => ({ antes: p })),
    async rodar() {
      const { linhas } = await planejar_extracao(fotos, pedidos, new Set(), semConteudoIgual);
      return linhas.map((l) => (l.fotos.length
        ? { quantas: l.fotos.length, depois: fotosComNome(l.fotos.map(([c]) => [fotoDe(c), c])), notas: [`${l.fotos.length} ${l.fotos.length === 1 ? "foto separada" : "fotos separadas"}`, ...(/_01$/.test(l.texto) ? ["só a 01, como foi pedido"] : [])] }
        : { depois: "Nenhuma foto nas 4 pastas", notas: ["avisa o que faltou"], tipo: "duvida" }));
    },
    resumo: (r) => `${r.reduce((n, x) => n + (x.quantas || 0), 0)} fotos separadas e ${r.filter((x) => x.tipo === "duvida").length} código sem foto avisado.`,
  };
}

// ---------------- 11 por final ----------------
function final() {
  const lista = comFoto(97);
  const fotos = lista.flatMap((p) => Array.from({ length: p.fotos }, (_, k) => [`fotos/${p.codigo}_${String(k + 1).padStart(2, "0")}.jpg`, 0, 1]));
  fotos.forEach((f, i) => { f[2] = 1000 + i; });
  return {
    manchete: `${fotos.length} fotos, e só a principal de cada produto interessa`,
    historia: "A foto principal é a que termina com _01. Na mão, era olhar nome por nome e ir marcando com Ctrl.",
    acao: "Separar as _01", titulos: ["Foto na pasta", "Vai para a pasta nova"],
    nota: `As fotos originais não saem do lugar. Nomes fictícios. ${CREDITO}`,
    linhas: fotos.map(([c]) => ({ antes: nomeComFoto(c.slice(6).replace(/_0(\d)\.jpg$/, "_$1.jpg"), c.slice(6)) })),
    async rodar() {
      const { itens } = await planejar_por_final(fotos, ler_finais("_01").finais, false, semConteudoIgual);
      const vao = new Map(itens.filter((i) => i.vai).map((i) => [i.caminho, i.nome_saida]));
      return fotos.map(([c]) => (vao.has(c) ? { depois: vao.get(c), notas: ["termina com _01: separada"] } : { depois: "", notas: [], tipo: "igual" }));
    },
    resumo: (r) => `${r.filter((x) => x.depois).length} fotos principais separadas de ${r.length}.`,
  };
}

export const EXEMPLOS = {
  tamanhos, curtas, descricoes, descricoes_tela, espacos, renomear, titulos, base, subir, contas, contas_dias, contas_semanas, contas_categorias,
  fotos: (g) => exemploFotos(g, true), stills: (g) => exemploFotos(g, false), conferencia: exemploConferencia, vitrine: exemploVitrine,
  vistas_nomes, vistas_separar, vistas_ajustar: exemploVistas,
  engordar: exemploEngordar, extrair, final };
