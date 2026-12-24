// Chegando pela transição da apresentação: a cor já está na tela antes do primeiro quadro (sem piscar).
try {
  if (sessionStorage.getItem("westsup.transicao") === "1") { sessionStorage.removeItem("westsup.transicao"); document.documentElement.classList.add("chegando"); }
} catch { /* sem armazenamento: abre direto */ }
