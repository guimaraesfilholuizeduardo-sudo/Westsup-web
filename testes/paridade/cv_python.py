"""Gera entradas e as respostas do OpenCV (cv2) para conferir js/nucleo/cv.js.

Uso: python3 testes/paridade/cv_python.py <pasta_saida>
Grava <pasta>/casos.json e um .bin por matriz (bytes crus, little-endian).
O conferidor é testes/paridade/cv.mjs <pasta>.
"""
import json
import os
import sys

import cv2
import numpy as np

saida = sys.argv[1]
os.makedirs(saida, exist_ok=True)
rng = np.random.default_rng(20261208)
casos = []
cont = [0]


def gravar(m):
    m = np.ascontiguousarray(m)
    cont[0] += 1
    nome = f"m{cont[0]:04d}.bin"
    m.tofile(os.path.join(saida, nome))
    h, w = m.shape[:2]
    c = 1 if m.ndim == 2 else m.shape[2]
    return {"arq": nome, "w": w, "h": h, "c": c, "tipo": str(m.dtype)}


def caso(funcao, params, entradas, saidas):
    casos.append({"funcao": funcao, "params": params,
                  "entradas": [gravar(e) for e in entradas], "saidas": [gravar(s) for s in saidas]})


def foto(w, h, c=3):
    """Imagem parecida com uma foto de estúdio: fundo em degradê, formas, sombra e ruído (uint8)."""
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    base = 230 + 15 * (xx / max(1, w - 1)) - 20 * ((yy / max(1, h - 1)) - 0.5) ** 2
    img = np.repeat(base[..., None], 3, axis=2)
    for _ in range(3):
        cx, cy = rng.uniform(0, w), rng.uniform(0, h)
        r = rng.uniform(0.1, 0.35) * min(w, h)
        cor = rng.uniform(20, 240, 3)
        dentro = (xx - cx) ** 2 + (yy - cy) ** 2 < r * r
        img[dentro] = cor
        sombra = ((xx - cx - r * 0.3) ** 2 + (yy - cy - r * 0.3) ** 2 < (r * 1.2) ** 2) & ~dentro
        img[sombra] *= 0.85
    img += rng.normal(0, 2.0, img.shape)
    img = np.clip(np.round(img), 0, 255).astype(np.uint8)
    if c == 1:
        return img[..., 1].copy()
    if c == 2:
        return img[..., :2].copy()
    return img


def flutuante(w, h, c):
    """float32 com frações (como lum / tons / lisa no motor)."""
    f = foto(w, h, 3).astype(np.float32)
    f = cv2.GaussianBlur(f, (0, 0), 0.6)
    lum = f[..., 0] * 0.299 + f[..., 1] * 0.587 + f[..., 2] * 0.114
    if c == 1:
        return lum
    if c == 2:
        return np.stack([f[..., 0] - f[..., 1], f[..., 2] - f[..., 1]], -1)
    return f


def mascara(w, h, densa=0.5):
    f = cv2.GaussianBlur(rng.uniform(0, 1, (h, w)).astype(np.float32), (0, 0), 2.0)
    lim = np.quantile(f, 1 - densa)
    return (f > lim).astype(np.uint8)


TAMANHOS = [(3, 3), (5, 4), (9, 7), (16, 9), (17, 13), (37, 23), (64, 48), (101, 77), (203, 151)]

# medianBlur
for w, h in TAMANHOS:
    a = foto(w, h, 3)
    caso("medianBlur", {"k": 3}, [a], [cv2.medianBlur(a, 3)])
    b = np.clip(rng.gamma(1.5, 6, (h, w)), 0, 255).astype(np.uint8)
    caso("medianBlur", {"k": 9}, [b], [cv2.medianBlur(b, 9)])

# GaussianBlur float32
for w, h in TAMANHOS:
    for c, sigmas in ((3, (0.6, 1.5, 2.0)), (2, (3.0,)), (1, (1.0, 1.5))):
        x = flutuante(w, h, c)
        for s in sigmas:
            caso("gaussianBlur", {"sigma": s}, [x], [cv2.GaussianBlur(x, (0, 0), s)])

# Sobel
for w, h in TAMANHOS:
    for c in (1, 2):
        x = flutuante(w, h, c)
        if c == 2:
            x = x[..., 0].copy()
        caso("sobel8", {"dx": 1}, [x], [cv2.Sobel(x, cv2.CV_32F, 1, 0, ksize=3, scale=1 / 8)])
        caso("sobel8", {"dx": 0}, [x], [cv2.Sobel(x, cv2.CV_32F, 0, 1, ksize=3, scale=1 / 8)])

# erode / dilate
for w, h in TAMANHOS:
    m = mascara(w, h)
    for k in (3, 5, 19, 39):
        caso("erode", {"k": k}, [m], [cv2.erode(m, np.ones((k, k), np.uint8))])
        caso("dilate", {"k": k}, [m], [cv2.dilate(m, np.ones((k, k), np.uint8))])
    caso("erode", {"k": 3}, [1 - m], [cv2.erode(1 - m, np.ones((3, 3), np.uint8))])
    x = flutuante(w, h, 1)
    k5 = np.ones((5, 5), np.uint8)
    caso("dilate", {"k": 5}, [x], [cv2.dilate(x, k5)])
    caso("erode", {"k": 5}, [x], [cv2.erode(x, k5)])

# componentes
for w, h in TAMANHOS:
    for densa in (0.3, 0.6):
        m = mascara(w, h, densa)
        m[rng.uniform(0, 1, m.shape) < 0.05] ^= 1
        for viz in (4, 8):
            n, rot, st, _ = cv2.connectedComponentsWithStats(m, connectivity=viz)
            caso("componentes", {"viz": viz, "n": int(n)}, [m], [rot.astype(np.int32), st[:, cv2.CC_STAT_AREA].astype(np.int32)[None]])
            n2, rot2 = cv2.connectedComponents(m, connectivity=viz)
            caso("componentesSo", {"viz": viz, "n": int(n2)}, [m], [rot2.astype(np.int32)])

# distanceTransform
for w, h in TAMANHOS:
    m = mascara(w, h, 0.7)
    caso("distanceTransform3", {}, [m], [cv2.distanceTransform(m, cv2.DIST_L2, 3)])
m = np.ones((60, 80), np.uint8)
m[30, 40] = 0
caso("distanceTransform3", {}, [m], [cv2.distanceTransform(m, cv2.DIST_L2, 3)])

# watershed
for w, h in TAMANHOS[3:]:
    img = foto(w, h, 3)
    marcas = np.zeros((h, w), np.int32)
    marcas[mascara(w, h, 0.15) > 0] = 1
    marcas[(mascara(w, h, 0.1) > 0) & (marcas == 0)] = 2
    ent = marcas.copy()
    cv2.watershed(img, marcas)
    caso("watershed", {}, [img, ent], [marcas])

# pyrDown / pyrUp
for w, h in TAMANHOS + [(1600, 1067)]:
    for c in (1, 2, 3):
        x = flutuante(w, h, c)
        if c == 1 and rng.uniform() < 0.5:
            x = (mascara(w, h) * rng.uniform(0, 1, (h, w))).astype(np.float32)
        d = cv2.pyrDown(x)
        caso("pyrDown", {}, [x], [d])
        caso("pyrUp", {"dw": w, "dh": h}, [d], [cv2.pyrUp(d, dstsize=(w, h))])

# resize
for (w, h) in TAMANHOS[2:]:
    for (dw, dh) in ((w * 8 + 3, h * 8 + 5), (w * 3, h * 2), (max(2, w // 2), max(2, h // 3))):
        x = flutuante(max(2, w // 8 + 1), max(2, h // 8 + 1), 1)
        caso("resizeLinearF32", {"dw": dw, "dh": dh}, [x], [cv2.resize(x, (dw, dh), interpolation=cv2.INTER_LINEAR)])
        m = (mascara(w, h) * 255).astype(np.uint8)
        caso("resizeLinearU8", {"dw": dw, "dh": dh}, [m], [cv2.resize(m, (dw, dh), interpolation=cv2.INTER_LINEAR)])
for (w, h) in ((1600, 1067), (1067, 1600), (1200, 1200)):
    x = flutuante(max(2, w // 8), max(2, h // 8), 1)
    caso("resizeLinearF32", {"dw": w, "dh": h}, [x], [cv2.resize(x, (w, h), interpolation=cv2.INTER_LINEAR)])
    m = (mascara(w // 2, h // 2) * 255).astype(np.uint8)
    caso("resizeLinearU8", {"dw": w * 3, "dh": h * 3}, [m], [cv2.resize(m, (w * 3, h * 3), interpolation=cv2.INTER_LINEAR)])
for (w, h) in TAMANHOS[3:] + [(300, 200), (1600, 1067), (1067, 1600)]:
    x = foto(w, h, 3).astype(np.float32)
    pw, ph = max(2, w // 3), max(2, h // 3)
    caso("resizeAreaF32", {"dw": pw, "dh": ph}, [x], [cv2.resize(x, (pw, ph), interpolation=cv2.INTER_AREA)])

with open(os.path.join(saida, "casos.json"), "w") as f:
    json.dump(casos, f)
print(len(casos), "casos gravados em", saida)
