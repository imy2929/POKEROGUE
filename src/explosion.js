// Stylized volumetric explosions: noise-displaced fireball/smoke puffs (fire -> smoke heat ramp with erosion),
// ballistic tumbling debris with smoke trails, charred scorch decals with cooling lava cracks, dusty shock rings
// and a white-hot flash. Everything is pooled; one boom() call drives all layers.
import * as THREE from 'three'

const N3 = /* glsl */ `
float h31(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm3(vec3 p) { return n3(p) * 0.55 + n3(p * 2.1) * 0.3 + n3(p * 4.3) * 0.15; }
`

export const PALETTES = {
  fire:   { a: 0xffc21a, b: 0xff5a00, c: 0xb01a04, smoke: 0x75685f, dust: 0xa08a6c, spark: 0xffa636, ember: 0xff7a1a, light: 0xff8a2a },
  ice:    { a: 0xffffff, b: 0x6fd8ff, c: 0x1f5cff, smoke: 0xd2e6f6, dust: 0xb8d0e2, spark: 0x9ff4ff, ember: 0x8ff0ff, light: 0x7fd8ff },
  poison: { a: 0xe8ff6a, b: 0x7ee02a, c: 0x5a2a9a, smoke: 0x6e607c, dust: 0x7a8a58, spark: 0xb8ff5a, ember: 0xa6ff4a, light: 0x9cff55 },
  arcane: { a: 0xffe6ff, b: 0xff6ae0, c: 0x5a20ff, smoke: 0x6e5c94, dust: 0x8a7a9c, spark: 0xffa6f4, ember: 0xd08cff, light: 0xd080ff },
  holy:   { a: 0xfffbe0, b: 0xffd860, c: 0xff9a2a, smoke: 0xf2e8d4, dust: 0xd8c8a4, spark: 0xfff0a0, ember: 0xffe07a, light: 0xffe6a0 },
  earth:  { a: 0xfff0d0, b: 0xd8a868, c: 0x7a5434, smoke: 0x9c8872, dust: 0xb29c7e, spark: 0xffd08a, ember: 0xffb050, light: 0xffc98a },
}

const PUFF_VERT = /* glsl */ `
attribute vec4 aPuff;   // age01, seed, heat0, stretch
attribute vec4 aSmoke;
uniform float uTime;
varying vec3 vN;
varying vec3 vWP;
varying vec3 vLP;
varying vec4 vPuff;
varying vec4 vSmoke;
varying float vLump;
${N3}
void main() {
  vec3 p = position;
  float t = uTime * 0.8;
  float lump = fbm3(p * 2.3 + vec3(aPuff.y * 17.0, aPuff.y * 9.0 - t, aPuff.y * 5.0));
  float amp = 0.62 + aPuff.x * 0.3;
  vec3 dp = p * (0.7 + lump * amp);
  dp.y *= aPuff.w;
  vec4 wp = modelMatrix * instanceMatrix * vec4(dp, 1.0);
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normalize(p + (lump - 0.5) * 0.9 * p));
  vWP = wp.xyz;
  vLP = p;
  vPuff = aPuff;
  vSmoke = aSmoke;
  vLump = lump;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

const PUFF_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uAmb;
uniform vec3 uFogCol;
uniform float uFogDensity;
varying vec3 vN;
varying vec3 vWP;
varying vec3 vLP;
varying vec4 vPuff;
varying vec4 vSmoke;
varying float vLump;
uniform vec3 uFA[6];
uniform vec3 uFB[6];
uniform vec3 uFC[6];
${N3}
void main() {
  float age = vPuff.x;
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vWP);
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float n2 = fbm3(vLP * 3.1 + vec3(vPuff.y * 7.0, -uTime * 0.9, vPuff.y * 3.0));
  // erosion: puffs break apart into wisps as they age
  float erode = smoothstep(0.3, 1.0, age);
  float m = n2 * 0.85 + ndv * 0.5 + vLump * 0.2 - erode * 0.95;
  if (m < 0.2) discard;
  float alpha = smoothstep(0.2, 0.5, m) * smoothstep(0.0, 0.3, ndv + 0.03) * vSmoke.w;

  // heat: hottest in the young core facing the camera, cooling from the rim inward into smoke
  float young = vPuff.z;
  float heat = young * (0.3 + 0.85 * ndv * ndv) * (0.35 + 1.05 * n2);
  // values kept in the range where ACES stays saturated; only the yellow core is hot enough to bloom
  vec3 fire = mix(uFC[0] * 0.95, uFB[0] * 1.05, smoothstep(0.05, 0.34, heat));
  fire = mix(fire, uFA[0] * 1.7, smoothstep(0.58, 1.0, heat));
  float fireAmt = smoothstep(0.04, 0.2, heat);

  // stylised smoke lighting: sun wrap + ambient + warm under-glow from the fire inside
  float lit = clamp(dot(N, uSunDir) * 0.6 + 0.45, 0.0, 1.0);
  vec3 smokeBase = vSmoke.rgb;
  vec3 smoke = smokeBase * (uAmb * 0.9 + uSunCol * lit * 0.75 + 0.1) * (0.7 + 0.55 * n2);
  smoke += uFC[0] * young * (0.45 + 0.55 * clamp(0.5 - N.y, 0.0, 1.0)) * 1.1;
  vec3 col = mix(smoke, fire, fireAmt);
  float d = length(cameraPosition - vWP);
  float fogF = 1.0 - exp(-uFogDensity * uFogDensity * d * d);
  col = mix(col, uFogCol, clamp(fogF, 0.0, 1.0) * (1.0 - fireAmt * 0.7));
  gl_FragColor = vec4(col, alpha * (1.0 - smoothstep(0.82, 1.0, age)));
}
`

const SCORCH_FRAG = /* glsl */ `
uniform float uAge;
uniform float uSeed;
uniform vec3 uGlow;
varying vec2 vUv;
${N3}
vec2 h22(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
float cracks(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    vec2 o = h22(i + g + uSeed);
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return d2 - d1;
}
void main() {
  vec2 c = vUv - 0.5;
  float r = length(c) * 2.0;
  float a = atan(c.y, c.x);
  float edgeN = fbm3(vec3(cos(a) * 2.0, sin(a) * 2.0, uSeed)) ;
  float char = 1.0 - smoothstep(0.45 + edgeN * 0.35, 1.0, r);
  float n = fbm3(vec3(c * 9.0, uSeed * 3.0));
  vec3 col = mix(vec3(0.05, 0.04, 0.035), vec3(0.16, 0.12, 0.09), n);
  float cr = 1.0 - smoothstep(0.0, 0.07, cracks(c * 7.0 + uSeed));
  float hot = (1.0 - smoothstep(0.0, 3.2, uAge)) * (1.0 - smoothstep(0.1, 0.75, r));
  vec3 glow = uGlow * cr * hot * 7.0 + uGlow * hot * (1.0 - r) * 0.6;
  float fade = 1.0 - smoothstep(9.0, 14.0, uAge);
  float alpha = char * (0.92 - n * 0.25) * fade * smoothstep(0.0, 0.08, uAge + 0.02);
  gl_FragColor = vec4(col + glow, alpha);
}
`

const RING_FRAG = /* glsl */ `
uniform float uK;
uniform float uSeed;
uniform vec3 uCol;
varying vec2 vUv;
${N3}
void main() {
  vec2 c = vUv - 0.5;
  float r = length(c) * 2.0;
  float a = atan(c.y, c.x);
  float n = fbm3(vec3(cos(a) * 3.0, sin(a) * 3.0, uSeed + uK * 2.0));
  float band = smoothstep(0.55 + n * 0.2, 0.86, r) * (1.0 - smoothstep(0.9, 1.0, r));
  float alpha = band * (1.0 - uK) * (0.55 + n * 0.6);
  gl_FragColor = vec4(uCol * (0.8 + n * 0.5), alpha);
}
`

const UV_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`

function rockGeometry() {
  const g = new THREE.DodecahedronGeometry(1, 0)
  const p = g.attributes.position
  // jitter shared corners consistently so the faceted rock stays closed
  const key = (x, y, z) => `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`
  const off = new Map()
  for (let i = 0; i < p.count; i++) {
    const k = key(p.getX(i), p.getY(i), p.getZ(i))
    if (!off.has(k)) off.set(k, 0.7 + Math.random() * 0.55)
    const s = off.get(k)
    p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * 0.8, p.getZ(i) * s)
  }
  g.computeVertexNormals()
  return g
}

export class ExplosionFX {
  // hooks: { sparks, glow, puff, grass(), light(x,y,z,hex,power), shake(v), sun, fog }
  constructor(scene, hooks) {
    this.scene = scene
    this.hooks = hooks
    this.group = new THREE.Group()
    scene.add(this.group)
    this.time = 0

    // ---------------- fireball / smoke puffs
    this.maxPuffs = 260
    const pg = new THREE.IcosahedronGeometry(1, 4)
    this.puffU = {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.6, 0.6, -0.5).normalize() },
      uSunCol: { value: new THREE.Color(0xffe2b0) },
      uAmb: { value: new THREE.Color(0x6a7088) },
      uFogCol: { value: new THREE.Color(0xd9b88f) },
      uFogDensity: { value: 0.0042 },
      uFA: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color()] },
      uFB: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color()] },
      uFC: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color()] },
    }
    // one material per palette keeps the shader simple (palette colours live in slot 0)
    this.puffMeshes = {}
    for (const name of Object.keys(PALETTES)) {
      const pal = PALETTES[name]
      const u = THREE.UniformsUtils.clone(this.puffU)
      for (const k of ['uTime', 'uSunDir', 'uSunCol', 'uAmb', 'uFogCol', 'uFogDensity']) u[k] = this.puffU[k]
      // fresh Color objects per palette (UniformsUtils.clone only shallow-copies arrays)
      u.uFA = { value: Array.from({ length: 6 }, () => new THREE.Color(pal.a)) }
      u.uFB = { value: Array.from({ length: 6 }, () => new THREE.Color(pal.b)) }
      u.uFC = { value: Array.from({ length: 6 }, () => new THREE.Color(pal.c)) }
      const mat = new THREE.ShaderMaterial({
        uniforms: u,
        vertexShader: PUFF_VERT,
        fragmentShader: PUFF_FRAG,
        transparent: true,
        depthWrite: false,
      })
      const geo = pg.clone()
      const ap = new THREE.InstancedBufferAttribute(new Float32Array(this.maxPuffs * 4), 4).setUsage(THREE.DynamicDrawUsage)
      const as = new THREE.InstancedBufferAttribute(new Float32Array(this.maxPuffs * 4), 4).setUsage(THREE.DynamicDrawUsage)
      geo.setAttribute('aPuff', ap)
      geo.setAttribute('aSmoke', as)
      const im = new THREE.InstancedMesh(geo, mat, this.maxPuffs)
      im.count = 0
      im.frustumCulled = false
      im.renderOrder = 5
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      this.group.add(im)
      this.puffMeshes[name] = { im, ap, as, list: [] }
    }
    pg.dispose()

    // ---------------- debris
    this.maxDebris = 420
    const rg = rockGeometry()
    this.aHeat = new THREE.InstancedBufferAttribute(new Float32Array(this.maxDebris), 1).setUsage(THREE.DynamicDrawUsage)
    rg.setAttribute('aHeat', this.aHeat)
    const dm = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0.02, flatShading: true })
    dm.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aHeat;\nvarying float vHeat;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeat = aHeat;')
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vHeat;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.3, 0.04) * vHeat * vHeat * 2.4;')
    }
    this.debris = new THREE.InstancedMesh(rg, dm, this.maxDebris)
    this.debris.count = 0
    this.debris.castShadow = true
    this.debris.receiveShadow = true
    this.debris.frustumCulled = false
    this.debris.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.debris.setColorAt(0, new THREE.Color(1, 1, 1))
    this.group.add(this.debris)
    this.dList = []

    // ---------------- scorch decals, shock rings, flash spheres (small pools)
    this.planeGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
    this.sphereGeo = new THREE.IcosahedronGeometry(1, 3)
    this.scorches = []
    this.rings = []
    this.flashes = []
    this._m4 = new THREE.Matrix4()
    this._q = new THREE.Quaternion()
    this._e = new THREE.Euler()
    this._s = new THREE.Vector3()
    this._p = new THREE.Vector3()
    this._c = new THREE.Color()
    this._cam = new THREE.Vector3()
  }

  setEnvironment({ sunDir, sunCol, amb, fogCol, fogDensity }) {
    if (sunDir) this.puffU.uSunDir.value.copy(sunDir).normalize()
    if (sunCol) this.puffU.uSunCol.value.copy(sunCol)
    if (amb) this.puffU.uAmb.value.copy(amb)
    if (fogCol) this.puffU.uFogCol.value.copy(fogCol)
    if (fogDensity != null) this.puffU.uFogDensity.value = fogDensity
  }

  // -------------------------------------------------------------- spawning
  _puff(pal, x, y, z, vx, vy, vz, size, grow, life, heat, smokeHex, drag = 2.2, rise = 0, stretch = 1, op = 1, delay = 0, cool = 1.0) {
    const P = this.puffMeshes[pal] || this.puffMeshes.fire
    if (P.list.length >= this.maxPuffs) return
    this._c.setHex(smokeHex)
    P.list.push({ x, y, z, vx, vy, vz, size, grow, life, age: -delay, heat, cool, seed: Math.random(), drag, rise, stretch,
      r: this._c.r, g: this._c.g, b: this._c.b, op, rot: Math.random() * 6.28, spin: (Math.random() - 0.5) * 0.8 })
  }

  _debris(x, y, z, vx, vy, vz, size, hex, heat) {
    if (this.dList.length >= this.maxDebris) this.dList.shift()
    this._c.setHex(hex).offsetHSL(0, (Math.random() - 0.5) * 0.05, (Math.random() - 0.5) * 0.12)
    this.dList.push({ x, y, z, vx, vy, vz, size, heat, age: 0, rest: 0,
      rx: Math.random() * 6.28, ry: Math.random() * 6.28, rz: Math.random() * 6.28,
      wx: (Math.random() - 0.5) * 16, wy: (Math.random() - 0.5) * 16, wz: (Math.random() - 0.5) * 16,
      r: this._c.r, g: this._c.g, b: this._c.b, trail: 0, trailer: heat > 0.5 && size > 0.3 && Math.random() < 0.35 })
  }

  _scorch(x, z, r, glowHex) {
    let s = this.scorches.find((o) => o.age > 14)
    if (!s) {
      if (this.scorches.length >= 10) s = this.scorches.reduce((a, b) => (a.age > b.age ? a : b))
      else {
        const mat = new THREE.ShaderMaterial({
          uniforms: { uAge: { value: 0 }, uSeed: { value: 0 }, uGlow: { value: new THREE.Color() } },
          vertexShader: UV_VERT, fragmentShader: SCORCH_FRAG,
          transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
        })
        const m = new THREE.Mesh(this.planeGeo, mat)
        m.renderOrder = 1
        this.group.add(m)
        s = { m, mat, age: 99 }
        this.scorches.push(s)
      }
    }
    s.age = 0
    s.m.visible = true
    s.m.position.set(x, 0.06, z)
    s.m.scale.setScalar(r)
    s.m.rotation.y = Math.random() * 6.28
    s.mat.uniforms.uSeed.value = Math.random() * 50
    s.mat.uniforms.uGlow.value.setHex(glowHex)
  }

  _ring(x, z, r, hex, life, additive) {
    let o = this.rings.find((q) => q.k >= 1 && q.additive === additive)
    if (!o) {
      const mat = additive
        ? new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
        : new THREE.ShaderMaterial({
          uniforms: { uK: { value: 0 }, uSeed: { value: 0 }, uCol: { value: new THREE.Color() } },
          vertexShader: UV_VERT, fragmentShader: RING_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        })
      const geo = additive ? new THREE.RingGeometry(0.86, 1, 64).rotateX(-Math.PI / 2) : this.planeGeo
      const m = new THREE.Mesh(geo, mat)
      m.renderOrder = 4
      this.group.add(m)
      o = { m, mat, k: 1, additive, own: additive ? geo : null }
      this.rings.push(o)
    }
    o.k = 0; o.t = 0; o.life = life; o.r = r
    o.m.visible = true
    o.m.position.set(x, additive ? 0.35 : 0.5, z)
    if (additive) o.mat.color.setHex(hex)
    else { o.mat.uniforms.uCol.value.setHex(hex); o.mat.uniforms.uSeed.value = Math.random() * 20 }
  }

  _flash(x, y, z, r, hex) {
    let o = this.flashes.find((q) => q.k >= 1)
    if (!o) {
      const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
      const m = new THREE.Mesh(this.sphereGeo, mat)
      m.renderOrder = 7
      this.group.add(m)
      o = { m, mat, k: 1 }
      this.flashes.push(o)
    }
    o.k = 0; o.t = 0; o.r = r
    o.m.visible = true
    o.m.position.set(x, y, z)
    this._c.setHex(hex)
    o.mat.color.setRGB(this._c.r * 4, this._c.g * 4, this._c.b * 4)
  }

  // opts: { r (radius in m), palette, fire (bool), debris (count), scorch (bool), height, dir:{x,z} (directional bias) }
  boom(x, z, opts = {}) {
    const r = opts.r ?? 6
    const palName = opts.palette || 'fire'
    const pal = PALETTES[palName] || PALETTES.fire
    const fire = opts.fire !== false && palName !== 'earth'
    const y0 = opts.y ?? 0.4
    const nDeb = opts.debris ?? Math.round(10 + r * 3.2)
    const dir = opts.dir || null
    const R = (a, b) => a + Math.random() * (b - a)
    const H = this.hooks

    // 1) white-hot flash + light
    if (fire) this._flash(x, y0 + r * 0.3, z, r * 0.62, pal.a)
    if (H.light) H.light(x, y0 + r * 0.6, z, pal.light, fire ? 60 + r * 9 : 18 + r * 3)

    // 2) fireball core: hot billowing puffs pushed out radially, slowing quickly
    if (fire) {
      const nCore = Math.round(14 + r * 2)
      for (let i = 0; i < nCore; i++) {
        const a = Math.random() * 6.28, el = R(0.05, 1.3)
        const sp = R(0.4, 1.2) * r * 1.6
        const vx = Math.cos(a) * Math.cos(el) * sp, vz = Math.sin(a) * Math.cos(el) * sp, vy = Math.sin(el) * sp * 0.75 + r * 0.25
        this._puff(palName, x + R(-0.25, 0.25) * r, y0 + R(0.1, 0.5) * r, z + R(-0.25, 0.25) * r, vx, vy, vz,
          r * R(0.12, 0.2), R(1.0, 1.5), R(2.4, 3.4), R(0.9, 1.08), pal.smoke, 3.4, r * 0.08, 1, 1, 0, R(1.2, 1.8))
      }
      // rising column -> mushroom smoke that lingers
      const nCol = Math.round(6 + r * 0.8)
      for (let i = 0; i < nCol; i++) {
        this._puff(palName, x + R(-0.2, 0.2) * r, y0 + r * (0.2 + i * 0.13), z + R(-0.2, 0.2) * r,
          R(-1, 1) * r * 0.15, r * R(0.45, 0.85), R(-1, 1) * r * 0.15,
          r * R(0.14, 0.22), R(1.4, 2.0), R(3.2, 4.6), R(0.75, 0.95), pal.smoke, 1.1, r * 0.1, 1, 0.95, R(0.05, 0.3), R(0.9, 1.4))
      }
    }
    // 3) ground dust skirt rolling outward
    const nDust = Math.round(12 + r * 1.8)
    for (let i = 0; i < nDust; i++) {
      const a = (i / nDust) * 6.28 + R(-0.2, 0.2)
      const sp = r * R(2.2, 3.4)
      let vx = Math.cos(a) * sp, vz = Math.sin(a) * sp
      if (dir) { vx += dir.x * r * 2; vz += dir.z * r * 2 }
      this._puff(fire ? palName : 'earth', x + Math.cos(a) * r * 0.3, 0.3, z + Math.sin(a) * r * 0.3, vx, R(0.8, 2.6), vz,
        r * R(0.09, 0.16), R(1.8, 2.8), R(1.6, 2.6), 0, pal.dust, 2.8, 0.7, 0.6, R(0.45, 0.7), R(0, 0.08))
    }
    // 4) debris chunks (hot for fire)
    const debHex = opts.debrisColor ?? (palName === 'ice' ? 0xbfe4ff : palName === 'earth' ? 0x5e4a38 : 0x2e2620)
    for (let i = 0; i < nDeb; i++) {
      const a = Math.random() * 6.28
      const sp = R(0.5, 1.5) * (7 + r * 2.2)
      let vx = Math.cos(a) * sp, vz = Math.sin(a) * sp
      if (dir) { vx += dir.x * sp * 0.8; vz += dir.z * sp * 0.8 }
      const big = Math.random() < 0.25
      this._debris(x + R(-0.4, 0.4) * r * 0.4, y0 + R(0.2, 1.0), z + R(-0.4, 0.4) * r * 0.4,
        vx, R(10, 22) + r * R(1.2, 2.6), vz,
        (big ? R(0.32, 0.6) : R(0.1, 0.3)) * Math.min(2.2, 0.6 + r * 0.12), debHex, fire && palName === 'fire' ? R(0.4, 1.0) : 0)
    }
    // 5) sparks + embers
    if (H.sparks) H.sparks.burst(x, y0 + 0.8, z, Math.round(18 + r * 5), 18 + r * 3.2, pal.spark, 10 + r * 1.6)
    if (H.glow) {
      const C = this._c.setHex(pal.ember)
      for (let i = 0; i < 10 + r * 2; i++) {
        const a = Math.random() * 6.28, rr = Math.random() * r
        H.glow.emit(x + Math.cos(a) * rr, y0 + R(0.5, 2.5), z + Math.sin(a) * rr, R(-3, 3), R(3, 9), R(-3, 3), C, R(0.5, 0.9), R(1.2, 2.6), -1.4)
      }
    }
    // 6) ground rings, scorch, grass blast
    this._ring(x, z, r * 2.6, pal.dust, 0.9, false)
    if (fire) this._ring(x, z, r * 1.9, pal.b, 0.32, true)
    if (opts.scorch !== false && (fire || r > 5)) this._scorch(x, z, r * (fire ? 1.15 : 0.8), palName === 'fire' || palName === 'earth' ? 0xff5a12 : pal.b)
    const grass = H.grass && H.grass()
    if (grass) grass.addBlast(x, z, r * (fire ? 1.15 : 0.7))
    if (H.shake) H.shake(Math.min(2.4, 0.5 + r * 0.16))
  }

  // a soft non-damaging poof (KO / retreat) - small smoke & a few pebbles
  poof(x, z, r = 2, hex = 0xf0ece4) {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.28
      this._puff('holy', x + Math.cos(a) * r * 0.3, 0.6 + Math.random() * r * 0.6, z + Math.sin(a) * r * 0.3,
        Math.cos(a) * r * 2.2, 1.5 + Math.random() * 2.5, Math.sin(a) * r * 2.2, r * 0.32, 1.6, 0.9 + Math.random() * 0.4, 0, hex, 3.2, 1, 1, 0.8)
    }
  }

  // -------------------------------------------------------------- simulation
  update(dt, camera) {
    this.time += dt
    this.puffU.uTime.value = this.time
    const m4 = this._m4, q = this._q, e = this._e, s = this._s, p = this._p
    camera.getWorldPosition(this._cam)
    const cam = this._cam

    for (const key in this.puffMeshes) {
      const P = this.puffMeshes[key]
      const L = P.list
      for (let i = L.length - 1; i >= 0; i--) {
        const o = L[i]
        o.age += dt
        if (o.age >= o.life) { L[i] = L[L.length - 1]; L.pop(); continue }
        if (o.age < 0) { o.d = -1; continue }
        const dr = Math.exp(-o.drag * dt)
        o.vx *= dr; o.vz *= dr; o.vy = o.vy * dr + o.rise * dt
        o.x += o.vx * dt; o.y = Math.max(o.size * 0.3, o.y + o.vy * dt); o.z += o.vz * dt
        o.rot += o.spin * dt
        o.d = (o.x - cam.x) ** 2 + (o.y - cam.y) ** 2 + (o.z - cam.z) ** 2
      }
      L.sort((a, b) => b.d - a.d)
      const arr = P.ap.array, sarr = P.as.array
      let n = 0
      for (let i = 0; i < L.length; i++) {
        const o = L[i]
        if (o.age < 0) continue
        const k = o.age / o.life
        // heat cools in absolute seconds so big & small booms burn for a similar, readable time
        const hk = o.age / o.cool
        const hs = Math.min(1, Math.max(0, (hk - 0.25) / 0.75))
        const heatNow = o.heat * (1 - hs * hs * (3 - 2 * hs))
        const sz = o.size * (1 + (1 - Math.pow(1 - Math.min(1, k * 1.6), 2)) * o.grow) * (k < 0.06 ? 0.4 + k * 10 : 1)
        e.set(0, o.rot, 0)
        q.setFromEuler(e)
        m4.compose(p.set(o.x, o.y, o.z), q, s.set(sz, sz, sz))
        P.im.setMatrixAt(n, m4)
        arr[n * 4] = k; arr[n * 4 + 1] = o.seed; arr[n * 4 + 2] = heatNow; arr[n * 4 + 3] = o.stretch
        sarr[n * 4] = o.r; sarr[n * 4 + 1] = o.g; sarr[n * 4 + 2] = o.b; sarr[n * 4 + 3] = o.op
        n++
      }
      P.im.count = n
      if (n) {
        P.im.instanceMatrix.needsUpdate = true
        P.ap.needsUpdate = true
        P.as.needsUpdate = true
      }
    }

    // debris physics
    const D = this.dList
    const H = this.hooks
    const smokeC = this._c
    for (let i = D.length - 1; i >= 0; i--) {
      const o = D[i]
      o.age += dt
      if (o.rest > 0) {
        o.rest += dt
        if (o.rest > 3.2) o.y -= dt * o.size * 0.8
        if (o.rest > 5) { D.splice(i, 1); continue }
      } else {
        o.vy -= 34 * dt
        const dr = Math.exp(-0.35 * dt)
        o.vx *= dr; o.vz *= dr
        o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt
        o.rx += o.wx * dt; o.ry += o.wy * dt; o.rz += o.wz * dt
        if (o.y < o.size * 0.5) {
          o.y = o.size * 0.5
          if (Math.abs(o.vy) < 3.5) { o.rest = 0.001; o.vx = o.vz = o.vy = 0 } else {
            o.vy = -o.vy * 0.32; o.vx *= 0.55; o.vz *= 0.55
            o.wx *= 0.5; o.wy *= 0.5; o.wz *= 0.5
          }
        }
        // smoke trail behind flying hot chunks
        if (H.puff && o.trailer && o.age < 0.6) {
          o.trail += dt
          if (o.trail > 0.022) {
            o.trail = 0
            const f = 1 - o.age / 0.6
            smokeC.setRGB(0.3, 0.27, 0.24)
            H.puff.emit(o.x, o.y, o.z, 0, 0.3, 0, smokeC, (0.5 + o.size * 1.2) * (0.4 + f * 0.6), 0.3, -0.3, 2.0)
          }
        }
      }
      o.heat = Math.max(0, o.heat - dt * 0.45)
    }
    const da = this.aHeat.array
    for (let i = 0; i < D.length; i++) {
      const o = D[i]
      e.set(o.rx, o.ry, o.rz)
      q.setFromEuler(e)
      m4.compose(p.set(o.x, o.y, o.z), q, s.set(o.size, o.size, o.size))
      this.debris.setMatrixAt(i, m4)
      this.debris.setColorAt(i, smokeC.setRGB(o.r, o.g, o.b))
      da[i] = o.heat
    }
    this.debris.count = D.length
    if (D.length) {
      this.debris.instanceMatrix.needsUpdate = true
      this.debris.instanceColor.needsUpdate = true
      this.aHeat.needsUpdate = true
    }

    for (const sc of this.scorches) {
      if (!sc.m.visible) continue
      sc.age += dt
      sc.mat.uniforms.uAge.value = sc.age
      if (sc.age > 14) sc.m.visible = false
    }
    for (const o of this.rings) {
      if (o.k >= 1) continue
      o.t += dt
      o.k = Math.min(1, o.t / o.life)
      const ease = 1 - Math.pow(1 - o.k, 3)
      o.m.scale.setScalar(Math.max(0.05, o.r * (0.15 + ease * 0.85)))
      if (o.additive) o.mat.opacity = (1 - o.k) * 0.9
      else o.mat.uniforms.uK.value = o.k
      if (o.k >= 1) o.m.visible = false
    }
    for (const o of this.flashes) {
      if (o.k >= 1) continue
      o.t += dt
      o.k = Math.min(1, o.t / 0.18)
      o.m.scale.setScalar(o.r * (0.35 + Math.pow(o.k, 0.5) * 0.9))
      o.mat.opacity = Math.pow(1 - o.k, 2)
      if (o.k >= 1) o.m.visible = false
    }
  }

  clear() {
    for (const k in this.puffMeshes) { this.puffMeshes[k].list.length = 0; this.puffMeshes[k].im.count = 0 }
    this.dList.length = 0
    this.debris.count = 0
    for (const sc of this.scorches) { sc.m.visible = false; sc.age = 99 }
    for (const o of this.rings) { o.k = 1; o.m.visible = false }
    for (const o of this.flashes) { o.k = 1; o.m.visible = false }
  }
}
