// three.js battlefield: biomes, castles, monsters, effects, auto camera, HDR bloom, and GPU wind grass.
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { buildMonster } from './monsters.js'
import { SKILLS, CARDS, SPECIES, getEvo } from './data.js'
import { canPike } from './sim.js'
import { ManekiVfx } from './vfx.js'
import { TacticMovieDirector } from './movies.js'

export const VIS_HEIGHT = { mole: 3.2, chick: 2.8, hedgehog: 3.2, fox: 3.6, bluebird: 3.2, sprout: 3.2, bunny: 3.7, boar: 3.4, shroom: 3.1, mammoth: 6.6, golem: 7.2, bear: 11 }
const PLAYER_COL = new THREE.Color(0x3b82f6)
const ENEMY_COL = new THREE.Color(0xe0504a)

// Atmospheric stylized golden-hour & dramatic battlefield palettes (inspired by Unreal/Spell-VFX meadow lighting)
const BIOME = {
  meadow: {
    sky: [0x3d5f8f, 0xe8c396], skyMid: 0x8ea9c4, fog: 0xd9b88f,
    grassRoot: '#2c3b19', grass: '#5f7630', grass2: '#4b6124', grass3: '#c8ac52',
    soil: '#3c3020', path: '#6e573a', pathWet: '#473723',
    foliage: [0x3b5c2b, 0x4e7034, 0x2f4a24, 0x637d3a], pine: [0x1f3325, 0x28402e, 0x19291e],
    flowers: [0xfff4d2, 0xe8c468, 0xd99b78],
    sun: 0xffdfaa, sunI: 3.1, hemi: [0xdde6f5, 0x3b311e], pineRatio: 0.62, mountain: 0x6d655e,
  },
  forest: {
    sky: [0x2f536e, 0xc7d6be], skyMid: 0x6d9399, fog: 0xaec2aa,
    grassRoot: '#1e3019', grass: '#486b32', grass2: '#375426', grass3: '#99ad52',
    soil: '#32291d', path: '#5e4b34', pathWet: '#3b2e20',
    foliage: [0x264f2b, 0x346336, 0x1f4024, 0x45753c], pine: [0x163322, 0x1e422c, 0x142b1d],
    flowers: [0xfff6d0, 0x9fd4f0, 0xe88a68],
    sun: 0xffe8c2, sunI: 2.75, hemi: [0xc4ded4, 0x26331e], pineRatio: 0.78, mountain: 0x536b6e,
  },
  autumn: {
    sky: [0x455a8c, 0xf2bf8c], skyMid: 0x99879c, fog: 0xe3b88d,
    grassRoot: '#3b2914', grass: '#8a6f2e', grass2: '#6e5522', grass3: '#dfb556',
    soil: '#422e1d', path: '#6e5035', pathWet: '#473220',
    foliage: [0xc45b28, 0xd99326, 0x9e3626, 0xcf7722], pine: [0x2e4228, 0x3b5230],
    flowers: [0xffd36b, 0xff8a3a, 0xfff3d6],
    sun: 0xffc98c, sunI: 3.0, hemi: [0xffe0bd, 0x452f1a], pineRatio: 0.45, mountain: 0x7d6568,
  },
  grove: {
    sky: [0x222042, 0xd97d52], skyMid: 0x66496e, fog: 0x9e7173,
    grassRoot: '#192620', grass: '#3b6144', grass2: '#2b4a34', grass3: '#87ab68',
    soil: '#292224', path: '#544640', pathWet: '#332927',
    foliage: [0x224a38, 0x31634a, 0x59437a, 0x284f40], pine: [0x172e24, 0x1f3b30],
    flowers: [0xffb8e6, 0x8ce0ff, 0xffe898],
    sun: 0xff9e64, sunI: 2.6, hemi: [0xa896d9, 0x262230], pineRatio: 0.65, mountain: 0x4a3d5c, fireflies: true,
  },
}

const fx = (x) => x - 50
const fz = (y) => y - 65

// Returns 0.0 inside worn mud road/clearings -> 1.0 in lush undisturbed meadow grass
function roadClearance(x, z) {
  const mainX = Math.sin(z * 0.055) * 7.5 + Math.cos(z * 0.13) * 2.2
  const dMain = Math.abs(x - mainX)
  const wobble = Math.sin(z * 0.31 + x * 0.27) * 2.2 + Math.cos(z * 0.17 - x * 0.19) * 1.6
  const mMain = THREE.MathUtils.smoothstep(dMain + wobble, 5.2, 13.5)

  // Secondary skirmish clearings & castle forecourts
  const sideX = -27 + Math.sin(z * 0.08) * 7
  const mSide = Math.abs(z) < 46 ? THREE.MathUtils.smoothstep(Math.abs(x - sideX) + wobble * 0.6, 2.4, 8.2) : 1
  const dFortP = Math.hypot(x * 0.65, z - 64)
  const dFortE = Math.hypot(x * 0.65, z + 64)
  const mFort = Math.min(THREE.MathUtils.smoothstep(dFortP, 9, 19), THREE.MathUtils.smoothstep(dFortE, 9, 19))
  return Math.min(mMain, Math.min(mSide * 0.35 + 0.65, mFort))
}

// ------------------------------------------------------------------ soft volumetric FBM particles
class Particles {
  constructor(scene, max, additive) {
    this.max = max
    this.n = 0
    this.additive = additive
    const g = new THREE.BufferGeometry()
    this.pos = new Float32Array(max * 3)
    this.col = new Float32Array(max * 3)
    this.size = new Float32Array(max)
    this.alpha = new Float32Array(max)
    this.seed = new Float32Array(max)
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('seed', new THREE.BufferAttribute(this.seed, 1).setUsage(THREE.DynamicDrawUsage))
    this.geo = g
    this.vel = new Float32Array(max * 3)
    this.life = new Float32Array(max)
    this.maxLife = new Float32Array(max)
    this.grav = new Float32Array(max)
    this.size0 = new Float32Array(max)
    this.grow = new Float32Array(max)
    this.mat = new THREE.ShaderMaterial({
      uniforms: { scale: { value: 600 }, uTime: { value: 0 } },
      vertexShader: `
        attribute float size; attribute float alpha; attribute float seed; attribute vec3 color;
        varying vec3 vC; varying float vA; varying float vS;
        uniform float scale;
        void main(){
          vC = color; vA = alpha; vS = seed;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(size * scale / max(1.0, -mv.z), 1.0, 220.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: additive ? `
        varying vec3 vC; varying float vA; varying float vS;
        void main(){
          vec2 d = gl_PointCoord - 0.5;
          float r = length(d);
          if (r > 0.5) discard;
          float core = exp(-r * r * 18.0);
          float halo = 1.0 - smoothstep(0.0, 0.5, r);
          float a = (halo * 0.65 + core * 0.55) * vA;
          vec3 hdr = vC * (1.15 + core * 1.65);
          gl_FragColor = vec4(hdr, clamp(a, 0.0, 1.0));
        }` : `
        varying vec3 vC; varying float vA; varying float vS;
        uniform float uTime;
        float h21(vec2 p){ p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.2); return fract(p.x * p.y); }
        float vn(vec2 p){
          vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y);
        }
        void main(){
          vec2 d = gl_PointCoord - 0.5;
          float ang = vS * 6.283 + uTime * 0.45;
          float cs = cos(ang), sn = sin(ang);
          vec2 rd = mat2(cs, -sn, sn, cs) * d;
          float n = vn(rd * 5.2 + vS * 13.7) * 0.65 + vn(rd * 10.5 - uTime * 0.9) * 0.35;
          float r = length(d) + (n - 0.5) * 0.19;
          if (r > 0.48) discard;
          float a = (1.0 - smoothstep(0.14, 0.48, r)) * vA;
          vec3 lit = vC * (0.78 + 0.38 * smoothstep(-0.35, 0.35, -d.y) + 0.16 * n);
          gl_FragColor = vec4(lit, clamp(a, 0.0, 1.0));
        }`,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    })
    this.points = new THREE.Points(g, this.mat)
    this.points.frustumCulled = false
    this.points.renderOrder = additive ? 4 : 3
    scene.add(this.points)
  }
  emit(x, y, z, vx, vy, vz, color, size, life, grav = 0, grow = 0) {
    if (this.n >= this.max) return
    const i = this.n++
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz
    this.col[i * 3] = color.r; this.col[i * 3 + 1] = color.g; this.col[i * 3 + 2] = color.b
    this.size0[i] = size; this.size[i] = size
    this.life[i] = life; this.maxLife[i] = life
    this.grav[i] = grav; this.grow[i] = grow
    this.seed[i] = Math.random()
    this.alpha[i] = 1
  }
  update(dt) {
    this.mat.uniforms.uTime.value += dt
    for (let i = 0; i < this.n; i++) {
      this.life[i] -= dt
      if (this.life[i] <= 0) {
        const j = --this.n
        if (i !== j) {
          for (let k = 0; k < 3; k++) {
            this.pos[i * 3 + k] = this.pos[j * 3 + k]; this.vel[i * 3 + k] = this.vel[j * 3 + k]; this.col[i * 3 + k] = this.col[j * 3 + k]
          }
          this.size0[i] = this.size0[j]; this.life[i] = this.life[j]; this.maxLife[i] = this.maxLife[j]
          this.grav[i] = this.grav[j]; this.grow[i] = this.grow[j]; this.seed[i] = this.seed[j]
          i--
        }
        continue
      }
      this.vel[i * 3 + 1] -= this.grav[i] * dt
      const drag = 1 - Math.min(1, dt * 1.5)
      this.vel[i * 3] *= drag; this.vel[i * 3 + 2] *= drag
      this.pos[i * 3] += this.vel[i * 3] * dt
      this.pos[i * 3 + 1] = Math.max(0.08, this.pos[i * 3 + 1] + this.vel[i * 3 + 1] * dt)
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt
      const k = this.life[i] / this.maxLife[i]
      this.alpha[i] = Math.min(1, k * 2.2) * Math.min(1, (1 - k) * 9 + 0.25)
      this.size[i] = this.size0[i] * (1 + (1 - k) * this.grow[i])
    }
    this.geo.setDrawRange(0, this.n)
    for (const a of ['position', 'color', 'size', 'alpha', 'seed']) this.geo.attributes[a].needsUpdate = true
  }
  clear() { this.n = 0 }
}

// Velocity-stretched ballistic HDR white-hot ember spark streaks (like Unreal/Spell-VFX flying fire sparks!)
class SparkStreaks {
  constructor(scene, max = 900) {
    this.max = max
    this.n = 0
    this.pos = new Float32Array(max * 6) // 2 vertices per streak segment
    this.col = new Float32Array(max * 6)
    this.state = new Float32Array(max * 9) // x, y, z, vx, vy, vz, life, maxLife, lenMul
    this.baseCol = new Float32Array(max * 3)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage))
    this.geo = g
    this.mat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    this.lines = new THREE.LineSegments(g, this.mat)
    this.lines.frustumCulled = false
    this.lines.renderOrder = 6
    scene.add(this.lines)
  }
  emit(x, y, z, vx, vy, vz, hex = 0xffaa33, life = 0.55, lenMul = 0.085) {
    if (this.n >= this.max) return
    const i = this.n++
    const b = i * 9
    this.state[b] = x; this.state[b + 1] = y; this.state[b + 2] = z
    this.state[b + 3] = vx; this.state[b + 4] = vy; this.state[b + 5] = vz
    this.state[b + 6] = life; this.state[b + 7] = life; this.state[b + 8] = lenMul
    const r = ((hex >> 16) & 255) / 255, g = ((hex >> 8) & 255) / 255, bl = (hex & 255) / 255
    this.baseCol[i * 3] = r; this.baseCol[i * 3 + 1] = g; this.baseCol[i * 3 + 2] = bl
  }
  burst(x, y, z, count, speed = 26, hex = 0xff9e2c, upBias = 14) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2
      const sp = speed * (0.35 + Math.random() * 0.95)
      const vy = upBias * (0.35 + Math.random() * 1.1)
      this.emit(
        x + (Math.random() - 0.5) * 1.6,
        y + Math.random() * 1.2,
        z + (Math.random() - 0.5) * 1.6,
        Math.cos(a) * sp, vy, Math.sin(a) * sp,
        hex, 0.34 + Math.random() * 0.48, 0.065 + Math.random() * 0.055
      )
    }
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      const b = i * 9
      this.state[b + 6] -= dt
      if (this.state[b + 6] <= 0) {
        const j = --this.n
        if (i !== j) {
          for (let k = 0; k < 9; k++) this.state[b + k] = this.state[j * 9 + k]
          for (let k = 0; k < 3; k++) this.baseCol[i * 3 + k] = this.baseCol[j * 3 + k]
          i--
        }
        continue
      }
      let vx = this.state[b + 3], vy = this.state[b + 4] - 36 * dt, vz = this.state[b + 5]
      const drag = Math.max(0, 1 - dt * 2.2)
      vx *= drag; vz *= drag
      let nx = this.state[b] + vx * dt
      let ny = this.state[b + 1] + vy * dt
      let nz = this.state[b + 2] + vz * dt
      if (ny < 0.12) { ny = 0.12; vy = Math.abs(vy) * 0.36; vx *= 0.72; vz *= 0.72 }
      this.state[b] = nx; this.state[b + 1] = ny; this.state[b + 2] = nz
      this.state[b + 3] = vx; this.state[b + 4] = vy; this.state[b + 5] = vz

      const k = this.state[b + 6] / this.state[b + 7]
      const span = this.state[b + 8] * (0.55 + 0.45 * k)
      const p6 = i * 6
      this.pos[p6] = nx; this.pos[p6 + 1] = ny; this.pos[p6 + 2] = nz
      this.pos[p6 + 3] = nx - vx * span; this.pos[p6 + 4] = ny - vy * span; this.pos[p6 + 5] = nz - vz * span

      // HDR white-hot head -> rich glowing ember tail (triggers UnrealBloomPass optical glow!)
      const br = this.baseCol[i * 3], bg = this.baseCol[i * 3 + 1], bb = this.baseCol[i * 3 + 2]
      const fade = Math.min(1, k * 2.4)
      this.col[p6] = (1.6 + br * 1.8) * fade
      this.col[p6 + 1] = (1.45 + bg * 1.5) * fade
      this.col[p6 + 2] = (1.05 + bb * 1.2) * fade
      this.col[p6 + 3] = br * 0.85 * fade
      this.col[p6 + 4] = bg * 0.45 * fade
      this.col[p6 + 5] = bb * 0.2 * fade
    }
    this.geo.setDrawRange(0, this.n * 2)
    this.geo.attributes.position.needsUpdate = true
    this.geo.attributes.color.needsUpdate = true
  }
  clear() { this.n = 0 }
}

// ------------------------------------------------------------------ textures
function auraTexture() {
  const c = document.createElement('canvas')
  c.width = 128; c.height = 256
  const g = c.getContext('2d')
  g.clearRect(0, 0, 128, 256)
  const bg = g.createLinearGradient(0, 0, 0, 256)
  bg.addColorStop(0, 'rgba(255,255,255,0.92)')
  bg.addColorStop(0.45, 'rgba(255,255,255,0.48)')
  bg.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = bg
  g.fillRect(0, 0, 128, 256)
  for (let i = 0; i < 28; i++) {
    const x = Math.random() * 128
    const w = 3 + Math.random() * 8
    const grad = g.createLinearGradient(0, 0, 0, 256)
    grad.addColorStop(0, 'rgba(255,255,255,0.95)')
    grad.addColorStop(0.55, `rgba(255,255,255,${0.55 + Math.random() * 0.45})`)
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grad
    g.fillRect(x, 0, w, 256)
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

// High-detail soil/mud/meadow PBR ground texture set (albedo + bump relief + damp roughness!)
function groundTextures(b) {
  const S = 2048
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')

  const bCanvas = document.createElement('canvas')
  bCanvas.width = bCanvas.height = 1024
  const bg = bCanvas.getContext('2d')
  bg.fillStyle = '#808080'
  bg.fillRect(0, 0, 1024, 1024)

  const rCanvas = document.createElement('canvas')
  rCanvas.width = rCanvas.height = 1024
  const rg = rCanvas.getContext('2d')
  rg.fillStyle = '#ebebe8' // ~0.92 matte roughness under grass
  rg.fillRect(0, 0, 1024, 1024)

  const W = 320, H = 340
  const px = (X, sz = S) => ((X + W / 2) / W) * sz
  const pz = (Z, sz = S) => ((Z + H / 2) / H) * sz

  // Deep earthy loam base beneath the 3D grass carpet (gives rich natural root AO instead of flat neon green!)
  g.fillStyle = b.grassRoot || '#2d3b1a'
  g.fillRect(0, 0, S, S)
  const rnd = mulberry(17)

  // Organic macro soil & moss variation patches
  for (let i = 0; i < 240; i++) {
    const x = rnd() * S, y = rnd() * S, r = 35 + rnd() * 175
    const grad = g.createRadialGradient(x, y, 0, x, y, r)
    const col = rnd() < 0.45 ? b.grass2 : (rnd() < 0.78 ? b.grass : b.soil)
    grad.addColorStop(0, hexA(col, 0.55))
    grad.addColorStop(1, hexA(col, 0))
    g.fillStyle = grad
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }

  // Winding trampled mud & earth battle road + damp specular puddles (like Image 1's mud clearing!)
  g.lineCap = 'round'; bg.lineCap = 'round'; rg.lineCap = 'round'
  const strokeMap = (ctx, sz, pts, w, style) => {
    ctx.strokeStyle = style
    ctx.lineWidth = w * (sz / S)
    ctx.beginPath()
    pts.forEach(([X, Z], i) => (i ? ctx.lineTo(px(X, sz), pz(Z, sz)) : ctx.moveTo(px(X, sz), pz(Z, sz))))
    ctx.stroke()
  }
  const main = []
  for (let z = -84; z <= 84; z += 5) main.push([Math.sin(z * 0.055) * 7.5 + Math.cos(z * 0.13) * 2.2, z])
  strokeMap(g, S, main, 150, hexA(b.soil, 0.55))
  strokeMap(g, S, main, 112, hexA(b.path, 0.85))
  strokeMap(g, S, main, 64, hexA(b.pathWet, 0.72))
  // Slightly depressed mud rut in bump map + glossy damp mud in roughness map!
  strokeMap(bg, 1024, main, 115, 'rgba(90,90,90,0.65)')
  strokeMap(bg, 1024, main, 58, 'rgba(62,62,62,0.7)')
  strokeMap(rg, 1024, main, 110, 'rgba(165,165,165,0.75)')
  strokeMap(rg, 1024, main, 56, 'rgba(82,82,82,0.88)') // low roughness ~0.32 wet mud gleam!

  const side = []
  for (let z = -44; z <= 44; z += 6) side.push([-27 + Math.sin(z * 0.08) * 7, z])
  strokeMap(g, S, side, 62, hexA(b.path, 0.55))
  strokeMap(g, S, side, 32, hexA(b.pathWet, 0.45))
  strokeMap(rg, 1024, side, 34, 'rgba(110,110,110,0.7)')

  // Organic mud clearings / puddles along the battlefront
  for (let i = 0; i < 28; i++) {
    const Z = -62 + rnd() * 124
    const X = Math.sin(Z * 0.055) * 7.5 + (rnd() - 0.5) * 14
    const rad = 28 + rnd() * 68
    const grd = g.createRadialGradient(px(X), pz(Z), 0, px(X), pz(Z), rad)
    grd.addColorStop(0, hexA(b.pathWet, 0.72))
    grd.addColorStop(0.65, hexA(b.path, 0.42))
    grd.addColorStop(1, hexA(b.path, 0))
    g.fillStyle = grd
    g.fillRect(px(X) - rad, pz(Z) - rad, rad * 2, rad * 2)

    const rr = rad * 0.5
    const rGrd = rg.createRadialGradient(px(X, 1024), pz(Z, 1024), 0, px(X, 1024), pz(Z, 1024), rr)
    rGrd.addColorStop(0, 'rgba(65,65,65,0.85)')
    rGrd.addColorStop(1, 'rgba(180,180,180,0)')
    rg.fillStyle = rGrd
    rg.fillRect(px(X, 1024) - rr, pz(Z, 1024) - rr, rr * 2, rr * 2)
  }

  // Castle forecourts
  for (const Z of [-66, 66]) {
    const grad = g.createRadialGradient(px(0), pz(Z), 0, px(0), pz(Z), 210)
    grad.addColorStop(0, hexA(b.path, 0.9))
    grad.addColorStop(0.6, hexA(b.soil, 0.5))
    grad.addColorStop(1, hexA(b.path, 0))
    g.fillStyle = grad
    g.fillRect(0, pz(Z) - 220, S, 440)
  }

  // Soil clods, pebbles, and micro relief grain across bump & albedo
  for (let i = 0; i < 1600; i++) {
    const X = (rnd() - 0.5) * W, Z = (rnd() - 0.5) * H
    const sz = 1.2 + rnd() * 3.6
    g.fillStyle = hexA(rnd() < 0.45 ? '#b8a98c' : '#261e14', 0.28 + rnd() * 0.25)
    g.beginPath(); g.arc(px(X), pz(Z), sz, 0, 7); g.fill()
    bg.fillStyle = rnd() < 0.6 ? 'rgba(215,215,215,0.45)' : 'rgba(50,50,50,0.4)'
    bg.beginPath(); bg.arc(px(X, 1024), pz(Z, 1024), sz * 0.65, 0, 7); bg.fill()
  }
  for (let i = 0; i < 22000; i++) {
    const x = rnd() * S, y = rnd() * S
    const col = rnd() < 0.5 ? b.grass2 : b.grass
    g.strokeStyle = hexA(col, 0.38)
    g.lineWidth = 1.0 + rnd() * 1.4
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + (rnd() - 0.5) * 5, y - 3 - rnd() * 6)
    g.stroke()
  }

  // Subtle tactical boundary markers
  g.strokeStyle = 'rgba(255,244,214,0.11)'
  g.lineWidth = 5
  g.setLineDash([20, 20])
  g.strokeRect(px(-50), pz(-65), px(50) - px(-50), pz(65) - pz(-65))
  g.setLineDash([])

  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const bumpMap = new THREE.CanvasTexture(bCanvas)
  const roughnessMap = new THREE.CanvasTexture(rCanvas)
  return { map, bumpMap, roughnessMap }
}

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`
}
function mulberry(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Builds either a loaded Tripo GLB model (normalized to height=1, feet at y=0, facing +Z) or the procedural fallback.
function buildVisualModel(world, sp, evoVis = null) {
  const rec = world.glbModels?.[sp]
  if (!rec) return buildMonster(sp, evoVis)

  const root = new THREE.Group()
  const body = new THREE.Group()
  body.userData.base = body.position.clone()
  root.add(body)

  const clone = rec.scene.clone(true)
  const mats = []
  clone.traverse((o) => {
    if (!o.isMesh) return
    o.castShadow = true
    o.receiveShadow = false
    const list = Array.isArray(o.material) ? o.material : [o.material]
    const cloned = list.map((m) => {
      const c = m.clone()
      if (!c.emissive) c.emissive = new THREE.Color(0x000000)
      c.userData.baseEmissive = c.emissive.clone()
      c.userData.baseEI = c.emissiveIntensity ?? 0
      mats.push(c)
      return c
    })
    o.material = Array.isArray(o.material) ? cloned : cloned[0]
  })
  body.add(clone)

  // Attach subtle glowing ★2-★5 evolution aura/halo/orbs above or behind the Tripo model!
  if (evoVis) {
    const accCol = evoVis.accent || 0xffd25a
    const acc2Col = evoVis.accent2 || 0x7ef6ff
    const haloMat = new THREE.MeshStandardMaterial({ color: accCol, emissive: accCol, emissiveIntensity: 0.75, roughness: 0.25, metalness: 0.3 })
    haloMat.userData.baseEmissive = haloMat.emissive.clone()
    haloMat.userData.baseEI = haloMat.emissiveIntensity
    mats.push(haloMat)
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.03, 10, 28), haloMat)
    halo.rotation.x = Math.PI / 2
    halo.position.set(0, 1.08, 0)
    body.add(halo)
    if (evoVis.star5 || evoVis.ultimate) {
      const orbMat = new THREE.MeshStandardMaterial({ color: acc2Col, emissive: acc2Col, emissiveIntensity: 0.9, roughness: 0.2 })
      orbMat.userData.baseEmissive = orbMat.emissive.clone()
      orbMat.userData.baseEI = orbMat.emissiveIntensity
      mats.push(orbMat)
      const count = evoVis.ultimate ? 6 : 3
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), orbMat)
        orb.position.set(Math.cos(a) * 0.42, 0.62 + Math.sin(a) * 0.22, -0.32)
        body.add(orb)
      }
    }
  }

  return { root, parts: { body }, info: { height: 1.0, glb: true }, mats }
}

// ------------------------------------------------------------------ unit view
class UnitView {
  constructor(world, u) {
    this.world = world
    this.u = u
    const evoVis = getEvo(u.sp, u.evo)?.vis || null
    const m = buildVisualModel(world, u.sp, evoVis)
    this.m = m
    this.pivot = new THREE.Group()
    const evoBoost = evoVis ? 1.12 : 1
    this.scale = (VIS_HEIGHT[u.sp] * evoBoost) / m.info.height
    m.root.scale.setScalar(this.scale)
    this.pivot.add(m.root)
    this.height = VIS_HEIGHT[u.sp] * evoBoost
    const teamCol = u.side === 0 ? PLAYER_COL : ENEMY_COL
    // team ring under the feet
    const ringR = Math.max(1.6, u.r * 0.95)
    this.ring = new THREE.Mesh(new THREE.RingGeometry(ringR * 0.82, ringR, 40), new THREE.MeshBasicMaterial({ color: teamCol, transparent: true, opacity: 0.85, depthWrite: false }))
    this.ring.rotation.x = -Math.PI / 2
    this.ring.position.y = 0.08
    this.ring.renderOrder = 1
    this.pivot.add(this.ring)
    this.buffRing = new THREE.Mesh(new THREE.RingGeometry(ringR * 1.05, ringR * 1.35, 40), new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending }))
    this.buffRing.rotation.x = -Math.PI / 2
    this.buffRing.position.y = 0.1
    this.pivot.add(this.buffRing)
    // Dramatic 3D Charge Aura Assembly (forward wind-lance cone + core tip + swirling speed rings + ground wake)
    this.chargeFx = new THREE.Group()
    const isP = u.side === 0
    this.chargeCone = new THREE.Mesh(world.chargeConeGeo, isP ? world.chargeConeMatP : world.chargeConeMatE)
    this.chargeCone.scale.set(u.r * 1.35, this.height * 0.88, u.r * 2.55)
    this.chargeCone.position.set(0, this.height * 0.5, u.r * 0.45)
    this.chargeCone.renderOrder = 5
    this.chargeCore = new THREE.Mesh(world.chargeCoreGeo, isP ? world.chargeCoreMatP : world.chargeCoreMatE)
    this.chargeCore.scale.set(u.r * 0.72, this.height * 0.52, u.r * 1.75)
    this.chargeCore.position.set(0, this.height * 0.5, u.r * 0.75)
    this.chargeCore.renderOrder = 6
    this.chargeRing1 = new THREE.Mesh(world.chargeRingGeo, isP ? world.chargeCoreMatP : world.chargeCoreMatE)
    this.chargeRing1.scale.setScalar(u.r * 1.15)
    this.chargeRing1.position.set(0, this.height * 0.5, u.r * 0.2)
    this.chargeRing2 = new THREE.Mesh(world.chargeRingGeo, isP ? world.chargeConeMatP : world.chargeConeMatE)
    this.chargeRing2.scale.setScalar(u.r * 1.45)
    this.chargeRing2.position.set(0, this.height * 0.5, -u.r * 0.8)
    this.chargeGround = new THREE.Mesh(new THREE.RingGeometry(ringR * 0.9, ringR * 1.65, 36), new THREE.MeshBasicMaterial({ color: isP ? 0x26ecff : 0xff7a29, transparent: true, opacity: 0.78, depthWrite: false }))
    this.chargeGround.rotation.x = -Math.PI / 2
    this.chargeGround.position.y = 0.16
    this.chargeGround.renderOrder = 3
    this.chargeFx.add(this.chargeCone, this.chargeCore, this.chargeRing1, this.chargeRing2, this.chargeGround)
    this.chargeFx.visible = false
    this.pivot.add(this.chargeFx)

    // Unmistakable 3D Frontal Spear Aura (槍オーラ / 槍ぶすま) — visible ONLY when pikeReady(u) (vanishes in melee!)
    this.spearFx = new THREE.Group()
    const spFanMat = isP ? world.spearFanMatP : world.spearFanMatE
    const spEdgeMat = isP ? world.spearEdgeMatP : world.spearEdgeMatE
    const spLanceMat = isP ? world.spearLanceMatP : world.spearLanceMatE
    this.spearFan = new THREE.Mesh(world.spearFanGeo, spFanMat)
    this.spearFan.position.y = 0.18
    this.spearFan.renderOrder = 3
    this.spearEdge = new THREE.Mesh(world.spearEdgeGeo, spEdgeMat)
    this.spearEdge.position.y = 0.22
    this.spearEdge.renderOrder = 4
    this.spearFx.add(this.spearFan, this.spearEdge)
    this.spearLances = []
    for (const ang of [-0.42, 0, 0.42]) {
      const lg = new THREE.Group()
      lg.rotation.y = ang
      const shaft = new THREE.Mesh(world.spearShaftGeo, spEdgeMat)
      const tip = new THREE.Mesh(world.spearTipGeo, spLanceMat)
      shaft.position.set(0, this.height * 0.42, 0.5)
      tip.position.set(0, this.height * 0.42, 0.92)
      shaft.renderOrder = 5
      tip.renderOrder = 6
      lg.add(shaft, tip)
      this.spearFx.add(lg)
      this.spearLances.push(lg)
    }
    this.spearFx.visible = false
    this.pivot.add(this.spearFx)
    // dizzy stars
    this.stars = new THREE.Group()
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Mesh(world.starGeo, world.starMat)
      s.position.set(Math.cos((i * Math.PI * 2) / 3) * 0.9, 0, Math.sin((i * Math.PI * 2) / 3) * 0.9)
      this.stars.add(s)
    }
    this.stars.position.y = this.height + 0.6
    this.stars.visible = false
    this.pivot.add(this.stars)
    this.pivot.position.set(fx(u.x), 0, fz(u.y))
    this.pivot.rotation.y = u.face
    this.phase = Math.random() * 10
    this.spin = 0
    this.dodgeT = 0
    this.popT = 0
    this.poofT = 0
    this.impactT = 0
    this.recoilT = 0
    this.hpFlashT = 0
    this.ghost = false
    this.face = u.face
    world.unitLayer.add(this.pivot)
    // HP bar (HTML)
    const el = document.createElement('div')
    el.className = 'hpb ' + (u.side === 0 ? 'p' : 'e') + (u.boss ? ' boss' : '')
    el.innerHTML = '<i></i>'
    world.overlay.appendChild(el)
    this.hpEl = el
    this.hpFill = el.firstChild
    this.lastHp = -1
  }

  setGhost(on) {
    if (this.ghost === on) return
    this.ghost = on
    for (const mat of this.m.mats) {
      mat.transparent = on
      mat.opacity = on ? 0.45 : 1
      mat.needsUpdate = true
    }
  }

  update(dt, t) {
    const u = this.u
    const p = this.pivot
    const parts = this.m.parts
    if (!u.alive) {
      if (this.poofT > 0) {
        this.poofT -= dt
        const k = Math.max(0, this.poofT / 0.35)
        p.scale.setScalar(k)
        p.visible = k > 0.02
      } else p.visible = false
      this.hpEl.style.display = 'none'
      return
    }
    p.visible = true
    if (this.popT > 0) {
      this.popT -= dt
      const k = 1 - Math.max(0, this.popT / 0.45)
      p.scale.setScalar(easeOutBack(k))
    } else p.scale.setScalar(1)
    const tx = fx(u.x), tz = fz(u.y)
    p.position.x += (tx - p.position.x) * Math.min(1, dt * 20)
    p.position.z += (tz - p.position.z) * Math.min(1, dt * 20)
    // facing (shortest turn)
    let d = u.face - this.face
    while (d > Math.PI) d -= Math.PI * 2
    while (d < -Math.PI) d += Math.PI * 2
    this.face += d * Math.min(1, dt * 10)
    if (this.spin > 0) this.spin = Math.max(0, this.spin - dt * 2.6)
    p.rotation.y = this.face + easeInOut(this.spin) * Math.PI * 2
    const move = Math.min(1.4, u.moveAmt)
    this.phase += dt * (5 + 9 * move)
    const s = Math.sin(this.phase)
    const body = parts.body
    const lunge = u.lungeT > 0 ? Math.sin((u.lungeT / 0.25) * Math.PI) : 0
    const stun = u.stunT > 0
    if (this.impactT > 0) this.impactT = Math.max(0, this.impactT - dt)
    if (this.recoilT > 0) this.recoilT = Math.max(0, this.recoilT - dt)
    if (this.hpFlashT > 0) {
      this.hpFlashT = Math.max(0, this.hpFlashT - dt)
      if (this.hpFlashT <= 0) this.hpEl.classList.remove('hit')
    }
    const imp = this.impactT > 0 ? Math.sin((this.impactT / 0.34) * Math.PI) : 0
    const rec = this.recoilT > 0 ? Math.sin((this.recoilT / 0.52) * Math.PI) : 0
    const recHit = this.recoilT > 0.36 ? (this.recoilT - 0.36) / 0.16 : 0

    body.position.x = recHit > 0 ? Math.sin(t * 110) * 0.28 * recHit : 0
    body.position.y = Math.abs(s) * 0.09 * move + Math.sin(t * 3 + this.phase * 0.1) * 0.015 + rec * 0.95
    body.position.z = lunge * 0.22 + imp * 0.52 - rec * 0.36
    body.rotation.x = 0.12 * move + (u.charging ? 0.3 : 0) + lunge * 0.18 + imp * 0.42 - rec * 0.88 + (stun ? Math.sin(t * 9) * 0.08 : 0)
    body.rotation.z = stun ? Math.sin(t * 7) * 0.12 : Math.sin(this.phase * 0.5) * 0.04 * move + rec * 0.32
    const squash = 1 + Math.sin(t * 3.2 + this.phase * 0.07) * 0.025 - Math.abs(s) * 0.04 * move - rec * 0.38 - imp * 0.18
    const stretchZ = 1 + imp * 0.48 - rec * 0.15
    body.scale.set(1 / Math.sqrt(Math.max(0.45, squash)), Math.max(0.55, squash), (1 / Math.sqrt(Math.max(0.45, squash))) * stretchZ)
    const legs = this.m.info.legs || []
    if (this.m.info.quad) {
      const a = s * 0.75 * Math.min(1, move + 0.05)
      if (parts.legFL) { parts.legFL.rotation.x = a; parts.legBR.rotation.x = a; parts.legFR.rotation.x = -a; parts.legBL.rotation.x = -a }
    } else if (legs.length === 2) {
      const a = s * 0.7 * Math.min(1, move + 0.03)
      parts[legs[0]].rotation.x = a
      parts[legs[1]].rotation.x = -a
    }
    if (parts.armL) {
      parts.armL.rotation.x = -s * 0.5 * move + Math.sin(t * 2.5) * 0.05
      parts.armR.rotation.x = s * 0.5 * move - lunge * 1.3 + Math.sin(t * 2.5 + 1) * 0.05
      parts.armL.rotation.z = stun ? 0.6 : 0
    }
    if (parts.weapon) parts.weapon.rotation.x = lunge * 1.2 + (u.type === 'spear' && move < 0.3 ? 0.9 : 0)
    if (parts.tail) parts.tail.rotation.y = Math.sin(t * 7 + this.phase) * 0.35
    if (parts.head) parts.head.rotation.x = Math.sin(t * 2.1 + this.phase * 0.2) * 0.05 - lunge * 0.15
    // flash / ghost / charge impact glow
    const flash = u.flash > 0
    this.dodgeT -= dt
    this.setGhost(this.dodgeT > 0)
    for (const mat of this.m.mats) {
      if (this.dodgeT > 0) { mat.emissive.setRGB(0.25, 0.8, 1); mat.emissiveIntensity = 0.6 + Math.sin(t * 30) * 0.2 }
      else if (flash) { mat.emissive.setRGB(1, 0.96, 0.78); mat.emissiveIntensity = 1.4 }
      else if (this.impactT > 0.12) { mat.emissive.setRGB(0.45, 0.95, 1); mat.emissiveIntensity = 0.9 }
      else if (u.invT > 0) { mat.emissive.setRGB(1, 1, 0.8); mat.emissiveIntensity = 0.25 + Math.sin(t * 20) * 0.15 }
      else { mat.emissive.copy(mat.userData.baseEmissive); mat.emissiveIntensity = mat.userData.baseEI }
    }
    // 3D Charge Aura Assembly animation (unmistakable forward wind cone + spinning rings)
    this.chargeFx.visible = u.charging
    if (u.charging) {
      const pulse = 1 + Math.sin(t * 28) * 0.09
      this.chargeCone.rotation.z += dt * 16
      this.chargeCone.scale.set(u.r * 1.38 * pulse, this.height * 0.9 * pulse, u.r * 2.65)
      this.chargeCore.rotation.z -= dt * 22
      const r1k = (t * 3.8) % 1
      const r2k = (t * 3.8 + 0.5) % 1
      this.chargeRing1.position.z = u.r * (1.2 - r1k * 2.8)
      this.chargeRing1.scale.setScalar(u.r * (0.65 + r1k * 1.15))
      this.chargeRing2.position.z = u.r * (1.2 - r2k * 2.8)
      this.chargeRing2.scale.setScalar(u.r * (0.65 + r2k * 1.15))
      this.chargeGround.scale.setScalar(0.95 + Math.sin(t * 20) * 0.12)
    }
    // 3D Frontal Spear Aura (槍オーラ): visible ONLY when pikeReady(u) — immediately disappears in melee (乱戦)!
    const b = this.world.battle
    const spearOn = !!(b && canPike(u) && b.pikeReady(u))
    this.spearFx.visible = spearOn
    if (spearOn) {
      const reach = b.pikeReach(u)
      const pulse = 1 + Math.sin(t * 10) * 0.045
      this.spearFan.scale.set(reach * pulse, 1, reach * pulse)
      this.spearEdge.scale.set(reach * pulse, 1, reach * pulse)
      this.spearLances.forEach((lg, idx) => {
        const thrust = Math.sin(t * 11 + idx * 1.4) * 0.12
        lg.scale.set(1, 1, reach * (0.94 + thrust * 0.15))
      })
    }
    this.stars.visible = stun
    if (stun) this.stars.rotation.y += dt * 5
    // buff ring
    let bc = null
    for (const b of u.buffs) {
      if (b.k === 'atk' || b.k === 'castle') bc = 0xffc94a
      else if (b.k === 'def' && !bc) bc = 0x6ab8ff
      else if ((b.k === 'spd' || b.k === 'chargeDmg') && !bc) bc = 0x5ef0ff
      else if (b.k === 'pike' && !bc) bc = 0xff9a4a
      else if (b.k === 'regen' && !bc) bc = 0x7af08a
    }
    if (u.danceT > 0) {
      bc = u.danceKind === 'curseDance' ? 0xd946ef : 0xff85c8
      body.rotation.y = Math.sin(t * 7.5) * 0.55
      body.position.y = body.userData.base.y + Math.abs(Math.sin(t * 6.5)) * 0.14
    } else {
      body.rotation.y = 0
    }
    if (bc) {
      this.buffRing.material.color.setHex(bc)
      this.buffRing.material.opacity = 0.55 + Math.sin(t * 6) * 0.25
      this.buffRing.rotation.z += dt
    } else this.buffRing.material.opacity = 0
    // HP bar
    if (u.hp !== this.lastHp) {
      this.lastHp = u.hp
      this.hpFill.style.width = Math.max(0, (u.hp / u.maxHp) * 100).toFixed(1) + '%'
      this.hpEl.classList.toggle('low', u.hp < u.maxHp * 0.3)
    }
  }

  placeHp(cam, w, h) {
    if (!this.u.alive) return
    const v = this.world._v.set(this.pivot.position.x, this.height * this.pivot.scale.y + 0.9, this.pivot.position.z).project(cam)
    if (v.z > 1 || v.x < -1.2 || v.x > 1.2 || v.y < -1.2 || v.y > 1.2) { this.hpEl.style.display = 'none'; return }
    this.hpEl.style.display = 'block'
    this.hpEl.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px) translate(-50%, -100%)`
  }

  dispose() {
    this.world.unitLayer.remove(this.pivot)
    this.hpEl.remove()
    if (!this.m.info.glb) {
      const shared = new Set([
        this.world.chargeConeGeo, this.world.chargeCoreGeo, this.world.chargeRingGeo, this.world.starGeo,
        this.world.spearFanGeo, this.world.spearEdgeGeo, this.world.spearShaftGeo, this.world.spearTipGeo,
      ])
      this.pivot.traverse((o) => { if (o.isMesh && !shared.has(o.geometry)) o.geometry.dispose() })
    }
    this.m.mats.forEach((m) => m.dispose())
  }
}

function easeOutBack(k) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2) }
function easeInOut(k) { return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2 }

// ------------------------------------------------------------------ world
export class World {
  constructor(canvas, overlay) {
    this.canvas = canvas
    this.overlay = overlay
    this._v = new THREE.Vector3()
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
    r.outputColorSpace = THREE.SRGBColorSpace
    r.toneMapping = THREE.ACESFilmicToneMapping
    r.toneMappingExposure = 1.08
    r.shadowMap.enabled = true
    r.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer = r
    const scene = new THREE.Scene()
    this.scene = scene
    const pm = new THREE.PMREMGenerator(r)
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environmentIntensity = 0.52
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.5, 900)
    this.camera.position.set(0, 30, 90)
    this.hemi = new THREE.HemisphereLight(0xdde6f5, 0x3b311e, 0.92)
    scene.add(this.hemi)
    // Cinematic raking golden-hour sun from ahead-right for warm rim light, grass translucency & rich long shadows!
    const sun = new THREE.DirectionalLight(0xffdfaa, 3.0)
    sun.position.set(66, 48, -56)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    const sc = sun.shadow.camera
    sc.left = -88; sc.right = 88; sc.top = 98; sc.bottom = -98; sc.near = 10; sc.far = 280
    sun.shadow.bias = -0.0005
    sun.shadow.normalBias = 0.35
    sun.shadow.radius = 3.5
    scene.add(sun)
    scene.add(sun.target)
    this.sun = sun

    // Atmospheric Rayleigh/Mie golden-hour sky dome with solar aureole glow
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        top: { value: new THREE.Color(0x3d5f8f) },
        mid: { value: new THREE.Color(0x8ea9c4) },
        bottom: { value: new THREE.Color(0xe8c396) },
        sunCol: { value: new THREE.Color(0xffe6b8) },
        sunDir: { value: new THREE.Vector3(66, 48, -56).normalize() },
      },
      vertexShader: 'varying vec3 vP; void main(){ vP=(modelMatrix*vec4(position,1.0)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.0); }',
      fragmentShader: `
        uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; uniform vec3 sunCol; uniform vec3 sunDir;
        varying vec3 vP;
        void main(){
          vec3 dir = normalize(vP - cameraPosition);
          float h = dir.y;
          vec3 col = mix(bottom, mid, smoothstep(-0.04, 0.18, h));
          col = mix(col, top, smoothstep(0.14, 0.62, h));
          float mu = max(0.0, dot(dir, normalize(sunDir)));
          col += sunCol * (pow(mu, 7.0) * 0.28 + pow(mu, 64.0) * 0.55 + pow(mu, 420.0) * 1.35);
          float haze = exp(-max(0.0, h) * 9.5);
          col = mix(col, bottom * 1.06, haze * 0.45);
          gl_FragColor = vec4(col, 1.0);
        }`,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    })
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(620, 32, 20), this.skyMat)
    this.sky.renderOrder = -1
    scene.add(this.sky)
    scene.fog = new THREE.FogExp2(0xd9b88f, 0.0042)

    this.envLayer = new THREE.Group()
    this.unitLayer = new THREE.Group()
    this.fxLayer = new THREE.Group()
    scene.add(this.envLayer, this.unitLayer, this.fxLayer)

    this.glow = new Particles(scene, 2800, true)
    this.puff = new Particles(scene, 1800, false)
    this.streaks = new SparkStreaks(scene, 950)
    this.grassMat = null
    this.vfx = new ManekiVfx(this.fxLayer, this.glow, this.puff)
    this.movieDirector = new TacticMovieDirector(this)
    this.movieCam = null
    this.tacticMovie = null
    this.rangePreviewGroup = null
    this.rangePreviewKey = ''

    // Post-processing HDR Bloom pipeline (UnrealBloomPass makes fire, sparks, arrows & spells genuinely glow!)
    try {
      const comp = new EffectComposer(r)
      this.renderPass = new RenderPass(scene, this.camera)
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.36, 0.62, 0.84)
      this.outputPass = new OutputPass()
      comp.addPass(this.renderPass)
      comp.addPass(this.bloomPass)
      comp.addPass(this.outputPass)
      this.composer = comp
    } catch (err) {
      console.warn('[World] Postprocessing fallback to direct render:', err)
      this.composer = null
    }

    // shared fx resources (high-visibility 3D charge wind-lance cone + rings + impact burst shapes)
    this.auraTex = auraTexture()
    this.chargeConeGeo = new THREE.ConeGeometry(1, 1.5, 20, 1, true)
    this.chargeConeGeo.rotateX(Math.PI / 2)
    this.chargeCoreGeo = new THREE.ConeGeometry(0.65, 1.35, 14, 1, true)
    this.chargeCoreGeo.rotateX(Math.PI / 2)
    this.chargeRingGeo = new THREE.TorusGeometry(0.95, 0.09, 8, 24)
    this.chargeConeMatP = new THREE.MeshBasicMaterial({ color: 0x22e8ff, map: this.auraTex, transparent: true, opacity: 0.78, depthWrite: false, side: THREE.DoubleSide })
    this.chargeConeMatE = new THREE.MeshBasicMaterial({ color: 0xff6e26, map: this.auraTex, transparent: true, opacity: 0.78, depthWrite: false, side: THREE.DoubleSide })
    this.chargeCoreMatP = new THREE.MeshBasicMaterial({ color: 0xd8fdff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    this.chargeCoreMatE = new THREE.MeshBasicMaterial({ color: 0xffe0a6, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    this.burstSphereGeo = new THREE.IcosahedronGeometry(1, 1)
    this.burstSlashGeo = new THREE.TorusGeometry(1, 0.12, 8, 28, Math.PI * 1.4)
    this.burstSpikeGeo = new THREE.ConeGeometry(0.24, 1.8, 8)
    this.burstSpikeGeo.translate(0, 0.9, 0)
    this.burstSpikeGeo.rotateX(Math.PI / 2)
    this.bursts = []

    // Shared 3D Frontal Spear Aura geometries (±58° sector pointing along +Z!)
    const arc = 1.02 * 2
    this.spearFanGeo = new THREE.CircleGeometry(1, 24, Math.PI / 2 - arc / 2, arc)
    this.spearFanGeo.rotateX(-Math.PI / 2)
    this.spearFanGeo.rotateY(Math.PI) // aligns CircleGeometry +Y(now -Z) to +Z forward!
    this.spearEdgeGeo = new THREE.RingGeometry(0.84, 1.0, 24, 1, Math.PI / 2 - arc / 2, arc)
    this.spearEdgeGeo.rotateX(-Math.PI / 2)
    this.spearEdgeGeo.rotateY(Math.PI)
    this.spearShaftGeo = new THREE.CylinderGeometry(0.08, 0.12, 0.85, 8)
    this.spearShaftGeo.rotateX(Math.PI / 2)
    this.spearTipGeo = new THREE.ConeGeometry(0.32, 0.45, 8)
    this.spearTipGeo.rotateX(Math.PI / 2)
    this.spearFanMatP = new THREE.MeshBasicMaterial({ color: 0x38d9ff, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide })
    this.spearFanMatE = new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide })
    this.spearEdgeMatP = new THREE.MeshBasicMaterial({ color: 0x9ef6ff, transparent: true, opacity: 0.88, depthWrite: false, side: THREE.DoubleSide })
    this.spearEdgeMatE = new THREE.MeshBasicMaterial({ color: 0xff8a30, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide })
    this.spearLanceMatP = new THREE.MeshBasicMaterial({ color: 0xfff6b8, transparent: true, opacity: 0.95, depthWrite: false })
    this.spearLanceMatE = new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.95, depthWrite: false })
    const starShape = new THREE.Shape()
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2, rr = i % 2 ? 0.18 : 0.42
      i ? starShape.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : starShape.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
    }
    this.starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.12, bevelEnabled: false })
    this.starMat = new THREE.MeshBasicMaterial({ color: 0xffe066 })
    // Flashy multi-arrow volley meshes & glowing energy trails (shared geometries/materials for 60fps!)
    this.arrowGeoS = new THREE.CylinderGeometry(0.11, 0.13, 2.8, 6).rotateX(Math.PI / 2)
    this.arrowGeoT = new THREE.ConeGeometry(0.32, 0.85, 6).rotateX(Math.PI / 2).translate(0, 0, 1.65)
    this.arrowGeoFletch = new THREE.ConeGeometry(0.34, 0.85, 4).rotateX(-Math.PI / 2).translate(0, 0, -1.45)
    this.arrowGeoTrail = new THREE.ConeGeometry(0.28, 6.2, 6, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -4.3)
    this.arrowMats = {
      player: {
        shaft: new THREE.MeshBasicMaterial({ color: 0xffe478 }),
        tip: new THREE.MeshBasicMaterial({ color: 0xffffff }),
        fletch: new THREE.MeshBasicMaterial({ color: 0x5ae2ff }),
        trail: new THREE.MeshBasicMaterial({ color: 0x70e4ff, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      },
      enemy: {
        shaft: new THREE.MeshBasicMaterial({ color: 0xffa060 }),
        tip: new THREE.MeshBasicMaterial({ color: 0xfff0c8 }),
        fletch: new THREE.MeshBasicMaterial({ color: 0xff4c3b }),
        trail: new THREE.MeshBasicMaterial({ color: 0xff6b3d, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      },
      heavy: {
        shaft: new THREE.MeshBasicMaterial({ color: 0xfff2a6 }),
        tip: new THREE.MeshBasicMaterial({ color: 0xffffff }),
        fletch: new THREE.MeshBasicMaterial({ color: 0xff9422 }),
        trail: new THREE.MeshBasicMaterial({ color: 0xffb830, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      },
      paralyze: {
        shaft: new THREE.MeshBasicMaterial({ color: 0x4ef6ff }),
        tip: new THREE.MeshBasicMaterial({ color: 0xffffff }),
        fletch: new THREE.MeshBasicMaterial({ color: 0xb66eff }),
        trail: new THREE.MeshBasicMaterial({ color: 0x26ecff, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      },
    }
    this.arrowImpacts = []
    this.orbMat = new THREE.MeshBasicMaterial({ color: 0xd9a0ff })
    this.orbGeo = new THREE.SphereGeometry(0.45, 12, 8)
    this.projMeshes = new Map()
    this.tgMeshes = new Map()
    this.zoneMeshes = new Map()
    this.shockwaves = []
    this.dmgPool = []
    this.dmgActive = []
    this.views = new Map()
    this.glbModels = {}
    this.mode = 'diorama'
    this.camFocus = new THREE.Vector3(0, 0, 20)
    this.camPos = new THREE.Vector3(0, 30, 80)
    this.camDist = 40
    this.shake = 0
    this.shakeDir = new THREE.Vector2(1, 0)
    this.chargeCam = null
    this.camRoll = 0
    this.hitstop = 0
    this.cut = null
    this.time = 0
    this.forts = []
    this.biome = null
    this.resize()
  }

  resize() {
    const w = Math.max(1, this.canvas.clientWidth), h = Math.max(1, this.canvas.clientHeight)
    if (w === this.w && h === this.h) return
    this.w = w; this.h = h
    this.renderer.setSize(w, h, false)
    const pr = this.renderer.getPixelRatio()
    if (this.composer) {
      this.composer.setPixelRatio(pr)
      this.composer.setSize(w, h)
    }
    if (this.bloomPass) this.bloomPass.setSize(w, h)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.glow.mat.uniforms.scale.value = h * 0.92 * pr
    this.puff.mat.uniforms.scale.value = h * 0.95 * pr
  }

  // -------------------------------------------------------------- environment
  setBiome(name) {
    if (this.biome === name) return
    this.biome = name
    const b = BIOME[name]
    // dispose old
    this.grassMat = null
    this.envLayer.traverse((o) => {
      if (o.isMesh || o.isInstancedMesh) {
        o.geometry.dispose()
        const mats = Array.isArray(o.material) ? o.material : [o.material]
        for (const m of mats) {
          if (!m) continue
          if (m.map) m.map.dispose()
          if (m.bumpMap) m.bumpMap.dispose()
          if (m.roughnessMap) m.roughnessMap.dispose()
          m.dispose()
        }
      }
    })
    this.envLayer.clear()
    this.forts = []
    this.skyMat.uniforms.top.value.setHex(b.sky[0])
    this.skyMat.uniforms.mid.value.setHex(b.skyMid || b.sky[0])
    this.skyMat.uniforms.bottom.value.setHex(b.sky[1])
    this.skyMat.uniforms.sunCol.value.setHex(b.sun)
    this.skyMat.uniforms.sunDir.value.copy(this.sun.position).normalize()
    this.scene.fog.color.setHex(b.fog)
    this.sun.color.setHex(b.sun)
    this.sun.intensity = b.sunI
    this.hemi.color.setHex(b.hemi[0])
    this.hemi.groundColor.setHex(b.hemi[1])
    this._baseSkyTop = new THREE.Color(b.sky[0])
    this._baseSkyMid = new THREE.Color(b.skyMid || b.sky[0])
    this._baseSkyBot = new THREE.Color(b.sky[1])
    this._baseFog = new THREE.Color(b.fog)
    this._baseSunI = b.sunI
    this._baseHemiI = 0.92
    this.fireflies = !!b.fireflies
    const rnd = mulberry(name.length * 99 + 3)

    // PBR bumped + damp-roughness terrain
    const gTex = groundTextures(b)
    const groundMat = new THREE.MeshStandardMaterial({
      map: gTex.map,
      bumpMap: gTex.bumpMap,
      bumpScale: 0.42,
      roughnessMap: gTex.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
    })
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(320, 340), groundMat)
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    this.envLayer.add(ground)

    const outer = new THREE.Mesh(
      new THREE.CircleGeometry(620, 48),
      new THREE.MeshStandardMaterial({ color: new THREE.Color(b.grass2).multiplyScalar(0.75), roughness: 1 })
    )
    outer.rotation.x = -Math.PI / 2
    outer.position.y = -0.06
    this.envLayer.add(outer)

    // Dense 36,000-blade GPU wind-animated golden-meadow grass carpet!
    this.buildGrassField(b, rnd)

    // Sculpted craggy field boulders nestled in the grass & perimeter
    this.buildSculptedRocks(b, rnd)

    // Perimeter spruce/conifer & deciduous forest
    const trees = []
    const tryTree = (x, z, s) => {
      if (Math.abs(x) < 53 && Math.abs(z) < 73) return
      if (Math.abs(x) < 64 && Math.abs(z) > 65 && Math.abs(z) < 83) return
      trees.push({ x, z, s, pine: rnd() < b.pineRatio })
    }
    for (let i = 0; i < 640; i++) {
      const x = (rnd() - 0.5) * 310, z = (rnd() - 0.5) * 330
      tryTree(x, z, 0.85 + rnd() * 0.95)
    }
    for (let z = -72; z <= 72; z += 5.8) for (const sgn of [-1, 1]) tryTree(sgn * (55 + rnd() * 7), z + rnd() * 4, 0.78 + rnd() * 0.55)
    this.buildTrees(trees, b, rnd)

    // Layered rolling distant hills + misty conifer ridge silhouettes (like Image 1's background!)
    this.buildHorizonHills(b, rnd)

    // Soft atmospheric high-altitude cloud wisps
    this.clouds = []
    const cMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(b.sky[1]).lerp(new THREE.Color(0xffffff), 0.55),
      roughness: 1, transparent: true, opacity: 0.42, depthWrite: false,
    })
    for (let i = 0; i < 10; i++) {
      const cg = new THREE.Group()
      const n = 4 + Math.floor(rnd() * 4)
      for (let k = 0; k < n; k++) {
        const s = new THREE.Mesh(SPHERE_LO, cMat)
        const r = 8 + rnd() * 10
        s.scale.set(r * 1.8, r * 0.36, r * 1.1)
        s.position.set((k - n / 2) * 9 + rnd() * 3, rnd() * 2, rnd() * 5)
        cg.add(s)
      }
      cg.position.set((rnd() - 0.5) * 520, 82 + rnd() * 38, -120 - rnd() * 280)
      cg.userData.v = 0.8 + rnd() * 1.5
      this.clouds.push(cg)
      this.envLayer.add(cg)
    }

    // Castles
    this.forts = [this.buildFort(0x3b82f6, 1), this.buildFort(0xe0504a, -1)]
  }

  buildGrassField(b, rnd) {
    // 5-segment tapered, gently arched grass blade geometry (10 vertices, 8 triangles per blade)
    const segs = 4
    const geo = new THREE.PlaneGeometry(0.32, 1.0, 1, segs)
    geo.translate(0, 0.5, 0)
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) // 0..1
      const taper = Math.max(0.02, 1.0 - Math.pow(y, 1.35) * 0.96)
      pos.setX(i, pos.getX(i) * taper)
      pos.setZ(i, y * y * 0.24)
    }
    geo.computeVertexNormals()

    const MAX_BLADES = 36000
    const aBlade = new Float32Array(MAX_BLADES * 4)
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uRootCol: { value: new THREE.Color(b.grassRoot || '#2c3b19') },
        uMidCol: { value: new THREE.Color(b.grass) },
        uAltCol: { value: new THREE.Color(b.grass2) },
        uTipCol: { value: new THREE.Color(b.grass3) },
        uSunDir: { value: this.sun.position.clone().normalize() },
        uSunCol: { value: new THREE.Color(b.sun) },
        uFogCol: { value: new THREE.Color(b.fog) },
        uFogDensity: { value: this.scene.fog.density || 0.0042 },
        uFirePos: { value: new THREE.Vector3(0, -100, 0) },
        uFireCol: { value: new THREE.Color(0xff7a22) },
        uFirePow: { value: 0 },
      },
      vertexShader: `
        attribute vec4 aBlade;
        uniform float uTime;
        varying float vH;
        varying float vVar;
        varying float vShade;
        varying vec3 vWorldPos;
        varying vec3 vWNormal;
        void main() {
          vH = clamp(position.y, 0.0, 1.0);
          vVar = aBlade.y;
          vShade = aBlade.w;
          vec4 wp = instanceMatrix * vec4(position, 1.0);
          // Travelling multi-layer wind gusts + per-blade flutter
          float gust = sin(wp.x * 0.085 + uTime * 1.85 + aBlade.x) * cos(wp.z * 0.07 - uTime * 1.35);
          float ripple = sin(wp.x * 0.24 - wp.z * 0.19 + uTime * 3.4 + aBlade.x * 2.1) * 0.38;
          float bend = (gust * 0.72 + ripple + aBlade.z * 0.45) * (vH * vH);
          wp.x += bend * 0.92;
          wp.z += bend * 0.54;
          wp.y -= abs(bend) * 0.18 * vH;
          vWorldPos = wp.xyz;
          vec3 wn = mat3(instanceMatrix) * normal;
          vWNormal = normalize(mix(wn, vec3(0.0, 1.0, 0.0), 0.64));
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uRootCol;
        uniform vec3 uMidCol;
        uniform vec3 uAltCol;
        uniform vec3 uTipCol;
        uniform vec3 uSunDir;
        uniform vec3 uSunCol;
        uniform vec3 uFogCol;
        uniform float uFogDensity;
        uniform float uTime;
        uniform vec3 uFirePos;
        uniform vec3 uFireCol;
        uniform float uFirePow;
        varying float vH;
        varying float vVar;
        varying float vShade;
        varying vec3 vWorldPos;
        varying vec3 vWNormal;
        void main() {
          // Organic patch variation + drifting cloud shadows
          float patchMix = clamp(vVar + 0.25 * sin(vWorldPos.x * 0.07) * cos(vWorldPos.z * 0.065), 0.0, 1.0);
          vec3 mid = mix(uAltCol, uMidCol, patchMix);
          vec3 base = mix(uRootCol, mid, smoothstep(0.0, 0.46, vH));
          base = mix(base, uTipCol, smoothstep(0.38, 1.0, vH) * (0.62 + 0.38 * patchMix));

          float cloud = 0.84 + 0.22 * sin(vWorldPos.x * 0.035 + uTime * 0.22) * cos(vWorldPos.z * 0.032 - uTime * 0.17);
          vec3 N = normalize(vWNormal);
          vec3 L = normalize(uSunDir);
          vec3 V = normalize(cameraPosition - vWorldPos);
          float ndl = max(0.0, dot(N, L)) * 0.68 + 0.38;

          // Golden sun subsurface translucency & blade-tip specular sheen (key look of Image 1!)
          float backLit = pow(max(0.0, dot(V, -L)), 2.8) * vH;
          vec3 H = normalize(L + V);
          float spec = pow(max(0.0, dot(N, H)), 22.0) * vH * 0.28;

          // Root ambient occlusion -> sunlit golden tip
          float ao = mix(0.36, 1.08, smoothstep(0.0, 0.72, vH)) * vShade;
          vec3 col = base * ndl * ao * cloud;
          col += uSunCol * (backLit * 0.48 + spec);

          // Real-time flickering orange fire/spell illumination on surrounding grass blades!
          if (uFirePow > 0.01) {
            vec3 toFire = uFirePos - vWorldPos;
            float fd = length(toFire);
            float atten = uFirePow / (1.0 + fd * fd * 0.045);
            col += uFireCol * atten * (0.35 + 0.65 * vH);
          }

          // Exponential atmospheric horizon fog
          float dist = length(cameraPosition - vWorldPos);
          float fogF = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
          col = mix(col, uFogCol, clamp(fogF, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.DoubleSide,
    })
    this.grassMat = mat

    const mesh = new THREE.InstancedMesh(geo, mat, MAX_BLADES)
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3(), pv = new THREE.Vector3()
    let count = 0
    let attempts = 0
    while (count < MAX_BLADES && attempts < MAX_BLADES * 3) {
      attempts++
      // Concentrate blade density in the playable & camera-visible meadow (-84..84, -92..92)
      const rx = (rnd() - 0.5) + (rnd() - 0.5) * 0.35
      const rz = (rnd() - 0.5) + (rnd() - 0.5) * 0.35
      const x = THREE.MathUtils.clamp(rx * 150, -96, 96)
      const z = THREE.MathUtils.clamp(rz * 168, -104, 104)
      if (Math.abs(z) > 67 && Math.abs(x) < 63) continue // keep inside castle walls clean
      const clear = roadClearance(x, z)
      // Natural feathered mud-to-grass shoreline!
      if (clear < 0.08) continue
      if (rnd() > clear * 1.12) continue

      const clump = 0.72 + 0.42 * Math.sin(x * 0.21 + z * 0.17) * Math.cos(x * 0.13 - z * 0.23)
      const h = (1.05 + rnd() * 1.35) * clump * (0.42 + 0.68 * clear)
      const w = (0.75 + rnd() * 0.55) * (0.75 + 0.3 * clear)
      e.set((rnd() - 0.5) * 0.24, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.24)
      q.setFromEuler(e)
      m4.compose(pv.set(x, -0.04, z), q, sv.set(w, h, w))
      mesh.setMatrixAt(count, m4)
      aBlade[count * 4] = rnd() * Math.PI * 2
      aBlade[count * 4 + 1] = rnd()
      aBlade[count * 4 + 2] = (rnd() - 0.5) * 0.8
      aBlade[count * 4 + 3] = 0.82 + rnd() * 0.32
      count++
    }
    mesh.count = count
    geo.setAttribute('aBlade', new THREE.InstancedBufferAttribute(aBlade, 4))
    mesh.frustumCulled = false
    this.envLayer.add(mesh)

    // Delicate wildflower clusters tucked inside the tall grass (no giant golf balls!)
    const flGeo = new THREE.DodecahedronGeometry(0.14, 0)
    const flMat = new THREE.MeshStandardMaterial({ roughness: 0.65 })
    const fl = new THREE.InstancedMesh(flGeo, flMat, 420)
    const col = new THREE.Color()
    let fi = 0
    for (let i = 0; i < 700 && fi < 420; i++) {
      const x = (rnd() - 0.5) * 140, z = (rnd() - 0.5) * 155
      const clear = roadClearance(x, z)
      if (clear < 0.55) continue
      m4.compose(pv.set(x, 0.95 + rnd() * 0.75, z), q.identity(), sv.set(1.1, 0.65, 1.1).multiplyScalar(0.7 + rnd() * 0.7))
      fl.setMatrixAt(fi, m4)
      col.setHex(b.flowers[Math.floor(rnd() * b.flowers.length)])
      fl.setColorAt(fi++, col)
    }
    fl.count = fi
    this.envLayer.add(fl)
  }

  buildSculptedRocks(b, rnd) {
    // Displace high-subdivision icosahedron with ridged 3D rock noise so boulders look natural & weathered!
    const rockGeo = new THREE.IcosahedronGeometry(1, 2)
    const rp = rockGeo.attributes.position
    for (let i = 0; i < rp.count; i++) {
      const vx = rp.getX(i), vy = rp.getY(i), vz = rp.getZ(i)
      const ridge = 1.0 - Math.abs(Math.sin(vx * 3.1 + vz * 2.4) * Math.cos(vy * 2.7 - vx * 1.9))
      const n2 = Math.sin(vx * 6.4 - vy * 5.2 + vz * 4.7) * 0.08
      const d = 0.76 + ridge * 0.34 + n2
      rp.setXYZ(i, vx * d, (vy < 0 ? vy * 0.55 : vy * 0.88) * d, vz * d)
    }
    rockGeo.computeVertexNormals()

    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x5c574f,
      roughness: 0.88,
      metalness: 0.06,
      flatShading: true,
    })
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, 85)
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), col = new THREE.Color()
    let ri = 0
    // Perimeter & scenic mid-field outcroppings (staying clear of center lane so movement stays smooth)
    for (let i = 0; i < 85; i++) {
      const scenic = i < 14
      const sgn = rnd() < 0.5 ? -1 : 1
      const x = scenic ? sgn * (31 + rnd() * 17) : sgn * (49 + rnd() * 22)
      const z = (rnd() - 0.5) * (scenic ? 112 : 156)
      if (Math.abs(z) > 61 && Math.abs(x) < 20) continue
      e.set((rnd() - 0.5) * 0.35, rnd() * 6.28, (rnd() - 0.5) * 0.35)
      q.setFromEuler(e)
      const s = scenic ? (1.1 + rnd() * 1.45) : (1.4 + rnd() * 2.9)
      m4.compose(pv.set(x, s * 0.22, z), q, sv.set(s * (1.15 + rnd() * 0.45), s * (0.72 + rnd() * 0.35), s * (1.0 + rnd() * 0.4)))
      rocks.setMatrixAt(ri, m4)
      col.setHex(0x5b554c).offsetHSL((rnd() - 0.5) * 0.04, (rnd() - 0.5) * 0.06, (rnd() - 0.5) * 0.12)
      rocks.setColorAt(ri++, col)
    }
    rocks.count = ri
    rocks.castShadow = rocks.receiveShadow = true
    this.envLayer.add(rocks)
  }

  buildHorizonHills(b, rnd) {
    // Two concentric undulating horizon hill rings + misty pine silhouettes (replaces cartoon snow cones!)
    const makeRidge = (radius, height, depth, colorHex, seedOff) => {
      const segs = 96
      const geo = new THREE.CylinderGeometry(radius, radius + depth, height, segs, 6, true)
      geo.translate(0, height * 0.5 - 3, 0)
      const pos = geo.attributes.position
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i)
        const ang = Math.atan2(vz, vx)
        const t = THREE.MathUtils.clamp((vy + 3) / height, 0, 1)
        const wave = Math.sin(ang * 5 + seedOff) * 0.32 + Math.cos(ang * 11 - seedOff * 1.7) * 0.18 + Math.sin(ang * 19 + 1.3) * 0.09
        const hMul = Math.max(0.18, 0.62 + wave)
        pos.setY(i, -3 + (vy + 3) * hMul)
        const rPush = (1 - t) * (12 + wave * 18)
        const rl = Math.hypot(vx, vz) || 1
        pos.setX(i, vx + (vx / rl) * rPush)
        pos.setZ(i, vz + (vz / rl) * rPush)
      }
      geo.computeVertexNormals()
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(colorHex),
        roughness: 1.0,
        side: THREE.DoubleSide,
      })
      const m = new THREE.Mesh(geo, mat)
      this.envLayer.add(m)
    }
    const nearHillCol = new THREE.Color(b.grass2).lerp(new THREE.Color(b.fog), 0.38)
    const farHillCol = new THREE.Color(b.mountain).lerp(new THREE.Color(b.fog), 0.52)
    makeRidge(188, 34, 38, nearHillCol.getHex(), 1.2)
    makeRidge(295, 68, 55, farHillCol.getHex(), 3.7)

    // Distant misty conifer ridge silhouettes framing the valley (just like Image 1's skyline!)
    const silGeo = new THREE.ConeGeometry(1, 2.8, 7)
    silGeo.translate(0, 1.3, 0)
    const silMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(b.pine[0]).lerp(new THREE.Color(b.fog), 0.28),
      roughness: 1.0,
    })
    const sils = new THREE.InstancedMesh(silGeo, silMat, 220)
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3()
    for (let i = 0; i < 220; i++) {
      const a = (i / 220) * Math.PI * 2 + (rnd() - 0.5) * 0.04
      const R = 148 + rnd() * 68
      const s = 3.2 + rnd() * 4.4
      m4.compose(pv.set(Math.cos(a) * R, -0.5 + rnd() * 6, Math.sin(a) * R), q.identity(), sv.set(s * 0.72, s * (1.1 + rnd() * 0.5), s * 0.72))
      sils.setMatrixAt(i, m4)
    }
    this.envLayer.add(sils)
  }

  buildTrees(trees, b, rnd) {
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.54, 1, 8)
    trunkGeo.translate(0, 0.5, 0)
    const blobGeo = new THREE.IcosahedronGeometry(1, 2)
    // Organic vertex-jittered foliage canopy & drooping spruce bough cone
    const bp = blobGeo.attributes.position
    for (let i = 0; i < bp.count; i++) {
      const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i)
      const j = 0.88 + 0.16 * Math.sin(x * 4.2 + y * 3.7) * Math.cos(z * 4.1 - y * 2.9)
      bp.setXYZ(i, x * j, y * j * 0.92, z * j)
    }
    blobGeo.computeVertexNormals()

    const coneGeo = new THREE.ConeGeometry(1, 1.15, 11, 3)
    coneGeo.translate(0, 0.52, 0)
    const cp = coneGeo.attributes.position
    for (let i = 0; i < cp.count; i++) {
      const x = cp.getX(i), y = cp.getY(i), z = cp.getZ(i)
      const flare = 1.0 + Math.max(0, 0.35 - y) * 0.35 + Math.sin(Math.atan2(z, x) * 7.0) * 0.08 * (1.1 - y)
      cp.setXYZ(i, x * flare, y - Math.hypot(x, z) * 0.08, z * flare)
    }
    coneGeo.computeVertexNormals()

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4f3826, roughness: 0.94 })
    const leafMat = new THREE.MeshStandardMaterial({ roughness: 0.86 })
    const pineMat = new THREE.MeshStandardMaterial({ roughness: 0.88 })
    const nRound = trees.filter((t) => !t.pine).length
    const nPine = trees.length - nRound
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length)
    const blobs = new THREE.InstancedMesh(blobGeo, leafMat, Math.max(1, nRound * 4))
    const cones = new THREE.InstancedMesh(coneGeo, pineMat, Math.max(1, nPine * 5))
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), col = new THREE.Color()
    let ti = 0, bi = 0, ci = 0
    for (const t of trees) {
      const s = t.s * 2.35
      const th = t.pine ? 2.4 * s : 2.7 * s
      e.set((rnd() - 0.5) * 0.06, rnd() * 6.28, (rnd() - 0.5) * 0.06)
      q.setFromEuler(e)
      m4.compose(pv.set(t.x, 0, t.z), q, sv.set(s * 0.85, th, s * 0.85))
      trunks.setMatrixAt(ti++, m4)
      if (t.pine) {
        const c = b.pine[Math.floor(rnd() * b.pine.length)]
        for (let k = 0; k < 5; k++) {
          const frac = k / 4
          const w = s * (2.55 - frac * 1.65), h = s * (2.35 - frac * 0.75)
          e.set(0, rnd() * 6.28, 0)
          q.setFromEuler(e)
          m4.compose(pv.set(t.x, th * 0.42 + k * s * 1.18, t.z), q, sv.set(w, h, w))
          cones.setMatrixAt(ci, m4)
          cones.setColorAt(ci++, col.setHex(c).offsetHSL((rnd() - 0.5) * 0.02, 0, frac * 0.045 - 0.02))
        }
      } else {
        const c = b.foliage[Math.floor(rnd() * b.foliage.length)]
        for (let k = 0; k < 4; k++) {
          const r = s * (1.7 - k * 0.24) * (0.88 + rnd() * 0.24)
          const ox = (k === 0 ? 0 : (rnd() - 0.5) * s * 1.75), oz = (k === 0 ? 0 : (rnd() - 0.5) * s * 1.75)
          e.set(rnd() * 0.4, rnd() * 6.28, rnd() * 0.4)
          q.setFromEuler(e)
          m4.compose(pv.set(t.x + ox, th + r * 0.55 + (k ? (k % 2 ? -s * 0.22 : s * 0.28) : s * 0.42), t.z + oz), q, sv.set(r * 1.08, r * 0.86, r * 1.08))
          blobs.setMatrixAt(bi, m4)
          blobs.setColorAt(bi++, col.setHex(c).offsetHSL((rnd() - 0.5) * 0.03, 0, (rnd() - 0.4) * 0.09))
        }
      }
    }
    blobs.count = bi
    cones.count = ci
    for (const im of [trunks, blobs, cones]) { im.castShadow = true; im.receiveShadow = true; this.envLayer.add(im) }
  }

  buildFort(color, side) {
    // side = 1 → player (z = +), -1 → enemy (z = -)
    const g = new THREE.Group()
    const z0 = side * 69
    const wood = new THREE.MeshStandardMaterial({ color: 0xa8774a, roughness: 0.85 })
    const woodDark = new THREE.MeshStandardMaterial({ color: 0x7a5236, roughness: 0.9 })
    const stone = new THREE.MeshStandardMaterial({ color: 0xc9c2b4, roughness: 0.9 })
    const team = new THREE.MeshStandardMaterial({ color, roughness: 0.6 })
    const cream = new THREE.MeshStandardMaterial({ color: 0xfff6e6, roughness: 0.7 })
    // palisade logs
    const logGeo = new THREE.CylinderGeometry(0.8, 0.8, 7, 8)
    logGeo.translate(0, 3.5, 0)
    const tipGeo = new THREE.ConeGeometry(0.8, 1.4, 8)
    tipGeo.translate(0, 7.7, 0)
    const xs = []
    for (let x = -62; x <= 62; x += 1.55) if (Math.abs(x) > 12) xs.push(x)
    const logs = new THREE.InstancedMesh(logGeo, wood, xs.length)
    const tips = new THREE.InstancedMesh(tipGeo, woodDark, xs.length)
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pv = new THREE.Vector3(), sv = new THREE.Vector3()
    xs.forEach((x, i) => {
      const h = 0.85 + Math.sin(x * 3.1) * 0.08
      m4.compose(pv.set(x, 0, z0 + Math.sin(x * 0.7) * 0.3), q.identity(), sv.set(1, h, 1))
      logs.setMatrixAt(i, m4)
      tips.setMatrixAt(i, m4)
    })
    logs.castShadow = tips.castShadow = true
    logs.receiveShadow = true
    g.add(logs, tips)
    // beam across the logs
    for (const sx of [-1, 1]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(50, 0.8, 0.5), woodDark)
      beam.position.set(sx * 37, 4.2, z0 - side * 0.9)
      beam.castShadow = true
      g.add(beam)
    }
    // towers
    for (const sx of [-1, 1]) {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4.2, 4, 12), stone)
      base.position.set(sx * 10, 2, z0)
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 9, 12), wood)
      tower.position.set(sx * 10, 8.5, z0)
      const roof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 5.5, 12), team)
      roof.position.set(sx * 10, 15.7, z0)
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 4, 6), woodDark)
      pole.position.set(sx * 10, 20, z0)
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.9, 8, 1), new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.7 }))
      flag.position.set(sx * 10 + 1.6, 21, z0)
      flag.userData.flag = true
      for (const m of [base, tower, roof, pole]) { m.castShadow = true; m.receiveShadow = true }
      g.add(base, tower, roof, pole, flag)
      // windows
      const win = new THREE.Mesh(new THREE.CircleGeometry(0.8, 16), new THREE.MeshBasicMaterial({ color: 0x3a2a20 }))
      win.position.set(sx * 10, 9.5, z0 - side * 3.25)
      win.rotation.y = side > 0 ? Math.PI : 0
      g.add(win)
    }
    // gate
    const gate = new THREE.Mesh(new THREE.BoxGeometry(13, 7, 1.4), woodDark)
    gate.position.set(0, 3.5, z0)
    gate.castShadow = true
    const arch = new THREE.Mesh(new THREE.BoxGeometry(17, 2, 2.2), wood)
    arch.position.set(0, 7.8, z0)
    arch.castShadow = true
    const crest = new THREE.Mesh(new THREE.CircleGeometry(1.6, 24), cream)
    crest.position.set(0, 4, z0 - side * 0.75)
    crest.rotation.y = side > 0 ? Math.PI : 0
    const crest2 = new THREE.Mesh(new THREE.CircleGeometry(1.1, 5), team)
    crest2.position.set(0, 4, z0 - side * 0.8)
    crest2.rotation.y = side > 0 ? Math.PI : 0
    g.add(gate, arch, crest, crest2)
    // banners along the wall
    for (const x of [-48, -30, 30, 48]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 11, 6), woodDark)
      pole.position.set(x, 5.5, z0 - side * 1.2)
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 4.2, 1, 6), new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.7 }))
      flag.position.set(x + 0.95, 8.5, z0 - side * 1.2)
      flag.userData.flag = true
      g.add(pole, flag)
    }
    this.envLayer.add(g)
    g.userData.base = g.position.clone()
    g.userData.shake = 0
    g.userData.z = z0
    return g
  }

  // -------------------------------------------------------------- external Tripo GLB models
  async loadExternalModels() {
    let manifest = null
    try {
      const res = await fetch('assets/models/manifest.json', { cache: 'no-store' })
      if (res.ok) manifest = await res.json()
    } catch {}
    if (!manifest || !manifest.models) return
    const loader = new GLTFLoader()
    const entries = Object.entries(manifest.models)
    await Promise.all(entries.map(async ([sp, cfg]) => {
      const file = typeof cfg === 'string' ? cfg : cfg.file
      if (!file) return
      try {
        const gltf = await loader.loadAsync(`assets/models/${file}`)
        const raw = gltf.scene
        const rotY = (typeof cfg === 'object' && cfg.rotY) ? cfg.rotY : 0
        const scaleMul = (typeof cfg === 'object' && cfg.scaleMul) ? cfg.scaleMul : 1
        const holder = new THREE.Group()
        raw.rotation.y = rotY
        holder.add(raw)
        holder.updateMatrixWorld(true)
        const box = new THREE.Box3().setFromObject(holder)
        const size = new THREE.Vector3()
        const center = new THREE.Vector3()
        box.getSize(size)
        box.getCenter(center)
        const h = Math.max(0.001, size.y)
        const s = (1.0 / h) * scaleMul
        raw.position.set(-center.x, -box.min.y, -center.z)
        holder.scale.setScalar(s)
        this.glbModels[sp] = { scene: holder, rotY, scaleMul }
      } catch (err) {
        console.warn('[World] Failed to load GLB for', sp, err)
      }
    }))
  }

  // -------------------------------------------------------------- portraits (supports base + evolved + Tripo GLB 3D forms)
  _renderPortrait(sp, evoId = null) {
    const size = 192
    if (!this._pr) {
      const pr = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
      pr.setSize(size, size, false)
      pr.setPixelRatio(1)
      pr.outputColorSpace = THREE.SRGBColorSpace
      pr.toneMapping = THREE.ACESFilmicToneMapping
      pr.setClearColor(0x000000, 0)
      const sc = new THREE.Scene()
      const pm = new THREE.PMREMGenerator(pr)
      sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture
      sc.environmentIntensity = 0.75
      sc.add(new THREE.HemisphereLight(0xffffff, 0x88aa66, 1.3))
      const dl = new THREE.DirectionalLight(0xfff0dd, 2.3)
      dl.position.set(2, 4, 5)
      sc.add(dl)
      this._pr = { pr, sc, cam: new THREE.PerspectiveCamera(30, 1, 0.1, 100), size }
    }
    const { pr, sc, cam } = this._pr
    const evoVis = getEvo(sp, evoId)?.vis || null
    const m = buildVisualModel(this, sp, evoVis)
    sc.add(m.root)
    const box = new THREE.Box3().setFromObject(m.root)
    const h = box.max.y - box.min.y
    const fy = m.info.glb ? 0.54 : (PORTRAIT_FOCUS[sp] ?? 0.62)
    const target = new THREE.Vector3(0, box.min.y + h * fy, (box.max.z + box.min.z) / 2 + 0.05)
    const dist = h * (m.info.glb ? 2.15 : (PORTRAIT_DIST[sp] ?? 1.9)) * (evoVis ? 1.12 : 1)
    cam.position.set(target.x + dist * 0.42, target.y + dist * 0.18, target.z + dist * 0.9)
    cam.lookAt(target)
    pr.render(sc, cam)
    const c = document.createElement('canvas')
    c.width = c.height = size
    c.getContext('2d').drawImage(pr.domElement, 0, 0)
    sc.remove(m.root)
    if (!m.info.glb) m.root.traverse((o) => o.isMesh && o.geometry.dispose())
    m.mats.forEach((x) => x.dispose())
    return { canvas: c, url: c.toDataURL('image/png') }
  }

  makePortraits(species) {
    this.portraits = this.portraits || {}
    for (const sp of species) this.portraits[sp] = this._renderPortrait(sp, null)
    return this.portraits
  }

  getPortrait(sp, evoId = null) {
    this.portraits = this.portraits || {}
    const key = evoId ? `${sp}:${evoId}` : sp
    if (!this.portraits[key]) this.portraits[key] = this._renderPortrait(sp, evoId)
    return this.portraits[key]
  }

  // -------------------------------------------------------------- units
  clearUnits() {
    for (const v of this.views.values()) v.dispose()
    this.views.clear()
    for (const m of this.projMeshes.values()) this.fxLayer.remove(m)
    this.projMeshes.clear()
    for (const m of this.tgMeshes.values()) this.fxLayer.remove(m.g)
    this.tgMeshes.clear()
    for (const m of this.zoneMeshes.values()) {
      this.fxLayer.remove(m)
      m.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose() })
    }
    this.zoneMeshes.clear()
    for (const s of this.shockwaves) this.fxLayer.remove(s.m)
    this.shockwaves = []
    for (const b of this.bursts) { this.fxLayer.remove(b.g); b.mats.forEach((m) => m.dispose()) }
    this.bursts = []
    for (const a of this.arrowImpacts) { this.fxLayer.remove(a.g); a.mat.dispose() }
    this.arrowImpacts = []
    this.chargeCam = null
    this.movieCam = null
    if (this.movieDirector && this.movieDirector.isActive()) this.movieDirector.skip()
    this.tacticMovie = null
    this.restoreBiomeLighting()
    this.hitstop = 0
    if (this.vfx) this.vfx.clear()
    this.setRangePreview(null)
    for (const d of this.dmgActive) d.el.style.display = 'none'
    this.dmgPool.push(...this.dmgActive)
    this.dmgActive = []
    this.glow.clear(); this.puff.clear()
    if (this.streaks) this.streaks.clear()
  }

  showDiorama(team) {
    this.clearUnits()
    this.mode = 'diorama'
    this.battle = null
    const n = team.length
    team.forEach((m, i) => {
      const a = n === 1 ? 0 : ((i / (n - 1)) - 0.5) * 1.6
      const evoKey = m.evoNode && m.evoNode !== 'root' ? m.evoNode : (m.evo || null)
      const u = fakeUnit(m.sp, 50 + Math.sin(a) * 12, 65 + 3 - Math.cos(a) * 6, i, evoKey)
      const v = new UnitView(this, u)
      v.hpEl.remove()
      v.hpEl = document.createElement('div')
      v.ring.material.opacity = 0.0
      this.views.set('d' + i, v)
    })
  }

  startBattle(battle) {
    this.clearUnits()
    this.battle = battle
    this.mode = 'battle'
    for (const u of battle.units) this.views.set(u.id, new UnitView(this, u))
    this.camFocus.set(0, 0, 30)
    this.camDist = 70
    this.cut = null
  }

  // -------------------------------------------------------------- events → effects
  handle(e) {
    const P = this.glow, D = this.puff
    const v = e.u ? this.views.get(e.u.id) : null
    const C = this._c || (this._c = new THREE.Color())
    switch (e.type) {
      case 'hit': {
        if (!v) break
        const p = v.pivot.position
        const big = e.kind === 'charge' || e.kind === 'intercept' || e.kind === 'quake' || e.kind === 'roar'
        const n = big ? 26 : 9
        C.setHex(e.kind === 'intercept' ? 0xffb347 : e.kind === 'charge' ? 0xbff6ff : 0xfff3c4)
        for (let i = 0; i < n; i++) P.emit(p.x, v.height * 0.5, p.z, (Math.random() - 0.5) * 22, Math.random() * 14, (Math.random() - 0.5) * 22, C, big ? 1.4 : 0.9, 0.35 + Math.random() * 0.2, 30)
        this.damageNumber(v, e.amount, e.u.side, e.kind)
        if (big) this.shake = Math.max(this.shake, 0.6)
        break
      }
      case 'miss': if (v) this.damageNumber(v, 0, e.u.side, 'miss'); break
      case 'shoot': {
        if (!v || !e.p) break
        const p = v.pivot.position
        const vol = e.p.volley || 3
        const colHex = e.p.paralyze ? 0x38f2ff : (vol >= 7 ? 0xffc838 : (e.u.side === 0 ? 0x7ce8ff : 0xff7b4a))
        C.setHex(colHex)
        const cnt = 6 + vol * 2
        for (let i = 0; i < cnt; i++) {
          const a = Math.random() * 6.28
          P.emit(p.x + (Math.random() - 0.5) * 1.4, v.height * 0.75, p.z + (Math.random() - 0.5) * 1.4, Math.cos(a) * 10, 6 + Math.random() * 8, Math.sin(a) * 10, C, vol >= 7 ? 1.25 : 0.9, 0.28 + Math.random() * 0.16, 8)
        }
        if (vol >= 5 || e.p.paralyze) this.addShock(p.x, p.z, colHex, 3.8 + vol * 0.25, 0.24)
        break
      }
      case 'arrowHit': {
        const pr = e.p
        if (!pr) break
        const hx = fx(pr.ex ?? pr.x), hz = fz(pr.ey ?? pr.y)
        const vol = pr.volley || 3
        const heavy = vol >= 7
        const colHex = pr.paralyze ? 0x38f2ff : (heavy ? 0xffb830 : (pr.side === 0 ? 0x7ce8ff : 0xff7b4a))
        C.setHex(colHex)
        const sparks = 10 + vol * 3
        for (let i = 0; i < sparks; i++) {
          const a = Math.random() * 6.28, sp = 8 + Math.random() * (heavy ? 24 : 16)
          P.emit(hx + (Math.random() - 0.5) * 2.2, 1.2 + Math.random() * 1.6, hz + (Math.random() - 0.5) * 2.2, Math.cos(a) * sp, 5 + Math.random() * 12, Math.sin(a) * sp, C, heavy ? 1.45 : 1.05, 0.34 + Math.random() * 0.22, 24)
        }
        if (pr.paralyze) {
          C.setHex(0xb870ff)
          for (let i = 0; i < 14; i++) {
            const a = Math.random() * 6.28
            P.emit(hx, 1.6 + Math.random() * 2, hz, Math.cos(a) * 14, 4 + Math.random() * 8, Math.sin(a) * 14, C, 1.35, 0.45, 10)
          }
          this.addShock(hx, hz, 0x38f2ff, 8.5, 0.36)
          this.addShock(hx, hz, 0xb870ff, 5.5, 0.26)
        } else {
          this.addShock(hx, hz, colHex, 3.4 + vol * 0.55, 0.28 + (heavy ? 0.12 : 0))
          if (heavy) this.addShock(hx, hz, 0xffffff, 5.2, 0.2)
        }
        // Plunging arrow-rain light shafts lodged around impact point + crisp flying spark streaks!
        this.addArrowRainImpact(hx, hz, vol, colHex, pr.ex - pr.sx, pr.ey - pr.sy)
        if (this.streaks && (vol >= 3 || pr.paralyze)) {
          this.streaks.burst(hx, 1.2, hz, 4 + vol * 2, heavy ? 26 : 18, colHex, 11)
        }
        if (heavy) this.shake = Math.max(this.shake, Math.min(0.45, 0.16 + vol * 0.025))
        break
      }
      case 'heal': if (v) {
        C.setHex(0x8cf59a)
        const p = v.pivot.position
        for (let i = 0; i < 14; i++) P.emit(p.x + (Math.random() - 0.5) * 3, Math.random() * v.height, p.z + (Math.random() - 0.5) * 3, 0, 4 + Math.random() * 4, 0, C, 1.0, 0.9, -2)
        this.damageNumber(v, e.amount, e.u.side, 'heal')
      } break
      case 'chargeOn': if (v) {
        C.setHex(e.u.side === 0 ? 0x9ff0ff : 0xffc08a)
        const p = v.pivot.position
        for (let i = 0; i < 16; i++) { const a = Math.random() * 6.28; P.emit(p.x + Math.cos(a) * 2, 0.5, p.z + Math.sin(a) * 2, Math.cos(a) * 8, 3 + Math.random() * 4, Math.sin(a) * 8, C, 1.1, 0.5) }
      } break
      case 'intercept': {
        const w = this.views.get(e.v.id)
        if (w) {
          w.recoilT = 0.55
          w.hpFlashT = 0.45
          w.hpEl.classList.add('hit')
          const p = w.pivot.position
          const dx = v ? p.x - v.pivot.position.x : 0
          const dz = v ? p.z - v.pivot.position.z : 1
          const dl = Math.hypot(dx, dz) || 1
          this.addChargeBurst(p.x, Math.max(1.8, w.height * 0.55), p.z, dx / dl, dz / dl, false)
          C.setHex(0xffd27a)
          for (let i = 0; i < 40; i++) { const a = Math.random() * 6.28; P.emit(p.x, 1.5 + Math.random() * 2, p.z, Math.cos(a) * 30, 4 + Math.random() * 14, Math.sin(a) * 30, C, 1.6, 0.45, 22) }
          this.addShock(p.x, p.z, 0xffffff, 7, 0.28)
          this.addShock(p.x, p.z, 0xff9a30, 13, 0.48)
          if (this.streaks) this.streaks.burst(p.x, 1.7, p.z, 34, 32, 0xffb347, 16)
          this.shakeDir.set(dx / dl, dz / dl)
          this.shake = Math.max(this.shake, 1.55)
          this.hitstop = Math.max(this.hitstop, 0.095)
        }
        break
      }
      case 'dodge': if (v) {
        v.dodgeT = 2.2
        v.spin = 1
        C.setHex(0x8ff3ff)
        const p = v.pivot.position
        for (let i = 0; i < 24; i++) P.emit(p.x + (Math.random() - 0.5) * 3, Math.random() * v.height, p.z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 10, 2 + Math.random() * 5, (Math.random() - 0.5) * 10, C, 1.1, 0.6)
        C.setHex(0xe9fbff)
        for (let i = 0; i < 8; i++) D.emit(p.x, 1, p.z, (Math.random() - 0.5) * 6, 1, (Math.random() - 0.5) * 6, C, 2.6, 0.5, 0, 1.5)
      } break
      case 'skill': if (v) {
        const col = new THREE.Color(SKILLS[e.skill].color)
        const p = v.pivot.position
        for (let i = 0; i < 40; i++) { const a = Math.random() * 6.28, r = Math.random() * 3; P.emit(p.x + Math.cos(a) * r, 0.3, p.z + Math.sin(a) * r, Math.cos(a) * 3, 8 + Math.random() * 12, Math.sin(a) * 3, col, 1.3, 0.9, 6) }
        this.addShock(p.x, p.z, col.getHex(), 9, 0.6)
        this.cutIn(e.u)
      } break
      case 'tactic': {
        for (const w of this.views.values()) {
          if (w.u.side !== e.side || !w.u.alive) continue
          const p = w.pivot.position
          C.setHex(0xffd66b)
          for (let i = 0; i < 18; i++) P.emit(p.x + (Math.random() - 0.5) * 3, 0.5, p.z + (Math.random() - 0.5) * 3, 0, 8 + Math.random() * 10, 0, C, 1.2, 0.9, 4)
          this.addShock(p.x, p.z, 0xffd66b, 6, 0.5)
        }
        break
      }
      case 'tacticFx': {
        this.spawnTacticFx(e)
        break
      }
      case 'tacticMovie': {
        const ax = fx(e.x), az = fz(e.y)
        const cx = fx(e.center ? e.center.x : e.x), cz = fz(e.center ? e.center.y : e.y)
        const tgts = (e.enemies && e.enemies.length ? e.enemies : (e.allies || [])).map((u) => ({ x: fx(u.x), z: fz(u.y) }))
        const isBig = !!e.isSuper
        // Massive arcade-scale GLSL spectacle!
        this.vfx.spawn(e.vfx || 'runePillar', {
          x: ax, z: az, cx, cz,
          face: e.face ?? Math.PI,
          range: e.range,
          color: e.color || '#f2b134',
          targets: tgts,
          isSuper: isBig,
          scale: isBig ? 1.95 : 1.55,
        })
        // Extra layered shockwave + ballistic HDR ember spark streaks + warm lit smoke plumes!
        this.vfx.lightPower = isBig ? 175 : 125
        this.shake = Math.max(this.shake, isBig ? 2.1 : 1.45)
        if (this.streaks) {
          const sCol = new THREE.Color(e.color || '#ff8822').getHex()
          this.streaks.burst(cx, 1.5, cz, isBig ? 72 : 46, isBig ? 36 : 27, sCol, isBig ? 20 : 15)
        }
        if (e.vfx === 'fireball' || e.vfx === 'fireFissure' || e.vfx === 'meteorCrash' || e.vfx === 'lightningStrike') {
          const rad = (e.range && e.range.r) ? Math.min(26, e.range.r * 0.75) : 14
          for (let i = 0; i < (isBig ? 28 : 18); i++) {
            const a = Math.random() * 6.28, rr = Math.random() * rad
            C.setHex(i % 3 === 0 ? 0xd98236 : 0x594233)
            D.emit(cx + Math.cos(a) * rr, 1.1 + Math.random() * 1.8, cz + Math.sin(a) * rr, Math.cos(a) * 5, 5 + Math.random() * 8, Math.sin(a) * 5, C, 3.6 + Math.random() * 2.2, 0.95 + Math.random() * 0.45, -1.5, 1.6)
          }
        }
        if (!this.tacticMovie) {
          const dur = isBig ? 1.45 : 1.05
          this.movieCam = { x: (ax + cx) * 0.5, z: (az + cz) * 0.5, sideSign: ax >= 0 ? -1 : 1, t: dur, max: dur, isSuper: isBig }
        }
        break
      }
      case 'card': {
        const card = CARDS[e.cardId]
        const col = new THREE.Color(card ? card.color : '#f2b134')
        const isSuper = !!e.isSuper || card?.tier === 'super'
        for (const w of this.views.values()) {
          if (w.u.side !== e.side || !w.u.alive) continue
          const p = w.pivot.position
          const n = isSuper ? 26 : 12
          for (let i = 0; i < n; i++) P.emit(p.x + (Math.random() - 0.5) * 4, 0.4, p.z + (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 5, 8 + Math.random() * 12, (Math.random() - 0.5) * 5, col, isSuper ? 1.45 : 1.1, 0.85, 4)
        }
        break
      }
      case 'telegraph': this.addTelegraph(e.tg); break
      case 'telegraphEnd': this.removeTelegraph(e.tg); break
      case 'aoe': {
        this.removeTelegraph(e.tg)
        const t = e.tg
        const x = fx(t.x), z = fz(t.y)
        if (t.kind === 'quake' || t.kind === 'roar') {
          const col = t.kind === 'roar' ? 0xff6a5a : 0xd9a066
          this.addShock(x, z, col, t.r, 0.6)
          this.addShock(x, z, 0xffffff, t.r * 0.6, 0.45)
          C.setHex(0x9a7a55)
          for (let i = 0; i < 50; i++) { const a = Math.random() * 6.28, r = Math.random() * t.r; D.emit(x + Math.cos(a) * r, 0.5, z + Math.sin(a) * r, Math.cos(a) * 5, 4 + Math.random() * 8, Math.sin(a) * 5, C, 2.4, 0.9, 12, 1.2) }
          this.shake = Math.max(this.shake, t.kind === 'roar' ? 1.6 : 1.2)
        } else if (t.kind === 'feather') {
          C.setHex(0xe8f4ff)
          for (let i = 0; i < 30; i++) { const a = Math.random() * 6.28, r = Math.random() * t.r; P.emit(x + Math.cos(a) * r, 0.6, z + Math.sin(a) * r, 0, 6 + Math.random() * 6, 0, C, 1.0, 0.5, 20) }
          this.addShock(x, z, 0x9fd0ff, t.r, 0.35)
          this.shake = Math.max(this.shake, 0.35)
        }
        break
      }
      case 'zone': this.addZone(e.z); break
      case 'zoneEnd': {
        const m = this.zoneMeshes.get(e.z.id)
        if (m) {
          this.fxLayer.remove(m)
          m.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose() })
          this.zoneMeshes.delete(e.z.id)
        }
        break
      }
      case 'retreat': if (v) {
        v.poofT = 0.35
        C.setHex(0xffffff)
        const p = v.pivot.position
        for (let i = 0; i < 16; i++) D.emit(p.x + (Math.random() - 0.5) * 3, Math.random() * v.height * 0.7, p.z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 8, 2 + Math.random() * 4, (Math.random() - 0.5) * 8, C, 3, 0.8, 0, 1.4)
        C.setHex(0xffe066)
        for (let i = 0; i < 12; i++) P.emit(p.x, v.height * 0.6, p.z, (Math.random() - 0.5) * 14, 6 + Math.random() * 8, (Math.random() - 0.5) * 14, C, 0.8, 0.7, 25)
      } break
      case 'respawn': if (v) {
        v.popT = 0.45
        v.pivot.position.set(fx(e.u.x), 0, fz(e.u.y))
        C.setHex(e.u.side === 0 ? 0x8fc4ff : 0xff9a8a)
        const p = v.pivot.position
        for (let i = 0; i < 16; i++) P.emit(p.x, 0.4, p.z, (Math.random() - 0.5) * 8, 6 + Math.random() * 6, (Math.random() - 0.5) * 8, C, 1, 0.6, 10)
      } break
      case 'castleHit': {
        const f = this.forts[e.side]
        if (f) {
          f.userData.shake = 0.25
          C.setHex(0xc9965a)
          const vx = v ? v.pivot.position.x : 0
          for (let i = 0; i < 10; i++) D.emit(vx + (Math.random() - 0.5) * 4, 2 + Math.random() * 4, f.userData.z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 10, 4 + Math.random() * 6, (Math.random() - 0.5) * 10, C, 1.2, 0.7, 18)
        }
        break
      }
      case 'trample': {
        const w = this.views.get(e.v.id)
        if (w) { C.setHex(0xcbb38a); const p = w.pivot.position; for (let i = 0; i < 8; i++) D.emit(p.x, 0.6, p.z, (Math.random() - 0.5) * 10, 2 + Math.random() * 3, (Math.random() - 0.5) * 10, C, 2.2, 0.6, 4, 1) }
        break
      }
      case 'chargeHit': {
        const w = this.views.get(e.v.id)
        // Layer 1: Attack feedback + Hit reaction (3D impact burst meshes, squash/stretch, directional sparks, triple shockwave, hitstop)
        if (v) v.impactT = 0.34
        if (w) {
          w.recoilT = 0.52
          w.hpFlashT = 0.42
          w.hpEl.classList.add('hit')
          const p = w.pivot.position
          const vl = Math.hypot(e.vx || 0, e.vy || 0) || 1
          const dx = (e.vx || 0) / vl, dz = (e.vy || 0) / vl
          const isPlayer = e.u.side === 0

          // Dramatic 3D impact burst (core flash sphere + crossed slash crescents + directional spikes)
          this.addChargeBurst(p.x, Math.max(1.8, w.height * 0.52), p.z, dx, dz, isPlayer)

          // Directional high-contrast sparks bursting along charge trajectory
          C.setHex(isPlayer ? 0x4ef4ff : 0xff8c3a)
          for (let i = 0; i < 36; i++) {
            const spread = (Math.random() - 0.5) * 1.45
            const sp = 16 + Math.random() * 28
            const ang = Math.atan2(dz, dx) + spread
            P.emit(p.x, w.height * 0.52, p.z, Math.cos(ang) * sp, 5 + Math.random() * 16, Math.sin(ang) * sp, C, 1.7 + Math.random() * 0.7, 0.42 + Math.random() * 0.25, 24)
          }
          // Core white-gold impact burst
          C.setHex(0xfff8c4)
          for (let i = 0; i < 18; i++) {
            const a = Math.random() * 6.28
            P.emit(p.x, w.height * 0.55, p.z, Math.cos(a) * 22, 8 + Math.random() * 12, Math.sin(a) * 22, C, 1.9, 0.34, 22)
          }
          // Heavy ground dust cloud kicking up along knockback direction
          C.setHex(0xd6c096)
          for (let i = 0; i < 16; i++) {
            D.emit(p.x + (Math.random() - 0.5) * 2.4, 0.8, p.z + (Math.random() - 0.5) * 2.4, dx * (8 + Math.random() * 11) + (Math.random() - 0.5) * 7, 3 + Math.random() * 5, dz * (8 + Math.random() * 11) + (Math.random() - 0.5) * 7, C, 2.9, 0.75, 6, 1.4)
          }
          // Triple expanding ground shockwave rings + ballistic HDR spark streaks
          this.addShock(p.x, p.z, 0xffffff, 7.5, 0.28)
          this.addShock(p.x, p.z, isPlayer ? 0x22eeff : 0xff8c3a, 14.5, 0.48)
          this.addShock(p.x, p.z, 0xffe066, 10.5, 0.38)
          if (this.streaks) this.streaks.burst(p.x, 1.6, p.z, 32, 30, isPlayer ? 0x5ef4ff : 0xff9a38, 15)

          // Layer 2: Unmistakable directional camera shake + hitstop
          this.shakeDir.set(dx, dz)
          this.shake = Math.max(this.shake, e.lethal ? 1.85 : 1.45)
          if (isPlayer) this.hitstop = Math.max(this.hitstop, e.lethal ? 0.12 : 0.085)

          // Layer 3: Dynamic camera angle shift (zoom-in + low angle + side orbit + Dutch tilt)
          if (isPlayer || e.lethal) {
            const midX = v ? (v.pivot.position.x + p.x) * 0.5 : p.x
            const midZ = v ? (v.pivot.position.z + p.z) * 0.5 : p.z
            const sideSign = dx >= 0 ? 1 : -1
            this.chargeCam = { x: midX, z: midZ, sideSign, t: 0.95, max: 0.95 }
          }
        }
        break
      }
      case 'end': this.cut = null; break
    }
  }

  cutIn(u) {
    const v = this.views.get(u.id)
    if (!v) return
    this.cut = { v, t: 1.25 }
  }

  restoreBiomeLighting() {
    if (!this._baseSkyTop) return
    this.skyMat.uniforms.top.value.copy(this._baseSkyTop)
    if (this._baseSkyMid) this.skyMat.uniforms.mid.value.copy(this._baseSkyMid)
    this.skyMat.uniforms.bottom.value.copy(this._baseSkyBot)
    this.scene.fog.color.copy(this._baseFog)
    this.sun.intensity = this._baseSunI
    this.hemi.intensity = this._baseHemiI
    this.renderer.toneMappingExposure = 1.08
  }

  startTacticMovie(spec) {
    this.setRangePreview(null)
    this.movieDirector.start(spec)
    this.tacticMovie = this.movieDirector.active
  }

  skipTacticMovie() {
    if (this.movieDirector) this.movieDirector.skip()
    this.tacticMovie = null
  }

  buildArrowVolleyMesh(p) {
    const group = new THREE.Group()
    const count = Math.max(1, Math.min(14, p.volley || 1))
    const heavy = count >= 6
    const pal = p.paralyze ? this.arrowMats.paralyze
      : (heavy ? this.arrowMats.heavy : (p.side === 0 ? this.arrowMats.player : this.arrowMats.enemy))
    const arrows = []
    for (let i = 0; i < count; i++) {
      const sub = new THREE.Group()
      const shaft = new THREE.Mesh(this.arrowGeoS, pal.shaft)
      const tip = new THREE.Mesh(this.arrowGeoT, pal.tip)
      const fletch = new THREE.Mesh(this.arrowGeoFletch, pal.fletch)
      const trail = new THREE.Mesh(this.arrowGeoTrail, pal.trail)
      sub.add(shaft, tip, fletch, trail)
      const isLead = i === 0
      const sc = (heavy ? 1.15 : 0.95) * (isLead ? 1.2 : 0.82 + ((i * 37) % 10) * 0.03)
      sub.scale.set(sc, sc, sc * (heavy ? 1.25 : 1.0))
      const frac = count <= 1 ? 0 : (i / (count - 1)) - 0.5
      const wave = i === 0 ? 0 : (i / count) * 0.24
      const spread = isLead ? 0 : frac * (2.6 + count * 0.42)
      const arcBoost = isLead ? 1.4 : ((i * 53) % 10) * 0.46 + Math.abs(frac) * 2.4
      const endJitterX = isLead ? 0 : Math.cos(i * 2.399) * (0.7 + count * 0.14)
      const endJitterZ = isLead ? 0 : Math.sin(i * 2.399) * (0.7 + count * 0.14)
      group.add(sub)
      arrows.push({ mesh: sub, delay: wave, spread, arcBoost, endJitterX, endJitterZ, hasLast: false })
    }
    group.userData.arrows = arrows
    return group
  }

  addArrowRainImpact(x, z, volley, color, dx = 0, dz = 1) {
    const cnt = Math.max(1, Math.min(12, volley || 1))
    const g = new THREE.Group()
    g.position.set(x, 0, z)
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.92,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    })
    const yaw = Math.atan2(dx || 0, dz || 1)
    for (let i = 0; i < cnt; i++) {
      const ang = (i / cnt) * Math.PI * 2 + 0.4
      const rad = i === 0 ? 0.2 : 0.9 + (i % 3) * 0.95
      const holder = new THREE.Group()
      holder.position.set(Math.cos(ang) * rad, 0.2, Math.sin(ang) * rad)
      holder.rotation.y = yaw + (Math.random() - 0.5) * 0.5
      holder.rotation.x = 0.72 + (Math.random() - 0.5) * 0.25 // steeply plunged down into the target!
      const shaft = new THREE.Mesh(this.arrowGeoS, mat)
      const trail = new THREE.Mesh(this.arrowGeoTrail, mat)
      holder.add(shaft, trail)
      const s = 0.75 + Math.min(0.6, cnt * 0.05)
      holder.scale.set(s, s, s)
      g.add(holder)
    }
    this.fxLayer.add(g)
    this.arrowImpacts.push({ g, mat, t: 0, life: 0.36 + Math.min(0.18, cnt * 0.015) })
  }

  addShock(x, z, color, r, life) {
    const m = new THREE.Mesh(this._shockGeo || (this._shockGeo = new THREE.RingGeometry(0.75, 1, 48)), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide }))
    m.rotation.x = -Math.PI / 2
    m.position.set(x, 0.28, z)
    m.scale.setScalar(0.5)
    m.renderOrder = 6
    this.fxLayer.add(m)
    this.shockwaves.push({ m, r, life, t: 0 })
  }

  addChargeBurst(x, y, z, dx, dz, isPlayer) {
    const g = new THREE.Group()
    g.position.set(x, y, z)
    g.rotation.y = Math.atan2(dx, dz)
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.96, depthWrite: false })
    const slashMat = new THREE.MeshBasicMaterial({ color: isPlayer ? 0x26f0ff : 0xff8a30, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide })
    const goldMat = new THREE.MeshBasicMaterial({ color: 0xffe46b, transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide })
    const core = new THREE.Mesh(this.burstSphereGeo, coreMat)
    core.scale.setScalar(1.8)
    const slash1 = new THREE.Mesh(this.burstSlashGeo, slashMat)
    slash1.scale.setScalar(2.6)
    slash1.rotation.set(0.45, 0.3, 0.8)
    const slash2 = new THREE.Mesh(this.burstSlashGeo, goldMat)
    slash2.scale.setScalar(2.2)
    slash2.rotation.set(-0.5, -0.4, -0.7)
    g.add(core, slash1, slash2)
    const spikes = []
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(this.burstSpikeGeo, i % 2 === 0 ? slashMat : goldMat)
      const ang = (i / 6) * Math.PI * 2
      sp.rotation.set((Math.random() - 0.5) * 0.7, Math.sin(ang) * 0.85, 0)
      sp.scale.set(1.2, 1.2, 1.8)
      g.add(sp)
      spikes.push(sp)
    }
    g.renderOrder = 8
    this.fxLayer.add(g)
    this.bursts.push({ g, core, slash1, slash2, spikes, mats: [coreMat, slashMat, goldMat], t: 0, life: 0.34 })
  }

  addLightPillar(x, z, color, r, h, life) {
    const geo = this._pillarGeo || (this._pillarGeo = new THREE.CylinderGeometry(1, 1.15, 1, 16, 1, true))
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, h * 0.5, z)
    m.scale.set(r, h, r)
    m.renderOrder = 7
    this.fxLayer.add(m)
    this.shockwaves.push({ m, r: r * 1.4, life, t: 0, pillar: true, baseH: h })
  }

  spawnTacticFx(e) {
    const P = this.glow, D = this.puff
    const C = this._c || (this._c = new THREE.Color())
    if (e.fx === 'fire') {
      const x = fx(e.x), z = fz(e.y), R = e.r || 18
      this.addShock(x, z, 0xff5a22, R, 0.75)
      this.addShock(x, z, 0xffe066, R * 0.65, 0.55)
      this.addLightPillar(x, z, 0xff6222, R * 0.45, 22, 0.7)
      for (let i = 0; i < 65; i++) {
        const a = Math.random() * 6.28, rr = Math.random() * R
        C.setHex(i % 3 === 0 ? 0xffe46b : 0xff551a)
        P.emit(x + Math.cos(a) * rr, 0.4, z + Math.sin(a) * rr, (Math.random() - 0.5) * 5, 12 + Math.random() * 18, (Math.random() - 0.5) * 5, C, 2.2, 0.85, -3)
      }
      C.setHex(0x4a3428)
      for (let i = 0; i < 20; i++) {
        const a = Math.random() * 6.28, rr = Math.random() * R
        D.emit(x + Math.cos(a) * rr, 1.2, z + Math.sin(a) * rr, 0, 6 + Math.random() * 6, 0, C, 3.6, 1.1, -1, 1.5)
      }
      this.shake = Math.max(this.shake, 1.45)
    } else if (e.fx === 'lightning') {
      for (const tg of (e.targets || [])) {
        const x = fx(tg.x), z = fz(tg.y)
        this.addLightPillar(x, z, 0xfff48a, 1.4, 38, 0.42)
        this.addLightPillar(x, z, 0x5ef6ff, 2.6, 38, 0.35)
        this.addShock(x, z, 0xffe84a, 11, 0.48)
        this.addShock(x, z, 0xffffff, 6.5, 0.3)
        C.setHex(0xfff47a)
        for (let i = 0; i < 28; i++) P.emit(x, 1 + Math.random() * 8, z, (Math.random() - 0.5) * 26, 6 + Math.random() * 14, (Math.random() - 0.5) * 26, C, 1.6, 0.45, 22)
      }
      this.shake = Math.max(this.shake, 1.65)
    } else if (e.fx === 'water') {
      const x = fx(e.x), z = fz(e.y), R = e.r || 24
      this.addShock(x, z, 0x22b8ff, R, 0.72)
      this.addShock(x, z, 0xb8f4ff, R * 0.7, 0.55)
      for (let i = 0; i < 60; i++) {
        const a = Math.random() * 6.28, rr = Math.random() * R
        C.setHex(i % 2 ? 0x38c6ff : 0xe0fbff)
        P.emit(x + Math.cos(a) * rr, 0.6, z + Math.sin(a) * rr, Math.cos(a) * 14, 7 + Math.random() * 11, Math.sin(a) * 14, C, 2.0, 0.75, 16)
      }
      this.shake = Math.max(this.shake, 1.2)
    } else if (e.fx === 'chain' || e.fx === 'curse') {
      const colHex = e.fx === 'chain' ? 0xb466ff : 0x8b3fd6
      for (const tg of (e.targets || [])) {
        const x = fx(tg.x), z = fz(tg.y)
        this.addShock(x, z, colHex, 7.5, 0.65)
        this.addLightPillar(x, z, colHex, 2.2, 11, 0.55)
        C.setHex(colHex)
        for (let i = 0; i < 16; i++) {
          const a = Math.random() * 6.28
          P.emit(x + Math.cos(a) * 2.5, 3 + Math.random() * 3, z + Math.sin(a) * 2.5, 0, -4, 0, C, 1.4, 0.65, 2)
        }
      }
      this.shake = Math.max(this.shake, 0.7)
    } else if (e.fx === 'musou') {
      const x = fx(e.x), z = fz(e.y)
      this.addLightPillar(x, z, 0xff5a2a, 4.5, 34, 0.85)
      this.addLightPillar(x, z, 0xffe46b, 2.4, 38, 0.75)
      this.addShock(x, z, 0xff5a2a, 18, 0.65)
      this.addShock(x, z, 0xffe46b, 12, 0.5)
      this.shake = Math.max(this.shake, 1.65)
    } else if (e.fx === 'taunt') {
      const x = fx(e.x), z = fz(e.y)
      this.addShock(x, z, 0xff4f8b, 26, 0.65)
      this.addShock(x, z, 0xffb3d1, 14, 0.45)
      for (const tg of (e.targets || [])) {
        const tx = fx(tg.x), tz = fz(tg.y)
        this.addLightPillar(tx, tz, 0xff4f8b, 1.8, 12, 0.5)
        C.setHex(0xff5c9a)
        for (let i = 0; i < 14; i++) P.emit(tx, 2, tz, (x - tx) * 0.6, 5 + Math.random() * 5, (z - tz) * 0.6, C, 1.4, 0.55, 4)
      }
      this.shake = Math.max(this.shake, 0.75)
    } else if (e.fx === 'poison') {
      const x = fx(e.x), z = fz(e.y), R = e.r || 20
      this.addShock(x, z, 0x52e048, R, 0.8)
      this.addShock(x, z, 0xb455ff, R * 0.65, 0.6)
      for (let i = 0; i < 65; i++) {
        const a = Math.random() * 6.28, rr = Math.random() * R
        C.setHex(i % 2 ? 0x52e048 : 0xb455ff)
        P.emit(x + Math.cos(a) * rr, 0.5, z + Math.sin(a) * rr, (Math.random() - 0.5) * 4, 5 + Math.random() * 9, (Math.random() - 0.5) * 4, C, 2.0, 0.9, -2)
      }
      this.shake = Math.max(this.shake, 0.85)
    } else if (e.fx === 'dance') {
      const x = fx(e.x), z = fz(e.y), R = e.r || 60
      const isCurse = e.kind === 'curse'
      const cMain = isCurse ? 0xd946ef : 0xff7ad2
      const cSub = isCurse ? 0x9b30ff : 0xffe484
      this.addLightPillar(x, z, cMain, 3.2, 24, 0.72)
      this.addShock(x, z, cMain, Math.min(R, 72), 0.72)
      this.addShock(x, z, cSub, Math.min(R * 0.55, 40), 0.52)
      for (let i = 0; i < 36; i++) {
        const a = Math.random() * 6.28, rr = 2 + Math.random() * 7
        C.setHex(i % 2 ? cMain : cSub)
        P.emit(x + Math.cos(a) * rr, 0.6, z + Math.sin(a) * rr, -Math.sin(a) * 6, 8 + Math.random() * 8, Math.cos(a) * 6, C, 1.5, 0.85, -2)
      }
      // Show unmistakable curse/buff bursts directly on every affected target!
      for (const tg of (e.targets || [])) {
        const tx = fx(tg.x), tz = fz(tg.y)
        this.addShock(tx, tz, cMain, 7.5, 0.45)
        if (isCurse) {
          this.addLightPillar(tx, tz, cSub, 2.2, 14, 0.48)
          if (this.streaks) this.streaks.burst(tx, 1.6, tz, 14, 20, cMain, 12)
        }
      }
      if (isCurse && e.targets && e.targets.length) this.shake = Math.max(this.shake, 0.45)
    } else if (e.fx === 'shadow') {
      const x = fx(e.x), z = fz(e.y)
      this.addChargeBurst(x, 2.2, z, 0, -1, true)
      this.addShock(x, z, 0x7c4dff, 16, 0.48)
      this.addShock(x, z, 0x26f0ff, 10, 0.35)
      for (let i = 0; i < 40; i++) {
        const a = Math.random() * 6.28
        C.setHex(i % 2 ? 0x8b5cff : 0x38f0ff)
        P.emit(x, 2, z, Math.cos(a) * 18, 5 + Math.random() * 10, Math.sin(a) * 18, C, 1.6, 0.45, 16)
      }
      this.shake = Math.max(this.shake, 1.1)
    } else if (e.fx === 'sacred') {
      const x = fx(e.x), z = fz(e.y), R = e.r || 22
      this.addLightPillar(x, z, 0x2ec4b6, 4.2, 24, 0.85)
      this.addShock(x, z, 0x5ef6d8, R, 0.75)
      this.addShock(x, z, 0xffe484, R * 0.7, 0.55)
    }
  }

  addTelegraph(tg) {
    const enemy = tg.side === 1
    const g = new THREE.Group()
    const col = enemy ? 0xff3b30 : 0xffc23d
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 56), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95, depthWrite: false }))
    const fill = new THREE.Mesh(new THREE.CircleGeometry(1, 56), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.3, depthWrite: false }))
    const base = new THREE.Mesh(new THREE.CircleGeometry(1, 56), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.12, depthWrite: false }))
    for (const m of [ring, fill, base]) { m.rotation.x = -Math.PI / 2; m.renderOrder = 2 }
    ring.position.y = 0.22; fill.position.y = 0.2; base.position.y = 0.18
    g.add(base, fill, ring)
    g.scale.setScalar(tg.r)
    g.position.set(fx(tg.x), 0, fz(tg.y))
    this.fxLayer.add(g)
    this.tgMeshes.set(tg.id, { g, fill, ring, tg })
  }
  removeTelegraph(tg) {
    const m = this.tgMeshes.get(tg.id)
    if (m) { this.fxLayer.remove(m.g); this.tgMeshes.delete(tg.id) }
  }
  addZone(z) {
    const g = new THREE.Group()
    g.position.set(fx(z.x), 0, fz(z.y))
    const kind = z.kind || 'spore'
    const c1 = kind === 'fireCamp' ? new THREE.Color(0xff5a18)
      : kind === 'sacredZone' ? new THREE.Color(0x2ee6c8)
      : kind === 'gravityField' ? new THREE.Color(0x9a4eff)
      : new THREE.Color(0x52e048)
    const c2 = kind === 'fireCamp' ? new THREE.Color(0xffe066)
      : kind === 'sacredZone' ? new THREE.Color(0xffe888)
      : kind === 'gravityField' ? new THREE.Color(0x3a106e)
      : new THREE.Color(0xa64dff)

    // Exact radius circular ground shader disc (matches tactic preview circle 1:1!)
    const discGeo = new THREE.CircleGeometry(z.r, 64)
    discGeo.rotateX(-Math.PI / 2)
    const isFire = kind === 'fireCamp'
    const discMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uCol1: { value: c1 },
        uCol2: { value: c2 },
        uIsFire: { value: isFire ? 1.0 : 0.0 },
        uOpacity: { value: 1.0 },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform float uTime; uniform vec3 uCol1; uniform vec3 uCol2; uniform float uIsFire; uniform float uOpacity;
        varying vec2 vUv;
        float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float vn(vec2 p){
          vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y);
        }
        float fbm(vec2 p){ float v = 0.0, a = 0.5; for(int i = 0; i < 4; i++){ v += a * vn(p); p *= 2.04; a *= 0.5; } return v; }
        void main(){
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          if (r > 1.0) discard;
          float ang = atan(p.y, p.x);
          float n = fbm(p * 4.5 + vec2(uTime * 0.6, -uTime * 0.9));
          float rim = 1.0 - smoothstep(0.008, 0.065, abs(r - 0.955 + (n - 0.5) * 0.035));
          float inner = 1.0 - smoothstep(0.86, 1.0, r);
          vec3 col;
          float alpha;
          if (uIsFire > 0.5) {
            // Scorched black earth bed + glowing molten cracks + blazing HDR fire border!
            float cracks = smoothstep(0.62, 0.86, fbm(p * 7.5 - vec2(0.0, uTime * 1.2)));
            vec3 charSoil = vec3(0.07, 0.04, 0.02);
            vec3 magma = mix(uCol1, uCol2 * 1.9, cracks);
            col = mix(charSoil, magma, cracks * 0.78 + rim * 1.25);
            col += uCol2 * rim * 1.65;
            alpha = (inner * (0.58 + cracks * 0.28) + rim * 0.95) * uOpacity;
          } else {
            float swirl = 0.5 + 0.5 * sin(ang * 6.0 - uTime * 2.4 + r * 7.0);
            float ring2 = 1.0 - smoothstep(0.008, 0.04, abs(r - 0.62));
            col = mix(uCol1, uCol2, clamp(n * 0.7 + swirl * 0.4, 0.0, 1.0)) * (1.1 + rim * 1.2);
            alpha = (inner * (0.24 + 0.22 * n) + (rim + ring2 * 0.65) * 0.88) * uOpacity;
          }
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
        }`,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    const disc = new THREE.Mesh(discGeo, discMat)
    disc.position.y = 0.16
    disc.renderOrder = 2
    g.add(disc)

    const flameMats = [discMat]
    // For fireCamp (業火の陣): spawn standing 3D volumetric FBM flame tongues across the circular camp (like Image 1!)
    if (isFire) {
      const fGeo = new THREE.PlaneGeometry(4.2, 6.8)
      fGeo.translate(0, 3.2, 0)
      const flameMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uOpacity: { value: 1.0 } },
        vertexShader: 'varying vec2 vUv; varying float vSeed; void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position,1.0); vSeed = fract(sin(wp.x * 12.7 + wp.z * 31.3) * 43758.5); gl_Position = projectionMatrix * viewMatrix * wp; }',
        fragmentShader: `
          uniform float uTime; uniform float uOpacity;
          varying vec2 vUv; varying float vSeed;
          float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
          float vn(vec2 p){
            vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y);
          }
          float fbm(vec2 p){ float v = 0.0, a = 0.5; for(int i = 0; i < 4; i++){ v += a * vn(p); p *= 2.05; a *= 0.5; } return v; }
          void main(){
            vec2 uv = vUv;
            float x = (uv.x - 0.5) * 2.0;
            float t = uTime * 3.2 + vSeed * 10.0;
            float n = fbm(vec2(x * 2.2 + vSeed * 5.0, uv.y * 2.8 - t));
            float n2 = fbm(vec2(x * 4.5 - t * 0.4, uv.y * 5.2 - t * 1.45));
            float taper = 1.0 - uv.y * 0.78;
            float shape = (1.0 - abs(x) / max(0.18, taper)) * (0.55 + n * 0.75 + n2 * 0.35);
            shape *= smoothstep(0.0, 0.12, uv.y) * (1.0 - smoothstep(0.15, 1.0, uv.y));
            if (shape < 0.24) discard;
            float core = smoothstep(0.45, 0.92, shape) * (1.0 - uv.y * 0.65);
            // HDR blazing fire palette -> UnrealBloomPass produces lush golden-orange glow!
            vec3 col = mix(vec3(1.1, 0.22, 0.03), vec3(2.15, 0.95, 0.18), smoothstep(0.24, 0.68, shape));
            col = mix(col, vec3(3.2, 2.7, 1.6), core);
            float a = smoothstep(0.24, 0.52, shape) * uOpacity;
            gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
          }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      })
      flameMats.push(flameMat)
      const count = 16
      for (let i = 0; i < count; i++) {
        const ringFrac = i < 10 ? 0.78 + (i % 2) * 0.12 : 0.25 + (i % 3) * 0.2
        const ang = (i / (i < 10 ? 10 : 6)) * Math.PI * 2 + i * 0.5
        const rr = z.r * ringFrac
        const holder = new THREE.Group()
        holder.position.set(Math.cos(ang) * rr, 0, Math.sin(ang) * rr)
        const s = 0.75 + (i % 4) * 0.22
        holder.scale.set(s, s * (0.85 + (i % 3) * 0.25), s)
        const p1 = new THREE.Mesh(fGeo, flameMat)
        p1.rotation.y = ang
        const p2 = new THREE.Mesh(fGeo, flameMat)
        p2.rotation.y = ang + Math.PI * 0.5
        holder.add(p1, p2)
        g.add(holder)
      }
    }

    g.userData = { z, mats: flameMats }
    this.fxLayer.add(g)
    this.zoneMeshes.set(z.id, g)
  }

  // Live 3D glowing ground Effect Range Preview (syncs with 2D tactical board!)
  setRangePreview(spec) {
    if (!spec || !spec.range) {
      if (this.rangePreviewGroup) this.rangePreviewGroup.visible = false
      return
    }
    const r = spec.range
    const shape = r.shape || 'circle'
    const key = `${shape}:${r.r || 0}:${r.len || 0}:${r.w || 0}:${r.h || 0}:${r.offset || 0}:${r.arc || 0}`
    if (!this.rangePreviewGroup || this.rangePreviewKey !== key) {
      if (this.rangePreviewGroup) {
        this.fxLayer.remove(this.rangePreviewGroup)
        this.rangePreviewGroup.traverse((o) => {
          if (o.geometry) o.geometry.dispose()
          if (o.material) o.material.dispose()
        })
      }
      const g = new THREE.Group()
      const fillMat = new THREE.MeshBasicMaterial({ color: spec.color || '#f2b134', transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide })
      const edgeMat = new THREE.MeshBasicMaterial({ color: spec.color || '#f2b134', transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide })
      let fillGeo, edgeGeo
      if (shape === 'frontCone') {
        const rad = r.r || 36
        const arc = r.arc || 1.1
        fillGeo = new THREE.CircleGeometry(rad, 32, Math.PI / 2 - arc / 2, arc)
        fillGeo.rotateX(-Math.PI / 2); fillGeo.rotateY(Math.PI)
        edgeGeo = new THREE.RingGeometry(Math.max(0.5, rad - 0.85), rad, 32, 1, Math.PI / 2 - arc / 2, arc)
        edgeGeo.rotateX(-Math.PI / 2); edgeGeo.rotateY(Math.PI)
        const rayGeo = new THREE.PlaneGeometry(0.55, rad)
        rayGeo.rotateX(-Math.PI / 2); rayGeo.translate(0, 0.03, rad * 0.5)
        const rL = new THREE.Mesh(rayGeo, edgeMat); rL.rotation.y = -arc * 0.5
        const rR = new THREE.Mesh(rayGeo, edgeMat); rR.rotation.y = arc * 0.5
        g.add(rL, rR)
      } else if (shape === 'frontRect') {
        const len = r.len || 36, w = r.w || 24
        fillGeo = new THREE.PlaneGeometry(w, len)
        fillGeo.rotateX(-Math.PI / 2); fillGeo.translate(0, 0, len * 0.5)
        const bL = new THREE.Mesh(new THREE.PlaneGeometry(0.65, len).rotateX(-Math.PI / 2).translate(-w * 0.5, 0.03, len * 0.5), edgeMat)
        const bR = new THREE.Mesh(new THREE.PlaneGeometry(0.65, len).rotateX(-Math.PI / 2).translate(w * 0.5, 0.03, len * 0.5), edgeMat)
        const bF = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.65).rotateX(-Math.PI / 2).translate(0, 0.03, len), edgeMat)
        const bB = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.65).rotateX(-Math.PI / 2).translate(0, 0.03, 0), edgeMat)
        g.add(bL, bR, bF, bB)
      } else if (shape === 'centerRect') {
        const w = r.w || 54, h = r.h || 24
        fillGeo = new THREE.PlaneGeometry(w, h)
        fillGeo.rotateX(-Math.PI / 2)
        const bL = new THREE.Mesh(new THREE.PlaneGeometry(0.7, h).rotateX(-Math.PI / 2).translate(-w * 0.5, 0.03, 0), edgeMat)
        const bR = new THREE.Mesh(new THREE.PlaneGeometry(0.7, h).rotateX(-Math.PI / 2).translate(w * 0.5, 0.03, 0), edgeMat)
        const bT = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.7).rotateX(-Math.PI / 2).translate(0, 0.03, -h * 0.5), edgeMat)
        const bB = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.7).rotateX(-Math.PI / 2).translate(0, 0.03, h * 0.5), edgeMat)
        g.add(bL, bR, bT, bB)
      } else if (shape === 'frontCircle') {
        const off = r.offset || 24, rad = r.r || 18
        fillGeo = new THREE.CircleGeometry(rad, 48).rotateX(-Math.PI / 2).translate(0, 0, off)
        edgeGeo = new THREE.RingGeometry(Math.max(0.5, rad - 0.85), rad, 48).rotateX(-Math.PI / 2).translate(0, 0, off)
        const linkLen = Math.max(0.5, off - rad)
        if (linkLen > 0.6) {
          const ray = new THREE.Mesh(new THREE.PlaneGeometry(0.55, linkLen).rotateX(-Math.PI / 2).translate(0, 0.03, linkLen * 0.5), edgeMat)
          g.add(ray)
        }
      } else {
        const rad = r.r || 28
        fillGeo = new THREE.CircleGeometry(rad, 48); fillGeo.rotateX(-Math.PI / 2)
        edgeGeo = new THREE.RingGeometry(Math.max(0.5, rad - 0.85), rad, 48); edgeGeo.rotateX(-Math.PI / 2)
      }
      const fillM = new THREE.Mesh(fillGeo, fillMat)
      fillM.renderOrder = 3
      g.add(fillM)
      if (edgeGeo) {
        const edgeM = new THREE.Mesh(edgeGeo, edgeMat)
        edgeM.position.y = 0.04
        edgeM.renderOrder = 4
        g.add(edgeM)
      }
      g.userData = { fillMat, edgeMat }
      this.fxLayer.add(g)
      this.rangePreviewGroup = g
      this.rangePreviewKey = key
    }
    const g = this.rangePreviewGroup
    g.visible = true
    g.position.set(fx(spec.x), 0.28, fz(spec.y))
    g.rotation.y = (shape === 'frontCone' || shape === 'frontRect' || shape === 'frontCircle') ? (spec.face ?? Math.PI) : 0
    g.userData.fillMat.color.set(spec.color || '#f2b134')
    g.userData.edgeMat.color.set(spec.color || '#f2b134')
  }

  damageNumber(v, amount, side, kind) {
    let d = this.dmgPool.pop()
    if (!d) {
      const el = document.createElement('div')
      el.className = 'dmg'
      this.overlay.appendChild(el)
      d = { el }
    }
    d.el.className = 'dmg ' + (kind === 'miss' ? 'miss' : kind === 'heal' ? 'heal' : side === 0 ? 'pl' : 'en') + (kind === 'charge' || kind === 'intercept' || kind === 'quake' || kind === 'roar' ? ' big' : '')
    d.el.textContent = kind === 'miss' ? this.missText || 'MISS' : kind === 'heal' ? '+' + amount : String(amount)
    if (kind === 'charge' || kind === 'intercept') d.el.dataset.tag = (kind === 'charge' ? this.chargeText : this.interceptText) || ''
    else delete d.el.dataset.tag
    d.el.style.display = 'block'
    d.x = v.pivot.position.x + (Math.random() - 0.5) * 1.5
    d.y = v.height + 0.5
    d.z = v.pivot.position.z
    d.t = 0
    d.life = kind === 'miss' ? 0.9 : 0.8
    this.dmgActive.push(d)
  }

  // -------------------------------------------------------------- per frame
  update(dt, realDt) {
    this.time += realDt
    this.resize()
    const t = this.time
    const battle = this.battle
    for (const v of this.views.values()) v.update(dt, t)
    // diorama idle hops
    if (this.mode === 'diorama') {
      let i = 0
      for (const v of this.views.values()) {
        const k = (t * 0.9 + i * 0.7) % 4
        v.u.moveAmt = 0
        v.u.face = Math.sin(t * 0.4 + i) * 0.5
        v.pivot.position.y = k < 0.4 ? Math.sin((k / 0.4) * Math.PI) * 1.2 : 0
        i++
      }
    }
    // projectiles (flashy multi-arrow rain volleys scaled by damage!)
    if (battle) {
      const live = new Set()
      for (const p of battle.projectiles) {
        live.add(p.id)
        let m = this.projMeshes.get(p.id)
        if (!m) {
          m = this.buildArrowVolleyMesh(p)
          this.fxLayer.add(m)
          this.projMeshes.set(p.id, m)
        }
        const sx = fx(p.sx), sz = fz(p.sy)
        const ex = fx(p.ex ?? p.tgt.x), ez = fz(p.ey ?? p.tgt.y)
        const dist = Math.hypot(ex - sx, ez - sz) || 1
        const rx = -(ez - sz) / dist, rz = (ex - sx) / dist
        const k = p.k || 0
        const heavy = (p.volley || 3) >= 7
        const sparkCol = this._c2 || (this._c2 = new THREE.Color())
        sparkCol.setHex(p.paralyze ? 0x38f2ff : (heavy ? 0xffcc44 : (p.side === 0 ? 0x7ce8ff : 0xff7b4a)))

        for (const a of m.userData.arrows) {
          const ak = Math.max(0, Math.min(1, k * 1.24 - a.delay))
          const env = Math.sin(ak * Math.PI)
          const spread = (a.spread * (0.35 + env * 0.95))
          const ax = sx + (ex - sx) * ak + rx * spread + a.endJitterX * ak
          const az = sz + (ez - sz) * ak + rz * spread + a.endJitterZ * ak
          const ay = 2.4 * (1 - ak) + 1.4 * ak + env * (3.6 + dist * 0.22 + a.arcBoost)
          if (a.hasLast) a.mesh.lookAt(ax, ay, az)
          a.mesh.position.set(ax, ay, az)
          a.mesh.visible = ak > 0.005
          a.hasLast = true
          if (ak > 0.04 && ak < 0.96 && Math.random() < realDt * (heavy || p.paralyze ? 36 : 18)) {
            this.glow.emit(ax, ay, az, (Math.random() - 0.5) * 2.5, 0.8 + Math.random() * 1.5, (Math.random() - 0.5) * 2.5, sparkCol, heavy ? 1.15 : 0.8, 0.24, 2)
          }
        }
      }
      for (const [id, m] of this.projMeshes) if (!live.has(id)) { this.fxLayer.remove(m); this.projMeshes.delete(id) }
      // telegraph fill grows
      for (const m of this.tgMeshes.values()) {
        const k = 1 - Math.max(0, m.tg.t / m.tg.total)
        m.fill.scale.setScalar(Math.max(0.01, k))
        m.ring.material.opacity = 0.6 + Math.sin(t * 25) * 0.35
        m.g.position.set(fx(m.tg.x), 0, fz(m.tg.y))
      }
      let fireZone = null
      for (const m of this.zoneMeshes.values()) {
        const z = m.userData.z
        const fade = Math.min(1, z.life * 1.2)
        for (const mat of (m.userData.mats || [])) {
          mat.uniforms.uTime.value = t
          mat.uniforms.uOpacity.value = fade
        }
        const zx = fx(z.x), zz = fz(z.y)
        if (z.kind === 'fireCamp') {
          fireZone = { x: zx, z: zz, pow: (1.4 + Math.sin(t * 17) * 0.35) * fade }
          if (Math.random() < realDt * 42) {
            const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * z.r * 0.95
            if (this.streaks) {
              this.streaks.emit(zx + Math.cos(a) * r, 0.5 + Math.random() * 1.5, zz + Math.sin(a) * r, (Math.random() - 0.5) * 14, 10 + Math.random() * 18, (Math.random() - 0.5) * 14, 0xff9a28, 0.45, 0.08)
            }
          }
          if (Math.random() < realDt * 22) {
            const a = Math.random() * 6.28, r = Math.random() * z.r * 0.85
            this._cFireSmoke = this._cFireSmoke || new THREE.Color(0x6e4b36)
            this.puff.emit(zx + Math.cos(a) * r, 1.6, zz + Math.sin(a) * r, (Math.random() - 0.5) * 3, 4.5 + Math.random() * 4, (Math.random() - 0.5) * 3, this._cFireSmoke, 3.2, 0.95, -1.2, 1.5)
          }
        } else if (Math.random() < dt * 32) {
          const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * z.r * 0.92
          this._c3 = this._c3 || new THREE.Color()
          this._c3.setHex(z.kind === 'sacredZone' ? 0x7af8d8 : z.kind === 'gravityField' ? 0xc285ff : 0x72f056)
          this.glow.emit(zx + Math.cos(a) * r, 0.5, zz + Math.sin(a) * r, 0, 2.4 + Math.random() * 2.5, 0, this._c3, 1.05, 0.95, -1)
        }
      }
      if (this.grassMat) {
        if (this.vfx && this.vfx.lightPower > 2) {
          this.grassMat.uniforms.uFirePos.value.copy(this.vfx.lightPos)
          this.grassMat.uniforms.uFireCol.value.copy(this.vfx.lightColor)
          this.grassMat.uniforms.uFirePow.value = Math.min(2.6, this.vfx.lightPower * 0.022)
        } else if (fireZone) {
          this.grassMat.uniforms.uFirePos.value.set(fireZone.x, 3.5, fireZone.z)
          this.grassMat.uniforms.uFireCol.value.setHex(0xff7a22)
          this.grassMat.uniforms.uFirePow.value = fireZone.pow
        } else {
          this.grassMat.uniforms.uFirePow.value *= Math.max(0, 1 - realDt * 5)
        }
      }
      // charging dust + bright wind-streak trails + knockback skid dust
      for (const v of this.views.values()) {
        if (!v.u.alive) continue
        if (v.u.charging) {
          const p = v.pivot.position
          if (Math.random() < realDt * 45) {
            this._c4 = this._c4 || new THREE.Color(0xd8c8a8)
            this.puff.emit(p.x + (Math.random() - 0.5) * 2, 0.6, p.z + (Math.random() - 0.5) * 2, -v.u.vx * 0.14, 1.8, -v.u.vy * 0.14, this._c4, 2.3, 0.55, 0, 1.2)
          }
          if (Math.random() < realDt * 65) {
            this._cCh = this._cCh || new THREE.Color()
            this._cCh.setHex(v.u.side === 0 ? 0x5ef4ff : 0xff9a44)
            this.glow.emit(p.x + (Math.random() - 0.5) * v.u.r * 1.4, 0.7 + Math.random() * v.height * 0.7, p.z + (Math.random() - 0.5) * v.u.r * 1.4, -v.u.vx * 0.45, 0.8 + Math.random() * 1.5, -v.u.vy * 0.45, this._cCh, 1.35, 0.32, 0)
          }
        }
        const kSpd = Math.hypot(v.u.knockVx || 0, v.u.knockVy || 0)
        if (kSpd > 6 && Math.random() < realDt * 55) {
          this._c4 = this._c4 || new THREE.Color(0xd8c8a8)
          const p = v.pivot.position
          this.puff.emit(p.x + (Math.random() - 0.5) * 1.6, 0.45, p.z + (Math.random() - 0.5) * 1.6, 0, 1.8, 0, this._c4, 2.2, 0.48, 2, 1.2)
        }
      }
      // (KO-count battle mode: no castle damage smoke)
    }
    // fireflies
    if (this.fireflies && Math.random() < realDt * 20) {
      this._c6 = this._c6 || new THREE.Color(0xfff2a8)
      this.glow.emit((Math.random() - 0.5) * 140, 1 + Math.random() * 10, (Math.random() - 0.5) * 150, (Math.random() - 0.5) * 2, 0.5, (Math.random() - 0.5) * 2, this._c6, 0.7, 3, -0.1)
    }
    // shockwaves + light pillars + 3D charge impact bursts (animate with realDt so they pop crisply even during hitstop!)
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i]
      s.t += realDt
      const k = s.t / s.life
      if (k >= 1) { this.fxLayer.remove(s.m); s.m.material.dispose(); this.shockwaves.splice(i, 1); continue }
      if (s.pillar) {
        const sc = s.r * (0.65 + k * 0.65)
        s.m.scale.set(sc, s.baseH * (1 + k * 0.3), sc)
        s.m.material.opacity = 0.72 * (1 - k)
      } else {
        s.m.scale.setScalar(0.5 + s.r * (1 - Math.pow(1 - k, 3)))
        s.m.material.opacity = 0.95 * (1 - k)
      }
    }
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i]
      b.t += realDt
      const k = b.t / b.life
      if (k >= 1) { this.fxLayer.remove(b.g); b.mats.forEach((m) => m.dispose()); this.bursts.splice(i, 1); continue }
      const ease = 1 - Math.pow(1 - k, 3)
      b.core.scale.setScalar(Math.max(0.01, (1.4 + ease * 2.2) * (1 - k * 0.9)))
      b.slash1.scale.setScalar(1.8 + ease * 4.2)
      b.slash1.rotation.z += realDt * 9
      b.slash2.scale.setScalar(1.5 + ease * 3.6)
      b.slash2.rotation.z -= realDt * 11
      for (const sp of b.spikes) {
        sp.position.z = ease * 4.5
        sp.scale.set(1.2 * (1 - k * 0.6), 1.2 * (1 - k * 0.6), 1.6 + ease * 2.4)
      }
      b.mats[0].opacity = Math.max(0, 1 - k * 1.6)
      b.mats[1].opacity = Math.max(0, 0.95 * (1 - k))
      b.mats[2].opacity = Math.max(0, 0.95 * (1 - k))
    }
    // arrow rain impact flashes (plunging energy shafts fading out cleanly)
    for (let i = this.arrowImpacts.length - 1; i >= 0; i--) {
      const a = this.arrowImpacts[i]
      a.t += realDt
      const k = a.t / a.life
      if (k >= 1) { this.fxLayer.remove(a.g); a.mat.dispose(); this.arrowImpacts.splice(i, 1); continue }
      a.mat.opacity = Math.max(0, (1 - k) * 0.92)
      const s = 1 + k * 0.35
      a.g.scale.set(s, 1 - k * 0.25, s)
    }
    // forts
    for (const f of this.forts) {
      if (f.userData.shake > 0) {
        f.userData.shake -= realDt
        f.position.x = Math.sin(t * 80) * f.userData.shake * 1.2
      } else f.position.x = 0
      for (const ch of f.children) if (ch.userData.flag) ch.rotation.y = Math.sin(t * 2.5 + ch.position.x) * 0.25
    }
    if (this.clouds) for (const c of this.clouds) { c.position.x += c.userData.v * realDt; if (c.position.x > 300) c.position.x = -300 }
    // Advance bespoke 15-director 3D Tactic Movie!
    if (this.movieDirector && this.movieDirector.isActive()) {
      this.movieDirector.update(realDt)
      this.tacticMovie = this.movieDirector.active
    }
    if (this.vfx) this.vfx.update(realDt)
    if (this.rangePreviewGroup && this.rangePreviewGroup.visible) {
      const pulse = 0.22 + Math.sin(t * 7.5) * 0.07
      this.rangePreviewGroup.userData.fillMat.opacity = pulse
      this.rangePreviewGroup.userData.edgeMat.opacity = 0.78 + Math.sin(t * 7.5) * 0.18
    }
    if (this.grassMat) this.grassMat.uniforms.uTime.value = t
    this.glow.update(dt)
    this.puff.update(dt)
    if (this.streaks) this.streaks.update(realDt)
    this.updateCamera(realDt, dt)
    // HTML overlays
    const w = this.w, h = this.h
    for (const v of this.views.values()) if (this.mode === 'battle') v.placeHp(this.camera, w, h)
    for (let i = this.dmgActive.length - 1; i >= 0; i--) {
      const d = this.dmgActive[i]
      d.t += realDt
      const k = d.t / d.life
      if (k >= 1) { d.el.style.display = 'none'; this.dmgPool.push(d); this.dmgActive.splice(i, 1); continue }
      const vv = this._v.set(d.x, d.y + k * 2.5, d.z).project(this.camera)
      const sc = k < 0.15 ? 0.6 + (k / 0.15) * 0.6 : 1.2 - (k - 0.15) * 0.3
      d.el.style.transform = `translate(${((vv.x + 1) / 2) * w}px, ${((1 - vv.y) / 2) * h}px) translate(-50%,-50%) scale(${sc.toFixed(2)})`
      d.el.style.opacity = k > 0.7 ? ((1 - k) / 0.3).toFixed(2) : '1'
    }
    if (this.composer) this.composer.render(realDt)
    else this.renderer.render(this.scene, this.camera)
  }

  updateCamera(dt) {
    const cam = this.camera
    const t = this.time
    let target = this._tgt || (this._tgt = new THREE.Vector3())
    let pos = this._pos || (this._pos = new THREE.Vector3())
    if (this.mode === 'diorama') {
      const a = t * 0.12
      target.set(0, 2.8, 0)
      pos.set(Math.sin(a) * 27, 9 + Math.sin(t * 0.3) * 1.5, Math.cos(a) * 27)
      this.camFocus.lerp(target, Math.min(1, dt * 2))
      this.camPos.lerp(pos, Math.min(1, dt * 2))
    } else if (this.movieDirector && this.movieDirector.isActive()) {
      this.movieDirector.applyCamera(cam, dt, this.camFocus, this.camPos)
    } else if (this.cut && this.cut.t > 0) {
      this.cut.t -= dt
      const v = this.cut.v
      const p = v.pivot.position
      const f = v.face
      const d = v.height * 2.2 + 6
      target.set(p.x, v.height * 0.55, p.z)
      pos.set(p.x + Math.sin(f + 0.7) * d, v.height * 0.8 + 2.5, p.z + Math.cos(f + 0.7) * d)
      this.camFocus.lerp(target, Math.min(1, dt * 7))
      this.camPos.lerp(pos, Math.min(1, dt * 6))
    } else if (this.battle) {
      // focus on where the action is
      let sx = 0, sz = 0, sw = 0
      const pts = []
      for (const v of this.views.values()) {
        const u = v.u
        if (!u.alive) continue
        const w = (u.engaged ? 3 : 0.6) + (u.charging ? 2 : 0) + (u.side === 0 ? 0.4 : 0) + (u.boss ? 1.5 : 0)
        sx += v.pivot.position.x * w; sz += v.pivot.position.z * w; sw += w
        pts.push(v.pivot.position)
      }
      for (const m of this.tgMeshes.values()) { sx += m.g.position.x * 3; sz += m.g.position.z * 3; sw += 3 }
      if (sw > 0) { sx /= sw; sz /= sw }
      let spread = 0
      for (const p of pts) spread = Math.max(spread, Math.hypot(p.x - sx, p.z - sz) * 0.75)
      const dist = Math.min(78, Math.max(34, spread * 1.25 + 22))
      this.camDist += (dist - this.camDist) * Math.min(1, dt * 0.8)
      target.set(sx, 2, Math.min(52, sz))
      const sway = Math.sin(t * 0.13) * 0.35
      let effDist = this.camDist
      let effH = this.camDist * 0.48
      let sideOff = 0
      let targetFov = 40
      let targetRoll = 0

      // Layer 3: Clear, punchy dynamic camera angle shift on charge impact or Tactic Movie
      let camLerpPos = 1.1, camLerpFocus = 1.6
      if (this.movieCam) {
        this.movieCam.t -= dt
        if (this.movieCam.t <= 0) {
          this.movieCam = null
        } else {
          const prog = 1 - this.movieCam.t / this.movieCam.max
          const env = prog < 0.18 ? prog / 0.18 : Math.pow(1 - (prog - 0.18) / 0.82, 1.35)
          target.x = THREE.MathUtils.lerp(target.x, this.movieCam.x, 0.82 * env)
          target.z = THREE.MathUtils.lerp(target.z, Math.min(52, this.movieCam.z), 0.82 * env)
          target.y = 2.6 + (this.movieCam.isSuper ? 1.8 : 1.0) * env
          effDist *= 1 - (this.movieCam.isSuper ? 0.32 : 0.22) * env
          effH *= 1 - (this.movieCam.isSuper ? 0.34 : 0.24) * env
          sideOff = this.movieCam.sideSign * (this.movieCam.isSuper ? 22 : 14) * env
          targetFov = 40 - (this.movieCam.isSuper ? 7.5 : 4.5) * env
          targetRoll = this.movieCam.sideSign * (this.movieCam.isSuper ? 0.055 : 0.03) * env
          camLerpPos = prog < 0.28 ? 8.5 : 3.0
          camLerpFocus = prog < 0.28 ? 9.5 : 3.4
        }
      } else if (this.chargeCam) {
        this.chargeCam.t -= dt
        if (this.chargeCam.t <= 0) {
          this.chargeCam = null
        } else {
          const prog = 1 - this.chargeCam.t / this.chargeCam.max
          // Snappy punch-in (first 16%), heroic hold & smooth glide back
          const env = prog < 0.16 ? prog / 0.16 : Math.pow(1 - (prog - 0.16) / 0.84, 1.5)
          target.x = THREE.MathUtils.lerp(target.x, this.chargeCam.x, 0.72 * env)
          target.z = THREE.MathUtils.lerp(target.z, Math.min(52, this.chargeCam.z), 0.72 * env)
          target.y = 2.0 + 0.6 * env
          effDist *= 1 - 0.34 * env
          effH *= 1 - 0.42 * env
          sideOff = this.chargeCam.sideSign * 19.0 * env
          targetFov = 40 - 8.5 * env
          targetRoll = this.chargeCam.sideSign * 0.085 * env
          camLerpPos = prog < 0.25 ? 11.0 : 3.2
          camLerpFocus = prog < 0.25 ? 12.0 : 3.6
        }
      }

      if (Math.abs(cam.fov - targetFov) > 0.05) {
        cam.fov += (targetFov - cam.fov) * Math.min(1, dt * 14)
        cam.updateProjectionMatrix()
      }
      this.camRoll += (targetRoll - this.camRoll) * Math.min(1, dt * 14)

      pos.set(target.x * 0.72 + Math.sin(sway) * effDist * 0.55 + sideOff, effH, target.z + Math.cos(sway) * effDist * 0.85)
      this.camFocus.lerp(target, Math.min(1, dt * camLerpFocus))
      this.camPos.lerp(pos, Math.min(1, dt * camLerpPos))
    }
    cam.position.copy(this.camPos)
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 2.4)
      // Distance-scaled directional shake so it's unmistakable at every zoom level
      const s = this.shake * this.shake * Math.max(1.8, this.camDist * 0.068)
      const dirKick = Math.sin(t * 85) * s * 0.85
      cam.position.x += (Math.random() - 0.5) * s + this.shakeDir.x * dirKick
      cam.position.y += (Math.random() - 0.5) * s * 0.9
      cam.position.z += this.shakeDir.y * dirKick * 0.55
    }
    cam.lookAt(this.camFocus)
    const shakeRoll = this.shake > 0.2 ? Math.sin(t * 95) * this.shake * 0.018 : 0
    if (Math.abs(this.camRoll + shakeRoll) > 0.0005) cam.rotateZ(this.camRoll + shakeRoll)
  }
}

const SPHERE_LO = new THREE.SphereGeometry(1, 12, 8)
const PORTRAIT_FOCUS = { mole: 0.62, chick: 0.55, hedgehog: 0.6, fox: 0.72, bluebird: 0.6, sprout: 0.55, bunny: 0.68, boar: 0.62, shroom: 0.6, mammoth: 0.62, golem: 0.72, bear: 0.72 }
const PORTRAIT_DIST = { mole: 1.7, chick: 1.8, hedgehog: 1.7, fox: 1.5, bluebird: 1.7, sprout: 1.7, bunny: 1.5, boar: 1.6, shroom: 1.7, mammoth: 1.45, golem: 1.25, bear: 1.2 }

function fakeUnit(sp, x, y, slot, evo = null) {
  return { id: 'd' + slot, sp, evo, side: 0, x, y, face: 0, moveAmt: 0, alive: true, hp: 1, maxHp: 1, r: SPECIES[sp].r, type: SPECIES[sp].type, buffs: [], invT: 0, stunT: 0, flash: 0, lungeT: 0, charging: false, vx: 0, vy: 0 }
}
