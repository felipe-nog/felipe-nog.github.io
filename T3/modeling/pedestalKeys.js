// Cor e símbolo de cada pedestal, na mesma ordem das posições em
// castle_parts/interiorPortal.js. As texturas em assets/textures/portal são
// geradas por tools/generatePortalTextures.mjs com estas mesmas cores.
export const PEDESTAL_KEYS = [
  { name: "red", color: 0xd8322b, symbol: "triangle" }, // pedestal em -X
  { name: "blue", color: 0x2a6fe0, symbol: "diamond" }, // pedestal em +X
  { name: "green", color: 0x2fb84a, symbol: "ring" }, // pedestal em -Z
  { name: "yellow", color: 0xe6c619, symbol: "star" }, // pedestal em +Z
];
