import * as THREE from 'three';
import { P, bakeRest, mosaicMaterial } from './mosaic.js';

const addLight = {
  transparent: true, depthWrite: false, blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
};

const cellsGlsl = `
vec2 bh2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
vec3 bh3(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
void bcells(vec2 x, float jit, out vec2 cid, out vec2 cen, out float edge) {
  vec2 n = floor(x); vec2 f = x - n;
  float d1 = 8.0, d2 = 8.0; vec2 br = vec2(0.0), bc = vec2(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j));
    vec2 o = 0.5 + (bh2(n + g) - 0.5) * jit;
    vec2 r = g + o - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; br = r; bc = n + g; } else if (d < d2) d2 = d;
  }
  cid = bc; cen = x + br; edge = (sqrt(d2) - sqrt(d1)) * 0.5;
}`;

export function sunbeams(seaY, openX) {
  const group = new THREE.Group();
  const geo = new THREE.PlaneGeometry(1, 1);
  const beams = [];
  let seed = 31;
  const rnd = (a, b) => a + ((seed = (seed * 16807) % 2147483647) / 2147483647) * (b - a);
  for (let i = 0; i < 9; i++) {
    const w = rnd(90, 170), l = rnd(500, 900), tilt = THREE.MathUtils.degToRad(rnd(14, 24));
    const mat = new THREE.ShaderMaterial({
      ...addLight, side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Color(1.0, 0.9, 0.66) }, uSize: { value: new THREE.Vector2(w, l) },
        uSeed: { value: i }, uFade: { value: 1 }, uStrength: { value: 0.85 }, uTile: { value: 7.0 } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = vec2(uv.x, 1.0 - uv.y);
          vec3 cam = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
          vec2 n = normalize(vec2(cam.x, cam.z) + vec2(0.0001, 0.0));
          vec3 p = vec3(n.y * position.x, position.y, -n.x * position.x);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uColor; uniform vec2 uSize; uniform float uSeed, uFade, uStrength, uTile;
        varying vec2 vUv;
        ${cellsGlsl}
        void main() {
          vec2 p = vUv * uSize / uTile;
          vec2 cid, cc; float edge;
          bcells(p, 0.5, cid, cc, edge);
          vec3 h = bh3(cid + vec2(uSeed * 37.0, 5.0));
          vec2 cu = cc * uTile / uSize;
          float across = 1.0 - smoothstep(0.18, 0.5, abs(cu.x - 0.5) + (h.x - 0.5) * 0.12);
          float along = smoothstep(0.0, 0.7, cu.y) * (1.0 - smoothstep(0.93, 1.0, cu.y));
          float there = step(0.35, h.y + across * 0.4);
          float a = across * along * there * (0.55 + 0.45 * h.z) * uStrength * uFade;
          a *= mix(0.3, 1.0, smoothstep(0.08, 0.18, edge));
          gl_FragColor = vec4(uColor * a, 0.0);
        }`,
    });
    const m = new THREE.Mesh(geo, mat);

    m.rotation.order = 'YXZ';
    m.rotation.set(tilt, THREE.MathUtils.degToRad(rnd(-20, 20)), 0);
    m.scale.set(w, l, 1);

    const z = rnd(600, 2400);
    const base = new THREE.Vector3(openX(z) + rnd(-140, 140), seaY + l * 0.5 * Math.cos(tilt), z);
    m.position.copy(base);
    m.frustumCulled = false;
    m.renderOrder = 8;
    group.add(m);
    beams.push({ m, base });
  }
  group.userData.update = (t) => beams.forEach((b, i) => {
    b.m.position.copy(b.base).add(new THREE.Vector3(6, 0, 2.5).multiplyScalar(((t + i * 9) % 60) * 0.5));
    b.m.material.uniforms.uFade.value = THREE.MathUtils.smoothstep(Math.sin(t * 0.21 + i * 1.7), -0.2, 0.8);
  });
  return group;
}

export function goldMotes(count = 380) {
  const pos = new Float32Array(count * 3), seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 26;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 9 + 1.5;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 30 + 2;
    seed[i] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    ...addLight,
    uniforms: { uTime: { value: 0 }, uPx: { value: 800 }, uColor: { value: new THREE.Color(0xf2c35b) } },
    vertexShader: `
      attribute float seed;
      uniform float uTime, uPx;
      varying float vA;
      void main() {
        float life = fract(uTime / 9.0 + seed);
        vec3 p = position;
        float k = seed * 40.0;
        p += vec3(sin(uTime * 0.31 + k), 0.0, cos(uTime * 0.27 + k * 1.3)) * 0.8;
        p.y += life * 1.6 + sin(uTime * 0.5 + k) * 0.25;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float d = -mv.z;
        vA = smoothstep(0.0, 0.25, life) * (1.0 - smoothstep(0.75, 1.0, life)) * smoothstep(2.0, 6.0, d);
        vA *= 0.55 + 0.45 * sin(uTime * 2.3 + k * 3.0);
        gl_PointSize = clamp(0.05 * (0.6 + seed * 0.9) * uPx / d, 1.5, 7.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vA;
      void main() { gl_FragColor = vec4(uColor * vA * 1.4, 0.0); }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 9;
  pts.userData.update = (t, camera, heightPx) => {
    mat.uniforms.uTime.value = t;
    mat.uniforms.uPx.value = heightPx / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  };
  return pts;
}

export function gulls(gltf, city, temple, seaY) {
  const group = new THREE.Group();
  const m = (o) => mosaicMaterial({ rim: 0.6, ...o });
  const mats = {
    gull_white: m({ base: P.WHITE, b: P.CREAM, pb: 0.25, cell: 0.03 }),
    gull_grey: m({ base: 0x9ea8b8, b: P.SLATE, pb: 0.2, cell: 0.03 }),
    gull_black: m({ base: 0x1a1a1c, cell: 0.03 }),
    gull_beak: m({ base: P.AMBER, cell: 0.01 }),
  };
  const proto = gltf.scene;
  bakeRest(proto);
  proto.traverse((o) => { if (o.isMesh) o.material = mats[o.material.name] || mats.gull_white; });
  const birds = [];
  for (let i = 0; i < 16; i++) {
    const b = proto.clone(true);
    b.scale.setScalar(i < 3 ? 1.6 : 12);
    group.add(b);
    birds.push({ b, wl: b.getObjectByName('gull_wing_L'), wr: b.getObjectByName('gull_wing_R') });
  }
  const p = new THREE.Vector3(), ahead = new THREE.Vector3(), centre = new THREE.Vector3();
  group.userData.update = (t) => birds.forEach(({ b, wl, wr }, i) => {
    let rx = 70 + i * 4, rz = 40 + i * 3, a = t * 0.18 + i * 0.45;
    if (i < 3) {
      centre.set(0, -10 - i * 3, 26);
      rx = 16 + i * 5; rz = 9 + i * 3; a = t * 0.16 + i * 2.1;
    } else if (i % 2 === 0) centre.set(city.position.x, seaY + 150, city.position.z);
    else centre.set(temple.position.x, seaY + 165, temple.position.z);
    const bob = Math.sin(t * 0.8 + i) * 3;
    p.set(centre.x + Math.cos(a) * rx, centre.y + bob, centre.z + Math.sin(a) * rz);
    ahead.set(centre.x + Math.cos(a + 0.05) * rx, centre.y + bob, centre.z + Math.sin(a + 0.05) * rz);
    b.position.copy(p);
    b.lookAt(ahead);
    b.rotateY(Math.PI);
    b.rotateZ(-0.3);
    const beat = THREE.MathUtils.smoothstep(Math.sin(t * 0.5 + i * 2.1), 0.55, 0.8);
    const wf = Math.sin(t * 8 + i * 1.7) * 0.55 * beat + 0.08;
    if (wl) wl.rotation.z = -wf;
    if (wr) wr.rotation.z = wf;
  });
  return group;
}
