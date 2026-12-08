"""Confere as conversões feitas pelo site (aba09_conversao.mjs) contra o converter_bytes ORIGINAL do WESTSUP.

Para cada imagem e formato: o Python converte com o Pillow, o site converteu no Chrome; os dois arquivos
são abertos pelo Pillow e os pixels comparados (em RGBA). PNG, WEBP, BMP e TIFF têm de dar pixels
IGUAIS; JPG (com perda nos dois lados) mostra a maior diferença por canal. Também compara avisos,
"convertida", perfil de cor, EXIF e DPI.

Uso: python -I aba09_pixels.py "<WESTSUP.py>" <acervo> <saída do site>
"""
import io, json, os, struct, sys, zlib, datetime as _dt
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "ferramentas"))
from secoes import secoes
from PIL import Image, ImageChops

todas = secoes(sys.argv[1])
ns = {"os": os, "io": io, "struct": struct, "zlib": zlib, "_dt": _dt, "__name__": "x"}
exec(compile(todas["abas/aba_09_engordando_imagens/logica.py"][2], "aba09", "exec"), ns)
acervo, saida = sys.argv[2], sys.argv[3]
site = json.load(open(os.path.join(saida, "resultados.json"), encoding="utf-8"))


def rgba(dados):
    with Image.open(io.BytesIO(dados)) as img:
        img.load()
        meta = (img.info.get("icc_profile") or None, img.info.get("exif") or None,
                tuple(round(float(x), 2) for x in img.info["dpi"]) if "dpi" in img.info else None)
        if img.mode in ("I;16", "I"):
            img = img.point(lambda v: v / 256).convert("L") if img.mode == "I" else img.convert("L")
        return img.convert("RGBA"), img.mode, meta


falhas, ok, jpg_dif = [], 0, 0
for nome in sorted(site):
    for fmt, r in site[nome].items():
        caminho = os.path.join(acervo, nome)
        try:
            py_dados, py_conv, py_avisos = ns["converter_bytes"](caminho, fmt)
        except Exception as e:
            py_dados = None
            py_erro = e.__class__.__name__
        if py_dados is None:
            if "erro" not in r:
                falhas.append((nome, fmt, f"Python deu erro ({py_erro}) e o site não"))
            else:
                ok += 1
            continue
        if "erro" in r:
            falhas.append((nome, fmt, "site deu erro: " + r["erro"]))
            continue
        js_dados = open(os.path.join(saida, f"{nome}__{fmt}"), "rb").read()
        problemas = []
        if r["convertida"] != py_conv:
            problemas.append(f"convertida py={py_conv} js={r['convertida']}")
        if r["avisos"] != py_avisos:
            problemas.append(f"avisos py={py_avisos} js={r['avisos']}")
        if not py_conv:
            if js_dados != py_dados:
                problemas.append("bytes diferentes sem conversão")
        else:
            a, ma, meta_a = rgba(py_dados)
            b, mb, meta_b = rgba(js_dados)
            if a.size != b.size:
                problemas.append(f"tamanho {a.size} x {b.size}")
            else:
                if fmt == "WEBP":
                    # o libwebp do Pillow troca a cor dos pixels 100% transparentes (invisíveis): compara só o visível
                    def visivel(img):
                        preto = Image.new("RGBA", img.size, (0, 0, 0, 0))
                        return Image.composite(img, preto, img.getchannel("A").point(lambda v: 255 if v else 0))
                    a, b = visivel(a), visivel(b)
                dif = ImageChops.difference(a, b).getextrema()
                maior = max(x[1] for x in dif)
                if fmt == "JPG":
                    jpg_dif = max(jpg_dif, maior)
                    if maior > 6:
                        problemas.append(f"JPG difere até {maior}")
                elif maior:
                    problemas.append(f"pixels diferentes (até {maior}); modos py={ma} js={mb}")
            for rot, x, y in zip(("ICC", "EXIF", "DPI"), meta_a, meta_b):
                if (x is None) != (y is None) or (rot == "DPI" and x != y) or (rot == "ICC" and x != y):
                    problemas.append(f"{rot} py={'sim' if x else 'não'} js={'sim' if y else 'não'} {x if rot == 'DPI' else ''} {y if rot == 'DPI' else ''}")
        if problemas:
            falhas.append((nome, fmt, "; ".join(problemas)))
        else:
            ok += 1

print(f"{ok} conversões iguais, {len(falhas)} com diferença; maior diferença em JPG: {jpg_dif}")
for f in falhas:
    print("  ✗", *f)
