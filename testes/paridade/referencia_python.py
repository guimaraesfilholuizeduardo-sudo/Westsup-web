"""Roda as funções ORIGINAIS do WESTSUP (Python) sobre os casos de teste e devolve os resultados em JSON.

Uso: python -I referencia_python.py "<WESTSUP.py>" casos.json > saida.json
Carrega só as seções de lógica do arquivo único (sem tkinter), na ordem original.
"""
import datetime as _dt, json, os, re, shutil, sys, tempfile
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "ferramentas"))
from secoes import secoes

SECOES = [
    "nucleo/excel.py",
    "abas/aba_01_concat_tamanhos/logica.py",
    "nucleo/texto.py",
    "abas/aba_02_concat_descricoes/logica.py",
    "abas/aba_03_limpar_espacos/logica.py",
    "nucleo/fotos.py",
    "abas/aba_04_renomear_imagens/logica.py",
    "abas/aba_05_configurador_descricao/base_de_informacoes.py",
    "abas/aba_05_configurador_descricao/logica.py",
    "abas/aba_08_contabilizador/logica.py",
    "abas/aba_08_contabilizador/diario_logica.py",
]


def carregar(caminho):
    todas = secoes(caminho)
    ns = {"re": re, "os": os, "json": json, "ARQUIVO_BASE": "", "_dt": _dt, "ARQUIVO_CONTABIL": "", "ARQUIVO_DIARIO": "", "shutil": shutil, "__name__": "westsup_logica"}
    for nome in SECOES:
        exec(compile(todas[nome][2], nome, "exec"), ns)
    return ns


def indexar_de_verdade(ns, pastas):
    """Cria as pastas com os nomes pedidos (arquivos vazios) e roda indexar_fotos_pastas de verdade."""
    raiz = tempfile.mkdtemp(prefix="westsup_idx_")
    try:
        caminhos = []
        for n, nomes in enumerate(pastas):
            pasta = os.path.join(raiz, f"p{n}")
            os.makedirs(pasta)
            for nome in nomes:
                open(os.path.join(pasta, nome), "wb").close()
            caminhos.append(pasta)
        indice = ns["indexar_fotos_pastas"](caminhos, subpastas=False)
        return {k: [os.path.relpath(c, raiz).replace(os.sep, "/") for c in v] for k, v in sorted(indice.items())}
    finally:
        shutil.rmtree(raiz)


def main():
    ns = carregar(sys.argv[1])
    ns["__indexar"] = lambda pastas: indexar_de_verdade(ns, pastas)
    def assimilar(itens, descs, vals):
        itens = dict(itens)
        resumo = ns["assimilar_informacoes"](itens, descs, vals)
        return [resumo, [[k, v] for k, v in itens.items()]]
    ns["__assimilar"] = assimilar
    ns["__buscar"] = lambda itens, linhas: list(ns["buscar_informacoes"](dict(itens), linhas))
    d = _dt.date.fromisoformat
    ns["__numero_semana"] = lambda iso: list(ns["numero_semana"](d(iso)))
    ns["__texto_semana"] = lambda iso: ns["texto_semana"](d(iso))
    ns["__dias_uteis"] = lambda iso: [x.isoformat() for x in ns["dias_uteis_da_semana"](d(iso))]
    def tab(lanc, iso):
        dias, linhas, totais = ns["tabela_semana"](lanc, d(iso))
        return [[x.isoformat() for x in dias], [list(l) for l in linhas], totais]
    ns["__tabela_semana"] = tab
    ns["__resumo_semanas"] = lambda lanc: [[s.isoformat(), a, b, c] for s, a, b, c in ns["resumo_semanas"](lanc)]
    ns["__resumo_categorias"] = lambda lanc: [list(x) for x in ns["resumo_categorias"](lanc)]
    ns["__somar"] = lambda lanc: list(ns["somar"](lanc))
    ns["__ordenar_natural"] = lambda nomes: sorted(nomes, key=ns["_chave_natural"])
    casos = json.load(open(sys.argv[2], encoding="utf-8"))
    saida = []
    for caso in casos:
        f = ns[caso["f"]]
        if "modo_colar" in caso:
            ns["MODO_COLAR"] = caso["modo_colar"]
        try:
            r = f(*caso["args"])
            if isinstance(r, tuple):
                r = list(r)
            saida.append({"ok": r})
        except Exception as e:  # o JS também precisa falhar nos mesmos casos
            saida.append({"erro": type(e).__name__})
    sys.stdout.write(json.dumps(saida, ensure_ascii=False))


main()
