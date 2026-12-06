import * as THREE from "three";
import { createCastleMaterials } from "./materials.js";
import { buildTerrain } from "./castle_parts/terrain.js";
import { buildWalls } from "./castle_parts/walls.js";
import { buildGate } from "./castle_parts/gate.js";
import { buildGatehouse } from "./castle_parts/gateHouse.js";
import { buildCornerTowers } from "./castle_parts/towers.js";
import { buildGuardTowers } from "./castle_parts/guardTowers.js";
import { buildInternalBuilding } from "./castle_parts/buildings.js";
import { buildWallStairs } from "./castle_parts/stairs.js";
import { buildInteriorPortal } from "./castle_parts/interiorPortal.js";
import { buildWallWalkways } from "./castle_parts/wallWalkways.js";
import { buildExternalAccess } from "./castle_parts/externalAccess.js";
import { buildCSGElements } from "./castle_parts/csgElements.js";
import { applyWorldUVs } from "./textureMapping.js";
import { buildCastleTorches } from "./torches.js";

export { updateDoors } from "./castle_parts/doors.js";

export function buildCastle(scene) {
  const materials = createCastleMaterials();

  const grupoCastelo = new THREE.Group();
  grupoCastelo.scale.set(1.5, 1.5, 1.5);
  scene.add(grupoCastelo);

  // Modelagem do terreno e dos muros
  buildTerrain(grupoCastelo, materials);
  buildWalls(grupoCastelo, materials);

  // Modelagem do portão e da porta
  buildGate(grupoCastelo, materials);
  buildGatehouse(grupoCastelo, materials);

  // Modelagem das torres
  buildCornerTowers(grupoCastelo, materials);
  buildGuardTowers(grupoCastelo, materials);

  // Edificações Internas
  buildInternalBuilding(grupoCastelo, -15, 0, materials, 1);
  buildInternalBuilding(grupoCastelo, 15, -15, materials, -1);

  // Escotilha e pedestais do puzzle do interior
  const portalInterior = buildInteriorPortal(grupoCastelo, materials);
  grupoCastelo.userData.portalInterior = portalInterior.userData.puzzle;

  // Escadas do muro (pedra envelhecida com musgo)
  buildWallStairs(grupoCastelo, materials.matPedraMusgo);

  // Passarelas elevadas conectando todos os muros (pedra envelhecida com musgo)
  buildWallWalkways(grupoCastelo, materials.matPedraMusgo);

  // Elementos arquitetônicos com CSG (Pórtico do portão, Seteiras e Acesso às torres)
  buildCSGElements(grupoCastelo, materials);

  // Acesso externo sobre a água (camadas de areia e verde, pontes e mirante)
  buildExternalAccess(grupoCastelo, materials);

  // Texturas: projeta os UVs de todas as peças a partir da posição no mundo
  applyWorldUVs(grupoCastelo);

  // Torches usam UVs próprios nos componentes e ficam registradas para animar.
  buildCastleTorches(grupoCastelo, materials);

  return grupoCastelo;
}
