// Registro das abas (equivalente a registro_de_abas.py). Cada aba só é baixada quando é aberta
// (import dinâmico), assim o site abre rápido. "pronta: false" = ainda em conversão para o site.
export const APLICACOES = [
  { nome: "Concat de Tamanhos", icone: "📐", descricao: "Medidas prontas para o site", carregar: () => import("./abas/aba01/tela.js") },
  { nome: "Concat de Descrições", icone: "📝", descricao: "Descrições no padrão com <br>", carregar: () => import("./abas/aba02/tela.js") },
  { nome: "Limpar Espaços", icone: "🧹", descricao: "Tira espaços e caracteres invisíveis", carregar: () => import("./abas/aba03/tela.js") },
  { nome: "Renomear Imagens", icone: "🖼", descricao: "Troca nomes pela referência", carregar: () => import("./abas/aba04/tela.js") },
  { nome: "Configurador de Descrição", icone: "🔤", descricao: "Monta títulos a partir da descrição", carregar: () => import("./abas/aba05/tela.js") },
  { nome: "Fotos e Vistas", icone: "🎨", descricao: "Conferir, renomear e ajustar fotos", carregar: () => import("./abas/aba06/tela.js") },
  { nome: "Renomear para Subir", icone: "🏷", descricao: "Troca a referência pelo ID (mantém _1, _2…)", carregar: () => import("./abas/aba07/tela.js") },
  { nome: "Contabilizador", icone: "📊", descricao: "Fichas e SKUs por dia e semana", carregar: () => import("./abas/aba08/tela.js") },
  { nome: "Engordando Imagens", icone: "🐘", descricao: "Imagens com no mínimo 200 KB, sem mudar o conteúdo", carregar: () => import("./abas/aba09/tela.js") },
  { nome: "Extraindo Fotos", icone: "📦", descricao: "Separa as fotos dos SKUs/IDs num ZIP", carregar: () => import("./abas/aba10/tela.js") },
  { nome: "Separando por Final", icone: "🔎", descricao: "Todas as fotos que terminam com _01, _02…", carregar: () => import("./abas/aba11/tela.js") },
];
