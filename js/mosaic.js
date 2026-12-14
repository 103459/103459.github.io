import * as THREE from 'three';

export const P = {
  SUN_CORE: 0xfff4d6, SUN_GOLD: 0xf6d27a, GOLD: 0xd9a93e, AMBER: 0xe9b44c, GOLD_DEEP: 0xc08a2a,
  CREAM: 0xf3e6c4, WHITE: 0xf5f1e8, STONE_LIGHT: 0xd8cbb0, OCHRE: 0xa07a3c, BROWN: 0x6e4e34, WOOD: 0x5c3b24,
  CAPE: 0x8e1f1f, CAPE_DARK: 0x5e1414, RED_BRIGHT: 0xb3282a,
  ARMOR_STEEL: 0x99948c, ARMOR_SILVER: 0xc2bdb3, ARMOR_DARK: 0x4d4945,
  SKIN_LIGHT: 0xd1a68a, SKIN_SHADE: 0xc29478, HAIR_MID: 0x543621, HAIR_LIGHT: 0x8f6138, HAIR_DARK: 0x1a120d,
  HAIR: 0x4a2e1f, EAGLE_DARK: 0x33210e, EAGLE_LIGHT: 0x9c7444,
  SAND: 0xdec48f, SAND_DARK: 0xbda173, LEDGE_GOLD: 0xd9a859, CLIFF_TOP: 0xdbb36b, CLIFF_ROSE: 0xb37a70,
  DOME_STONE: 0xd1ccbf, SLATE: 0x6e7e9a, SHUTTER_GREEN: 0x5c7a4d, WINDOW_DARK: 0x2b211c, OLIVE: 0x7a7a3a,
  TERRACOTTA: 0xb0603c,
};

const c = (r, g, b) => new THREE.Color(r, g, b).getHex(THREE.SRGBColorSpace);
export const L = {
  rock: [c(0.32, 0.23, 0.16), c(0.48, 0.34, 0.22), c(0.17, 0.12, 0.09), c(0.66, 0.47, 0.27)],
  moss: c(0.70, 0.56, 0.22),
  cliff: [c(0.56, 0.42, 0.30), c(0.76, 0.57, 0.32), c(0.36, 0.32, 0.42), c(0.68, 0.38, 0.25)],
  tree: [c(0.18, 0.37, 0.20), c(0.38, 0.53, 0.20), c(0.11, 0.25, 0.16), c(0.72, 0.68, 0.26)],
};


export const shared = {
  uTileAtOneMetre: { value: 0.01 },
  uTime: { value: 0 },
};


export function mosaicMaterial(o) {
  const cols = [o.base, o.b ?? o.base, o.c ?? o.base, o.d ?? o.base].map((h) => new THREE.Color(h));
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: o.side ?? THREE.FrontSide });
  const uniforms = {
    uC0: { value: cols[0] }, uC1: { value: cols[1] }, uC2: { value: cols[2] }, uC3: { value: cols[3] },
    uChance: { value: new THREE.Vector3(o.pb ?? 0, o.pc ?? 0, o.pd ?? 0) },
    uCell: { value: o.cell ?? 0.05 },
    uObjScale: { value: o.scale ?? 1 },
    uGold: { value: o.gold ?? 0 },
    uJitter: { value: o.jitter ?? 0.1 },
    uRim: { value: o.rim ?? 0.5 },
    uTop: { value: new THREE.Color(o.top ?? 0xffffff) },
    uTopChance: { value: o.topChance ?? 0 },
    uEmblem: { value: o.emblem ?? null },
  };
  mat.userData.mosaic = uniforms;
  if (o.emblem) mat.defines = { USE_UV: '', MOSAIC_EMBLEM: '' };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, shared);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 rest;\nvarying vec3 vRest;\nvarying vec3 vWorld;\nvarying vec3 vWN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = rest;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vRest; varying vec3 vWorld; varying vec3 vWN;
uniform vec3 uC0, uC1, uC2, uC3, uChance, uTop;
uniform float uCell, uObjScale, uGold, uJitter, uRim, uTopChance, uTileAtOneMetre, uTime;
#ifdef MOSAIC_EMBLEM
uniform sampler2D uEmblem;
#endif
float mh(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }`)
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `

  float want = length(vWorld - cameraPosition) * uTileAtOneMetre / max(uObjScale, 1e-4);
  float lvl = max(0.0, ceil(log2(max(want * 1.3 / uCell, 1.0))));
  float cs = uCell * exp2(lvl);
  vec3 ci = floor(vRest / cs);
  float h = mh(ci + lvl * 17.0);
  vec3 col = uC0;
  if (h < uChance.x) col = uC1;
  else if (h < uChance.x + uChance.y) col = uC2;
  else if (h < uChance.x + uChance.y + uChance.z) col = uC3;
  if (uTopChance > 0.0 && vWN.y > 0.55 && mh(ci + 7.1) < uTopChance) col = uTop;
  float isGold = 0.0;
#ifdef MOSAIC_EMBLEM
  vec4 em = texture2D(uEmblem, vUv);
  if (em.r > 0.5 && em.g < 0.5) { col = mix(vec3(0.69, 0.40, 0.05), vec3(0.82, 0.55, 0.10), mh(ci + 3.0)); isGold = 1.0; }
  else if (em.g > 0.5 && em.r < 0.5) col = vec3(0.10, 0.012, 0.012);
#endif
  if (uGold > 0.0 && mh(ci + 11.0) < uGold) isGold = 1.0;
  col *= 1.0 + (mh(ci + 5.0) - 0.5) * uJitter;
  vec4 diffuseColor = vec4(col, opacity);
  float tw = isGold * pow(0.5 + 0.5 * sin(uTime * 2.2 + mh(ci + 9.0) * 60.0), 12.0);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  float rimF = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
  totalEmissiveRadiance += diffuseColor.rgb * (uRim * rimF * vec3(1.0, 0.82, 0.55) + isGold * 0.35) + tw * vec3(1.0, 0.85, 0.5) * 0.9;`);
  };
  mat.customProgramCacheKey = () => 'mosaic' + (o.emblem ? 'E' : '');
  return mat;
}


export function bakeRest(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const v = new THREE.Vector3();
  root.traverse((m) => {
    if (!m.isMesh || m.geometry.getAttribute('rest')) return;
    const g = m.geometry;
    const pos = g.getAttribute('position');
    const M = new THREE.Matrix4().multiplyMatrices(inv, m.isSkinnedMesh ? m.bindMatrix : m.matrixWorld);
    const out = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(M);
      out[i * 3] = v.x; out[i * 3 + 1] = v.y; out[i * 3 + 2] = v.z;
    }
    g.setAttribute('rest', new THREE.BufferAttribute(out, 3));
  });
}

const passVert = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const passFrag = `
uniform sampler2D tScene;
uniform vec2 uRes;
uniform float uTile;
uniform vec2 uSun;
uniform float uTime;
uniform float uLay;
uniform vec2 uLayFrom;
uniform float uPulse;
uniform vec2 uPulseFrom;
varying vec2 vUv;

float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }


void cells(vec2 x, float jit, out vec2 cid, out vec2 cen, out float edge) {
  vec2 n = floor(x); vec2 f = x - n;
  float d1 = 8.0, d2 = 8.0; vec2 br = vec2(0.0), bc = vec2(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j));
    vec2 o = 0.5 + (h2(n + g) - 0.5) * jit;
    vec2 r = g + o - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; br = r; bc = n + g; } else if (d < d2) d2 = d;
  }
  cid = bc; cen = x + br; edge = (sqrt(d2) - sqrt(d1)) * 0.5;
}

vec3 sat(vec3 c, float s) { float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); return mix(vec3(l), c, s); }

vec3 tap(vec2 px) { return texture2D(tScene, clamp(px / uRes, vec2(0.0005), vec2(0.9995))).rgb; }

void main() {
  vec2 px = vUv * uRes;
  float sky = 1.0 - step(0.5, texture2D(tScene, vUv).a);
  vec2 cid; vec2 cen; float edge; float T = uTile;
  if (sky > 0.5) {

    vec2 d = px - uSun;
    float r = length(d);
    float row = floor(r / T);
    float rr = (row + 0.5) * T;
    float n = max(3.0, floor(6.2831853 * rr / T));
    float a = (atan(d.y, d.x) + 3.14159265) / 6.2831853 * n + h1(vec2(row, 3.0)) * n;
    float k = floor(a);
    float fa = fract(a);
    float fr = fract(r / T);
    float jw = (h1(vec2(k, row)) - 0.5) * 0.25;
    edge = min(min(fa, 1.0 - fa), min(fr, 1.0 - fr) + jw * 0.0) * 0.5 + 0.0;
    edge = min(min(fa, 1.0 - fa), min(fr, 1.0 - fr));
    float ac = ((k + 0.5) / n - h1(vec2(row, 3.0))) * 6.2831853 - 3.14159265;
    cen = (uSun + rr * vec2(cos(ac), sin(ac))) / T;
    cid = vec2(k, row + 1000.0);
    edge *= 0.5;
  } else {
    cells(px / T, 0.6, cid, cen, edge);
  }
  vec2 cpx = cen * T;
  vec3 col = tap(cpx) * 0.4 + (tap(cpx + vec2(0.28, 0.0) * T) + tap(cpx - vec2(0.28, 0.0) * T)
           + tap(cpx + vec2(0.0, 0.28) * T) + tap(cpx - vec2(0.0, 0.28) * T)) * 0.15;
  float hh = h1(cid + 0.5);
  col = sat(col, 1.1);
  col *= 1.0 + (hh - 0.5) * (sky > 0.5 ? 0.05 : 0.09);

  vec2 off = (px - cpx) / T;
  col *= 1.0 + dot(off, vec2(-0.35, 0.45)) * 0.1;

  float warm = col.r - col.b;
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float glint = smoothstep(0.3, 0.55, warm) * smoothstep(0.5, 0.8, lum) * pow(0.5 + 0.5 * sin(uTime * 1.7 + hh * 70.0), 40.0);
  col += glint * vec3(0.9, 0.7, 0.35) * 0.7 * (1.0 - sky);

  float gw = sky > 0.5 ? 0.05 : 0.065;
  float aa = 0.9 / T;
  float g = smoothstep(gw - aa, gw + aa, edge);
  vec3 grout = sky > 0.5 ? mix(col, vec3(0.70, 0.72, 0.76), 0.35) : col * 0.6 + vec3(0.012, 0.011, 0.010);
  col = mix(grout, col, g);

  float land = 0.25 + length(cpx - uLayFrom) / max(uRes.x, uRes.y) * 1.9 + hh * 0.35;
  float t = uLay - land;
  if (t < 0.0) {
    vec3 bed = mix(vec3(0.255, 0.250, 0.240), vec3(0.33, 0.34, 0.36), h1(cid + 9.1));
    col = mix(bed * 0.35, bed, g * step(0.5, h1(cid + 2.7)));
  } else if (t < 0.35) {
    col = mix(vec3(0.95, 0.68, 0.22), col, smoothstep(0.0, 0.35, t));
  }

  float pl = length(cpx - uPulseFrom) / max(uRes.x, uRes.y) * 1.6 + hh * 0.18;
  float pt = uPulse - pl;
  if (pt > 0.0 && pt < 0.45 && pl < 1.1) col = mix(col, vec3(0.98, 0.74, 0.26), (1.0 - smoothstep(0.0, 0.45, pt)) * 0.85 * (1.0 - pl / 1.1));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export class MosaicPass {
  constructor(renderer) {
    this.renderer = renderer;
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: this.target.texture }, uRes: { value: new THREE.Vector2(4, 4) },
        uTile: { value: 9 }, uSun: { value: new THREE.Vector2() }, uTime: shared.uTime,
        uLay: { value: 0 }, uLayFrom: { value: new THREE.Vector2() },
        uPulse: { value: 99 }, uPulseFrom: { value: new THREE.Vector2() },
      },
      vertexShader: passVert, fragmentShader: passFrag, depthTest: false, depthWrite: false,
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(geo, this.material);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    this.cam = new THREE.OrthographicCamera();
  }
  setSize(w, h, tile) {
    this.target.setSize(w, h);
    this.material.uniforms.uRes.value.set(w, h);
    this.material.uniforms.uTile.value = tile;
  }
  render(scene, camera) {
    const r = this.renderer;
    r.setRenderTarget(this.target);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.render(scene, camera);
    r.setRenderTarget(null);
    r.render(this.scene, this.cam);
  }
}
