# Gera JPEGs variados e, para cada um, os pixels do Pillow com draft 1/1, 1/2, 1/4, 1/8
# e a miniatura de abrir_miniatura (220). Uso: python3 aba06_jpeg_python.py <pasta> <WESTSUP.py>
import io, json, os, sys, random
from PIL import Image, ImageFilter, ImageOps
pasta = sys.argv[1]
os.makedirs(pasta, exist_ok=True)
random.seed(7)

def foto(w, h, semente):
    rnd = random.Random(semente)
    img = Image.new("RGB", (w, h))
    px = img.load()
    cx, cy = rnd.random() * w, rnd.random() * h
    for y in range(h):
        for x in range(w):
            d = ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5
            px[x, y] = (int(128 + 120 * ((x * 7 + y * 3) % 97) / 97) % 256,
                        int(d) % 256, (x * y // 13 + rnd.randrange(30)) % 256)
    return img.filter(ImageFilter.GaussianBlur(rnd.choice([0, 1, 3])))

casos = []
n = 0
for (w, h) in [(37, 29), (333, 211), (901, 657), (1203, 897), (1777, 1903), (3600, 1000)]:
    base = foto(w, h, n)
    for sub in [0, 1, 2]:  # 4:4:4, 4:2:2, 4:2:0
        for prog in [False, True]:
            for extra in [{}, {"restart_marker_blocks": 3}] if (w < 1000 and not prog) else [{}]:
                q = random.choice([60, 85, 95, 100])
                nome = f"j{n:03d}.jpg"; n += 1
                try:
                    base.save(os.path.join(pasta, nome), "JPEG", quality=q, subsampling=sub, progressive=prog, **extra)
                except OSError:
                    print("falhou", nome, w, h, q, sub, prog, extra)
                    continue
                casos.append(nome)
    nome = f"j{n:03d}.jpg"; n += 1
    try:
        base.convert("L").save(os.path.join(pasta, nome), "JPEG", quality=90, progressive=(w % 2 == 1)); casos.append(nome)
    except OSError:
        print("falhou cinza", nome, w, h)
# orientação EXIF
base = foto(1000, 600, 99)
for o in range(1, 9):
    ex = Image.Exif(); ex[274] = o
    nome = f"o{o}.jpg"; base.save(os.path.join(pasta, nome), "JPEG", quality=90, exif=ex.tobytes()); casos.append(nome)
# PNG com transparência e paleta
rgba = foto(500, 400, 5).convert("RGBA"); a = Image.linear_gradient("L").resize((500, 400)); rgba.putalpha(a)
rgba.save(os.path.join(pasta, "p_rgba.png")); casos.append("p_rgba.png")
foto(700, 300, 6).quantize(64).save(os.path.join(pasta, "p_pal.png")); casos.append("p_pal.png")
foto(260, 900, 7).convert("L").save(os.path.join(pasta, "p_l.png")); casos.append("p_l.png")

def abrir_miniatura(caminho, tamanho=220):
    img = Image.open(caminho)
    try:
        img.draft("RGB", (tamanho * 2, tamanho * 2))
    except Exception:
        pass
    img = ImageOps.exif_transpose(img)
    if img.mode in ("RGBA", "LA", "P"):
        img = img.convert("RGBA")
        fundo = Image.new("RGBA", img.size, (255, 255, 255, 255))
        fundo.alpha_composite(img)
        img = fundo
    img = img.convert("RGB")
    img.thumbnail((tamanho, tamanho))
    return img

saida = {}
for nome in casos:
    c = os.path.join(pasta, nome)
    r = {}
    if nome.endswith(".jpg") and nome.startswith("j"):
        for s in [1, 2, 4, 8]:
            im = Image.open(c)
            if s > 1:
                im.draft(im.mode, (im.size[0] // s, im.size[1] // s))
            im.load()
            open(os.path.join(pasta, f"{nome}.d{s}.raw"), "wb").write(im.tobytes())
            r[f"d{s}"] = [im.size[0], im.size[1], im.mode]
    m = abrir_miniatura(c)
    open(os.path.join(pasta, f"{nome}.mini.raw"), "wb").write(m.tobytes())
    r["mini"] = [m.size[0], m.size[1]]
    saida[nome] = r
json.dump(saida, open(os.path.join(pasta, "casos.json"), "w"))
print(len(casos), "casos")
