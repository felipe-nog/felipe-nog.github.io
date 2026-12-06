import * as THREE from "three";
import { Water } from "../build/jsm/objects/Water.js";
import { loadingManager } from "../loading/loadingManager.js";

const WATER_NORMALS_PATH = "./assets/textures/NormalMapping/waternormals.jpg";

/**
 * Cria a superfície refletiva ao redor do castelo, preservando a abertura
 * quadrada alinhada ao portal para que a queda continue desimpedida.
 */
export function createCastleWater(castleScale) {
  const halfOpening = 3.15 * castleScale;
  const portalCenterZ = 10 * castleScale;
  const halfExtent = 300;

  const shape = new THREE.Shape();
  shape.moveTo(-halfExtent, -halfExtent);
  shape.lineTo(halfExtent, -halfExtent);
  shape.lineTo(halfExtent, halfExtent);
  shape.lineTo(-halfExtent, halfExtent);
  shape.closePath();

  // A malha será girada -90° no eixo X: Y local negativo corresponde ao Z
  // positivo do mundo. A forma vazada coincide com a abertura dos pisos CSG.
  const opening = new THREE.Path();
  opening.moveTo(-halfOpening, -portalCenterZ - halfOpening);
  opening.lineTo(-halfOpening, -portalCenterZ + halfOpening);
  opening.lineTo(halfOpening, -portalCenterZ + halfOpening);
  opening.lineTo(halfOpening, -portalCenterZ - halfOpening);
  opening.closePath();
  shape.holes.push(opening);

  const waterNormals = new THREE.TextureLoader(loadingManager).load(
    WATER_NORMALS_PATH,
    (texture) => {
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
    },
  );

  const water = new Water(new THREE.ShapeGeometry(shape), {
    textureWidth: 512,
    textureHeight: 512,
    waterNormals,
    sunDirection: new THREE.Vector3(0.4, 0.8, 0.3),
    sunColor: 0xfff1d2,
    waterColor: 0x164b70,
    distortionScale: 3.7,
    alpha: 1,
  });
  water.name = "castleAnimatedWater";
  water.rotation.x = -Math.PI / 2;
  water.position.y = -0.55;
  water.material.uniforms.size.value = 1.0;
  water.renderOrder = 1;
  return water;
}

export function updateCastleWater(water, delta, directionalLight) {
  water.material.uniforms.time.value += delta;
  water.material.uniforms.sunDirection.value
    .copy(directionalLight.position)
    .normalize();
}
