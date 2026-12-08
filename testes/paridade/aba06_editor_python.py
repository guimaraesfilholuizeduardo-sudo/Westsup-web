"""Paridade das ferramentas do editor "Conferir fundo branco": desenho do Pillow (polygon, line com largura,
ellipse) e varinha / contornar do motor PRECISO ORIGINAL (fundo_branco_preciso.py).
Grava em <pasta>: desenho.json + desenho.bin (todas as imagens L seguidas), e para cada foto NNN.rgb, NNN_v*.bin
(varinha), NNN_r*.bin (contornar) e fotos.json.
Uso: python3 -I aba06_editor_python.py "<WESTSUP.py>" <pasta> [fotos]
Depois: node aba06_editor.mjs <pasta>"""
import io, json, math, os, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "ferramentas"))
from secoes import secoes
todas = secoes(sys.argv[1])
pasta = sys.argv[2]
quantas = int(sys.argv[3]) if len(sys.argv) > 3 else 10
os.makedirs(pasta, exist_ok=True)
ns = {"__name__": "westsup_logica", "Image": Image}
nome = "abas/aba_06_fotos_e_vistas/fundo_branco_preciso.py"
exec(compile(todas[nome][2], nome, "exec"), ns)
motor = ns["_criar_motor_preciso"]()

rnd = random.Random(77)
rng = np.random.default_rng(77)

# ------------------------------------------------------------------ desenho
casos, blob = [], bytearray()


def coord(lim):
    r = rnd.random()
    if r < 0.1:
        return rnd.uniform(-30, lim + 30)
    if r < 0.4:
        return float(rnd.randrange(lim))
    return rnd.uniform(0, lim)


for k in range(1500):
    w, h = rnd.choice([(40, 30), (64, 64), (120, 90), (97, 141), (300, 220)])
    im = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(im)
    tipo = rnd.choice(["poligono", "poligono", "linha", "elipse", "pincel"])
    if tipo == "poligono":
        n = rnd.randrange(3, 14)
        if rnd.random() < 0.3:      # pontos na grade (com linhas horizontais e verticais)
            pts = [(float(rnd.randrange(-5, w + 5)), float(rnd.choice([rnd.randrange(h), 10, 20]))) for _ in range(n)]
        elif rnd.random() < 0.3:    # estrela / volta em torno de um centro
            cx, cy, r0 = rnd.uniform(0, w), rnd.uniform(0, h), rnd.uniform(3, max(w, h))
            pts = [(cx + r0 * rnd.uniform(0.3, 1) * math.cos(2 * math.pi * i / n),
                    cy + r0 * rnd.uniform(0.3, 1) * math.sin(2 * math.pi * i / n)) for i in range(n)]
        else:
            pts = [(coord(w), coord(h)) for _ in range(n)]
        if rnd.random() < 0.2:
            pts.append(pts[0])
        d.polygon(pts, fill=255)
        casos.append({"tipo": tipo, "w": w, "h": h, "pts": pts})
    elif tipo == "linha":
        xy = [coord(w), coord(h), coord(w), coord(h)]
        if rnd.random() < 0.2:
            xy[3] = xy[1]
        if rnd.random() < 0.1:
            xy[2], xy[3] = xy[0], xy[1]
        larg = rnd.choice([1, 1, 2, 3, 4, 5, 8, 13, 20, 41])
        d.line(xy, fill=255, width=larg)
        casos.append({"tipo": tipo, "w": w, "h": h, "xy": xy, "largura": larg})
    elif tipo == "elipse":
        x0, y0 = coord(w), coord(h)
        x1, y1 = x0 + rnd.uniform(0, w), y0 + rnd.uniform(0, h)
        if rnd.random() < 0.2:
            x1, y1 = x0 + rnd.randrange(4), y0 + rnd.randrange(4)
        d.ellipse((x0, y0, x1, y1), fill=255)
        casos.append({"tipo": tipo, "w": w, "h": h, "xy": [x0, y0, x1, y1]})
    else:                           # traço do pincel do editor (linha + bolinha, 255 e 0 alternando)
        fundo = rnd.choice([0, 255])
        im = Image.new("L", (w, h), fundo)
        d = ImageDraw.Draw(im)
        tracos = []
        for _ in range(rnd.randrange(1, 4)):
            tinta = rnd.choice([0, 255])
            raio = max(0.5, rnd.uniform(0.2, 25))
            ux, uy = coord(w), coord(h)
            ini = [ux, uy]
            pts = []
            for _ in range(rnd.randrange(2, 12)):
                mx, my = ux + rnd.uniform(-15, 15), uy + rnd.uniform(-15, 15)
                if (ux, uy) != (mx, my):
                    d.line((ux, uy, mx, my), fill=tinta, width=max(1, round(raio * 2)))
                d.ellipse((mx - raio, my - raio, mx + raio, my + raio), fill=tinta)
                pts.append([mx, my])
                ux, uy = mx, my
            tracos.append({"tinta": tinta, "raio": raio, "ini": ini, "pts": pts})
        casos.append({"tipo": tipo, "w": w, "h": h, "fundo": fundo, "tracos": tracos})
    casos[-1]["ini"] = len(blob)
    blob += im.tobytes()
json.dump(casos, open(os.path.join(pasta, "desenho.json"), "w"))
open(os.path.join(pasta, "desenho.bin"), "wb").write(bytes(blob))
print("desenho:", len(casos), "casos")


# ------------------------------------------------------------------ fotos (varinha / contornar)
def foto(w, h):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    base = np.array([rnd.uniform(215, 252) for _ in range(3)], np.float32)
    grad = 1 + rnd.uniform(-0.08, 0.08) * (xx / w - 0.5) + rnd.uniform(-0.1, 0.05) * (yy / h - 0.5)
    img = base[None, None] * grad[..., None]
    prod = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(prod)
    cx, cy = w * rnd.uniform(0.35, 0.65), h * rnd.uniform(0.35, 0.6)
    pw, ph = w * rnd.uniform(0.18, 0.35), h * rnd.uniform(0.2, 0.4)
    for _ in range(rnd.randrange(1, 5)):
        cor = (rnd.randrange(256), rnd.randrange(256), rnd.randrange(256), 255)
        x0, y0 = cx + rnd.uniform(-pw, pw * 0.3), cy + rnd.uniform(-ph, ph * 0.3)
        x1, y1 = x0 + rnd.uniform(pw * 0.3, pw), y0 + rnd.uniform(ph * 0.3, ph)
        (d.ellipse if rnd.random() < 0.5 else d.rectangle)([x0, y0, x1, y1], fill=cor)
    pa = np.asarray(prod, np.float32)
    alfa = pa[..., 3:4] / 255
    img = img * (1 - alfa) + pa[..., :3] * alfa
    img = img + rng.normal(0, rnd.uniform(0.5, 3.0), img.shape)
    im = Image.fromarray(np.clip(np.round(img), 0, 255).astype(np.uint8), "RGB")
    if rnd.random() < 0.5:
        im = im.filter(ImageFilter.GaussianBlur(0.7))
    b = io.BytesIO()
    im.save(b, "JPEG", quality=90)
    return Image.open(io.BytesIO(b.getvalue())).convert("RGB"), (cx, cy, pw, ph)


fotos = []
for k in range(quantas):
    w, h = rnd.choice([(400, 300), (300, 420), (640, 480), (800, 600)])
    img, (cx, cy, pw, ph) = foto(w, h)
    arq = f"{k:03d}"
    open(os.path.join(pasta, arq + ".rgb"), "wb").write(img.tobytes())
    vs, rs = [], []
    for j in range(6):
        x, y = rnd.uniform(-5, w + 5), rnd.uniform(-5, h + 5)
        if j % 2:
            x, y = cx + rnd.uniform(-pw, pw) * 0.5, cy + rnd.uniform(-ph, ph) * 0.5
        sens = rnd.choice([1, 15, 30, 50, 50, 70, 100, 37])
        m = motor.varinha(img, x, y, sens)
        open(os.path.join(pasta, f"{arq}_v{j}.bin"), "wb").write(m.tobytes())
        vs.append({"x": x, "y": y, "sens": sens})
    for j in range(3):
        n = rnd.randrange(3, 12)
        folga = rnd.uniform(1.0, 1.8) if j < 2 else rnd.uniform(0.02, 0.2)
        pts = [(cx + pw * folga * math.cos(2 * math.pi * i / n) + rnd.uniform(-5, 5),
                cy + ph * folga * math.sin(2 * math.pi * i / n) + rnd.uniform(-5, 5)) for i in range(n)]
        sens = rnd.choice([30, 50, 70])
        m, aviso = motor.recortar(img, pts, sens)
        open(os.path.join(pasta, f"{arq}_r{j}.bin"), "wb").write(m.tobytes())
        rs.append({"pts": pts, "sens": sens, "aviso": aviso})
    fotos.append({"arq": arq, "w": w, "h": h, "varinha": vs, "recortar": rs})
    print(arq, w, h, [r["aviso"][:20] for r in rs], flush=True)
json.dump(fotos, open(os.path.join(pasta, "fotos.json"), "w"), ensure_ascii=False)
