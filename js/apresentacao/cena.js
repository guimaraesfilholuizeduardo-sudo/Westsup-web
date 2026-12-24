// Cena 3D da apresentação. As peças começam emboladas no centro (o acúmulo de trabalho) e, conforme a página rola,
// cada uma vai para o seu lugar no catálogo. As posições vêm de elementos do HTML (retângulos em pixels), então o 3D
// e o texto ficam sempre alinhados, em qualquer tamanho de tela.
import {
  WebGLRenderer, Scene, PerspectiveCamera, DirectionalLight, NeutralToneMapping, PCFShadowMap, Color, Mesh, PlaneGeometry, ShadowMaterial,
  MeshBasicMaterial, MeshStandardMaterial, Shape, ExtrudeGeometry, Vector3, Quaternion, Euler,
} from "../vendor/three.js";
import { criarMateriais, criarMovel } from "./moveis.js";
import { criarAmbiente } from "./luz.js";

const PAREDE = "#cfc8f2", FOV = 24, DIST = 14, Z_CARTAO = -1.5, Z_PAREDE = -3.4;
const EXTRAS = [["almofada", "veludoLilas", 0.5], ["bola", "lacaManteiga", 0.34], ["argola", "lacaGelo", 0.5], ["livros", null, 0.5], ["banco", "lacaManteiga", 0.62],
  ["tigela", "lacaRosa", 0.42], ["bola", "lacaTomate", 0.3], ["almofada", "veludoTomate", 0.46], ["argola", "lacaTomate", 0.38], ["bola", "lacaGarrafa", 0.26], ["tigela", "lacaGarrafa", 0.4], ["bola", "gesso", 0.36]];
const GIRO_CATALOGO = { espelho: -0.42, estante: -0.45, luminaria: -0.15, comoda: -0.5, sofa: -0.42 };

const limitar = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const suave = (x) => x * x * (3 - 2 * x);
const sair = (x) => 1 - (1 - x) ** 3;

export function criarCena(canvas, { pecas, medir, aoMedir, reduzido = false }) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  const cena = new Scene(), camera = new PerspectiveCamera(FOV, 1, 1, 60);
  cena.background = new Color(PAREDE);
  cena.environment = criarAmbiente(renderer); cena.environmentIntensity = 0.82;
  camera.position.z = DIST;

  const sol = new DirectionalLight("#fff8ef", 2.5);
  sol.position.set(-2.6, 4.8, 11); sol.castShadow = true;
  sol.shadow.radius = 6; sol.shadow.normalBias = 0.03; sol.shadow.bias = -0.0004;
  cena.add(sol, sol.target);
  const parede = new Mesh(new PlaneGeometry(60, 40), new ShadowMaterial({ color: "#3b2f7a", opacity: 0.17 }));
  parede.position.z = Z_PAREDE; parede.receiveShadow = true; cena.add(parede);

  // ---------------- peças ----------------
  const mats = criarMateriais(), itens = [];
  const novo = (nome, mat, raio, extra) => {
    const malha = criarMovel(nome, mats, mat || undefined), i = itens.length;
    const a = i * 2.39996, d = 7 + (i % 5);
    const it = {
      nome, malha, extra, raio, i, t: 0, escala: 0.001, foco: 0, giro: 0,
      pos: new Vector3(Math.cos(a) * d, Math.sin(a) * d * 0.8, ((i * 7) % 5) - 2), vel: new Vector3(),
      rot: new Quaternion().setFromEuler(new Euler(i * 1.7, i * 2.3, i * 0.9)), ang: new Vector3(Math.sin(i * 3.1), Math.cos(i * 1.7), Math.sin(i * 5.3)).multiplyScalar(0.5),
      slot: new Vector3(), escalaSlot: 1, saida: new Vector3(),
    };
    cena.add(malha); itens.push(it); return it;
  };
  for (const nome of pecas) novo(nome, null, 0.98, false);
  for (const [nome, mat, r] of EXTRAS) novo(nome, mat, r, true);
  const moveis = itens.filter((x) => !x.extra);

  // ---------------- cartões do catálogo ----------------
  const matCartao = new MeshStandardMaterial({ color: "#ffffff", roughness: 0.9, envMapIntensity: 0.9 });
  const matVago = new MeshBasicMaterial({ color: "#c0b7ec" });
  const cartoes = Array.from({ length: pecas.length + 1 }, (_, i) => {
    const m = new Mesh(new PlaneGeometry(1, 1), i < pecas.length ? matCartao : matVago);
    m.receiveShadow = true; m.castShadow = i < pecas.length; m.visible = false; cena.add(m);
    return { malha: m, w: 1, h: 1 };
  });
  function placa(w, h, r, fundo) {
    const s = new Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
    return new ExtrudeGeometry(s, { depth: fundo, bevelEnabled: false, curveSegments: 10 });
  }

  // ---------------- curva da tela: tudo o que é desenhado arqueia junto, já na projeção ----------------
  const curva = { value: 0 };
  cena.traverse((o) => {
    if (!o.isMesh) return;
    for (const mat of [o.material].flat()) mat.onBeforeCompile = (s) => {
      s.uniforms.uCurva = curva;
      s.vertexShader = "uniform float uCurva;\n" + s.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
        { float nx = gl_Position.x / gl_Position.w; gl_Position.y -= uCurva * (min(nx * nx, 1.6) - 0.3) * gl_Position.w; }`);
    };
  });

  // ---------------- medidas: pixels -> mundo ----------------
  let L = 1, A = 1, porPx = 1, dpr = Math.min(devicePixelRatio || 1, 1.75), m = null;
  const noPlano = (px, py, z) => { const k = (porPx * (DIST - z)) / DIST; return [(px - L / 2) * k, (A / 2 - py) * k]; };
  function redimensionar() {
    m = medir(); L = m.largura; A = m.altura;
    if (!L || !A) return;
    porPx = (2 * DIST * Math.tan((FOV * Math.PI) / 360)) / A;
    camera.aspect = L / A; camera.updateProjectionMatrix();
    renderer.setPixelRatio(dpr); renderer.setSize(L, A, false);
    const meiaL = (L / 2) * porPx, meiaA = (A / 2) * porPx, lado = Math.max(meiaL, meiaA) * 1.5;
    Object.assign(sol.shadow.camera, { left: -lado, right: lado, top: lado, bottom: -lado, near: 1, far: 30 });
    sol.shadow.camera.updateProjectionMatrix();
    const mapa = L < 700 ? 1024 : 2048;
    if (sol.shadow.mapSize.x !== mapa) { sol.shadow.mapSize.set(mapa, mapa); sol.shadow.map?.dispose(); sol.shadow.map = null; }
    m.celulas.forEach((c, i) => {
      const cart = cartoes[i], k = (porPx * (DIST - Z_CARTAO)) / DIST;
      const [x, y] = noPlano(c.x + c.w / 2, c.y + c.h / 2, Z_CARTAO);
      cart.malha.geometry.dispose(); cart.malha.geometry = placa(c.w * k, c.h * k, Math.min(c.w, c.h) * 0.09 * k, 0.05);
      cart.malha.position.set(x, y, Z_CARTAO - 0.05);
      const it = moveis[i];
      if (!it) return;
      // a peça cabe na área livre do cartão (acima do nome), já contando que ela gira
      const livreA = c.h - c.rotulo, tam = it.malha.userData.tamanho, zPeca = Z_CARTAO + 0.95, kp = (porPx * (DIST - zPeca)) / DIST;
      const giro = Math.hypot(tam.x, tam.z) * 0.96;
      it.escalaSlot = Math.min((c.w * kp * 0.84) / giro, (livreA * kp * 0.86) / (tam.y + 0.16));
      const [px, py] = noPlano(c.x + c.w / 2, c.y + livreA / 2 + c.h * 0.03, zPeca);
      it.slot.set(px, py, zPeca);
    });
    // as peças pequenas saem pelo lado contrário ao texto
    itens.forEach((it) => { const v = ((it.i * 0.618) % 1) * 2 - 1; if (L > A) it.saida.set(meiaL + 3, v * meiaA, 2); else it.saida.set(v * meiaL, -meiaA - 3, 2); });
    aoMedir?.();
  }

  // ---------------- ponteiro ----------------
  const mouse = { x: 0, y: 0, vx: 0, vy: 0, dentro: false, forca: 0 };
  function ponteiro(px, py) {
    const [x, y] = noPlano(px, py, 0);
    if (mouse.dentro) { mouse.vx += (x - mouse.x) * 0.5; mouse.vy += (y - mouse.y) * 0.5; }
    mouse.x = x; mouse.y = y; mouse.dentro = true;
  }

  // ---------------- física do bolo ----------------
  const alvo = new Vector3(), centro = new Vector3(), tmp = new Vector3(), tmp2 = new Vector3(), q = new Quaternion(), q2 = new Quaternion(), e = new Euler();
  let largo = 1;        // menor que 1 = o bolo se espalha para os lados (faixa larga da abertura)
  let escalaBolo = 1, prog = 0, progAlvo = 0, tempo = 0, foco = -1, mergulho = 0, entrada = 0;

  function passo(dt) {
    for (const it of itens) {
      const r = it.raio * escalaBolo;
      tmp.copy(alvo).sub(it.pos);
      const d = tmp.length();
      const puxa = dt * (10 + 5 / (1 + d));
      it.vel.x += tmp.x * puxa * largo; it.vel.y += tmp.y * puxa; it.vel.z += tmp.z * puxa * 1.3;
      // redemoinho lento: o bolo nunca para
      it.vel.x += (-(it.pos.y - alvo.y) * 0.9 + Math.sin(tempo * 0.7 + it.i) * 0.5) * dt;
      it.vel.y += ((it.pos.x - alvo.x) * 0.55 + Math.cos(tempo * 0.6 + it.i * 2) * 0.5) * dt;
      it.vel.z += Math.sin(tempo * 0.5 + it.i * 1.3) * 0.7 * dt - it.pos.z * dt * 2.5;
      if (mouse.forca > 0.01 && it.t < 0.5) {
        const dx = it.pos.x - mouse.x, dy = it.pos.y - mouse.y, alcance = r + 1.15 * escalaBolo, dm = Math.hypot(dx, dy, it.pos.z * 0.4);
        if (dm < alcance) {
          const f = (1 - dm / alcance) * mouse.forca;
          it.vel.x += (dx / (dm + 0.05)) * f * 34 * dt + mouse.vx * f * 5; it.vel.y += (dy / (dm + 0.05)) * f * 34 * dt + mouse.vy * f * 5;
          it.ang.x += -mouse.vy * f * 2.2; it.ang.y += mouse.vx * f * 2.2;
        }
      }
      it.vel.multiplyScalar(Math.exp(-2.6 * dt));
      const v = it.vel.length(); if (v > 14) it.vel.multiplyScalar(14 / v);
      it.pos.addScaledVector(it.vel, dt);
      it.ang.multiplyScalar(Math.exp(-0.9 * dt));
      const w = it.ang.length(); if (w > 5) it.ang.multiplyScalar(5 / w);
      if (w < 0.32) { it.ang.x += Math.sin(it.i * 3.1) * dt * 0.4; it.ang.y += Math.cos(it.i * 1.7) * dt * 0.4; }
      if (w > 1e-4) { q.setFromAxisAngle(tmp.copy(it.ang).divideScalar(w), w * dt); it.rot.premultiply(q).normalize(); }
    }
    for (let a = 0; a < itens.length; a++) for (let b = a + 1; b < itens.length; b++) {
      const A1 = itens[a], B = itens[b];
      const soma = (A1.raio * (1 - A1.t) + B.raio * (1 - B.t)) * escalaBolo * 0.8;
      tmp.copy(B.pos).sub(A1.pos);
      const d = tmp.length() || 1e-3;
      if (d >= soma) continue;
      tmp.divideScalar(d);
      const ma = A1.raio ** 3, mb = B.raio ** 3, sobra = (soma - d) * 0.32;
      A1.pos.addScaledVector(tmp, (-sobra * mb) / (ma + mb)); B.pos.addScaledVector(tmp, (sobra * ma) / (ma + mb));
      const rel = tmp2.copy(B.vel).sub(A1.vel).dot(tmp);
      if (rel < 0) {
        A1.vel.addScaledVector(tmp, (rel * 1.15 * mb) / (ma + mb)); B.vel.addScaledVector(tmp, (-rel * 1.15 * ma) / (ma + mb));
        A1.ang.y += rel * 0.04; B.ang.x -= rel * 0.04;
      }
    }
  }

  // ---------------- quadro ----------------
  const INI = 0.48, FIM = 0.86;
  let assentar = 0;
  function avancar(dt) {
    tempo += dt;
    prog += (progAlvo - prog) * (reduzido ? 1 : 1 - Math.exp(-9 * dt));
    if (Math.abs(progAlvo - prog) < 1e-5) prog = progAlvo;
    entrada = Math.min(1, entrada + dt / 1.1);
    mouse.forca += ((mouse.dentro ? 1 : 0) - mouse.forca) * (1 - Math.exp(-6 * dt));

    // onde fica o bolo: no meio da faixa visível da abertura e depois ao lado do texto
    const k = suave(limitar((prog - 0.02) / 0.13)), h = m.heroi, s = m.bolo;
    const cx = h.x + h.w / 2 + (s.x + s.w / 2 - h.x - h.w / 2) * k, cy = h.y + h.h / 2 + (s.y + s.h / 2 - h.y - h.h / 2) * k;
    // enquanto as peças saem, o que sobra do bolo desce para a última fileira e não cobre quem já chegou
    const saindo = suave(limitar((prog - INI) / (FIM - INI - 0.12))), ult = m.celulas[m.celulas.length - 3];
    const [x, y] = noPlano(cx, cy + (ult.y + ult.h * 0.4 - cy) * saindo * k, 0); alvo.set(x, y, 0);
    const heroi = Math.min(h.h * 1.45, h.w * 0.8) * porPx, lado = Math.min(s.h * 1.02, s.w * 0.74) * porPx;
    escalaBolo = ((heroi + (lado - heroi) * k) / 5.1) * (1 - 0.42 * saindo);
    largo = 1 - (1 - limitar((h.h / h.w) * 0.42, 0.1, 1)) * (1 - k);

    const n = moveis.length;
    for (const it of itens) {
      const ini = it.extra ? INI - 0.05 + ((it.i - n) / EXTRAS.length) * 0.12 : INI + (it.i / n) * (FIM - INI - 0.09);
      it.t = suave(limitar((prog - ini) / (it.extra ? 0.12 : 0.1)));
    }
    let resto = Math.min(dt, 0.05);
    while (resto > 1e-4) { const p = Math.min(resto, 1 / 90); passo(p); resto -= p; }
    mouse.vx *= Math.exp(-10 * dt); mouse.vy *= Math.exp(-10 * dt);

    for (const it of itens) {
      const o = it.malha, t = it.t, base = it.raio * escalaBolo * sair(entrada);
      if (it.extra) {
        o.position.lerpVectors(it.pos, it.saida, t * t); o.quaternion.copy(it.rot); o.scale.setScalar(Math.max(0.001, base)); o.visible = t < 0.995;
      } else {
        it.foco += ((foco === it.i ? 1 : 0) - it.foco) * (1 - Math.exp(-7 * dt));
        it.giro = it.foco > 0.02 ? it.giro + dt * 1.5 * it.foco : it.giro * Math.exp(-3 * dt);
        if (it.giro > Math.PI) it.giro -= Math.PI * 2;
        o.position.lerpVectors(it.pos, it.slot, t); o.position.z += Math.sin(Math.PI * t) * 1.6 + it.foco * 0.35 * t;
        e.set(0.17, (GIRO_CATALOGO[it.nome] ?? -0.35) + Math.sin(tempo * 0.55 + it.i * 0.9) * 0.24 + it.giro, 0);
        q2.setFromEuler(e); o.quaternion.copy(it.rot).slerp(q2, t);
        o.scale.setScalar(Math.max(0.001, base + (it.escalaSlot * (1 + it.foco * 0.05) - base) * t));
        const c = cartoes[it.i].malha, tc = sair(limitar((t - 0.25) / 0.6));
        c.visible = tc > 0.001; c.scale.setScalar(Math.max(0.001, tc)); c.position.z = Z_CARTAO - 0.05 - (1 - tc) * 1.2;
      }
      if (mergulho > 0) {         // transição para o programa: as peças voam na direção de quem está olhando
        const f = mergulho * mergulho, a = Math.atan2(o.position.y, o.position.x);
        o.position.x += Math.cos(a) * f * 4 * (0.4 + (it.i % 4) * 0.3); o.position.y += Math.sin(a) * f * 4 * (0.4 + (it.i % 3) * 0.3); o.position.z += f * (9 + (it.i % 5));
        o.rotateY(f * 3); o.rotateX(f * 1.5);
      }
    }
    const vago = cartoes[n].malha, tv = sair(limitar((prog - FIM + 0.02) / 0.06));
    vago.visible = tv > 0.001; vago.scale.setScalar(Math.max(0.001, tv));
    camera.position.set(0, 0, DIST); camera.lookAt(centro);
  }

  let rodando = false, antes = 0, lentos = 0, medidos = 0;
  function laco(agora) {
    if (!rodando) return;
    const dt = Math.min(0.1, (agora - antes) / 1000 || 0.016); antes = agora;
    if (m && L) { avancar(dt); renderer.render(cena, camera); }
    // aparelho lento: baixa a resolução em degraus, sem mexer no layout
    medidos++; if (dt > 0.027) lentos++;
    if (medidos >= 50) { if (lentos > 28 && dpr > 0.8) { dpr = Math.max(0.8, dpr * 0.8); renderer.setPixelRatio(dpr); renderer.setSize(L, A, false); } medidos = lentos = 0; }
  }
  const api = {
    redimensionar, ponteiro, pecas: itens,
    sairPonteiro() { mouse.dentro = false; },
    progresso(p) {
      progAlvo = p;
      if (!reduzido || !m) return;
      // sem animação contínua: acompanha a rolagem em passos curtos e, quando ela para, deixa as peças no lugar final
      const andar = (n) => { for (let i = 0; i < n; i++) avancar(1 / 60); renderer.render(cena, camera); };
      andar(10); clearTimeout(assentar); assentar = setTimeout(() => andar(150), 90);
    },
    focar(i) { foco = i; },
    curvar(px) { curva.value = A ? (2 * px) / A : 0; },
    mergulhar(v) { mergulho = v; },
    rodar(sim) {
      if (reduzido) { if (sim && m) { for (let i = 0; i < 240; i++) avancar(1 / 60); renderer.render(cena, camera); } return; }
      if (sim === rodando) return;
      rodando = sim; antes = performance.now(); renderer.setAnimationLoop(sim ? laco : null);
    },
    adiantar(seg) { for (let i = 0; i < seg * 60; i++) avancar(1 / 60); renderer.render(cena, camera); },
  };
  redimensionar();
  return api;
}
