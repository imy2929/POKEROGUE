// Stylized nature: dense tiled-LOD GPU grass carpet, layered pines, leaf-card broadleaf trees and bushes.
// Grass: ~45 blades/m2 near the camera, colour sampled from a macro field map so the carpet reads as one
// continuous lush surface; receives shadows, wind gusts roll across it, units part it, blasts flatten & char it.
import * as THREE from 'three'

export const FIELD = { minX: -160, minZ: -170, sizeX: 320, sizeZ: 340 }
const TILE = 6

const NOISE = /* glsl */ `
float gHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float gNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), u.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
`

// Keeps back faces lit like front faces (thin cards / blades must not turn black when seen from behind).
function noFlipNormals(shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <normal_fragment_begin>',
    THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '')
  )
}

function mulberry(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function vnoise2(x, y, seed) {
  const h = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453; return s - Math.floor(s) }
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf)
  return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v
}

// ------------------------------------------------------------------ field maps
function fieldColorMap(b, seed) {
  const W = 256, H = 272
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const g = c.getContext('2d')
  g.fillStyle = b.grass
  g.fillRect(0, 0, W, H)
  const rnd = mulberry(seed)
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})` }
  for (let i = 0; i < 150; i++) {
    const x = rnd() * W, y = rnd() * H, r = 8 + rnd() * 34
    const col = rnd() < 0.5 ? b.grass2 : (rnd() < 0.55 ? b.grass3 : b.grass)
    const gr = g.createRadialGradient(x, y, 0, x, y, r)
    gr.addColorStop(0, rgba(col, 0.42 + rnd() * 0.2))
    gr.addColorStop(1, rgba(col, 0))
    g.fillStyle = gr
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.flipY = false
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping
  return tex
}

function fieldMaskMap(clearance, seed) {
  const W = 512, H = 544
  const data = new Uint8Array(W * H * 4)
  for (let j = 0; j < H; j++) {
    const z = FIELD.minZ + ((j + 0.5) / H) * FIELD.sizeZ
    for (let i = 0; i < W; i++) {
      const x = FIELD.minX + ((i + 0.5) / W) * FIELD.sizeX
      let d = clearance(x, z)
      // castle interiors stay clean
      const inFort = Math.abs(z) > 66 && Math.abs(x) < 62
      if (inFort) d = 0
      // feather the outer border so the far field melts into the ground plane
      const edge = Math.min(1, Math.max(0, (140 - Math.abs(x)) / 18)) * Math.min(1, Math.max(0, (150 - Math.abs(z)) / 18))
      d *= edge
      const hN = vnoise2(x * 0.06, z * 0.06, seed) * 0.65 + vnoise2(x * 0.17, z * 0.17, seed + 3) * 0.35
      const fN = vnoise2(x * 0.05 + 40, z * 0.05 - 20, seed + 7)
      const k = (j * W + i) * 4
      data[k] = Math.round(THREE.MathUtils.clamp(d, 0, 1) * 255)
      data[k + 1] = Math.round(hN * 255)
      data[k + 2] = Math.round(THREE.MathUtils.smoothstep(fN, 0.55, 0.8) * 255)
      data[k + 3] = 255
    }
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat)
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearFilter
  tex.needsUpdate = true
  return tex
}

// One reusable patch of grass blades (TILE x TILE metres). The same patch is instanced across the field.
function bladePatch(count, segs, seed) {
  const rnd = mulberry(seed)
  const vPer = segs * 2 + 1
  const pos = new Float32Array(count * vPer * 3)
  const root = new Float32Array(count * vPer * 4)
  const rn = new Float32Array(count * vPer * 4)
  const idx = new Uint32Array(count * (segs * 6 - 3))
  const cells = Math.ceil(Math.sqrt(count))
  let ii = 0
  for (let bI = 0; bI < count; bI++) {
    const cx = bI % cells, cz = Math.floor(bI / cells) % cells
    const rx = ((cx + rnd()) / cells) * TILE, rz = ((cz + rnd()) / cells) * TILE
    const hR = rnd(), yaw = rnd(), bend = rnd(), colR = rnd(), keep = rnd(), flw = rnd()
    const base = bI * vPer
    for (let v = 0; v < vPer; v++) {
      let x, y
      if (v === vPer - 1) { x = 0; y = 1 } else {
        const lv = Math.floor(v / 2)
        y = lv / segs
        const taper = 1 - Math.pow(y, 1.6) * 0.82
        x = (v % 2 ? 0.5 : -0.5) * taper
      }
      const k = base + v
      pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = 0
      root[k * 4] = rx; root[k * 4 + 1] = hR; root[k * 4 + 2] = rz; root[k * 4 + 3] = yaw
      rn[k * 4] = bend; rn[k * 4 + 1] = colR; rn[k * 4 + 2] = keep; rn[k * 4 + 3] = flw
    }
    for (let s = 0; s < segs - 1; s++) {
      const a = base + s * 2
      idx[ii++] = a; idx[ii++] = a + 1; idx[ii++] = a + 2
      idx[ii++] = a + 1; idx[ii++] = a + 3; idx[ii++] = a + 2
    }
    const a = base + (segs - 1) * 2
    idx[ii++] = a; idx[ii++] = a + 1; idx[ii++] = base + vPer - 1
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('aRoot', new THREE.BufferAttribute(root, 4))
  g.setAttribute('aRnd', new THREE.BufferAttribute(rn, 4))
  g.setIndex(new THREE.BufferAttribute(idx, 1))
  // normals are rebuilt in the shader; keep a dummy so three's chunks compile
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * vPer * 3), 3))
  return g
}

const GRASS_VERT_PARS = /* glsl */ `
attribute vec4 aRoot;
attribute vec4 aRnd;
uniform float uTime;
uniform sampler2D uMask;
uniform sampler2D uColorMap;
uniform vec4 uField;
uniform vec4 uLod;      // fade start, fade end, min keep, width growth
uniform vec2 uFade;     // far fade-out start/end
uniform float uHeight;
uniform float uWidth;
uniform vec3 uWind;     // dir.xy, strength
uniform vec4 uPush[16];
uniform vec4 uBlast[8];
uniform vec3 uTipCol;
uniform vec3 uBurnCol;
uniform vec3 uFlower0;
uniform vec3 uFlower1;
uniform vec3 uFlower2;
uniform vec3 uSunDir;
uniform vec3 uFirePos;
uniform vec3 uFireCol;
uniform float uFirePow;
varying vec3 vGCol;
varying vec3 vGAdd;
varying float vGTrans;
${NOISE}
`

const GRASS_VERT_MAIN = /* glsl */ `
vec3 gTileO = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
vec2 gRoot = gTileO.xz + aRoot.xz;
vec2 gUv = (gRoot - uField.xy) / uField.zw;
vec4 gMask = texture2D(uMask, gUv);
float gDist = length(vec3(cameraPosition.xz - gRoot, cameraPosition.y * 0.7));
float gLodT = smoothstep(uLod.x, uLod.y, gDist);
float gAlive = step(aRnd.z, gMask.r * mix(1.0, uLod.z, gLodT));
float gFar = 1.0 - smoothstep(uFade.x, uFade.y, gDist);

vec2 gCell = floor(gRoot * 0.8);
vec2 gCC = (gCell + vec2(gHash(gCell), gHash(gCell + 17.13))) / 0.8;
vec2 gLean = (gRoot - gCC) * 0.55;
float gClump = 0.72 + 0.55 * gHash(gCell + 3.71);
float gFlower = step(aRnd.w, gMask.b * 0.05);
float gH = uHeight * (0.55 + 0.85 * aRoot.y) * mix(0.3, 1.0, gMask.r) * (0.72 + 0.56 * gMask.g) * gClump;
gH *= mix(1.0, 1.25, gFlower);
float gW = uWidth * (0.75 + 0.5 * aRnd.y) * (1.0 + gLodT * uLod.w);

// --- bend: clump lean + random + rolling wind gusts + flutter
float gAng = aRnd.x * 6.2832;
vec2 gD = gLean + vec2(cos(gAng), sin(gAng)) * 0.16;
vec2 gWd = normalize(uWind.xy);
float gGustN = gNoise(gRoot * 0.04 - gWd * uTime * 0.55);
float gGust = smoothstep(0.38, 0.88, gGustN);
float gRip = gNoise(gRoot * 0.21 + gWd * uTime * 1.6);
gD += gWd * uWind.z * (0.1 + gGust * 0.62 + gRip * 0.14);
gD += vec2(sin(uTime * 3.3 + aRoot.w * 31.0), cos(uTime * 2.9 + aRnd.x * 27.0)) * 0.045;

// --- units part the grass
float gFlat = 0.0;
for (int i = 0; i < 16; i++) {
  vec4 P = uPush[i];
  if (P.w <= 0.0) continue;
  vec2 dv = gRoot - P.xy;
  float dd = length(dv) + 0.001;
  float f = (1.0 - smoothstep(P.z * 0.3, P.z, dd)) * P.w;
  gD += dv / dd * f * 1.25;
  gFlat = max(gFlat, f * 0.35);
}
// --- blasts: travelling shock front + charred flattened crater + glowing embers
float gBurn = 0.0;
float gEmb = 0.0;
for (int i = 0; i < 8; i++) {
  vec4 B = uBlast[i];
  if (B.z <= 0.0) continue;
  vec2 dv = gRoot - B.xy;
  float dd = length(dv) + 0.001;
  float age = B.w;
  float front = age * 48.0;
  float wave = exp(-pow((dd - front) / (2.5 + B.z * 0.3), 2.0)) * clamp(1.0 - age * 0.85, 0.0, 1.0);
  gD += dv / dd * wave * 2.4;
  float core = 1.0 - smoothstep(B.z * 0.35, B.z * (0.95 + 0.25 * gHash(gCell + 5.0)), dd);
  float fade = 1.0 - smoothstep(8.0, 15.0, age);
  gBurn = max(gBurn, core * fade);
  gEmb = max(gEmb, core * (1.0 - smoothstep(0.4, 4.0, age)) * step(0.45, gHash(gCell + aRnd.y)));
}
float gDl = length(gD);
if (gDl > 1.35) { gD *= 1.35 / gDl; gDl = 1.35; }
gH *= gFar * gAlive * (1.0 - gBurn * 0.6) * (1.0 - gFlat);

float gy = position.y;
vec3 gSide = vec3(cos(aRoot.w * 6.2832), 0.0, sin(aRoot.w * 6.2832));
float gFl = 1.0 + gFlower * 2.6 * smoothstep(0.6, 0.9, gy);
vec3 gP = vec3(gRoot.x, 0.0, gRoot.y) + gSide * position.x * gW * gFl;
gP.xz += gD * gH * gy * gy;
gP.y = max(0.0, gy * gH * (1.0 - 0.36 * gDl * gDl * gy));

vec3 gFace = vec3(-gSide.z, 0.0, gSide.x) * (aRnd.y - 0.5);
vec3 gN = normalize(vec3(gD.x * 0.45, 1.0, gD.y * 0.45) + gFace * 0.5);

// --- colour (macro field map -> AO root -> sunlit tip), gust sheen, flowers, charring
vec3 gBase = texture2D(uColorMap, gUv).rgb * mix(0.8, 1.14, aRnd.y);
float gAO = mix(0.3, 1.0, smoothstep(0.0, 0.8, gy));
vec3 gCol = mix(gBase * gAO, mix(gBase, uTipCol, 0.38) * 1.12, smoothstep(0.5, 1.0, gy));
gCol *= 0.8 + 0.32 * gNoise(gRoot * 0.018 + vec2(uTime * 0.03, uTime * 0.018));
gCol *= 1.0 + gGust * 0.3 * gy;
vec3 gFc = aRnd.y < 0.33 ? uFlower0 : (aRnd.y < 0.66 ? uFlower1 : uFlower2);
gCol = mix(gCol, gFc, gFlower * smoothstep(0.62, 0.82, gy));
gCol = mix(gCol, uBurnCol * (0.45 + 0.55 * gy), gBurn);
vGCol = gCol;
vGAdd = vec3(1.0, 0.36, 0.06) * gEmb * smoothstep(0.35, 1.0, gy) * 3.2;
if (uFirePow > 0.01) {
  vec3 tf = uFirePos - vec3(gP.x, gP.y, gP.z);
  vGAdd += uFireCol * gCol * (uFirePow / (1.0 + dot(tf, tf) * 0.04)) * (0.35 + 0.65 * gy) * 2.2;
}
vec3 gV = normalize(gP - cameraPosition);
vGTrans = pow(max(0.0, dot(gV, -uSunDir)), 4.0) * gy * 0.75 + gGust * gy * 0.12;

vec3 objectNormal = gN;
vec3 gTransformed = gP - gTileO;
#ifdef USE_TANGENT
vec3 objectTangent = vec3(1.0, 0.0, 0.0);
#endif
`

export class GrassField {
  constructor(parent, b, { sun, clearance, seed = 7, fogDensity = 0.0042 }) {
    this.parent = parent
    this.colorMap = fieldColorMap(b, seed)
    this.maskMap = fieldMaskMap(clearance, seed)
    const pushes = Array.from({ length: 16 }, () => new THREE.Vector4(0, 0, 0, 0))
    const blasts = Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0))
    this.blastList = []
    this.uniforms = {
      uTime: { value: 0 },
      uMask: { value: this.maskMap },
      uColorMap: { value: this.colorMap },
      uField: { value: new THREE.Vector4(FIELD.minX, FIELD.minZ, FIELD.sizeX, FIELD.sizeZ) },
      uWind: { value: new THREE.Vector3(0.8, 0.6, b.wind ?? 1.0) },
      uPush: { value: pushes },
      uBlast: { value: blasts },
      uTipCol: { value: new THREE.Color(b.grass3) },
      uBurnCol: { value: new THREE.Color(0x1c140e) },
      uFlower0: { value: new THREE.Color(b.flowers[0]) },
      uFlower1: { value: new THREE.Color(b.flowers[1 % b.flowers.length]) },
      uFlower2: { value: new THREE.Color(b.flowers[2 % b.flowers.length]) },
      uSunDir: { value: sun.position.clone().normalize() },
      uSunCol: { value: new THREE.Color(b.sun).multiplyScalar(0.9) },
      uFirePos: { value: new THREE.Vector3(0, -100, 0) },
      uFireCol: { value: new THREE.Color(0xff7a22) },
      uFirePow: { value: 0 },
    }
    // LOD tiers: [blades per tile, segments, fadeStart, fadeEnd, minKeep, widthGrow, maxDist, height, width]
    const tiers = [
      { n: 1500, segs: 4, lod: [14, 34, 0.34, 0.75], max: 30 },
      { n: 520, segs: 3, lod: [40, 74, 0.32, 0.8], max: 70 },
      { n: 170, segs: 2, lod: [999, 1000, 1, 0], max: 128 },
    ]
    this.tiers = tiers
    this.meshes = []
    const H = b.grassHeight ?? 1.1
    tiers.forEach((tr, li) => {
      const geo = bladePatch(tr.n, tr.segs, seed * 31 + li * 7)
      const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })
      const lodU = { value: new THREE.Vector4(...tr.lod) }
      const fadeU = { value: new THREE.Vector2(li === 2 ? 98 : 900, li === 2 ? 126 : 1000) }
      const wU = { value: li === 0 ? 0.13 : li === 1 ? 0.13 * 1.75 : 0.13 * 3.3 }
      const hU = { value: H }
      mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, this.uniforms, { uLod: lodU, uFade: fadeU, uWidth: wU, uHeight: hU })
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\n' + GRASS_VERT_PARS)
          .replace('#include <beginnormal_vertex>', GRASS_VERT_MAIN)
          .replace('#include <begin_vertex>', 'vec3 transformed = gTransformed;')
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vGCol; varying vec3 vGAdd; varying float vGTrans; uniform vec3 uSunCol;')
          .replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( vGCol, 1.0 );')
          .replace('#include <opaque_fragment>', 'outgoingLight += vGCol * uSunCol * vGTrans + vGAdd;\n#include <opaque_fragment>')
        noFlipNormals(sh)
      }
      mat.customProgramCacheKey = () => 'mofu-grass'
      const cap = 2400
      const mesh = new THREE.InstancedMesh(geo, mat, cap)
      const arr = mesh.instanceMatrix.array
      for (let i = 0; i < cap; i++) { arr[i * 16] = 1; arr[i * 16 + 5] = 1; arr[i * 16 + 10] = 1; arr[i * 16 + 15] = 1 }
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      mesh.count = 0
      mesh.frustumCulled = false
      mesh.receiveShadow = true
      mesh.castShadow = false
      parent.add(mesh)
      this.meshes.push(mesh)
    })
    // Non-empty tiles only
    this.tiles = []
    const mask = this.maskMap.image
    for (let tz = FIELD.minZ; tz < FIELD.minZ + FIELD.sizeZ; tz += TILE) {
      for (let tx = FIELD.minX; tx < FIELD.minX + FIELD.sizeX; tx += TILE) {
        let mx = 0
        for (let sz = 0; sz <= 4; sz++) for (let sx = 0; sx <= 4; sx++) {
          const u = (tx + (sx / 4) * TILE - FIELD.minX) / FIELD.sizeX, v = (tz + (sz / 4) * TILE - FIELD.minZ) / FIELD.sizeZ
          const i = Math.min(mask.width - 1, Math.max(0, Math.floor(u * mask.width)))
          const j = Math.min(mask.height - 1, Math.max(0, Math.floor(v * mask.height)))
          mx = Math.max(mx, mask.data[(j * mask.width + i) * 4])
        }
        if (mx > 8) this.tiles.push(tx, tz)
      }
    }
    this._frustum = new THREE.Frustum()
    this._m = new THREE.Matrix4()
    this._sphere = new THREE.Sphere(new THREE.Vector3(), TILE * 0.75 + 2.2)
    this.lodScale = 1
  }

  setPushers(list) {
    const P = this.uniforms.uPush.value
    for (let i = 0; i < 16; i++) {
      const p = list[i]
      if (p) P[i].set(p.x, p.z, p.r, p.s)
      else P[i].w = 0
    }
  }

  addBlast(x, z, r) {
    this.blastList.push({ x, z, r, age: 0 })
    if (this.blastList.length > 8) this.blastList.shift()
  }

  update(camera, t, dt) {
    this.uniforms.uTime.value = t
    const B = this.uniforms.uBlast.value
    for (let i = this.blastList.length - 1; i >= 0; i--) {
      const bl = this.blastList[i]
      bl.age += dt
      if (bl.age > 16) this.blastList.splice(i, 1)
    }
    for (let i = 0; i < 8; i++) {
      const bl = this.blastList[i]
      if (bl) B[i].set(bl.x, bl.z, bl.r, bl.age)
      else B[i].z = 0
    }
    // Tile LOD assignment + frustum culling
    this._m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    this._frustum.setFromProjectionMatrix(this._m)
    const cx = camera.position.x, cz = camera.position.z, cy = camera.position.y * 0.7
    const r0 = this.tiers[0].max * this.lodScale, r1 = this.tiers[1].max * this.lodScale, r2 = this.tiers[2].max
    const counts = [0, 0, 0]
    const arrs = this.meshes.map((m) => m.instanceMatrix.array)
    const cap = 2400
    const s = this._sphere
    const tl = this.tiles
    for (let i = 0; i < tl.length; i += 2) {
      const tx = tl[i], tz = tl[i + 1]
      const mx = tx + TILE * 0.5, mz = tz + TILE * 0.5
      const dx = mx - cx, dz = mz - cz
      const d = Math.sqrt(dx * dx + dz * dz + cy * cy)
      if (d > r2 + TILE) continue
      s.center.set(mx, 1, mz)
      if (!this._frustum.intersectsSphere(s)) continue
      const li = d < r0 ? 0 : d < r1 ? 1 : 2
      const k = counts[li]
      if (k >= cap) continue
      const a = arrs[li]
      a[k * 16 + 12] = tx; a[k * 16 + 13] = 0; a[k * 16 + 14] = tz
      counts[li] = k + 1
    }
    for (let li = 0; li < 3; li++) {
      const m = this.meshes[li]
      m.count = counts[li]
      m.instanceMatrix.needsUpdate = true
      m.instanceMatrix.clearUpdateRanges()
      m.instanceMatrix.addUpdateRange(0, Math.max(16, counts[li] * 16))
    }
    // keep tier fade distances in step with adaptive quality
    this.meshes[0].material.userData.lodScale = this.lodScale
  }

  dispose() {
    for (const m of this.meshes) { m.geometry.dispose(); m.material.dispose(); this.parent.remove(m) }
    this.colorMap.dispose()
    this.maskMap.dispose()
  }
}

// ------------------------------------------------------------------ trees
function leafTexture() {
  const S = 256
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')
  const rnd = mulberry(91)
  g.clearRect(0, 0, S, S)
  // a soft rounded cluster of overlapping leaves (alpha-tested), lighter towards the top-left
  for (let i = 0; i < 34; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * S * 0.33
    const x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r
    const l = S * (0.09 + rnd() * 0.06)
    const shade = 150 + Math.floor((1 - (x + y) / (S * 2)) * 90 + rnd() * 25)
    g.save()
    g.translate(x, y)
    g.rotate(a + (rnd() - 0.5) * 1.2)
    g.fillStyle = `rgb(${shade},${shade},${shade})`
    g.beginPath()
    g.moveTo(-l, 0)
    g.quadraticCurveTo(0, -l * 0.62, l, 0)
    g.quadraticCurveTo(0, l * 0.62, -l, 0)
    g.fill()
    g.restore()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

function pineGeometry(rnd, tiers) {
  const P = [], C = [], N = [], I = []
  const push = (x, y, z, shade) => { P.push(x, y, z); C.push(shade, shade, shade); return P.length / 3 - 1 }
  const trunkH = 1.4
  const topY = 11.5
  // trunk stub
  const tb = 7
  const b0 = P.length / 3
  for (let k = 0; k <= tb; k++) {
    const a = (k / tb) * Math.PI * 2
    push(Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42, 0.3)
    push(Math.cos(a) * 0.26, trunkH + 1.2, Math.sin(a) * 0.26, 0.22)
  }
  for (let k = 0; k < tb; k++) { const a = b0 + k * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
  const trunkVerts = P.length / 3
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1)
    const y0 = trunkH + f * (topY - trunkH - 2.2) + (rnd() - 0.5) * 0.25
    const R = 3.6 * Math.pow(1 - f, 0.85) + 0.55
    const th = 2.0 + (1 - f) * 0.9
    const K = 9 + Math.floor(rnd() * 3) + Math.round((1 - f) * 3)
    const apex = push(0, y0 + th, 0, 0.62 + f * 0.25)
    const under = push(0, y0 + th * 0.12, 0, 0.12)
    const ring = [], mid = []
    const rot = rnd() * 6.28
    for (let j = 0; j < K * 2; j++) {
      const a = rot + (j / (K * 2)) * Math.PI * 2 + (rnd() - 0.5) * 0.12
      const tip = j % 2 === 0
      const rr = tip ? R * (0.9 + rnd() * 0.22) : R * 0.6
      const yy = tip ? y0 - 0.35 - rnd() * 0.35 : y0 + th * 0.22
      ring.push(push(Math.cos(a) * rr, yy, Math.sin(a) * rr, tip ? 0.95 + f * 0.1 : 0.42))
      const mr = rr * 0.52
      mid.push(push(Math.cos(a) * mr, y0 + th * 0.62 - (tip ? 0.1 : -0.05), Math.sin(a) * mr, tip ? 0.78 + f * 0.1 : 0.5))
    }
    const M = K * 2
    for (let j = 0; j < M; j++) {
      const j2 = (j + 1) % M
      I.push(apex, mid[j2], mid[j])
      I.push(mid[j], mid[j2], ring[j2], mid[j], ring[j2], ring[j])
      I.push(under, ring[j], ring[j2])
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3))
  g.setIndex(I)
  g.computeVertexNormals()
  // soften: blend with a rounded "canopy" normal so the silhouette shades like a fluffy volume
  const pos = g.attributes.position, nor = g.attributes.normal
  const v = new THREE.Vector3(), n = new THREE.Vector3()
  for (let i = trunkVerts; i < pos.count; i++) {
    v.set(pos.getX(i), (pos.getY(i) - 5.5) * 0.35, pos.getZ(i)).normalize()
    n.set(nor.getX(i), nor.getY(i), nor.getZ(i)).multiplyScalar(0.45).addScaledVector(v, 0.55)
    n.y += 0.25
    n.normalize()
    nor.setXYZ(i, n.x, n.y, n.z)
  }
  return g
}

function canopyGeometry(rnd, clusters, cards, spread = 1) {
  const P = [], U = [], N = [], C = [], I = []
  const center = new THREE.Vector3()
  for (const cl of clusters) center.add(cl.c)
  center.multiplyScalar(1 / clusters.length)
  const q = new THREE.Quaternion(), e = new THREE.Euler(), d = new THREE.Vector3(), up = new THREE.Vector3(0, 0, 1)
  const corners = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]
  const cv = new THREE.Vector3(), nv = new THREE.Vector3()
  for (const cl of clusters) {
    for (let k = 0; k < cards; k++) {
      // point on/in the cluster sphere, biased to the surface
      d.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize()
      const rr = cl.r * (0.55 + Math.pow(rnd(), 0.5) * 0.5)
      const p = cl.c.clone().addScaledVector(d, rr * spread)
      const size = cl.r * (0.95 + rnd() * 0.55)
      q.setFromUnitVectors(up, d)
      e.set(0, 0, rnd() * Math.PI * 2)
      q.multiply(new THREE.Quaternion().setFromEuler(e))
      // AO: darker toward the bottom/inside of the whole canopy
      const toC = p.clone().sub(center)
      const ao = THREE.MathUtils.clamp(0.42 + (toC.y / (cl.r * 2.2)) * 0.45 + (toC.length() / (cl.r * 2.4)) * 0.3, 0.25, 1.1)
      nv.copy(p).sub(cl.c).normalize().multiplyScalar(0.6).add(toC.normalize().multiplyScalar(0.4)).normalize()
      const base = P.length / 3
      for (const [cx, cy] of corners) {
        cv.set(cx * size, cy * size, 0).applyQuaternion(q).add(p)
        P.push(cv.x, cv.y, cv.z)
        U.push(cx + 0.5, cy + 0.5)
        N.push(nv.x, nv.y, nv.z)
        C.push(ao, ao, ao)
      }
      I.push(base, base + 1, base + 2, base, base + 2, base + 3)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3))
  g.setIndex(I)
  return g
}

function broadleafVariant(rnd) {
  const trunkH = 3.4 + rnd() * 1.2
  const clusters = [{ c: new THREE.Vector3(0, trunkH + 2.4, 0), r: 2.5 }]
  const n = 4 + Math.floor(rnd() * 3)
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.6
    const rr = 1.5 + rnd() * 0.9
    clusters.push({ c: new THREE.Vector3(Math.cos(a) * rr, trunkH + 1.3 + rnd() * 2.4, Math.sin(a) * rr), r: 1.6 + rnd() * 0.7 })
  }
  clusters.push({ c: new THREE.Vector3((rnd() - 0.5) * 0.8, trunkH + 4.3, (rnd() - 0.5) * 0.8), r: 1.7 })
  const canopy = canopyGeometry(rnd, clusters, 26)
  // trunk + a couple of branches
  const parts = []
  const tr = new THREE.CylinderGeometry(0.26, 0.46, trunkH + 1.6, 7)
  tr.translate(0, (trunkH + 1.6) / 2, 0)
  parts.push(tr)
  for (let i = 0; i < 3; i++) {
    const br = new THREE.CylinderGeometry(0.1, 0.2, 2.4, 5)
    br.translate(0, 1.2, 0)
    br.rotateZ(0.7 + rnd() * 0.3)
    br.rotateY(rnd() * 6.28)
    br.translate(0, trunkH * (0.7 + rnd() * 0.2), 0)
    parts.push(br)
  }
  return { canopy, trunk: mergeSimple(parts) }
}

function mergeSimple(geos) {
  let total = 0, itotal = 0
  for (const g of geos) { total += g.attributes.position.count; itotal += g.index ? g.index.count : g.attributes.position.count }
  const P = new Float32Array(total * 3), N = new Float32Array(total * 3), I = []
  let off = 0
  for (const g of geos) {
    P.set(g.attributes.position.array, off * 3)
    N.set(g.attributes.normal.array, off * 3)
    if (g.index) for (let i = 0; i < g.index.count; i++) I.push(g.index.getX(i) + off)
    off += g.attributes.position.count
    g.dispose()
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(P, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(N, 3))
  out.setIndex(I)
  return out
}

const SWAY_PARS = /* glsl */ `
uniform float uTime;
uniform float uSway;
`
const SWAY_MAIN = /* glsl */ `
#include <begin_vertex>
#ifdef USE_INSTANCING
float swPh = instanceMatrix[3][0] * 0.13 + instanceMatrix[3][2] * 0.07;
float swH = max(0.0, transformed.y - 1.5);
float swK = swH * swH * 0.0016 * uSway;
transformed.x += (sin(uTime * 1.25 + swPh) * 0.8 + sin(uTime * 2.9 + swPh * 2.3) * 0.25) * swK;
transformed.z += (cos(uTime * 1.05 + swPh * 1.4) * 0.6) * swK;
#endif
`

function swayMaterial(mat, timeU, sway, foliage) {
  const swU = { value: sway }
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = timeU
    sh.uniforms.uSway = swU
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + SWAY_PARS)
      .replace('#include <begin_vertex>', SWAY_MAIN)
    if (foliage) {
      noFlipNormals(sh)
      // gentle sun-through-leaves translucency on the lit rim
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <opaque_fragment>',
        'outgoingLight += diffuseColor.rgb * 0.12;\n#include <opaque_fragment>'
      )
    }
  }
  mat.customProgramCacheKey = () => 'mofu-sway-' + (foliage ? 1 : 0)
  return mat
}

export class Forest {
  // trees: [{x, z, s, pine}]
  constructor(parent, b, trees, rnd, timeU) {
    this.parent = parent
    this.objs = []
    this.leafTex = leafTexture()
    const pineVars = [pineGeometry(rnd, 7), pineGeometry(rnd, 8), pineGeometry(rnd, 9)]
    const leafVars = [broadleafVariant(rnd), broadleafVariant(rnd), broadleafVariant(rnd)]
    const pineMat = swayMaterial(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), timeU, 1, true)
    const leafMat = swayMaterial(new THREE.MeshLambertMaterial({ vertexColors: true, map: this.leafTex, alphaTest: 0.45, side: THREE.DoubleSide }), timeU, 1, true)
    const barkMat = new THREE.MeshLambertMaterial({ color: b.bark ?? 0x4a3526 })
    this.mats = [pineMat, leafMat, barkMat]
    this.geos = [...pineVars, ...leafVars.map((v) => v.canopy), ...leafVars.map((v) => v.trunk)]
    const buckets = { pine: [[], [], []], leaf: [[], [], []] }
    for (const t of trees) {
      const vi = Math.floor(rnd() * 3)
      ;(t.pine ? buckets.pine : buckets.leaf)[vi].push(t)
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), col = new THREE.Color()
    const place = (geo, mat, list, colorFn, scaleMul, shadow = true) => {
      if (!list.length) return null
      const im = new THREE.InstancedMesh(geo, mat, list.length)
      list.forEach((t, i) => {
        e.set((rnd() - 0.5) * 0.05, rnd() * 6.28, (rnd() - 0.5) * 0.05)
        q.setFromEuler(e)
        const s = t.s * scaleMul
        m4.compose(pv.set(t.x, 0, t.z), q, sv.set(s * (0.9 + rnd() * 0.2), s * (0.88 + rnd() * 0.3), s * (0.9 + rnd() * 0.2)))
        im.setMatrixAt(i, m4)
        if (colorFn) im.setColorAt(i, colorFn(t, col))
      })
      im.castShadow = shadow
      im.receiveShadow = true
      parent.add(im)
      this.objs.push(im)
      return im
    }
    for (let vi = 0; vi < 3; vi++) {
      place(pineVars[vi], pineMat, buckets.pine[vi], (t, c) => c.setHex(b.pine[Math.floor(rnd() * b.pine.length)]).offsetHSL((rnd() - 0.5) * 0.02, 0, (rnd() - 0.5) * 0.04).multiplyScalar(1.5), 1.0)
      const lv = buckets.leaf[vi]
      place(leafVars[vi].canopy, leafMat, lv, (t, c) => c.setHex(b.foliage[Math.floor(rnd() * b.foliage.length)]).offsetHSL((rnd() - 0.5) * 0.03, 0, (rnd() - 0.4) * 0.06).multiplyScalar(1.35), 0.95)
    }
    // trunks must use the same matrices as canopies: rebuild with identical seeds by copying matrices
    for (const im of this.objs.slice()) {
      if (im.material !== leafMat) continue
      const vi = leafVars.findIndex((v) => v.canopy === im.geometry)
      const tr = new THREE.InstancedMesh(leafVars[vi].trunk, barkMat, im.count)
      for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, m4); tr.setMatrixAt(i, m4) }
      tr.castShadow = true
      tr.receiveShadow = true
      parent.add(tr)
      this.objs.push(tr)
    }
  }
  dispose() {
    for (const o of this.objs) this.parent.remove(o)
    for (const g of this.geos) g.dispose()
    for (const m of this.mats) m.dispose()
    this.leafTex.dispose()
  }
}

// Leafy bushes scattered at the meadow edges & around rocks
export function buildBushes(parent, b, spots, rnd, timeU, leafTex) {
  const clusters = [
    { c: new THREE.Vector3(0, 0.9, 0), r: 1.25 },
    { c: new THREE.Vector3(0.9, 0.7, 0.3), r: 0.95 },
    { c: new THREE.Vector3(-0.8, 0.65, -0.2), r: 0.9 },
    { c: new THREE.Vector3(0.1, 0.6, 0.9), r: 0.85 },
  ]
  const geo = canopyGeometry(rnd, clusters, 20)
  const mat = swayMaterial(new THREE.MeshLambertMaterial({ vertexColors: true, map: leafTex, alphaTest: 0.45, side: THREE.DoubleSide }), timeU, 6, true)
  const im = new THREE.InstancedMesh(geo, mat, spots.length)
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), col = new THREE.Color()
  spots.forEach((sp, i) => {
    e.set(0, rnd() * 6.28, 0)
    q.setFromEuler(e)
    m4.compose(pv.set(sp.x, -0.15, sp.z), q, sv.setScalar(sp.s))
    im.setMatrixAt(i, m4)
    im.setColorAt(i, col.setHex(b.foliage[Math.floor(rnd() * b.foliage.length)]).offsetHSL(0, 0, (rnd() - 0.3) * 0.06).multiplyScalar(1.3))
  })
  im.castShadow = true
  im.receiveShadow = true
  parent.add(im)
  return { mesh: im, dispose() { parent.remove(im); geo.dispose(); mat.dispose() } }
}

export function pineSilhouetteGeometry(rnd) {
  return pineGeometry(rnd, 6)
}
