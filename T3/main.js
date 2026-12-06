import * as THREE from "three";
import { CSG } from "./libs/other/CSGMesh.js";
import {
  initRenderer,
  initCamera,
  onWindowResize,
} from "./libs/util/util.js";
import { setupCameraSystem } from "./controls/cameraControls.js";
import {
  setupMovementControls,
  updateMovement,
} from "./controls/movementControls.js";
import { buildCastle, updateDoors } from "./modeling/castle.js";
import { setupDayNightLighting } from "./lighting/dayNightLighting.js";
import { createCastleWater, updateCastleWater } from "./modeling/castleWater.js";
import { updateCastleTorches } from "./modeling/torches.js";
import { buildExternalLandscape } from "./modeling/externalLandscape.js";
import { setupEnemySystem } from "./controls/enemyControls.js";
import { setupKeySystem } from "./controls/keyControls.js";
import { waitForStart } from "./loading/loadingManager.js";
import { setupPlayerHealth } from "./controls/playerHealth.js";
import { setupVictoryScreen } from "./controls/victoryScreen.js";
import { playSound, setAudioListener, startAudio } from "./controls/audioControls.js";
import { setupShieldSystem } from "./controls/shieldControls.js";
import { setupPauseMenu } from "./controls/pauseMenu.js";
import {
  mountShootingSystem,
  setupShootingSystem,
  unMountShootingSystem,
} from "./controls/shootingControls.js";

let scene, renderer, camera, cameraSystem;

function createWaterFloorWithPortalOpening(castleScale) {
  const halfOpening = 3.15 * castleScale;
  const centerZ = 10 * castleScale;
  const materialAgua = new THREE.MeshLambertMaterial({
    color: "rgb(35, 75, 115)",
    side: THREE.DoubleSide,
    colorWrite: false,
    depthWrite: false,
  });
  const pisoBase = new THREE.Mesh(
    new THREE.BoxGeometry(600, 0.1, 600),
    materialAgua,
  );
  pisoBase.position.set(0, -0.55, 0);
  pisoBase.updateMatrix();

  const cortadorPortal = new THREE.Mesh(
    new THREE.BoxGeometry(halfOpening * 2, 1, halfOpening * 2),
  );
  cortadorPortal.position.set(0, -0.55, centerZ);
  cortadorPortal.updateMatrix();

  const aguaComAbertura = CSG.toMesh(
    CSG.fromMesh(pisoBase).subtract(CSG.fromMesh(cortadorPortal)),
    new THREE.Matrix4(),
    materialAgua,
  );
  aguaComAbertura.userData.collisionType = "walkable";
  aguaComAbertura.userData.walkableHoles = [
    {
      center: new THREE.Vector3(0, -0.55, centerZ),
      halfWidth: halfOpening,
      halfDepth: halfOpening,
    },
  ];
  return aguaComAbertura;
}

scene = new THREE.Scene();
renderer = initRenderer();
camera = initCamera(new THREE.Vector3(0, 4, 10));
camera.far = 4500;
camera.updateProjectionMatrix();
cameraSystem = setupCameraSystem(camera, renderer.domElement);

const { fpsControls, orbitControls } = cameraSystem;

scene.add(camera);
setAudioListener(camera);

const shootingSystem = setupShootingSystem(scene, camera);
const shieldSystem = setupShieldSystem(camera);
const playerHealth = setupPlayerHealth({
  onDeath: () => {
    playSound("playerDeath");
    shieldSystem.setHeld(false);
    fpsControls.unlock(); // libera o mouse para clicar em REINICIAR
  },
});

const victoryScreen = setupVictoryScreen();

const clock = new THREE.Clock();

renderer.domElement.addEventListener("click", () => {
  if (!cameraSystem.isOrbital()) {
    fpsControls.lock();
  }
});

setupMovementControls(
  () => {
    if (fpsControls.isLocked && !cameraSystem.isOrbital()) {
      shootingSystem.shoot();
    }
  },
  (held) => {
    // Soltar o botão sempre baixa o escudo; levantar exige jogo em primeira pessoa
    shieldSystem.setHeld(held && fpsControls.isLocked && !cameraSystem.isOrbital());
  },
);
fpsControls.addEventListener("unlock", () => shieldSystem.setHeld(false));

window.addEventListener(
  "resize",
  () => onWindowResize(camera, renderer),
  false,
);

const castelo = buildCastle(scene);
const plano = createWaterFloorWithPortalOpening(castelo.scale.x);
plano.userData.collisionType = "walkable";
scene.add(plano);
const paisagemExterna = buildExternalLandscape(scene);
const lighting = setupDayNightLighting(
  scene,
  renderer,
  [castelo, plano, paisagemExterna],
  camera,
);
const agua = createCastleWater(castelo.scale.x);
scene.add(agua);
const objetosComColisao = [castelo, plano, paisagemExterna];
const portalWorldCenter = castelo.localToWorld(new THREE.Vector3(0, 0, 10));
const portalHalfSize = 3.15 * castelo.scale.x;
let reiniciandoAposQueda = false;

const keySystem = setupKeySystem(scene, camera, castelo.userData.portalInterior);
const enemySystem = setupEnemySystem(
  scene,
  castelo,
  camera,
  (position) => keySystem.dropKey(position),
  {
    // 10% da HP por projétil, ou 1% se o escudo estiver erguido
    onPlayerHit: () => {
      const shielded = shieldSystem.isActive();
      if (!playerHealth.isDead()) playSound(shielded ? "shieldBlock" : "playerHit");
      playerHealth.hit(shielded);
    },
  },
);

// O jogo só começa quando o jogador clica em START na tela de carregamento.
// Até lá a cena é apenas renderizada (aquece os shaders atrás da tela).
let started = false;
let shadersWarmed = false;

// ---------- Pausa ----------
// Em primeira pessoa, pausar = liberar o mouse (ESC ou P) e retomar = recapturá-lo;
// assim qualquer perda do pointer lock (ESC, trocar de aba) também pausa.
const canPause = () =>
  started && !playerHealth.isDead() && !victoryScreen.hasWon() && !reiniciandoAposQueda;

const pauseMenu = setupPauseMenu({
  onPauseRequest: ({ fromEscape = false } = {}) => {
    if (!canPause()) return;
    if (cameraSystem.isOrbital()) pauseMenu.pause();
    else if (fpsControls.isLocked && !fromEscape) fpsControls.unlock(); // o unlock pausa
  },
  onResumeRequest: () => {
    if (cameraSystem.isOrbital()) pauseMenu.resume();
    else fpsControls.lock(); // o lock retoma
  },
});

fpsControls.addEventListener("unlock", () => {
  // Entrar na câmera orbital também libera o mouse, mas não é pausa
  if (canPause() && !cameraSystem.isOrbital()) pauseMenu.pause();
});
fpsControls.addEventListener("lock", () => pauseMenu.resume());
document.addEventListener("pointerlockerror", () => {
  if (pauseMenu.isPaused()) {
    pauseMenu.showNotice("Aguarde um instante e clique em CONTINUAR novamente.");
  }
});
waitForStart().then(() => {
  startAudio();
  clock.getDelta(); // descarta o tempo gasto na tela de carregamento
  fpsControls.lock();
  return paisagemExterna.userData.ready;
}).then(() => {
  started = true;
});

render();

function render() {
  requestAnimationFrame(render);

  if (!started) {
    // Assim que os inimigos existirem, pré-compila os shaders da noite uma vez
    if (!shadersWarmed) {
      shadersWarmed = enemySystem.warmUp(renderer);
      if (shadersWarmed) lighting.warmUp(renderer);
    }
    lighting.update(clock.getElapsedTime());
    updateCastleTorches(castelo.userData.torches, clock.elapsedTime, camera);
    renderer.render(scene, camera);
    return;
  }

  const delta = clock.getDelta();
  lighting.update(clock.elapsedTime);
  updateCastleWater(agua, delta, lighting.directionalLight);
  updateCastleTorches(castelo.userData.torches, clock.elapsedTime, camera);
  playerHealth.update(delta);

  if (playerHealth.isDead() || victoryScreen.hasWon() || pauseMenu.isPaused()) {
    renderer.render(scene, camera);
    return;
  }

  const ocorreuColisao = updateMovement(fpsControls, delta, objetosComColisao);

  if (cameraSystem.isOrbital()) {
    orbitControls.update();
    unMountShootingSystem(scene, camera);
    shieldSystem.setEnabled(false);
  } else {
    mountShootingSystem(scene, camera);
    shieldSystem.setEnabled(true);
  }
  shieldSystem.update(delta);
  shootingSystem.setHolster(shieldSystem.getProgress());

  enemySystem.update(delta, lighting.isNight(), objetosComColisao);
  keySystem.update(delta);
  shootingSystem.update(delta, objetosComColisao, enemySystem.targets);

  updateDoors(camera);

  const dentroDoPortalX = Math.abs(camera.position.x - portalWorldCenter.x) < portalHalfSize;
  const dentroDoPortalZ = Math.abs(camera.position.z - portalWorldCenter.z) < portalHalfSize;
  const caiuNoPortal =
    keySystem.isHatchOpen() &&
    !cameraSystem.isOrbital() &&
    fpsControls.isLocked &&
    dentroDoPortalX &&
    dentroDoPortalZ &&
    camera.position.y < -1;
  if (caiuNoPortal && !reiniciandoAposQueda) {
    reiniciandoAposQueda = true;
    shieldSystem.setHeld(false);
    fpsControls.unlock(); // libera o mouse para clicar em JOGAR NOVAMENTE
    victoryScreen.show();
  }

  renderer.render(scene, camera);
}
