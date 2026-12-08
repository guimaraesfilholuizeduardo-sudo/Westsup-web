"""Gera as fotos do teste de tela da aba 06 e o resultado esperado (pelas funções ORIGINAIS do Python).
Uso: python3 aba06_gerar.py "<WESTSUP.py>" <pasta>   (escreve <pasta>/fotos/* e <pasta>/esperado.json)"""
import json, os, re, sys
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "ferramentas"))
from secoes import secoes
todas = secoes(sys.argv[1])
pasta = sys.argv[2]
os.makedirs(os.path.join(pasta, "fotos", "sub"), exist_ok=True)
ns = {"re": re, "os": os, "__name__": "westsup_logica"}
exec(compile(todas["nucleo/tema.py"][2], "tema", "exec"), ns)
for nome in ["nucleo/fotos.py", "abas/aba_06_fotos_e_vistas/logica_cores.py"]:
    exec(compile(todas[nome][2], nome, "exec"), ns)

produtos = [  # codigo, cor do produto, cor na planilha, nº de fotos, subpasta?
    ("7891000000011", (200, 20, 30), "Vermelho", 2, False),
    ("7891000000028", (20, 40, 180), "Azul marinho", 1, False),
    ("7891000000035", (20, 140, 40), "Rosa", 3, True),
    ("7891000000042", (30, 30, 30), "Preto/Branco", 1, False),
    ("7891000000059", (240, 220, 180), "Bege", 1, True),
    ("7891000000066", None, "Verde", 0, False),
    ("7891000000073", (120, 60, 20), "Cor inventada", 1, False),
]
esperado = []
for cod, cor, planilha, n, sub in produtos:
    caminho1 = None
    for k in range(1, n + 1):
        img = Image.new("RGB", (900, 1100), (255, 255, 255))
        d = ImageDraw.Draw(img)
        d.rectangle([200, 220, 700, 900], fill=cor)
        d.ellipse([380, 400, 520, 540], fill=(255, 255, 255) if k > 1 else cor)
        c = os.path.join(pasta, "fotos", "sub" if sub else "", f"{cod}_{k}.jpg")
        img.save(c, quality=90)
        caminho1 = caminho1 or c
    analise = ns["analisar_cores"](ns["abrir_miniatura"](caminho1)) if caminho1 else None
    situacao, explicacao = ns["avaliar_cor"](planilha, analise) if analise else (ns["SITUACAO_SEM_FOTO"], "")
    detectado = ", ".join(f"{c['nome']} {c['pct']}%" for c in (analise["cores"][:3] if analise else []) if c["pct"] >= 8)
    esperado.append({"codigo": cod, "cor": planilha, "fotos": n, "situacao": situacao, "detectado": detectado})
json.dump(esperado, open(os.path.join(pasta, "esperado.json"), "w"), ensure_ascii=False, indent=1)
print(json.dumps(esperado, ensure_ascii=False, indent=1))
