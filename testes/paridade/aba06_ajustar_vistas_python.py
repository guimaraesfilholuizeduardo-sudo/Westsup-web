"""Paridade do "Ajustando vistas" (logica_ajustar_vistas.py): fotos sorteadas com bordas lisas (brancas ou de
cor, com sombra e ruído) passam por ajustar_vista ORIGINAL com zoom, posição, sensibilidade e ajuste fino
(giro e corte movido). Grava <pasta>/entrada/*, <pasta>/NNN.raw (pixels da pronta) e casos.json (caixa,
janela, px, py...).
Uso: python3 -I aba06_ajustar_vistas_python.py "<WESTSUP.py>" <pasta> && node aba06_ajustar_vistas.mjs <pasta>"""
import json, os, random, re, sys
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "ferramentas"))
from secoes import secoes
todas = secoes(sys.argv[1])
pasta = sys.argv[2]
os.makedirs(os.path.join(pasta, "entrada"), exist_ok=True)
ns = {"re": re, "os": os, "__name__": "westsup_logica"}
nome = "abas/aba_06_fotos_e_vistas/logica_ajustar_vistas.py"
exec(compile(todas[nome][2], nome, "exec"), ns)

rnd = random.Random(21)
cor = lambda: tuple(rnd.randrange(256) for _ in range(3))
casos = []
for n in range(70):
    w, h = rnd.choice([(1500, 1000), (800, 1200), (640, 640), (301, 517), (2400, 1600), (90, 60), (5, 400)])
    borda = rnd.choice([(255, 255, 255), (255, 255, 255), (250, 250, 248), cor()])
    img = Image.new("RGB", (w, h), borda)
    d = ImageDraw.Draw(img)
    mx, my = rnd.randrange(0, max(1, w // 3)), rnd.randrange(0, max(1, h // 3))
    if rnd.random() < 0.2:
        mx = 0
    caixa = [mx, my, max(mx + 1, w - 1 - rnd.randrange(0, max(1, w // 3))), max(my + 1, h - 1 - rnd.randrange(0, max(1, h // 3)))]
    d.rectangle(caixa, fill=cor())
    for _ in range(rnd.randrange(0, 40)):
        x0, y0 = rnd.randrange(caixa[0], caixa[2] + 1), rnd.randrange(caixa[1], caixa[3] + 1)
        d.line([x0, y0, rnd.randrange(caixa[0], caixa[2] + 1), rnd.randrange(caixa[1], caixa[3] + 1)], fill=cor(), width=rnd.randrange(1, 9))
    if rnd.random() < 0.5:
        img = img.filter(ImageFilter.GaussianBlur(rnd.choice([1, 2, 5])))
    if rnd.random() < 0.3:
        ruido = Image.effect_noise((w, h), 8).convert("RGB")
        img = Image.blend(img, ruido, 0.05)
    arq = f"{n:03d}"
    tipo = rnd.choice(["jpg", "jpg", "jpg_exif", "png", "png_rgba"])
    if tipo.startswith("jpg"):
        arq += ".jpg"
        opc = {"quality": rnd.choice([85, 95])}
        if tipo == "jpg_exif":
            ex = Image.Exif(); ex[274] = rnd.choice([3, 6, 8])
            opc["exif"] = ex.tobytes()
        img.save(os.path.join(pasta, "entrada", arq), "JPEG", **opc)
    else:
        arq += ".png"
        if tipo == "png_rgba":
            img = img.convert("RGBA")
            a = Image.new("L", (w, h), 255); ImageDraw.Draw(a).rectangle([0, 0, w // 4, h], fill=rnd.randrange(256))
            img.putalpha(a)
        img.save(os.path.join(pasta, "entrada", arq), "PNG")
    cfg = {"largura": rnd.choice([1080, 500, 1000, 50, 333]), "altura": rnd.choice([1350, 500, 700, 50, 1351]),
           "zoom": rnd.choice([0, 0, 10, 37.5, 300, 100]), "posicao": rnd.choice(["Centro", "Onde tem mais detalhe"]),
           "tolerancia": rnd.choice([30, 30, 1, 10, 80, 200])}
    ajuste = {}
    if rnd.random() < 0.4:
        ajuste["rot"] = rnd.choice([90, 180, 270])
    if rnd.random() < 0.3:
        ajuste["px"] = rnd.choice([0.0, 0.1, 0.7, 1.0])
    if rnd.random() < 0.3:
        ajuste["py"] = rnd.choice([0.0, 0.3, 0.9, 1.0])
    info = {}
    with Image.open(os.path.join(pasta, "entrada", arq)) as im:
        im.load()
        pronta = ns["ajustar_vista"](im, cfg["largura"], cfg["altura"], cfg["zoom"], cfg["posicao"], cfg["tolerancia"],
                                     dict(ajuste), info)
    open(os.path.join(pasta, arq + ".raw"), "wb").write(pronta.tobytes())
    casos.append({"arq": arq, **cfg, "ajuste": ajuste, "caixa": list(info["caixa"]), "janela": list(info["janela"]),
                  "px": info["px"], "py": info["py"], "pode_x": info["pode_x"], "pode_y": info["pode_y"],
                  "borda": list(ns["_cor_da_borda"](info["imagem"]))})
json.dump(casos, open(os.path.join(pasta, "casos.json"), "w"))
print(len(casos), "casos")
