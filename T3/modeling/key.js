import * as THREE from "three";

export const KEY_RADIUS = 0.4;
// Intensidade base do brilho; o pulso em keyControls.js oscila em torno dela.
export const KEY_EMISSIVE_INTENSITY = 1.6;

// Cor padrão de fallback (cada chave recebe a cor do seu pedestal via PEDESTAL_KEYS).
export const KEY_COLOR = 0xe6ff00;

export function createKeyMaterial(color = KEY_COLOR) {
  return new THREE.MeshPhongMaterial({
    color,
    emissive: color,
    emissiveIntensity: KEY_EMISSIVE_INTENSITY,
    specular: 0xffffff,
    shininess: 120,
  });
}

export function createKeyMesh(material = createKeyMaterial()) {
  const key = new THREE.Mesh(new THREE.SphereGeometry(KEY_RADIUS, 24, 24), material);
  key.castShadow = true;
  key.userData.isKey = true;

  return key;
}
