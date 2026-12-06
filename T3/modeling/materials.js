import * as THREE from "three";
import { loadingManager } from "../loading/loadingManager.js";
import { PEDESTAL_KEYS } from "./pedestalKeys.js";

const TEXTURE_PATH = "./assets/textures/";

// O loader usa o LoadingManager do jogo: as texturas entram na barra de progresso.
const textureLoader = new THREE.TextureLoader(loadingManager);

function loadTexture(file, { isColor = false, tileSize = null } = {}) {
  const texture = textureLoader.load(TEXTURE_PATH + file);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  if (isColor) texture.colorSpace = THREE.SRGBColorSpace;
  if (tileSize) texture.repeat.set(1 / tileSize, 1 / tileSize);
  return texture;
}

function createTexturedMaterial({
  color,
  normal,
  tileSize = null,
  normalScale = 1,
  tint = 0xffffff,
  roughness = 0.92,
  metalness = 0.0,
  weathering = false,
}) {
  const material = new THREE.MeshStandardMaterial({
    color: tint,
    map: loadTexture(color, { isColor: true, tileSize }),
    roughness,
    metalness,
    vertexColors: weathering,
  });
  if (normal) {
    material.normalMap = loadTexture(normal, { tileSize });
    material.normalScale.set(normalScale, normalScale);
  }
  material.userData.worldUV = tileSize !== null;
  material.userData.weathering = weathering;
  return material;
}

export function createCastleMaterials() {
  return {
    matPedra: createTexturedMaterial({
      color: "castle/bodiam_stone_color.jpg",
      normal: "castle/castle_stone_normal.jpg",
      tileSize: 14,
      normalScale: 1.7,
      roughness: 0.92,
      weathering: true,
    }),
    matPedraMusgo: createTexturedMaterial({
      color: "castle/bodiam_stone_moss_color.jpg",
      normal: "castle/castle_stone_normal.jpg",
      tileSize: 12,
      normalScale: 1.6,
      roughness: 0.94,
      weathering: true,
    }),
    matPedraEscura: createTexturedMaterial({
      color: "castle/dark_stone_color.jpg",
      normal: "castle/dark_stone_normal.jpg",
      tileSize: 10,
      normalScale: 1.6,
      roughness: 0.86,
    }),
    matMadeira: createTexturedMaterial({
      color: "wood/gate_wood_color.jpg",
      normal: "wood/gate_wood_normal.jpg",
      normalScale: 1.4,
      roughness: 0.85,
    }),
    matTelhado: createTexturedMaterial({
      color: "roof/roof_slates_color.jpg",
      normal: "roof/roof_slates_normal.jpg",
      tileSize: 8,
      normalScale: 1.5,
      tint: 0xa2a09a,
      roughness: 0.88,
    }),
    matGrama: createTexturedMaterial({
      color: "ground/grass_color.jpg",
      normal: "ground/grass_normal.jpg",
      tileSize: 10,
      normalScale: 0.8,
      roughness: 0.96,
    }),
    matTerra: createTexturedMaterial({
      color: "ground/courtyard_gravel_color.jpg",
      normal: "ground/sand_path_normal.jpg",
      tileSize: 9,
      normalScale: 1.1,
      roughness: 0.95,
    }),
    matAreia: createTexturedMaterial({
      color: "ground/sand_path_color.jpg",
      normal: "ground/sand_path_normal.jpg",
      tileSize: 7,
      normalScale: 1.2,
      tint: 0xf4e6cc,
      roughness: 0.94,
    }),
    matAgua: new THREE.MeshLambertMaterial({ color: "rgb(35, 80, 120)" }),

    matPortal: createTexturedMaterial({
      color: "portal/portal_seal_color.png",
      normal: "portal/portal_seal_normal.png",
      normalScale: 1.7,
      roughness: 0.78,
      metalness: 0.08,
    }),

    matPedestais: PEDESTAL_KEYS.map(({ name }) =>
      createTexturedMaterial({
        color: `portal/pedestal_${name}_color.png`,
        normal: `portal/pedestal_${name}_normal.png`,
        normalScale: 1.7,
        roughness: 0.8,
        metalness: 0.05,
      }),
    ),
  };
}
