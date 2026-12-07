import * as THREE from "three";
import { GLTFLoader } from "../build/jsm/loaders/GLTFLoader.js";
import { loadingManager } from "../loading/loadingManager.js";

const CELL_SIZE = 600;
const LAND_HEIGHT = 0.45;
const WATER_Y = -0.55;
const ROAD_WIDTH = 9.5;
const RING_PATH_WIDTH = 7.2;

// Dimensões do fosso (em coordenadas de mundo, com castelo escalado 1.5x ocupando [-69, 69]):
// Assimétrico como na foto real do Castelo Bodiam: mais próximo atrás (-Z),
// margens laterais proporcionais (±X) e lago mais longo na frente (+Z) até a ponte de madeira.
const MOAT_MIN_X = -160;
const MOAT_MAX_X = 160;
const MOAT_MIN_Z = -118;
const MOAT_MAX_Z = 252;
const MOAT_CORNER_RADIUS = 24;

const MOAT_CENTER_X = (MOAT_MIN_X + MOAT_MAX_X) / 2;
const MOAT_CENTER_Z = (MOAT_MIN_Z + MOAT_MAX_Z) / 2;
const MOAT_HALF_W = (MOAT_MAX_X - MOAT_MIN_X) / 2;
const MOAT_HALF_D = (MOAT_MAX_Z - MOAT_MIN_Z) / 2;

const BRIDGE_START_Z = 175.0; // conecta diretamente à ponta sul do octógono (116.6 * 1.5)
const BRIDGE_END_Z = MOAT_MAX_Z + 2.0;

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

function makeLandscapeMaterials() {
  const grass = new THREE.MeshStandardMaterial({
    map: loadTexture("./assets/textures/ground/grass_color.jpg", 22, 22, true),
    normalMap: loadTexture("./assets/textures/ground/grass_normal.jpg", 22, 22),
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.95,
    metalness: 0.0,
  });

  // Gramado externo com tom levemente mais ensolarado para os campos além do caminho
  const outerGrass = new THREE.MeshStandardMaterial({
    color: 0xf4f7df,
    map: loadTexture("./assets/textures/ground/grass_color.jpg", 20, 20, true),
    normalMap: loadTexture("./assets/textures/ground/grass_normal.jpg", 20, 20),
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.96,
    metalness: 0.0,
  });

  // Talude/barranco de terra e pedra escura descendo da grama para dentro da água
  const bankEarth = new THREE.MeshStandardMaterial({
    color: 0x8e8670,
    map: loadTexture("./assets/textures/ground/dirt_color.jpg", 1, 1, true),
    normalMap: loadTexture("./assets/textures/ground/dirt_normal.jpg", 1, 1),
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughness: 0.96,
    metalness: 0.0,
  });

  // Cascalho bege-dourado claro como nas trilhas ao redor do Castelo Bodiam
  const path = new THREE.MeshStandardMaterial({
    color: 0xfaf2e1,
    map: loadTexture("./assets/textures/ground/courtyard_gravel_color.jpg", 1, 1, true),
    normalMap: loadTexture("./assets/textures/ground/sand_path_normal.jpg", 1, 1),
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.94,
    metalness: 0.0,
  });

  // Madeira envelhecida para o tabuleiro e guarda-corpos da ponte sobre o fosso
  const bridgeWood = new THREE.MeshStandardMaterial({
    color: 0xdcc7aa,
    map: loadTexture("./assets/textures/wood/gate_wood_color.jpg", 1, 1, true),
    normalMap: loadTexture("./assets/textures/wood/gate_wood_normal.jpg", 1, 1),
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughness: 0.88,
    metalness: 0.02,
  });

  const bridgePostWood = new THREE.MeshStandardMaterial({
    color: 0xb09676,
    map: loadTexture("./assets/textures/wood/gate_wood_color.jpg", 1, 1, true),
    normalMap: loadTexture("./assets/textures/wood/gate_wood_normal.jpg", 1, 1),
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.9,
    metalness: 0.02,
  });

  return { grass, outerGrass, bankEarth, path, bridgeWood, bridgePostWood };
}

function setWalkable(mesh, castShadow = false) {
  mesh.userData.collisionType = "walkable";
  mesh.receiveShadow = true;
  mesh.castShadow = castShadow;
  return mesh;
}

/**
 * Cria o contorno arredondado do fosso no plano XY do Shape (que após rotation.x = -PI/2
 * mapeia X -> +X e Y -> -Z do mundo).
 */
function buildRoundedMoatHolePath(inset = 0) {
  const minX = MOAT_MIN_X + inset;
  const maxX = MOAT_MAX_X - inset;
  // No Shape antes de rotation.x = -PI/2: shapeY = -worldZ
  const minY = -MOAT_MAX_Z + inset;
  const maxY = -MOAT_MIN_Z - inset;
  const r = Math.max(4, MOAT_CORNER_RADIUS - inset);

  // Sentido anti-horário/horário fechado para recorte orgânico dos 4 cantos do fosso
  const path = new THREE.Path();
  path.moveTo(minX + r, maxY);
  path.absarc(minX + r, maxY - r, r, Math.PI / 2, Math.PI, false);
  path.lineTo(minX, minY + r);
  path.absarc(minX + r, minY + r, r, Math.PI, (3 * Math.PI) / 2, false);
  path.lineTo(maxX - r, minY);
  path.absarc(maxX - r, minY + r, r, (3 * Math.PI) / 2, Math.PI * 2, false);
  path.lineTo(maxX, maxY - r);
  path.absarc(maxX - r, maxY - r, r, 0, Math.PI / 2, false);
  path.closePath();
  return path;
}

/** As 8 células externas da matriz 3×3 ao redor da célula central do castelo. */
function addBaseCells(group, material) {
  const tileGeometry = new THREE.PlaneGeometry(CELL_SIZE, CELL_SIZE);
  for (const cellX of [-1, 0, 1]) {
    for (const cellZ of [-1, 0, 1]) {
      if (cellX === 0 && cellZ === 0) continue;
      const tile = new THREE.Mesh(tileGeometry, material);
      tile.rotation.x = -Math.PI / 2;
      tile.position.set(cellX * CELL_SIZE, LAND_HEIGHT, cellZ * CELL_SIZE);
      setWalkable(tile);
      group.add(tile);
    }
  }
}

/** Margens gramadas da célula central com recorte orgânico do fosso + talude até a água. */
function addMoatShore(group, grassMaterial, bankMaterial) {
  const outer = new THREE.Shape();
  outer.moveTo(-300, -300);
  outer.lineTo(300, -300);
  outer.lineTo(300, 300);
  outer.lineTo(-300, 300);
  outer.closePath();

  const moatHole = buildRoundedMoatHolePath(0);
  outer.holes.push(moatHole);

  const topGeo = new THREE.ShapeGeometry(outer, 24);
  const pos = topGeo.attributes.position;
  const uv = topGeo.attributes.uv;
  for (let i = 0; i < pos.count; i += 1) {
    uv.setXY(i, (pos.getX(i) + 300) / CELL_SIZE, (pos.getY(i) + 300) / CELL_SIZE);
  }
  uv.needsUpdate = true;

  const bankTop = new THREE.Mesh(topGeo, grassMaterial);
  bankTop.rotation.x = -Math.PI / 2;
  bankTop.position.y = LAND_HEIGHT - 0.01;
  // Como bankTop tem rotation.x = -PI/2, local (x, -z, 0) vira mundo (x, 0, z) em localToWorld()
  bankTop.userData.walkableHoles = [{
    center: new THREE.Vector3(MOAT_CENTER_X, -MOAT_CENTER_Z, 0),
    halfWidth: MOAT_HALF_W - 1.5,
    halfDepth: MOAT_HALF_D - 1.5,
  }];
  setWalkable(bankTop);
  group.add(bankTop);

  // Talude/barranco inclinado ao longo de toda a margem do fosso (evita borda flutuando sobre a água)
  const rimPoints2D = moatHole.getPoints(96);
  const bankPositions = [];
  const bankUVs = [];
  const bankIndices = [];
  const slopeOut = 2.6;
  const topY = LAND_HEIGHT - 0.015;
  const botY = WATER_Y - 0.75;

  let accumDist = 0;
  for (let i = 0; i < rimPoints2D.length; i += 1) {
    const p = rimPoints2D[i];
    const wx = p.x;
    const wz = -p.y;
    if (i > 0) {
      const prev = rimPoints2D[i - 1];
      accumDist += Math.hypot(wx - prev.x, wz - (-prev.y));
    }
    // Direção do ponto para dentro do fosso para inclinar o barranco suavemente
    const toCenterX = MOAT_CENTER_X - wx;
    const toCenterZ = MOAT_CENTER_Z - wz;
    const len = Math.hypot(toCenterX, toCenterZ) || 1;
    const inX = (toCenterX / len) * slopeOut;
    const inZ = (toCenterZ / len) * slopeOut;

    bankPositions.push(wx, topY, wz);
    bankPositions.push(wx + inX, botY, wz + inZ);
    bankUVs.push(accumDist / 8, 1);
    bankUVs.push(accumDist / 8, 0);
  }

  for (let i = 0; i < rimPoints2D.length - 1; i += 1) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    bankIndices.push(a, c, b, b, c, d);
  }

  const slopeGeo = new THREE.BufferGeometry();
  slopeGeo.setAttribute("position", new THREE.Float32BufferAttribute(bankPositions, 3));
  slopeGeo.setAttribute("uv", new THREE.Float32BufferAttribute(bankUVs, 2));
  slopeGeo.setIndex(bankIndices);
  slopeGeo.computeVertexNormals();

  const slopeMesh = new THREE.Mesh(slopeGeo, bankMaterial);
  slopeMesh.receiveShadow = true;
  slopeMesh.userData.collisionType = "none";
  group.add(slopeMesh);
}

/**
 * Ponte de madeira medieval conectando a ponta sul do octógono à margem sul,
 * com tábuas, guarda-corpos laterais e estacas cravadas na água (como na foto real).
 */
function addWoodenFootbridge(group, deckMaterial, postMaterial) {
  const length = BRIDGE_END_Z - BRIDGE_START_Z;
  const centerZ = (BRIDGE_START_Z + BRIDGE_END_Z) / 2;
  const deckWidth = 6.6;
  const deckHeight = 0.24;
  const deckTopY = LAND_HEIGHT + 0.01;
  const deckCenterY = deckTopY - deckHeight / 2;

  // Tabuleiro caminhável da ponte
  const deckGeo = new THREE.BoxGeometry(deckWidth, deckHeight, length);
  const pos = deckGeo.attributes.position;
  const uv = deckGeo.attributes.uv;
  for (let i = 0; i < pos.count; i += 1) {
    // Mapeia tábuas transversais ao longo da ponte
    uv.setXY(i, pos.getZ(i) / 7.5, pos.getX(i) / 6.6 + 0.5);
  }
  uv.needsUpdate = true;

  const deck = new THREE.Mesh(deckGeo, deckMaterial);
  deck.position.set(0, deckCenterY, centerZ);
  setWalkable(deck, true);
  group.add(deck);

  // Longarinas inferiores sob o tabuleiro
  const beamGeo = new THREE.BoxGeometry(0.42, 0.36, length);
  for (const side of [-2.4, 0, 2.4]) {
    const beam = new THREE.Mesh(beamGeo, postMaterial);
    beam.position.set(side, deckCenterY - 0.26, centerZ);
    beam.castShadow = true;
    beam.receiveShadow = true;
    beam.userData.collisionType = "none";
    group.add(beam);
  }

  // Guarda-corpos laterais (corrimãos superior e intermediário)
  const railGeo = new THREE.BoxGeometry(0.22, 0.16, length);
  const railX = deckWidth / 2 - 0.18;
  for (const side of [-1, 1]) {
    for (const railY of [deckTopY + 1.38, deckTopY + 0.72]) {
      const rail = new THREE.Mesh(railGeo, postMaterial);
      rail.position.set(side * railX, railY, centerZ);
      rail.castShadow = true;
      rail.receiveShadow = true;
      rail.userData.collisionType = "solid";
      group.add(rail);
    }
  }

  // Postes do guarda-corpo e estacas de sustentação descendo até o fundo do fosso
  const postGeo = new THREE.BoxGeometry(0.28, 1.65, 0.28);
  const pilingGeo = new THREE.CylinderGeometry(0.26, 0.32, 2.2, 8);
  const stepZ = 6.5;
  let postIndex = 0;
  for (let z = BRIDGE_START_Z + 1.5; z <= BRIDGE_END_Z - 1.0; z += stepZ) {
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, postMaterial);
      post.position.set(side * railX, deckTopY + 0.72, z);
      post.castShadow = true;
      post.receiveShadow = true;
      post.userData.collisionType = "solid";
      group.add(post);

      // Estacas na água a cada 2 postes
      if (postIndex % 2 === 0 && z < MOAT_MAX_Z - 1.5) {
        const piling = new THREE.Mesh(pilingGeo, postMaterial);
        piling.position.set(side * (railX - 0.35), WATER_Y - 0.15, z);
        piling.castShadow = true;
        piling.receiveShadow = true;
        piling.userData.collisionType = "none";
        group.add(piling);
      }
    }
    postIndex += 1;
  }
}

/**
 * Cria uma faixa contínua de trilha de cascalho seguindo uma curva suave,
 * sem quinas sobrepostas nem Z-fighting.
 */
function buildCurveRibbonMesh(points, width, y, closed, segments, material) {
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(p.x, y, p.z)),
    closed,
    "centripetal",
    0.5,
  );
  const sampled = curve.getSpacedPoints(segments);
  const halfW = width / 2;
  const positions = [];
  const uvs = [];
  const indices = [];

  let accum = 0;
  for (let i = 0; i < sampled.length; i += 1) {
    const p = sampled[i];
    const prev = sampled[i > 0 ? i - 1 : closed ? sampled.length - 2 : 0];
    const next = sampled[i < sampled.length - 1 ? i + 1 : closed ? 1 : sampled.length - 1];

    if (i > 0) accum += p.distanceTo(sampled[i - 1]);

    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    // Normal lateral no plano XZ
    const nx = -tz / len;
    const nz = tx / len;

    positions.push(p.x - nx * halfW, y, p.z - nz * halfW);
    positions.push(p.x + nx * halfW, y, p.z + nz * halfW);
    uvs.push(0, accum / 10);
    uvs.push(width / 10, accum / 10);
  }

  for (let i = 0; i < sampled.length - 1; i += 1) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  // A grama caminhável já fica 3 cm abaixo; collisionType = "none" evita criar uma Box3 sobre o fosso
  mesh.userData.collisionType = "none";
  return { mesh, sampled };
}

function addPaths(group, pathMaterial) {
  const pathY = LAND_HEIGHT + 0.03;

  // 1. Trilha panorâmica contínua contornando todo o fosso próximo às margens (como na foto)
  const ringControlPoints = [
    { x: 0, z: 266 },
    { x: 96, z: 268 },
    { x: 174, z: 248 },
    { x: 186, z: 145 },
    { x: 184, z: 20 },
    { x: 180, z: -96 },
    { x: 120, z: -138 },
    { x: 0, z: -140 },
    { x: -120, z: -138 },
    { x: -180, z: -96 },
    { x: -184, z: 20 },
    { x: -186, z: 145 },
    { x: -174, z: 248 },
    { x: -96, z: 268 },
  ];
  const ring = buildCurveRibbonMesh(ringControlPoints, RING_PATH_WIDTH, pathY, true, 120, pathMaterial);
  group.add(ring.mesh);

  // 2. Largo de chegada na cabeceira sul da ponte de madeira
  const plazaGeo = new THREE.CircleGeometry(10.5, 24);
  const plazaPos = plazaGeo.attributes.position;
  const plazaUv = plazaGeo.attributes.uv;
  for (let i = 0; i < plazaPos.count; i += 1) {
    plazaUv.setXY(i, plazaPos.getX(i) / 10, plazaPos.getY(i) / 10);
  }
  plazaUv.needsUpdate = true;
  const plaza = new THREE.Mesh(plazaGeo, pathMaterial);
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, pathY + 0.008, 262);
  plaza.receiveShadow = true;
  plaza.userData.collisionType = "none";
  group.add(plaza);

  // 3. Estrada principal ligando a cabeceira da ponte ao restante do mundo (célula sul da matriz 3×3)
  const southRoadPoints = [
    { x: 0, z: 264 },
    { x: 6, z: 335 },
    { x: -14, z: 430 },
    { x: 20, z: 540 },
    { x: -12, z: 660 },
    { x: 10, z: 780 },
    { x: 0, z: 885 },
  ];
  const southRoad = buildCurveRibbonMesh(southRoadPoints, ROAD_WIDTH, pathY + 0.004, false, 64, pathMaterial);
  group.add(southRoad.mesh);

  // 4. Trilha secundária suave partindo para leste/sudeste como na foto de referência
  const eastTrailPoints = [
    { x: 145, z: 262 },
    { x: 245, z: 278 },
    { x: 370, z: 260 },
    { x: 520, z: 295 },
    { x: 700, z: 270 },
  ];
  const eastTrail = buildCurveRibbonMesh(eastTrailPoints, 6.2, pathY + 0.002, false, 40, pathMaterial);
  group.add(eastTrail.mesh);

  // Segmentos usados para manter as árvores fora de todas as trilhas e da ponte
  const clearSegments = [
    [{ x: 0, z: BRIDGE_START_Z }, { x: 0, z: 272 }],
  ];
  const pushPolyline = (pts) => {
    for (let i = 0; i < pts.length - 1; i += 1) {
      clearSegments.push([pts[i], pts[i + 1]]);
    }
  };
  pushPolyline(ring.sampled);
  pushPolyline(southRoad.sampled);
  pushPolyline(eastTrail.sampled);
  return clearSegments;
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
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return Math.hypot(point.x - a.x, point.z - a.z);
  const t = THREE.MathUtils.clamp(
    ((point.x - a.x) * dx + (point.z - a.z) * dz) / lenSq,
    0,
    1,
  );
  return Math.hypot(point.x - (a.x + dx * t), point.z - (a.z + dz * t));
}

function isInsideMoat(x, z, margin = 6) {
  return (
    x > MOAT_MIN_X - margin &&
    x < MOAT_MAX_X + margin &&
    z > MOAT_MIN_Z - margin &&
    z < MOAT_MAX_Z + margin
  );
}

/**
 * Distribui árvores volumosas (2 tipos de GLB) de forma orgânica como na foto real:
 * - Bosques densos abraçando todas as margens do fosso (fundo, laterais e frente esquerda)
 * - Agrupamentos naturais (bosques e cercas vivas) nos campos externos da matriz 3×3
 */
function scatterTrees(clearSegments) {
  const random = seededRandom(20261206);
  const trees = [];

  const isNearPath = (x, z, clearance) => {
    const pt = { x, z };
    return clearSegments.some(([a, b]) => distanceToSegment(pt, a, b) < clearance);
  };

  const tryAddTree = (x, z, type, minSpacing, pathClearance, scaleMin, scaleMax, allowNearWater = false) => {
    if (Math.abs(x) > 870 || Math.abs(z) > 870) return false;
    if (isInsideMoat(x, z, allowNearWater ? 4.5 : 8)) return false;
    // Deixa livre o entorno imediato da chegada da ponte
    if (Math.hypot(x, z - 262) < 18) return false;
    if (isNearPath(x, z, pathClearance)) return false;
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < minSpacing)) return false;

    const scale = scaleMin + random() * (scaleMax - scaleMin);
    const baseHeight = type === "fur" ? 16 : 22;
    trees.push({
      x,
      z,
      y: LAND_HEIGHT,
      type,
      scale,
      rotation: random() * Math.PI * 2,
      height: baseHeight * scale,
    });
    return true;
  };

  // 1. Árvores grandes de destaque na margem sul-esquerda junto à ponte (como na foto)
  const heroShoreTrees = [
    { x: -34, z: 266, type: "jungle", sMin: 1.05, sMax: 1.25 },
    { x: -58, z: 276, type: "jungle", sMin: 1.15, sMax: 1.35 },
    { x: -95, z: 258, type: "fur", sMin: 1.0, sMax: 1.25 },
    { x: -130, z: 274, type: "jungle", sMin: 1.05, sMax: 1.25 },
    { x: -158, z: 264, type: "fur", sMin: 0.95, sMax: 1.2 },
    // Bosques marcantes na margem de trás logo atrás do castelo
    { x: -95, z: -128, type: "jungle", sMin: 1.0, sMax: 1.25 },
    { x: -42, z: -127, type: "fur", sMin: 1.0, sMax: 1.25 },
    { x: 18, z: -127, type: "jungle", sMin: 1.05, sMax: 1.28 },
    { x: 78, z: -128, type: "fur", sMin: 0.95, sMax: 1.2 },
    { x: 135, z: -126, type: "jungle", sMin: 1.0, sMax: 1.22 },
  ];
  heroShoreTrees.forEach((h) => {
    tryAddTree(h.x, h.z, h.type, 13, 9.5, h.sMin, h.sMax, true);
  });

  // 2. Faixa densa de árvores abraçando a margem norte (atrás do castelo), oeste e leste
  // Margem traseira (-Z): entre o fosso e a trilha e logo atrás da trilha
  for (let x = -195; x <= 195; x += 17) {
    const jx = x + (random() - 0.5) * 9;
    // Entre a água e a trilha
    tryAddTree(jx, -125 - random() * 6, random() < 0.3 ? "jungle" : "fur", 13, 8.5, 0.85, 1.25, true);
    // Logo atrás da trilha (cinturão verde espesso como na foto)
    tryAddTree(jx, -156 - random() * 24, random() < 0.35 ? "jungle" : "fur", 14, 10, 0.9, 1.35, false);
    if (random() < 0.65) {
      tryAddTree(jx + (random() - 0.5) * 12, -190 - random() * 35, random() < 0.25 ? "jungle" : "fur", 16, 10, 0.85, 1.3, false);
    }
  }

  // Margem oeste (-X) e leste (+X): árvores acompanhando a água e a trilha lateral
  for (let z = -120; z <= 255; z += 18) {
    for (const side of [-1, 1]) {
      const jz = z + (random() - 0.5) * 10;
      // Fileira junto à margem da água (do lado interno da trilha)
      if (random() < 0.78) {
        tryAddTree(
          side * (168 + random() * 6),
          jz,
          random() < 0.28 ? "jungle" : "fur",
          13,
          8.5,
          0.8,
          1.22,
          true,
        );
      }
      // Fileira do lado externo da trilha
      tryAddTree(
        side * (202 + random() * 28),
        jz,
        random() < 0.3 ? "jungle" : "fur",
        15,
        10,
        0.9,
        1.32,
        false,
      );
    }
  }

  // Margem sul-leste: algumas árvores mais espaçadas para manter o gramado aberto como na foto
  for (let x = 50; x <= 195; x += 36) {
    tryAddTree(x + (random() - 0.5) * 14, 286 + random() * 26, random() < 0.3 ? "jungle" : "fur", 18, 12, 0.85, 1.2, false);
  }

  // 3. Bosques e agrupamentos espalhados nas 8 células externas da matriz 3×3
  for (const cellX of [-1, 0, 1]) {
    for (const cellZ of [-1, 0, 1]) {
      if (cellX === 0 && cellZ === 0) continue;
      const centerX = cellX * CELL_SIZE;
      const centerZ = cellZ * CELL_SIZE;

      // 4 pequenos bosques orgânicos por célula externa + árvores isoladas
      for (let g = 0; g < 4; g += 1) {
        const gx = centerX + (random() - 0.5) * 460;
        const gz = centerZ + (random() - 0.5) * 460;
        const clusterSize = 4 + Math.floor(random() * 4);
        for (let k = 0; k < clusterSize; k += 1) {
          const ang = random() * Math.PI * 2;
          const dist = 10 + random() * 42;
          tryAddTree(
            gx + Math.cos(ang) * dist,
            gz + Math.sin(ang) * dist,
            random() < 0.14 ? "jungle" : "fur",
            17,
            15,
            0.85,
            1.35,
            false,
          );
        }
      }

      // Algumas árvores avulsas nos campos
      let extras = 0;
      let attempts = 0;
      while (extras < 10 && attempts < 200) {
        attempts += 1;
        const x = centerX + (random() - 0.5) * 540;
        const z = centerZ + (random() - 0.5) * 540;
        if (tryAddTree(x, z, random() < 0.12 ? "jungle" : "fur", 24, 16, 0.8, 1.3, false)) {
          extras += 1;
        }
      }
    }
  }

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
  // Mantém cartões de folha bem distribuídos com copa cheia e baixo custo de GPU.
  for (let triangle = 0; triangle < triangleCount; triangle += 22) {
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

    const radius = tree.type === "fur" ? 0.85 * tree.scale : 1.1 * tree.scale;
    collisionBounds.push(
      new THREE.Box3(
        new THREE.Vector3(tree.x - radius, tree.y, tree.z - radius),
        new THREE.Vector3(tree.x + radius, tree.y + Math.min(4.5, tree.height * 0.3), tree.z + radius),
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

/**
 * Terreno externo em matriz 3×3 fiel à foto de referência do Castelo Bodiam:
 * fosso proporcional com margens orgânicas e talude, ponte de madeira do octógono
 * até a margem sul, trilha contínua ao redor da água, estrada externa e bosques densos.
 */
export function buildExternalLandscape(scene) {
  const group = new THREE.Group();
  group.name = "externalLandscape";
  const materials = makeLandscapeMaterials();

  addBaseCells(group, materials.outerGrass);
  addMoatShore(group, materials.grass, materials.bankEarth);
  addWoodenFootbridge(group, materials.bridgeWood, materials.bridgePostWood);
  const clearSegments = addPaths(group, materials.path);
  const trees = scatterTrees(clearSegments);

  group.userData.ready = Promise.all([
    loadTreeModel("fur_tree.glb"),
    loadTreeModel("jungle_tree.glb"),
  ]).then(([furModel, jungleModel]) => {
    const furParts = collectTreeParts(furModel, 16, false);
    const jungleParts = collectTreeParts(jungleModel, 22, true);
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
