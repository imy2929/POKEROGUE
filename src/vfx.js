// Combined maneki-vfx + iamtechartist/spell-vfx-pack (MIT) inspired Three.js WebGL GLSL Tactic Movie VFX engine.
// Features 14 staged multi-layer archetypes:
//   spiritBlades, arcaneMissiles, rockSpikes, fireball, lightningStrike (24Hz chain),
//   iceShards (spreading frost), meteorCrash, runePillar, fireFissure, energyBeam,
//   vortexPortal, toonSlash, toxicBloom, holyBloom
// Plus dynamic PointLight battlefield illumination, starburst lens glows, ribbons, and floor marks.
import * as THREE from 'three'

const NOISE_GLSL = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i + vec2(0.0, 0.0)), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p *= 2.03;
    a *= 0.5;
  }
  return v;
}
`

const STD_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewPos;
varying vec3 vLocalPos;
void main() {
  vUv = uv;
  vLocalPos = position;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vViewPos = -mvPos.xyz;
  vNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mvPos;
}
`

// 1. Self-drawing rotating arcane Rune Circle
const RUNE_FRAG = /* glsl */ `
uniform float uTime;
uniform float uProgress;
uniform vec3 uColor;
uniform vec3 uColor2;
uniform float uAlpha;
varying vec2 vUv;
${NOISE_GLSL}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float ang = atan(p.y, p.x);

  float drawMask = smoothstep(0.0, 0.25, uProgress);
  float sweep = smoothstep(-3.14159, -3.14159 + 6.6 * min(1.0, uProgress * 3.6), ang);

  float outerRing = smoothstep(0.045, 0.01, abs(r - 0.90));
  float midRing   = smoothstep(0.035, 0.008, abs(r - 0.66));
  float innerRing = smoothstep(0.03, 0.008, abs(r - 0.36));

  float rot1 = ang + uTime * 1.6;
  float rot2 = ang - uTime * 2.3;
  float glyphs = step(0.55, sin(rot1 * 12.0)) * smoothstep(0.08, 0.02, abs(r - 0.78));
  float hex = smoothstep(0.035, 0.008, abs(r - (0.50 + 0.09 * cos(rot2 * 6.0))));
  float spokes = pow(max(0.0, cos(rot1 * 6.0)), 14.0) * smoothstep(0.9, 0.36, r) * smoothstep(0.28, 0.4, r);

  float n = fbm(p * 4.0 + vec2(uTime * 0.8, -uTime * 0.6));
  float fill = smoothstep(0.95, 0.0, r) * (0.22 + 0.35 * n);
  float lines = clamp(outerRing + midRing + innerRing + glyphs * 0.9 + hex * 0.95 + spokes * 0.8, 0.0, 1.5);

  float fadeOut = smoothstep(1.0, 0.72, uProgress);
  float alpha = (lines * sweep + fill * drawMask) * fadeOut * uAlpha;
  vec3 col = mix(uColor, uColor2, smoothstep(0.2, 0.9, r));
  col = mix(col, vec3(1.0), clamp(lines * 0.55, 0.0, 0.85));
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
}
`

// 2. Swirling Anime Energy / Light / Flame Pillar (scrolling FBM + Fresnel rim + crisp toon erosion)
const PILLAR_FRAG = /* glsl */ `
uniform float uTime;
uniform float uProgress;
uniform vec3 uColor;
uniform vec3 uColor2;
uniform float uAlpha;
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewPos;
${NOISE_GLSL}
void main() {
  vec2 uv = vUv;
  float n1 = fbm(vec2(uv.x * 6.0 + uTime * 1.4, uv.y * 2.5 - uTime * 4.5));
  float n2 = fbm(vec2(uv.x * 11.0 - uTime * 2.0, uv.y * 4.5 - uTime * 6.8));
  float streaks = smoothstep(0.24, 0.76, n1 * 0.65 + n2 * 0.45);

  float vFade = smoothstep(0.0, 0.14, uv.y) * smoothstep(1.0, 0.22, uv.y);
  float erode = smoothstep(0.0, 0.15, uProgress) * smoothstep(1.0, 0.55, uProgress);

  vec3 N = normalize(vNormal);
  vec3 V = normalize(vViewPos);
  float fresnel = pow(max(0.0, 1.0 - abs(dot(N, V))), 1.6);

  float energy = (streaks * 0.85 + fresnel * 0.65) * vFade;
  float mask = smoothstep(0.16 + (1.0 - erode) * 0.55, 0.46 + (1.0 - erode) * 0.35, energy);
  if (mask < 0.01) discard;

  vec3 col = mix(uColor, uColor2, smoothstep(0.15, 0.85, uv.y)) * 1.25;
  float hot = smoothstep(0.56, 0.90, energy);
  col = mix(col, vec3(2.1, 1.95, 1.65), hot * 0.88);
  gl_FragColor = vec4(col, mask * uAlpha * erode);
}
`

// 3. Swirling Gravity / Curse / Poison Vortex Portal
const VORTEX_FRAG = /* glsl */ `
uniform float uTime;
uniform float uProgress;
uniform vec3 uColor;
uniform vec3 uColor2;
uniform float uAlpha;
varying vec2 vUv;
${NOISE_GLSL}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float ang = atan(p.y, p.x);
  float spiral = ang + 5.5 * (1.0 - r) - uTime * 5.2;
  float n = fbm(vec2(cos(spiral) * 2.4, sin(spiral) * 2.4) + vec2(r * 4.0 - uTime * 2.4));
  float arms = smoothstep(0.25, 0.82, 0.5 + 0.5 * sin(spiral * 3.0 + n * 4.0));
  float rim = smoothstep(0.08, 0.01, abs(r - 0.84));
  float edge = smoothstep(1.0, 0.62, r) * smoothstep(0.02, 0.18, r);
  float fade = smoothstep(0.0, 0.15, uProgress) * smoothstep(1.0, 0.68, uProgress);

  float intensity = (arms * edge + rim * 1.1) * fade;
  vec3 col = mix(uColor2, uColor, clamp(arms + rim * 0.4, 0.0, 1.0));
  col = mix(col, vec3(1.0), smoothstep(0.75, 1.0, intensity) * 0.65);
  gl_FragColor = vec4(col, clamp(intensity * uAlpha, 0.0, 1.0));
}
`

// 4. High-Contrast Anime Toon Crescent Slash / Shockwave Arc
const SLASH_FRAG = /* glsl */ `
uniform float uTime;
uniform float uProgress;
uniform vec3 uColor;
uniform vec3 uColor2;
uniform float uAlpha;
varying vec2 vUv;
${NOISE_GLSL}
void main() {
  float head = clamp(uProgress * 1.55, 0.0, 1.25);
  float tail = clamp((uProgress - 0.18) * 1.45, 0.0, 1.15);
  float arcMask = smoothstep(tail, tail + 0.18, vUv.x) * smoothstep(head + 0.08, head - 0.08, vUv.x);

  float taper = sin(vUv.x * 3.14159);
  float distC = abs(vUv.y - 0.5) * 2.0;
  float n = vnoise(vec2(vUv.x * 14.0 - uTime * 9.0, vUv.y * 5.0));
  float edge = smoothstep(taper * 0.95, taper * 0.25, distC + (n - 0.5) * 0.28);

  float alpha = arcMask * edge * smoothstep(1.0, 0.65, uProgress) * uAlpha;
  if (alpha < 0.02) discard;

  float core = smoothstep(0.45, 0.05, distC) * taper;
  vec3 col = mix(uColor, uColor2, vUv.y);
  col = mix(col, vec3(1.0), clamp(core * 0.95, 0.0, 1.0));
  gl_FragColor = vec4(col, alpha);
}
`

// 5. Anime Fire Fissure / Charged Energy Beam Ribbon
const BEAM_FRAG = /* glsl */ `
uniform float uTime;
uniform float uProgress;
uniform vec3 uColor;
uniform vec3 uColor2;
uniform float uAlpha;
varying vec2 vUv;
${NOISE_GLSL}
void main() {
  float reach = smoothstep(0.0, 0.26, uProgress);
  float lenMask = smoothstep(reach + 0.05, max(0.0, reach - 0.14), vUv.y) * smoothstep(0.0, 0.08, vUv.y);
  float d = abs(vUv.x - 0.5) * 2.0;
  float n = fbm(vec2(vUv.x * 5.0, vUv.y * 6.0 - uTime * 8.5));
  float flame = smoothstep(1.0, 0.18, d + (n - 0.45) * 0.55);
  float core = smoothstep(0.42, 0.0, d);
  float fade = smoothstep(1.0, 0.58, uProgress);

  float alpha = lenMask * flame * fade * uAlpha;
  if (alpha < 0.02) discard;

  vec3 col = mix(uColor, uColor2, clamp(n + d * 0.35, 0.0, 1.0));
  col = mix(col, vec3(1.0, 0.99, 0.92), core * 0.85);
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
}
`

// 6. Spirit Blade Shader (from spell-vfx-pack: glowing Fresnel edges + blazing center spine + hilt-to-tip reveal & grain burst)
const BLADE_FRAG = /* glsl */ `
uniform float uTime;
uniform float uProgress;
uniform vec3 uColor;
uniform vec3 uColor2;
uniform float uAlpha;
varying vec3 vNormal;
varying vec3 vViewPos;
varying vec3 vLocalPos;
${NOISE_GLSL}
void main() {
  // vLocalPos.y is 0 at tip, -1.5 at pommel
  float along = clamp(-vLocalPos.y / 1.5, 0.0, 1.0);
  vec3 N = normalize(vNormal);
  vec3 V = normalize(vViewPos);
  float rim = pow(max(0.0, 1.0 - abs(dot(N, V))), 1.5);
  float sx = vLocalPos.x / 0.032;
  float spine = exp(-sx * sx) * (1.0 - smoothstep(0.72, 0.78, along));
  float n = fbm(vec2(vLocalPos.x * 6.0, vLocalPos.y * 2.2 + uTime * 2.5));

  // Self-drawing reveal from hilt -> tip, then crystalline dissolve at end
  float appear = clamp(uProgress * 4.5, 0.0, 1.0);
  float vanish = smoothstep(0.78, 1.0, uProgress);
  float revealEdge = 1.05 - appear * 1.2;
  float shown = smoothstep(revealEdge, revealEdge + 0.08, along);
  float grain = n * 0.7 + along * 0.3;
  float left = smoothstep(vanish * 1.25 - 0.1, vanish * 1.25 + 0.02, grain);
  float dissolveHot = smoothstep(vanish * 1.25 - 0.1, vanish * 1.25 + 0.02, grain)
                    * (1.0 - smoothstep(vanish * 1.25 + 0.02, vanish * 1.25 + 0.14, grain)) * step(0.01, vanish);

  vec3 col = uColor * (0.45 + rim * 1.35 + n * 0.4) + uColor2 * (spine * 1.15);
  col += vec3(1.0) * (dissolveHot * 1.6 + spine * 0.5);
  float alpha = shown * left * uAlpha;
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
}
`

// 7. Starburst Lens Glow (from spell-vfx-pack: hot core + soft halo + rotating sharp rays)
const GLOW_FRAG = /* glsl */ `
uniform float uTime;
uniform float uProgress;
uniform vec3 uColor;
uniform vec3 uColor2;
uniform float uAlpha;
varying vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float ang = atan(p.y, p.x) + uTime * 2.4;
  float core = exp(-r * r * 14.0);
  float halo = exp(-r * r * 3.4) * 0.55;
  float rays = pow(max(0.0, cos(ang * 3.0)), 14.0) * exp(-r * 2.8) * 0.85;
  float v = (core + halo + rays) * uAlpha;
  vec3 col = mix(uColor, uColor2, clamp(core + rays * 0.5, 0.0, 1.0));
  col = mix(col, vec3(1.0), clamp(core * 0.9, 0.0, 1.0));
  gl_FragColor = vec4(col, clamp(v, 0.0, 1.0));
}
`

// 8. Floor Mark Shader (from spell-vfx-pack: spreading frost / molten scorch crater with glowing cracks)
const MARK_FRAG = /* glsl */ `
uniform float uTime;
uniform float uProgress;
uniform vec3 uColor;
uniform vec3 uColor2;
uniform float uAlpha;
varying vec2 vUv;
${NOISE_GLSL}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float ang = atan(p.y, p.x);
  float n = fbm(p * 4.5 + vec2(1.7, 3.1));
  float spread = smoothstep(0.0, 0.25, uProgress);
  float radMask = smoothstep(spread + 0.06, max(0.0, spread - 0.18), r + (n - 0.5) * 0.25);
  float cracks = pow(max(0.0, abs(sin(ang * 5.0 + n * 5.5))), 10.0) * smoothstep(0.95, 0.15, r);
  float rim = smoothstep(0.12, 0.01, abs(r - spread * 0.86));
  float cool = smoothstep(1.0, 0.55, uProgress);

  vec3 col = mix(uColor2, uColor, clamp(cracks * 1.4 + rim * 0.8, 0.0, 1.0));
  col = mix(col, vec3(1.0), clamp(cracks * cool * 0.65, 0.0, 0.85));
  float alpha = radMask * (0.45 + cracks * 0.65 + rim * 0.4) * smoothstep(1.0, 0.72, uProgress) * uAlpha;
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
}
`

function makeShaderMat(frag, colorHex, color2Hex, alpha = 1.0, additive = true, side = THREE.DoubleSide) {
  return new THREE.ShaderMaterial({
    vertexShader: STD_VERT,
    fragmentShader: frag,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uColor2: { value: new THREE.Color(color2Hex) },
      uAlpha: { value: alpha },
    },
    transparent: true,
    depthWrite: false,
    side,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  })
}

function brighten(hex, shift = 0.35) {
  const c = new THREE.Color(hex)
  c.lerp(new THREE.Color(0xffffff), shift)
  return c.getHex()
}

function shiftHue(hex, hShift = 0.08) {
  const c = new THREE.Color(hex)
  const hsl = { h: 0, s: 0, l: 0 }
  c.getHSL(hsl)
  c.setHSL((hsl.h + hShift + 1) % 1, Math.min(1, hsl.s * 1.1), Math.min(0.75, hsl.l + 0.08))
  return c.getHex()
}

function detHash(a, b) {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123
  return x - Math.floor(x)
}

// Build Spirit Blade 4-sided faceted sword geometry (tip at origin, hilt down -Y — adapted from spell-vfx-pack MIT)
function buildSwordGeo() {
  const w = 0.14, th = 0.045, tip = 0.32, blade = 1.24
  const R = [[w, 0], [0, th], [-w, 0], [0, -th]]
  const pos = []
  for (let j = 0; j < 4; j++) {
    const [x0, z0] = R[j], [x1, z1] = R[(j + 1) % 4]
    pos.push(0, 0, 0, x1, -tip, z1, x0, -tip, z0)
    pos.push(
      x0, -tip, z0, x1, -tip, z1, x1 * 0.78, -blade, z1,
      x0, -tip, z0, x1 * 0.78, -blade, z1, x0 * 0.78, -blade, z0
    )
  }
  // Cross-guard diamond
  const gw = 0.42, gy = -blade - 0.04, gh = 0.07
  pos.push(
    -gw, gy, 0, gw, gy, 0, 0, gy + gh, th * 1.6,
    -gw, gy, 0, 0, gy - gh, th * 1.6, gw, gy, 0,
    -gw, gy, 0, 0, gy + gh, -th * 1.6, gw, gy, 0,
    -gw, gy, 0, gw, gy, 0, 0, gy - gh, -th * 1.6
  )
  // Hilt spike
  pos.push(
    -0.04, gy, 0, 0.04, gy, 0, 0, gy - 0.32, 0,
    0, gy, -0.04, 0, gy, 0.04, 0, gy - 0.32, 0
  )
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.computeVertexNormals()
  return geo
}

// Build a jagged 3D basalt rock spike geometry (faceted asymmetric pyramid — inspired by spell-vfx-pack Rock Spikes)
function buildBasaltSpikeGeo(r = 1.0, h = 4.0) {
  const geo = new THREE.ConeGeometry(r, h, 5, 2)
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    const k = (y + h * 0.5) / h
    if (k > 0.08 && k < 0.96) {
      const ang = Math.atan2(p.getZ(i), p.getX(i))
      const wobble = 0.8 + 0.38 * detHash(i, 7)
      p.setX(i, p.getX(i) * wobble + Math.cos(ang * 2) * r * 0.14)
      p.setZ(i, p.getZ(i) * wobble + Math.sin(ang * 3) * r * 0.14)
    }
  }
  geo.translate(0, h * 0.5, 0)
  geo.computeVertexNormals()
  return geo
}

// Dynamic Ribbon Strip Mesh (rebuilt smoothly each frame for Spirit Blades, Arcane Missiles, 24Hz Chain Lightning!)
function createDynamicRibbon(segs, colorHex, coreHex, additive = true) {
  const verts = new Float32Array((segs + 1) * 2 * 3)
  const uvs = new Float32Array((segs + 1) * 2 * 2)
  const idx = []
  for (let i = 0; i <= segs; i++) {
    const u = i / segs
    uvs[i * 4 + 0] = u; uvs[i * 4 + 1] = 0
    uvs[i * 4 + 2] = u; uvs[i * 4 + 3] = 1
    if (i < segs) {
      const k = i * 2
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3).setUsage(THREE.DynamicDrawUsage))
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geo.setIndex(idx)
  const mat = new THREE.ShaderMaterial({
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uCore;
      uniform float uAlpha;
      varying vec2 vUv;
      void main() {
        float d = abs(vUv.y - 0.5) * 2.0;
        float core = exp(-d * d * 10.0);
        float halo = pow(max(0.0, 1.0 - d), 1.8);
        float tip = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.12, vUv.x);
        vec3 col = mix(uColor, uCore, clamp(core * 1.15, 0.0, 1.0));
        gl_FragColor = vec4(col, (halo * 0.85 + core * 0.9) * tip * uAlpha);
      }
    `,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uCore: { value: new THREE.Color(coreHex) },
      uAlpha: { value: 1.0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 8

  // Update ribbon vertex positions from an array of Vector3 points
  const tangent = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
  const updatePts = (pts, widthFn, alpha = 1.0) => {
    mat.uniforms.uAlpha.value = alpha
    const posAttr = geo.attributes.position
    const arr = posAttr.array
    const n = Math.min(segs + 1, pts.length)
    for (let i = 0; i < n; i++) {
      const prev = pts[Math.max(0, i - 1)]
      const next = pts[Math.min(n - 1, i + 1)]
      tangent.subVectors(next, prev)
      if (tangent.lengthSq() < 1e-6) tangent.set(0, 0, 1)
      else tangent.normalize()
      side.crossVectors(tangent, up)
      if (side.lengthSq() < 1e-4) side.set(1, 0, 0)
      else side.normalize()
      const k = i / Math.max(1, n - 1)
      const w = typeof widthFn === 'function' ? widthFn(k) : widthFn
      const p = pts[i]
      const b = i * 6
      arr[b + 0] = p.x - side.x * w; arr[b + 1] = p.y - side.y * w; arr[b + 2] = p.z - side.z * w
      arr[b + 3] = p.x + side.x * w; arr[b + 4] = p.y + side.y * w; arr[b + 5] = p.z + side.z * w
    }
    posAttr.needsUpdate = true
  }
  return { mesh, geo, mat, updatePts }
}

// Build a curved crescent arc strip geometry for anime slashes
function buildSlashGeo(radius = 8, width = 2.6, arc = Math.PI * 1.25, segs = 28) {
  const pos = []
  const uvs = []
  const idx = []
  const start = -arc * 0.5
  for (let i = 0; i <= segs; i++) {
    const u = i / segs
    const a = start + u * arc
    const ca = Math.cos(a), sa = Math.sin(a)
    const rIn = Math.max(0.5, radius - width * 0.5)
    const rOut = radius + width * 0.5
    pos.push(sa * rIn, 0, ca * rIn)
    uvs.push(u, 0)
    pos.push(sa * rOut, 0, ca * rOut)
    uvs.push(u, 1)
    if (i < segs) {
      const k = i * 2
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

// Generate jagged polyline points between A and B deterministically for a given frame seed (24Hz Chain Lightning!)
function buildJaggedPoints(a, b, segs, frameSeed, salt, jitterAmt) {
  const pts = []
  const dir = new THREE.Vector3().subVectors(b, a)
  const len = dir.length() || 1
  const up = new THREE.Vector3(0, 1, 0)
  const side = new THREE.Vector3().crossVectors(dir, up)
  if (side.lengthSq() < 1e-4) side.set(1, 0, 0)
  else side.normalize()
  const perp = new THREE.Vector3().crossVectors(side, dir).normalize()
  for (let i = 0; i <= segs; i++) {
    const t = i / segs
    const p = new THREE.Vector3().lerpVectors(a, b, t)
    if (i > 0 && i < segs) {
      const env = Math.sin(t * Math.PI)
      const j1 = (detHash(frameSeed * 13 + i, salt) - 0.5) * 2 * jitterAmt * env * Math.min(1.6, len * 0.08)
      const j2 = (detHash(frameSeed * 29 + i, salt + 71) - 0.5) * 2 * jitterAmt * 0.65 * env * Math.min(1.6, len * 0.08)
      p.addScaledVector(side, j1).addScaledVector(perp, j2)
      p.y = Math.max(0.25, p.y)
    }
    pts.push(p)
  }
  return pts
}

export class ManekiVfx {
  constructor(parentGroup, glowTex = null, puffTex = null) {
    this.parent = parentGroup
    this.glowTex = glowTex
    this.puffTex = puffTex
    this.active = []
    this.clock = 0
    // Shared reusable dynamic PointLight illuminating the battlefield with the active spell's glow!
    this.dynLight = new THREE.PointLight(0xffffff, 0, 75, 1.5)
    this.dynLight.position.set(0, 8, 0)
    parentGroup.add(this.dynLight)
    this.lightPower = 0
    this.lightPos = new THREE.Vector3(0, 8, 0)
    this.lightColor = new THREE.Color(0xffffff)
    // Shared sword & basalt geometries
    this._swordGeo = buildSwordGeo()
    this._spikeGeo = buildBasaltSpikeGeo(1.0, 4.2)
  }

  // Spawn a complete staged Tactic Movie sequence!
  // opts: { x, z, cx, cz, face, range, color, targets: [{x,z}], isSuper, scale }
  spawn(kind, opts = {}) {
    const x = opts.x ?? 0
    const z = opts.z ?? 0
    const cx = opts.cx ?? x
    const cz = opts.cz ?? z
    const face = opts.face ?? Math.PI
    const color = opts.color ?? '#f2b134'
    const color2 = opts.color2 ?? shiftHue(color, 0.09)
    const range = opts.range || { shape: 'circle', r: 22 }
    const isSuper = !!opts.isSuper
    const scale = opts.scale ?? 1
    const isCircRange = range.shape === 'circle' || range.shape === 'frontCircle' || range.shape === 'wide' || range.shape === 'self'
    const exactCircR = isCircRange ? (range.r || 18) : null
    const baseR = exactCircR || Math.max(5, Math.min(34, (range.r || (range.w ? range.w * 0.6 : 18)) * 0.65 * scale))
    const dur = isSuper ? 1.85 : 1.48
    const aheadX = Math.sin(face), aheadZ = Math.cos(face)
    const sideX = Math.cos(face), sideZ = -Math.sin(face)

    const root = new THREE.Group()
    this.parent.add(root)

    const mats = []
    const geos = []
    const trackers = [] // { obj, update(p, dt) }

    const track = (mesh, updateFn, ownGeo = true, ownMat = true) => {
      if (ownGeo && mesh.geometry) geos.push(mesh.geometry)
      if (ownMat && mesh.material) mats.push(mesh.material)
      if (updateFn) trackers.push({ obj: mesh, update: updateFn })
      return mesh
    }

    // Trigger dynamic battlefield PointLight pulse
    this.lightColor.set(color)
    this.lightPos.set(cx, 6.5 * scale, cz)
    this.lightPower = Math.max(this.lightPower, isSuper ? 55 : 38)

    // Helper: add ground Rune Circle at (gx, gz)
    const addRune = (gx, gz, r, c1 = color, c2 = color2, y = 0.24, spin = 0.9) => {
      const geo = new THREE.PlaneGeometry(r * 2, r * 2)
      const mat = makeShaderMat(RUNE_FRAG, c1, c2, 0.95, true)
      const m = new THREE.Mesh(geo, mat)
      m.rotation.x = -Math.PI / 2
      m.position.set(gx, y, gz)
      root.add(m)
      return track(m, (p, dt) => {
        m.rotation.z += dt * spin
        const s = 0.45 + 0.62 * Math.min(1, p * 4.2) + p * 0.08
        m.scale.setScalar(s)
        mat.uniforms.uProgress.value = p
      })
    }

    // Helper: add Floor Mark (molten crater / spreading frost / fissure scorch)
    const addFloorMark = (gx, gz, r, c1 = color, c2 = '#221008', delay = 0.2, y = 0.22) => {
      const geo = new THREE.PlaneGeometry(r * 2, r * 2)
      const mat = makeShaderMat(MARK_FRAG, c1, c2, 0.9, true)
      const m = new THREE.Mesh(geo, mat)
      m.rotation.x = -Math.PI / 2
      m.position.set(gx, y, gz)
      root.add(m)
      return track(m, (p) => {
        const lp = Math.max(0, Math.min(1, (p - delay) / Math.max(0.15, 1 - delay)))
        m.visible = lp > 0
        mat.uniforms.uProgress.value = lp
      })
    }

    // Helper: add Starburst Lens Glow (billboard-like crossed planes!)
    const addLensGlow = (gx, gy, gz, sz, c1 = color, delay = 0.1, lifeFrac = 0.35) => {
      const g = new THREE.Group()
      g.position.set(gx, gy, gz)
      const geo = new THREE.PlaneGeometry(sz, sz)
      const mat = makeShaderMat(GLOW_FRAG, c1, '#ffffff', 1.0, true)
      const m1 = new THREE.Mesh(geo, mat)
      const m2 = new THREE.Mesh(geo, mat)
      m2.rotation.y = Math.PI * 0.5
      const m3 = new THREE.Mesh(geo, mat)
      m3.rotation.x = Math.PI * 0.5
      g.add(m1, m2, m3)
      root.add(g)
      geos.push(geo); mats.push(mat)
      trackers.push({
        obj: g,
        update: (p, dt) => {
          const lp = (p - delay) / lifeFrac
          g.visible = lp > 0 && lp < 1
          if (!g.visible) return
          const env = Math.sin(lp * Math.PI)
          g.scale.setScalar(0.4 + env * 1.15)
          g.rotation.y += dt * 3.5
          mat.uniforms.uAlpha.value = env
          mat.uniforms.uProgress.value = lp
        },
      })
      return g
    }

    // Helper: add swirling Pillar at (px, pz)
    const addPillar = (px, pz, r, h, c1 = color, c2 = brighten(color, 0.45), delay = 0.14) => {
      const geo = new THREE.CylinderGeometry(r * 0.92, r * 1.08, h, 24, 1, true)
      geo.translate(0, h * 0.5, 0)
      const mat = makeShaderMat(PILLAR_FRAG, c1, c2, 0.95, true)
      const m = new THREE.Mesh(geo, mat)
      m.position.set(px, 0.1, pz)
      root.add(m)
      return track(m, (p, dt) => {
        const lp = Math.max(0, Math.min(1, (p - delay) / Math.max(0.15, 1 - delay)))
        m.visible = lp > 0
        m.rotation.y += dt * 3.4
        const burst = Math.sin(Math.min(1, lp * 2.5) * Math.PI * 0.5)
        m.scale.set(0.35 + burst * 0.75, 0.15 + burst * 1.05, 0.35 + burst * 0.75)
        mat.uniforms.uProgress.value = lp
      })
    }

    // Helper: add expanding ground Shockwave Ring
    const addShockRing = (rx, rz, rMax, c1 = color, delay = 0.18, y = 0.32) => {
      const geo = new THREE.RingGeometry(0.68, 1.0, 36)
      const mat = new THREE.MeshBasicMaterial({ color: c1, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
      const m = new THREE.Mesh(geo, mat)
      m.rotation.x = -Math.PI / 2
      m.position.set(rx, y, rz)
      root.add(m)
      return track(m, (p) => {
        const lp = Math.max(0, Math.min(1, (p - delay) / 0.55))
        m.visible = lp > 0 && lp < 1
        const ease = 1 - Math.pow(1 - lp, 3)
        m.scale.setScalar(Math.max(0.2, rMax * ease))
        mat.opacity = (1 - lp) * 0.95
      })
    }

    // Helper: rising glowing spark particles
    const addSparks = (sx, sz, spread, count, c1 = color, rise = 14) => {
      const geo = new THREE.OctahedronGeometry(0.42 * scale, 0)
      geos.push(geo)
      const mat = new THREE.MeshBasicMaterial({ color: brighten(c1, 0.3), transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
      mats.push(mat)
      for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(geo, mat)
        const ang = (i / count) * Math.PI * 2 + Math.random() * 0.7
        const rad = (0.15 + Math.random() * 0.85) * spread
        const spd = rise * (0.65 + Math.random() * 0.8)
        const swirl = (Math.random() - 0.5) * 3.5
        const phase = Math.random() * 0.25
        root.add(m)
        track(m, (p, dt) => {
          const lp = Math.max(0, Math.min(1, (p - phase) / (1 - phase)))
          m.visible = lp > 0 && lp < 0.98
          const a2 = ang + lp * swirl
          m.position.set(sx + Math.cos(a2) * rad * (1 + lp * 0.35), 0.4 + lp * spd, sz + Math.sin(a2) * rad * (1 + lp * 0.35))
          m.rotation.x += dt * 7; m.rotation.y += dt * 9
          m.scale.setScalar((1 - lp) * (isSuper ? 1.45 : 1.0))
        }, false, false)
      }
    }

    // ---- 14 Archetype Choreographies ----
    if (kind === 'spiritBlades') {
      // spell-vfx-pack signature: 9 Swords of Light wake in a glowing fan arc above caster,
      // launch outside-in with ribbon trails, embed quivering in targets/ground, then burst into light!
      const N = 9
      const ORDER = [0, 8, 1, 7, 2, 6, 3, 5, 4]
      const UP = new THREE.Vector3(0, 1, 0)
      const bladeCol = color
      const bladeCol2 = brighten(color, 0.55)
      addRune(x, z, 7.0 * scale, bladeCol, bladeCol2, 0.24, 1.8)
      addFloorMark(cx, cz, baseR * 0.95, bladeCol, '#0a3326', 0.42)

      const tgts = (opts.targets && opts.targets.length) ? opts.targets : [{ x: cx, z: cz }]
      const fanCenter = new THREE.Vector3(x - aheadX * 1.5 * scale, 7.2 * scale, z - aheadZ * 1.5 * scale)

      for (let i = 0; i < N; i++) {
        const ph = (-68 + (i * 136) / (N - 1)) * (Math.PI / 180)
        const hang = fanCenter.clone()
          .addScaledVector(new THREE.Vector3(sideX, 0, sideZ), Math.sin(ph) * 8.2 * scale)
          .addScaledVector(new THREE.Vector3(0, 1, 0), Math.cos(ph) * 4.4 * scale)
        const tRef = tgts[i % tgts.length]
        const landAng = (i / N) * Math.PI * 2
        const spreadR = (i < 3 ? 1.2 : 4.2 + (i % 3) * 1.6) * scale
        const land = new THREE.Vector3(
          tRef.x + Math.cos(landAng) * spreadR,
          0.35,
          tRef.z + Math.sin(landAng) * spreadR
        )
        const dir = new THREE.Vector3().subVectors(land, hang).normalize()
        const aimQ = new THREE.Quaternion().setFromUnitVectors(UP, dir)
        const restQ = new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(0, 1, 0))
        const mat = makeShaderMat(BLADE_FRAG, bladeCol, bladeCol2, 1.0, true)
        const sword = new THREE.Mesh(this._swordGeo, mat)
        sword.scale.setScalar(3.4 * scale)
        root.add(sword)
        mats.push(mat)

        const rib = createDynamicRibbon(10, bladeCol, '#ffffff', true)
        root.add(rib.mesh)
        geos.push(rib.geo); mats.push(rib.mat)

        const ord = ORDER.indexOf(i)
        const bornP = 0.02 + i * 0.022
        const launchP = 0.25 + ord * 0.036
        const flightDur = 0.16
        const landP = launchP + flightDur
        const trailPts = Array.from({ length: 11 }, () => hang.clone())
        const posTmp = new THREE.Vector3()

        addShockRing(land.x, land.z, 3.8 * scale, bladeCol2, landP)
        addLensGlow(land.x, 1.0, land.z, 6.5 * scale, bladeCol2, landP, 0.18)

        trackers.push({
          obj: sword,
          update: (p) => {
            if (p < bornP) { sword.visible = false; rib.mesh.visible = false; return }
            sword.visible = true
            const lp = (p - bornP) / Math.max(0.1, 1 - bornP)
            mat.uniforms.uProgress.value = lp
            if (p < launchP) {
              // Wake & swivel to aim at target
              const aimK = Math.max(0, Math.min(1, (p - (bornP + 0.08)) / 0.14))
              sword.position.copy(hang)
              sword.position.y += Math.sin(p * 18 + i) * 0.25 * scale
              sword.quaternion.slerpQuaternions(restQ, aimQ, aimK)
              rib.mesh.visible = false
            } else if (p < landP) {
              // Blazing flight along ribbon trail!
              const fk = (p - launchP) / flightDur
              const ease = fk * fk
              posTmp.lerpVectors(hang, land, ease)
              sword.position.copy(posTmp)
              sword.quaternion.copy(aimQ)
              for (let j = 0; j <= 10; j++) {
                const tk = Math.max(0, fk - j * 0.065)
                trailPts[j].lerpVectors(hang, land, tk * tk)
              }
              rib.mesh.visible = true
              rib.updatePts(trailPts, (k) => (1 - k) * 0.72 * scale, 0.95)
            } else {
              // Embedded & quivering in ground until all blades burst into light!
              const since = p - landP
              const quiver = Math.exp(-since * 18) * Math.sin(since * 90) * 0.12
              sword.position.copy(land)
              sword.quaternion.copy(aimQ)
              sword.rotation.z += quiver
              rib.mesh.visible = since < 0.09
              if (rib.mesh.visible) rib.updatePts(trailPts, (k) => (1 - k) * 0.45 * scale, Math.max(0, 1 - since / 0.09))
            }
          },
        })
      }
      addShockRing(cx, cz, baseR * 1.45, bladeCol, 0.78)
      addSparks(cx, cz, baseR * 0.9, 26, bladeCol2, 18 * scale)
    } else if (kind === 'arcaneMissiles') {
      // spell-vfx-pack signature: 6 orbiting arcane orbs peeling off along wide cubic Bezier arcs with glowing ribbons!
      const N = 6
      const mCol = color
      const mCore = brighten(color, 0.55)
      const tgts = (opts.targets && opts.targets.length) ? opts.targets : [{ x: cx, z: cz }]
      addRune(x, z, 6.2 * scale, mCol, mCore, 0.24, 2.4)
      const orbGeo = new THREE.SphereGeometry(0.85 * scale, 10, 8)
      geos.push(orbGeo)
      const orbMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false })
      mats.push(orbMat)

      for (let i = 0; i < N; i++) {
        const tRef = tgts[i % tgts.length]
        const bornP = 0.02 + i * 0.025
        const launchP = 0.20 + i * 0.06
        const flightDur = 0.26
        const landP = launchP + flightDur
        const p3 = new THREE.Vector3(tRef.x + ((i % 3) - 1) * 1.4 * scale, 1.8 * scale + (i % 2) * 1.0, tRef.z + (detHash(i, 3) - 0.5) * 2.0)
        const sg = i % 2 === 0 ? 1 : -1
        const wide = (6.5 + i * 1.3) * scale

        const orb = new THREE.Mesh(orbGeo, orbMat)
        root.add(orb)
        const rib = createDynamicRibbon(14, mCol, '#ffffff', true)
        root.add(rib.mesh)
        geos.push(rib.geo); mats.push(rib.mat)

        const orbitPos = (pt, out) => {
          const th = (i / N) * Math.PI * 2 + pt * 14.0
          const rr = 3.2 * scale
          return out.set(x + Math.cos(th) * rr, 4.8 * scale + Math.sin(th + i) * 0.8 * scale, z + Math.sin(th) * rr)
        }
        const p0 = orbitPos(launchP, new THREE.Vector3())
        const p1 = p0.clone().add(new THREE.Vector3(sideX * sg * wide * 0.65, 5.5 * scale, sideZ * sg * wide * 0.65))
        const p2 = p3.clone().add(new THREE.Vector3(-aheadX * 5.0 * scale + sideX * sg * wide, 4.2 * scale, -aheadZ * 5.0 * scale + sideZ * sg * wide))

        const evalPos = (pt, out) => {
          if (pt <= launchP) return orbitPos(pt, out)
          const k = Math.pow(Math.min(1, (pt - launchP) / flightDur), 1.45)
          const m = 1 - k
          return out.set(0, 0, 0)
            .addScaledVector(p0, m * m * m)
            .addScaledVector(p1, 3 * m * m * k)
            .addScaledVector(p2, 3 * m * k * k)
            .addScaledVector(p3, k * k * k)
        }

        const trailPts = Array.from({ length: 15 }, () => new THREE.Vector3())
        addShockRing(p3.x, p3.z, 5.5 * scale, mCol, landP)
        addLensGlow(p3.x, p3.y, p3.z, 8.5 * scale, mCore, landP, 0.22)

        trackers.push({
          obj: orb,
          update: (p) => {
            if (p < bornP || p > landP + 0.16) { orb.visible = false; rib.mesh.visible = false; return }
            orb.visible = p <= landP
            if (orb.visible) {
              evalPos(p, orb.position)
              orb.scale.setScalar((p > launchP ? 1.25 : 0.85) * Math.min(1, (p - bornP) * 12))
            }
            for (let j = 0; j <= 14; j++) {
              const tp = Math.min(landP, Math.max(bornP, p - j * 0.015))
              evalPos(tp, trailPts[j])
            }
            const tailFade = p > landP ? Math.max(0, 1 - (p - landP) / 0.16) : 1
            rib.mesh.visible = true
            rib.updatePts(trailPts, (k) => (1 - k) * (p > launchP ? 0.82 : 0.42) * scale, tailFade)
          },
        })
      }
      addSparks(cx, cz, baseR * 0.75, 22, mCore, 15 * scale)
    } else if (kind === 'rockSpikes') {
      // spell-vfx-pack signature: Ground slam crack → 12 basalt spikes racing along fissure → towering crown + flung rubble!
      const len = (range.len || range.r || 28) * 0.85 * scale
      const rockMat = new THREE.MeshStandardMaterial({
        color: 0x52463d, emissive: new THREE.Color(color), emissiveIntensity: 0.48,
        roughness: 0.78, metalness: 0.12, flatShading: true,
      })
      mats.push(rockMat)
      addFloorMark(x, z, 6.5 * scale, color, '#261810', 0.04)
      addFloorMark(cx, cz, baseR * 1.15, color, '#22140c', 0.30)
      addShockRing(x, z, 8.5 * scale, color, 0.06)
      addShockRing(cx, cz, baseR * 1.35, brighten(color, 0.3), 0.34)
      addLensGlow(cx, 2.2 * scale, cz, 12 * scale, color, 0.33, 0.25)

      // Glowing magma crack ribbon racing from caster to impact center
      const crackGeo = new THREE.PlaneGeometry(3.4 * scale, len)
      crackGeo.rotateX(-Math.PI / 2); crackGeo.translate(0, 0.30, len * 0.5)
      const crackMat = makeShaderMat(BEAM_FRAG, color, '#ffe27a', 0.95, true)
      const crack = new THREE.Mesh(crackGeo, crackMat)
      crack.position.set(x, 0.05, z); crack.rotation.y = face
      root.add(crack)
      track(crack, (p) => { crackMat.uniforms.uProgress.value = p })

      // 11 sequential basalt spikes racing forward along the fissure
      const rowCount = 11
      for (let i = 0; i < rowCount; i++) {
        const k = i / (rowCount - 1)
        const dist = (3.0 + (len - 3.5) * k)
        const off = (detHash(i, 11) - 0.5) * 3.8 * scale * (0.4 + 0.6 * k)
        const sx = x + aheadX * dist + sideX * off
        const sz = z + aheadZ * dist + sideZ * off
        const m = new THREE.Mesh(this._spikeGeo, rockMat)
        const sR = (0.7 + 0.95 * k) * scale
        const sH = (0.85 + 1.55 * Math.pow(k, 1.15)) * scale
        m.position.set(sx, -5 * scale, sz)
        m.rotation.set((detHash(i, 13) - 0.5) * 0.38, face + (detHash(i, 14) - 0.5) * 0.8, (detHash(i, 15) - 0.5) * 0.35)
        const delay = 0.08 + k * 0.24
        root.add(m)
        track(m, (p) => {
          const lp = (p - delay) / 0.72
          m.visible = lp > 0 && lp < 1
          if (!m.visible) return
          const pop = Math.min(1, lp * 6.5)
          const sink = lp > 0.7 ? (lp - 0.7) / 0.3 : 0
          const rise = 1 - Math.pow(1 - pop, 3)
          m.position.y = -4.2 * sH + rise * 4.2 * sH - sink * 4.8 * sH
          m.scale.set(sR, sH, sR)
        }, false, false)
      }

      // Towering basalt crown bursting around impact center!
      const crownCount = isSuper ? 11 : 8
      for (let i = 0; i < crownCount; i++) {
        const ang = (i / crownCount) * Math.PI * 2 + 0.25
        const rad = baseR * 0.52
        const m = new THREE.Mesh(this._spikeGeo, rockMat)
        const sR = (1.15 + detHash(i, 21) * 0.55) * scale
        const sH = (1.65 + detHash(i, 22) * 0.95) * scale
        m.position.set(cx + Math.cos(ang) * rad, -6 * scale, cz + Math.sin(ang) * rad)
        m.rotation.z = Math.cos(ang) * 0.42
        m.rotation.x = -Math.sin(ang) * 0.42
        const delay = 0.30 + i * 0.012
        root.add(m)
        track(m, (p) => {
          const lp = (p - delay) / 0.68
          m.visible = lp > 0 && lp < 1
          if (!m.visible) return
          const pop = Math.min(1, lp * 6.0)
          const sink = lp > 0.68 ? (lp - 0.68) / 0.32 : 0
          m.position.y = -4.6 * sH + (1 - Math.pow(1 - pop, 3)) * 4.6 * sH - sink * 5.2 * sH
          m.scale.set(sR, sH, sR)
        }, false, false)
      }

      // Flung tumbling basalt rubble chunks!
      const rubGeo = new THREE.DodecahedronGeometry(0.75 * scale, 0)
      geos.push(rubGeo)
      for (let i = 0; i < 14; i++) {
        const m = new THREE.Mesh(rubGeo, rockMat)
        const ang = (i / 14) * Math.PI * 2 + detHash(i, 31)
        const spd = (8 + detHash(i, 32) * 14) * scale
        const vy0 = (12 + detHash(i, 33) * 12) * scale
        root.add(m)
        track(m, (p, dt) => {
          const lp = (p - 0.32) / 0.62
          m.visible = lp > 0 && lp < 1
          if (!m.visible) return
          m.position.set(cx + Math.cos(ang) * spd * lp, Math.max(0.3, vy0 * lp - 18 * scale * lp * lp), cz + Math.sin(ang) * spd * lp)
          m.rotation.x += dt * 9; m.rotation.z += dt * 7
          m.scale.setScalar(Math.max(0.05, (1 - lp) * (0.7 + detHash(i, 34) * 0.7)))
        }, false, false)
      }
    } else if (kind === 'fireball') {
      // spell-vfx-pack signature: Blazing plasma fireball flying from caster -> target with ribbon tail -> explosive inferno + lava crater!
      const startP = new THREE.Vector3(x + aheadX * 2 * scale, 3.2 * scale, z + aheadZ * 2 * scale)
      const endP = new THREE.Vector3(cx, 1.8 * scale, cz)
      const ballG = new THREE.Group()
      const coreGeo = new THREE.SphereGeometry(2.1 * scale, 14, 12)
      const coreMat = new THREE.MeshBasicMaterial({ color: 0xfff4b0 })
      const shellGeo = new THREE.SphereGeometry(3.2 * scale, 16, 12)
      const shellMat = makeShaderMat(PILLAR_FRAG, '#ff3300', '#ffee55', 0.98, true)
      ballG.add(new THREE.Mesh(coreGeo, coreMat), new THREE.Mesh(shellGeo, shellMat))
      root.add(ballG)
      geos.push(coreGeo, shellGeo); mats.push(coreMat, shellMat)

      const rib = createDynamicRibbon(12, '#ff4800', '#fff4a0', true)
      root.add(rib.mesh)
      geos.push(rib.geo); mats.push(rib.mat)
      const trailPts = Array.from({ length: 13 }, () => startP.clone())

      const hitP = 0.34
      trackers.push({
        obj: ballG,
        update: (p, dt) => {
          ballG.visible = p < hitP + 0.06
          const fk = Math.min(1, p / hitP)
          const ease = fk * (0.7 + 0.3 * fk)
          ballG.position.lerpVectors(startP, endP, ease)
          ballG.position.y += Math.sin(fk * Math.PI) * 3.8 * scale
          ballG.rotation.y += dt * 9; ballG.rotation.x += dt * 6
          shellMat.uniforms.uProgress.value = Math.min(1, p * 2.2)
          for (let j = 0; j <= 12; j++) {
            const tk = Math.max(0, fk - j * 0.045)
            trailPts[j].lerpVectors(startP, endP, tk * (0.7 + 0.3 * tk))
            trailPts[j].y += Math.sin(tk * Math.PI) * 3.8 * scale
          }
          rib.mesh.visible = p < hitP + 0.16
          if (rib.mesh.visible) {
            const fade = p > hitP ? Math.max(0, 1 - (p - hitP) / 0.16) : 1
            rib.updatePts(trailPts, (k) => (1 - k) * 2.2 * scale, fade)
          }
        },
      })
      addFloorMark(cx, cz, baseR, '#ff4d10', '#2b0d04', hitP)
      addPillar(cx, cz, baseR * 0.42, 22 * scale, '#ff3b08', '#ffee66', hitP)
      addShockRing(cx, cz, baseR * 1.05, '#ff6618', hitP)
      addShockRing(cx, cz, baseR * 0.78, '#fff299', hitP + 0.04)
      addLensGlow(cx, 2.8 * scale, cz, 16 * scale, '#ff8822', hitP, 0.28)
      addSparks(cx, cz, baseR * 0.9, 32, '#ffaa22', 19 * scale)
      // Erupting 3D volumetric flame tongues across the exact circular blast radius (like Image 1!)
      const fTongueGeo = new THREE.PlaneGeometry(4.8 * scale, 8.2 * scale)
      fTongueGeo.translate(0, 3.9 * scale, 0)
      geos.push(fTongueGeo)
      const fTongueMat = makeShaderMat(PILLAR_FRAG, '#ff3d08', '#ffe866', 0.98, true)
      mats.push(fTongueMat)
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2 + detHash(i, 71) * 0.4
        const rr = baseR * (i < 10 ? 0.68 + detHash(i, 72) * 0.24 : 0.2 + detHash(i, 73) * 0.35)
        const holder = new THREE.Group()
        holder.position.set(cx + Math.cos(ang) * rr, 0, cz + Math.sin(ang) * rr)
        const p1 = new THREE.Mesh(fTongueGeo, fTongueMat); p1.rotation.y = ang
        const p2 = new THREE.Mesh(fTongueGeo, fTongueMat); p2.rotation.y = ang + Math.PI * 0.5
        holder.add(p1, p2)
        root.add(holder)
        const dly = hitP + (i % 4) * 0.025
        trackers.push({
          obj: holder,
          update: (p) => {
            const lp = (p - dly) / Math.max(0.2, 1 - dly)
            holder.visible = lp > 0 && lp < 1
            if (!holder.visible) return
            const env = Math.sin(Math.min(1, lp * 2.4) * Math.PI * 0.5) * (1 - Math.max(0, (lp - 0.55) / 0.45))
            holder.scale.set(0.6 + env * 0.65, Math.max(0.05, env * (0.9 + (i % 3) * 0.25)), 0.6 + env * 0.65)
            fTongueMat.uniforms.uProgress.value = lp
          },
        })
      }
    } else if (kind === 'lightningStrike') {
      // Upgraded spell-vfx-pack 24Hz Living Chain Lightning!
      // Redraws jagged branching ribbons 24 times/second chaining Caster -> Target 1 -> Target 2 -> Target 3 + floor forks!
      const pts = (opts.targets && opts.targets.length)
        ? opts.targets.slice(0, 4)
        : [{ x: cx, z: cz }, { x: cx + baseR * 0.45, z: cz - baseR * 0.35 }, { x: cx - baseR * 0.45, z: cz + baseR * 0.3 }]
      addRune(cx, cz, baseR * 0.95, color, '#ffffff', 0.24, -2.2)

      // Build chain links: Sky -> pts[0], Caster -> pts[0], and pts[i] -> pts[i+1]
      const links = []
      const skyTop = new THREE.Vector3(pts[0].x, 32 * scale, pts[0].z)
      const p0 = new THREE.Vector3(pts[0].x, 2.2 * scale, pts[0].z)
      const casterHand = new THREE.Vector3(x, 3.0 * scale, z)
      links.push({ a: skyTop, b: p0, w: 0.95 * scale, delay: 0.04, salt: 11 })
      if (casterHand.distanceTo(p0) > 2.5) links.push({ a: casterHand, b: p0, w: 0.65 * scale, delay: 0.06, salt: 23 })
      for (let i = 0; i < pts.length - 1; i++) {
        links.push({
          a: new THREE.Vector3(pts[i].x, 2.4 * scale, pts[i].z),
          b: new THREE.Vector3(pts[i + 1].x, 2.4 * scale, pts[i + 1].z),
          w: 0.68 * scale, delay: 0.09 + i * 0.06, salt: 40 + i * 17,
        })
      }
      // Plus 4 crackling floor forks radiating from impact!
      for (let k = 0; k < 4; k++) {
        const ang = (k / 4) * Math.PI * 2 + 0.4
        const flen = (6.5 + k * 1.4) * scale
        links.push({
          a: new THREE.Vector3(pts[0].x, 0.45, pts[0].z),
          b: new THREE.Vector3(pts[0].x + Math.cos(ang) * flen, 0.35, pts[0].z + Math.sin(ang) * flen),
          w: 0.42 * scale, delay: 0.08, salt: 90 + k * 13,
        })
      }

      for (const lk of links) {
        const rib = createDynamicRibbon(14, color, '#ffffff', true)
        root.add(rib.mesh)
        geos.push(rib.geo); mats.push(rib.mat)
        let lastFrame = -1
        trackers.push({
          obj: rib.mesh,
          update: (p) => {
            const on = p >= lk.delay && p < 0.72
            rib.mesh.visible = on
            if (!on) return
            const F = Math.floor(this.clock * 24)
            const fade = Math.min(1, (0.72 - p) / 0.25)
            const flicker = 0.6 + 0.4 * detHash(F, lk.salt)
            if (F !== lastFrame) {
              lastFrame = F
              const jag = buildJaggedPoints(lk.a, lk.b, 14, F, lk.salt, 2.4 * scale)
              rib.updatePts(jag, (u) => lk.w * (0.65 + 0.55 * Math.sin(u * Math.PI)), fade * flicker)
            } else {
              rib.mat.uniforms.uAlpha.value = fade * flicker
            }
          },
        })
      }

      pts.forEach((pt, idx) => {
        const delay = 0.07 + idx * 0.07
        addFloorMark(pt.x, pt.z, 6.0 * scale, color, '#182442', delay)
        addShockRing(pt.x, pt.z, 9.5 * scale, color, delay)
        addLensGlow(pt.x, 2.4 * scale, pt.z, 11 * scale, '#ffffff', delay, 0.32)
        addSparks(pt.x, pt.z, 5.5 * scale, 10, color, 15 * scale)
      })
    } else if (kind === 'runePillar') {
      addRune(cx, cz, baseR * 1.15, color, color2, 0.24, 1.4)
      addPillar(cx, cz, baseR * 0.48, (isSuper ? 30 : 22) * scale, color, brighten(color, 0.55), 0.14)
      addPillar(cx, cz, baseR * 0.22, (isSuper ? 34 : 25) * scale, 0xffffff, color, 0.16)
      addShockRing(cx, cz, baseR * 1.35, brighten(color, 0.35), 0.18)
      addLensGlow(cx, 3.0 * scale, cz, 12 * scale, color, 0.16, 0.34)
      if (isSuper) addShockRing(cx, cz, baseR * 1.75, color2, 0.32)
      addSparks(cx, cz, baseR * 0.85, isSuper ? 26 : 16, color, 18 * scale)
    } else if (kind === 'fireFissure') {
      // Cast ignition flash at caster -> trail of flames racing into exact circular fire camp eruption (Image 1 style!)
      addLensGlow(x, 0.8 * scale, z, 7.5 * scale, '#fff0a0', 0.0, 0.28)
      const distToCenter = Math.hypot(cx - x, cz - z)
      const fGeo = new THREE.PlaneGeometry(4.4 * scale, 7.4 * scale)
      fGeo.translate(0, 3.5 * scale, 0)
      geos.push(fGeo)
      const fMat = makeShaderMat(PILLAR_FRAG, '#ff420a', '#ffe868', 0.98, true)
      mats.push(fMat)

      // Trailing line of roaring flames rushing from caster to the circular camp center (just like Image 1!)
      const trailSteps = Math.max(4, Math.min(9, Math.round(distToCenter / 3.4)))
      for (let i = 0; i < trailSteps; i++) {
        const frac = (i + 0.5) / trailSteps
        const tx = x + (cx - x) * frac
        const tz = z + (cz - z) * frac
        const holder = new THREE.Group()
        holder.position.set(tx, 0, tz)
        const p1 = new THREE.Mesh(fGeo, fMat); p1.rotation.y = face
        const p2 = new THREE.Mesh(fGeo, fMat); p2.rotation.y = face + Math.PI * 0.5
        holder.add(p1, p2)
        root.add(holder)
        const dly = frac * 0.16
        trackers.push({
          obj: holder,
          update: (p) => {
            const lp = (p - dly) / 0.72
            holder.visible = lp > 0 && lp < 1
            if (!holder.visible) return
            const env = Math.sin(lp * Math.PI)
            holder.scale.set(0.55 + env * 0.45, Math.max(0.05, env * (0.7 + frac * 0.55)), 0.55 + env * 0.45)
            fMat.uniforms.uProgress.value = lp
          },
        })
      }

      // Exact range.r circular scorch crater, rune border, and 18 roaring circular flames!
      addRune(cx, cz, baseR, '#ff5518', '#ffe46b', 0.24, 1.5)
      addFloorMark(cx, cz, baseR, '#ff4d1a', '#260a02', 0.14)
      addPillar(cx, cz, baseR * 0.4, 18 * scale, '#ff4810', '#ffee55', 0.16)
      addShockRing(cx, cz, baseR * 1.02, '#ff7722', 0.18)
      addLensGlow(cx, 2.5 * scale, cz, 14 * scale, '#ff9922', 0.16, 0.3)
      for (let i = 0; i < 18; i++) {
        const ang = (i / 18) * Math.PI * 2 + 0.2
        const rr = baseR * (i < 12 ? 0.84 : 0.38)
        const holder = new THREE.Group()
        holder.position.set(cx + Math.cos(ang) * rr, 0, cz + Math.sin(ang) * rr)
        const p1 = new THREE.Mesh(fGeo, fMat); p1.rotation.y = ang
        const p2 = new THREE.Mesh(fGeo, fMat); p2.rotation.y = ang + Math.PI * 0.5
        holder.add(p1, p2)
        root.add(holder)
        const dly = 0.15 + (i % 5) * 0.02
        trackers.push({
          obj: holder,
          update: (p) => {
            const lp = (p - dly) / Math.max(0.2, 1 - dly)
            holder.visible = lp > 0 && lp < 1
            if (!holder.visible) return
            const env = Math.sin(Math.min(1, lp * 2.5) * Math.PI * 0.5) * (1 - Math.max(0, (lp - 0.6) / 0.4))
            holder.scale.set(0.65 + env * 0.55, Math.max(0.05, env * 1.15), 0.65 + env * 0.55)
          },
        })
      }
      addSparks(cx, cz, baseR * 0.92, 28, '#ffaa22', 17 * scale)
    } else if (kind === 'meteorCrash') {
      addRune(cx, cz, baseR * 1.1, '#ff4418', '#ffcc33', 0.24, 2.0)
      const metGeo = new THREE.IcosahedronGeometry(3.2 * scale, 1)
      const metMat = new THREE.MeshBasicMaterial({ color: 0xff6622 })
      const met = new THREE.Mesh(metGeo, metMat)
      const haloGeo = new THREE.SphereGeometry(4.4 * scale, 14, 10)
      const haloMat = makeShaderMat(PILLAR_FRAG, '#ff3300', '#ffee66', 0.95, true)
      met.add(new THREE.Mesh(haloGeo, haloMat))
      root.add(met)
      geos.push(haloGeo); mats.push(haloMat)
      const sx = cx - aheadX * 18 * scale
      const sz = cz - aheadZ * 18 * scale
      track(met, (p, dt) => {
        const fall = Math.min(1, p / 0.34)
        const ease = fall * fall
        const mx = sx + (cx - sx) * ease
        const my = (1 - ease) * 34 * scale + 1.4
        const mz = sz + (cz - sz) * ease
        met.position.set(mx, my, mz)
        if (p < 0.36) this.lightPos.set(mx, my + 2, mz) // dynamic falling light swings across the battlefield!
        met.rotation.x += dt * 6; met.rotation.z += dt * 4
        met.visible = p < 0.44
        const fade = p > 0.34 ? Math.max(0, 1 - (p - 0.34) / 0.1) : 1
        met.scale.setScalar(fade * (isSuper ? 1.25 : 1.0))
        haloMat.uniforms.uProgress.value = Math.min(1, p * 2)
      })
      addFloorMark(cx, cz, baseR * 1.35, '#ff4410', '#2a0902', 0.33)
      addPillar(cx, cz, baseR * 0.55, 28 * scale, '#ff3d00', '#ffee66', 0.32)
      addShockRing(cx, cz, baseR * 1.55, '#ff8822', 0.33)
      addShockRing(cx, cz, baseR * 1.15, '#ffffff', 0.36)
      addLensGlow(cx, 3.0 * scale, cz, 18 * scale, '#ff9933', 0.33, 0.3)
      addSparks(cx, cz, baseR, 28, '#ff9922', 20 * scale)
    } else if (kind === 'energyBeam') {
      addRune(x, z, 6.5 * scale, color, '#ffffff', 0.25, 2.8)
      const len = (range.len || range.r || 36) * 0.85 * scale
      const w = (range.w || range.r || 18) * 0.55 * scale
      const bGeo = new THREE.PlaneGeometry(w, len)
      bGeo.rotateX(-Math.PI / 2); bGeo.translate(0, 0.42, len * 0.5)
      const bMat = makeShaderMat(BEAM_FRAG, color, brighten(color, 0.5), 1.0, true)
      const bMesh = new THREE.Mesh(bGeo, bMat)
      bMesh.position.set(x, 0.1, z); bMesh.rotation.y = face
      root.add(bMesh)
      track(bMesh, (p) => { bMat.uniforms.uProgress.value = p })
      const cGeo = new THREE.CylinderGeometry(w * 0.16, w * 0.24, len, 16, 1, true)
      cGeo.rotateX(Math.PI / 2); cGeo.translate(0, 1.8 * scale, len * 0.5)
      const cMat = makeShaderMat(PILLAR_FRAG, color, '#ffffff', 0.9, true)
      const cMesh = new THREE.Mesh(cGeo, cMat)
      cMesh.position.set(x, 0.1, z); cMesh.rotation.y = face
      root.add(cMesh)
      track(cMesh, (p) => { cMat.uniforms.uProgress.value = p })
      addLensGlow(x, 2.4 * scale, z, 9 * scale, color, 0.08, 0.3)
      addShockRing(cx, cz, baseR * 1.1, brighten(color, 0.3), 0.24)
      addSparks(cx, cz, baseR * 0.8, 18, color, 12 * scale)
    } else if (kind === 'iceShards') {
      // Upgraded with spell-vfx-pack spreading crystalline frost floor mark + translucent faceted ice cage!
      addFloorMark(cx, cz, baseR * 1.25, '#9ff2ff', '#1d6699', 0.05)
      addRune(cx, cz, baseR * 1.05, color, '#d8f8ff', 0.26, -1.3)
      const shardGeo = new THREE.ConeGeometry(1.45 * scale, 10.2 * scale, 5)
      shardGeo.translate(0, 5.1 * scale, 0)
      geos.push(shardGeo)
      const shardMat = new THREE.MeshStandardMaterial({
        color, emissive: color, emissiveIntensity: 0.78,
        roughness: 0.16, metalness: 0.22, transparent: true, opacity: 0.92,
      })
      mats.push(shardMat)
      const count = isSuper ? 14 : 10
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + (i % 2) * 0.18
        const rad = baseR * (i % 2 === 0 ? 0.68 : 0.35)
        const m = new THREE.Mesh(shardGeo, shardMat)
        m.position.set(cx + Math.cos(ang) * rad, -4 * scale, cz + Math.sin(ang) * rad)
        m.rotation.z = Math.cos(ang) * 0.36
        m.rotation.x = -Math.sin(ang) * 0.36
        const delay = 0.08 + (i % 4) * 0.04
        const hMul = 0.75 + (i % 3) * 0.32
        root.add(m)
        track(m, (p) => {
          const lp = Math.max(0, Math.min(1, (p - delay) / 0.85))
          const pop = Math.min(1, lp * 4.5)
          const sink = lp > 0.68 ? (lp - 0.68) / 0.32 : 0
          m.visible = lp > 0
          m.position.y = -4.5 * scale + (1 - Math.pow(1 - pop, 3)) * 4.5 * scale - sink * 6 * scale
          m.scale.set(1, hMul * (1 - sink * 0.5), 1)
          shardMat.opacity = Math.max(0, 0.92 * (1 - sink))
        }, false, false)
      }
      addShockRing(cx, cz, baseR * 1.2, '#b8f4ff', 0.16)
      addLensGlow(cx, 2.5 * scale, cz, 10 * scale, '#ccf8ff', 0.15, 0.28)
      addSparks(cx, cz, baseR * 0.85, 18, '#dffaff', 14 * scale)
    } else if (kind === 'vortexPortal') {
      const vGeo = new THREE.PlaneGeometry(baseR * 2.2, baseR * 2.2)
      const vMat = makeShaderMat(VORTEX_FRAG, color, '#1a0633', 0.95, true)
      const vMesh = new THREE.Mesh(vGeo, vMat)
      vMesh.rotation.x = -Math.PI / 2; vMesh.position.set(cx, 0.26, cz)
      root.add(vMesh)
      track(vMesh, (p) => {
        vMesh.scale.setScalar(0.25 + 0.85 * Math.min(1, p * 3.8))
        vMat.uniforms.uProgress.value = p
      })
      for (let i = 0; i < 3; i++) {
        const tGeo = new THREE.TorusGeometry(baseR * (0.38 + i * 0.22), 0.22 * scale, 8, 32)
        const tMat = new THREE.MeshBasicMaterial({ color: i === 1 ? 0xffffff : color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
        const tMesh = new THREE.Mesh(tGeo, tMat)
        tMesh.rotation.x = Math.PI / 2 + (i - 1) * 0.25
        tMesh.position.set(cx, 0.8 + i * 2.4, cz)
        root.add(tMesh)
        track(tMesh, (p, dt) => {
          tMesh.rotation.z += dt * (3.5 - i * 0.8)
          tMesh.rotation.y += dt * 1.4
          tMesh.scale.setScalar(Math.max(0.2, 1.25 - p * 0.55))
          tMat.opacity = Math.sin(Math.min(1, p) * Math.PI) * 0.9
        })
      }
      addLensGlow(cx, 2.2 * scale, cz, 10 * scale, color, 0.14, 0.35)
      addSparks(cx, cz, baseR * 0.9, 18, color, 15 * scale)
    } else if (kind === 'toonSlash') {
      addRune(x, z, 7.5 * scale, color, '#ffffff', 0.24, 3.2)
      const slashCount = isSuper ? 4 : 3
      for (let i = 0; i < slashCount; i++) {
        const sGeo = buildSlashGeo((5.5 + i * 2.4) * scale, (2.6 + i * 0.5) * scale, Math.PI * 1.35, 28)
        const sMat = makeShaderMat(SLASH_FRAG, color, brighten(color, 0.55), 1.0, true)
        const sMesh = new THREE.Mesh(sGeo, sMat)
        sMesh.position.set(x, (1.4 + i * 0.85) * scale, z)
        sMesh.rotation.y = face + (i - 1) * 0.85
        sMesh.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.28
        sMesh.rotation.x = (i - 1) * 0.16
        const delay = i * 0.11
        root.add(sMesh)
        track(sMesh, (p, dt) => {
          const lp = Math.max(0, Math.min(1, (p - delay) / 0.65))
          sMesh.visible = lp > 0 && lp < 1
          sMesh.rotation.y += dt * (i % 2 === 0 ? 6.5 : -6.5)
          sMat.uniforms.uProgress.value = lp
        })
      }
      addLensGlow(x, 2.4 * scale, z, 9 * scale, color, 0.08, 0.28)
      addShockRing(x, z, baseR * 1.15, color, 0.12)
      addSparks(x, z, 7.5 * scale, 18, color, 12 * scale)
    } else if (kind === 'toxicBloom') {
      const vGeo = new THREE.PlaneGeometry(baseR * 2.1, baseR * 2.1)
      const vMat = makeShaderMat(VORTEX_FRAG, color, '#153810', 0.92, true)
      const vMesh = new THREE.Mesh(vGeo, vMat)
      vMesh.rotation.x = -Math.PI / 2; vMesh.position.set(cx, 0.24, cz)
      root.add(vMesh)
      track(vMesh, (p) => {
        vMesh.scale.setScalar(0.35 + 0.72 * Math.min(1, p * 3.2))
        vMat.uniforms.uProgress.value = p
      })
      addPillar(cx, cz, baseR * 0.52, 14 * scale, color, '#a8ff44', 0.14)
      const orbGeo = new THREE.SphereGeometry(0.95 * scale, 10, 8)
      geos.push(orbGeo)
      const orbMat = new THREE.MeshBasicMaterial({ color: brighten(color, 0.25), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
      mats.push(orbMat)
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2
        const rad = (0.15 + Math.random() * 0.75) * baseR
        const m = new THREE.Mesh(orbGeo, orbMat)
        const rise = (7 + Math.random() * 9) * scale
        const phase = Math.random() * 0.25
        root.add(m)
        track(m, (p) => {
          const lp = Math.max(0, Math.min(1, (p - phase) / (1 - phase)))
          m.visible = lp > 0 && lp < 0.98
          m.position.set(cx + Math.cos(ang) * rad, 0.5 + lp * rise, cz + Math.sin(ang) * rad)
          m.scale.setScalar(0.4 + Math.sin(lp * Math.PI) * 1.15)
        }, false, false)
      }
    } else {
      // holyBloom
      addRune(cx, cz, baseR * 1.15, color, '#fff7c2', 0.24, 1.0)
      addPillar(cx, cz, baseR * 0.36, 24 * scale, color, '#fff9d6', 0.12)
      addShockRing(cx, cz, baseR * 1.35, '#fff4b8', 0.16)
      addLensGlow(cx, 3.0 * scale, cz, 12 * scale, '#fff6cc', 0.14, 0.35)
      const petGeo = new THREE.PlaneGeometry(2.8 * scale, 5.2 * scale)
      petGeo.translate(0, 2.6 * scale, 0)
      geos.push(petGeo)
      const petMat = new THREE.MeshBasicMaterial({ color: brighten(color, 0.35), transparent: true, opacity: 0.82, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
      mats.push(petMat)
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2
        const m = new THREE.Mesh(petGeo, petMat)
        m.position.set(cx + Math.cos(ang) * baseR * 0.25, 0.2, cz + Math.sin(ang) * baseR * 0.25)
        m.rotation.y = -ang + Math.PI / 2
        root.add(m)
        track(m, (p) => {
          const open = Math.min(1, p * 2.8)
          m.rotation.x = 0.25 + open * 0.95
          m.scale.setScalar(0.3 + Math.sin(Math.min(1, p) * Math.PI) * 1.05)
        }, false, false)
      }
      addSparks(cx, cz, baseR * 0.9, 22, '#fff5cc', 17 * scale)
    }

    // Volumetric explosion impacts (fireball/smoke/debris/scorch via world.boom) timed to each archetype's hit
    const booms = []
    const sup = isSuper ? 1.25 : 1
    const fireR = Math.max(4, Math.min(12, baseR * 0.55)) * sup
    const tg = (opts.targets && opts.targets.length) ? opts.targets.slice(0, 5) : [{ x: cx, z: cz }]
    const B = (pp, bx, bz, o) => booms.push({ pp, x: bx, z: bz, o, done: false })
    if (kind === 'fireball') B(0.34, cx, cz, { r: fireR, palette: 'fire' })
    else if (kind === 'meteorCrash') {
      B(0.34, cx, cz, { r: Math.min(15, fireR * 1.3), palette: 'fire', debris: 70 })
      for (let i = 0; i < 3; i++) {
        const a = i * 2.1 + 0.4
        B(0.4 + i * 0.05, cx + Math.cos(a) * baseR * 0.55, cz + Math.sin(a) * baseR * 0.55, { r: fireR * 0.45, palette: 'fire', scorch: false })
      }
    } else if (kind === 'fireFissure') B(0.17, cx, cz, { r: fireR * 0.9, palette: 'fire' })
    else if (kind === 'rockSpikes') tg.forEach((t, i) => B(0.32 + i * 0.04, t.x, t.z, { r: 3.6 * sup, palette: 'earth', debris: 22 }))
    else if (kind === 'lightningStrike') tg.forEach((t, i) => B(0.16 + i * 0.07, t.x, t.z, { r: 3.2 * sup, palette: 'arcane', debris: 8 }))
    else if (kind === 'iceShards') B(0.3, cx, cz, { r: fireR * 0.8, palette: 'ice', scorch: false })
    else if (kind === 'toxicBloom') B(0.2, cx, cz, { r: fireR * 0.85, palette: 'poison', debris: 6, scorch: false })
    else if (kind === 'arcaneMissiles') tg.forEach((t, i) => B(Math.min(0.9, 0.46 + i * 0.06), t.x, t.z, { r: 2.6 * sup, palette: 'arcane', debris: 6, scorch: false }))
    else if (kind === 'spiritBlades') tg.forEach((t, i) => B(0.48 + i * 0.03, t.x, t.z, { r: 2.4 * sup, palette: 'holy', debris: 5, scorch: false }))
    else if (kind === 'vortexPortal') B(0.55, cx, cz, { r: fireR * 0.7, palette: 'arcane', debris: 18, scorch: false })
    else if (kind === 'energyBeam') B(0.26, cx, cz, { r: fireR * 0.6, palette: 'arcane', debris: 10 })
    if (booms.length && this.onBoom) {
      trackers.push({
        obj: null,
        update: (p) => {
          for (const bm of booms) if (!bm.done && p >= bm.pp) { bm.done = true; this.onBoom(bm.x, bm.z, bm.o) }
        },
      })
    }

    this.active.push({ root, mats, geos, trackers, t: 0, dur })
  }

  update(dt) {
    this.clock += dt
    // Update dynamic PointLight smoothly illuminating the battlefield
    if (this.lightPower > 0.1) {
      this.lightPower *= Math.exp(-dt * 2.4)
      this.dynLight.intensity = this.lightPower
      this.dynLight.color.copy(this.lightColor)
      this.dynLight.position.copy(this.lightPos)
    } else {
      this.dynLight.intensity = 0
    }
    for (let i = this.active.length - 1; i >= 0; i--) {
      const fx = this.active[i]
      fx.t += dt
      const p = Math.min(1, fx.t / fx.dur)
      for (const m of fx.mats) {
        if (m.uniforms && m.uniforms.uTime) m.uniforms.uTime.value = this.clock
      }
      for (const tr of fx.trackers) tr.update(p, dt)
      if (fx.t >= fx.dur) {
        this.disposeItem(fx)
        this.active.splice(i, 1)
      }
    }
  }

  disposeItem(fx) {
    this.parent.remove(fx.root)
    for (const g of fx.geos) g.dispose()
    for (const m of fx.mats) m.dispose()
  }

  clear() {
    for (const fx of this.active) this.disposeItem(fx)
    this.active.length = 0
    this.lightPower = 0
    this.dynLight.intensity = 0
  }
}
