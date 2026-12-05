import * as THREE from "three";
import { CSG } from "../../libs/other/CSGMesh.js";

/**
 * Cria elementos arquitetônicos avançados utilizando CSG (Constructive Solid Geometry):
 * Pórtico monumental arqueado do portão principal com arco pleno vazado via CSG.)
 */
export function buildCSGElements(grupoCastelo, materials) {
  const { matPedra, matPedraEscura } = materials;
  const auxMat = new THREE.Matrix4();

  // =============================================================
  // 1. PÓRTICO MONUMENTAL DO PORTÃO PRINCIPAL (z = 40)
  // Arco pleno vazado recortado via CSG emoldurando o portão de madeira
  // =============================================================
  const blocoPortico = new THREE.Mesh(new THREE.BoxGeometry(16.5, 18.0, 3.5), matPedra);
  blocoPortico.position.set(0, 9.0, 40.5);
  blocoPortico.updateMatrix();

  // Vão do arco: base reta (largura 8.4, altura 10.5) + topo arredondado (raio 4.2)
  const archBox = new THREE.Mesh(new THREE.BoxGeometry(8.4, 10.5, 5.0));
  archBox.position.set(0, 5.25, 40.5);
  archBox.updateMatrix();

  const archCyl = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 5.0, 24));
  archCyl.rotation.x = Math.PI / 2;
  archCyl.position.set(0, 10.5, 40.5);
  archCyl.updateMatrix();

  let porticoCSG = CSG.fromMesh(blocoPortico)
    .subtract(CSG.fromMesh(archBox))
    .subtract(CSG.fromMesh(archCyl));

  const meshPortico = CSG.toMesh(porticoCSG, auxMat, matPedra);
  meshPortico.castShadow = true;
  meshPortico.receiveShadow = true;
  meshPortico.userData.collisionType = "none";
  grupoCastelo.add(meshPortico);

  // Moldura decorativa no topo do pórtico
  const molduraPortico = new THREE.Mesh(
    new THREE.BoxGeometry(17.2, 0.8, 4.0),
    matPedraEscura || matPedra,
  );
  molduraPortico.position.set(0, 18.2, 40.5);
  molduraPortico.userData.collisionType = "none";
  grupoCastelo.add(molduraPortico);
}
