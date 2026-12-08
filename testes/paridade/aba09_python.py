"""Paridade da aba 09 (Engordando Imagens): gera um acervo de imagens com o Pillow e roda as funções
ORIGINAIS do WESTSUP sobre ele. O enchimento aleatório é trocado por bytes fixos (0xAB) para dar para
comparar byte a byte com o JS.

Uso: python -I aba09_python.py "<WESTSUP.py>" <pasta do acervo> > saida.json
"""
import hashlib, io, json, os, random, struct, sys, zlib, datetime as _dt
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "ferramentas"))
from secoes import secoes
from PIL import Image, ImageCms

MINIMOS = [1, 1000, 1500, 4096, 65536, 65537, 65538, 65540, 65541, 131074, 131075, 204800, 300001]


def carregar(caminho):
    todas = secoes(caminho)
    ns = {"os": os, "io": io, "struct": struct, "zlib": zlib, "_dt": _dt, "__name__": "westsup_logica"}
    exec(compile(todas["abas/aba_09_engordando_imagens/logica.py"][2], "aba09", "exec"), ns)
    ns["_enchimento"] = lambda qtd: b"\xab" * max(0, qtd)
    return ns


def gerar_acervo(pasta):
    os.makedirs(pasta, exist_ok=True)
    rnd = random.Random(9)
    srgb = ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB")).tobytes()

    def imagem(modo, w, h):
        img = Image.new("RGBA", (w, h))
        img.putdata([(rnd.randrange(256), rnd.randrange(256), rnd.randrange(256), rnd.choice((0, 128, 255, 255)))
                     for _ in range(w * h)])
        if modo == "P":
            return img.convert("RGB").convert("P", palette=Image.ADAPTIVE)
        return img.convert(modo)

    exif = Image.Exif()
    exif[0x0112] = 6
    exif[0x0131] = "WESTSUP teste"
    arquivos = []

    def salvar(nome, img, fmt, **kw):
        caminho = os.path.join(pasta, nome)
        img.save(caminho, fmt, **kw)
        arquivos.append(nome)

    for n, (w, h) in enumerate([(1, 1), (17, 9), (64, 48), (130, 70)]):
        salvar(f"rgb{n}.jpg", imagem("RGB", w, h), "JPEG", quality=90)
        salvar(f"l{n}.jpg", imagem("L", w, h), "JPEG")
        salvar(f"meta{n}.jpg", imagem("RGB", w, h), "JPEG", dpi=(300, 300), exif=exif.tobytes(), icc_profile=srgb)
        salvar(f"cmyk{n}.jpg", imagem("CMYK", w, h), "JPEG")
        salvar(f"prog{n}.jpg", imagem("RGB", w, h), "JPEG", progressive=True)
        salvar(f"rgba{n}.png", imagem("RGBA", w, h), "PNG")
        salvar(f"rgb{n}.png", imagem("RGB", w, h), "PNG", dpi=(150, 150), icc_profile=srgb)
        salvar(f"l{n}.png", imagem("L", w, h), "PNG")
        salvar(f"la{n}.png", imagem("LA", w, h), "PNG")
        salvar(f"p{n}.png", imagem("P", w, h), "PNG")
        salvar(f"um{n}.png", imagem("1", w, h), "PNG")
        salvar(f"i16_{n}.png", imagem("L", w, h).convert("I;16"), "PNG")
        salvar(f"rgb{n}.webp", imagem("RGB", w, h), "WEBP", quality=80)
        salvar(f"rgba{n}.webp", imagem("RGBA", w, h), "WEBP", lossless=True)
        salvar(f"meta{n}.webp", imagem("RGB", w, h), "WEBP", icc_profile=srgb, exif=exif.tobytes())
        salvar(f"p{n}.gif", imagem("P", w, h), "GIF")
        salvar(f"rgb{n}.bmp", imagem("RGB", w, h), "BMP")
        salvar(f"p{n}.bmp", imagem("P", w, h), "BMP")
        salvar(f"l{n}.bmp", imagem("L", w, h), "BMP")
        salvar(f"rgba{n}.bmp", imagem("RGBA", w, h), "BMP")
        salvar(f"rgb{n}.tif", imagem("RGB", w, h), "TIFF", dpi=(72, 72))
        salvar(f"rgba{n}.tif", imagem("RGBA", w, h), "TIFF", compression="tiff_lzw")
        salvar(f"l{n}.tif", imagem("L", w, h), "TIFF", compression="tiff_deflate")
        salvar(f"pb{n}.tif", imagem("RGB", w, h), "TIFF", compression="packbits")
    # animações e várias imagens
    quadros = [imagem("RGB", 40, 30) for _ in range(3)]
    salvar("anim.gif", quadros[0], "GIF", save_all=True, append_images=quadros[1:])
    salvar("anim.webp", quadros[0], "WEBP", save_all=True, append_images=quadros[1:])
    salvar("anim.png", quadros[0], "PNG", save_all=True, append_images=quadros[1:])
    salvar("multi.tif", quadros[0], "TIFF", save_all=True, append_images=quadros[1:])
    salvar("duas.mpo", quadros[0], "MPO", save_all=True, append_images=quadros[1:2])
    salvar("rgb.avif", imagem("RGB", 33, 21), "AVIF")
    # arquivos estragados / que não são imagem
    lixo = {"texto.jpg": b"isto nao e imagem", "vazio.png": b"", "cortado.jpg": open(os.path.join(pasta, "rgb2.jpg"), "rb").read()[:40],
            "cortado.png": open(os.path.join(pasta, "rgb2.png"), "rb").read()[:20], "so_cab.webp": b"RIFF\x00\x00\x00\x00WEBPXXXX"}
    for nome, dados in lixo.items():
        with open(os.path.join(pasta, nome), "wb") as f:
            f.write(dados)
        arquivos.append(nome)
    return arquivos


def main():
    ns = carregar(sys.argv[1])
    pasta = sys.argv[2]
    arquivos = gerar_acervo(pasta)
    saida = {"arquivos": arquivos, "info": {}, "engordar": [], "pillow": {}, "textos": {}}
    for nome in arquivos:
        caminho = os.path.join(pasta, nome)
        saida["info"][nome] = ns["ler_info"](caminho)
        try:
            with Image.open(caminho) as img:
                saida["pillow"][nome] = {"modo": img.mode, "quadros": getattr(img, "n_frames", 1),
                                         "dpi": [float(x) for x in img.info["dpi"]] if "dpi" in img.info else None,
                                         "icc": hashlib.sha256(img.info["icc_profile"]).hexdigest() if img.info.get("icc_profile") else None,
                                         "exif": hashlib.sha256(img.info["exif"]).hexdigest() if isinstance(img.info.get("exif"), bytes) else None}
        except Exception:
            saida["pillow"][nome] = None
    # enchimento: cada arquivo passa como se já estivesse no formato de cada saída
    for nome in arquivos:
        dados = open(os.path.join(pasta, nome), "rb").read()
        for fmt in ns["FORMATOS_SAIDA"]:
            for minimo in MINIMOS:
                larg, alt, alfa = 0, 0, False
                if fmt == "WEBP":
                    try:
                        with Image.open(io.BytesIO(dados)) as img:
                            larg, alt = img.size
                            alfa = "A" in img.mode
                    except Exception:
                        pass
                try:
                    r = ns["engordar_bytes"](dados, fmt, minimo, larg, alt, alfa)
                    res = {"tam": len(r), "sha": hashlib.sha256(r).hexdigest()}
                except Exception as e:
                    res = {"erro": e.__class__.__name__}
                saida["engordar"].append({"nome": nome, "fmt": fmt, "minimo": minimo, "larg": larg, "alt": alt, "alfa": alfa, "res": res})
    # textos
    rnd = random.Random(5)
    tamanhos = [0, 1, 255, 256, 512, 768, 1023, 1024, 1536, 2560, 51251, 52531, 204800, 10 ** 9] + [rnd.randrange(10 ** 8) for _ in range(3000)]
    saida["textos"]["texto_kb"] = [[t, ns["texto_kb"](t)] for t in tamanhos]
    entradas = ["200", " 200 ", "200,5", "0", "-1", "1e3", "1E3", "1_000", "_1", "1__0", ".5", "5.", "inf", "nan", "Infinity",
                "1048576", "1048577", "1048576.0001", "abc", "", "  ", "２００", "٣", "1,2,3", "0,0004", "0.0004882", "0,00048828125",
                "1e-3", "+7", "++7", "1 000", "0x10", "١٢٫٣", "0.25", "1.0009765625", "1e400", "-inf"]
    entradas += [f"{rnd.random() * 2000:.{rnd.randrange(6)}f}".replace(".", rnd.choice(".,")) for _ in range(2000)]

    def minimo(texto):
        try:
            valor = float(texto.strip().replace(",", "."))
        except ValueError:
            return None
        if not 0 < valor <= 1024 * 1024:
            return None
        return int(round(valor * ns["BYTES_POR_KB"]))
    saida["textos"]["minimo"] = [[e, minimo(e)] for e in entradas]
    json.dump(saida, sys.stdout, ensure_ascii=False)


main()
