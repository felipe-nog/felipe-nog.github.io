import * as THREE from "three";
import { createShield } from "../modeling/shield.js";

// Distância do escudo à câmera (referencial da câmera, olhando para -Z)
const SHIELD_DISTANCE = 0.5;
// Sobra para o escudo passar das bordas e não deixar frestas
const SCREEN_MARGIN = 1.06;

// Quanto leva (s) para completar a troca besta e escudo
const TRANSITION_TIME = 0.28;

const easeInOut = (t) => t * t * (3 - 2 * t);

export function setupShieldSystem(camera) {
  const shield = createShield(camera);

  let wantsShield = false;
  let enabled = true; // falso na câmera orbital
  let progress = 0;

  function setHeld(held) {
    wantsShield = held;
  }

  function setEnabled(value) {
    enabled = value;
    if (!enabled) {
      wantsShield = false;
      progress = 0;
      shield.visible = false;
    }
  }

  function update(delta) {
    const target = enabled && wantsShield ? 1 : 0;
    const step = delta / TRANSITION_TIME;
    progress = THREE.MathUtils.clamp(
      progress + Math.sign(target - progress) * step,
      0,
      1,
    );
    if (Math.abs(target - progress) < step) progress = target;

    const t = easeInOut(progress);
    shield.visible = enabled && shield.userData.ready && progress > 0;
    if (!shield.visible) return;

    // Área visível à distância do escudo: ele cobre toda a largura e a metade da altura
    const visibleHeight =
      2 * SHIELD_DISTANCE * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const visibleWidth = visibleHeight * camera.aspect;
    const { baseSize } = shield.userData;
    const scale =
      Math.max(
        visibleWidth / baseSize.x,
        (visibleHeight / 2) / baseSize.y,
      ) * SCREEN_MARGIN;
    shield.scale.setScalar(scale);

    // Erguido: topo do escudo no meio da tela. Abaixado: fora da tela, embaixo.
    const shieldHeight = baseSize.y * scale;
    const raisedY = -shieldHeight / 2;
    const loweredY = raisedY - visibleHeight / 2;
    shield.position.set(0, THREE.MathUtils.lerp(loweredY, raisedY, t), -SHIELD_DISTANCE);
    shield.rotation.set(0, 0, 0);
  }

  return {
    setHeld,
    setEnabled,
    update,
    // Escudo "ativo" para efeito de dano: só quando praticamente levantado
    isActive: () => enabled && progress > 0.6,
    // 0 = besta em mãos, 1 = besta totalmente abaixada
    getProgress: () => easeInOut(progress),
  };
}
