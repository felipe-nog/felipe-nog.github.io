import * as THREE from "three";
import { CSG } from "../../libs/other/CSGMesh.js";

const auxMat = new THREE.Matrix4();

/**
 * Cria uma geometria de cortador de seteira (base retangular plana + topo em arco pleno)
 * usando ExtrudeGeometry fechada, garantindo cortes CSG limpos e rápidos.
 * Origem no centro em X/Z e na base em Y (y = 0 até straightHeight + width/2).
 */
export function createSlitGeometry(
  width = 1.0,
  straightHeight = 2.8,
  depth = 6.0,
  curveSegments = 6,
) {
  const halfW = width / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-halfW, 0);
  shape.lineTo(halfW, 0);
  shape.lineTo(halfW, straightHeight);
  shape.absarc(0, straightHeight, halfW, 0, Math.PI, false);
  shape.lineTo(-halfW, 0);

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments,
  });
  geom.translate(0, 0, -depth / 2);
  return geom;
}

/**
 * Subtrai uma lista de seteiras de uma malha base via CSG.
 * Cada item em `slits` aceita:
 * { x, y, z, rotY = 0, width = 1.0, straightHeight = 2.8, depth = 6.0 }
 */
export function subtractSlitsFromMesh(baseMesh, slits, material) {
  baseMesh.updateMatrix();
  let csgResult = CSG.fromMesh(baseMesh);

  const geomCache = new Map();

  slits.forEach((slit) => {
    const width = slit.width ?? 1.0;
    const straightHeight = slit.straightHeight ?? 2.8;
    const depth = slit.depth ?? 6.0;
    const key = `${width}_${straightHeight}_${depth}`;

    let geom = geomCache.get(key);
    if (!geom) {
      geom = createSlitGeometry(width, straightHeight, depth);
      geomCache.set(key, geom);
    }

    const cutter = new THREE.Mesh(geom);
    cutter.position.set(slit.x, slit.y, slit.z);
    if (slit.rotY) cutter.rotation.y = slit.rotY;
    cutter.updateMatrix();

    csgResult = csgResult.subtract(CSG.fromMesh(cutter));
  });

  geomCache.forEach((geom) => geom.dispose());

  const mesh = CSG.toMesh(csgResult, auxMat, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
