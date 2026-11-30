// three.js battlefield: biomes, castles, monsters, effects, auto camera and portraits.
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { buildMonster } from './monsters.js'
import { SKILLS, SPECIES } from './data.js'

export const VIS_HEIGHT = { mole: 3.2, chick: 2.8, hedgehog: 3.2, fox: 3.6, bluebird: 3.2, sprout: 3.2, bunny: 3.7, boar: 3.4, shroom: 3.1, mammoth: 6.6, golem: 7.2, bear: 11 }
const PLAYER_COL = new THREE.Color(0x3b82f6)
const ENEMY_COL = new THREE.Color(0xe0504a)

const BIOME = {
  meadow: { sky: [0x58a9f5, 0xdcf2ff], fog: 0xd2ebf7, grass: '#7cc257', grass2: '#62ad47', grass3: '#9bd46a', path: '#dcc48e', foliage: [0x4f9e3f, 0x67b84b, 0x3f8a3a, 0x7cc455], pine: [0x2f7a46, 0x3a8a50], flowers: [0xffffff, 0xffe066, 0xff9ec4], sun: 0xfff0d2, sunI: 2.5, hemi: [0xd6ecff, 0x5a7a3a], pineRatio: 0.3, mountain: 0x89a9c4 },
  forest: { sky: [0x5aa6d6, 0xd8f0e4], fog: 0xb9dccc, grass: '#5ea44c', grass2: '#4a8a3e', grass3: '#7cbd5c', path: '#ccab78', foliage: [0x2f7a3a, 0x3e8e46, 0x2a6a36, 0x4f9e48], pine: [0x1f5e3a, 0x2a6e42, 0x245a36], flowers: [0xfff6d0, 0xb8e0ff, 0xff6a5a], sun: 0xfff3dc, sunI: 2.2, hemi: [0xcfe8e0, 0x3a5a2a], pineRatio: 0.65, mountain: 0x7a9fb0 },
  autumn: { sky: [0x6a9fe6, 0xffe4bd], fog: 0xf0dcbf, grass: '#b4b65c', grass2: '#9c9a48', grass3: '#cfcf72', path: '#dbbb86', foliage: [0xe07b39, 0xf2b134, 0xc94c3a, 0xe89a2b], pine: [0x4a6e3a, 0x5a7a42], flowers: [0xffd36b, 0xff8a3a, 0xffffff], sun: 0xffd9a8, sunI: 2.5, hemi: [0xffe9cc, 0x6a5a2a], pineRatio: 0.25, mountain: 0xa891a0 },
  grove: { sky: [0x4b4a9e, 0xf7a46e], fog: 0xc99aa0, grass: '#4f9060', grass2: '#3c7548', grass3: '#69ad78', path: '#ad9a80', foliage: [0x2c6e4f, 0x3f8f62, 0x7a5fb0, 0x356e58], pine: [0x234f3c, 0x2c5a48], flowers: [0xffc2f0, 0x9ae6ff, 0xfff2a8], sun: 0xffad78, sunI: 2.1, hemi: [0xb8a8e8, 0x3a3a4a], pineRatio: 0.4, mountain: 0x6a5a8a, fireflies: true },
}

const fx = (x) => x - 50
const fz = (y) => y - 65

// ------------------------------------------------------------------ particles
class Particles {
  constructor(scene, max, additive) {
    this.max = max
    this.n = 0
    const g = new THREE.BufferGeometry()
    this.pos = new Float32Array(max * 3)
    this.col = new Float32Array(max * 3)
    this.size = new Float32Array(max)
    this.alpha = new Float32Array(max)
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage))
    this.geo = g
    this.vel = new Float32Array(max * 3)
    this.life = new Float32Array(max)
    this.maxLife = new Float32Array(max)
    this.grav = new Float32Array(max)
    this.size0 = new Float32Array(max)
    this.grow = new Float32Array(max)
    this.mat = new THREE.ShaderMaterial({
      uniforms: { scale: { value: 600 } },
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA;
        uniform float scale;
        void main(){ vC=color; vA=alpha; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*scale/max(1.0,-mv.z); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying vec3 vC; varying float vA;
        void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d); if(r>0.5) discard; float a=smoothstep(0.5,${additive ? '0.0' : '0.28'},r)*vA; gl_FragColor=vec4(vC,a); }`,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    })
    this.points = new THREE.Points(g, this.mat)
    this.points.frustumCulled = false
    this.points.renderOrder = additive ? 3 : 2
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
    this.alpha[i] = 1
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      this.life[i] -= dt
      if (this.life[i] <= 0) {
        const j = --this.n
        if (i !== j) {
          for (let k = 0; k < 3; k++) {
            this.pos[i * 3 + k] = this.pos[j * 3 + k]; this.vel[i * 3 + k] = this.vel[j * 3 + k]; this.col[i * 3 + k] = this.col[j * 3 + k]
          }
          this.size0[i] = this.size0[j]; this.life[i] = this.life[j]; this.maxLife[i] = this.maxLife[j]; this.grav[i] = this.grav[j]; this.grow[i] = this.grow[j]
          i--
        }
        continue
      }
      this.vel[i * 3 + 1] -= this.grav[i] * dt
      const drag = 1 - Math.min(1, dt * 1.5)
      this.vel[i * 3] *= drag; this.vel[i * 3 + 2] *= drag
      this.pos[i * 3] += this.vel[i * 3] * dt
      this.pos[i * 3 + 1] = Math.max(0.1, this.pos[i * 3 + 1] + this.vel[i * 3 + 1] * dt)
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt
      const k = this.life[i] / this.maxLife[i]
      this.alpha[i] = Math.min(1, k * 2.2)
      this.size[i] = this.size0[i] * (1 + (1 - k) * this.grow[i])
    }
    this.geo.setDrawRange(0, this.n)
    for (const a of ['position', 'color', 'size', 'alpha']) this.geo.attributes[a].needsUpdate = true
  }
  clear() { this.n = 0 }
}

// ------------------------------------------------------------------ textures
function auraTexture() {
  const c = document.createElement('canvas')
  c.width = 128; c.height = 256
  const g = c.getContext('2d')
  g.fillStyle = '#000'
  g.fillRect(0, 0, 128, 256)
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * 128
    const w = 2 + Math.random() * 7
    const grad = g.createLinearGradient(0, 0, 0, 256)
    grad.addColorStop(0, 'rgba(255,255,255,0)')
    grad.addColorStop(0.3 + Math.random() * 0.3, `rgba(255,255,255,${0.5 + Math.random() * 0.5})`)
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grad
    g.fillRect(x, 0, w, 256)
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

function groundTexture(b) {
  const S = 2048
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')
  // ground plane is 320 x 340 world units, centred; map world (X,Z) → px
  const W = 320, H = 340
  const px = (X) => ((X + W / 2) / W) * S
  const pz = (Z) => ((Z + H / 2) / H) * S
  g.fillStyle = b.grass
  g.fillRect(0, 0, S, S)
  const rnd = mulberry(7)
  // soft colour patches
  for (let i = 0; i < 160; i++) {
    const x = rnd() * S, y = rnd() * S, r = 40 + rnd() * 160
    const grad = g.createRadialGradient(x, y, 0, x, y, r)
    const col = rnd() < 0.5 ? b.grass2 : b.grass3
    grad.addColorStop(0, hexA(col, 0.45))
    grad.addColorStop(1, hexA(col, 0))
    g.fillStyle = grad
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  // dirt path between the castles (wobbly), plus side paths
  g.lineCap = 'round'
  const path = (pts, w, col, a) => {
    g.strokeStyle = hexA(col, a)
    g.lineWidth = w
    g.beginPath()
    pts.forEach(([X, Z], i) => (i ? g.lineTo(px(X), pz(Z)) : g.moveTo(px(X), pz(Z))))
    g.stroke()
  }
  const main = []
  for (let z = -80; z <= 80; z += 8) main.push([Math.sin(z * 0.06) * 6, z])
  path(main, 110, b.path, 0.35)
  path(main, 70, b.path, 0.75)
  const side = []
  for (let z = -40; z <= 40; z += 8) side.push([-30 + Math.sin(z * 0.08) * 8, z])
  path([[-4, -40], ...side, [-4, 40]], 26, b.path, 0.35)
  // castle forecourts
  for (const Z of [-66, 66]) {
    const grad = g.createRadialGradient(px(0), pz(Z), 0, px(0), pz(Z), 200)
    grad.addColorStop(0, hexA(b.path, 0.85))
    grad.addColorStop(1, hexA(b.path, 0))
    g.fillStyle = grad
    g.fillRect(0, pz(Z) - 220, S, 440)
  }
  // pebbles on the path
  for (let i = 0; i < 500; i++) {
    const t = rnd()
    const Z = -80 + t * 160
    const X = Math.sin(Z * 0.06) * 6 + (rnd() - 0.5) * 16
    g.fillStyle = hexA(rnd() < 0.5 ? '#ffffff' : '#8a7a5a', 0.25)
    g.beginPath(); g.arc(px(X), pz(Z), 1.5 + rnd() * 3, 0, 7); g.fill()
  }
  // grass strokes
  for (let i = 0; i < 26000; i++) {
    const x = rnd() * S, y = rnd() * S
    const col = rnd() < 0.5 ? b.grass2 : b.grass3
    g.strokeStyle = hexA(col, 0.55)
    g.lineWidth = 1.2 + rnd() * 1.2
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + (rnd() - 0.5) * 4, y - 4 - rnd() * 6)
    g.stroke()
  }
  // field boundary hint
  g.strokeStyle = 'rgba(255,255,255,0.13)'
  g.lineWidth = 6
  g.setLineDash([22, 18])
  g.strokeRect(px(-50), pz(-65), px(50) - px(-50), pz(65) - pz(-65))
  g.setLineDash([])
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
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

// ------------------------------------------------------------------ unit view
class UnitView {
  constructor(world, u) {
    this.world = world
    this.u = u
    const m = buildMonster(u.sp)
    this.m = m
    this.pivot = new THREE.Group()
    this.scale = VIS_HEIGHT[u.sp] / m.info.height
    m.root.scale.setScalar(this.scale)
    this.pivot.add(m.root)
    this.height = VIS_HEIGHT[u.sp]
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
    // charge aura
    this.aura = new THREE.Mesh(world.auraGeo, u.side === 0 ? world.auraMatP : world.auraMatE)
    this.aura.scale.set(u.r * 1.3, this.height * 0.9, u.r * 1.3)
    this.aura.visible = false
    this.aura.renderOrder = 4
    this.pivot.add(this.aura)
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
    body.position.y = Math.abs(s) * 0.09 * move + Math.sin(t * 3 + this.phase * 0.1) * 0.015
    body.position.z = lunge * 0.22
    body.rotation.x = 0.12 * move + (u.charging ? 0.22 : 0) + lunge * 0.18 + (stun ? Math.sin(t * 9) * 0.08 : 0)
    body.rotation.z = stun ? Math.sin(t * 7) * 0.12 : Math.sin(this.phase * 0.5) * 0.04 * move
    const squash = 1 + Math.sin(t * 3.2 + this.phase * 0.07) * 0.025 - Math.abs(s) * 0.04 * move
    body.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash))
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
    // flash / ghost
    const flash = u.flash > 0
    this.dodgeT -= dt
    this.setGhost(this.dodgeT > 0)
    for (const mat of this.m.mats) {
      if (this.dodgeT > 0) { mat.emissive.setRGB(0.25, 0.8, 1); mat.emissiveIntensity = 0.6 + Math.sin(t * 30) * 0.2 }
      else if (flash) { mat.emissive.setRGB(1, 1, 1); mat.emissiveIntensity = 0.9 }
      else if (u.invT > 0) { mat.emissive.setRGB(1, 1, 0.8); mat.emissiveIntensity = 0.25 + Math.sin(t * 20) * 0.15 }
      else { mat.emissive.copy(mat.userData.baseEmissive); mat.emissiveIntensity = mat.userData.baseEI }
    }
    // aura
    this.aura.visible = u.charging
    if (u.charging) {
      this.aura.rotation.y += dt * 9
      const k = 1 + Math.sin(t * 20) * 0.06
      this.aura.scale.set(u.r * 1.3 * k, this.height * 0.95, u.r * 1.3 * k)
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
    this.pivot.traverse((o) => { if (o.isMesh && o.geometry !== this.world.auraGeo && o.geometry !== this.world.starGeo) o.geometry.dispose() })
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
    r.toneMappingExposure = 1.05
    r.shadowMap.enabled = true
    r.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer = r
    const scene = new THREE.Scene()
    this.scene = scene
    const pm = new THREE.PMREMGenerator(r)
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environmentIntensity = 0.45
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.5, 900)
    this.camera.position.set(0, 30, 90)
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x556633, 1.0)
    scene.add(this.hemi)
    const sun = new THREE.DirectionalLight(0xffffff, 2.4)
    sun.position.set(45, 80, 55)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    const sc = sun.shadow.camera
    sc.left = -85; sc.right = 85; sc.top = 95; sc.bottom = -95; sc.near = 10; sc.far = 260
    sun.shadow.bias = -0.0006
    sun.shadow.normalBias = 0.4
    sun.shadow.radius = 4
    scene.add(sun)
    scene.add(sun.target)
    this.sun = sun
    // sky dome
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() } },
      vertexShader: 'varying vec3 vP; void main(){ vP=(modelMatrix*vec4(position,1.0)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h=normalize(vP-cameraPosition).y; gl_FragColor=vec4(mix(bottom,top,smoothstep(-0.05,0.45,h)),1.0); }',
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    })
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), this.skyMat)
    this.sky.renderOrder = -1
    scene.add(this.sky)
    scene.fog = new THREE.Fog(0xd2ebf7, 140, 420)

    this.envLayer = new THREE.Group()
    this.unitLayer = new THREE.Group()
    this.fxLayer = new THREE.Group()
    scene.add(this.envLayer, this.unitLayer, this.fxLayer)

    this.glow = new Particles(scene, 2200, true)
    this.puff = new Particles(scene, 1400, false)

    // shared fx resources
    this.auraTex = auraTexture()
    this.auraGeo = new THREE.CylinderGeometry(1, 0.75, 1, 24, 1, true)
    this.auraGeo.translate(0, 0.5, 0)
    const auraMat = (c) => new THREE.MeshBasicMaterial({ color: c, map: this.auraTex, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    this.auraMatP = auraMat(0x7fe8ff)
    this.auraMatE = auraMat(0xffa35a)
    const starShape = new THREE.Shape()
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2, rr = i % 2 ? 0.18 : 0.42
      i ? starShape.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : starShape.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
    }
    this.starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.12, bevelEnabled: false })
    this.starMat = new THREE.MeshBasicMaterial({ color: 0xffe066 })
    // arrows
    const shaft = new THREE.CylinderGeometry(0.06, 0.06, 1.6, 6).rotateX(Math.PI / 2)
    const tip = new THREE.ConeGeometry(0.16, 0.4, 6).rotateX(Math.PI / 2).translate(0, 0, 0.95)
    this.arrowGeoS = shaft
    this.arrowGeoT = tip
    this.arrowMat = new THREE.MeshStandardMaterial({ color: 0x9a6332, roughness: 0.7 })
    this.tipMat = new THREE.MeshStandardMaterial({ color: 0xd8dde2, roughness: 0.4, metalness: 0.3 })
    this.orbMat = new THREE.MeshBasicMaterial({ color: 0xd9a0ff })
    this.orbGeo = new THREE.SphereGeometry(0.45, 12, 8)
    this.projMeshes = new Map()
    this.tgMeshes = new Map()
    this.zoneMeshes = new Map()
    this.shockwaves = []
    this.dmgPool = []
    this.dmgActive = []
    this.views = new Map()
    this.mode = 'diorama'
    this.camFocus = new THREE.Vector3(0, 0, 20)
    this.camPos = new THREE.Vector3(0, 30, 80)
    this.camDist = 40
    this.shake = 0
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
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.glow.mat.uniforms.scale.value = h * 0.9 * this.renderer.getPixelRatio()
    this.puff.mat.uniforms.scale.value = h * 0.9 * this.renderer.getPixelRatio()
  }

  // -------------------------------------------------------------- environment
  setBiome(name) {
    if (this.biome === name) return
    this.biome = name
    const b = BIOME[name]
    // dispose old
    this.envLayer.traverse((o) => { if (o.isMesh || o.isInstancedMesh) { o.geometry.dispose(); if (o.material.map) o.material.map.dispose(); o.material.dispose() } })
    this.envLayer.clear()
    this.forts = []
    this.skyMat.uniforms.top.value.setHex(b.sky[0])
    this.skyMat.uniforms.bottom.value.setHex(b.sky[1])
    this.scene.fog.color.setHex(b.fog)
    this.sun.color.setHex(b.sun)
    this.sun.intensity = b.sunI
    this.hemi.color.setHex(b.hemi[0])
    this.hemi.groundColor.setHex(b.hemi[1])
    this.fireflies = !!b.fireflies
    const rnd = mulberry(name.length * 99 + 3)

    // ground
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(320, 340), new THREE.MeshStandardMaterial({ map: groundTexture(b), roughness: 0.95 }))
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    this.envLayer.add(ground)
    // outer ground to the horizon
    const outer = new THREE.Mesh(new THREE.CircleGeometry(600, 48), new THREE.MeshStandardMaterial({ color: new THREE.Color(b.grass2).multiplyScalar(0.95), roughness: 1 }))
    outer.rotation.x = -Math.PI / 2
    outer.position.y = -0.05
    this.envLayer.add(outer)

    // trees around the field
    const trees = []
    const tryTree = (x, z, s) => {
      if (Math.abs(x) < 54 && Math.abs(z) < 74) return
      if (Math.abs(x) < 64 && Math.abs(z) > 66 && Math.abs(z) < 82) return // behind castles stays open
      trees.push({ x, z, s, pine: rnd() < b.pineRatio })
    }
    for (let i = 0; i < 520; i++) {
      const x = (rnd() - 0.5) * 300, z = (rnd() - 0.5) * 320
      tryTree(x, z, 0.8 + rnd() * 0.8)
    }
    for (let z = -70; z <= 70; z += 7) for (const sgn of [-1, 1]) tryTree(sgn * (57 + rnd() * 6), z + rnd() * 4, 0.7 + rnd() * 0.5)
    this.buildTrees(trees, b, rnd)

    // grass tufts + flowers inside the field (instanced)
    const tuftGeo = new THREE.ConeGeometry(0.18, 0.9, 4)
    tuftGeo.translate(0, 0.45, 0)
    const tuftMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(b.grass3), roughness: 0.9 })
    const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, 1800)
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3(), pv = new THREE.Vector3()
    const col = new THREE.Color()
    for (let i = 0; i < 1800; i++) {
      const x = (rnd() - 0.5) * 150, z = (rnd() - 0.5) * 170
      e.set((rnd() - 0.5) * 0.5, rnd() * 6, (rnd() - 0.5) * 0.5)
      q.setFromEuler(e)
      const s = 0.6 + rnd() * 0.9
      m4.compose(pv.set(x, 0, z), q, sv.set(s, s * (0.7 + rnd() * 0.8), s))
      tufts.setMatrixAt(i, m4)
      col.set(rnd() < 0.5 ? b.grass2 : b.grass3)
      tufts.setColorAt(i, col)
    }
    tufts.receiveShadow = true
    this.envLayer.add(tufts)
    const flGeo = new THREE.IcosahedronGeometry(0.28, 0)
    const fl = new THREE.InstancedMesh(flGeo, new THREE.MeshStandardMaterial({ roughness: 0.6 }), 520)
    for (let i = 0; i < 520; i++) {
      const x = (rnd() - 0.5) * 160, z = (rnd() - 0.5) * 180
      m4.compose(pv.set(x, 0.35 + rnd() * 0.3, z), q.identity(), sv.setScalar(0.7 + rnd() * 0.8))
      fl.setMatrixAt(i, m4)
      col.setHex(b.flowers[Math.floor(rnd() * b.flowers.length)])
      fl.setColorAt(i, col)
    }
    this.envLayer.add(fl)

    // rocks near the edges
    const rockGeo = new THREE.IcosahedronGeometry(1, 0)
    const rocks = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ color: 0xa8a49c, roughness: 0.9, flatShading: true }), 60)
    for (let i = 0; i < 60; i++) {
      const sgn = rnd() < 0.5 ? -1 : 1
      const x = sgn * (50 + rnd() * 16), z = (rnd() - 0.5) * 150
      e.set(rnd(), rnd() * 6, rnd())
      q.setFromEuler(e)
      const s = 0.8 + rnd() * 2.4
      m4.compose(pv.set(x, s * 0.3, z), q, sv.set(s * 1.3, s * 0.8, s))
      rocks.setMatrixAt(i, m4)
      col.setHex(0xa8a49c).offsetHSL(0, 0, (rnd() - 0.5) * 0.12)
      rocks.setColorAt(i, col)
    }
    rocks.castShadow = rocks.receiveShadow = true
    this.envLayer.add(rocks)

    // mountains
    const mGeo = new THREE.ConeGeometry(1, 1, 7)
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + rnd() * 0.2
      const R = 330 + rnd() * 90
      const h = 70 + rnd() * 90
      const mm = new THREE.Mesh(mGeo, new THREE.MeshStandardMaterial({ color: new THREE.Color(b.mountain).offsetHSL(0, 0, (rnd() - 0.5) * 0.1), roughness: 1, flatShading: true }))
      mm.scale.set(h * 1.2, h, h * 1.1)
      mm.position.set(Math.cos(a) * R, h / 2 - 2, Math.sin(a) * R)
      mm.rotation.y = rnd() * 3
      this.envLayer.add(mm)
      const cap = new THREE.Mesh(mGeo, new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 1, flatShading: true }))
      cap.scale.set(h * 0.38, h * 0.3, h * 0.35)
      cap.position.set(mm.position.x, h - 2 - h * 0.15 + 0.5, mm.position.z)
      cap.rotation.y = mm.rotation.y
      if (name !== 'grove') this.envLayer.add(cap)
    }
    // clouds
    this.clouds = []
    const cMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0xffffff, emissiveIntensity: 0.25 })
    for (let i = 0; i < 12; i++) {
      const cg = new THREE.Group()
      const n = 4 + Math.floor(rnd() * 4)
      for (let k = 0; k < n; k++) {
        const s = new THREE.Mesh(SPHERE_LO, cMat)
        const r = 5 + rnd() * 6
        s.scale.set(r, r * 0.7, r)
        s.position.set((k - n / 2) * 6 + rnd() * 3, rnd() * 3, rnd() * 5)
        cg.add(s)
      }
      cg.position.set((rnd() - 0.5) * 500, 70 + rnd() * 40, -100 - rnd() * 300)
      cg.userData.v = 1 + rnd() * 2
      this.clouds.push(cg)
      this.envLayer.add(cg)
    }
    // castles
    this.forts = [this.buildFort(0x3b82f6, 1), this.buildFort(0xe0504a, -1)]
  }

  buildTrees(trees, b, rnd) {
    const trunkGeo = new THREE.CylinderGeometry(0.35, 0.55, 1, 7)
    trunkGeo.translate(0, 0.5, 0)
    const blobGeo = new THREE.IcosahedronGeometry(1, 2)
    const coneGeo = new THREE.ConeGeometry(1, 1, 9)
    coneGeo.translate(0, 0.5, 0)
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8a5a3a, roughness: 0.9 })
    const leafMat = new THREE.MeshStandardMaterial({ roughness: 0.85 })
    const nRound = trees.filter((t) => !t.pine).length
    const nPine = trees.length - nRound
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length)
    const blobs = new THREE.InstancedMesh(blobGeo, leafMat, nRound * 3)
    const cones = new THREE.InstancedMesh(coneGeo, leafMat.clone(), nPine * 3)
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), col = new THREE.Color()
    let ti = 0, bi = 0, ci = 0
    for (const t of trees) {
      const s = t.s * 2.2
      const th = t.pine ? 2.2 * s : 2.6 * s
      m4.compose(pv.set(t.x, 0, t.z), q.identity(), sv.set(s, th, s))
      trunks.setMatrixAt(ti++, m4)
      if (t.pine) {
        const c = b.pine[Math.floor(rnd() * b.pine.length)]
        for (let k = 0; k < 3; k++) {
          const w = s * (2.6 - k * 0.65), h = s * (2.6 - k * 0.4)
          m4.compose(pv.set(t.x, th * 0.6 + k * s * 1.45, t.z), q.identity(), sv.set(w, h, w))
          cones.setMatrixAt(ci, m4)
          cones.setColorAt(ci++, col.setHex(c).offsetHSL(0, 0, k * 0.03))
        }
      } else {
        const c = b.foliage[Math.floor(rnd() * b.foliage.length)]
        for (let k = 0; k < 3; k++) {
          const r = s * (1.6 - k * 0.3) * (0.9 + rnd() * 0.2)
          const ox = (k === 0 ? 0 : (rnd() - 0.5) * s * 1.6), oz = (k === 0 ? 0 : (rnd() - 0.5) * s * 1.6)
          m4.compose(pv.set(t.x + ox, th + r * 0.6 + (k ? -s * 0.3 : s * 0.4), t.z + oz), q.identity(), sv.set(r, r * 0.9, r))
          blobs.setMatrixAt(bi, m4)
          blobs.setColorAt(bi++, col.setHex(c).offsetHSL(0, 0, (rnd() - 0.4) * 0.08))
        }
      }
    }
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

  // -------------------------------------------------------------- portraits
  makePortraits(species) {
    const size = 192
    const pr = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
    pr.setSize(size, size, false)
    pr.setPixelRatio(1)
    pr.outputColorSpace = THREE.SRGBColorSpace
    pr.toneMapping = THREE.ACESFilmicToneMapping
    pr.setClearColor(0x000000, 0)
    const sc = new THREE.Scene()
    const pm = new THREE.PMREMGenerator(pr)
    sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture
    sc.environmentIntensity = 0.6
    sc.add(new THREE.HemisphereLight(0xffffff, 0x88aa66, 1.2))
    const dl = new THREE.DirectionalLight(0xfff0dd, 2.2)
    dl.position.set(2, 4, 5)
    sc.add(dl)
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100)
    const out = {}
    for (const sp of species) {
      const m = buildMonster(sp)
      sc.add(m.root)
      const box = new THREE.Box3().setFromObject(m.root)
      const h = box.max.y - box.min.y
      const fy = PORTRAIT_FOCUS[sp] ?? 0.62
      const target = new THREE.Vector3(0, box.min.y + h * fy, (box.max.z + box.min.z) / 2 + 0.05)
      const dist = h * (PORTRAIT_DIST[sp] ?? 1.9)
      cam.position.set(target.x + dist * 0.42, target.y + dist * 0.18, target.z + dist * 0.9)
      cam.lookAt(target)
      pr.render(sc, cam)
      const c = document.createElement('canvas')
      c.width = c.height = size
      const g = c.getContext('2d')
      g.drawImage(pr.domElement, 0, 0)
      out[sp] = { canvas: c, url: c.toDataURL('image/png') }
      sc.remove(m.root)
      m.root.traverse((o) => o.isMesh && o.geometry.dispose())
      m.mats.forEach((x) => x.dispose())
    }
    pr.dispose()
    pr.forceContextLoss?.()
    this.portraits = out
    return out
  }

  // -------------------------------------------------------------- units
  clearUnits() {
    for (const v of this.views.values()) v.dispose()
    this.views.clear()
    for (const m of this.projMeshes.values()) this.fxLayer.remove(m)
    this.projMeshes.clear()
    for (const m of this.tgMeshes.values()) this.fxLayer.remove(m.g)
    this.tgMeshes.clear()
    for (const m of this.zoneMeshes.values()) this.fxLayer.remove(m)
    this.zoneMeshes.clear()
    for (const s of this.shockwaves) this.fxLayer.remove(s.m)
    this.shockwaves = []
    for (const d of this.dmgActive) d.el.style.display = 'none'
    this.dmgPool.push(...this.dmgActive)
    this.dmgActive = []
    this.glow.clear(); this.puff.clear()
  }

  showDiorama(team) {
    this.clearUnits()
    this.mode = 'diorama'
    this.battle = null
    const n = team.length
    team.forEach((m, i) => {
      const a = n === 1 ? 0 : ((i / (n - 1)) - 0.5) * 1.6
      const u = fakeUnit(m.sp, 50 + Math.sin(a) * 12, 65 + 3 - Math.cos(a) * 6, i)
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
          const p = w.pivot.position
          C.setHex(0xffd27a)
          for (let i = 0; i < 30; i++) { const a = Math.random() * 6.28; P.emit(p.x, 1.5 + Math.random() * 2, p.z, Math.cos(a) * 26, Math.random() * 10, Math.sin(a) * 26, C, 1.2, 0.4, 20) }
          this.addShock(p.x, p.z, 0xffc070, 8, 0.4)
        }
        this.shake = Math.max(this.shake, 0.8)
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
      case 'zoneEnd': { const m = this.zoneMeshes.get(e.z.id); if (m) { this.fxLayer.remove(m); this.zoneMeshes.delete(e.z.id) } break }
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
      case 'trample': case 'chargeHit': {
        const w = this.views.get(e.v.id)
        if (w) { C.setHex(0xcbb38a); const p = w.pivot.position; for (let i = 0; i < 8; i++) D.emit(p.x, 0.6, p.z, (Math.random() - 0.5) * 10, 2 + Math.random() * 3, (Math.random() - 0.5) * 10, C, 2.2, 0.6, 4, 1) }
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

  addShock(x, z, color, r, life) {
    const m = new THREE.Mesh(this._shockGeo || (this._shockGeo = new THREE.RingGeometry(0.85, 1, 48)), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))
    m.rotation.x = -Math.PI / 2
    m.position.set(x, 0.25, z)
    m.scale.setScalar(0.5)
    this.fxLayer.add(m)
    this.shockwaves.push({ m, r, life, t: 0 })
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
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: z.side === 0 ? 0xc68cf5 : 0xb44fd6, transparent: true, opacity: 0.28, depthWrite: false }))
    m.scale.set(z.r, z.r * 0.35, z.r)
    m.position.set(fx(z.x), 0, fz(z.y))
    m.userData.z = z
    this.fxLayer.add(m)
    this.zoneMeshes.set(z.id, m)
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
    // projectiles
    if (battle) {
      const live = new Set()
      for (const p of battle.projectiles) {
        live.add(p.id)
        let m = this.projMeshes.get(p.id)
        if (!m) {
          if (p.kind === 'orb') m = new THREE.Mesh(this.orbGeo, this.orbMat)
          else {
            m = new THREE.Group()
            m.add(new THREE.Mesh(this.arrowGeoS, this.arrowMat), new THREE.Mesh(this.arrowGeoT, this.tipMat))
          }
          this.fxLayer.add(m)
          this.projMeshes.set(p.id, m)
        }
        const dist = Math.hypot((p.ex ?? p.tgt.x) - p.sx, (p.ey ?? p.tgt.y) - p.sy)
        const k = p.k || 0
        const y = 2.4 + Math.sin(k * Math.PI) * (2 + dist * 0.18)
        const nx = fx(p.x), nz = fz(p.y)
        if (m.userData.last) m.lookAt(nx, y, nz)
        m.position.set(nx, y, nz)
        m.userData.last = true
        if (p.kind === 'orb') { this._c2 = this._c2 || new THREE.Color(0xd9a0ff); this.glow.emit(nx, y, nz, 0, 0.5, 0, this._c2, 1.1, 0.25) }
      }
      for (const [id, m] of this.projMeshes) if (!live.has(id)) { this.fxLayer.remove(m); this.projMeshes.delete(id) }
      // telegraph fill grows
      for (const m of this.tgMeshes.values()) {
        const k = 1 - Math.max(0, m.tg.t / m.tg.total)
        m.fill.scale.setScalar(Math.max(0.01, k))
        m.ring.material.opacity = 0.6 + Math.sin(t * 25) * 0.35
        m.g.position.set(fx(m.tg.x), 0, fz(m.tg.y))
      }
      for (const m of this.zoneMeshes.values()) {
        const z = m.userData.z
        m.material.opacity = 0.22 + Math.sin(t * 4) * 0.06
        if (Math.random() < dt * 30) {
          const a = Math.random() * 6.28, r = Math.random() * z.r
          this._c3 = this._c3 || new THREE.Color(0xd8a8ff)
          this.glow.emit(fx(z.x) + Math.cos(a) * r, 0.5, fz(z.y) + Math.sin(a) * r, 0, 2 + Math.random() * 2, 0, this._c3, 0.9, 1.0, -1)
        }
      }
      // charging dust trails
      for (const v of this.views.values()) {
        if (!v.u.alive || !v.u.charging) continue
        if (Math.random() < dt * 40) {
          this._c4 = this._c4 || new THREE.Color(0xd8c8a8)
          const p = v.pivot.position
          this.puff.emit(p.x + (Math.random() - 0.5) * 2, 0.6, p.z + (Math.random() - 0.5) * 2, -v.u.vx * 0.1, 1.5, -v.u.vy * 0.1, this._c4, 2.2, 0.55, 0, 1.2)
        }
      }
      // castle damage smoke
      battle.sides.forEach((s, i) => {
        const f = this.forts[i]
        if (!f) return
        const frac = s.castle / s.castleMax
        if (frac < 0.5 && Math.random() < dt * (frac < 0.25 ? 14 : 6)) {
          this._c5 = this._c5 || new THREE.Color()
          this._c5.setHex(frac < 0.25 && Math.random() < 0.5 ? 0xff8a3a : 0x6a6a6a)
          this.puff.emit((Math.random() - 0.5) * 40, 6 + Math.random() * 6, f.userData.z, 0, 4, 0, this._c5, 3.5, 1.6, -1, 1.5)
        }
      })
    }
    // fireflies
    if (this.fireflies && Math.random() < realDt * 20) {
      this._c6 = this._c6 || new THREE.Color(0xfff2a8)
      this.glow.emit((Math.random() - 0.5) * 140, 1 + Math.random() * 10, (Math.random() - 0.5) * 150, (Math.random() - 0.5) * 2, 0.5, (Math.random() - 0.5) * 2, this._c6, 0.7, 3, -0.1)
    }
    // shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i]
      s.t += dt
      const k = s.t / s.life
      if (k >= 1) { this.fxLayer.remove(s.m); s.m.material.dispose(); this.shockwaves.splice(i, 1); continue }
      s.m.scale.setScalar(0.5 + s.r * (1 - Math.pow(1 - k, 3)))
      s.m.material.opacity = 0.9 * (1 - k)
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
    this.glow.update(dt)
    this.puff.update(dt)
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
    this.renderer.render(this.scene, this.camera)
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
      pos.set(sx * 0.7 + Math.sin(sway) * this.camDist * 0.55, this.camDist * 0.48, Math.min(52, sz) + Math.cos(sway) * this.camDist * 0.85)
      this.camFocus.lerp(target, Math.min(1, dt * 1.6))
      this.camPos.lerp(pos, Math.min(1, dt * 1.1))
    }
    cam.position.copy(this.camPos)
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 2.5)
      const s = this.shake * this.shake * 1.2
      cam.position.x += (Math.random() - 0.5) * s
      cam.position.y += (Math.random() - 0.5) * s
    }
    cam.lookAt(this.camFocus)
  }
}

const SPHERE_LO = new THREE.SphereGeometry(1, 12, 8)
const PORTRAIT_FOCUS = { mole: 0.62, chick: 0.55, hedgehog: 0.6, fox: 0.72, bluebird: 0.6, sprout: 0.55, bunny: 0.68, boar: 0.62, shroom: 0.6, mammoth: 0.62, golem: 0.72, bear: 0.72 }
const PORTRAIT_DIST = { mole: 1.7, chick: 1.8, hedgehog: 1.7, fox: 1.5, bluebird: 1.7, sprout: 1.7, bunny: 1.5, boar: 1.6, shroom: 1.7, mammoth: 1.45, golem: 1.25, bear: 1.2 }

function fakeUnit(sp, x, y, slot) {
  return { id: 'd' + slot, sp, side: 0, x, y, face: 0, moveAmt: 0, alive: true, hp: 1, maxHp: 1, r: SPECIES[sp].r, type: SPECIES[sp].type, buffs: [], invT: 0, stunT: 0, flash: 0, lungeT: 0, charging: false, vx: 0, vy: 0 }
}
