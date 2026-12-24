// Fotografa cada peça 3D (retratos usados no menu e na lista de ferramentas): window.retrato(nome, lado, giro) -> data URL.
import { WebGLRenderer, Scene, PerspectiveCamera, DirectionalLight, NeutralToneMapping, PCFShadowMap } from "../../js/vendor/three.js";
import { criarMateriais, criarMovel } from "../../js/apresentacao/moveis.js";
import { criarAmbiente } from "../../js/apresentacao/luz.js";
const r = new WebGLRenderer({ canvas: document.querySelector("canvas"), antialias: true, alpha: true, preserveDrawingBuffer: true });
r.toneMapping = NeutralToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = PCFShadowMap;
const cena = new Scene(), mats = criarMateriais();
cena.environment = criarAmbiente(r); cena.environmentIntensity = 0.8;
const sol = new DirectionalLight("#fff4e4", 2.4); sol.position.set(-3, 5, 5); sol.castShadow = true;
sol.shadow.mapSize.set(2048, 2048); sol.shadow.radius = 5; sol.shadow.normalBias = 0.02;
Object.assign(sol.shadow.camera, { left: -1.3, right: 1.3, top: 1.3, bottom: -1.3, near: 1, far: 14 });
cena.add(sol);
const cam = new PerspectiveCamera(20, 1, 0.1, 50);
window.retrato = (nome, lado = 480, giro = -0.5, tipo = "image/webp") => {
  const m = criarMovel(nome, mats); m.rotation.set(0.16, giro, 0); cena.add(m);
  const t = m.userData.tamanho, meio = Math.max(t.y / 2 + 0.08, Math.hypot(t.x, t.z) / 2 * 0.92);
  cam.position.set(0, 0, meio / Math.tan(Math.PI / 18) * 1.04); cam.lookAt(0, 0, 0);
  r.setPixelRatio(1); r.setSize(lado, lado, false); r.render(cena, cam);
  const u = r.domElement.toDataURL(tipo, 0.86); cena.remove(m); return u;
};
// Foto fictícia de estúdio (papel de fundo colorido, sombra suave, produto fora do centro) para os exemplos: window.foto(...)
window.foto = (nome, fundo, dx, dy, esc, giro, material) => {
  const m = criarMovel(nome, mats, material), t = m.userData.tamanho, L = 1200, A = 960;
  m.scale.setScalar(esc); m.position.set(dx, dy, 0); m.rotation.y = giro; cena.add(m);
  cam.aspect = L / A; cam.updateProjectionMatrix(); cam.position.set(0, 0.7, 8.4); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
  r.setPixelRatio(1); r.setSize(L, A, false); r.render(cena, cam);
  const c = document.createElement("canvas"); c.width = L; c.height = A;
  const g = c.getContext("2d"), px = A / (2 * 8.43 * Math.tan(Math.PI / 18));   // pixels por unidade no plano do produto
  g.fillStyle = fundo; g.fillRect(0, 0, L, A);
  const x = L / 2 + dx * px, y = A / 2 - (dy - t.y / 2 * esc) * px * 0.995, raio = Math.max(t.x, t.z) * esc * px * 0.62;
  g.save(); g.translate(x, y); g.scale(1, 0.13);
  const s = g.createRadialGradient(0, 0, raio * 0.2, 0, 0, raio); s.addColorStop(0, "rgba(40,45,60,.30)"); s.addColorStop(1, "rgba(40,45,60,0)");
  g.fillStyle = s; g.beginPath(); g.arc(0, 0, raio, 0, 7); g.fill(); g.restore();
  g.drawImage(r.domElement, 0, 0);
  cena.remove(m); cam.aspect = 1; cam.updateProjectionMatrix();
  return c.toDataURL("image/jpeg", 0.88);
};
window.pronto = true;
