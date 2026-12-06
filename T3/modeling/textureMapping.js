import * as THREE from "three";

export function applyWorldUVs(root) {
  root.updateMatrixWorld(true);
  root.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : null;
    const usesWorldUV = materials ? materials.some(isWorldUV) : isWorldUV(mesh.material);
    if (!usesWorldUV) return;
    const source = mesh.geometry;
    mesh.geometry = source.index ? source.toNonIndexed() : source.clone();
    projectMesh(mesh, materials);
  });
}

function isWorldUV(material) {
  return Boolean(material?.userData?.worldUV);
}

function usesWeathering(material) {
  return Boolean(material?.userData?.weathering);
}

function computeWeatheringColor(p, out, index) {
  const wave1 = Math.sin(p.x * 0.085 + p.z * 0.065) * Math.cos(p.y * 0.11 - p.z * 0.055);
  const wave2 = Math.sin(p.x * 0.17 - p.y * 0.09 + p.z * 0.13);
  const patina = 0.94 + wave1 * 0.065 + wave2 * 0.035;
  const damp = p.y < 4.5 ? 0.80 + 0.20 * Math.max(0, p.y / 4.5) : 1.0;
  const lum = Math.min(1.06, Math.max(0.72, patina * damp));
  const warm = wave1 * 0.02;
  out[index * 3] = Math.min(1, lum + warm);
  out[index * 3 + 1] = Math.min(1, lum + warm * 0.35);
  out[index * 3 + 2] = Math.min(1, lum - warm * 0.8);
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _ab = new THREE.Vector3();
const _ac = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const TWO_PI = Math.PI * 2;

function projectMesh(mesh, materials) {
  const geometry = mesh.geometry;
  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv
    ? Float32Array.from(geometry.attributes.uv.array)
    : new Float32Array(position.count * 2);

  const mode = mesh.userData.uvMode ?? "box";
  const center = new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld);
  _box.setFromObject(mesh);
  const origin = mode === "fit" ? _box.min.clone() : new THREE.Vector3();
  _box.getSize(_size);
  const radius = (_size.x + _size.z) / 4;

  const groups = geometry.groups.length
    ? geometry.groups
    : [{ start: 0, count: position.count, materialIndex: 0 }];

  const hasWeathering = materials
    ? materials.some(usesWeathering)
    : usesWeathering(mesh.material);
  const colors = hasWeathering ? new Float32Array(position.count * 3).fill(1) : null;

  for (const group of groups) {
    const material = materials ? materials[group.materialIndex] : mesh.material;
    if (!isWorldUV(material)) continue;

    const applyPatina = colors && usesWeathering(material);

    // Número inteiro de repetições ao redor do cilindro (sem emenda)
    const tileWidth = 1 / material.map.repeat.x;
    const tilesAround = Math.max(1, Math.round((TWO_PI * radius) / tileWidth));
    const angularScale = (tilesAround * tileWidth) / TWO_PI;

    const end = Math.min(group.start + group.count, position.count);
    for (let i = group.start; i + 2 < end; i += 3) {
      _a.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).sub(origin);
      _b.fromBufferAttribute(position, i + 1).applyMatrix4(mesh.matrixWorld).sub(origin);
      _c.fromBufferAttribute(position, i + 2).applyMatrix4(mesh.matrixWorld).sub(origin);
      _normal.crossVectors(_ab.subVectors(_b, _a), _ac.subVectors(_c, _a)).normalize();

      if (mode === "cylinder" && Math.abs(_normal.y) < 0.7) {
        projectCylinder(uv, i, [_a, _b, _c], center, angularScale);
      } else {
        projectBox(uv, i, _a, _normal);
        projectBox(uv, i + 1, _b, _normal);
        projectBox(uv, i + 2, _c, _normal);
      }

      if (applyPatina) {
        computeWeatheringColor(_a, colors, i);
        computeWeatheringColor(_b, colors, i + 1);
        computeWeatheringColor(_c, colors, i + 2);
      }
    }
  }

  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  if (colors) {
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  }
}

// Projeção planar no eixo dominante da normal da face
function projectBox(uv, index, p, n) {
  const ax = Math.abs(n.x);
  const ay = Math.abs(n.y);
  const az = Math.abs(n.z);
  let u;
  let v;
  if (ay >= ax && ay >= az) {
    u = p.x;
    v = n.y > 0 ? -p.z : p.z;
  } else if (ax >= az) {
    u = n.x > 0 ? -p.z : p.z;
    v = p.y;
  } else {
    u = n.z > 0 ? p.x : -p.x;
    v = p.y;
  }
  uv[index * 2] = u;
  uv[index * 2 + 1] = v;
}

// Projeção cilíndrica em torno do eixo Y que passa pelo centro da peça
function projectCylinder(uv, firstIndex, vertices, center, angularScale) {
  const angles = vertices.map((p) => Math.atan2(p.z - center.z, p.x - center.x));
  // Triângulo atravessando a emenda de ±180°: leva os ângulos para o mesmo lado
  if (Math.max(...angles) - Math.min(...angles) > Math.PI) {
    for (let k = 0; k < 3; k++) if (angles[k] < 0) angles[k] += TWO_PI;
  }
  for (let k = 0; k < 3; k++) {
    // Ângulo negado: com a câmera do lado de fora, u cresce da esquerda para a direita
    uv[(firstIndex + k) * 2] = -angles[k] * angularScale;
    uv[(firstIndex + k) * 2 + 1] = vertices[k].y;
  }
}
