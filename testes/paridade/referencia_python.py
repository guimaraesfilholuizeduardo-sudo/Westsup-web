"""Roda as funções ORIGINAIS do WESTSUP (Python) sobre os casos de teste e devolve os resultados em JSON.

Uso: python -I referencia_python.py "<WESTSUP.py>" casos.json > saida.json
Carrega só as seções de lógica do arquivo único (sem tkinter), na ordem original.
"""
import json, os, re, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "ferramentas"))
from secoes import secoes

SECOES = [
    "nucleo/excel.py",
    "abas/aba_01_concat_tamanhos/logica.py",
    "nucleo/texto.py",
    "abas/aba_02_concat_descricoes/logica.py",
    "abas/aba_03_limpar_espacos/logica.py",
]


def carregar(caminho):
    todas = secoes(caminho)
    ns = {"re": re, "__name__": "westsup_logica"}
    for nome in SECOES:
        exec(compile(todas[nome][2], nome, "exec"), ns)
    return ns


def main():
    ns = carregar(sys.argv[1])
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
