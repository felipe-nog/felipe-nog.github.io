import * as THREE from "three";
import { subtractSlitsFromMesh } from "./slitUtils.js";

export function buildWalls(grupoCastelo, materials) {
  const { matPedra, matPedraMusgo = matPedra, matPedraEscura = matPedra } = materials;

  function buildSlitWall(geometry, position, slits) {
    const baseMesh = new THREE.Mesh(geometry, matPedra);
    baseMesh.position.set(position[0], position[1], position[2]);
    const mesh = subtractSlitsFromMesh(baseMesh, slits, matPedra);
    grupoCastelo.add(mesh);
    return mesh;
  }

  // Geometrias dos muros perimetrais
  const geomMuroHoriz = new THREE.BoxGeometry(70, 20, 4);
  const geomMuroVertEsq = new THREE.BoxGeometry(4, 20, 35);
  const geomMuroVertDir = new THREE.BoxGeometry(4, 20, 70);

  const geomMuroFrenteEsq = new THREE.BoxGeometry(26, 20, 4);
  const geomMuroFrenteDir = new THREE.BoxGeometry(26, 20, 4);
  const geomMuroSobrePorta = new THREE.BoxGeometry(10, 12, 2);

  // Geometrias dos muros em L na esquerda do castelo
  const geomMuroEsqPequeno = new THREE.BoxGeometry(1, 20, 20);
  const geomMuroEmL = new THREE.BoxGeometry(8, 20, 1);
  const geomComplementoMuroEmL = new THREE.BoxGeometry(1, 20, 19);

  // Muro do Fundo (z = -40): seteiras espaçadas em 2 níveis nos trechos laterais à torre central
  const slitsMuroFundo = [
    // Trecho esquerdo (x de -34 a -5)
    ...[-27, -13].map((x) => ({ x, y: 12.5, z: -40, width: 1.0, straightHeight: 3.0 })),
    { x: -20, y: 5.0, z: -40, width: 1.0, straightHeight: 3.0 },
    // Trecho direito (x de 5 a 34)
    ...[13, 27].map((x) => ({ x, y: 12.5, z: -40, width: 1.0, straightHeight: 3.0 })),
    { x: 20, y: 5.0, z: -40, width: 1.0, straightHeight: 3.0 },
  ];
  buildSlitWall(geomMuroHoriz, [0, 10, -40], slitsMuroFundo);

  // Muro Esquerdo (x = -38, z de -35 a 0): seteiras espaçadas em 2 níveis
  const slitsMuroEsq = [
    ...[-27, -11].map((z) => ({
      x: -38,
      y: 12.5,
      z,
      rotY: Math.PI / 2,
      width: 1.0,
      straightHeight: 3.0,
    })),
    ...[-19, -5].map((z) => ({
      x: -38,
      y: 5.0,
      z,
      rotY: Math.PI / 2,
      width: 1.0,
      straightHeight: 3.0,
    })),
  ];
  buildSlitWall(geomMuroVertEsq, [-38, 10, -17.5], slitsMuroEsq);

  // Muro Direito (x = 38, z de -35 a 35): seteiras espaçadas em 2 níveis escalonados
  const slitsMuroDir = [
    ...[-26, -9, 9, 26].map((z) => ({
      x: 38,
      y: 12.5,
      z,
      rotY: Math.PI / 2,
      width: 1.0,
      straightHeight: 3.0,
    })),
    ...[-17.5, 0, 17.5].map((z) => ({
      x: 38,
      y: 5.0,
      z,
      rotY: Math.PI / 2,
      width: 1.0,
      straightHeight: 3.0,
    })),
  ];
  buildSlitWall(geomMuroVertDir, [38, 10, 0], slitsMuroDir);

  // Muro Frontal Esquerdo (z = 40, trecho exposto x de -34 a -15): 3 seteiras escalonadas
  const slitsMuroFrenteEsq = [
    ...[-28.5, -20.5].map((x) => ({ x, y: 12.5, z: 40, width: 1.0, straightHeight: 3.0 })),
    { x: -24.5, y: 5.0, z: 40, width: 1.0, straightHeight: 3.0 },
  ];
  buildSlitWall(geomMuroFrenteEsq, [-21.5, 10, 40], slitsMuroFrenteEsq);

  // Muro Frontal Direito (z = 40, trecho exposto x de 15 a 34): 3 seteiras escalonadas
  const slitsMuroFrenteDir = [
    ...[20.5, 28.5].map((x) => ({ x, y: 12.5, z: 40, width: 1.0, straightHeight: 3.0 })),
    { x: 24.5, y: 5.0, z: 40, width: 1.0, straightHeight: 3.0 },
  ];
  buildSlitWall(geomMuroFrenteDir, [21.5, 10, 40], slitsMuroFrenteDir);

  // Construção dos muros em L na esquerda com seteiras espaçadas
  buildSlitWall(geomMuroEsqPequeno, [-45, 10, 10], [
    { x: -45, y: 12.0, z: 15.5, rotY: Math.PI / 2, width: 0.9, straightHeight: 2.8, depth: 3.0 },
  ]);

  buildSlitWall(geomMuroEmL, [-41.5, 10, 20], [
    { x: -41.5, y: 12.0, z: 20, width: 0.9, straightHeight: 2.8, depth: 3.0 },
  ]);

  buildSlitWall(geomComplementoMuroEmL, [-38, 10, 29], [
    { x: -38, y: 12.5, z: 25.0, rotY: Math.PI / 2, width: 0.9, straightHeight: 2.8, depth: 3.0 },
    { x: -38, y: 5.5, z: 30.0, rotY: Math.PI / 2, width: 0.9, straightHeight: 2.8, depth: 3.0 },
  ]);

  // Construção do muro sobre a porta com seteira central acima do arco de entrada
  buildSlitWall(geomMuroSobrePorta, [0, 22, 40], [
    { x: 0, y: 20.5, z: 40, width: 0.95, straightHeight: 2.6, depth: 4.0 },
  ]);

  // Embasamento úmido na linha d'água do fosso (faixa de pedra escura como nas fotos de Bodiam)
  function addWaterlinePlinth(w, d, x, z) {
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(w, 2.5, d),
      matPedraEscura,
    );
    plinth.position.set(x, 0.75, z);
    plinth.userData.collisionType = "none";
    grupoCastelo.add(plinth);
  }
  addWaterlinePlinth(70, 0.35, 0, -42.1);       // Face externa do muro do fundo
  addWaterlinePlinth(0.35, 70, 40.1, 0);        // Face externa do muro direito
  addWaterlinePlinth(0.35, 35, -40.1, -17.5);   // Face externa do muro esquerdo
  addWaterlinePlinth(20, 0.35, -24.5, 42.1);    // Face externa frontal esquerda (evita o portão)
  addWaterlinePlinth(20, 0.35, 24.5, 42.1);     // Face externa frontal direita (evita o portão)
  addWaterlinePlinth(0.35, 20, -45.6, 10);      // Muro em L externo
  addWaterlinePlinth(8.2, 0.35, -41.5, 20.6);   // Dobra em L
  addWaterlinePlinth(0.35, 19, -38.6, 29);      // Complemento do muro em L

  // Topos dos muros (caminháveis, em pedra mais envelhecida com musgo)
  const alturaTopoMuro = 0.1;

  const topoMuroFundo = new THREE.Mesh(
    new THREE.BoxGeometry(70, alturaTopoMuro, 4),
    matPedraMusgo,
  );
  topoMuroFundo.position.set(0, 20.05, -40);
  topoMuroFundo.userData.collisionType = "walkable";
  grupoCastelo.add(topoMuroFundo);

  const topoMuroEsq = new THREE.Mesh(
    new THREE.BoxGeometry(4, alturaTopoMuro, 70),
    matPedraMusgo,
  );
  topoMuroEsq.position.set(-38, 20.05, 0);
  topoMuroEsq.userData.collisionType = "walkable";
  grupoCastelo.add(topoMuroEsq);

  const topoMuroDir = topoMuroEsq.clone();
  topoMuroDir.position.x = 38;
  grupoCastelo.add(topoMuroDir);

  const topoMuroFrenteEsq = new THREE.Mesh(
    new THREE.BoxGeometry(26, alturaTopoMuro, 4),
    matPedraMusgo,
  );
  topoMuroFrenteEsq.position.set(-21.5, 20.05, 40);
  topoMuroFrenteEsq.userData.collisionType = "walkable";
  grupoCastelo.add(topoMuroFrenteEsq);

  const topoMuroFrenteDir = topoMuroFrenteEsq.clone();
  topoMuroFrenteDir.position.x = 21.5;
  grupoCastelo.add(topoMuroFrenteDir);

  const topoMuroEsqPequeno = new THREE.Mesh(
    new THREE.BoxGeometry(1, alturaTopoMuro, 20),
    matPedraMusgo,
  );
  topoMuroEsqPequeno.position.set(-45, 20.05, 10);
  topoMuroEsqPequeno.userData.collisionType = "walkable";
  grupoCastelo.add(topoMuroEsqPequeno);

  const topoMuroEmL = new THREE.Mesh(
    new THREE.BoxGeometry(8, alturaTopoMuro, 1),
    matPedraMusgo,
  );
  topoMuroEmL.position.set(-41.5, 20.05, 20);
  topoMuroEmL.userData.collisionType = "walkable";
  grupoCastelo.add(topoMuroEmL);

  const topoComplementoMuroEmL = new THREE.Mesh(
    new THREE.BoxGeometry(1, alturaTopoMuro, 19),
    matPedraMusgo,
  );
  topoComplementoMuroEmL.position.set(-38, 20.05, 29);
  topoComplementoMuroEmL.userData.collisionType = "walkable";
  grupoCastelo.add(topoComplementoMuroEmL);
}
