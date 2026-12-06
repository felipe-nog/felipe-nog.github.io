import * as THREE from "three";
import { subtractSlitsFromMesh } from "./slitUtils.js";

export function buildGuardTowers(grupoCastelo, materialsOrStone) {
  const matPedra = materialsOrStone?.matPedra ?? materialsOrStone;
  const matPedraMusgo = materialsOrStone?.matPedraMusgo ?? matPedra;
  const matPedraEscura = materialsOrStone?.matPedraEscura ?? matPedra;

  // Geometrias das torres
  const geomTorreCentro = new THREE.BoxGeometry(10, 28, 12);
  const geomTorreComplementar = new THREE.BoxGeometry(10, 28, 12);
  const geomMiniTorre = new THREE.CylinderGeometry(1.6, 1.6, 5, 16);
  const geomDenteMiniTorre = new THREE.BoxGeometry(0.7, 0.6, 0.7);

  // Torre Central do Fundo (0, 14, -40) com seteiras equilibradas nas 4 faces
  const baseCentroFundo = new THREE.Mesh(geomTorreCentro, matPedra);
  baseCentroFundo.position.set(0, 14, -40);
  const slitsCentroFundo = [
    // Face externa traseira (z = -46): coluna central em 3 níveis
    { x: 0, y: 5.0, z: -45.5, width: 0.95, straightHeight: 2.8, depth: 2.4 },
    { x: 0, y: 12.5, z: -45.5, width: 0.95, straightHeight: 2.8, depth: 2.4 },
    { x: 0, y: 20.0, z: -45.5, width: 0.95, straightHeight: 2.8, depth: 2.4 },
    // Face interna voltada para o pátio (z = -34)
    { x: 0, y: 10.5, z: -34.5, width: 0.95, straightHeight: 2.8, depth: 2.4 },
    { x: 0, y: 21.5, z: -34.5, width: 0.95, straightHeight: 2.6, depth: 2.4 },
    // Faces laterais (x = -5 e x = +5)
    ...[-4.5, 4.5].flatMap((x) => [
      { x, y: 12.5, z: -43.8, rotY: Math.PI / 2, width: 0.9, straightHeight: 2.8, depth: 2.4 },
      { x, y: 21.5, z: -40.0, rotY: Math.PI / 2, width: 0.9, straightHeight: 2.6, depth: 2.4 },
    ]),
  ];
  const torreCentroFundo = subtractSlitsFromMesh(baseCentroFundo, slitsCentroFundo, matPedra);
  grupoCastelo.add(torreCentroFundo);

  // Torre Lateral do Muro em L (-45, 14, 5) com seteiras equilibradas
  const baseMuroEmL = new THREE.Mesh(geomTorreComplementar, matPedra);
  baseMuroEmL.position.set(-45, 14, 5);
  const slitsMuroEmL = [
    // Face externa oeste (x = -50): coluna central em 3 níveis
    { x: -49.5, y: 5.0, z: 5, rotY: Math.PI / 2, width: 0.95, straightHeight: 2.8, depth: 2.4 },
    { x: -49.5, y: 12.5, z: 5, rotY: Math.PI / 2, width: 0.95, straightHeight: 2.8, depth: 2.4 },
    { x: -49.5, y: 20.0, z: 5, rotY: Math.PI / 2, width: 0.95, straightHeight: 2.8, depth: 2.4 },
    // Face frontal (+Z, z = 11)
    { x: -47.4, y: 12.5, z: 10.5, width: 0.9, straightHeight: 2.8, depth: 2.4 },
    { x: -42.6, y: 20.5, z: 10.5, width: 0.9, straightHeight: 2.8, depth: 2.4 },
    // Face traseira (-Z, z = -1)
    { x: -47.4, y: 12.5, z: -0.5, width: 0.9, straightHeight: 2.8, depth: 2.4 },
    { x: -42.6, y: 20.5, z: -0.5, width: 0.9, straightHeight: 2.8, depth: 2.4 },
    // Face interna leste (+X, x = -40)
    { x: -40.5, y: 10.5, z: 5, rotY: Math.PI / 2, width: 0.95, straightHeight: 2.8, depth: 2.4 },
    { x: -40.5, y: 21.5, z: 5, rotY: Math.PI / 2, width: 0.95, straightHeight: 2.6, depth: 2.4 },
  ];
  const torreMuroEmL = subtractSlitsFromMesh(baseMuroEmL, slitsMuroEmL, matPedra);
  grupoCastelo.add(torreMuroEmL);

  // Embasamento úmido na linha d'água das torres de guarda (faces voltadas ao fosso)
  const saiaCentroFundo = new THREE.Mesh(new THREE.BoxGeometry(10.5, 2.5, 4.5), matPedraEscura);
  saiaCentroFundo.position.set(0, 0.75, -44.0);
  saiaCentroFundo.userData.collisionType = "none";
  grupoCastelo.add(saiaCentroFundo);

  const saiaMuroEmL = new THREE.Mesh(new THREE.BoxGeometry(5.5, 2.5, 12.5), matPedraEscura);
  saiaMuroEmL.position.set(-47.5, 0.75, 5);
  saiaMuroEmL.userData.collisionType = "none";
  grupoCastelo.add(saiaMuroEmL);

  // Mini torre em cima da torreMuroEmL
  const miniTorreMuroEmL = new THREE.Mesh(geomMiniTorre, matPedra);
  miniTorreMuroEmL.position.set(-41.5, 29, 1);
  miniTorreMuroEmL.userData.uvMode = "cylinder";
  grupoCastelo.add(miniTorreMuroEmL);

  for (let j = 0; j < 5; j++) {
    const angGuarita = (j * 2 * Math.PI) / 5;
    const dente = new THREE.Mesh(geomDenteMiniTorre, matPedraMusgo);
    dente.position.x = -41.5 + Math.cos(angGuarita) * 1.3;
    dente.position.z = 1 + Math.sin(angGuarita) * 1.3;
    dente.position.y = 31.5;
    dente.rotation.y = -angGuarita;
    grupoCastelo.add(dente);
  }

  buildParapeitoMuroEmL(grupoCastelo, matPedraMusgo);
}

// Parapeito e dentes no topo da torreMuroEmL
function buildParapeitoMuroEmL(grupoCastelo, matPedra) {
  const geomParapeitoTorrePortao = new THREE.BoxGeometry(11.2, 1.5, 13.2);
  const parapeitoMuroEmL = new THREE.Mesh(geomParapeitoTorrePortao, matPedra);
  parapeitoMuroEmL.position.set(-45, 28, 5);
  grupoCastelo.add(parapeitoMuroEmL);

  const geomDentePortao = new THREE.BoxGeometry(0.8, 1.2, 0.8);
  const yDente = 29.35;

  // Dentes no topo da torreMuroEmL (Frente, Trás, Lateral Esquerda e Lateral Direita)
  for (let x = -49.8; x <= -40.2; x += 1.8) {
    const denteFrente = new THREE.Mesh(geomDentePortao, matPedra);
    denteFrente.position.set(x, yDente, 11.4);
    grupoCastelo.add(denteFrente);

    const denteTras = new THREE.Mesh(geomDentePortao, matPedra);
    denteTras.position.set(x, yDente, -1.4);
    grupoCastelo.add(denteTras);
  }
  for (let z = -0.6; z <= 10.6; z += 1.8) {
    const denteEsq = new THREE.Mesh(geomDentePortao, matPedra);
    denteEsq.position.set(-50.4, yDente, z);
    grupoCastelo.add(denteEsq);

    const denteDir = new THREE.Mesh(geomDentePortao, matPedra);
    denteDir.position.set(-39.6, yDente, z);
    grupoCastelo.add(denteDir);
  }
}
