"""Paridade do fundo branco PRECISO (fundo_branco_preciso.py): fotos de estúdio sorteadas (fundo com degradê,
vinheta, sombra, produto colorido/neutro, JPG) passam por detectar() e aplicar() ORIGINAIS.
Grava <pasta>/NNN.rgb (pixels da foto), <pasta>/NNN_m.bin (máscara), <pasta>/NNN_a.rgb / NNN_aa.bin
(foto com o fundo trocado e alfa) e <pasta>/casos.json.
Uso: python3 -I aba06_fundo_python.py "<WESTSUP.py>" <pasta> [quantas]
Depois: node aba06_fundo.mjs <pasta>"""
import io, json, os, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "ferramentas"))
from secoes import secoes
todas = secoes(sys.argv[1])
pasta = sys.argv[2]
quantas = int(sys.argv[3]) if len(sys.argv) > 3 else 24
os.makedirs(pasta, exist_ok=True)
ns = {"__name__": "westsup_logica", "Image": Image}
nome = "abas/aba_06_fotos_e_vistas/fundo_branco_preciso.py"
exec(compile(todas[nome][2], nome, "exec"), ns)
motor = ns["_criar_motor_preciso"]()

rnd = random.Random(2026)
rng = np.random.default_rng(2026)


def foto(w, h):
    """Foto de estúdio sintética."""
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    base = np.array([rnd.uniform(215, 252), rnd.uniform(215, 252), rnd.uniform(215, 252)], np.float32)
    base = base * 0.4 + base.mean() * 0.6
    grad = 1 + rnd.uniform(-0.08, 0.08) * (xx / w - 0.5) + rnd.uniform(-0.1, 0.05) * (yy / h - 0.5)
    vinheta = 1 - rnd.uniform(0, 0.12) * (((xx / w - 0.5) ** 2 + (yy / h - 0.5) ** 2) * 2)
    img = base[None, None] * (grad * vinheta)[..., None]
    # produto (desenhado numa camada própria, com sombra embaixo)
    prod = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(prod)
    cx, cy = w * rnd.uniform(0.35, 0.65), h * rnd.uniform(0.35, 0.6)
    pw, ph = w * rnd.uniform(0.18, 0.4), h * rnd.uniform(0.2, 0.45)
    sombra = Image.new("L", (w, h), 0)
    ds = ImageDraw.Draw(sombra)
    ds.ellipse([cx - pw * 0.9, cy + ph * 0.6, cx + pw * 0.9, cy + ph * 1.15], fill=int(rnd.uniform(40, 110)))
    sombra = np.asarray(sombra.filter(ImageFilter.GaussianBlur(rnd.uniform(4, 14))), np.float32) / 255
    img = img * (1 - 0.5 * sombra[..., None])
    for _ in range(rnd.randrange(1, 5)):
        neutro = rnd.random() < 0.3
        if neutro:
            v = rnd.uniform(120, 235)
            cor = (int(v), int(v), int(v + rnd.uniform(-4, 4)), 255)
        else:
            cor = (rnd.randrange(256), rnd.randrange(256), rnd.randrange(256), 255)
        x0, y0 = cx + rnd.uniform(-pw, pw * 0.3), cy + rnd.uniform(-ph, ph * 0.3)
        x1, y1 = x0 + rnd.uniform(pw * 0.3, pw), y0 + rnd.uniform(ph * 0.3, ph)
        (d.ellipse if rnd.random() < 0.5 else d.rectangle)([x0, y0, x1, y1], fill=cor)
    if rnd.random() < 0.5:     # alça fina
        d.line([cx - pw, cy - ph, cx - pw * 0.2, cy - ph * 1.3], fill=(90, 90, 95, 255), width=rnd.randrange(2, 6))
    pa = np.asarray(prod, np.float32)
    alfa = pa[..., 3:4] / 255
    # brilho no produto
    luz = (1 + 0.25 * np.exp(-(((xx - cx) / pw) ** 2 + ((yy - cy + ph * 0.3) / ph) ** 2) * 3))[..., None]
    img = img * (1 - alfa) + np.clip(pa[..., :3] * luz, 0, 255) * alfa
    img = img + rng.normal(0, rnd.uniform(0.5, 3.0), img.shape)
    im = Image.fromarray(np.clip(np.round(img), 0, 255).astype(np.uint8), "RGB")
    if rnd.random() < 0.5:
        im = im.filter(ImageFilter.GaussianBlur(0.7))
    b = io.BytesIO()
    im.save(b, "JPEG", quality=rnd.choice([80, 90, 95]))
    return Image.open(io.BytesIO(b.getvalue())).convert("RGB")


casos = []
for k in range(quantas):
    w, h = rnd.choice([(400, 300), (300, 420), (640, 480), (512, 512), (800, 600), (1200, 900), (1067, 1600)])
    img = foto(w, h)
    sens = rnd.choice([50, 50, 30, 70, 15, 90])
    vaos = rnd.random() < 0.25
    r = motor.detectar(img, sens, vaos)
    arq = f"{k:03d}"
    open(os.path.join(pasta, arq + ".rgb"), "wb").write(img.tobytes())
    open(os.path.join(pasta, arq + "_m.bin"), "wb").write(r["mascara"].tobytes())
    # aplicar numa foto 1,5x maior (a máscara é ampliada) com uma cor de fundo
    cor = rnd.choice([(255, 255, 255), (250, 248, 240), (230, 235, 255)])
    grande = img.resize((int(w * 1.5), int(h * 1.5)), Image.BICUBIC)
    open(os.path.join(pasta, arq + "_g.rgb"), "wb").write(grande.tobytes())
    saida, alfa = motor.aplicar(grande, r["mascara"], cor)
    open(os.path.join(pasta, arq + "_a.rgb"), "wb").write(saida.tobytes())
    open(os.path.join(pasta, arq + "_aa.bin"), "wb").write(alfa.tobytes())
    casos.append({"arq": arq, "w": w, "h": h, "gw": grande.width, "gh": grande.height, "sens": sens, "vaos": vaos,
                  "cor": cor, "status": r["status"], "codigos": sorted(r["codigos"]), "motivo": r["motivo"],
                  "cor_fundo": list(r["cor"]), "sens_usada": r["sens_usada"]})
    print(arq, w, h, sens, r["status"], r["motivo"][:60], flush=True)
json.dump(casos, open(os.path.join(pasta, "casos.json"), "w"), ensure_ascii=False, indent=0)
