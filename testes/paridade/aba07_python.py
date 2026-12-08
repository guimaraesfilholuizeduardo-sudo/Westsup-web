"""Paridade da aba 07 (Renomear para Subir) e do motor de ligação de nomes.

Lê os casos (JSON) e roda as funções ORIGINAIS do WESTSUP. Para planejar_ids cria pastas de verdade
com os arquivos pedidos (conteúdo dado, para testar as repetidas) e devolve os caminhos relativos.
Uso: python -I aba07_python.py "<WESTSUP.py>" casos.json > saida.json
"""
import datetime as _dt, hashlib, json, os, re, shutil, sys, tempfile, unicodedata
from collections import Counter
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "ferramentas"))
from secoes import secoes

todas = secoes(sys.argv[1])
ns = {"re": re, "os": os, "shutil": shutil, "unicodedata": unicodedata, "hashlib": hashlib, "Counter": Counter,
      "_dt": _dt, "__name__": "westsup_logica"}
for nome in ["nucleo/texto.py", "nucleo/fotos.py", "nucleo/ligacao_de_nomes.py", "abas/aba_07_renomear_para_subir/logica.py"]:
    exec(compile(todas[nome][2], nome, "exec"), ns)


def planejar(pastas, subpastas, refs, ids, aprovadas):
    raiz = tempfile.mkdtemp(prefix="westsup_a07_")
    try:
        caminhos = []
        for n, arquivos in enumerate(pastas):
            pasta = os.path.join(raiz, f"p{n}")
            os.makedirs(pasta)
            for rel, conteudo in arquivos:
                destino = os.path.join(pasta, *rel.split("/"))
                os.makedirs(os.path.dirname(destino), exist_ok=True)
                with open(destino, "w", encoding="utf-8") as f:
                    f.write(conteudo)
            caminhos.append(pasta)
        rel = lambda c: os.path.relpath(c, raiz).replace(os.sep, "/")
        # aprovação: o JS manda a lista de linhas aprovadas; a chave é montada com os caminhos reais
        linhas0, _, _ = ns["planejar_ids"](caminhos, subpastas, refs, ids)
        chaves = {ns["chave_de_aprovacao"](l) for l in linhas0 if l["linha"] in aprovadas}
        linhas, plano, extras = ns["planejar_ids"](caminhos, subpastas, refs, ids, chaves)
        saida = []
        for l in linhas:
            saida.append({"linha": l["linha"], "ref": l["ref"], "id": l["id"], "estado": l["estado"],
                          "situacao": l["situacao"], "ok": l["ok"], "aprovada": l["aprovada"],
                          "fotos": [[rel(c), n] for c, n in l["fotos"]],
                          "nota_foto": {rel(c): t for c, t in l["nota_foto"].items()},
                          "fora": [[rel(c), m] for c, m in l["fora"]], "notas": l["notas"]})
        return {"linhas": saida, "plano": [[rel(c), n] for c, n in plano],
                "sobras": [rel(c) for c in extras["sobras"]], "avisos": extras["avisos"]}
    finally:
        shutil.rmtree(raiz)


ns["__planejar"] = planejar
ns["__nome"] = lambda base: {k: v for k, v in ns["analisar_nome_de_foto"](base).items()}
ns["__ref"] = lambda ref: {**ns["analisar_referencia"](ref), "tok": list(ns["analisar_referencia"](ref)["tok"])}

casos = json.load(open(sys.argv[2], encoding="utf-8"))
saida = []
for caso in casos:
    try:
        saida.append({"ok": ns[caso["f"]](*caso["args"])})
    except Exception as e:
        saida.append({"erro": e.__class__.__name__})
json.dump(saida, sys.stdout, ensure_ascii=False)
