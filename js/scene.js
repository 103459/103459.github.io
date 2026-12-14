import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { P, L, mosaicMaterial, bakeRest, MosaicPass, shared } from './mosaic.js';
import { sunbeams, goldMotes, gulls } from './effects.js';

const SEA_Y = -320;
const SUN_DIR = new THREE.Vector3(0.05, 0.062, 1).normalize();
const col = (h) => new THREE.Color(h);
const rgb = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);

const VIEWS = [
  { pos: [0.8, 2.9, -7.0], look: [65, -156, 900], phone: { pos: [0.3, 0.7, -6.5], look: [0, -60, 400] } },
  { pos: [4.2, 2.0, 0.9], look: [0, 1.3, 1.0] },
  { pos: [110, 150, -330], look: [110, -280, 1150], phone: { pos: [50, 300, -1050], look: [50, -300, 1250] } },
  { pos: [7, 10, -16], look: [-40, -160, 600] },
  { pos: [-3.2, 1.6, 3.4], look: [-0.6, 1.05, -0.7] },
  { pos: [1.6, 3.4, -9.0], look: [80, -170, 900], phone: { pos: [0.3, 0.9, -8.0], look: [0, -60, 400] } },
];

const NOISE = `
float nh(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(nh(i), nh(i + vec2(1, 0)), u.x), mix(nh(i + vec2(0, 1)), nh(i + vec2(1, 1)), u.x), u.y); }
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int k = 0; k < 4; k++) { s += a * vn(p); p = p * 2.03 + 17.0; a *= 0.5; } return s; }`;

function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uSun: { value: SUN_DIR }, uTime: shared.uTime,
      cLow: { value: rgb(0.95, 0.88, 0.74) }, cPale: { value: rgb(0.80, 0.83, 0.89) },
      cMid: { value: rgb(0.62, 0.69, 0.80) }, cHigh: { value: rgb(0.50, 0.58, 0.72) },
      cCloud: { value: col(0xeef0f0) }, cShade: { value: rgb(0.66, 0.68, 0.74) },
      cCore: { value: col(P.SUN_CORE) }, cGold: { value: col(P.SUN_GOLD) }, cDeep: { value: col(P.AMBER) },
    },
    vertexShader: `varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vDir; uniform vec3 uSun, cLow, cPale, cMid, cHigh, cCloud, cShade, cCore, cGold, cDeep; uniform float uTime;
${NOISE}
void main() {
  vec3 d = normalize(vDir); float e = d.y;
  vec3 c = mix(cLow, cPale, smoothstep(-0.01, 0.12, e));
  c = mix(c, cMid, smoothstep(0.12, 0.40, e));
  c = mix(c, cHigh, smoothstep(0.40, 0.85, e));
  float s = max(dot(d, uSun), 0.0);

  vec3 side = normalize(cross(uSun, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(side, uSun);
  float ang = atan(dot(d, up), dot(d, side));
  float rays = pow(0.5 + 0.5 * sin(ang * 26.0 + sin(ang * 7.0) * 2.0), 3.0);
  c = mix(c, cGold, clamp(pow(s, 8.0) * 0.75 + rays * pow(s, 4.0) * 0.3, 0.0, 1.0));
  c = mix(c, cCore, pow(s, 60.0));

  if (e > -0.02) {
    vec2 p = d.xz / (e + 0.18) * 1.6 + vec2(uTime * 0.006, 0.0);
    float n = fbm(p * 1.1 + vec2(3.0, 1.0));
    float band = smoothstep(0.02, 0.10, e) * (1.0 - smoothstep(0.55, 0.9, e) * 0.6);
    float cl = smoothstep(0.50, 0.64, n) * band;
    vec3 cc = mix(cShade, cCloud, smoothstep(0.55, 0.80, n));
    float rim = (smoothstep(0.50, 0.56, n) - smoothstep(0.58, 0.70, n));
    cc = mix(cc, cGold, clamp(rim * (0.35 + pow(s, 3.0) * 2.0), 0.0, 1.0));
    cc = mix(cc, cCore, pow(s, 6.0) * 0.5);
    c = mix(c, cc, cl);
  }
  if (s > 0.9993) c = cCore * 1.08;
  gl_FragColor = vec4(c, 0.0);
}`,
  });
}

function seaMaterial() {
  return new THREE.ShaderMaterial({
    fog: false,
    uniforms: {
      uSun: { value: SUN_DIR }, uTime: shared.uTime,
      cSea: { value: rgb(0.60, 0.70, 0.82) }, cLight: { value: rgb(0.82, 0.86, 0.90) },
      cDeep: { value: rgb(0.40, 0.50, 0.68) }, cWarm: { value: rgb(0.93, 0.87, 0.76) },
      cCore: { value: col(P.SUN_CORE) }, cGold: { value: col(P.SUN_GOLD) }, cHaze: { value: rgb(0.88, 0.86, 0.82) },
    },
    vertexShader: `varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vW; uniform vec3 uSun, cSea, cLight, cDeep, cWarm, cCore, cGold, cHaze; uniform float uTime;
${NOISE}
void main() {
  vec3 V = normalize(vW - cameraPosition);
  vec3 R = reflect(V, vec3(0.0, 1.0, 0.0));
  float n = fbm(vW.xz * vec2(0.006, 0.012) + vec2(0.0, uTime * 0.05));
  vec3 c = mix(cDeep, cSea, smoothstep(0.3, 0.7, n));
  c = mix(c, cLight, smoothstep(0.62, 0.8, n) * 0.6);
  float s = max(dot(R, uSun), 0.0);
  float road = smoothstep(0.92, 1.0, s + (n - 0.5) * 0.05);
  c = mix(c, cGold, road * 0.7);
  c = mix(c, cCore, smoothstep(0.985, 1.0, s + (n - 0.5) * 0.03));
  float dist = length(vW - cameraPosition);
  c = mix(c, cWarm, smoothstep(2500.0, 12000.0, dist) * 0.55);
  c = mix(c, cHaze, smoothstep(9000.0, 18000.0, dist));
  gl_FragColor = vec4(c, 1.0);
}`,
  });
}

function fogMaterial(seed, opacity) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    uniforms: {
      uTime: shared.uTime, uSeed: { value: seed }, uOp: { value: opacity },
      c0: { value: rgb(0.93, 0.90, 0.86) }, c1: { value: rgb(0.97, 0.95, 0.91) },
      cSh: { value: rgb(0.70, 0.73, 0.80) }, cWarm: { value: rgb(0.99, 0.91, 0.77) },
    },
    vertexShader: `varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vW; uniform float uTime, uSeed, uOp; uniform vec3 c0, c1, cSh, cWarm;
${NOISE}
void main() {
  vec2 p = vW.xz * 0.0042 + vec2(uSeed * 7.3, uSeed * 3.1) + vec2(uTime * 0.004, uTime * 0.002);
  float n = fbm(p);
  float n2 = fbm(p * 2.7 + 5.0);
  float a = smoothstep(0.42, 0.62, n * 0.8 + n2 * 0.25);
  float ring = fract((n * 0.8 + n2 * 0.25) * 9.0);
  vec3 c = mix(cSh, c0, smoothstep(0.45, 0.7, n));
  c = mix(c, c1, smoothstep(0.62, 0.85, n2));
  c = mix(c, cSh, (1.0 - smoothstep(0.0, 0.22, ring)) * 0.55);
  c = mix(c, cWarm, smoothstep(0.55, 0.9, n2) * 0.4);
  float dist = length(vW.xz - cameraPosition.xz);
  a *= smoothstep(40.0, 260.0, dist) * (1.0 - smoothstep(2600.0, 4200.0, vW.z));
  float bend = sin(vW.z * 0.0022) * 160.0 + sin(vW.z * 0.0051 + 1.0) * 60.0;
  float river = (1.0 - smoothstep(90.0, 260.0, abs(vW.x - 60.0 - bend))) * smoothstep(500.0, 1100.0, vW.z);
  a *= 1.0 - river * 0.92;
  gl_FragColor = vec4(c, a * uOp);
}`,
  });
}

function fogBillows(islands) {
  const puffs = [];
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const riverX = (z) => 60 + Math.sin(z * 0.0022) * 160 + Math.sin(z * 0.0051 + 1) * 60;
  while (puffs.length < 900) {
    const z = 120 + Math.pow(rnd(), 0.8) * 2600;
    const x = (rnd() - 0.5) * (600 + z * 1.4);
    if (z > 500 && Math.abs(x - riverX(z)) < 230 + rnd() * 60) continue;
    const s = 35 + rnd() * 75 + z * 0.025;
    if (islands.some(([ix, iz, ir]) => Math.hypot(x - ix, z - iz) < ir && rnd() < 0.85)) continue;
    puffs.push([x, -318 + rnd() * 34 + s * 0.12, z, s]);
  }
  const geo = new THREE.PlaneGeometry(1, 1);
  const mesh = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
    uniforms: {
      uTime: shared.uTime,
      cTop: { value: rgb(0.99, 0.95, 0.88) }, cMid: { value: rgb(0.93, 0.92, 0.92) },
      cLow: { value: rgb(0.72, 0.74, 0.82) }, cWarm: { value: rgb(1.0, 0.88, 0.66) },
    },
    vertexShader: `varying vec2 vUv; varying float vSeed; varying float vDist;
void main() {
  vUv = uv; vSeed = float(gl_InstanceID);
  vec3 c = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float s = length(instanceMatrix[0].xyz);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(0.0, 1.0, 0.0);
  vec3 w = c + (right * position.x + up * position.y * 0.62) * s;
  vDist = length(c - cameraPosition);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`,
    fragmentShader: `varying vec2 vUv; varying float vSeed; varying float vDist; uniform vec3 cTop, cMid, cLow, cWarm; uniform float uTime;
${NOISE}
void main() {
  vec2 p = vUv - 0.5;
  float n = fbm(vUv * 3.0 + vSeed * 1.7 + vec2(uTime * 0.01, 0.0));
  float r = length(p * vec2(1.0, 1.25)) + (n - 0.5) * 0.28;
  if (r > 0.45 || p.y < -0.32 + n * 0.08) discard;
  float y = vUv.y + (n - 0.5) * 0.2;
  vec3 c = mix(cLow, cMid, smoothstep(0.15, 0.55, y));
  c = mix(c, cTop, smoothstep(0.55, 0.9, y));
  c = mix(c, cWarm, smoothstep(0.7, 1.0, y) * 0.35);
  c = mix(c, cLow, smoothstep(0.36, 0.45, r) * 0.35);
  c = mix(c, vec3(0.90, 0.88, 0.84), smoothstep(1200.0, 3200.0, vDist) * 0.5);
  gl_FragColor = vec4(c, 1.0);
}`,
  }), puffs.length);
  const m = new THREE.Matrix4();
  puffs.forEach(([x, y, z, s], i) => mesh.setMatrixAt(i, m.makeScale(s, s, s).setPosition(x, y, z)));
  mesh.frustumCulled = false;
  return mesh;
}

function materialsFor(scale) {
  const rock = L.rock, cliff = L.cliff, tree = L.tree, moss = L.moss;
  const m = (o) => mosaicMaterial({ scale, ...o });
  const cl = (o) => m({ cell: 0.04, jitter: 0.13, top: P.CLIFF_TOP, topChance: 0.25, ...o });
  const lf = (o) => m({ cell: 0.18, jitter: 0.16, top: tree[3], topChance: 0.3, ...o });
  const pl = (o) => m({ cell: 0.06, jitter: 0.1, rim: 0.3, ...o });
  return {
    crag_ochre: cl({ base: rock[1], b: rock[3], pb: 0.3, c: rock[0], pc: 0.15, d: cliff[2], pd: 0.08, topChance: 0 }),
    crag_tan: cl({ base: rock[3], b: rock[1], pb: 0.35, c: cliff[1], pc: 0.1, d: cliff[2], pd: 0.08, topChance: 0 }),
    crag_grey: cl({ base: cliff[2], b: rock[1], pb: 0.25, c: rock[0], pc: 0.15, d: cliff[1], pd: 0.05, topChance: 0 }),
    crag_lichen: cl({ base: moss, b: tree[3], pb: 0.3, c: rock[3], pc: 0.2, d: cliff[1], pd: 0.1, topChance: 0 }),
    crag_dark: cl({ base: rock[2], b: rock[0], pb: 0.3, topChance: 0 }),
    crag_ledge: cl({ base: rock[3], b: P.LEDGE_GOLD, pb: 0.25, c: rock[1], pc: 0.25, d: moss, pd: 0.1, topChance: 0 }),
    crag_grass: cl({ base: moss, b: P.LEDGE_GOLD, pb: 0.35, c: tree[3], pc: 0.2, d: rock[3], pd: 0.1, cell: 0.03, topChance: 0 }),
    cliff_ochre: cl({ base: cliff[1], b: cliff[3], pb: 0.32, c: cliff[0], pc: 0.2, d: P.CLIFF_TOP, pd: 0.08 }),
    cliff_pink: cl({ base: P.CLIFF_ROSE, b: cliff[3], pb: 0.25, c: cliff[2], pc: 0.15, d: cliff[1], pd: 0.1 }),
    cliff_grey: cl({ base: cliff[2], b: P.CLIFF_ROSE, pb: 0.25, c: cliff[0], pc: 0.15, d: rock[1], pd: 0.08 }),
    cliff_dark: cl({ base: rock[2], b: rock[0], pb: 0.3, c: cliff[2], pc: 0.15, topChance: 0 }),
    cliff_ledge: cl({ base: P.LEDGE_GOLD, b: moss, pb: 0.3, c: cliff[1], pc: 0.2, d: tree[1], pd: 0.1, topChance: 0 }),
    cliff_meadow: cl({ base: tree[1], b: moss, pb: 0.3, c: tree[3], pc: 0.2, d: tree[0], pd: 0.12, cell: 0.3, topChance: 0 }),
    tree_wood: m({ base: P.WOOD, b: P.BROWN, pb: 0.4, cell: 0.1 }),
    tree_pine: lf({ base: tree[0], b: tree[1], pb: 0.35, c: tree[2], pc: 0.15, d: tree[3], pd: 0.06 }),
    tree_cypress: lf({ base: tree[2], b: tree[0], pb: 0.35, d: tree[1], pd: 0.08, topChance: 0.12 }),
    tree_olive: lf({ base: P.OLIVE, b: tree[1], pb: 0.3, c: tree[0], pc: 0.15, d: tree[3], pd: 0.1 }),
    tree_bush: lf({ base: tree[0], b: tree[2], pb: 0.3, c: tree[1], pc: 0.2, d: moss, pd: 0.08 }),
    tree_canopy: lf({ base: tree[0], b: tree[1], pb: 0.22, c: tree[2], pc: 0.14, d: tree[3], pd: 0.04, cell: 0.22, topChance: 0.25 }),
    city_plaster: pl({ base: P.CREAM, b: P.STONE_LIGHT, pb: 0.3, c: P.WHITE, pc: 0.15, d: P.OCHRE, pd: 0.04 }),
    city_plaster_b: pl({ base: P.WHITE, b: P.CREAM, pb: 0.3, c: P.STONE_LIGHT, pc: 0.15 }),
    city_stone: pl({ base: P.STONE_LIGHT, b: P.OCHRE, pb: 0.18, c: P.CREAM, pc: 0.2, d: P.SAND_DARK, pd: 0.1, cell: 0.18 }),
    city_marble: pl({ base: P.WHITE, b: P.CREAM, pb: 0.25, c: P.STONE_LIGHT, pc: 0.15, cell: 0.12 }),
    city_dome: pl({ base: P.DOME_STONE, b: P.STONE_LIGHT, pb: 0.3, c: P.WHITE, pc: 0.12, d: P.SLATE, pd: 0.05, cell: 0.14 }),
    city_roof: pl({ base: P.TERRACOTTA, b: 0x8f4a2e, pb: 0.3, c: 0xc4774f, pc: 0.15, cell: 0.14 }),
    city_window: pl({ base: P.WINDOW_DARK, cell: 0.08, rim: 0 }),
    city_door: pl({ base: P.BROWN, b: P.WOOD, pb: 0.3, cell: 0.08 }),
    city_shutter: pl({ base: P.SHUTTER_GREEN, b: tree[0], pb: 0.3, cell: 0.08 }),
    city_paving: pl({ base: P.STONE_LIGHT, b: P.CREAM, pb: 0.3, c: P.SAND_DARK, pc: 0.12, cell: 0.22 }),
    city_ground: pl({ base: P.SAND_DARK, b: P.SAND, pb: 0.25, c: tree[1], pc: 0.12, cell: 0.25 }),
    city_garden: pl({ base: tree[1], b: tree[0], pb: 0.25, c: moss, pc: 0.15, cell: 0.25 }),
    city_gold: m({ base: P.GOLD, b: P.AMBER, pb: 0.3, cell: 0.06, gold: 0.6 }),
    city_water: m({ base: 0xc3d2e6, b: 0xf5f1e8, pb: 0.4, c: 0x6f8db8, pc: 0.15, cell: 0.2 }),
    coast_sand: m({ base: P.SAND, b: P.CREAM, pb: 0.2, c: P.SAND_DARK, pc: 0.1, cell: 0.35 }),
    coast_foam: m({ base: P.WHITE, b: 0xc3d2e6, pb: 0.3, cell: 0.2 }),
    temple_frieze: pl({ base: P.CAPE, b: P.GOLD, pb: 0.3, c: P.WHITE, pc: 0.2, cell: 0.1 }),
    tower_iron: pl({ base: P.ARMOR_DARK, b: 0x2e2b29, pb: 0.3, cell: 0.1 }),
    aq_dark: pl({ base: 0x4d4945, b: rock[0], pb: 0.3 }),
    galley_wood: m({ base: P.WOOD, b: P.BROWN, pb: 0.35, c: P.OCHRE, pc: 0.1, cell: 0.2 }),
    galley_dark: m({ base: 0x2e2b29, b: P.WOOD, pb: 0.3, cell: 0.2 }),
    galley_red: m({ base: P.CAPE, b: P.RED_BRIGHT, pb: 0.3, cell: 0.2 }),
    galley_deck: m({ base: P.OCHRE, b: P.BROWN, pb: 0.3, cell: 0.2 }),
    galley_bronze: m({ base: P.GOLD_DEEP, b: P.GOLD, pb: 0.3, cell: 0.15, gold: 0.4 }),
    galley_sail: m({ base: P.CAPE, b: P.RED_BRIGHT, pb: 0.3, c: P.CREAM, pc: 0.1, cell: 0.2, side: THREE.DoubleSide }),
    eagle_dark: m({ base: P.EAGLE_DARK, b: P.HAIR, pb: 0.3, cell: 0.02, rim: 0.9 }),
    eagle_brown: m({ base: P.HAIR, b: P.EAGLE_DARK, pb: 0.35, c: P.BROWN, pc: 0.15, cell: 0.02, rim: 0.9 }),
    eagle_light: m({ base: P.EAGLE_LIGHT, b: P.OCHRE, pb: 0.3, c: P.CREAM, pc: 0.1, cell: 0.018, rim: 0.9 }),
    eagle_white: m({ base: P.WHITE, b: P.CREAM, pb: 0.3, cell: 0.012, rim: 0.9 }),
    eagle_beak: m({ base: P.AMBER, cell: 0.008 }),
  };
}

function generalMaterials(emblem) {
  const h = (o) => mosaicMaterial({ scale: 1.1, rim: 0.85, ...o });
  return {
    skin: h({ base: P.SKIN_LIGHT, b: P.SKIN_SHADE, pb: 0.3, cell: 0.009, jitter: 0.06 }),
    hair: h({ base: P.HAIR_MID, b: P.HAIR_LIGHT, pb: 0.32, c: P.HAIR_DARK, pc: 0.12, cell: 0.01, rim: 1.4 }),
    steel: h({ base: P.ARMOR_STEEL, b: P.ARMOR_SILVER, pb: 0.3, c: P.ARMOR_DARK, pc: 0.2, cell: 0.016, rim: 1.2, gold: 0.04 }),
    steel_dark: h({ base: P.ARMOR_DARK, b: P.ARMOR_STEEL, pb: 0.25, cell: 0.014, rim: 1.0 }),
    red: h({ base: P.CAPE, b: P.RED_BRIGHT, pb: 0.3, c: P.CAPE_DARK, pc: 0.2, cell: 0.014 }),
    leather: h({ base: P.BROWN, b: P.WOOD, pb: 0.35, cell: 0.014 }),
    gold: h({ base: P.GOLD, b: P.AMBER, pb: 0.3, cell: 0.01, gold: 1.0 }),
    cape: h({ base: P.CAPE, b: P.RED_BRIGHT, pb: 0.14, c: P.CAPE_DARK, pc: 0.1, cell: 0.018, jitter: 0.06, rim: 0.4, emblem, side: THREE.DoubleSide }),
    drape: h({ base: P.CAPE, b: P.RED_BRIGHT, pb: 0.14, c: P.CAPE_DARK, pc: 0.12, cell: 0.014, jitter: 0.06, side: THREE.DoubleSide }),
  };
}

function dress(root, mats, fallback) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const pick = (mm) => mats[mm.name] || fallback;
    o.material = Array.isArray(o.material) ? o.material.map(pick) : pick(o.material);
  });
}

function mountains(scale) {
  const group = new THREE.Group();
  const mat = mosaicMaterial({ base: 0x8e9ab8, b: 0xa9b3cc, pb: 0.3, c: 0x6e7e9a, pc: 0.2, d: 0xc9d5e8, pd: 0.08, cell: 30, scale, rim: 0.2 });
  const snow = mosaicMaterial({ base: 0xf2f2ee, b: 0xc9d5e8, pb: 0.3, cell: 30 });
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) {
    const a = (rnd() - 0.5) * 2.4 + (i % 2 ? 0.25 : -0.25);
    const d = 7500 + rnd() * 5000;
    const hgt = 250 + rnd() * 550;
    const geo = new THREE.ConeGeometry(700 + rnd() * 900, hgt, 9, 6);
    const pos = geo.getAttribute('position');
    const v = new THREE.Vector3();
    for (let k = 0; k < pos.count; k++) {
      v.fromBufferAttribute(pos, k);
      const t = (v.y + hgt / 2) / hgt;
      const n = Math.sin(v.x * 0.004 + i) * Math.cos(v.z * 0.005 + i * 2) * 160 * (1 - t);
      v.x += n; v.z += n * 0.7; v.y += Math.sin(v.x * 0.01) * 40 * (1 - t);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    if (hgt > 600) {

      const cap = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 9, 1), snow);
      cap.scale.set(geo.parameters.radius * 0.32, hgt * 0.3, geo.parameters.radius * 0.32);
      cap.position.y = hgt * 0.36;
      mesh.add(cap);
    }
    mesh.position.set(Math.sin(a) * d, SEA_Y + hgt / 2 - 60, Math.cos(a) * d);
    group.add(mesh);
  }
  bakeRest(group);
  return group;
}

export async function createScene(canvas, onProgress) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  const pass = new MosaicPass(renderer);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(rgb(0.90, 0.87, 0.80), 0.00006);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 30000);

  const sky = new THREE.Mesh(new THREE.SphereGeometry(20000, 48, 24), skyMaterial());
  sky.renderOrder = -10;
  scene.add(sky);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000), seaMaterial());
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = SEA_Y;
  scene.add(sea);

  scene.add(new THREE.HemisphereLight(0xc9d2e6, 0x6b5a48, 1.25));
  const sun = new THREE.DirectionalLight(0xffdca6, 1.9);
  sun.position.copy(SUN_DIR).multiplyScalar(1000);
  scene.add(sun);
  const key = new THREE.DirectionalLight(0xffe2bf, 1.3);
  key.position.set(-4, 5, -6);
  scene.add(key);

  const manager = new THREE.LoadingManager();
  manager.onProgress = (_u, done, total) => onProgress?.(done / total);
  const loader = new GLTFLoader(manager);
  loader.setMeshoptDecoder(MeshoptDecoder);
  const load = (n) => loader.loadAsync(`models/${n}.glb`);
  const emblem = await new THREE.TextureLoader(manager).loadAsync('img/cloak_emblem.png');
  emblem.colorSpace = THREE.NoColorSpace;
  emblem.flipY = false;

  const names = ['general', 'eagle', 'world_crag', 'world_temple', 'world_city', 'world_galley', 'world_aqueduct', 'world_cliff_pillar_mid', 'world_cliff_table_mid', 'gull'];
  const got = Object.fromEntries((await Promise.all(names.map(load))).map((g, i) => [names[i], g]));

  const place = (gltf, pos, scale, rotY = 0, clone = false) => {
    const root = clone ? gltf.scene.clone(true) : gltf.scene;
    bakeRest(root);
    dress(root, materialsFor(scale), materialsFor(scale).cliff_grey);
    root.position.set(...pos);
    root.scale.setScalar(scale);
    root.rotation.y = rotY;
    scene.add(root);
    return root;
  };

  place(got.world_crag, [0, 0, 0], 1);
  const temple = place(got.world_temple, [-420, SEA_Y + 3, 1000], 3.2, -0.4);
  const city = place(got.world_city, [520, SEA_Y + 3, 1700], 3.0, 0.5);
  const aqueduct = place(got.world_aqueduct, [330, SEA_Y + 2, 1350], 3.2, 1.1);
  const cliffs = [
    [got.world_cliff_pillar_mid, [-190, SEA_Y - 10, 330], 1.5, 0.3],
    [got.world_cliff_pillar_mid, [210, SEA_Y - 10, 460], 1.3, 1.9],
    [got.world_cliff_table_mid, [430, SEA_Y - 10, 700], 1.6, 0.8],
    [got.world_cliff_table_mid, [-420, SEA_Y - 10, 820], 1.4, 2.6],
    [got.world_cliff_pillar_mid, [-80, SEA_Y - 10, 1150], 1.6, 4.0],
    [got.world_cliff_pillar_mid, [560, SEA_Y - 10, 1300], 1.4, 0.2],
  ];
  const used = new Set();
  const cliffRoots = cliffs.map(([g, p, s, r]) => { const c = place(g, p, s, r, used.has(g)); used.add(g); return c; });
  const galleys = [];
  [[-180, 2300, 0.4], [140, 2800, -0.2], [-40, 3400, 0.9], [420, 2000, 2.8], [-520, 2600, 0.1]].forEach(([x, z, r], i) => {
    const g = place(got.world_galley, [x, SEA_Y + 1, z], 0.9, r, i > 0);
    galleys.push({ g, x, z, r, speed: 2 + i * 0.6 });
  });
  scene.add(mountains(1));

  const hero = got.general.scene;
  bakeRest(hero);
  dress(hero, generalMaterials(emblem), generalMaterials(emblem).steel);
  hero.scale.setScalar(1.1);
  hero.rotation.y = Math.PI;
  hero.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  scene.add(hero);
  const mixer = new THREE.AnimationMixer(hero);
  const idle = got.general.animations.find((a) => a.name === 'idle');
  if (idle) mixer.clipAction(idle).play();

  const eagle = got.eagle.scene;
  bakeRest(eagle);
  dress(eagle, materialsFor(1), materialsFor(1).eagle_brown);
  scene.add(eagle);
  const wingL = eagle.getObjectByName('eagle_wing_L');
  const wingR = eagle.getObjectByName('eagle_wing_R');

  [[-312, 0.9, 1], [-296, 0.7, 2], [-280, 0.45, 3]].forEach(([y, op, s]) => {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(18000, 18000), fogMaterial(s, op));
    f.rotation.x = -Math.PI / 2;
    f.position.y = y;
    f.renderOrder = 5;
    scene.add(f);
  });

  scene.add(fogBillows([[-420, 1000, 190], [520, 1700, 230], [330, 1350, 90], ...cliffs.map(([, p, sc]) => [p[0], p[2], 45 * sc])]));

  const beams = sunbeams(SEA_Y, (z) => 60 + Math.sin(z * 0.0022) * 160 + Math.sin(z * 0.0051 + 1) * 60);
  scene.add(beams);
  const motes = goldMotes();
  scene.add(motes);
  const flock = gulls(got.gull, city, temple, SEA_Y);
  scene.add(flock);

  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const garden = cliffRoots[2];
  const ship = galleys[0].g;
  const landmarks = {
    mydianoia: { anchor: () => V(temple.position.x, -140, temple.position.z), centre: () => V(-420, -235, 1000), offset: V(250, 95, -360), radius: 120 },
    plantpal: { anchor: () => V(garden.position.x, -205, garden.position.z), centre: () => V(430, -270, 700), offset: V(-170, 70, -230), radius: 90 },
    crud: { anchor: () => V(aqueduct.position.x, -205, aqueduct.position.z), centre: () => V(330, -275, 1350), offset: V(-150, 55, -220), radius: 60 },
    foodfreaks: { anchor: () => V(city.position.x, -110, city.position.z), centre: () => V(520, -225, 1700), offset: V(-300, 110, -420), radius: 170 },
    myths: { anchor: () => V(ship.position.x, -280, ship.position.z), centre: () => V(ship.position.x, -305, ship.position.z), offset: V(-45, 20, -75), radius: 45 },
    mosaic: { anchor: () => V(0, 2.75, 0), centre: () => V(-0.3, 1.2, 0.6), offset: V(6.2, 1.0, -1.2), radius: 4 },
  };

  const state = { focus: null, shift: 0, view: 0, mouse: new THREE.Vector2(), still: matchMedia('(prefers-reduced-motion: reduce)').matches, start: 0 };
  const first = innerWidth / innerHeight < 0.8 ? VIEWS[0].phone : VIEWS[0];
  const curPos = new THREE.Vector3(...first.pos);
  const curLook = new THREE.Vector3(...first.look);
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), v3 = new THREE.Vector3();
  let width = 0, height = 0;

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w === width && h === height) return;
    width = w; height = h;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < h ? 58 : 42;
    camera.updateProjectionMatrix();
    const tileCss = w < 700 ? 3.4 : Math.max(3.4, Math.min(4.6, h / 220));
    const tile = tileCss * dpr;
    pass.setSize(Math.floor(w * dpr), Math.floor(h * dpr), tile);
    shared.uTileAtOneMetre.value = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / (h * dpr)) * tile;
  }

  const clock = new THREE.Clock();
  function frame() {
    resize();
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    shared.uTime.value = state.still ? 0 : t;
    if (!state.still) mixer.update(dt);

    const i = Math.floor(state.view), f = state.view - i;
    const pick = (v) => (camera.aspect < 0.8 && v.phone ? v.phone : v);
    const a = pick(VIEWS[Math.min(i, VIEWS.length - 1)]), b = pick(VIEWS[Math.min(i + 1, VIEWS.length - 1)]);
    tmpA.fromArray(a.pos).lerp(v3.fromArray(b.pos), f);
    tmpB.fromArray(a.look).lerp(v3.fromArray(b.look), f);
    if (state.focus) {
      const lm = landmarks[state.focus];
      tmpB.copy(lm.centre());
      tmpA.copy(tmpB).add(lm.offset);
    }
    const k = state.still ? 1 : 1 - Math.pow(state.focus || state.flying > 0 ? 0.12 : 0.0015, dt);
    state.flying = Math.max(0, (state.flying || 0) - dt);
    curPos.lerp(tmpA, k);
    curLook.lerp(tmpB, k);
    camera.position.copy(curPos);
    if (!state.still) {
      camera.position.x += state.mouse.x * 0.25 + Math.sin(t * 0.21) * 0.05;
      camera.position.y += state.mouse.y * 0.12 + Math.sin(t * 0.17) * 0.03;
    }
    camera.lookAt(curLook);

    const want = state.focus && camera.aspect > 1 ? 0.2 : 0;
    const wantY = camera.aspect <= 1 && (state.focus || Math.abs(state.view - 2) < 0.5) ? 0.27 : 0;
    state.shift += (want - state.shift) * Math.min(1, dt * 3);
    state.shiftY = (state.shiftY || 0) + (wantY - (state.shiftY || 0)) * Math.min(1, dt * 3);
    if (Math.abs(state.shift) > 0.001 || state.shiftY > 0.001) camera.setViewOffset(width, height, -state.shift * width, state.shiftY * height, width, height);
    else camera.clearViewOffset();
    camera.updateMatrixWorld();
    sky.position.copy(camera.position);

    const et = state.still ? 1.2 : t * 0.32;
    eagle.position.set(2.2 + Math.cos(et) * 5.5, -1.2 + Math.sin(et * 2.0) * 0.6, 6 + Math.sin(et) * 4.0);
    eagle.rotation.set(0, -et + Math.PI, Math.sin(et) * 0.35 - 0.25);
    const flap = state.still ? 0 : Math.sin(t * 6) * 0.55 * (0.5 + 0.5 * Math.sin(t * 0.7));
    if (wingL) wingL.rotation.z = flap;
    if (wingR) wingR.rotation.z = -flap;
    galleys.forEach((s) => { s.g.position.x = s.x + Math.sin(t * 0.01 * s.speed) * 120; });
    const et2 = state.still ? 0 : t;
    beams.userData.update(et2);
    motes.userData.update(et2, camera, height * renderer.getPixelRatio());
    flock.userData.update(et2);

    const u = pass.material.uniforms;
    v3.copy(camera.position).addScaledVector(SUN_DIR, 10000).project(camera);
    u.uSun.value.set((v3.x * 0.5 + 0.5) * u.uRes.value.x, (v3.y * 0.5 + 0.5) * u.uRes.value.y);
    v3.set(0, 1.6, 0).project(camera);
    u.uLayFrom.value.set((v3.x * 0.5 + 0.5) * u.uRes.value.x, (v3.y * 0.5 + 0.5) * u.uRes.value.y);
    u.uLay.value = state.still ? 99 : (state.start ? t - state.start : 0);

    if (state.pulseId) {
      v3.copy(landmarks[state.pulseId].centre()).project(camera);
      u.uPulseFrom.value.set((v3.x * 0.5 + 0.5) * u.uRes.value.x, (v3.y * 0.5 + 0.5) * u.uRes.value.y);
    }
    u.uPulse.value = state.still || !state.pulseAt ? 99 : t - state.pulseAt;

    if (state.onFrame) {
      const out = {};
      for (const [id, lm] of Object.entries(landmarks)) {
        v3.copy(lm.anchor()).project(camera);
        out[id] = { x: (v3.x * 0.5 + 0.5) * width, y: (0.5 - v3.y * 0.5) * height, on: v3.z < 1 && Math.abs(v3.x) < 0.97 && Math.abs(v3.y) < 0.97 };
      }
      state.onFrame(out, state.view, state.focus);
    }
    pass.render(scene, camera);
    requestAnimationFrame(frame);
  }

  return {
    start() { state.start = clock.elapsedTime + 0.05; frame(); },
    setView(v) { state.view = Math.max(0, Math.min(VIEWS.length - 1, v)); },
    setMouse(x, y) { state.mouse.set(x, y); },
    focus(id) {
      if (!id && state.focus) state.flying = 2.5;
      state.focus = id && landmarks[id] ? id : null;
      if (state.focus) { state.pulseId = state.focus; state.pulseAt = clock.elapsedTime + 0.9; }
    },
    onFrame(cb) { state.onFrame = cb; },

    pick(cx, cy) {
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2((cx / width) * 2 - 1, 1 - (cy / height) * 2), camera);
      let best = null, bestD = Infinity;
      for (const [id, lm] of Object.entries(landmarks)) {
        const sph = new THREE.Sphere(lm.centre(), lm.radius);
        const hit = ray.ray.intersectSphere(sph, new THREE.Vector3());
        if (hit) { const d = hit.distanceTo(camera.position); if (d < bestD) { bestD = d; best = id; } }
      }
      return best;
    },
  };
}
