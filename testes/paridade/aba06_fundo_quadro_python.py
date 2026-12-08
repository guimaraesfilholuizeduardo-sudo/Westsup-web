"""Paridade do caminho completo do fundo branco (logica_fundo_branco.py) a partir do ARQUIVO da foto:
analisar_fundo_arquivo (draft do JPG, thumbnail BOX 1600, detectar), enquadrar_com_fundo_branco (troca o
fundo e enquadra, com redução LANCZOS) e desenhar_selecao.
Grava <pasta>/NNN.jpg|png (entrada), NNN_m.bin (seleção), NNN_q.rgb (quadro pronto), NNN_s.rgb (seleção
desenhada numa miniatura) e casos.json.
Uso: python3 -I aba06_fundo_quadro_python.py "<WESTSUP.py>" <pasta> [quantas]
Depois: node aba06_fundo_quadro.mjs <pasta>"""
import io, json, os, random, re, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "ferramentas"))
from secoes import secoes
todas = secoes(sys.argv[1])
pasta = sys.argv[2]
quantas = int(sys.argv[3]) if len(sys.argv) > 3 else 8
os.makedirs(pasta, exist_ok=True)
ns = {"__name__": "westsup_logica", "re": re, "os": os, "Image": Image}
for nome in ("logica_enquadrar.py", "fundo_branco_simples.py", "fundo_branco_preciso.py", "logica_fundo_branco.py"):
    nome = "abas/aba_06_fotos_e_vistas/" + nome
    exec(compile(todas[nome][2], nome, "exec"), ns)
assert ns["motor_preciso"]() is not None

rnd = random.Random(77)
rng = np.random.default_rng(77)


def foto(w, h):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    base = np.array([rnd.uniform(200, 245)] * 3, np.float32) + np.array([rnd.uniform(-6, 6) for _ in range(3)], np.float32)
    img = base[None, None] * (1 - 0.08 * (yy / h))[..., None]
    sombra = Image.new("L", (w, h), 0)
    cx, cy, pw, ph = w * 0.5, h * 0.5, w * rnd.uniform(0.15, 0.3), h * rnd.uniform(0.2, 0.35)
    ImageDraw.Draw(sombra).ellipse([cx - pw, cy + ph * 0.7, cx + pw, cy + ph * 1.2], fill=90)
    s = np.asarray(sombra.filter(ImageFilter.GaussianBlur(w / 80)), np.float32) / 255
    img = img * (1 - 0.45 * s[..., None])
    prod = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(prod)
    for _ in range(rnd.randrange(1, 4)):
        cor = (rnd.randrange(256), rnd.randrange(256), rnd.randrange(256), 255)
        x0, y0 = cx + rnd.uniform(-pw, 0), cy + rnd.uniform(-ph, 0)
        (d.ellipse if rnd.random() < 0.5 else d.rectangle)([x0, y0, x0 + rnd.uniform(pw * 0.5, pw), y0 + rnd.uniform(ph * 0.5, ph * 1.2)], fill=cor)
    pa = np.asarray(prod, np.float32)
    a = pa[..., 3:4] / 255
    img = img * (1 - a) + pa[..., :3] * a + rng.normal(0, 1.5, img.shape)
    return Image.fromarray(np.clip(np.round(img), 0, 255).astype(np.uint8), "RGB")


casos = []
for k in range(quantas):
    w, h = rnd.choice([(2400, 1800), (1800, 2400), (3000, 2000), (1200, 1500), (900, 700)])
    img = foto(w, h)
    arq = f"{k:03d}." + ("jpg" if k % 4 else "png")
    caminho = os.path.join(pasta, arq)
    if arq.endswith("jpg"):
        img.save(caminho, quality=92)
    else:
        img.save(caminho)
    sens, vaos = rnd.choice([50, 40, 65]), False
    r = ns["analisar_fundo_arquivo"](caminho, sens, vaos)
    mascara = r["mascara"]
    cfg = dict(largura=rnd.choice([928, 1080, 600]), altura=rnd.choice([1152, 1350, 600]),
               pct_largura=rnd.choice([63, 80]), pct_altura=rnd.choice([69, 90]),
               fundo=rnd.choice([(255, 255, 255), (245, 240, 230)]), cortar_bordas=rnd.random() < 0.7)
    with Image.open(caminho) as im:
        im.load()
        quadro = ns["enquadrar_com_fundo_branco"](im, mascara, cfg["largura"], cfg["altura"], cfg["pct_largura"],
                                                 cfg["pct_altura"], cfg["fundo"], cfg["cortar_bordas"])
        mini = ns["_foto_em_pe_rgb"](im)
        mini.thumbnail((420, 380), Image.LANCZOS)
    sel = ns["desenhar_selecao"](mini, mascara)
    open(os.path.join(pasta, f"{k:03d}_m.bin"), "wb").write(mascara.tobytes())
    open(os.path.join(pasta, f"{k:03d}_q.rgb"), "wb").write(quadro.convert("RGB").tobytes())
    open(os.path.join(pasta, f"{k:03d}_s.rgb"), "wb").write(sel.tobytes())
    casos.append({"arq": arq, "n": f"{k:03d}", "sens": sens, "vaos": vaos, "cfg": cfg, "status": r["status"],
                  "mw": mascara.width, "mh": mascara.height, "qw": quadro.width, "qh": quadro.height,
                  "sw": sel.width, "sh": sel.height})
    print(arq, w, h, r["status"], cfg, flush=True)
json.dump(casos, open(os.path.join(pasta, "casos.json"), "w"), indent=0)
