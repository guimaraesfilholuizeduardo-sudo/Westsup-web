// Estúdio de luz usado pela cena e pelos retratos das peças: ambiente com difusores (softboxes) feito em código.
import { Scene, Mesh, BoxGeometry, PlaneGeometry, MeshBasicMaterial, BackSide, DoubleSide, PMREMGenerator, Color } from "../vendor/three.js";

export function criarAmbiente(renderer, parede = "#d9d6ea") {
  const s = new Scene();
  s.add(new Mesh(new BoxGeometry(20, 14, 20), new MeshBasicMaterial({ color: new Color(parede).multiplyScalar(0.62), side: BackSide })));
  const painel = (l, a, x, y, z, f, cor = "#ffffff") => {
    const m = new Mesh(new PlaneGeometry(l, a), new MeshBasicMaterial({ color: new Color(cor).multiplyScalar(f), side: DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  painel(9, 5, -3, 6.4, 3, 5.2, "#fffcf7");      // teto
  painel(4, 8, -9, 1.5, 3, 3.6);                 // lateral esquerda
  painel(1.6, 9, 9, 1, 2, 5.5);                  // filete direito
  painel(7, 3, 2, 2, 9.4, 1.7);       // frente
  painel(8, 1.2, 0, -5.5, 5, 1.1, "#ffd9c8");    // rebatedor de baixo
  const p = new PMREMGenerator(renderer), t = p.fromScene(s, 0.035).texture;
  p.dispose();
  return t;
}
