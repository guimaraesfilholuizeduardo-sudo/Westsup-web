"""Fotos de teste do "Ajustando Stills/vistas" e o resultado ESPERADO, feito pelas funções do programa.
Uso: python3 -I aba06_ajustando_gerar.py "<WESTSUP.py>" <pasta>
  <pasta>/orig/*            fotos originais
  <pasta>/stills/*          enquadrar_no_fundo + salvar_enquadrada (padrão do site)
  <pasta>/vistas/*          ajustar_vista + salvar_enquadrada (padrão; a.jpg girada 90°)"""
import os, re, sys
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "ferramentas"))
from secoes import secoes
todas = secoes(sys.argv[1])
pasta = sys.argv[2]
ns = {"re": re, "os": os, "__name__": "westsup_logica"}
for nome in ("abas/aba_06_fotos_e_vistas/logica_enquadrar.py", "abas/aba_06_fotos_e_vistas/logica_ajustar_vistas.py"):
    exec(compile(todas[nome][2], nome, "exec"), ns)
for sub in ("orig", "stills", "vistas"):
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
print("ok")
