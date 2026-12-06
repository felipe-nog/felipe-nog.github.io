import * as THREE from "three";
import { PEDESTAL_KEYS } from "../pedestalKeys.js";

/** Adiciona a escotilha circular e os quatro pedestais ao pátio interno. */
export function buildInteriorPortal(grupoCastelo, materials) {
  const { matPedra, matPedraEscura, matPortal, matPedestais } = materials;
  const grupoPortal = new THREE.Group();
  const centro = new THREE.Vector3(0, 0, 10);

  // A escotilha fica nivelada com o piso do castelo (y = 0.1).
  // RingGeometry é criada no plano XY; a rotação a deixa horizontal no XZ.
  const aro = new THREE.Mesh(
    new THREE.RingGeometry(3.7, 4.5, 48),
    matPedra,
  );
  aro.rotation.x = -Math.PI / 2;
  aro.position.set(centro.x, 0.16, centro.z);
  aro.userData.collisionType = "walkable";
  grupoPortal.add(aro);

  const conjuntoEscotilha = new THREE.Group();
  conjuntoEscotilha.position.set(centro.x, 0.12, centro.z - 3.68);

  // Grupos do CylinderGeometry: [lateral, tampa de cima, tampa de baixo].
  // As tampas usam o UV radial do cilindro para mostrar o selo inteiro.
  const escotilha = new THREE.Mesh(
    new THREE.CylinderGeometry(3.68, 3.68, 0.18, 48),
    [matPedraEscura, matPortal, matPortal],
  );
  escotilha.position.z = 3.68;
  escotilha.userData.collisionType = "walkable";
  conjuntoEscotilha.add(escotilha);

  // Frisos radiais discretos dividem visualmente a tampa em placas.
  // Ficam nas diagonais para não cobrir os símbolos dos pedestais no selo.
  const friso = new THREE.BoxGeometry(0.08, 0.025, 7.1);
  for (const angulo of [Math.PI / 4, -Math.PI / 4]) {
    const placa = new THREE.Mesh(friso, matPedraEscura);
    placa.position.set(0, 0.102, 3.68);
    placa.rotation.y = angulo;
    placa.userData.collisionType = "none";
    conjuntoEscotilha.add(placa);
  }
  grupoPortal.add(conjuntoEscotilha);

  // Quatro pedestais igualmente espaçados em volta da escotilha.
  const posicoes = [
    [-8, 0],
    [8, 0],
    [0, -8],
    [0, 8],
  ];

  const pedestais = [];
  posicoes.forEach(([x, z], indice) => {
    const pedestal = new THREE.Group();
    pedestal.position.set(centro.x + x, 0.1, centro.z + z);
    // Gira o pedestal para a face frontal (+Z local) ficar voltada para a escotilha
    pedestal.rotation.y = Math.atan2(-x, -z);
    pedestal.userData.hasKey = false;
    pedestal.userData.keyName = PEDESTAL_KEYS[indice].name;
    pedestal.userData.keyColor = PEDESTAL_KEYS[indice].color;

    const base = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.28, 2.4), matPedra);
    base.position.y = 0.14;
    pedestal.add(base);

    // Faces do BoxGeometry: [+X, -X, +Y, -Y, +Z (frontal), -Z (traseira)].
    // Frontal e traseira recebem a textura colorida exclusiva do pedestal.
    const matFaces = matPedestais[indice];
    const fuste = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 0.55, 1.35),
      [matPedra, matPedra, matPedra, matPedra, matFaces, matFaces],
    );
    fuste.position.y = 0.555;
    pedestal.add(fuste);

    const capitel = new THREE.Mesh(new THREE.BoxGeometry(2, 0.25, 2), matPedra);
    capitel.position.y = 0.955;
    pedestal.add(capitel);

    const apoio = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 1.5), matPedra);
    apoio.position.y = 1.14;
    pedestal.add(apoio);

    grupoPortal.add(pedestal);
    pedestais.push(pedestal);
  });

  grupoCastelo.add(grupoPortal);
  grupoPortal.userData.puzzle = {
    hatch: conjuntoEscotilha,
    hatchSurface: escotilha,
    rim: aro,
    pedestals: pedestais,
  };
  return grupoPortal;
}
