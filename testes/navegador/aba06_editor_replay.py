"""Refaz, com as funções ORIGINAIS do programa, o que o teste do navegador fez no editor "Conferir fundo branco"
(aba06_ajustando.mjs grava as operações com as coordenadas exatas) e gera as fotos prontas esperadas.
Uso: python3 -I aba06_editor_replay.py "<WESTSUP.py>" <pasta> <ops.json> <saida>
  <pasta>/orig_fb/*   fotos (as mesmas do teste)
  ops.json            {"f1.jpg": [{"tipo": "contornar", ...}, ...], ...} e "_fim": {nome: "aprovada"|"pular"|"aberta"}
  <saida>/*           fotos prontas (Stills, fundo branco ligado, tolerância 50, ⚠ também trocadas)"""
import json, os, re, sys
from PIL import Image, ImageChops, ImageDraw
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "ferramentas"))
from secoes import secoes
todas = secoes(sys.argv[1])
pasta, ops, saida = sys.argv[2], json.load(open(sys.argv[3])), sys.argv[4]
os.makedirs(saida, exist_ok=True)
ns = {"re": re, "os": os, "__name__": "westsup_logica", "Image": Image}
for nome in ("abas/aba_06_fotos_e_vistas/logica_enquadrar.py", "abas/aba_06_fotos_e_vistas/fundo_branco_simples.py",
             "abas/aba_06_fotos_e_vistas/fundo_branco_preciso.py", "abas/aba_06_fotos_e_vistas/logica_fundo_branco.py"):
    exec(compile(todas[nome][2], nome, "exec"), ns)
P = ns["ENQUADRAR_PADRAO"]
info = {}

for nome in sorted(os.listdir(os.path.join(pasta, "orig_fb"))):
    caminho = os.path.join(pasta, "orig_fb", nome)
    r = ns["analisar_fundo_arquivo"](caminho, 50, False)
    guardada = ns["guardar_mascara"](r["mascara"])
    est = {"mascara": guardada, "status": r["status"], "revisada": False, "pular": False}
    lista = ops.get(nome, [])
    fim = ops["_fim"].get(nome)
    if lista or fim:
        # o editor abre a foto (EditorFundo.abrir)
        pequena, med = ns["fundo_abrir"](caminho)
        with Image.open(caminho) as img:
            img.draft("RGB", (1600, 1600))
            img.load()
            foto = ns["_foto_em_pe_rgb"](img)
        foto.thumbnail((1600, 1600), Image.LANCZOS)
        no_tamanho = lambda m: ns["mascara_no_tamanho"](m, foto.size)
        mascara = no_tamanho(ns["usar_mascara"](est["mascara"]))
        for op in lista:
            t = op["tipo"]
            if t == "varinha":
                w, h = med.size
                x = min(w - 1, max(0, int(op["mx"] * w / mascara.width)))
                y = min(h - 1, max(0, int(op["my"] * h / mascara.height)))
                area = no_tamanho(ns["area_parecida"](med, x, y, op["sens"]))
                mascara = ImageChops.lighter(mascara, area) if op["produto"] else ImageChops.subtract(mascara, area)
            elif t == "laco":
                mascara = ns["fundo_laco"](mascara, [tuple(p) for p in op["pontos"]], op["produto"])
            elif t == "pincel":
                d = ImageDraw.Draw(mascara)
                ultimo = tuple(op["pts"][0][:2])
                for mx, my, raio in op["pts"]:
                    if ultimo != (mx, my):
                        d.line((ultimo[0], ultimo[1], mx, my), fill=op["tinta"], width=max(1, round(raio * 2)))
                    d.ellipse((mx - raio, my - raio, mx + raio, my + raio), fill=op["tinta"])
                    ultimo = (mx, my)
            elif t == "contornar":
                w, h = med.size
                fx, fy = w / mascara.width, h / mascara.height
                nova, aviso = ns["fundo_recortar"](med, [(x * fx, y * fy) for x, y in op["pontos"]], op["sens"])
                mascara = no_tamanho(nova)
                info[nome + " aviso"] = aviso
            elif t == "refazer":
                rr = ns["detectar_fundo"](pequena, med, op["sens"], op["vaos"])
                mascara = no_tamanho(rr["mascara"])
                est.update(mascara=ns["guardar_mascara"](rr["mascara"]), status=rr["status"], revisada=False, pular=False)
                info[nome + " status"] = rr["status"]
                continue
            est.update(mascara=ns["guardar_mascara"](mascara), revisada=True, pular=False)
        if fim == "aprovada":
            est.update(mascara=ns["guardar_mascara"](mascara), revisada=True, pular=False)
        elif fim == "pular":
            est.update(pular=True, revisada=True)
    # _mascara_para_usar com "⚠ também trocadas"
    usar = None
    if not est["pular"] and est["mascara"] is not None:
        if est["revisada"] or est["status"] not in ("falhou", "erro"):
            usar = ns["usar_mascara"](est["mascara"])
    with Image.open(caminho) as im:
        perfil = im.info.get("icc_profile")
        im.load()
        if usar is not None:
            q = ns["enquadrar_com_fundo_branco"](im, usar, P["largura"], P["altura"], P["pct_largura"], P["pct_altura"],
                                                ns["_cor_rgb"](P["fundo"]), True)
        else:
            q = ns["enquadrar_no_fundo"](im, P["largura"], P["altura"], P["pct_largura"], P["pct_altura"], ns["_cor_rgb"](P["fundo"]), True)
        ns["salvar_enquadrada"](q, nome, saida, P["formato"], P["qualidade"], perfil)
print(json.dumps(info, ensure_ascii=False))
