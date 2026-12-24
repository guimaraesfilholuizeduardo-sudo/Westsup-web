// Os móveis em 3D da página de apresentação. Tudo é modelado aqui, em código: nenhum arquivo de modelo é baixado.
// Cada função devolve um Group centrado na origem e com raio 1; as peças do mesmo material viram uma malha só.
import {
  Group, Mesh, Vector2, Vector3, Matrix4, Euler, Quaternion, Color, MeshPhysicalMaterial, MeshStandardMaterial,
  CylinderGeometry, SphereGeometry, TorusGeometry, LatheGeometry, TubeGeometry, ExtrudeGeometry, Shape, CatmullRomCurve3,
  BufferGeometry, Float32BufferAttribute, CanvasTexture, RepeatWrapping, SRGBColorSpace, Box3, RoundedBoxGeometry, mergeGeometries, DoubleSide,
} from "../vendor/three.js";

export const CORES = {
  garrafa: "#0f5a45", tomate: "#e2452a", manteiga: "#f2c14e", lilas: "#a99be8", rosa: "#f0a9b8", gelo: "#f4f1ea",
  nogueira: "#7a4526", carvalho: "#c8935a", grafite: "#23282a", latao: "#d9a441", cromo: "#dfe3e6",
};

// ---------------- texturas ----------------
function sorteio(semente) { let s = semente >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function telaDe(lado, desenhar) {
  const c = Object.assign(document.createElement("canvas"), { width: lado, height: lado });
  desenhar(c.getContext("2d"), lado);
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function texturaTecido(fios) {
  const s = sorteio(7);
  return telaDe(256, (g, n) => {
    g.fillStyle = "#808080"; g.fillRect(0, 0, n, n);
    if (fios) {
      for (let y = 0; y < n; y += 4) for (let x = 0; x < n; x += 4) {
        const v = ((x + y) / 4) % 2 ? 168 : 92, k = v + (s() - 0.5) * 46;
        g.fillStyle = `rgb(${k | 0},${k | 0},${k | 0})`; g.fillRect(x, y, 4, 4);
      }
    } else {                      // bouclê: voltinhas
      for (let i = 0; i < 1500; i++) {
        const x = s() * n, y = s() * n, r = 4 + s() * 6, v = 90 + s() * 165;
        for (const [dx, dy] of [[0, 0], [n, 0], [-n, 0], [0, n], [0, -n]]) {
          const d = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
          d.addColorStop(0, `rgba(${v | 0},${v | 0},${v | 0},.9)`); d.addColorStop(1, "rgba(40,40,40,0)");
          g.fillStyle = d; g.beginPath(); g.arc(x + dx, y + dy, r, 0, 7); g.fill();
        }
      }
    }
  });
}

function texturaMadeira(claro, escuro, semente) {
  const s = sorteio(semente);
  const t = telaDe(512, (g, n) => {
    g.fillStyle = claro; g.fillRect(0, 0, n, n);
    g.strokeStyle = escuro;
    for (let i = 0; i < 150; i++) {
      const x = s() * n, f = 1 + Math.floor(s() * 2), a = 3 + s() * 9, w = 0.6 + s() * 3.2, fase = s() * 6.28;
      g.globalAlpha = 0.05 + s() * 0.2; g.lineWidth = w;
      for (const dx of [-n, 0, n]) {
        g.beginPath();
        for (let y = 0; y <= n; y += 16) g.lineTo(x + dx + Math.sin((y / n) * 6.2832 * f + fase) * a, y);
        g.stroke();
      }
    }
    g.globalAlpha = 1;
  });
  t.colorSpace = SRGBColorSpace;
  return t;
}

// ---------------- materiais ----------------
export function criarMateriais() {
  const trama = texturaTecido(true), boucle = texturaTecido(false);
  trama.repeat.set(5, 5); boucle.repeat.set(3, 3);
  const veludo = (cor) => {
    const c = new Color(cor);
    return new MeshPhysicalMaterial({ color: c, roughness: 0.78, bumpMap: trama, bumpScale: 0.35, sheen: 1, sheenRoughness: 0.38, sheenColor: c.clone().lerp(new Color("#fff"), 0.42) });
  };
  const laca = (cor, r = 0.3) => new MeshPhysicalMaterial({ color: cor, roughness: r, clearcoat: 0.7, clearcoatRoughness: 0.18 });
  const madeira = (a, b, n) => new MeshPhysicalMaterial({ map: texturaMadeira(a, b, n), roughness: 0.46, clearcoat: 0.25, clearcoatRoughness: 0.4 });
  return {
    veludoGarrafa: veludo(CORES.garrafa), veludoTomate: veludo(CORES.tomate), veludoLilas: veludo(CORES.lilas), veludoManteiga: veludo(CORES.manteiga), veludoRosa: veludo(CORES.rosa),
    boucle: new MeshPhysicalMaterial({ color: CORES.gelo, roughness: 0.95, bumpMap: boucle, bumpScale: 2.2, sheen: 0.6, sheenRoughness: 0.7, sheenColor: new Color("#ffffff") }),
    nogueira: madeira("#8a5230", "#3a1a0a", 3), carvalho: madeira("#d2a06a", "#8a5526", 5),
    lacaTomate: laca(CORES.tomate), lacaManteiga: laca(CORES.manteiga), lacaGarrafa: laca(CORES.garrafa), lacaLilas: laca(CORES.lilas), lacaRosa: laca(CORES.rosa), lacaGelo: laca(CORES.gelo, 0.42),
    grafite: laca(CORES.grafite, 0.4),
    gesso: new MeshStandardMaterial({ color: "#f3efe6", roughness: 0.82 }),
    latao: new MeshStandardMaterial({ color: CORES.latao, roughness: 0.2, metalness: 1 }),
    cromo: new MeshStandardMaterial({ color: CORES.cromo, roughness: 0.1, metalness: 1 }),
    espelho: new MeshStandardMaterial({ color: "#f2f6f8", roughness: 0.02, metalness: 1 }),
    luz: new MeshStandardMaterial({ color: "#fff3d6", emissive: "#ffdf9e", emissiveIntensity: 1.5, roughness: 0.6 }),
    folha: new MeshPhysicalMaterial({ color: "#2f7d4f", roughness: 0.5, side: DoubleSide, clearcoat: 0.3 }),
  };
}

// ---------------- formas ----------------
const caixa = (l, a, p, r = 0.03) => new RoundedBoxGeometry(l, a, p, 4, Math.min(r, l / 2.01, a / 2.01, p / 2.01));
const cilindro = (r1, r2, a, n = 40) => new CylinderGeometry(r1, r2, a, n);
const torno = (pontos, n = 72) => new LatheGeometry(new CatmullRomCurve3(pontos.map(([x, y]) => new Vector3(x, y, 0)), false, "centripetal").getPoints(80).map((v) => new Vector2(Math.max(0, v.x), v.y)), n);
const tubo = (pontos, r, n = 60) => new TubeGeometry(new CatmullRomCurve3(pontos.map((p) => new Vector3(...p))), n, r, 14);
const pot = (v, e) => Math.sign(v) * Math.abs(v) ** e;

/** Superfície a partir de f(u, v) -> [x, y, z], com normais suaves (as emendas são costuradas). */
function superficie(f, nu, nv, fechaU, fechaV) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { pos.push(...f(i / nu, j / nv)); uv.push((i / nu) * 2, j / nv); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * (nv + 1) + j, b = a + nv + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal;
  const costurar = (a, b) => {
    const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), m = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / m, y / m, z / m); n.setXYZ(b, x / m, y / m, z / m);
  };
  if (fechaU) for (let j = 0; j <= nv; j++) costurar(j, nu * (nv + 1) + j);
  if (fechaV) for (let i = 0; i <= nu; i++) costurar(i * (nv + 1), i * (nv + 1) + nv);
  return g;
}

/** Almofada: caixa bem estofada (superelipsoide). Quanto menor "e", mais quadrada. */
const fofo = (l, a, p, e = 0.45, ey = 0.6) => superficie((u, v) => {
  const t = -u * Math.PI * 2, f = (v - 0.5) * Math.PI, c = Math.max(0, Math.cos(f)) ** ey;
  return [(l / 2) * pot(Math.cos(t), e) * c, (a / 2) * pot(Math.sin(f), ey), (p / 2) * pot(Math.sin(t), e) * c];
}, 56, 28, true, false);

/** Encosto curvo: um rolo estofado que acompanha um arco; "altura(k)" varia ao longo dele (k de 0 a 1). */
const encosto = (raio, esp, altura, de, ate, e = 0.55) => superficie((u, v) => {
  const ponta = Math.min(1, Math.sin(Math.PI * Math.min(Math.max(u, 0), 1)) * 7) ** 0.5;
  const ang = de + (ate - de) * u, w = -v * Math.PI * 2, h = altura(u);
  const r = raio + (esp / 2) * pot(Math.cos(w), e) * ponta, y = h / 2 + (h / 2) * pot(Math.sin(w), e) * (0.55 + 0.45 * ponta);
  return [r * Math.sin(ang), y, -r * Math.cos(ang)];
}, 72, 28, false, true);

// ---------------- montagem ----------------
function montar(pecas, mats) {
  const porMaterial = new Map();
  for (const [geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], esc = 1] of pecas) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const nome of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(nome)) g.deleteAttribute(nome);
    g.applyMatrix4(new Matrix4().compose(new Vector3(...pos), new Quaternion().setFromEuler(new Euler(...rot)), Array.isArray(esc) ? new Vector3(...esc) : new Vector3(esc, esc, esc)));
    if (!porMaterial.has(mat)) porMaterial.set(mat, []);
    porMaterial.get(mat).push(g);
  }
  const grupo = new Group(), limites = new Box3();
  const malhas = [...porMaterial].map(([mat, gs]) => {
    const m = new Mesh(mergeGeometries(gs), mats[mat]);
    m.geometry.computeBoundingBox(); limites.union(m.geometry.boundingBox);
    m.castShadow = mat !== "luz"; m.receiveShadow = true;
    return m;
  });
  const centro = limites.getCenter(new Vector3());
  let raio = 0;
  for (const m of malhas) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) raio = Math.max(raio, Math.hypot(p.getX(i) - centro.x, p.getY(i) - centro.y, p.getZ(i) - centro.z)); }
  const tam = limites.getSize(new Vector3()).divideScalar(raio);
  for (const m of malhas) { m.geometry.translate(-centro.x, -centro.y, -centro.z); m.geometry.scale(1 / raio, 1 / raio, 1 / raio); grupo.add(m); }
  grupo.userData.tamanho = tam;            // largura, altura e profundidade com raio 1
  return grupo;
}

const quatro = (x, z, f) => [[-x, -z], [x, -z], [-x, z], [x, z]].map(([a, b]) => f(a, b));
/** Pé torneado, mais fino embaixo e levemente aberto para fora. */
const pe = (mat, x, z, alt, r = 0.03, abre = 0.14, y = 0) => [cilindro(r, r * 0.55, alt, 20), mat, [x + Math.sign(x) * abre * alt * 0.5, y + alt / 2, z + Math.sign(z) * abre * alt * 0.5], [-Math.sign(z) * abre, 0, Math.sign(x) * abre]];

const receitas = {
  estante() {
    const p = [], L = 1.0, A = 1.9, P = 0.36;
    for (const x of [-L / 2, L / 2]) p.push([caixa(0.05, A, P, 0.015), "carvalho", [x, A / 2, 0]]);
    for (const y of [0.1, 0.55, 1.0, 1.45, A - 0.025]) p.push([caixa(L, 0.05, P, 0.015), "carvalho", [0, y, 0]]);
    p.push([caixa(L, A - 0.1, 0.02, 0.005), "lacaGarrafa", [0, A / 2, -P / 2 + 0.02]]);
    const livros = (x, y, lista) => { for (const [w, h, cor, incl = 0] of lista) { p.push([caixa(w, h, 0.22, 0.008), cor, [x + w / 2, y + 0.025 + h / 2, 0.02], [0, 0, incl]]); x += w + 0.006; } };
    livros(-0.44, 1.0, [[0.06, 0.3, "lacaTomate"], [0.05, 0.27, "gesso"], [0.07, 0.32, "lacaManteiga"], [0.05, 0.28, "lacaLilas"], [0.05, 0.3, "gesso", 0.16]]);
    livros(0.08, 0.1, [[0.07, 0.31, "lacaLilas"], [0.06, 0.28, "gesso"], [0.06, 0.32, "lacaTomate"], [0.05, 0.26, "lacaManteiga"], [0.07, 0.3, "gesso"]]);
    p.push([torno([[0, 0], [0.09, 0.005], [0.14, 0.1], [0.1, 0.2], [0.045, 0.26], [0.06, 0.3]]), "lacaTomate", [0.24, 1.025, 0]]);
    p.push([new SphereGeometry(0.12, 40, 28), "lacaManteiga", [-0.24, 0.695, 0]]);
    p.push([caixa(0.34, 0.05, 0.24, 0.01), "gesso", [0.2, 0.6, 0]], [caixa(0.3, 0.05, 0.22, 0.01), "lacaRosa", [0.21, 0.652, 0], [0, 0.12, 0]]);
    p.push([torno([[0, 0], [0.13, 0.01], [0.17, 0.1], [0.16, 0.13]]), "gesso", [-0.2, 1.475, 0]], [new TorusGeometry(0.1, 0.035, 20, 48), "lacaLilas", [0.22, 1.61, 0]]);
    p.push([fofo(0.3, 0.24, 0.24, 0.35, 0.4), "lacaTomate", [-0.26, 0.245, 0]]);
    return p;
  },
  sofa() {
    const m = "veludoGarrafa", p = [];
    p.push([caixa(2.1, 0.24, 0.9, 0.08), m, [0, 0.3, 0]]);
    for (const x of [-0.45, 0.45]) p.push([fofo(0.92, 0.26, 0.82, 0.24, 0.42), m, [x, 0.51, 0.06]], [fofo(0.92, 0.56, 0.28, 0.24, 0.36), m, [x, 0.84, -0.29], [-0.16, 0, 0]]);
    for (const x of [-1.03, 1.03]) p.push([fofo(0.28, 0.56, 0.96, 0.32, 0.36), m, [x, 0.46, 0]]);
    p.push([fofo(1.96, 0.72, 0.2, 0.2, 0.3), m, [0, 0.58, -0.36]]);
    p.push([fofo(0.46, 0.46, 0.2, 0.42, 0.72), "veludoManteiga", [-0.66, 0.84, -0.04], [-0.3, 0.3, 0.1]], [fofo(0.42, 0.42, 0.18, 0.42, 0.72), "veludoRosa", [0.68, 0.82, -0.04], [-0.3, -0.3, -0.12]]);
    p.push(...quatro(0.9, 0.34, (x, z) => pe("nogueira", x, z, 0.2, 0.04)));
    return p;
  },
  vaso() {
    const p = [[torno([[0, 0], [0.24, 0.0], [0.4, 0.2], [0.38, 0.46], [0.2, 0.64], [0.17, 0.72], [0.29, 0.88], [0.27, 1.04], [0.14, 1.14], [0.13, 1.2], [0.16, 1.24], [0.12, 1.2], [0.1, 1.1]]), "lacaTomate"]];
    const ramos = [[-0.42, 2.05, 0.1], [0.12, 2.3, -0.12], [0.5, 1.9, 0.12]];
    for (const [x, y, z] of ramos) {
      const curva = new CatmullRomCurve3([new Vector3(0, 0.9, 0), new Vector3(x * 0.12, 1.4, z * 0.3), new Vector3(x * 0.55, (1.4 + y) / 2, z * 0.8), new Vector3(x, y, z)]);
      p.push([new TubeGeometry(curva, 40, 0.014, 10), "nogueira"]);
      for (let i = 0; i < 9; i++) {
        const v = curva.getPoint(0.42 + i * 0.0725), lado = i % 2 ? 1 : -1;
        p.push([new SphereGeometry(1, 18, 12), i % 4 === 3 ? "lacaManteiga" : "folha", [v.x + lado * 0.1, v.y + 0.05, v.z + (i % 3 - 1) * 0.05], [0.3 * lado, i, lado * -0.9], i % 4 === 3 ? 0.055 : [0.055, 0.135, 0.018]]);
      }
    }
    return p;
  },
  cadeira() {
    const m = "lacaTomate", p = [[fofo(0.62, 0.1, 0.58, 0.5, 0.6), m, [0, 0.62, 0.02]], [fofo(0.54, 0.11, 0.5, 0.5, 0.7), "boucle", [0, 0.68, 0.03]]];
    p.push(...quatro(0.21, 0.19, (x, z) => pe(m, x, z, 0.62, 0.03, 0.16)));
    p.push([encosto(0.34, 0.06, () => 0.16, -1.5, 1.5, 0.8), m, [0, 1.06, 0.06]]);
    for (const a of [-1.15, -0.7, -0.24, 0.24, 0.7, 1.15]) {
      const x0 = Math.sin(a) * 0.25, z0 = 0.05 - Math.cos(a) * 0.23, x1 = Math.sin(a) * 0.34, z1 = 0.06 - Math.cos(a) * 0.34;
      p.push([tubo([[x0, 0.64, z0], [(x0 + x1) / 2, 0.86, (z0 + z1) / 2 - 0.01], [x1, 1.1, z1]], 0.016, 16), m]);
    }
    return p;
  },
  luminaria() {
    const p = [[cilindro(0.34, 0.36, 0.07, 64), "gesso", [-0.55, 0.035, 0]]];
    p.push([tubo([[-0.55, 0.05, 0], [-0.57, 0.9, 0], [-0.44, 1.62, 0], [0.02, 2.02, 0], [0.42, 1.92, 0], [0.55, 1.6, 0]], 0.022, 90), "latao"]);
    const x = 0.56, y = 1.24;
    p.push([torno([[0, 0.36], [0.1, 0.355], [0.3, 0.22], [0.385, 0.0], [0.4, 0.0], [0.32, 0.24], [0.12, 0.38], [0.05, 0.4]]), "lacaManteiga", [x, y, 0]]);
    p.push([cilindro(0.045, 0.06, 0.08, 28), "latao", [x, y + 0.41, 0]], [new SphereGeometry(0.17, 36, 24), "luz", [x, y + 0.06, 0]]);
    return p;
  },
  poltrona() {
    const m = "boucle", p = [];
    p.push([fofo(1.06, 0.4, 1.0, 0.72, 0.5), m, [0, 0.36, 0.02]], [fofo(0.84, 0.24, 0.84, 0.72, 0.6), m, [0, 0.6, 0.1]]);
    p.push([encosto(0.54, 0.3, (k) => 0.62 + 0.44 * Math.sin(Math.PI * k) ** 1.6, -2.05, 2.05, 0.75), m, [0, 0.18, 0.04]]);
    p.push([cilindro(0.34, 0.38, 0.12, 56), "nogueira", [0, 0.09, 0]]);
    p.push([fofo(0.4, 0.4, 0.17, 0.45, 0.72), "veludoTomate", [0.02, 0.86, -0.14], [-0.24, 0.1, 0.12]]);
    return p;
  },
  cogumelo() {
    const p = [[torno([[0, 0], [0.32, 0.0], [0.34, 0.04], [0.2, 0.12], [0.11, 0.34], [0.1, 0.6], [0.16, 0.78]]), "lacaLilas"]];
    p.push([torno([[0, 1.1], [0.18, 1.08], [0.4, 0.94], [0.52, 0.74], [0.57, 0.72], [0.58, 0.78], [0.44, 1.02], [0.2, 1.16], [0.0, 1.18]]), "lacaLilas"]);
    p.push([new SphereGeometry(0.22, 40, 28), "luz", [0, 0.86, 0]], [new TorusGeometry(0.105, 0.016, 14, 48), "latao", [0, 0.6, 0], [Math.PI / 2, 0, 0]]);
    return p;
  },
  comoda() {
    const p = [[caixa(1.5, 0.9, 0.56, 0.05), "nogueira", [0, 0.72, 0]]];
    for (let l = 0; l < 3; l++) for (const x of [-0.355, 0.355]) p.push([caixa(0.68, 0.25, 0.04, 0.018), l === 1 ? "carvalho" : "nogueira", [x, 0.44 + l * 0.28, 0.285]], [new SphereGeometry(0.034, 24, 16), "latao", [x, 0.44 + l * 0.28, 0.335]]);
    p.push(...quatro(0.6, 0.18, (x, z) => pe("nogueira", x, z, 0.3, 0.042)));
    p.push([torno([[0, 0], [0.1, 0], [0.17, 0.12], [0.15, 0.24], [0.06, 0.32], [0.075, 0.38]]), "lacaGarrafa", [-0.46, 1.17, 0]], [caixa(0.36, 0.05, 0.26, 0.01), "lacaManteiga", [0.4, 1.195, 0]], [caixa(0.32, 0.05, 0.23, 0.01), "gesso", [0.41, 1.247, 0], [0, 0.2, 0]]);
    return p;
  },
  pufe() {
    const g = superficie((u, v) => {
      const t = -u * Math.PI * 2, f = (v - 0.5) * Math.PI, gomo = 1 - 0.075 * Math.abs(Math.cos(t * 6)) ** 6 * Math.cos(f) ** 0.4;
      const c = Math.max(0, Math.cos(f)) ** 0.62 * gomo;
      return [0.8 * Math.cos(t) * c, 0.46 * pot(Math.sin(f), 0.8) * (1 - 0.1 * (1 - Math.min(1, c * 3))), 0.8 * Math.sin(t) * c];
    }, 180, 40, true, false);
    return [[g, "veludoRosa", [0, 0.46, 0]], [fofo(0.16, 0.07, 0.16, 1, 1), "veludoTomate", [0, 0.905, 0]]];
  },
  mesa() {
    const p = [[cilindro(0.82, 0.82, 0.07, 96), "carvalho", [0, 0.9, 0]], [new TorusGeometry(0.82, 0.035, 18, 110), "carvalho", [0, 0.9, 0], [Math.PI / 2, 0, 0]]];
    for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2; p.push([cilindro(0.042, 0.042, 0.84, 14), "carvalho", [Math.cos(a) * 0.29, 0.45, Math.sin(a) * 0.29]]); }
    p.push([cilindro(0.28, 0.28, 0.84, 40), "nogueira", [0, 0.45, 0]], [cilindro(0.42, 0.44, 0.06, 64), "carvalho", [0, 0.03, 0]]);
    p.push([torno([[0, 0.02], [0.12, 0], [0.26, 0.08], [0.32, 0.18], [0.3, 0.18], [0.24, 0.09], [0, 0.05]]), "lacaGarrafa", [0.12, 0.935, 0.1]]);
    for (const [x, z, c] of [[0.05, 0.06, "lacaManteiga"], [0.21, 0.12, "lacaTomate"], [0.1, 0.2, "lacaManteiga"]]) p.push([new SphereGeometry(0.09, 28, 20), c, [x, 1.08, z]]);
    p.push([torno([[0, 0], [0.07, 0], [0.09, 0.1], [0.04, 0.24], [0.035, 0.36], [0.05, 0.4]]), "gesso", [-0.36, 0.935, -0.12]]);
    return p;
  },
  espelho() {
    const arco = (l, a, r) => { const s = new Shape(); s.moveTo(-l / 2 + r, 0); s.lineTo(l / 2 - r, 0); s.quadraticCurveTo(l / 2, 0, l / 2, r); s.lineTo(l / 2, a - l / 2); s.absarc(0, a - l / 2, l / 2, 0, Math.PI, false); s.lineTo(-l / 2, r); s.quadraticCurveTo(-l / 2, 0, -l / 2 + r, 0); return s; };
    const extr = (s, d, b) => new ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 5, curveSegments: 56 });
    return [[extr(arco(0.96, 1.9, 0.08), 0.05, 0.025), "lacaGarrafa", [0, 0, -0.05]], [extr(arco(0.84, 1.78, 0.05), 0.004, 0.006), "espelho", [0, 0.06, 0.026]],
      [caixa(1.0, 0.09, 0.34, 0.03), "nogueira", [0, -0.02, -0.02]], [torno([[0, 0], [0.09, 0], [0.13, 0.09], [0.08, 0.19], [0.05, 0.23], [0.06, 0.26]]), "lacaManteiga", [0.34, 0.025, 0.09]]];
  },
  // peças pequenas, que só enchem o bolo do começo
  almofada: (m = "veludoLilas") => [[fofo(1, 1, 0.42, 0.42, 0.72), m]],
  bola: (m = "lacaManteiga") => [[new SphereGeometry(0.6, 56, 40), m]],
  argola: (m = "lacaGelo") => [[new TorusGeometry(0.5, 0.2, 32, 72), m]],
  livros: () => [[caixa(1, 0.16, 0.7, 0.03), "lacaGarrafa"], [caixa(0.92, 0.14, 0.66, 0.03), "lacaGelo", [0.02, 0.155, 0], [0, 0.18, 0]], [caixa(0.86, 0.15, 0.6, 0.03), "lacaTomate", [0, 0.305, 0], [0, -0.12, 0]]],
  banco: (m = "lacaManteiga") => [[cilindro(0.42, 0.42, 0.1, 64), m, [0, 0.75, 0]], [new TorusGeometry(0.42, 0.05, 18, 72), m, [0, 0.75, 0], [Math.PI / 2, 0, 0]], ...quatro(0.2, 0.2, (x, z) => pe(m, x, z, 0.72, 0.045, 0.16))],
  tigela: (m = "lacaRosa") => [[torno([[0, 0.05], [0.18, 0], [0.5, 0.16], [0.7, 0.5], [0.66, 0.52], [0.46, 0.22], [0, 0.12]]), m]],
};

export function criarMovel(nome, mats, material) { return montar(receitas[nome](material), mats); }
