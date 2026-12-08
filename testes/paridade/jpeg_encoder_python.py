"""Paridade do gravador de JPEG: imagens sorteadas salvas pelo Pillow (quality, subsampling=0, optimize=True,
icc_profile) -> <pasta>/NNN.rgb (pixels crus) + NNN.jpg + casos.json.
Uso: python3 -I jpeg_encoder_python.py <pasta>"""
import json, os, random, sys
from PIL import Image, ImageDraw, ImageFilter
pasta = sys.argv[1]
os.makedirs(pasta, exist_ok=True)
rnd = random.Random(3)
casos = []
for n in range(40):
    w, h = rnd.choice([(8, 8), (13, 7), (64, 48), (101, 77), (928, 1152), (300, 451), (1, 1), (17, 300)])
    modo = "L" if n % 7 == 3 else "RGB"
    img = Image.new("RGB", (w, h), tuple(rnd.randrange(256) for _ in range(3)))
    d = ImageDraw.Draw(img)
    for _ in range(rnd.randrange(1, 30)):
        x0, y0 = rnd.randrange(w), rnd.randrange(h)
        d.rectangle([x0, y0, x0 + rnd.randrange(w), y0 + rnd.randrange(h)], fill=tuple(rnd.randrange(256) for _ in range(3)))
    if n % 3 == 0:
        img = Image.effect_noise((w, h), rnd.choice([10, 60, 120])).convert("RGB") if w * h > 1 else img
    if n % 4 == 1:
        img = img.filter(ImageFilter.GaussianBlur(2))
    img = img.convert(modo)
    q = rnd.choice([95, 95, 75, 50, 100, 10, 1, 85])
    icc = os.urandom(rnd.choice([0, 0, 300, 70000])) or None
    nome = f"{n:03d}"
    open(os.path.join(pasta, nome + ".raw"), "wb").write(img.tobytes())
    opcoes = {"icc_profile": icc} if icc else {}
    img.save(os.path.join(pasta, nome + ".jpg"), "JPEG", quality=q, subsampling=0, optimize=True, **opcoes)
    if icc:
        open(os.path.join(pasta, nome + ".icc"), "wb").write(icc)
    casos.append({"nome": nome, "w": w, "h": h, "canais": 1 if modo == "L" else 3, "q": q, "icc": bool(icc)})
json.dump(casos, open(os.path.join(pasta, "casos.json"), "w"))
print(len(casos), "casos")
