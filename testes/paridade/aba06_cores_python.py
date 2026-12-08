"""Paridade da Conferência automática (logica_cores.py).
Gera fotos de produto sintéticas (fundo branco/cinza/colorido, sombra, branco no branco, ambiente),
roda abrir_miniatura + analisar_cores ORIGINAIS e avalia cores de planilha.
Uso: python3 aba06_cores_python.py "<WESTSUP.py>" <pasta>   (escreve <pasta>/cores.json)
"""
import json, os, random, re, sys
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "ferramentas"))
from secoes import secoes
todas = secoes(sys.argv[1])
pasta = sys.argv[2]
os.makedirs(pasta, exist_ok=True)
ns = {"re": re, "os": os, "__name__": "westsup_logica"}
exec(compile(todas["nucleo/tema.py"][2], "tema", "exec"), ns)
for nome in ["nucleo/fotos.py", "abas/aba_06_fotos_e_vistas/logica_cores.py"]:
    exec(compile(todas[nome][2], nome, "exec"), ns)

rnd = random.Random(11)
fotos = []
for i in range(90):
    w, h = rnd.choice([(800, 800), (1200, 900), (640, 960), (1500, 1500), (300, 200)])
    tipo = i % 6
    fundo = {0: (255, 255, 255), 1: (250, 250, 248), 2: (235, 235, 235), 3: (255, 255, 255),
             4: tuple(rnd.randrange(256) for _ in range(3)), 5: (255, 255, 255)}[tipo]
    img = Image.new("RGB", (w, h), fundo)
    d = ImageDraw.Draw(img)
    if tipo == 4:  # ambiente: fundo com textura
        for _ in range(60):
            x0, y0 = rnd.randrange(w), rnd.randrange(h)
            d.rectangle([x0, y0, x0 + rnd.randrange(w // 2), y0 + rnd.randrange(h // 2)],
                        fill=tuple(rnd.randrange(256) for _ in range(3)))
    if tipo != 3:
        # sombra
        d.ellipse([w * 0.2, h * 0.75, w * 0.8, h * 0.9], fill=tuple(max(0, c - 25) for c in fundo))
    cor = tuple(rnd.randrange(256) for _ in range(3)) if tipo != 3 else (250, 250, 250)
    d.rectangle([w * 0.25, h * 0.2, w * 0.75, h * 0.8], fill=cor)
    for _ in range(rnd.randrange(4)):
        x0, y0 = rnd.uniform(0.3, 0.6) * w, rnd.uniform(0.3, 0.6) * h
        d.ellipse([x0, y0, x0 + w * 0.15, y0 + h * 0.15], fill=tuple(rnd.randrange(256) for _ in range(3)))
    img = img.filter(ImageFilter.GaussianBlur(rnd.choice([0, 1, 2])))
    nome = f"c{i:03d}.jpg" if i % 5 else f"c{i:03d}.png"
    if nome.endswith(".jpg"):
        img.save(os.path.join(pasta, nome), "JPEG", quality=rnd.choice([75, 90, 95]), subsampling=rnd.choice([0, 2]))
    else:
        img.save(os.path.join(pasta, nome))
    fotos.append(nome)

saida = {"fotos": {}, "planilha": {}, "avaliar": []}
textos = ["Off White / Bege", "Estampado azul", "Preto", "AZUL MARINHO", "Cinza Chumbo", "Colorido", "Natural",
          "Verde Musgo e Mostarda", "Rosé", "Café com leite", "Xadrez vermelho", "off-white", "Fendi", "Lilás",
          "Furta-cor", "", "Tie Dye", "Marsala/Vinho", "Grafite", "Transparente", "Dourado", "Petróleo",
          "Ônix", "Prateado", "Caramelo", "Multicolor", "Branco Neve", "Pérola", "azulado", "Verde-limão"]
for t in textos:
    f, m = ns["familias_da_planilha"](t)
    saida["planilha"][t] = [sorted(f), m]
for nome in fotos:
    mini = ns["abrir_miniatura"](os.path.join(pasta, nome))
    a = ns["analisar_cores"](mini)
    saida["fotos"][nome] = {"tam": list(mini.size), "analise": {"fundo": a["fundo"], "cores": [
        {"nome": c["nome"], "familia": c["familia"], "pct": c["pct"], "rgb": list(c["rgb"])} for c in a["cores"]]}}
    for t in rnd.sample(textos, 6):
        saida["avaliar"].append([nome, t, list(ns["avaliar_cor"](t, a))])
json.dump(saida, open(os.path.join(pasta, "cores.json"), "w"), ensure_ascii=False)
print(len(fotos), "fotos")
