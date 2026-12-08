"""Paridade do Enquadrar (logica_enquadrar.py): fotos sorteadas (JPG com perfil de cor e orientação EXIF, cinza,
PNG com transparência/paleta, TIFF, bordas brancas) passam por enquadrar_no_fundo + salvar_enquadrada ORIGINAIS.
Grava <pasta>/entrada/*, <pasta>/py/* (arquivos salvos), <pasta>/NNN.raw (pixels do quadro) e casos.json.
Uso: python3 -I aba06_enquadrar_python.py "<WESTSUP.py>" <pasta>
Depois: node aba06_enquadrar.mjs <pasta> && python3 -I aba06_enquadrar_python.py --conferir <pasta>"""
import json, os, random, re, sys
from PIL import Image, ImageDraw, ImageFilter

if sys.argv[1] == "--conferir":            # o JS gravou <pasta>/js/*: confere os pixels dos que não são JPG
    pasta = sys.argv[2]
    ruins = 0
    for c in json.load(open(os.path.join(pasta, "casos.json"))):
        a = Image.open(os.path.join(pasta, "py", c["saida"]))
        b = Image.open(os.path.join(pasta, "js", c["saida"]))
        if a.convert("RGB").tobytes() != b.convert("RGB").tobytes() or a.info.get("icc_profile") != b.info.get("icc_profile"):
            ruins += 1
            print("✗ pixels/ICC diferentes:", c["saida"])
    print("conferência de arquivos:", "ok" if not ruins else f"{ruins} diferentes")
    sys.exit(1 if ruins else 0)

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "ferramentas"))
from secoes import secoes
todas = secoes(sys.argv[1])
pasta = sys.argv[2]
for sub in ("entrada", "py", "js"):
    os.makedirs(os.path.join(pasta, sub), exist_ok=True)
ns = {"re": re, "os": os, "__name__": "westsup_logica"}
nome = "abas/aba_06_fotos_e_vistas/logica_enquadrar.py"
exec(compile(todas[nome][2], nome, "exec"), ns)

rnd = random.Random(11)
cor = lambda: tuple(rnd.randrange(256) for _ in range(3))


def foto(w, h, borda):
    img = Image.new("RGB", (w, h), (255, 255, 255) if borda else cor())
    d = ImageDraw.Draw(img)
    m = (w // 5, h // 6) if borda else (0, 0)
    for _ in range(rnd.randrange(1, 25)):
        x0, y0 = rnd.randrange(m[0], w - m[0]), rnd.randrange(m[1], h - m[1])
        d.ellipse([x0, y0, min(w - 1 - m[0], x0 + rnd.randrange(w)), min(h - 1 - m[1], y0 + rnd.randrange(h))], fill=cor())
    if rnd.random() < 0.4:
        img = img.filter(ImageFilter.GaussianBlur(rnd.choice([1, 3])))
    if borda and rnd.random() < 0.5:          # borda quase branca (acima do limite 245)
        d = ImageDraw.Draw(img)
        d.rectangle([0, 0, w - 1, 2], fill=(250, 248, 252))
    return img


casos = []
for n in range(60):
    w, h = rnd.choice([(400, 600), (1200, 900), (300, 300), (1, 1), (3, 200), (731, 517), (2000, 1500)])
    tipo = rnd.choice(["jpg", "jpg", "jpg_icc_exif", "jpg_l", "png_rgba", "png_p", "png_la", "png_icc", "tif", "branca"])
    img = foto(w, h, rnd.random() < 0.6)
    arq = f"{n:03d}"
    icc = os.urandom(rnd.choice([400, 3000]))
    if tipo == "branca":
        img = Image.new("RGB", (w, h), (255, 255, 255)); arq += ".JPG"
        img.save(os.path.join(pasta, "entrada", arq), quality=92)
    elif tipo.startswith("jpg"):
        arq += rnd.choice([".jpg", ".jpeg", ".JPG"])
        opc = {"quality": rnd.choice([75, 92, 100])}
        if tipo == "jpg_icc_exif":
            ex = Image.Exif(); ex[274] = rnd.choice([1, 3, 6, 8, 2, 5])
            opc.update(icc_profile=icc, exif=ex.tobytes())
        if tipo == "jpg_l":
            img = img.convert("L")
        img.save(os.path.join(pasta, "entrada", arq), "JPEG", **opc)
    elif tipo.startswith("png"):
        arq += ".png"
        if tipo == "png_rgba":
            a = Image.new("L", (w, h), 0); ImageDraw.Draw(a).ellipse([w // 8, h // 8, w * 7 // 8, h * 7 // 8], fill=255)
            a = a.filter(ImageFilter.GaussianBlur(4)); img = img.copy(); img.putalpha(a)
        elif tipo == "png_p":
            img = img.quantize(16); img.info["transparency"] = 0
        elif tipo == "png_la":
            img = img.convert("LA")
        opc = {"icc_profile": icc} if tipo == "png_icc" else {}
        if tipo == "png_p":
            opc["transparency"] = 0
        img.save(os.path.join(pasta, "entrada", arq), "PNG", **opc)
    else:
        arq += ".tif"
        img.save(os.path.join(pasta, "entrada", arq), "TIFF", icc_profile=icc)
    cfg = {"largura": rnd.choice([928, 1080, 500, 101, 1]), "altura": rnd.choice([1152, 1350, 500, 77, 1]),
           "pct_largura": rnd.choice([63, 69, 100, 120, 50.5, 1]), "pct_altura": rnd.choice([69, 63, 100, 33.3, 1]),
           "fundo": rnd.choice(["#ffffff", "#FFFFFF", "f0e0d0", "#000000", " #12ab9C "]),
           "formato": rnd.choice(["Igual à original", "Igual à original", "JPG", "PNG"]),
           "qualidade": rnd.choice([95, 95, 80, 100, 60]), "cortar": rnd.random() < 0.8}
    with Image.open(os.path.join(pasta, "entrada", arq)) as im:
        icc_lido = im.info.get("icc_profile")
        im.load()
        quadro = ns["enquadrar_no_fundo"](im, cfg["largura"], cfg["altura"], cfg["pct_largura"], cfg["pct_altura"],
                                          ns["_cor_rgb"](cfg["fundo"]), cfg["cortar"])
    salvo = ns["salvar_enquadrada"](quadro, arq, os.path.join(pasta, "py"), cfg["formato"], cfg["qualidade"], icc_lido)
    open(os.path.join(pasta, arq + ".raw"), "wb").write(quadro.tobytes())
    casos.append({"arq": arq, "saida": os.path.basename(salvo), **cfg})
json.dump(casos, open(os.path.join(pasta, "casos.json"), "w"))
print(len(casos), "casos")
