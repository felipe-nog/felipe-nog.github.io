import * as THREE from "three";
import { GLTFLoader } from "../build/jsm/loaders/GLTFLoader.js";
import { loadingManager } from "../loading/loadingManager.js";

const CELL_SIZE = 600;
const LAND_HEIGHT = 0.45;
const ROAD_WIDTH = 9;

const textureLoader = new THREE.TextureLoader(loadingManager);

function loadTexture(file, repeatX, repeatY, isColor = false) {
  const texture = textureLoader.load(file);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = 8;
  if (isColor) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeGroundMaterials() {
  const grass = new THREE.MeshStandardMaterial({
    map: loadTexture("./assets/textures/ground/grass_color.jpg", 18, 18, true),
    normalMap: loadTexture("./assets/textures/ground/grass_normal.jpg", 18, 18),
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.96,
  });
  const path = new THREE.MeshStandardMaterial({
    map: loadTexture("./assets/textures/ground/sand_path_color.jpg", 1, 1, true),
    normalMap: loadTexture("./assets/textures/ground/sand_path_normal.jpg", 1, 1),
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.94,
  });
  return { grass, path };
}

function setWalkable(mesh, castShadow = false) {
  mesh.userData.collisionType = "walkable";
  mesh.receiveShadow = true;
  mesh.castShadow = castShadow;
  return mesh;
}

function repeatPathTexture(geometry) {
  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i += 1) {
    uv.setXY(i, position.getX(i) / 12, position.getZ(i) / 12);
  }
  uv.needsUpdate = true;
}

function addBaseCells(group, material) {
  const tileGeometry = new THREE.PlaneGeometry(CELL_SIZE, CELL_SIZE);
  for (const cellX of [-1, 0, 1]) {
    for (const cellZ of [-1, 0, 1]) {
      // O quadrado central contém o castelo e a água; os oito restantes são terra.
      if (cellX === 0 && cellZ === 0) continue;
      const tile = new THREE.Mesh(tileGeometry, material);
      tile.rotation.x = -Math.PI / 2;
      tile.position.set(cellX * CELL_SIZE, LAND_HEIGHT, cellZ * CELL_SIZE);
      setWalkable(tile);
      group.add(tile);
    }
  }
}

function addSquareShore(group, material) {
  const shape = new THREE.Shape();
  shape.moveTo(-300, -300);
  shape.lineTo(300, -300);
  shape.lineTo(300, 300);
  shape.lineTo(-300, 300);
  shape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-244, -244);
  hole.lineTo(-244, 244);
  hole.lineTo(244, 244);
  hole.lineTo(244, -244);
  hole.closePath();
  shape.holes.push(hole);

  const geometry = new THREE.ShapeGeometry(shape);
  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i += 1) {
    uv.setXY(
      i,
      (position.getX(i) + 300) / 600,
      (position.getY(i) + 300) / 600,
    );
  }
  uv.needsUpdate = true;

  const bank = new THREE.Mesh(geometry, material);
  bank.rotation.x = -Math.PI / 2;
  bank.position.y = LAND_HEIGHT - 0.025;
  bank.userData.walkableHoles = [{
    center: new THREE.Vector3(0, 0, 0),
    halfWidth: 244,
    halfDepth: 244,
  }];
  setWalkable(bank);
  group.add(bank);
}

function addPathSegment(group, from, to, material, width, height, centerY) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const length = Math.hypot(dx, dz);
  const geometry = new THREE.BoxGeometry(width, height, length);
  repeatPathTexture(geometry);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set((from.x + to.x) / 2, centerY, (from.z + to.z) / 2);
  mesh.rotation.y = Math.atan2(dx, dz);
  setWalkable(mesh, true);
  group.add(mesh);
}

function addAccessPaths(group, material) {
  // Continuação da passarela já construída no castelo até a margem sul.
  const bridge = new THREE.Mesh(
    (() => {
      const geometry = new THREE.BoxGeometry(6.2, 0.12, 128);
      repeatPathTexture(geometry);
      return geometry;
    })(),
    material,
  );
  bridge.position.set(0, 0.39, 235.5);
  setWalkable(bridge, true);
  group.add(bridge);

  // Caminho contínuo que contorna a água em forma de anel quadrado.
  const radius = 270;
  const halfLength = 276;
  const corners = [
    { x: -halfLength, z: -radius },
    { x: halfLength, z: -radius },
    { x: halfLength, z: radius },
    { x: -halfLength, z: radius },
  ];
  for (let i = 0; i < corners.length; i += 1) {
    addPathSegment(
      group,
      corners[i],
      corners[(i + 1) % corners.length],
      material,
      8,
      0.04,
      LAND_HEIGHT - 0.02,
    );
  }

  // Estrada de terra que parte da margem e atravessa o novo plano externo.
  const road = [
    { x: 0, z: 294 },
    { x: 14, z: 380 },
    { x: -18, z: 470 },
    { x: 27, z: 560 },
    { x: -16, z: 655 },
    { x: 18, z: 755 },
    { x: 0, z: 850 },
  ];
  const roadSegments = [[{ x: 0, z: 175 }, { x: 0, z: 300 }]];
  for (let i = 0; i < road.length - 1; i += 1) {
    addPathSegment(
      group,
      road[i],
      road[i + 1],
      material,
      ROAD_WIDTH,
      0.03,
      LAND_HEIGHT + 0.015,
    );
    roadSegments.push([road[i], road[i + 1]]);
  }
  return roadSegments;
}

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function distanceToSegment(point, a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = THREE.MathUtils.clamp(
    ((point.x - a.x) * dx + (point.z - a.z) * dz) / (dx * dx + dz * dz),
    0,
    1,
  );
  return Math.hypot(point.x - (a.x + dx * t), point.z - (a.z + dz * t));
}

function scatterTrees(roadSegments) {
  const random = seededRandom(20261206);
  const trees = [];
  const addTree = (x, z, type) => {
    const scale = 0.78 + random() * 0.48;
    trees.push({
      x,
      z,
      y: LAND_HEIGHT,
      type,
      scale,
      rotation: random() * Math.PI * 2,
      height: (type === "fur" ? 9 : 12) * scale,
    });
  };

  // Predomínio da árvore low-poly; a árvore de selva é usada como espécime maior.
  for (const cellX of [-1, 0, 1]) {
    for (const cellZ of [-1, 0, 1]) {
      if (cellX === 0 && cellZ === 0) continue;
      const centerX = cellX * CELL_SIZE;
      const centerZ = cellZ * CELL_SIZE;
      let localCount = 0;
      let attempts = 0;
      while (localCount < 28 && attempts < 4000) {
        attempts += 1;
        const x = centerX + (random() - 0.5) * 552;
        const z = centerZ + (random() - 0.5) * 552;
        const point = { x, z };
        if (roadSegments.some(([a, b]) => distanceToSegment(point, a, b) < 18)) continue;
        if (trees.some((tree) => Math.hypot(tree.x - x, tree.z - z) < 22)) continue;
        addTree(x, z, random() < 0.22 ? "jungle" : "fur");
        localCount += 1;
      }
    }
  }

  // Fileira de árvores nas margens verdes, fora da faixa caminhável do anel.
  const shoreline = [];
  for (let offset = -220; offset <= 220; offset += 40) {
    shoreline.push({ x: offset, z: -294 });
    if (Math.abs(offset) > 22) shoreline.push({ x: offset, z: 294 });
    shoreline.push({ x: -294, z: offset });
    shoreline.push({ x: 294, z: offset });
  }
  shoreline.forEach(({ x, z }, index) => {
    const type = index % 5 === 0 ? "jungle" : "fur";
    if (!trees.some((tree) => Math.hypot(tree.x - x, tree.z - z) < 18)) {
      addTree(x, z, type);
    }
  });
  return trees;
}

function loadTreeModel(file) {
  const loader = new GLTFLoader(loadingManager);
  return new Promise((resolve, reject) => {
    loader.load(`./assets/trees/${file}`, (gltf) => resolve(gltf.scene), undefined, reject);
  });
}

function reduceLeafGeometry(geometry) {
  const expanded = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const triangleCount = expanded.attributes.position.count / 3;
  const selectedVertices = [];
  // Mantém pares de triângulos (cartões de folha) espaçados no modelo original.
  for (let triangle = 0; triangle < triangleCount; triangle += 28) {
    selectedVertices.push(triangle * 3, triangle * 3 + 1, triangle * 3 + 2);
    if (triangle + 1 < triangleCount) {
      selectedVertices.push((triangle + 1) * 3, (triangle + 1) * 3 + 1, (triangle + 1) * 3 + 2);
    }
  }

  const reduced = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(expanded.attributes)) {
    const itemSize = attribute.itemSize;
    const data = new attribute.array.constructor(selectedVertices.length * itemSize);
    selectedVertices.forEach((vertex, outIndex) => {
      for (let component = 0; component < itemSize; component += 1) {
        data[outIndex * itemSize + component] =
          attribute.array[vertex * itemSize + component];
      }
    });
    reduced.setAttribute(
      name,
      new THREE.BufferAttribute(data, itemSize, attribute.normalized),
    );
  }
  reduced.computeBoundingSphere();
  expanded.dispose();
  return reduced;
}

function collectTreeParts(root, targetHeight, simplifyLeaves) {
  root.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(root);
  const center = bounds.getCenter(new THREE.Vector3());
  const scale = targetHeight / bounds.getSize(new THREE.Vector3()).y;
  const normalizer = new THREE.Matrix4().makeScale(scale, scale, scale);
  normalizer.setPosition(-center.x * scale, -bounds.min.y * scale, -center.z * scale);

  const parts = [];
  root.traverse((object) => {
    if (!object.isMesh) return;
    const isLeaf = object.name.toLowerCase().includes("leaf");
    const geometry = simplifyLeaves && isLeaf
      ? reduceLeafGeometry(object.geometry)
      : object.geometry.clone();
    const matrix = normalizer.clone().multiply(object.matrixWorld);
    parts.push({ geometry, material: object.material, matrix });
  });
  return parts;
}

function addTreeInstances(group, trees, modelPartsByType) {
  const collisionBounds = [];
  const cellTrees = new Map();
  for (const tree of trees) {
    const cellX = Math.floor((tree.x + 900) / CELL_SIZE);
    const cellZ = Math.floor((tree.z + 900) / CELL_SIZE);
    const key = `${cellX},${cellZ}`;
    if (!cellTrees.has(key)) cellTrees.set(key, []);
    cellTrees.get(key).push(tree);

    const radius = tree.type === "fur" ? 0.5 * tree.scale : 0.65 * tree.scale;
    collisionBounds.push(
      new THREE.Box3(
        new THREE.Vector3(tree.x - radius, tree.y, tree.z - radius),
        new THREE.Vector3(tree.x + radius, tree.y + Math.min(3.5, tree.height * 0.35), tree.z + radius),
      ),
    );
  }
  group.userData.collisionBounds = collisionBounds;

  const dummy = new THREE.Object3D();
  const rootMatrix = new THREE.Matrix4();
  const instanceMatrix = new THREE.Matrix4();
  for (const [cellKey, cell] of cellTrees) {
    for (const type of ["fur", "jungle"]) {
      const matchingTrees = cell.filter((tree) => tree.type === type);
      if (matchingTrees.length === 0) continue;
      const modelParts = modelPartsByType[type];
      modelParts.forEach((part, partIndex) => {
        const instances = new THREE.InstancedMesh(
          part.geometry,
          part.material,
          matchingTrees.length,
        );
        instances.name = `${type}TreeCell${cellKey}Part${partIndex}`;
        instances.userData.collisionType = "none";
        instances.castShadow = true;
        instances.receiveShadow = true;
        matchingTrees.forEach((tree, index) => {
          dummy.position.set(tree.x, tree.y, tree.z);
          dummy.rotation.set(0, tree.rotation, 0);
          dummy.scale.setScalar(tree.scale);
          dummy.updateMatrix();
          rootMatrix.copy(dummy.matrix);
          instanceMatrix.multiplyMatrices(rootMatrix, part.matrix);
          instances.setMatrixAt(index, instanceMatrix);
        });
        instances.instanceMatrix.needsUpdate = true;
        instances.computeBoundingSphere();
        group.add(instances);
      });
    }
  }
}

/** Terreno em 3×3, caminho ao redor da água e floresta com os dois GLBs do T3. */
export function buildExternalLandscape(scene) {
  const group = new THREE.Group();
  group.name = "externalLandscape";
  const materials = makeGroundMaterials();
  addBaseCells(group, materials.grass);
  addSquareShore(group, materials.grass);
  const roadSegments = addAccessPaths(group, materials.path);
  const trees = scatterTrees(roadSegments);

  group.userData.ready = Promise.all([
    loadTreeModel("fur_tree.glb"),
    loadTreeModel("jungle_tree.glb"),
  ]).then(([furModel, jungleModel]) => {
    const furParts = collectTreeParts(furModel, 9, false);
    // O GLB de selva tem folhas densas: a versão de instância mantém uma
    // amostra regular dos cartões de folha para reduzir o custo de renderização.
    const jungleParts = collectTreeParts(jungleModel, 12, true);
    addTreeInstances(group, trees, { fur: furParts, jungle: jungleParts });
    furModel.traverse((object) => object.geometry?.dispose?.());
    jungleModel.traverse((object) => object.geometry?.dispose?.());
    group.userData.treeCount = trees.length;
    group.userData.treeTypeCounts = {
      fur: trees.filter((tree) => tree.type === "fur").length,
      jungle: trees.filter((tree) => tree.type === "jungle").length,
    };
  });

  scene.add(group);
  return group;
}
