"""Fotos de teste do "Ajustando Stills/vistas" e o resultado ESPERADO, feito pelas funções do programa.
Uso: python3 -I aba06_ajustando_gerar.py "<WESTSUP.py>" <pasta>
  <pasta>/orig/*            fotos originais
  <pasta>/stills/*          enquadrar_no_fundo + salvar_enquadrada (padrão do site)
  <pasta>/vistas/*          ajustar_vista + salvar_enquadrada (padrão; a.jpg girada 90°)
  <pasta>/orig_fb/*         fotos de estúdio (fundo cinza/bege com sombra)
  <pasta>/stills_fb/*       Stills com "Deixar o fundo da foto branco" (tolerância 50; ⚠ também trocadas)
  <pasta>/fb.json           situação de cada foto na coluna Fundo branco"""
import json, os, random, re, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "ferramentas"))
from secoes import secoes
todas = secoes(sys.argv[1])
pasta = sys.argv[2]
ns = {"re": re, "os": os, "__name__": "westsup_logica", "Image": Image}
for nome in ("abas/aba_06_fotos_e_vistas/logica_enquadrar.py", "abas/aba_06_fotos_e_vistas/logica_ajustar_vistas.py",
             "abas/aba_06_fotos_e_vistas/fundo_branco_simples.py", "abas/aba_06_fotos_e_vistas/fundo_branco_preciso.py",
             "abas/aba_06_fotos_e_vistas/logica_fundo_branco.py"):
    exec(compile(todas[nome][2], nome, "exec"), ns)
for sub in ("orig", "stills", "vistas", "orig_fb", "stills_fb"):
    os.makedirs(os.path.join(pasta, sub), exist_ok=True)
icc = bytes(range(256)) * 3

a = Image.new("RGB", (1200, 900), (255, 255, 255))
d = ImageDraw.Draw(a); d.rectangle([300, 150, 900, 760], fill=(180, 40, 40)); d.ellipse([400, 250, 700, 500], fill=(20, 90, 200))
a.save(os.path.join(pasta, "orig", "a.jpg"), quality=90, icc_profile=icc)
b = Image.new("RGBA", (500, 700), (0, 0, 0, 0))
d = ImageDraw.Draw(b); d.rounded_rectangle([60, 80, 440, 620], 40, fill=(30, 160, 60, 255)); d.rectangle([0, 0, 499, 40], fill=(250, 200, 0, 128))
b.save(os.path.join(pasta, "orig", "b.png"))
c = Image.new("RGB", (800, 600), (240, 236, 230))
d = ImageDraw.Draw(c); d.polygon([(100, 500), (400, 80), (700, 500)], fill=(60, 60, 60))
ex = Image.Exif(); ex[274] = 6
c.save(os.path.join(pasta, "orig", "c.JPG"), quality=95, exif=ex.tobytes())

P, V = ns["ENQUADRAR_PADRAO"], ns["VISTAS_PADRAO"]
for nome in sorted(os.listdir(os.path.join(pasta, "orig"))):
    with Image.open(os.path.join(pasta, "orig", nome)) as im:
        perfil = im.info.get("icc_profile")
        im.load()
        q = ns["enquadrar_no_fundo"](im, P["largura"], P["altura"], P["pct_largura"], P["pct_altura"], ns["_cor_rgb"](P["fundo"]), True)
        ns["salvar_enquadrada"](q, nome, os.path.join(pasta, "stills"), P["formato"], P["qualidade"], perfil)
        ajuste = {"rot": 90} if nome == "a.jpg" else {}
        v = ns["ajustar_vista"](im, V["largura"], V["altura"], V["zoom"], V["posicao"], V["tolerancia"], ajuste)
        ns["salvar_enquadrada"](v, nome, os.path.join(pasta, "vistas"), V["formato"], V["qualidade"], perfil)

# ---------------- fundo branco ----------------
rnd = random.Random(5)
rng = np.random.default_rng(5)


def estudio(w, h, base, prod_cores):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    img = np.array(base, np.float32)[None, None] * (1 - 0.07 * (yy / h) - 0.03 * (xx / w))[..., None]
    cx, cy, pw, ph = w * 0.5, h * 0.48, w * 0.22, h * 0.3
    sombra = Image.new("L", (w, h), 0)
    ImageDraw.Draw(sombra).ellipse([cx - pw * 1.1, cy + ph * 0.75, cx + pw * 1.1, cy + ph * 1.2], fill=100)
    sm = np.asarray(sombra.filter(ImageFilter.GaussianBlur(w / 70)), np.float32) / 255
    img = img * (1 - 0.4 * sm[..., None])
    prod = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(prod)
    d.rounded_rectangle([cx - pw, cy - ph, cx + pw, cy + ph], int(w / 30), fill=prod_cores[0] + (255,))
    d.ellipse([cx - pw * 0.5, cy - ph * 0.6, cx + pw * 0.3, cy], fill=prod_cores[1] + (255,))
    pa = np.asarray(prod, np.float32)
    a = pa[..., 3:4] / 255
    img = img * (1 - a) + pa[..., :3] * a + rng.normal(0, 1.2, img.shape)
    return Image.fromarray(np.clip(np.round(img), 0, 255).astype(np.uint8), "RGB")


estudio(1500, 1200, (205, 205, 208), [(150, 30, 40), (240, 220, 60)]).save(os.path.join(pasta, "orig_fb", "f1.jpg"), quality=92)
estudio(900, 1200, (226, 214, 196), [(30, 70, 140), (200, 200, 205)]).save(os.path.join(pasta, "orig_fb", "f2.jpg"), quality=90)
estudio(800, 800, (190, 196, 200), [(20, 120, 60), (250, 250, 250)]).save(os.path.join(pasta, "orig_fb", "f3.png"))
situacao = {}
for nome in sorted(os.listdir(os.path.join(pasta, "orig_fb"))):
    caminho = os.path.join(pasta, "orig_fb", nome)
    r = ns["analisar_fundo_arquivo"](caminho, 50, False)
    situacao[nome] = r["status"]
    mascara = r["mascara"] if r["status"] in ("ok", "verificar") else None
    with Image.open(caminho) as im:
        perfil = im.info.get("icc_profile")
        im.load()
        if mascara is not None:
            q = ns["enquadrar_com_fundo_branco"](im, mascara, P["largura"], P["altura"], P["pct_largura"], P["pct_altura"],
                                                ns["_cor_rgb"](P["fundo"]), True)
        else:
            q = ns["enquadrar_no_fundo"](im, P["largura"], P["altura"], P["pct_largura"], P["pct_altura"], ns["_cor_rgb"](P["fundo"]), True)
        ns["salvar_enquadrada"](q, nome, os.path.join(pasta, "stills_fb"), P["formato"], P["qualidade"], perfil)
json.dump(situacao, open(os.path.join(pasta, "fb.json"), "w"))
print("ok", situacao)
