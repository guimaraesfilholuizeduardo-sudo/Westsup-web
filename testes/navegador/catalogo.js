// Fotografa cada peça 3D (retratos usados no menu e na lista de ferramentas): window.retrato(nome, lado, giro) -> data URL.
import { WebGLRenderer, Scene, PerspectiveCamera, DirectionalLight, NeutralToneMapping, PCFShadowMap, PlaneGeometry, Mesh, MeshStandardMaterial, Color } from "../../js/vendor/three.js";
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
window.pronto = true;
// Foto fictícia de estúdio (fundo colorido claro, produto fora do centro) para os exemplos: window.foto(...)
window.foto = (nome, fundo, dx, dy, esc, giro, material) => {
  const m = criarMovel(nome, mats, material), t = m.userData.tamanho, chao = -t.y / 2 * esc + dy;
  m.scale.setScalar(esc); m.position.set(dx, dy, 0); m.rotation.y = giro; cena.add(m);
  const mat = new MeshStandardMaterial({ color: fundo, roughness: 1, envMapIntensity: 0.9 });
  const piso = new Mesh(new PlaneGeometry(40, 40), mat); piso.rotation.x = -Math.PI / 2; piso.position.y = chao; piso.receiveShadow = true;
  cena.add(piso); cena.background = new Color(fundo);
  const sombra = sol.shadow.camera; Object.assign(sombra, { left: -3, right: 3, top: 3, bottom: -3 }); sombra.updateProjectionMatrix();
  cam.aspect = 1.25; cam.updateProjectionMatrix(); cam.position.set(0, 0.7, 8.4); cam.lookAt(0, 0, 0);
  r.setSize(1200, 960, false);
  r.render(cena, cam);
  // piso e parede com a mesma cor: a parede vira a cor do piso ao longe (fundo infinito)
  const u = r.domElement.toDataURL("image/jpeg", 0.88);
  cena.remove(m, piso); cena.background = null; cam.aspect = 1; cam.updateProjectionMatrix(); return u;
};
