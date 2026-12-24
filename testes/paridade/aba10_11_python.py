"""Paridade das abas 10 (Extraindo Fotos) e 11 (Separando por Final) e da Bússola de SKUs (aba 06).

Lê os casos (JSON), cria pastas de verdade com os arquivos pedidos e roda as funções ORIGINAIS do WESTSUP.
Uso: python3 -I aba10_11_python.py "<WESTSUP 1.21.py>" casos.json > saida.json
"""
import datetime as _dt, hashlib, json, os, re, shutil, sys, tempfile, unicodedata
from collections import Counter
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "ferramentas"))
from secoes import secoes

todas = secoes(sys.argv[1])


def modulo(*nomes):
    ns = {"re": re, "os": os, "shutil": shutil, "unicodedata": unicodedata, "hashlib": hashlib, "Counter": Counter,
          "_dt": _dt, "__name__": "westsup_logica"}
    for nome in nomes:
        exec(compile(todas[nome][2], nome, "exec"), ns)
    return ns


base = ["nucleo/texto.py", "nucleo/fotos.py"]
a10 = modulo(*base, "nucleo/ligacao_de_nomes.py", "abas/aba_10_extraindo_fotos/logica.py")
a11 = modulo(*base, "nucleo/ligacao_de_nomes.py", "abas/aba_11_separando_por_final/logica.py")
a06 = modulo(*base, "abas/aba_06_fotos_e_vistas/logica_vistas.py")


def gravar(pasta, arquivos):
    os.makedirs(pasta, exist_ok=True)
    for rel, conteudo in arquivos:
        destino = os.path.join(pasta, *rel.split("/"))
        os.makedirs(os.path.dirname(destino), exist_ok=True)
        with open(destino, "w", encoding="utf-8") as f:
            f.write(conteudo)


def com_pastas(funcao):
    def rodar(pastas, *resto):
        raiz = tempfile.mkdtemp(prefix="westsup_p_")
        try:
            caminhos = [os.path.join(raiz, f"p{n}") for n in range(len(pastas))]
            for c, arquivos in zip(caminhos, pastas):
                gravar(c, arquivos)
            return funcao(raiz, lambda c: os.path.relpath(c, raiz).replace(os.sep, "/"), caminhos, *resto)
        finally:
            shutil.rmtree(raiz)
    return rodar


@com_pastas
def extrair(raiz, rel, pastas, subpastas, celulas, aprovar):
    linhas0, _, _ = a10["planejar_extracao"](pastas, subpastas, celulas)
    chaves = {a10["chave_de_aprovacao_extracao"](l) for l in linhas0 if l["linha"] in aprovar}
    linhas, arquivos, avisos = a10["planejar_extracao"](pastas, subpastas, celulas, chaves)
    for l in linhas:
        for p in l["pedidos"]:
            p.pop("chave", None)
        l["fotos"] = [[rel(c), n] for c, n in l["fotos"]]
        l["fora"] = [[rel(c), m] for c, m in l["fora"]]
    return {"linhas": linhas, "arquivos": [rel(c) for c in arquivos], "avisos": avisos}


@com_pastas
def por_final(raiz, rel, pastas, subpastas, texto, flexivel, no_destino):
    finais, avisos0 = a11["ler_finais"](texto)
    fotos = a11["listar_fotos_por_final"](pastas, subpastas)
    itens, resumo, avisos = a11["planejar_por_final"](fotos, finais, flexivel)
    destino = os.path.join(raiz, "destino")
    gravar(destino, no_destino)
    r = a11["copiar_para_destino_por_final"](itens, destino)
    depois = []
    for nome in sorted(os.listdir(destino)):
        with open(os.path.join(destino, nome), encoding="utf-8") as f:
            depois.append([nome, f.read()])
    return {"finais": finais, "itens": [{**a, "caminho": rel(a["caminho"])} for a in itens],
            "resumo": [[k, v] for k, v in resumo.items()], "avisos": avisos0 + avisos,
            "copia": {**r, "renomeadas": [[rel(o), n] for o, n in r["renomeadas"]]}, "depois": depois}


@com_pastas
def bussola(raiz, rel, pastas, skus, por_numero):
    grupos, fora, duvidas = a06["agrupar_vistas_bussola"](pastas, skus, por_numero)
    return {"grupos": [{"ref": g["ref"], "fotos": [rel(c) for c in g["fotos"]]} for g in grupos],
            "fora": [rel(c) for c in fora], "duvidas": [rel(c) for c in duvidas]}


funcoes = {"ler_pedido": a10["ler_pedido"], "ler_finais": lambda t: list(a11["ler_finais"](t)),
           "extrair": extrair, "por_final": por_final, "bussola": bussola}
saida = []
for caso in json.load(open(sys.argv[2], encoding="utf-8")):
    try:
        saida.append({"ok": funcoes[caso["f"]](*caso["args"])})
    except Exception as e:
        saida.append({"erro": e.__class__.__name__})
json.dump(saida, sys.stdout, ensure_ascii=False)
