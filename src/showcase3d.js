// Live Split-Screen 3D In-Game Battle Showcase for Evolution Choices.
// Renders 1 or 2 real-time 3D mini-battlefields inside a single shared WebGLRenderer (scissor split-screen),
// demonstrating each evolution's 3D model and its actual in-game tactic VFX against dummy enemies!
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { buildMonster } from './monsters.js'
import { CARDS, getEvoNode } from './data.js'
import { VIS_HEIGHT } from './world3d.js'
import { ManekiVfx } from './vfx.js'

const PERIOD = 2.75 // seconds per showcase loop

function makeParticles(scene, max = 350) {
  const g = new THREE.BufferGeometry()
  const pos = new Float32Array(max * 3)
  const col = new Float32Array(max * 3)
  const size = new Float32Array(max)
  const alpha = new Float32Array(max)
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage))
  g.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage))
  g.setAttribute('size', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage))
  g.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage))
  const vel = new Float32Array(max * 3)
  const life = new Float32Array(max)
  const maxLife = new Float32Array(max)
  const grav = new Float32Array(max)
  const mat = new THREE.ShaderMaterial({
    uniforms: { scale: { value: 420 } },
    vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA;
      uniform float scale;
      void main(){ vC=color; vA=alpha; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*scale/max(1.0,-mv.z); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vC; varying float vA;
      void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d); if(r>0.5) discard; float a=smoothstep(0.5,0.0,r)*vA; gl_FragColor=vec4(vC,a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
  const points = new THREE.Points(g, mat)
  points.frustumCulled = false
  points.renderOrder = 6
  scene.add(points)
  let n = 0
  return {
    mat,
    emit(x, y, z, vx, vy, vz, hex, sz, lf, gr = 14) {
      if (n >= max) return
      const i = n++
      const c = new THREE.Color(hex)
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z
      vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b
      size[i] = sz; life[i] = lf; maxLife[i] = lf; grav[i] = gr; alpha[i] = 1
    },
    update(dt) {
      for (let i = 0; i < n; i++) {
        life[i] -= dt
        if (life[i] <= 0) {
          const j = --n
          if (i !== j) {
            for (let k = 0; k < 3; k++) { pos[i * 3 + k] = pos[j * 3 + k]; vel[i * 3 + k] = vel[j * 3 + k]; col[i * 3 + k] = col[j * 3 + k] }
            size[i] = size[j]; life[i] = life[j]; maxLife[i] = maxLife[j]; grav[i] = grav[j]; i--
          }
          continue
        }
        vel[i * 3 + 1] -= grav[i] * dt
        pos[i * 3] += vel[i * 3] * dt
        pos[i * 3 + 1] = Math.max(0.15, pos[i * 3 + 1] + vel[i * 3 + 1] * dt)
        pos[i * 3 + 2] += vel[i * 3 + 2] * dt
        alpha[i] = Math.min(1, (life[i] / maxLife[i]) * 2.2)
      }
      g.setDrawRange(0, n)
      g.attributes.position.needsUpdate = true
      g.attributes.color.needsUpdate = true
      g.attributes.size.needsUpdate = true
      g.attributes.alpha.needsUpdate = true
    },
    clear() { n = 0; g.setDrawRange(0, 0) },
    dispose() { g.dispose(); mat.dispose() },
  }
}

class ShowcasePane {
  constructor(envTex, sharedGeos, phaseOffset = 0) {
    this.shared = sharedGeos
    this.phaseOffset = phaseOffset
    const scene = new THREE.Scene()
    scene.environment = envTex
    scene.environmentIntensity = 0.55
    scene.fog = new THREE.Fog(0xbfe4f7, 36, 95)
    this.scene = scene

    // Sky backdrop sphere
    const skyMat = new THREE.ShaderMaterial({
      uniforms: { top: { value: new THREE.Color(0x4fa4f5) }, bottom: { value: new THREE.Color(0xdcf2ff) } },
      vertexShader: 'varying vec3 vP; void main(){ vP=(modelMatrix*vec4(position,1.0)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h=normalize(vP).y; gl_FragColor=vec4(mix(bottom,top,smoothstep(-0.08,0.48,h)),1.0); }',
      side: THREE.BackSide, depthWrite: false, fog: false,
    })
    scene.add(new THREE.Mesh(sharedGeos.sky, skyMat))
    this.skyMat = skyMat

    // Lighting
    scene.add(new THREE.HemisphereLight(0xdff0ff, 0x5c843c, 1.15))
    const sun = new THREE.DirectionalLight(0xfff2d6, 2.3)
    sun.position.set(16, 28, 18)
    scene.add(sun)

    // Lush toy-diorama meadow arena floor + subtle ring
    const ground = new THREE.Mesh(sharedGeos.ground, new THREE.MeshStandardMaterial({ color: 0x76c252, roughness: 0.92 }))
    ground.rotation.x = -Math.PI / 2
    scene.add(ground)
    const path = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 42), new THREE.MeshStandardMaterial({ color: 0xdec68e, roughness: 0.95 }))
    path.rotation.x = -Math.PI / 2
    path.position.y = 0.03
    scene.add(path)

    // Decorative toy trees around arena edge
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8a5a3a, roughness: 0.9 })
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4b9e3f, roughness: 0.85 })
    for (const [tx, tz, sc] of [[-12, -10, 1.2], [12, -11, 1.3], [-14, 0, 1.1], [14, 1, 1.15], [-9, -17, 1.4], [9, -16, 1.3]]) {
      const tr = new THREE.Mesh(sharedGeos.trunk, trunkMat)
      tr.position.set(tx, 1.2 * sc, tz); tr.scale.setScalar(sc)
      const lf = new THREE.Mesh(sharedGeos.treeBlob, leafMat)
      lf.position.set(tx, 3.0 * sc, tz); lf.scale.set(sc * 1.6, sc * 1.4, sc * 1.6)
      scene.add(tr, lf)
    }

    this.actorLayer = new THREE.Group()
    this.fxLayer = new THREE.Group()
    scene.add(this.actorLayer, this.fxLayer)

    this.parts = makeParticles(scene, 420)
    this.vfx = new ManekiVfx(this.fxLayer)
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.5, 160)
    this.fxMeshes = []
    this.hero = null
    this.dummies = []
    this.t = phaseOffset
    this.fired = false
    this.shake = 0
    this.fxKind = 'speed'
    this.fxColor = 0x38d9f5
    this.onBurst = null
  }

  configure({ sp, evoKey, cardId, onBurst }) {
    this.clearActors()
    this.clearFx()
    this.parts.clear()
    this.onBurst = onBurst || null
    const card = CARDS[cardId] || CARDS.grandOrder
    this.fxKind = card.fx || 'speed'
    this.cardVfx = card.vfx || 'runePillar'
    this.cardColor = card.color || '#f2b134'
    this.cardRange = card.range || { shape: 'circle', r: 22 }
    this.isSuper = card.tier === 'super' || card.tier === 'ultimate'
    this.fxColor = new THREE.Color(this.cardColor).getHex()

    // Tint sky subtly for ultimate / fiery / mystic flair
    if (this.fxKind === 'fire' || this.fxKind === 'musou' || this.fxKind === 'zoneFire') {
      this.skyMat.uniforms.top.value.setHex(0x6e3a78)
      this.skyMat.uniforms.bottom.value.setHex(0xffc394)
    } else if (this.fxKind === 'lightning') {
      this.skyMat.uniforms.top.value.setHex(0x2d3b75)
      this.skyMat.uniforms.bottom.value.setHex(0xa6c8f5)
    } else if (this.fxKind === 'poison') {
      this.skyMat.uniforms.top.value.setHex(0x254d38)
      this.skyMat.uniforms.bottom.value.setHex(0x9be890)
    } else if (this.fxKind === 'dance' || this.fxKind === 'taunt') {
      this.skyMat.uniforms.top.value.setHex(0x702d6c)
      this.skyMat.uniforms.bottom.value.setHex(0xffc2e6)
    } else if (this.fxKind === 'chain' || this.fxKind === 'curse' || this.fxKind === 'shadow' || this.fxKind === 'zoneGravity') {
      this.skyMat.uniforms.top.value.setHex(0x4b3582)
      this.skyMat.uniforms.bottom.value.setHex(0xdcb8ff)
    } else {
      this.skyMat.uniforms.top.value.setHex(0x4fa4f5)
      this.skyMat.uniforms.bottom.value.setHex(0xdcf2ff)
    }

    // Build evolved 3D Hero!
    const node = getEvoNode(sp, evoKey)
    const evoVis = node?.vis || null
    const m = buildMonster(sp, evoVis)
    const h = (VIS_HEIGHT[sp] || 3.4) * (evoVis ? 1.18 : 1)
    const sc = h / m.info.height
    m.root.scale.setScalar(sc)
    const pivot = new THREE.Group()
    pivot.add(m.root)

    // Heroic golden ring + 3D charge wind-cone attached to hero
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.1, 2.65, 36),
      new THREE.MeshBasicMaterial({ color: this.fxColor, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide })
    )
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.1
    pivot.add(ring)

    const cone = new THREE.Mesh(
      this.shared.chargeCone,
      new THREE.MeshBasicMaterial({ color: this.fxColor, transparent: true, opacity: 0.65, depthWrite: false, side: THREE.DoubleSide })
    )
    cone.scale.set(2.8, h * 0.85, 5.2)
    cone.position.set(0, h * 0.5, 1.4)
    cone.visible = false
    pivot.add(cone)

    pivot.position.set(0, 0, 5.5)
    pivot.rotation.y = Math.PI // face -Z (toward enemies)
    this.actorLayer.add(pivot)
    this.hero = { pivot, m, h, cone, ring, baseZ: 5.5 }

    // Build 3 enemy training targets
    const dummySpecs = [
      { sp: 'mole', x: -3.8, z: -4.2 },
      { sp: 'hedgehog', x: 0, z: -5.4 },
      { sp: 'chick', x: 3.8, z: -4.2 },
    ]
    for (const ds of dummySpecs) {
      const dm = buildMonster(ds.sp, null)
      const dh = (VIS_HEIGHT[ds.sp] || 3.0) * 0.95
      dm.root.scale.setScalar(dh / dm.info.height)
      const dp = new THREE.Group()
      dp.add(dm.root)
      const dr = new THREE.Mesh(
        new THREE.RingGeometry(1.5, 1.9, 28),
        new THREE.MeshBasicMaterial({ color: 0xe0504a, transparent: true, opacity: 0.85, depthWrite: false })
      )
      dr.rotation.x = -Math.PI / 2; dr.position.y = 0.1
      dp.add(dr)
      dp.position.set(ds.x, 0, ds.z)
      dp.rotation.y = 0 // face +Z (toward hero)
      this.actorLayer.add(dp)
      this.dummies.push({ pivot: dp, m: dm, h: dh, bx: ds.x, bz: ds.z, recoil: 0, knockX: 0, knockZ: 0 })
    }

    this.t = this.phaseOffset
    this.fired = false
    this.shake = 0
  }

  addFxMesh(mesh, life, updateFn) {
    this.fxLayer.add(mesh)
    this.fxMeshes.push({ mesh, life, t: 0, updateFn })
  }

  spawnShock(x, z, col, maxR, life = 0.55) {
    const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide })
    const m = new THREE.Mesh(this.shared.shock, mat)
    m.rotation.x = -Math.PI / 2
    m.position.set(x, 0.25, z)
    this.addFxMesh(m, life, (k) => {
      m.scale.setScalar(0.5 + maxR * (1 - Math.pow(1 - k, 3)))
      mat.opacity = 0.95 * (1 - k)
    })
  }

  spawnPillar(x, z, col, rad, h, life = 0.6) {
    const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    const m = new THREE.Mesh(this.shared.pillar, mat)
    m.position.set(x, h * 0.5, z)
    this.addFxMesh(m, life, (k) => {
      const r = rad * (0.65 + k * 0.7)
      m.scale.set(r, h * (1 + k * 0.25), r)
      mat.opacity = 0.78 * (1 - k)
    })
  }

  spawnBurst(x, y, z, col) {
    const g = new THREE.Group()
    g.position.set(x, y, z)
    const mCore = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false })
    const mSlash = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide })
    const core = new THREE.Mesh(this.shared.sphere, mCore)
    const s1 = new THREE.Mesh(this.shared.slash, mSlash)
    s1.rotation.set(0.5, 0.3, 0.7)
    const s2 = new THREE.Mesh(this.shared.slash, mSlash)
    s2.rotation.set(-0.5, -0.4, -0.8)
    g.add(core, s1, s2)
    this.addFxMesh(g, 0.42, (k) => {
      const e = 1 - Math.pow(1 - k, 3)
      core.scale.setScalar(Math.max(0.01, (1.5 + e * 2.0) * (1 - k)))
      s1.scale.setScalar(1.6 + e * 4.5); s1.rotation.z += 0.22
      s2.scale.setScalar(1.3 + e * 3.8); s2.rotation.z -= 0.25
      mCore.opacity = Math.max(0, 1 - k * 1.5)
      mSlash.opacity = Math.max(0, 0.95 * (1 - k))
    })
  }

  triggerShowcaseEffect() {
    const k = this.fxKind
    const col = this.fxColor
    const P = this.parts
    const hero = this.hero
    if (!hero) return
    if (this.onBurst) this.onBurst()
    // Fire the authentic maneki-vfx GLSL shader Tactic Movie in the Evolution Showcase too!
    this.vfx.spawn(this.cardVfx || 'runePillar', {
      x: 0, z: hero.pivot.position.z,
      cx: 0, cz: -4.2,
      face: Math.PI,
      range: { shape: this.cardRange?.shape || 'circle', r: 12, len: 13, w: 9, arc: 1.1 },
      color: this.cardColor || '#f2b134',
      targets: this.dummies.map((d) => ({ x: d.bx, z: d.bz })),
      isSuper: this.isSuper,
      scale: 0.72,
    })

    if (k === 'fire' || k === 'zoneFire') {
      this.spawnPillar(0, -4.8, 0xff5a1f, 4.6, 20, 0.85)
      this.spawnPillar(0, -4.8, 0xffe46b, 2.5, 22, 0.65)
      this.spawnShock(0, -4.8, 0xff551a, 11.5, 0.75)
      this.spawnShock(0, -4.8, 0xffe066, 7.5, 0.55)
      for (let i = 0; i < 95; i++) {
        const a = Math.random() * 6.28, r = Math.random() * 6.5
        P.emit(Math.cos(a) * r, 0.5, -4.8 + Math.sin(a) * r, (Math.random() - 0.5) * 6, 10 + Math.random() * 14, (Math.random() - 0.5) * 6, i % 3 ? 0xff5a1f : 0xffe46b, 2.2, 0.85, -3)
      }
      this.knockDummies(0.95, 5.5)
      this.shake = 1.25
    } else if (k === 'poison') {
      this.spawnShock(0, -4.8, 0x52e048, 12.5, 0.85)
      this.spawnShock(0, -4.8, 0xc255ff, 8.5, 0.65)
      this.spawnPillar(0, -4.8, 0x52d945, 5.2, 16, 0.8)
      for (let i = 0; i < 90; i++) {
        const a = Math.random() * 6.28, r = Math.random() * 7
        P.emit(Math.cos(a) * r, 0.5, -4.8 + Math.sin(a) * r, (Math.random() - 0.5) * 5, 6 + Math.random() * 10, (Math.random() - 0.5) * 5, i % 2 ? 0x52e048 : 0xc255ff, 2.1, 0.9, -2)
      }
      this.knockDummies(0.85, 3.0)
      this.shake = 1.0
    } else if (k === 'dance') {
      this.spawnPillar(0, hero.pivot.position.z, 0xff70c8, 3.8, 28, 1.0)
      this.spawnPillar(0, hero.pivot.position.z, 0xffe484, 1.9, 32, 0.9)
      this.spawnShock(0, hero.pivot.position.z, 0xff70c8, 14.5, 0.85)
      this.spawnShock(0, -4.8, 0xffe484, 10.5, 0.72)
      for (let i = 0; i < 80; i++) {
        const a = Math.random() * 6.28, r = 1.5 + Math.random() * 6
        P.emit(Math.cos(a) * r, 0.6, hero.pivot.position.z + Math.sin(a) * r, -Math.sin(a) * 8, 8 + Math.random() * 10, Math.cos(a) * 8, i % 2 ? 0xff85d8 : 0xffe88a, 1.8, 0.95, -2)
      }
      this.knockDummies(0.8, 3.2)
      this.shake = 0.9
    } else if (k === 'taunt') {
      this.spawnShock(0, hero.pivot.position.z, 0xff4f8b, 14, 0.7)
      this.spawnPillar(0, hero.pivot.position.z, 0xff4f8b, 2.8, 18, 0.65)
      for (const d of this.dummies) {
        this.spawnPillar(d.bx, d.bz, 0xff4f8b, 1.6, 12, 0.55)
        for (let i = 0; i < 18; i++) P.emit(d.bx, 2, d.bz, -d.bx * 0.9, 4 + Math.random() * 6, 8, 0xff6aa8, 1.6, 0.55, 6)
      }
      // Pull dummies TOWARD hero!
      for (const d of this.dummies) { d.recoil = 0.85; d.knockX = -d.bx * 0.4; d.knockZ = 5.5 }
      this.shake = 0.85
    } else if (k === 'shadow') {
      this.spawnBurst(0, 2.2, -4.6, 0x8b5cff)
      this.spawnShock(0, -4.6, 0x7c4dff, 13, 0.55)
      this.spawnShock(0, -4.6, 0x26f0ff, 8.5, 0.4)
      this.spawnPillar(0, -4.6, 0x7c4dff, 3.4, 22, 0.6)
      for (let i = 0; i < 80; i++) {
        const a = Math.random() * 6.28
        P.emit(0, 2, -4.6, Math.cos(a) * 18, 5 + Math.random() * 12, Math.sin(a) * 18, i % 2 ? 0x8b5cff : 0x26f0ff, 1.8, 0.55, 16)
      }
      this.knockDummies(1.0, 6.2)
      this.shake = 1.3
    } else if (k === 'zoneSacred') {
      this.spawnPillar(0, hero.pivot.position.z, 0x2ec4b6, 4.2, 24, 0.9)
      this.spawnShock(0, hero.pivot.position.z, 0x5ef6d8, 13, 0.8)
      this.spawnShock(0, hero.pivot.position.z, 0xffe484, 9, 0.6)
      for (let i = 0; i < 60; i++) {
        const a = Math.random() * 6.28, r = Math.random() * 6
        P.emit(Math.cos(a) * r, 0.4, hero.pivot.position.z + Math.sin(a) * r, 0, 8 + Math.random() * 10, 0, i % 2 ? 0x5ef6d8 : 0xffe484, 1.8, 0.9, -2)
      }
      this.shake = 0.65
    } else if (k === 'zoneGravity') {
      this.spawnShock(0, -4.8, 0x8844ee, 13, 0.8)
      this.spawnPillar(0, -4.8, 0x9b59ff, 3.2, 22, 0.75)
      for (const d of this.dummies) { d.recoil = 0.9; d.knockX = -d.bx * 0.7; d.knockZ = 0 }
      for (let i = 0; i < 65; i++) {
        const a = Math.random() * 6.28, r = 2 + Math.random() * 6
        P.emit(Math.cos(a) * r, 1 + Math.random() * 3, -4.8 + Math.sin(a) * r, -Math.cos(a) * 8, 2, -Math.sin(a) * 8, 0xb466ff, 1.7, 0.7, 0)
      }
      this.shake = 0.95
    } else if (k === 'lightning') {
      for (const d of this.dummies) {
        this.spawnPillar(d.bx, d.bz, 0xfff48a, 1.1, 30, 0.45)
        this.spawnPillar(d.bx, d.bz, 0x4ef6ff, 2.1, 30, 0.36)
        this.spawnShock(d.bx, d.bz, 0xffe84a, 6.8, 0.55)
        this.spawnBurst(d.bx, d.h * 0.6, d.bz, 0xffe46b)
        for (let i = 0; i < 26; i++) P.emit(d.bx, 1 + Math.random() * 6, d.bz, (Math.random() - 0.5) * 20, 5 + Math.random() * 12, (Math.random() - 0.5) * 20, i % 2 ? 0xfff47a : 0x5ef6ff, 1.7, 0.5, 18)
      }
      this.spawnShock(0, -4.8, 0xff6a2a, 10.5, 0.65)
      this.knockDummies(1.0, 4.8)
      this.shake = 1.45
    } else if (k === 'water') {
      this.spawnShock(0, -4.5, 0x22b8ff, 13.5, 0.78)
      this.spawnShock(0, -4.5, 0xc8f6ff, 9.5, 0.58)
      this.spawnPillar(0, -4.5, 0x28c2ff, 5.5, 9, 0.62)
      for (let i = 0; i < 85; i++) {
        const a = Math.random() * 6.28, r = Math.random() * 7
        P.emit(Math.cos(a) * r, 0.5, -4.5 + Math.sin(a) * r, Math.cos(a) * 10, 6 + Math.random() * 10, -8 - Math.random() * 8, i % 2 ? 0x38c6ff : 0xe8fcff, 2.0, 0.78, 15)
      }
      this.knockDummies(0.95, 7.5)
      this.shake = 1.15
    } else if (k === 'chain' || k === 'curse' || k === 'spore') {
      const cHex = k === 'spore' ? 0xc26bff : 0x9b59ff
      for (const d of this.dummies) {
        this.spawnPillar(d.bx, d.bz, cHex, 2.0, 12, 0.75)
        this.spawnShock(d.bx, d.bz, cHex, 5.5, 0.7)
        for (let i = 0; i < 20; i++) {
          const a = Math.random() * 6.28
          P.emit(d.bx + Math.cos(a) * 2.2, 3.2 + Math.random() * 2, d.bz + Math.sin(a) * 2.2, 0, -3.5, 0, cHex, 1.5, 0.7, 2)
        }
      }
      this.knockDummies(0.7, 1.8)
      this.shake = 0.75
    } else if (k === 'arrows') {
      for (const d of this.dummies) {
        this.spawnShock(d.bx, d.bz, 0x5aa7f0, 5.5, 0.5)
        this.spawnBurst(d.bx, d.h * 0.5, d.bz, 0x8fd4ff)
        for (let i = 0; i < 24; i++) {
          P.emit(d.bx + (Math.random() - 0.5) * 4, 9 + Math.random() * 5, d.bz + (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 3, -18, (Math.random() - 0.5) * 3, i % 2 ? 0xe8f6ff : 0x5aa7f0, 1.5, 0.55, 10)
        }
      }
      this.knockDummies(0.85, 3.2)
      this.shake = 0.9
    } else if (k === 'quake') {
      this.spawnShock(0, -2.5, 0xd9a055, 13, 0.75)
      this.spawnShock(0, -2.5, 0xffffff, 8.5, 0.5)
      this.spawnBurst(0, 1.5, -2.5, 0xffe066)
      for (let i = 0; i < 80; i++) {
        const a = Math.random() * 6.28, r = Math.random() * 7
        P.emit(Math.cos(a) * r, 0.4, -2.5 + Math.sin(a) * r, Math.cos(a) * 12, 8 + Math.random() * 11, Math.sin(a) * 12, i % 2 ? 0xffd07a : 0xc98a4a, 2.0, 0.72, 22)
      }
      this.knockDummies(1.0, 6.2)
      this.shake = 1.4
    } else if (k === 'revive' || k === 'heal') {
      this.spawnPillar(0, hero.pivot.position.z, 0x3ef0c8, 3.8, 22, 0.9)
      this.spawnShock(0, hero.pivot.position.z, 0x5ef6b8, 10.5, 0.75)
      for (let i = 0; i < 55; i++) {
        const a = Math.random() * 6.28, r = Math.random() * 5
        P.emit(Math.cos(a) * r, 0.4, hero.pivot.position.z + Math.sin(a) * r, 0, 7 + Math.random() * 10, 0, i % 2 ? 0x7af5a6 : 0x8ff6ff, 1.8, 0.95, -2)
      }
      // Also chain-bind enemies for divineSanctuary!
      for (const d of this.dummies) this.spawnShock(d.bx, d.bz, 0x9b59ff, 4.8, 0.65)
      this.knockDummies(0.55, 1.6)
      this.shake = 0.7
    } else {
      // 'speed' / 'musou' / 'ultimate' / 'buff' / 'shield' -> Blazing Heroic Charge & Musou Crash!
      const p = hero.pivot.position
      this.spawnPillar(p.x, p.z, col, 3.6, 24, 0.75)
      this.spawnPillar(p.x, p.z, 0xffe46b, 1.9, 26, 0.6)
      this.spawnShock(0, -4.6, 0xffffff, 7.5, 0.35)
      this.spawnShock(0, -4.6, col, 12.5, 0.6)
      this.spawnShock(0, -4.6, 0xffe066, 9.5, 0.48)
      this.spawnBurst(0, 2.2, -4.6, col)
      for (let i = 0; i < 85; i++) {
        const a = Math.random() * 6.28
        P.emit(0, 2.0, -4.6, Math.cos(a) * (10 + Math.random() * 16), 5 + Math.random() * 14, Math.sin(a) * (10 + Math.random() * 16) - 6, i % 3 ? col : 0xfff2a8, 1.8, 0.65, 22)
      }
      this.knockDummies(1.0, 6.8)
      this.shake = 1.35
    }
  }

  knockDummies(recoil, dist) {
    for (const d of this.dummies) {
      d.recoil = recoil
      const l = Math.hypot(d.bx, d.bz + 1.5) || 1
      d.knockX = (d.bx / l) * dist * 0.55
      d.knockZ = -dist
    }
  }

  update(dt, realT) {
    this.t += dt
    if (this.t >= PERIOD) {
      this.t -= PERIOD
      this.fired = false
    }
    const p = this.t / PERIOD // 0..1 loop
    const isDash = ['speed', 'musou', 'ultimate', 'buff', 'shield', 'shadow'].includes(this.fxKind)

    if (this.hero) {
      const h = this.hero
      const body = h.m.parts.body
      h.ring.rotation.z += dt * 2.5
      if (isDash) {
        // 0..0.38: Wind-up & charge forward; 0.38: IMPACT!; 0.38..0.72: follow-through; 0.72..1.0: hop back to start
        if (p < 0.40) {
          const k = p / 0.40
          h.pivot.position.z = h.baseZ - k * 9.5
          h.cone.visible = k > 0.14
          h.cone.rotation.z += dt * 18
          if (body) { body.rotation.x = 0.28; body.position.y = Math.abs(Math.sin(realT * 18)) * 0.18 }
          if (Math.random() < dt * 45) {
            this.parts.emit((Math.random() - 0.5) * 2.4, 1.0, h.pivot.position.z + 2.0, 0, 2, 6, this.fxColor, 1.3, 0.32, 0)
          }
        } else if (p < 0.76) {
          h.cone.visible = false
          const k = (p - 0.40) / 0.36
          h.pivot.position.z = -4.0 - Math.sin(k * Math.PI) * 1.4
          if (body) { body.rotation.x = 0.12 * (1 - k); body.position.y = Math.sin(k * Math.PI) * 0.15 }
        } else {
          h.cone.visible = false
          const k = (p - 0.76) / 0.24
          h.pivot.position.z = THREE.MathUtils.lerp(-4.0, h.baseZ, k)
          if (body) { body.rotation.x = 0; body.position.y = Math.sin(k * Math.PI) * 0.55 }
        }
      } else {
        // Caster / AoE / Ultimate animation: heroic chant hop -> unleash tactic!
        h.cone.visible = false
        h.pivot.position.z = h.baseZ
        if (p < 0.38) {
          const k = p / 0.38
          if (body) { body.position.y = Math.sin(k * Math.PI) * 0.42; body.rotation.x = -0.18 * Math.sin(k * Math.PI) }
          if (Math.random() < dt * 35) {
            const a = Math.random() * 6.28
            this.parts.emit(Math.cos(a) * 2.5, 0.5, h.baseZ + Math.sin(a) * 2.5, 0, 6, 0, this.fxColor, 1.2, 0.45, -2)
          }
        } else if (p < 0.58) {
          const k = (p - 0.38) / 0.20
          if (body) { body.position.y = Math.sin(k * Math.PI) * 0.25; body.rotation.x = 0.32 * Math.sin(k * Math.PI) }
        } else {
          if (body) { body.position.y = Math.sin(realT * 4) * 0.04; body.rotation.x = 0 }
        }
      }
      if (!this.fired && p >= 0.38) {
        this.fired = true
        this.triggerShowcaseEffect()
      }
    }

    // Animate dummy hit reactions (airborne hop + tilt back + white hit flash + smooth reset)
    for (const d of this.dummies) {
      if (d.recoil > 0) {
        d.recoil = Math.max(0, d.recoil - dt * 1.45)
        const k = d.recoil
        d.pivot.position.x = d.bx + d.knockX * (1 - k * k) * Math.min(1, k * 2.4)
        d.pivot.position.z = d.bz + d.knockZ * (1 - k * k) * Math.min(1, k * 2.4)
        const b = d.m.parts.body
        if (b) {
          b.position.y = Math.sin(k * Math.PI) * 1.15
          b.rotation.x = -0.78 * Math.sin(k * Math.PI)
        }
        const flash = k > 0.72
        for (const mat of d.m.mats) {
          if (flash) { mat.emissive.setRGB(1, 0.96, 0.78); mat.emissiveIntensity = 1.3 }
          else { mat.emissive.copy(mat.userData.baseEmissive); mat.emissiveIntensity = mat.userData.baseEI }
        }
      } else {
        d.pivot.position.x += (d.bx - d.pivot.position.x) * Math.min(1, dt * 6)
        d.pivot.position.z += (d.bz - d.pivot.position.z) * Math.min(1, dt * 6)
        const b = d.m.parts.body
        if (b) { b.position.y = Math.sin(realT * 3 + d.bx) * 0.04; b.rotation.x = 0 }
      }
    }

    // Update FX meshes
    for (let i = this.fxMeshes.length - 1; i >= 0; i--) {
      const f = this.fxMeshes[i]
      f.t += dt
      const k = f.t / f.life
      if (k >= 1) {
        this.fxLayer.remove(f.mesh)
        f.mesh.traverse((o) => { if (o.isMesh && o.material) o.material.dispose() })
        this.fxMeshes.splice(i, 1)
        continue
      }
      f.updateFn(k)
    }
    this.parts.update(dt)
    this.vfx.update(dt)

    // Dynamic showcase camera: gentle hero-to-clash orbit + punch-in & shake on impact!
    const impactEnv = (p >= 0.36 && p <= 0.78) ? Math.sin(((p - 0.36) / 0.42) * Math.PI) : 0
    const sway = Math.sin(realT * 0.55 + this.phaseOffset) * 2.2
    const cx = 10.5 + sway - impactEnv * 2.4
    const cy = 9.2 - impactEnv * 2.4
    const cz = 13.8 - impactEnv * 3.0
    this.camera.position.set(cx, cy, cz)
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 2.6)
      const s = this.shake * this.shake * 0.85
      this.camera.position.x += (Math.random() - 0.5) * s
      this.camera.position.y += (Math.random() - 0.5) * s
    }
    this.camera.fov = 38 - impactEnv * 5.5
    this.camera.updateProjectionMatrix()
    this.camera.lookAt(0, 1.8, -1.6 - impactEnv * 1.4)
  }

  clearActors() {
    this.actorLayer.traverse((o) => {
      if (o.isMesh) {
        if (!Object.values(this.shared).includes(o.geometry)) o.geometry.dispose()
        if (o.material) o.material.dispose()
      }
    })
    this.actorLayer.clear()
    this.hero = null
    this.dummies = []
  }

  clearFx() {
    if (this.vfx) this.vfx.clear()
    for (const f of this.fxMeshes) {
      this.fxLayer.remove(f.mesh)
      f.mesh.traverse((o) => { if (o.isMesh && o.material) o.material.dispose() })
    }
    this.fxMeshes = []
  }
}

export class EvoShowcase {
  constructor(canvas) {
    this.canvas = canvas
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
    r.outputColorSpace = THREE.SRGBColorSpace
    r.toneMapping = THREE.ACESFilmicToneMapping
    r.toneMappingExposure = 1.06
    r.setScissorTest(true)
    this.renderer = r

    const pm = new THREE.PMREMGenerator(r)
    const envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture
    pm.dispose()

    const chargeCone = new THREE.ConeGeometry(1, 1.5, 18, 1, true)
    chargeCone.rotateX(Math.PI / 2)
    this.shared = {
      sky: new THREE.SphereGeometry(90, 24, 12),
      ground: new THREE.PlaneGeometry(80, 80),
      trunk: new THREE.CylinderGeometry(0.32, 0.48, 2.4, 7),
      treeBlob: new THREE.IcosahedronGeometry(1, 1),
      shock: new THREE.RingGeometry(0.72, 1, 40),
      pillar: new THREE.CylinderGeometry(1, 1.15, 1, 16, 1, true),
      sphere: new THREE.IcosahedronGeometry(1, 1),
      slash: new THREE.TorusGeometry(1, 0.13, 8, 24, Math.PI * 1.4),
      chargeCone,
    }
    this.panes = [
      new ShowcasePane(envTex, this.shared, 0.25),
      new ShowcasePane(envTex, this.shared, 1.55), // staggered timing so Left & Right fire back-to-back!
    ]
    this.count = 2
    this.active = false
    this.time = 0
  }

  setConfigs(configs) {
    this.count = Math.min(2, Math.max(1, configs.length))
    for (let i = 0; i < this.count; i++) {
      this.panes[i].configure(configs[i])
    }
    this.active = true
  }

  stop() {
    this.active = false
  }

  update(dt) {
    if (!this.active) return
    const w = Math.max(1, this.canvas.clientWidth)
    const h = Math.max(1, this.canvas.clientHeight)
    if (w !== this.w || h !== this.h) {
      this.w = w; this.h = h
      this.renderer.setSize(w, h, false)
    }
    this.time += dt
    const r = this.renderer
    const dpr = r.getPixelRatio()
    if (this.count === 1) {
      const p = this.panes[0]
      p.camera.aspect = w / h
      p.parts.mat.uniforms.scale.value = h * 0.9 * dpr
      p.update(dt, this.time)
      r.setViewport(0, 0, w, h)
      r.setScissor(0, 0, w, h)
      r.render(p.scene, p.camera)
    } else {
      const half = Math.floor(w / 2)
      for (let i = 0; i < 2; i++) {
        const p = this.panes[i]
        const x0 = i === 0 ? 0 : half
        const pw = i === 0 ? half : w - half
        p.camera.aspect = pw / h
        p.parts.mat.uniforms.scale.value = h * 0.88 * dpr
        p.update(dt, this.time)
        r.setViewport(x0, 0, pw, h)
        r.setScissor(x0, 0, pw, h)
        r.render(p.scene, p.camera)
      }
    }
  }
}
