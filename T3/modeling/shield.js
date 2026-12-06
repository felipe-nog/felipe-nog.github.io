import * as THREE from "three";
import { GLTFLoader } from "../build/jsm/loaders/GLTFLoader.js";
import { loadingManager } from "../loading/loadingManager.js";

const MODEL_PATH = "./assets/shield/dragon_shield.glb";
const SHIELD_WOOD_COLOR = "./assets/textures/weapons/shield_wood_color.jpg";
const SHIELD_WOOD_NORMAL = "./assets/textures/weapons/shield_wood_normal.jpg";

export const SHIELD_HEIGHT = 0.5;

const textureLoader = new THREE.TextureLoader(loadingManager);

function loadGlbTexture(path, isColor = false) {
  const tex = textureLoader.load(path);
  // Modelos glTF/GLB usam flipY = false e RepeatWrapping (várias ilhas UV usam u > 1)
  tex.flipY = false;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createShield(camera) {
  const shield = new THREE.Group();
  shield.visible = false;
  camera.add(shield);

  const woodColorMap = loadGlbTexture(SHIELD_WOOD_COLOR, true);
  const woodNormalMap = loadGlbTexture(SHIELD_WOOD_NORMAL, false);

  new GLTFLoader(loadingManager).load(
    MODEL_PATH,
    (gltf) => {
      const model = gltf.scene;

      model.traverse((object) => {
        if (!object.isMesh) return;
        object.frustumCulled = false; // preso à câmera
        const material = object.material;

        // Aplica a textura com tábuas de madeira foscas na face interna do escudo
        material.map = woodColorMap;
        material.normalMap = woodNormalMap;
        material.normalScale.set(1.15, 1.15);
        material.metalnessMap = null;
        material.roughnessMap = null;
        material.metalness = 0.05;
        material.roughness = 0.88;
        material.emissiveIntensity = 0.4;
        material.side = THREE.DoubleSide;
        material.needsUpdate = true;
      });

      // Normaliza escala e centro
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      model.scale.setScalar(SHIELD_HEIGHT / size.y);
      box.setFromObject(model);
      model.position.sub(box.getCenter(new THREE.Vector3()));

      // O jogador vê o verso do escudo (como segurar um escudo no Minecraft):
      // o pivô gira 180° em Y, mantendo o modelo centralizado na origem.
      const pivot = new THREE.Group();
      pivot.rotation.y = Math.PI;
      pivot.add(model);

      shield.add(pivot);
      shield.userData.model = model;
      shield.userData.ready = true;
    },
    undefined,
    (error) => console.error("Falha ao carregar o escudo:", error),
  );

  return shield;
}
