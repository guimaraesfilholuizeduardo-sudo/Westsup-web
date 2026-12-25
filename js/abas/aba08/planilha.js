// Aba 08 - o conteúdo do Excel exportado (4 abas), no formato de nucleo/xlsx.js. Serve à tela e ao exemplo pronto.
import {
  DIAS_SEMANA, DIAS_CURTOS, somarDias, diaDaSemana, ddmm, numero_semana, texto_semana, somar, tabela_semana, resumo_semanas, resumo_categorias,
} from "./logica.js";

/** round(x, 1) do Python: arredonda o valor exato do número; empate exato vai para o par. */
export function arredondar1(x) {
  const t = x * 10;
  if (!Number.isInteger(t) && Number.isInteger(t * 2) && (t * 2) / 20 === x) {
    const n = Math.floor(t);
    return (n % 2 === 0 ? n : n + 1) / 10;
  }
  return Number(x.toFixed(1));
}

/** dia: um dia da semana que aparece em "Semana por dia"; itens: os lançamentos do período escolhido; texto: o nome dele. */
export function abas_do_contabilizador(lancamentos, dia, itens, texto) {
  const tit = (t) => [{ v: t, estilo: "titulo" }];
  const cab = (c) => c.map((v) => ({ v, estilo: "cabecalho" }));
  const tot = (l) => (l[0] === "TOTAL" ? l.map((v) => ({ v, estilo: "total" })) : l);
  const [dias, linhas, totais] = tabela_semana(lancamentos, dia);
  const [skP, fiP] = somar(itens);
  return [
    { nome: "Lançamentos", larguras: [12, 10, 9, 20, 24, 9, 30], congelar: "A3", linhas: [tit(`Lançamentos  ·  ${texto}`),
      cab(["Data", "Dia", "Semana", "Ficha", "Categoria", "SKUs", "Observação"]),
      ...itens.map((l) => [{ data: l.data }, DIAS_SEMANA[diaDaSemana(l.data)], numero_semana(l.data)[1], l.ficha, l.categoria, l.skus, l.obs || ""])] },
    { nome: "Semana por dia", larguras: [24, 11, 11, 11, 11, 11, 10], congelar: "A3", linhas: [tit(texto_semana(dia)),
      cab(["Categoria", ...dias.map((d, n) => `${DIAS_CURTOS[n]} ${ddmm(d)}`), "Total"]),
      ...linhas.map(([c, v, t]) => [c, ...v, t]), ...(linhas.length ? [tot(["TOTAL", ...totais, totais.reduce((a, b) => a + b, 0)])] : [])] },
    { nome: "Semanas", larguras: [9, 12, 12, 17, 9, 10, 14], congelar: "A3", linhas: [tit("Todas as semanas (segunda a sexta)"),
      cab(["Semana", "De", "Até", "Dias com cadastro", "Fichas", "SKUs", "Média por dia"]),
      ...resumo_semanas(lancamentos).map(([s, d, f, k]) => [numero_semana(s)[1], { data: s }, { data: somarDias(s, 4) }, d, f, k, d ? arredondar1(k / d) : 0])] },
    { nome: "Categorias", larguras: [26, 9, 10, 12], congelar: "A3", linhas: [tit(`Categorias  ·  ${texto}`),
      cab(["Categoria", "Fichas", "SKUs", "% dos SKUs"]),
      ...resumo_categorias(itens).map(([c, f, k]) => [c, f, k, skP ? arredondar1(100 * k / skP) : 0]),
      ...(itens.length ? [tot(["TOTAL", fiP, skP, 100])] : [])] },
  ];
}
