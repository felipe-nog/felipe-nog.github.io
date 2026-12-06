import * as THREE from "three";
import { playSound } from "./audioControls.js";
import {
  createKeyMaterial,
  createKeyMesh,
  KEY_EMISSIVE_INTENSITY,
} from "../modeling/key.js";
import { PEDESTAL_KEYS } from "../modeling/pedestalKeys.js";

const TOTAL_KEYS = PEDESTAL_KEYS.length;
const PICKUP_DISTANCE = 3.2;
const PEDESTAL_DISTANCE = 4.5;
const LIGHT_INTENSITY = 80;
const LIGHT_DISTANCE = 20;
const PARKED_Y = -50;

function toCssHex(colorInt) {
  return `#${colorInt.toString(16).padStart(6, "0")}`;
}

function createHud() {
  const hud = document.createElement("div");
  hud.style.cssText = `
    position: fixed; top: 16px; left: 16px; z-index: 10;
    display: flex; flex-direction: column; align-items: center; gap: 8px;
    padding: 10px 16px;
    background: rgba(10, 12, 20, 0.65); border: 1px solid rgba(255, 200, 80, 0.4);
    border-radius: 10px; font: 600 15px sans-serif; color: #ffe9b0;
    pointer-events: none; user-select: none;`;

  const title = document.createElement("span");
  hud.appendChild(title);

  const slotsRow = document.createElement("div");
  slotsRow.style.cssText = `display: flex; align-items: center; gap: 10px;`;
  hud.appendChild(slotsRow);

  const slots = PEDESTAL_KEYS.map((spec) => {
    const cssColor = toCssHex(spec.color);
    const slot = document.createElement("span");
    slot.style.cssText = `
      display: flex; align-items: center; justify-content: center;
      width: 20px; height: 20px; border-radius: 50%;
      border: 2px solid ${cssColor}; font-size: 12px; color: #111;
      transition: all 0.25s;`;
    slotsRow.appendChild(slot);
    return { element: slot, name: spec.name, cssColor };
  });

  document.body.appendChild(hud);

  const update = (carriedSet, placedSet) => {
    title.textContent = `Pedestais: ${placedSet.size}/${TOTAL_KEYS} · Carregadas: ${carriedSet.size}`;
    slots.forEach(({ element, name, cssColor }) => {
      const isPlaced = placedSet.has(name);
      const isCarried = carriedSet.has(name);
      element.textContent = isPlaced ? "✓" : "";
      element.style.background = isPlaced || isCarried ? cssColor : "transparent";
      element.style.opacity = isPlaced || isCarried ? "1" : "0.45";
      element.style.boxShadow = isPlaced
        ? `0 0 12px 3px ${cssColor}, inset 0 0 0 2px #ffffff`
        : isCarried
          ? `0 0 10px 2px ${cssColor}`
          : "none";
    });
  };

  update(new Set(), new Set());
  return update;
}

/**
 * Chaves coloridas (uma para cada pedestal), coleta por proximidade, HUD e atalho 'K'
 * (dá todas as chaves restantes; apertar de novo restaura as coletadas).
 * Cada chave só pode ser posicionada no pedestal de mesma cor.
 */
export function setupKeySystem(scene, camera, portalPuzzle) {
  const drops = [];
  const placedNames = new Set();

  const keyMaterials = new Map(
    PEDESTAL_KEYS.map((spec) => [spec.name, createKeyMaterial(spec.color)]),
  );

  // Uma única PointLight por cor, compartilhada entre a chave que cai do
  // inimigo e a que fica no pedestal (nunca estão ativas ao mesmo tempo).
  // Menos luzes na cena = menos custo em todos os fragmentos iluminados.
  const colorLights = new Map();
  const getColorLight = (spec) => {
    if (!colorLights.has(spec.name)) {
      const light = new THREE.PointLight(spec.color, 0, LIGHT_DISTANCE, 2);
      scene.add(light);
      colorLights.set(spec.name, light);
    }
    return colorLights.get(spec.name);
  };

  const createColorSlot = (spec) => {
    const material = keyMaterials.get(spec.name);
    const mesh = createKeyMesh(material);
    mesh.frustumCulled = false;
    mesh.userData.keyName = spec.name;
    mesh.userData.keyColor = spec.color;
    const light = getColorLight(spec);
    scene.add(mesh);
    const slot = { mesh, light, keyName: spec.name, keyColor: spec.color };
    park(slot);
    return slot;
  };

  // Fila de chaves coloridas que os inimigos derrubam (uma de cada cor)
  const dropPool = PEDESTAL_KEYS.map((spec) => createColorSlot(spec));
  // Reserva uma esfera própria por cor para encaixar nos pedestais (inclusive via atalho K)
  const pedestalSlots = new Map(
    PEDESTAL_KEYS.map((spec) => [spec.name, createColorSlot(spec)]),
  );

  const placedKeys = [];
  const collectedNames = new Set();
  const pedestals = portalPuzzle?.pedestals ?? [];
  const hatch = portalPuzzle?.hatch;
  const hatchSurface = portalPuzzle?.hatchSurface;
  const hatchRim = portalPuzzle?.rim;
  let hatchOpening = false;
  let hatchOpened = false;
  const keyWorldPosition = new THREE.Vector3();
  const pedestalWorldPosition = new THREE.Vector3();

  function park({ mesh, light, keyName }) {
    scene.add(mesh);
    mesh.position.set(0, PARKED_Y, 0);
    // A luz da cor é compartilhada: se a chave já está no pedestal, ela é dela
    if (placedNames.has(keyName)) return;
    light.position.copy(mesh.position);
    light.intensity = 0;
  }

  const renderHud = createHud();

  let cheatActive = false;

  const getActiveCarriedSet = () => {
    if (!cheatActive) return collectedNames;
    const allRemaining = new Set();
    PEDESTAL_KEYS.forEach(({ name }) => {
      if (!placedNames.has(name)) allRemaining.add(name);
    });
    return allRemaining;
  };

  const carried = () => getActiveCarriedSet().size;
  const updateHud = () => renderHud(getActiveCarriedSet(), placedNames);
  updateHud();

  window.addEventListener("keydown", (event) => {
    if (event.repeat || event.key.toLowerCase() !== "k") return;
    cheatActive = !cheatActive;
    updateHud();
  });

  function dropKey(position) {
    const slot = dropPool.shift();
    if (!slot) return;
    const { mesh, light } = slot;
    mesh.position.copy(position);
    if (!placedNames.has(slot.keyName)) {
      light.intensity = LIGHT_INTENSITY;
      light.position.copy(position);
    }

    drops.push({ slot, mesh, light, baseY: position.y, time: 0 });
  }

  const cameraPosition = new THREE.Vector3();
  let elapsed = 0;

  function placeCarriedKey() {
    const available = getActiveCarriedSet();
    if (available.size === 0) return;

    for (let i = 0; i < pedestals.length; i++) {
      const pedestal = pedestals[i];
      if (pedestal.userData.hasKey) continue;

      const requiredKey = pedestal.userData.keyName;
      if (!requiredKey || !available.has(requiredKey)) continue;

      pedestal.getWorldPosition(pedestalWorldPosition);
      if (pedestalWorldPosition.distanceTo(cameraPosition) > PEDESTAL_DISTANCE) continue;

      const slot = pedestalSlots.get(requiredKey);
      if (!slot) continue;

      collectedNames.delete(requiredKey);
      placedNames.add(requiredKey);

      const { mesh, light } = slot;
      pedestal.add(mesh);
      mesh.position.set(0, 1.7, 0);
      mesh.rotation.set(0, 0, 0);
      mesh.visible = true;
      mesh.getWorldPosition(keyWorldPosition);
      light.position.copy(keyWorldPosition);
      light.intensity = LIGHT_INTENSITY;
      pedestal.userData.hasKey = true;
      placedKeys.push({ slot, time: 0 });
      playSound("placeKey");
      updateHud();

      if (placedKeys.length === TOTAL_KEYS && hatch) {
        hatchOpening = true;
        playSound("door"); // abertura do portal
      }
      return;
    }
  }

  function update(delta) {
    elapsed += delta;
    camera.getWorldPosition(cameraPosition);

    for (let i = drops.length - 1; i >= 0; i--) {
      const drop = drops[i];
      drop.time += delta;
      drop.mesh.position.y = drop.baseY + Math.sin(drop.time * 2.5) * 0.15;
      drop.mesh.rotation.y += delta * 2;
      if (!placedNames.has(drop.slot.keyName)) drop.light.position.copy(drop.mesh.position);
      if (drop.mesh.position.distanceTo(cameraPosition) <= PICKUP_DISTANCE) {
        park(drop.slot);
        drops.splice(i, 1);
        if (!placedNames.has(drop.slot.keyName)) {
          collectedNames.add(drop.slot.keyName);
        }
        playSound("collectKey");
        updateHud();
      }
    }

    placeCarriedKey();
    const pulse = KEY_EMISSIVE_INTENSITY + Math.sin(elapsed * 4) * 0.4;
    keyMaterials.forEach((mat) => {
      mat.emissiveIntensity = pulse;
    });
    placedKeys.forEach(({ slot }, index) => {
      slot.mesh.getWorldPosition(keyWorldPosition);
      slot.light.position.copy(keyWorldPosition);
      slot.light.intensity = LIGHT_INTENSITY * (0.9 + Math.sin(elapsed * 3 + index) * 0.1);
    });

    if (hatchOpening && hatch.rotation.x > -Math.PI / 2) {
      hatch.rotation.x = Math.max(-Math.PI / 2, hatch.rotation.x - delta * 1.4);
    }
    if (hatchOpening && !hatchOpened && hatch.rotation.x <= -Math.PI / 2) {
      if (hatchSurface) hatchSurface.userData.collisionType = "none";
      if (hatchRim) hatchRim.userData.collisionType = "none";
      hatchOpened = true;
    }
  }

  function takeKey(keyName) {
    if (keyName) {
      if (!getActiveCarriedSet().has(keyName)) return false;
      collectedNames.delete(keyName);
      updateHud();
      return true;
    }
    const first = getActiveCarriedSet().values().next().value;
    if (!first) return false;
    collectedNames.delete(first);
    updateHud();
    return true;
  }

  return {
    dropKey,
    update,
    takeKey,
    carried,
    placedCount: () => placedKeys.length,
    isHatchOpen: () => hatchOpened,
  };
}
