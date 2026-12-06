import * as THREE from "three";
import { clone as cloneSkinned } from "../build/jsm/utils/SkeletonUtils.js";
import { ENEMY_TYPES, loadEnemyModels } from "../modeling/enemyModels.js";
import { playSound } from "./audioControls.js";
import { createEnemyProjectileSystem } from "./enemyProjectiles.js";
import { ENEMY_PROJECTILE_TYPES, createEnemyProjectile } from "../modeling/enemyProjectile.js";
import { createDart } from "../modeling/dart.js";

const FADE_DURATION = 1.0;
const HIT_FLASH_DURATION = 0.15;
const LIGHT_INTENSITY = 150;
const LIGHT_DISTANCE = 20;
const BAR_WIDTH = 1.8;
const BAR_HEIGHT = 0.2;

const AGGRO_RANGE = 24;
const SHOOT_RANGE = 20;
const TURN_SPEED = 6;
const AIM_TOLERANCE = 0.15; // rad
const SHOOT_COOLDOWN = 1.3;
const CHARGE_TIME = 0.5; // o orbe cresce antes do disparo
const ANIMATION_RANGE = 70; // além disso o inimigo nem anima o esqueleto

const ENEMY_SPAWNS = [
  { type: "ghost", position: [-20, 20.1, -40], axis: "x", range: 11 },
  { type: "beholder", position: [-15, 1.0, -1], axis: "z", range: 3 },
  { type: "beholder", position: [-5, 1.0, -27], axis: "x", range: 8 },
  { type: "ghost", position: [16, 0.16, 22], axis: "z", range: 6 },
];

function createHealthBar() {
  const bar = new THREE.Group();

  const makeMaterial = (color) =>
    new THREE.MeshLambertMaterial({
      color: 0x000000,
      emissive: color,
      transparent: true,
      depthWrite: false,
    });

  const background = new THREE.Mesh(
    new THREE.PlaneGeometry(BAR_WIDTH + 0.12, BAR_HEIGHT + 0.12),
    makeMaterial(0x140808),
  );
  background.renderOrder = 10;

  // A geometria é deslocada para que a escala em X encolha para a esquerda.
  const fillGeometry = new THREE.PlaneGeometry(BAR_WIDTH, BAR_HEIGHT);
  fillGeometry.translate(BAR_WIDTH / 2, 0, 0);
  const fill = new THREE.Mesh(fillGeometry, makeMaterial(0x39e05a));
  fill.position.set(-BAR_WIDTH / 2, 0, 0.01);
  fill.renderOrder = 11;

  bar.add(background, fill);
  bar.userData = { fill };
  return bar;
}

function createEnemy(type, template, spawnWorld, patrol, castleScale) {
  const config = ENEMY_TYPES[type];
  const size = template.userData.size;

  const holder = new THREE.Group();
  holder.position.copy(spawnWorld);

  // SkeletonUtils.clone refaz o vínculo entre malha e esqueleto (modelos animados)
  const model = cloneSkinned(template);
  // Clona materiais para que cada inimigo possa piscar/esmaecer sozinho
  model.traverse((object) => {
    if (!object.isMesh) return;
    object.material = object.material.clone();
    // Já transparente desde o início: mudar `transparent` na hora da morte
    // recompila o shader (travada). Com opacidade 1 e depthWrite o visual é igual.
    object.material.transparent = true;
    object.castShadow = true;
    object.receiveShadow = true;
  });
  holder.add(model);

  let mixer = null;
  if (template.animations.length > 0) {
    mixer = new THREE.AnimationMixer(model);
    const action = mixer.clipAction(template.animations[0]);
    action.time = Math.random() * action.getClip().duration;
    action.play();
  }

  // Luz pontual + orbe luminoso acima da cabeça: o inimigo é fácil de achar
  const orbMaterial = new THREE.MeshLambertMaterial({
    color: 0x000000,
    emissive: config.lightColor,
    transparent: true,
  });
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 16), orbMaterial);
  orb.position.y = config.height + 0.5;
  holder.add(orb);

  const light = new THREE.PointLight(
    config.lightColor,
    LIGHT_INTENSITY,
    LIGHT_DISTANCE,
    2,
  );
  light.position.y = config.height * 0.6;
  holder.add(light);

  const healthBar = createHealthBar();
  healthBar.position.y = config.height + 1.1;
  holder.add(healthBar);

  const hitRadius = Math.max(size.x, size.z) * 0.45;

  return {
    type,
    config,
    holder,
    model,
    mixer,
    orb,
    light,
    healthBar,
    hitRadius,
    hp: config.hp,
    shootTimer: 1 + Math.random() * 1.5,
    engaged: false,
    aimError: Math.PI,
    state: "alive", // alive | dying | dead
    deathTimer: 0,
    flashTimer: 0,
    flashing: false,
    shown: true,
    visibleAtNight: true,
    patrol: {
      axis: patrol.axis,
      min: spawnWorld[patrol.axis] - patrol.range * castleScale,
      max: spawnWorld[patrol.axis] + patrol.range * castleScale,
      direction: 1,
    },
    baseY: spawnWorld.y,
    time: Math.random() * 10,
  };
}

// Esconde só as partes visíveis do inimigo. A PointLight fica sempre ativa na
// cena (intensidade 0 quando oculto): ocultar/remover uma luz muda o número de
// luzes e força recompilar todos os materiais.
function setShown(enemy, shown) {
  enemy.shown = shown;
  enemy.model.visible = shown;
  enemy.orb.visible = shown;
  enemy.healthBar.visible = shown;
}

function forEachMaterial(enemy, callback) {
  enemy.holder.traverse((object) => {
    if (object.isMesh) callback(object.material);
  });
}

/**
 * Sistema de inimigos: carrega os modelos, posiciona os 4 inimigos no castelo,
 * move-os (patrulha), recebe dano e dispara `onEnemyDefeated(position)`.
 */
export function setupEnemySystem(
  scene,
  castle,
  camera,
  onEnemyDefeated,
  { onPlayerHit = () => {} } = {},
) {
  const enemies = [];
  const projectileSystem = createEnemyProjectileSystem(scene, camera, onPlayerHit);
  const toPlayer = new THREE.Vector3();
  const muzzle = new THREE.Vector3();
  const aimPoint = new THREE.Vector3();
  let night = false;

  const targets = []; // interface usada pelo sistema de projéteis

  function refreshVisibility(enemy) {
    const visible = enemy.state !== "dead" && night;
    setShown(enemy, visible);
    // A luz nunca é removida da cena (evita recompilar shaders); só zerada.
    enemy.light.intensity = visible ? LIGHT_INTENSITY * fadeFactor(enemy) : 0;
  }

  function fadeFactor(enemy) {
    return enemy.state === "dying"
      ? Math.max(0, 1 - enemy.deathTimer / FADE_DURATION)
      : 1;
  }

  function updateHealthBar(enemy) {
    const ratio = enemy.hp / enemy.config.hp;
    const { fill } = enemy.healthBar.userData;
    fill.scale.x = Math.max(ratio, 0.001);
    fill.material.emissive.setHSL(0.33 * ratio, 0.75, 0.5);
  }

  function damage(enemy) {
    if (enemy.state !== "alive") return;
    enemy.hp -= 1;
    enemy.flashTimer = HIT_FLASH_DURATION;
    updateHealthBar(enemy);

    if (enemy.hp > 0) {
      playSound(`${enemy.type}Hit`, enemy.holder.position);
    } else {
      playSound(`${enemy.type}Death`, enemy.holder.position);
      enemy.state = "dying";
      enemy.deathTimer = 0;
      const dropPosition = enemy.holder.position.clone();
      dropPosition.y = enemy.baseY + 1.4;
      onEnemyDefeated(dropPosition);
    }
  }

  function createTarget(enemy) {
    return {
      isHittable: () => enemy.state === "alive" && enemy.shown,
      getHitSphere: (sphere) => {
        sphere.center.copy(enemy.holder.position);
        sphere.center.y += enemy.config.height * 0.5;
        sphere.radius = enemy.hitRadius;
      },
      onHit: () => damage(enemy),
    };
  }

  loadEnemyModels().then((templates) => {
    castle.updateMatrixWorld(true);
    const castleScale = castle.scale.x;

    ENEMY_SPAWNS.forEach((spawn) => {
      const world = castle.localToWorld(new THREE.Vector3(...spawn.position));
      const enemy = createEnemy(
        spawn.type,
        templates[spawn.type],
        world,
        spawn,
        castleScale,
      );
      scene.add(enemy.holder);
      enemies.push(enemy);
      targets.push(createTarget(enemy));
      refreshVisibility(enemy);
    });
  });

  function turnTowards(enemy, targetYaw, delta) {
    let diff = targetYaw - enemy.model.rotation.y;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    enemy.model.rotation.y += diff * Math.min(1, delta * TURN_SPEED);
    return Math.abs(diff);
  }

  function move(enemy, delta) {
    const { patrol, config } = enemy;
    const position = enemy.holder.position;
    const axis = patrol.axis;

    // Em combate o inimigo para de patrulhar e só gira na direção do jogador
    if (!enemy.engaged) {
      position[axis] += patrol.direction * config.speed * delta;
      if (position[axis] > patrol.max) {
        position[axis] = patrol.max;
        patrol.direction = -1;
      } else if (position[axis] < patrol.min) {
        position[axis] = patrol.min;
        patrol.direction = 1;
      }

      // Vira suavemente para o sentido do movimento
      const heading = axis === "x" ? patrol.direction : 0;
      const headingZ = axis === "z" ? patrol.direction : 0;
      turnTowards(enemy, Math.atan2(heading, headingZ) + config.yawOffset, delta);
    }

    enemy.time += delta;
    if (config.flying) {
      // Flutua: sobe e desce suavemente, inclinando levemente no deslocamento
      position.y = enemy.baseY + 1.6 + Math.sin(enemy.time * 2) * 0.35;
      enemy.model.rotation.z = Math.sin(enemy.time * 2) * 0.06;
    } else {
      // Arrasta pelo chão: balanço lento lateral e leve oscilação do corpo
      position.y = enemy.baseY;
      enemy.model.rotation.z = Math.sin(enemy.time * 3) * 0.05;
    }
  }

  // Decide se o inimigo entra em combate, vira para o jogador e atira
  function combat(enemy, delta) {
    toPlayer.subVectors(camera.position, enemy.holder.position);
    toPlayer.y = 0;
    const distance = toPlayer.length();
    enemy.engaged = enemy.shown && distance < AGGRO_RANGE;

    if (!enemy.engaged) {
      enemy.shootTimer = Math.max(enemy.shootTimer, 1);
      return;
    }

    const yaw = Math.atan2(toPlayer.x, toPlayer.z) + enemy.config.yawOffset;
    enemy.aimError = turnTowards(enemy, yaw, delta);

    enemy.shootTimer -= delta;
    const ready = distance < SHOOT_RANGE && enemy.aimError < AIM_TOLERANCE;
    if (enemy.shootTimer <= 0 && ready) {
      fire(enemy);
      enemy.shootTimer = SHOOT_COOLDOWN;
    } else if (enemy.shootTimer <= 0) {
      enemy.shootTimer = 0; // espera terminar de virar / se aproximar
    }
  }

  function fire(enemy) {
    const { holder, config, hitRadius } = enemy;
    aimPoint.copy(camera.position);
    aimPoint.y -= 0.5; // mira no tronco do jogador
    muzzle.copy(holder.position);
    muzzle.y += config.height * 0.55;
    toPlayer.subVectors(aimPoint, muzzle).normalize();
    muzzle.addScaledVector(toPlayer, hitRadius);
    projectileSystem.spawn(enemy.type, muzzle, toPlayer);
    playSound(`${enemy.type}Shoot`, holder.position);
  }

  function update(delta, isNight, collisionObjects = []) {
    night = isNight;
    projectileSystem.update(delta, collisionObjects);

    enemies.forEach((enemy) => {
      if (enemy.state === "dead") return;

      if (enemy.state === "dying") {
        enemy.deathTimer += delta;
        const opacity = fadeFactor(enemy);
        forEachMaterial(enemy, (material) => {
          material.opacity = opacity;
        });
        if (enemy.deathTimer >= FADE_DURATION) {
          enemy.state = "dead";
          // O holder NÃO sai da cena: remover a PointLight mudaria o número de
          // luzes e recompilaria todos os shaders (travada ao matar o inimigo).
        }
      } else {
        combat(enemy, delta);
        move(enemy, delta);
      }
      // Esqueleto só é animado quando o jogador está perto o bastante para ver
      if (enemy.mixer && enemy.holder.position.distanceToSquared(camera.position) < ANIMATION_RANGE ** 2) {
        enemy.mixer.update(delta);
      }

      // Piscada de dano: só toca nos materiais quando o estado muda
      enemy.flashTimer = Math.max(0, enemy.flashTimer - delta);
      const flash = enemy.flashTimer > 0;
      if (flash !== enemy.flashing) {
        enemy.flashing = flash;
        enemy.model.traverse((object) => {
          if (object.isMesh) object.material.emissive.setRGB(flash ? 0.9 : 0, flash ? 0.1 : 0, 0);
        });
      }

      // Orbe pulsante e barra de vida sempre voltada para a câmera
      const charge =
        enemy.state === "alive" && enemy.engaged
          ? 1 - Math.min(enemy.shootTimer, CHARGE_TIME) / CHARGE_TIME
          : 0;
      enemy.orb.scale.setScalar(1 + Math.sin(enemy.time * 6) * 0.15 + charge * 1.2);
      enemy.orb.material.opacity = fadeFactor(enemy);
      enemy.healthBar.quaternion.copy(camera.quaternion);
      enemy.healthBar.children.forEach((part) => {
        part.material.opacity = fadeFactor(enemy);
      });

      refreshVisibility(enemy);
    });
  }

  /**
   * Pré-compila os shaders usados só à noite (inimigos, projéteis, dardo) e
   * força um desenho. Chamado atrás da tela de carregamento: sem isso o
   * primeiro anoitecer/tiro compila tudo no meio do jogo e trava.
   */
  function warmUp(renderer) {
    if (enemies.length === 0) return false;
    const props = [
      ...Object.keys(ENEMY_PROJECTILE_TYPES).map((type) => createEnemyProjectile(type)),
      createDart(),
    ];
    const front = new THREE.Vector3(0, 0, -3).applyMatrix4(camera.matrixWorld);
    props.forEach((prop) => {
      prop.position.copy(front);
      scene.add(prop);
    });
    const wasVisible = enemies.map((enemy) => enemy.shown);
    enemies.forEach((enemy) => setShown(enemy, true));

    renderer.compile(scene, camera);
    renderer.render(scene, camera);

    enemies.forEach((enemy, i) => setShown(enemy, wasVisible[i]));
    props.forEach((prop) => scene.remove(prop));
    return true;
  }

  return { update, targets, enemies, warmUp };
}
