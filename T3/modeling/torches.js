import * as THREE from "three";
import Fire from "../libs/util/shaders/fire.js";
import { loadingManager } from "../loading/loadingManager.js";

const fireTexture = new THREE.TextureLoader(loadingManager).load(
  "./assets/textures/fire.png",
);
const metalMaterial = new THREE.MeshStandardMaterial({
  color: 0x302a24,
  metalness: 0.72,
  roughness: 0.48,
});

function createTorchAsset(woodMaterial, size = 1) {
  const torch = new THREE.Group();
  torch.userData.isTorch = true;
  torch.scale.setScalar(size);

  // Suporte de ferro preso à parede e haste de madeira.
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.34, 0.07),
    metalMaterial,
  );
  plate.position.set(0, 0.34, -0.17);
  torch.add(plate);

  const bracket = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 0.07, 0.32),
    metalMaterial,
  );
  bracket.position.set(0, 0.38, -0.035);
  torch.add(bracket);

  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.09, 0.78, 10),
    woodMaterial,
  );
  handle.position.y = 0.43;
  torch.add(handle);

  const lowerBand = new THREE.Mesh(
    new THREE.TorusGeometry(0.105, 0.025, 6, 12),
    metalMaterial,
  );
  lowerBand.rotation.x = Math.PI / 2;
  lowerBand.position.y = 0.72;
  torch.add(lowerBand);

  const brazier = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.19, 0.18, 10, 1, true),
    metalMaterial,
  );
  brazier.position.y = 0.86;
  torch.add(brazier);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.17, 0.025, 6, 12),
    metalMaterial,
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.95;
  torch.add(rim);

  // O shader volumétrico usa uma caixa pequena, apropriada para uma tocha.
  const flame = new Fire(fireTexture);
  flame.scale.set(0.31, 0.72, 0.31);
  flame.position.set(0, 1.22, 0.02);
  flame.setFileScale(new THREE.Vector3(1, 2.5, 1));
  flame.frustumCulled = false;
  torch.add(flame);

  const light = new THREE.PointLight(0xff8a3d, 10, 11 * size, 2);
  light.position.set(0, 1.15, 0.05);
  torch.add(light);

  return { torch, flame, light, baseIntensity: 10 };
}

/** Adiciona tochas nos interiores, torres, pórtico e quatro pedestais. */
export function buildCastleTorches(castle, materials) {
  const torches = [];
  const addTorch = (x, y, z, rotationY = 0, size = 1) => {
    const instance = createTorchAsset(materials.matMadeira, size);
    instance.torch.position.set(x, y, z);
    instance.torch.rotation.y = rotationY;
    castle.add(instance.torch);
    instance.phase = torches.length * 1.73;
    torches.push(instance);
  };

  // Uma tocha em cada parede lateral, voltadas para dentro das construções.
  for (const [x, z] of [[-15, 0], [15, -15]]) {
    addTorch(x - 5.45, 2.3, z, Math.PI / 2, 0.9);
    addTorch(x + 5.45, 2.3, z, -Math.PI / 2, 0.9);
  }

  // Torres cilíndricas dos quatro cantos: uma tocha por nível, alternando
  // entre as paredes opostas para iluminar os dois pavimentos sem excesso.
  const cornerTowers = [[-40, -40], [40, -40], [40, 40], [-40, 40]];
  cornerTowers.forEach(([x, z], towerIndex) => {
    [2.2, 22.5].forEach((y, level) => {
      const leftSide = (towerIndex + level) % 2 === 0;
      if (leftSide) addTorch(x - 4.65, y, z, Math.PI / 2, 0.85);
      else addTorch(x + 4.65, y, z, -Math.PI / 2, 0.85);
    });
  });

  // Duas tochas nas faces internas das torres do pórtico de entrada.
  addTorch(-4.83, 2.5, 38.0, Math.PI / 2, 0.95);
  addTorch(4.83, 2.5, 38.0, -Math.PI / 2, 0.95);

  // Torres centrais do fundo e da lateral, voltadas para o pátio interno.
  addTorch(-2.8, 2.8, -33.83, 0, 0.95);
  addTorch(2.8, 2.8, -33.83, 0, 0.95);
  addTorch(-39.83, 2.8, 2.8, Math.PI / 2, 0.95);
  addTorch(-39.83, 2.8, 7.2, Math.PI / 2, 0.95);

  // Uma tocha pequena no lado externo de cada pedestal, deixando livre o apoio da chave.
  const pedestals = castle.userData.portalInterior?.pedestals ?? [];
  pedestals.forEach((pedestal) => {
    const instance = createTorchAsset(materials.matMadeira, 0.48);
    instance.torch.position.set(0, 0.32, -1.16);
    pedestal.add(instance.torch);
    instance.phase = torches.length * 1.73;
    torches.push(instance);
  });

  castle.userData.torches = torches;
  return torches;
}

export function updateCastleTorches(torches, elapsedTime) {
  torches.forEach(({ flame, light, baseIntensity, phase }) => {
    flame.update(elapsedTime);
    light.intensity = baseIntensity *
      (0.88 + 0.12 * Math.sin(elapsedTime * 8 + phase));
  });
}
