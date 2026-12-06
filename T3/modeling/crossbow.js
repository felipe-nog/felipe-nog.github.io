import * as THREE from "three";
import { setDartTemplate } from "./dart.js";
import { OBJLoader } from "../build/jsm/loaders/OBJLoader.js";
import { loadingManager } from "../loading/loadingManager.js";

const ASSET_PATH = "./assets/crossbow/";

export const CROSSBOW_LOCAL_POSITION = new THREE.Vector3(0.17, -0.15, -0.5);
const CROSSBOW_SCALE = 0.8;
const BOLT_SCALE = 2.5;

const BOLT_REST_POSITION = new THREE.Vector3(0, 0.055, -0.3);

const textureLoader = new THREE.TextureLoader(loadingManager);

function loadMaterial({ color, normal }) {
  const map = textureLoader.load(ASSET_PATH + color);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const normalMap = textureLoader.load(ASSET_PATH + normal);
  normalMap.anisotropy = 4;

  return new THREE.MeshStandardMaterial({
    map,
    normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.78,
    metalness: 0.15,
  });
}

function loadObj(file) {
  return new Promise((resolve, reject) => {
    const loader = new OBJLoader(loadingManager);
    loader.setPath(ASSET_PATH);
    loader.load(file, resolve, undefined, reject);
  });
}

// Cada parte do .obj usa sua textura de cor + normal map correspondentes.
const PART_TEXTURES = {
  body: {
    color: "medieval_crossbow_static_parts_color.png",
    normal: "medieval_crossbow_static_parts_normal.png",
  },
  bolt: {
    color: "bolt_color.png",
    normal: "bolt_normal.png",
  },
};
const DYNAMIC_TEXTURE = {
  color: "medieval_crossbow_dynamic_parts_color.png",
  normal: "medieval_crossbow_dynamic_parts_normal.png",
};

/**
 * Besta medieval importada (OBJ), anexada à câmera e apontando para -Z.
 * Retorna imediatamente o grupo, o dardo carregado e o ponto de saída
 * (ponta do dardo); a geometria é preenchida quando o modelo termina de
 * carregar. `dart` e `muzzle` ficam no referencial da besta.
 */
export function createCrossbow(camera) {
  const crossbow = new THREE.Group();
  const dart = new THREE.Group();
  const muzzle = new THREE.Object3D();
  crossbow.add(dart, muzzle);

  const materials = new Map();
  const materialFor = (spec) => {
    if (!materials.has(spec.color)) materials.set(spec.color, loadMaterial(spec));
    return materials.get(spec.color);
  };

  loadObj("medieval_crossbow.obj")
    .then((model) => {
      const bolt = model.getObjectByName("bolt");

      model.traverse((object) => {
        if (!object.isMesh) return;
        object.material = materialFor(
          PART_TEXTURES[object.name] ?? DYNAMIC_TEXTURE,
        );
      });

      // Separa o virote para que ele possa deslizar/sumir de forma independente.
      model.remove(bolt);
      const box = new THREE.Box3().setFromObject(bolt);
      const center = box.getCenter(new THREE.Vector3());
      bolt.position.sub(center);
      dart.add(bolt);

      // Cópia em escala de mundo para os projéteis em voo (aponta para -Z).
      // O giro de 180° fica no pivô: girar o próprio virote deslocaria o centro.
      const flying = new THREE.Group();
      flying.rotation.y = Math.PI;
      flying.add(bolt.clone());
      const holder = new THREE.Group();
      holder.scale.setScalar(CROSSBOW_SCALE * BOLT_SCALE);
      holder.add(flying);
      holder.userData.tipOffset =
        ((box.max.z - box.min.z) / 2) * CROSSBOW_SCALE * BOLT_SCALE;
      setDartTemplate(holder);
      dart.scale.setScalar(BOLT_SCALE);
      dart.userData.tipOffset = ((box.max.z - box.min.z) / 2) * BOLT_SCALE;

      model.rotation.y = Math.PI; // frente do modelo (+Z) → -Z
      crossbow.add(model);

      // O pivô do dardo vive no referencial da besta (já virada para -Z).
      dart.rotation.y = Math.PI;
      dart.position.copy(BOLT_REST_POSITION);
      muzzle.position.copy(dart.position);
      muzzle.position.z -= dart.userData.tipOffset;
      dart.userData.restZ = dart.position.z;
      dart.userData.ready = true;
    })
    .catch((error) => console.error("Falha ao carregar a besta:", error));

  crossbow.position.copy(CROSSBOW_LOCAL_POSITION);
  crossbow.scale.setScalar(CROSSBOW_SCALE);
  camera.add(crossbow);

  return { crossbow, muzzle, dart };
}

export function getMuzzleWorldPosition(muzzle, target = new THREE.Vector3()) {
  return muzzle.getWorldPosition(target);
}
