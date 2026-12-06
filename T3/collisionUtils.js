import * as THREE from 'three';

/**
 * Dados de colisão em cache.
 *
 * Antes, toda chamada percorria a cena e recalculava `Box3.setFromObject` de
 * cada malha (todo frame, e de novo a cada tiro). Agora a lista de objetos e
 * suas caixas são montadas uma vez; por frame só se verifica, por entrada, se
 * algo mudou (matriz no mundo, visibilidade ou `collisionType`) e, só então,
 * as caixas e as listas derivadas são refeitas (portas abrindo, escotilha...).
 *
 * Os arrays devolvidos são compartilhados: não devem ser modificados.
 */
const caches = new WeakMap();

function isVisibleInTree(object) {
  for (let node = object; node; node = node.parent) {
    if (!node.visible) return false;
  }
  return true;
}

function buildEntries(collisionObjects) {
  const entries = [];
  const boundsSources = [];

  const visit = (object) => {
    const collisionBounds = object.userData.collisionBounds;
    if (collisionBounds) boundsSources.push({ object, array: collisionBounds });
    if (
      object.userData.isProjectile ||
      object.userData.isGun ||
      object.userData.collisionType === "none"
    ) {
      return;
    }
    if (object.isMesh) {
      object.updateWorldMatrix(true, false);
      entries.push({
        object,
        bounds: new THREE.Box3().setFromObject(object),
        matrix: object.matrixWorld.clone(),
        active: isVisibleInTree(object),
        type: object.userData.collisionType,
      });
    }
    object.children.forEach(visit);
  };

  collisionObjects.forEach((root) => {
    root.updateMatrixWorld(true);
    visit(root);
  });
  return { entries, boundsSources };
}

function deriveData(entries, boundsSources) {
  const colliders = [];
  const walkableBounds = [];
  const walkableSurfaces = [];
  const roofBounds = [];
  const stairBounds = [];
  const ramps = [];

  boundsSources.forEach(({ object, array }) => {
    if (isVisibleInTree(object)) colliders.push(...array);
  });

  for (const entry of entries) {
    if (!entry.active || entry.type === "none") continue;
    const { object, bounds } = entry;
    if (entry.type === "ramp") {
      ramps.push({
        bounds,
        bottom: object.parent.localToWorld(object.userData.ramp.bottom.clone()),
        top: object.parent.localToWorld(object.userData.ramp.top.clone()),
      });
    } else if (entry.type === "walkable") {
      walkableBounds.push(bounds);
      const scale = object.getWorldScale(new THREE.Vector3());
      const holes = (object.userData.walkableHoles ?? []).map((hole) => ({
        center: object.localToWorld(hole.center.clone()),
        halfWidth: hole.halfWidth * Math.abs(scale.x),
        halfDepth: hole.halfDepth * Math.abs(scale.z),
      }));
      walkableSurfaces.push({ bounds, holes });
      if (object.userData.isRoof) roofBounds.push(bounds);
      if (object.userData.isStairStep) stairBounds.push(bounds);
    } else {
      colliders.push(bounds);
    }
  }

  return {
    colliders,
    walkableBounds,
    walkableSurfaces,
    roofBounds,
    stairBounds,
    ramps,
    solidBounds: [...colliders, ...walkableBounds],
  };
}

function rebuildCache(collisionObjects) {
  const { entries, boundsSources } = buildEntries(collisionObjects);
  const rootBounds = collisionObjects.map((root) => root.userData.collisionBounds);
  const cache = { entries, boundsSources, rootBounds, data: null };
  cache.data = deriveData(entries, boundsSources);
  return cache;
}

function getCache(collisionObjects) {
  let cache = caches.get(collisionObjects);
  if (!cache) {
    cache = rebuildCache(collisionObjects);
    caches.set(collisionObjects, cache);
    return cache;
  }

  // Raízes que ganharam colisores depois (árvores carregadas de forma assíncrona)
  if (collisionObjects.some((root, i) => root.userData.collisionBounds !== cache.rootBounds[i])) {
    cache = rebuildCache(collisionObjects);
    caches.set(collisionObjects, cache);
    return cache;
  }

  let dirty = false;
  for (const entry of cache.entries) {
    const { object } = entry;
    const active = isVisibleInTree(object);
    const type = object.userData.collisionType;
    if (active !== entry.active || type !== entry.type) {
      entry.active = active;
      entry.type = type;
      dirty = true;
    }
    if (!entry.matrix.equals(object.matrixWorld)) {
      entry.matrix.copy(object.matrixWorld);
      entry.bounds.setFromObject(object);
      dirty = true;
    }
  }
  if (dirty) cache.data = deriveData(cache.entries, cache.boundsSources);
  return cache;
}

export function collectCollisionData(collisionObjects) {
  return getCache(collisionObjects).data;
}

export function getSolidBounds(collisionObjects) {
  return getCache(collisionObjects).data.solidBounds;
}
