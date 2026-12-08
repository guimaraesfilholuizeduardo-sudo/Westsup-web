"""Paridade do "Renomeando vistas" (logica_vistas.py + regras da sub-aba 3).
Gera pastas de verdade com nomes de fotos sorteados, roda as funções ORIGINAIS (agrupar, nomes finais,
renomear de verdade nas pastas, fotos antigas no destino, ordem da planilha, questões e relatório Excel)
e grava tudo em <pasta>/vistas.json para o lado JS comparar.
Uso: python3 -I aba06_vistas_python.py "<WESTSUP.py>" <pasta>
"""
import datetime, json, os, random, re, shutil, sys, tempfile
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "ferramentas"))
from secoes import secoes

todas = secoes(sys.argv[1])
saida = sys.argv[2]
os.makedirs(saida, exist_ok=True)
ns = {"re": re, "os": os, "shutil": shutil, "__name__": "westsup_logica"}
for nome in ["nucleo/texto.py", "nucleo/fotos.py", "abas/aba_06_fotos_e_vistas/logica_vistas.py",
             "abas/aba_06_fotos_e_vistas/subaba_3_renomeando_vistas.py"]:
    exec(compile(todas[nome][2], nome, "exec"), ns)
Mixin = ns["RenomeandoVistasMixin"]

rnd = random.Random(6)
REFS = ["7891000000011", "7891000000028", "00087_0110_99_1_0101", "ABC-123", "SKU 55", "4002", "12.345",
        "7891000000035", "CAMISA_AZUL", "x9"]
SUF = ["_1", "_2", "_3", "_02", "_10", " (2)", "-2", ".3", " Verso", "_Dobra", "", "_1_2", "_005", "_0", " 4"]
EXT = [".jpg", ".JPG", ".png", ".jpeg", ".webp", ".txt", ".tif"]

casos = []
for caso in range(120):
    raiz = tempfile.mkdtemp(prefix="westsup_vistas_")
    pastas, listas = [], []
    for n in range(rnd.choice([1, 1, 2, 3])):
        p = os.path.join(raiz, f"pasta{n + 1}")
        os.makedirs(p)
        nomes = set()
        for _ in range(rnd.randrange(2, 14)):
            nome = rnd.choice(REFS[:4] if caso % 3 == 0 else REFS) + rnd.choice(SUF) + (".jpg" if caso % 3 == 0 else rnd.choice(EXT))
            if rnd.random() < 0.05:
                nome = "~westsup_0001_" + nome
            if nome.lower() in {x.lower() for x in nomes}:
                continue
            nomes.add(nome)
            open(os.path.join(p, nome), "w").write(nome)
        if rnd.random() < 0.3:
            os.makedirs(os.path.join(p, "subpasta_1.jpg"))   # pasta com cara de foto: não conta
        pastas.append(p)
        listas.append(sorted(f for f in os.listdir(p) if os.path.isfile(os.path.join(p, f))))
    hifen = rnd.random() < 0.4
    rel = lambda c: os.path.relpath(c, raiz).replace(os.sep, "/")
    r = {"pastas": [os.path.basename(p) for p in pastas], "arquivos": listas, "hifen": hifen}
    for por_numero in (True, False):
        g = ns["agrupar_vistas_pastas"](pastas, hifen, ordenar_por_numero=por_numero)
        r["agrupar_%s" % por_numero] = [{"ref": x["ref"], "fotos": [rel(c) for c in x["fotos"]]} for x in g]
    grupos = ns["agrupar_vistas_pastas"](pastas, hifen, ordenar_por_numero=rnd.random() < 0.7)
    r["numeros"] = {f: ns["numero_original_da_foto"](os.path.splitext(f)[0], hifen) for l in listas for f in l}
    manter = rnd.random() < 0.4
    r["manter"] = manter

    # estado da tela: algumas desconsideradas, ordem da planilha às vezes
    for g in grupos:
        g["ignorar"] = rnd.random() < 0.15
        g["ignoradas"] = {c for c in g["fotos"] if rnd.random() < (0.35 if caso % 3 == 0 else 0.15)}
        if len(g["fotos"]) > 1 and rnd.random() < 0.3:
            rnd.shuffle(g["fotos"])
    r["grupos"] = [{"ref": g["ref"], "fotos": [rel(c) for c in g["fotos"]], "ignorar": g["ignorar"],
                    "ignoradas": sorted(rel(c) for c in g["ignoradas"])} for g in grupos]
    r["finais"] = [ns["nomes_finais_vistas"](g["ref"], g["fotos"], manter, hifen) for g in grupos]
    ordem = []
    if rnd.random() < 0.5:
        ordem = rnd.sample(REFS + ["9999999999999", "ABC_123"], rnd.randrange(1, 6))
    r["ordem"] = ordem
    falso = type("Tela", (), {})()
    falso.rv_grupos = list(grupos)
    falso.rv_ordem = ordem
    Mixin._rv_aplicar_ordem(falso)
    falso._rv_validas = Mixin._rv_validas
    r["ordenados"] = [{"ref": g["ref"], "fantasma": bool(g.get("fantasma")), "fora": bool(g.get("fora_lista")),
                       "questoes": Mixin._rv_questoes(falso, g)} for g in falso.rv_grupos]

    # relatório (valores das células)
    xlsx = os.path.join(raiz, "rel.xlsx")
    ns["gerar_relatorio_vistas"](xlsx, pastas, falso.rv_grupos, Mixin._rv_validas,
                                 lambda g: Mixin._rv_questoes(falso, g), "DESTINO")
    from openpyxl import load_workbook
    wb = load_workbook(xlsx)
    r["relatorio"] = {ws.title: [[c if c not in ("",) else None for c in linha] for linha in ws.iter_rows(values_only=True)]
                      for ws in wb}
    r["relatorio"]["Resumo"] = [l for l in r["relatorio"]["Resumo"] if l[0] != "Gerado em"]

    # renomear de verdade nas pastas
    validos = [(g["ref"], Mixin._rv_validas(g)) for g in falso.rv_grupos
               if not g["ignorar"] and not g.get("fantasma") and Mixin._rv_validas(g)]
    feitos, avisos, desfazer = ns["renomear_vistas_multi"](validos, manter_numero=manter, aceitar_hifen=hifen)
    r["renomear"] = {"grupos": [[ref, [rel(c) for c in f]] for ref, f in validos], "feitos": feitos,
                     "avisos": [a.replace(raiz + os.sep, "") for a in avisos],
                     "depois": [sorted(f for f in os.listdir(p) if os.path.isfile(os.path.join(p, f))) for p in pastas]}

    # fotos antigas num destino
    destino = os.path.join(raiz, "destino")
    os.makedirs(destino)
    nomes_dest = {rnd.choice(REFS) + rnd.choice(SUF) + rnd.choice(EXT) for _ in range(rnd.randrange(0, 10))}
    nomes_dest |= {rnd.choice(REFS) + "_2_1.jpg"}
    for n in nomes_dest:
        open(os.path.join(destino, n), "w").write(n)
    refs_g = [ref for ref, _ in validos]
    extras = [g["ref"] for g in falso.rv_grupos if not g.get("fantasma")]
    r["destino"] = sorted(nomes_dest)
    r["refs_destino"] = refs_g
    r["extras_destino"] = extras
    r["antigas"] = [os.path.basename(c) for c in ns["fotos_antigas_no_destino"](validos, destino, extras)]
    casos.append(r)
    shutil.rmtree(raiz)

json.dump(casos, open(os.path.join(saida, "vistas.json"), "w"), ensure_ascii=False)
print(len(casos), "casos")
