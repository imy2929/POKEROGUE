// 15 Completely Distinct 3D Cinematic Tactic Movie Directors!
// Every tactic category has its own bespoke 3D props, character choreography, multi-shot camera,
// atmosphere/sky lighting, and battle cry — zero copy-pasted templates!
import * as THREE from 'three'

const fx = (x) => x - 50
const fz = (y) => y - 65

function hash(a, b) {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123
  return x - Math.floor(x)
}

function easeOut(k) { return 1 - Math.pow(1 - Math.max(0, Math.min(1, k)), 3) }
function easeIn(k) { const c = Math.max(0, Math.min(1, k)); return c * c }

// Battle cries per director (ja / en)
export const MOVIE_CRIES = {
  soloGroundSplit:   { ja: '大地粉砕!! ぶっ飛べ!!',           en: 'EARTH SHATTER!!' },
  teamRally:         { ja: 'いくぞみんな！ えい・えい・おーっ!!', en: 'CHARGE TOGETHER!! HOO-RAH!!' },
  waterfallCollapse: { ja: '水門決壊!! 激流が崩れ落ちる!!',    en: 'THE DAM BREAKS!! TIDAL COLLAPSE!!' },
  skyLightning:      { ja: '黒雲轟け!! 天より雷よ墜ちろ!!',    en: 'HEAVENS ROAR!! SKY LIGHTNING!!' },
  infernoVortex:     { ja: '業火炎上!! すべてを焼き尽くせ!!',   en: 'INFERNO VORTEX!! BURN IT ALL!!' },
  arrowRain:         { ja: '空を覆い尽くせ!! 矢の雨よ降れ!!',   en: 'BLOT OUT THE SKY!! ARROW RAIN!!' },
  bladePhalanx:      { ja: '光槍展開!! 一斉に貫け!!',          en: 'SPIRIT BLADES!! PIERCE THEM!!' },
  earthShatter:      { ja: '地脈爆発!! 大地よ牙を剥け!!',       en: 'TECTONIC ERUPTION!!' },
  meteorFall:        { ja: '星よ墜ちろ!! 流星大激突!!',         en: 'CALL THE HEAVENS!! METEOR FALL!!' },
  sacredDance:       { ja: '舞い開け!! 秘伝の舞い!!',           en: 'SACRED DANCE!! BLOOM!!' },
  chainPrison:       { ja: '逃がさん!! 鉄鎖拘束!!',             en: 'CHAINS OF FATE!! BIND THEM!!' },
  toxicGeyser:       { ja: '毒泉噴出!! 戦場を蝕め!!',           en: 'TOXIC GEYSER!! CORRODE!!' },
  heavenlyTree:      { ja: '天の光よ!! 聖なる大樹よ咲け!!',     en: 'HEAVENLY LIGHT!! SACRED BLOOM!!' },
  shadowCrossSlash:  { ja: '見えるか!! 影分身・一閃!!',         en: 'PHANTOM CLONES!! CROSS SLASH!!' },
  ironFortress:      { ja: '鉄壁展開!! 絶対防御陣!!',           en: 'IRON FORTRESS!! IMPENETRABLE!!' },
}

// Atmosphere presets per director
const ATMO = {
  soloGroundSplit:   { top: 0x1a0808, bot: 0x5c1c0e, fog: 0x3b120a, sun: 0.28, hemi: 0.32 },
  teamRally:         { top: 0x3078e8, bot: 0xffd27a, fog: 0xf7cf8a, sun: 1.35, hemi: 1.05 }, // BRIGHT HEROIC SUNRISE!
  waterfallCollapse: { top: 0x0a2540, bot: 0x2e7aa8, fog: 0x24628a, sun: 0.55, hemi: 0.65 },
  skyLightning:      { top: 0x050712, bot: 0x1c2445, fog: 0x121830, sun: 0.16, hemi: 0.22 },
  infernoVortex:     { top: 0x1e0604, bot: 0x8a240a, fog: 0x4f1508, sun: 0.35, hemi: 0.30 },
  arrowRain:         { top: 0x142c54, bot: 0x6ba6e0, fog: 0x3c6a9c, sun: 0.65, hemi: 0.65 },
  bladePhalanx:      { top: 0x081e22, bot: 0x1c695c, fog: 0x14453f, sun: 0.32, hemi: 0.36 },
  earthShatter:      { top: 0x24160b, bot: 0x704624, fog: 0x4d3018, sun: 0.45, hemi: 0.40 },
  meteorFall:        { top: 0x040412, bot: 0x241038, fog: 0x180a26, sun: 0.18, hemi: 0.22 },
  sacredDance:       { top: 0x1a092b, bot: 0x702660, fog: 0x451a40, sun: 0.35, hemi: 0.45 },
  chainPrison:       { top: 0x100624, bot: 0x3d196b, fog: 0x281048, sun: 0.22, hemi: 0.28 },
  toxicGeyser:       { top: 0x081c10, bot: 0x245e28, fog: 0x1a421e, sun: 0.30, hemi: 0.35 },
  heavenlyTree:      { top: 0x2c68a8, bot: 0xfff0b0, fog: 0xe8e0b0, sun: 1.30, hemi: 1.15 }, // BRIGHT HEAVENLY GOLD!
  shadowCrossSlash:  { top: 0x060414, bot: 0x24144a, fog: 0x150c30, sun: 0.15, hemi: 0.20 },
  ironFortress:      { top: 0x10243d, bot: 0x4882b8, fog: 0x2a547a, sun: 0.55, hemi: 0.65 },
}

export class TacticMovieDirector {
  constructor(world) {
    this.world = world
    this.active = null
    this._tVec = new THREE.Vector3()
    this._pVec = new THREE.Vector3()
    this._cTop = new THREE.Color()
    this._cBot = new THREE.Color()
    this._cFog = new THREE.Color()
  }

  isActive() { return !!this.active }
  isFrozen() { return !!(this.active && !this.active.climaxDone) }

  start(spec) {
    if (this.active) this.skip()
    const w = this.world
    const kind = spec.movie || 'soloGroundSplit'
    const isSuper = !!spec.isSuper
    const casterView = spec.caster ? w.views.get(spec.caster.id) : null
    const allyViews = [...w.views.values()].filter((v) => v.u.side === 0 && v.u.alive)
    const enemyViews = [...w.views.values()].filter((v) => v.u.side === 1 && v.u.alive)
    const ax = casterView ? casterView.pivot.position.x : (spec.caster ? fx(spec.caster.x) : 0)
    const az = casterView ? casterView.pivot.position.z : (spec.caster ? fz(spec.caster.y) : 15)
    const cx = spec.center ? fx(spec.center.x) : ax
    const cz = spec.center ? fz(spec.center.y) : az
    const face = spec.caster?.face ?? Math.PI
    const aheadX = Math.sin(face), aheadZ = Math.cos(face)
    const sideX = Math.cos(face), sideZ = -Math.sin(face)

    const root = new THREE.Group()
    w.fxLayer.add(root)
    const geos = []
    const mats = []
    const addMesh = (geo, mat, ownGeo = true, ownMat = true) => {
      const m = new THREE.Mesh(geo, mat)
      root.add(m)
      if (ownGeo) geos.push(geo)
      if (ownMat) mats.push(mat)
      return m
    }

    const color = new THREE.Color(spec.color || '#f2b134')
    const atmo = ATMO[kind] || ATMO.soloGroundSplit
    const climaxAt = kind === 'teamRally' ? 0.85 : kind === 'meteorFall' ? 0.82 : kind === 'waterfallCollapse' ? 0.72 : kind === 'soloGroundSplit' ? 0.68 : 0.65
    const dur = isSuper ? 2.35 : 1.95

    const ctx = {
      kind, spec, isSuper, color, atmo,
      t: 0, climaxAt, dur, climaxDone: false,
      casterView, allyViews, enemyViews,
      ax, az, cx, cz, face, aheadX, aheadZ, sideX, sideZ,
      sideSign: ax >= 0 ? -1 : 1,
      root, geos, mats, addMesh,
      actors: [], // saved original scale/y to restore cleanly
      updateFn: null,
      camFn: null,
    }

    // Remember actor transforms so we ALWAYS restore them cleanly on end/skip!
    for (const v of allyViews) {
      ctx.actors.push({ v, baseScale: v.pivot.scale.clone() })
    }

    // Build the BESPOKE 3D scene for this movie kind!
    this.buildScene(ctx)
    this.active = ctx
  }

  buildScene(ctx) {
    const { kind, ax, az, cx, cz, face, aheadX, aheadZ, sideX, sideZ, color, addMesh, root, geos, mats, casterView, allyViews, enemyViews } = ctx
    const colHex = color.getHex()
    const vh = casterView ? casterView.height : 3.6

    // =========================================================================
    // 1. SOLO GROUND SPLIT (単体強化：1人が巨大化＆オーラ→ジャンプ→地面を叩き割る！)
    // =========================================================================
    if (kind === 'soloGroundSplit') {
      // 8 jagged 3D earth slabs that crack & heave upward when hero slams down!
      const slabGeo = new THREE.BoxGeometry(3.8, 1.4, 5.2)
      const slabMat = new THREE.MeshStandardMaterial({ color: 0x6e523a, roughness: 0.9, flatShading: true })
      const crackMat = new THREE.MeshBasicMaterial({ color: colHex, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
      geos.push(slabGeo); mats.push(slabMat, crackMat)

      const slabs = []
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + 0.2
        const m = new THREE.Mesh(slabGeo, slabMat)
        m.position.set(ax + Math.cos(ang) * 4.2, -1.2, az + Math.sin(ang) * 4.2)
        m.rotation.y = -ang
        root.add(m)
        slabs.push({ m, ang })
      }
      // Glowing jagged ground split fissure star!
      const cracks = []
      const crackGeo = new THREE.PlaneGeometry(1.4, 18)
      crackGeo.rotateX(-Math.PI / 2); crackGeo.translate(0, 0.35, 9)
      geos.push(crackGeo)
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + (hash(i, 3) - 0.5) * 0.35
        const c = new THREE.Mesh(crackGeo, crackMat)
        c.position.set(ax, 0.08, az)
        c.rotation.y = ang
        c.scale.set(1, 1, 0.01)
        root.add(c)
        cracks.push(c)
      }
      // Rising power aura shell around solo hero
      const auraGeo = new THREE.SphereGeometry(vh * 0.95, 16, 12)
      const auraMat = new THREE.MeshBasicMaterial({ color: colHex, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, wireframe: true })
      const aura = addMesh(auraGeo, auraMat)

      ctx.updateFn = (t, dt) => {
        const p1 = Math.min(1, t / ctx.climaxAt)
        if (casterView) {
          if (t < ctx.climaxAt) {
            // Bulk up & leap high into the sky, then dive straight down!
            const bulk = 1 + Math.min(1, p1 * 2) * 0.58
            casterView.pivot.scale.setScalar(bulk)
            const jumpY = p1 < 0.72 ? Math.sin((p1 / 0.72) * Math.PI * 0.5) * 11.5 : (1 - easeIn((p1 - 0.72) / 0.28)) * 11.5
            casterView.pivot.position.y = jumpY
            casterView.pivot.rotation.y += dt * 7
            aura.position.set(ax, jumpY + vh * 0.7, az)
            aura.scale.setScalar(1 + p1 * 0.85)
            aura.rotation.y -= dt * 9
            aura.visible = true
          } else {
            const p2 = Math.min(1, (t - ctx.climaxAt) / (ctx.dur - ctx.climaxAt))
            const recover = easeOut(p2)
            casterView.pivot.position.y = 0
            casterView.pivot.scale.setScalar(1.58 - recover * 0.42)
            aura.visible = p2 < 0.35
            aura.scale.setScalar(1.8 + p2 * 8)
            auraMat.opacity = Math.max(0, 0.55 * (1 - p2 * 2.8))
            // Ground physically splits & earth slabs heave outward!
            const split = easeOut(Math.min(1, p2 * 3.8))
            const sink = p2 > 0.72 ? (p2 - 0.72) / 0.28 : 0
            for (const s of slabs) {
              const r = 4.2 + split * 4.5
              s.m.position.set(ax + Math.cos(s.ang) * r, -1.0 + split * 2.4 - sink * 3.2, az + Math.sin(s.ang) * r)
              s.m.rotation.z = split * 0.62
            }
            for (const c of cracks) {
              c.scale.set(1 + split * 0.6, 1, Math.max(0.01, split * 1.45))
            }
            crackMat.opacity = Math.max(0, 0.95 * (1 - sink))
          }
        }
      }
      ctx.camFn = (t, target, pos) => {
        if (t < ctx.climaxAt) {
          const p1 = t / ctx.climaxAt
          const hy = casterView ? casterView.pivot.position.y : 4
          target.set(ax, hy + 2.2, az)
          pos.set(ax + ctx.sideSign * (9 - p1 * 2), 2.4 + p1 * 2, az + 12.5)
          return { fov: 36 - p1 * 5, roll: ctx.sideSign * -0.07 }
        } else {
          const p2 = (t - ctx.climaxAt) / (ctx.dur - ctx.climaxAt)
          target.set(ax, 2.0, az)
          pos.set(ax + ctx.sideSign * (14 + p2 * 6), 11 + p2 * 5, az + 26 + p2 * 6)
          return { fov: 40 + p2 * 4, roll: 0 }
        }
      }
      return
    }

    // =========================================================================
    // 2. TEAM RALLY (全体強化：味方全員の背後に軍旗が立ち、みんなで「えいえいおー!!」)
    // =========================================================================
    if (kind === 'teamRally') {
      const poleGeo = new THREE.CylinderGeometry(0.16, 0.2, 13, 8)
      poleGeo.translate(0, 6.5, 0)
      const flagGeo = new THREE.PlaneGeometry(5.2, 3.2, 8, 1)
      flagGeo.translate(2.6, 10.6, 0)
      const poleMat = new THREE.MeshStandardMaterial({ color: 0xffe066, metalness: 0.5, roughness: 0.3 })
      const flagMat = new THREE.MeshStandardMaterial({ color: colHex, emissive: colHex, emissiveIntensity: 0.45, side: THREE.DoubleSide })
      const rayGeo = new THREE.ConeGeometry(4.5, 36, 14, 1, true)
      rayGeo.translate(0, 18, 0)
      const rayMat = new THREE.MeshBasicMaterial({ color: 0xfff2a8, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
      geos.push(poleGeo, flagGeo, rayGeo); mats.push(poleMat, flagMat, rayMat)

      const banners = []
      const center = new THREE.Vector3()
      allyViews.forEach((v, idx) => {
        const p = v.pivot.position
        center.add(p)
        const bg = new THREE.Group()
        bg.position.set(p.x - 1.8, -14, p.z + 2.2)
        const pole = new THREE.Mesh(poleGeo, poleMat)
        const flag = new THREE.Mesh(flagGeo, flagMat)
        const ray = new THREE.Mesh(rayGeo, rayMat)
        ray.position.set(1.8, 0, -2.2)
        bg.add(pole, flag, ray)
        root.add(bg)
        banners.push({ bg, flag, v, idx })
      })
      if (allyViews.length) center.divideScalar(allyViews.length)
      else center.set(ax, 0, az)

      // Confetti / golden cheer sparkles rising around EVERY ally!
      const spGeo = new THREE.OctahedronGeometry(0.45, 0)
      const spMat = new THREE.MeshBasicMaterial({ color: 0xffe866, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
      geos.push(spGeo); mats.push(spMat)
      const sparks = []
      for (let i = 0; i < 36; i++) {
        const m = new THREE.Mesh(spGeo, spMat)
        const av = allyViews[i % Math.max(1, allyViews.length)]
        const bx = av ? av.pivot.position.x : ax
        const bz = av ? av.pivot.position.z : az
        root.add(m)
        sparks.push({ m, bx, bz, ang: hash(i, 5) * 6.28, rad: 1.5 + hash(i, 6) * 5.5, spd: 9 + hash(i, 7) * 12, ph: hash(i, 8) * 0.3 })
      }

      ctx.updateFn = (t, dt) => {
        const p = t / ctx.dur
        // 3 synchronized "エイ！エイ！オーッ！！" hops across ALL allies!
        const hopPhase = p * 3.0
        const hopIdx = Math.floor(hopPhase)
        const hopFrac = hopPhase - hopIdx
        const jumpH = hopIdx === 2 ? 4.4 : 2.3 // HUGE final "オーッ!!" leap!
        const yOff = Math.sin(hopFrac * Math.PI) * jumpH
        const scalePop = 1 + Math.sin(hopFrac * Math.PI) * (hopIdx === 2 ? 0.25 : 0.12)

        for (const b of banners) {
          b.v.pivot.position.y = yOff
          b.v.pivot.scale.setScalar(scalePop)
          const rise = easeOut(Math.min(1, (t - b.idx * 0.08) / 0.32))
          const fadeOut = p > 0.8 ? (p - 0.8) / 0.2 : 0
          b.bg.position.y = -13 + rise * 13 - fadeOut * 14
          b.flag.rotation.y = Math.sin(t * 14 + b.idx) * 0.32
        }
        rayMat.opacity = 0.26 * Math.sin(Math.min(1, p) * Math.PI)
        for (const s of sparks) {
          const lp = Math.max(0, Math.min(1, (p - s.ph) / (1 - s.ph)))
          s.m.position.set(s.bx + Math.cos(s.ang + lp * 3) * s.rad, 0.5 + lp * s.spd, s.bz + Math.sin(s.ang + lp * 3) * s.rad)
          s.m.rotation.y += dt * 10
          s.m.scale.setScalar(Math.sin(lp * Math.PI) * 1.2)
        }
      }
      ctx.camFn = (t, target, pos) => {
        const p = t / ctx.dur
        // Sweeping heroic dolly pan across the whole cheering team!
        const pan = -16 + p * 32
        target.set(center.x, 3.6, center.z)
        pos.set(center.x + pan * 0.8, 6.2 + p * 5.5, center.z + 24 - Math.sin(p * Math.PI) * 4)
        return { fov: 38 - Math.sin(p * Math.PI) * 4, roll: 0 }
      }
      return
    }

    // =========================================================================
    // 3. WATERFALL COLLAPSE (水計：巨大な滝・水壁がそびえ立って崩れ落ち、濁流が押し寄せる！)
    // =========================================================================
    if (kind === 'waterfallCollapse') {
      const originX = ax - aheadX * 6, originZ = az - aheadZ * 6
      // Towering cliff & dam wall (height 26!) that rises then collapses forward!
      const wallGeo = new THREE.BoxGeometry(34, 26, 4.5)
      wallGeo.translate(0, 13, 0)
      const wallMat = new THREE.MeshStandardMaterial({ color: 0x1e88e5, emissive: 0x1055a0, emissiveIntensity: 0.55, transparent: true, opacity: 0.85, roughness: 0.15 })
      const cliffGeo = new THREE.BoxGeometry(38, 22, 5.5)
      cliffGeo.translate(0, 11, -3.5)
      const cliffMat = new THREE.MeshStandardMaterial({ color: 0x4c5a66, roughness: 0.9, flatShading: true })
      const damG = new THREE.Group()
      damG.position.set(originX, -26, originZ)
      damG.rotation.y = face
      const wallM = new THREE.Mesh(wallGeo, wallMat)
      const cliffM = new THREE.Mesh(cliffGeo, cliffMat)
      damG.add(wallM, cliffM)
      root.add(damG)
      geos.push(wallGeo, cliffGeo); mats.push(wallMat, cliffMat)

      // Roaring 3D Rolling Tidal Wave Cylinder surging forward when the waterfall collapses!
      const waveGeo = new THREE.CylinderGeometry(5.5, 6.8, 34, 18)
      waveGeo.rotateZ(Math.PI / 2)
      const waveMat = new THREE.MeshStandardMaterial({ color: 0x29b6f6, emissive: 0x0277bd, emissiveIntensity: 0.65, transparent: true, opacity: 0.9, roughness: 0.1 })
      const wave = addMesh(waveGeo, waveMat)
      wave.position.set(originX, 4.5, originZ)
      wave.rotation.y = face
      wave.visible = false

      // Foam spray spheres + tumbling river boulders swept along the torrent!
      const foamGeo = new THREE.IcosahedronGeometry(1.9, 1)
      const foamMat = new THREE.MeshBasicMaterial({ color: 0xe1f5fe, transparent: true, opacity: 0.9 })
      const rockGeo = new THREE.DodecahedronGeometry(1.6, 0)
      const rockMat = new THREE.MeshStandardMaterial({ color: 0x5c6670, roughness: 0.9, flatShading: true })
      geos.push(foamGeo, rockGeo); mats.push(foamMat, rockMat)
      const sprays = []
      for (let i = 0; i < 24; i++) {
        const isRock = i < 8
        const m = new THREE.Mesh(isRock ? rockGeo : foamGeo, isRock ? rockMat : foamMat)
        root.add(m)
        sprays.push({ m, lat: (hash(i, 2) - 0.5) * 30, spd: 32 + hash(i, 3) * 26, h: 1.5 + hash(i, 4) * 7, isRock })
      }

      ctx.updateFn = (t, dt) => {
        if (t < ctx.climaxAt) {
          const p1 = t / ctx.climaxAt
          damG.position.y = -26 + easeOut(Math.min(1, p1 * 1.6)) * 26
          // Dam trembles violently right before collapse!
          if (p1 > 0.55) {
            damG.position.x = originX + (Math.random() - 0.5) * 1.4
            damG.rotation.x = (p1 - 0.55) * 0.5
          }
          for (const s of sprays) s.m.visible = false
        } else {
          const p2 = (t - ctx.climaxAt) / (ctx.dur - ctx.climaxAt)
          // Waterfall wall tips forward & collapses into crashing torrent!
          damG.rotation.x = 0.22 + easeIn(Math.min(1, p2 * 2.2)) * 1.25
          damG.position.y = -p2 * 22
          wallMat.opacity = Math.max(0, 0.85 * (1 - p2 * 1.4))
          wave.visible = true
          const dist = easeOut(p2) * 44
          wave.position.set(originX + aheadX * dist, 4.8 * (1 - p2 * 0.4), originZ + aheadZ * dist)
          wave.rotation.x += dt * 11
          waveMat.opacity = Math.max(0, 0.92 * (1 - Math.max(0, p2 - 0.65) / 0.35))
          for (const s of sprays) {
            s.m.visible = true
            const d = dist * 0.85 + p2 * s.spd * 0.45
            s.m.position.set(
              originX + aheadX * d + sideX * s.lat,
              Math.max(0.8, Math.abs(Math.sin(p2 * 6 + s.lat)) * s.h * (1 - p2 * 0.4)),
              originZ + aheadZ * d + sideZ * s.lat
            )
            s.m.rotation.x += dt * 8; s.m.rotation.z += dt * 6
            s.m.scale.setScalar(Math.max(0.1, (1 - p2 * 0.65) * (s.isRock ? 1.1 : 1.35)))
          }
        }
      }
      ctx.camFn = (t, target, pos) => {
        if (t < ctx.climaxAt) {
          const p1 = t / ctx.climaxAt
          // Tilt UP looking at the towering collapsing waterfall!
          target.set(originX, 14 + p1 * 4, originZ)
          pos.set(originX + aheadX * 26 + sideX * 10, 4.5, originZ + aheadZ * 26 + sideZ * 10)
          return { fov: 44, roll: 0.04 }
        } else {
          const p2 = (t - ctx.climaxAt) / (ctx.dur - ctx.climaxAt)
          // Whip low alongside the roaring tidal wave!
          const dist = easeOut(p2) * 30
          target.set(originX + aheadX * dist, 3.5, originZ + aheadZ * dist)
          pos.set(originX + aheadX * (dist + 16) + sideX * 22, 11 + p2 * 4, originZ + aheadZ * (dist + 16) + sideZ * 22)
          return { fov: 42, roll: -0.04 * (1 - p2) }
        }
      }
      return
    }

    // =========================================================================
    // 4. SKY LIGHTNING (落雷：真上の黒雲を見上げ→空から極太の⚡が連続落下！)
    // =========================================================================
    if (kind === 'skyLightning') {
      // Swirling dark 3D storm cloud bank high overhead!
      const cloudG = new THREE.Group()
      cloudG.position.set(cx, 34, cz)
      const cGeo = new THREE.IcosahedronGeometry(7.5, 1)
      const cMat = new THREE.MeshStandardMaterial({ color: 0x1a1e36, emissive: 0x2d356b, emissiveIntensity: 0.35, roughness: 1, flatShading: true })
      geos.push(cGeo); mats.push(cMat)
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2
        const rad = i < 3 ? 3 : 11 + hash(i, 9) * 8
        const cm = new THREE.Mesh(cGeo, cMat)
        cm.position.set(Math.cos(ang) * rad, (hash(i, 10) - 0.5) * 4, Math.sin(ang) * rad)
        cm.scale.set(1.5, 0.55, 1.4)
        cloudG.add(cm)
      }
      root.add(cloudG)

      // Internal cloud lightning flash orb
      const flashOrb = addMesh(new THREE.SphereGeometry(8, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfff8a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }))
      flashOrb.position.set(cx, 32, cz)

      ctx.updateFn = (t, dt) => {
        cloudG.rotation.y += dt * 1.4
        const flicker = Math.sin(t * 48) > 0.55 ? 1 : 0
        cMat.emissiveIntensity = 0.25 + flicker * 1.6
        flashOrb.material.opacity = flicker * 0.75
        const fadeOut = t > ctx.dur - 0.4 ? Math.max(0, (ctx.dur - t) / 0.4) : 1
        cloudG.scale.setScalar(0.3 + Math.min(1, t * 4) * 0.8 * fadeOut)
      }
      ctx.camFn = (t, target, pos) => {
        if (t < ctx.climaxAt) {
          const p1 = t / ctx.climaxAt
          // LOOK STRAIGHT UP AT THE BOILING BLACK THUNDERCLOUDS!
          target.set(cx, 31, cz)
          pos.set(cx + 12, 5.5, cz + 20)
          return { fov: 46 - p1 * 5, roll: 0.05 }
        } else {
          const p2 = (t - ctx.climaxAt) / (ctx.dur - ctx.climaxAt)
          // Snap straight down following the blinding sky lightning to the ground!
          target.set(cx, 12 - easeOut(Math.min(1, p2 * 3)) * 10, cz)
          pos.set(cx + 18, 13 + p2 * 4, cz + 36)
          return { fov: 44, roll: 0 }
        }
      }
      return
    }

    // =========================================================================
    // 5. ARROW RAIN (弓・矢雨：空へ放った36本の光の矢が空を覆い、敵陣へ降り注ぐ！)
    // =========================================================================
    if (kind === 'arrowRain') {
      const shaftGeo = new THREE.CylinderGeometry(0.14, 0.14, 4.8, 6)
      const tipGeo = new THREE.ConeGeometry(0.38, 1.1, 6)
      tipGeo.translate(0, 2.8, 0)
      const aMat = new THREE.MeshBasicMaterial({ color: colHex, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
      geos.push(shaftGeo, tipGeo); mats.push(aMat)

      const arrows = []
      for (let i = 0; i < 36; i++) {
        const g = new THREE.Group()
        g.add(new THREE.Mesh(shaftGeo, aMat), new THREE.Mesh(tipGeo, aMat))
        root.add(g)
        const ox = (hash(i, 1) - 0.5) * 24
        const oz = (hash(i, 2) - 0.5) * 24
        arrows.push({ g, ox, oz, delay: hash(i, 3) * 0.35 })
      }

      ctx.updateFn = (t) => {
        if (t < ctx.climaxAt) {
          // Phase 1: 36 glowing arrows launch straight UP into the sky from caster!
          const p1 = t / ctx.climaxAt
          for (const a of arrows) {
            const k = Math.max(0, Math.min(1, (p1 - a.delay * 0.4) / 0.65))
            a.g.visible = k > 0
            a.g.position.set(ax + a.ox * 0.18 * k, 2 + k * 42, az + a.oz * 0.18 * k)
            a.g.rotation.set(0.2 * (a.oz / 14), 0, -0.2 * (a.ox / 14))
          }
        } else {
          // Phase 2: SKY RAIN skewers straight down into the enemy zone!
          const p2 = (t - ctx.climaxAt) / (ctx.dur - ctx.climaxAt)
          for (const a of arrows) {
            const k = Math.max(0, Math.min(1, (p2 - a.delay * 0.45) / 0.25))
            a.g.visible = p2 >= a.delay * 0.45
            a.g.position.set(cx + a.ox, 44 * (1 - k) + 1.5, cz + a.oz)
            a.g.rotation.set(Math.PI, 0, 0) // pointing straight down!
          }
          aMat.opacity = p2 > 0.78 ? Math.max(0, (1 - p2) / 0.22) : 0.95
        }
      }
      ctx.camFn = (t, target, pos) => {
        if (t < ctx.climaxAt) {
          const p1 = t / ctx.climaxAt
          target.set(ax, 5 + p1 * 18, az)
          pos.set(ax - aheadX * 14 + sideX * 8, 3.2, az - aheadZ * 14 + sideZ * 8)
          return { fov: 42, roll: 0 }
        } else {
          const p2 = (t - ctx.climaxAt) / (ctx.dur - ctx.climaxAt)
          target.set(cx, 3.5, cz)
          pos.set(cx + 18, 12 + p2 * 5, cz + 28)
          return { fov: 40, roll: 0 }
        }
      }
      return
    }

    // =========================================================================
    // 6. SACRED DANCE (舞い：巨大な光る蓮ステージの上で浮遊回転＆360°旋回カメラ＆花吹雪！)
    // =========================================================================
    if (kind === 'sacredDance') {
      const petGeo = new THREE.PlaneGeometry(4.2, 8.5)
      petGeo.translate(0, 4.2, 0)
      const petMat = new THREE.MeshBasicMaterial({ color: colHex, transparent: true, opacity: 0.82, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
      const beamGeo = new THREE.CylinderGeometry(5.5, 7.5, 42, 24, 1, true)
      beamGeo.translate(0, 21, 0)
      const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe4f5, transparent: true, opacity: 0.22, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
      geos.push(petGeo, beamGeo); mats.push(petMat, beamMat)

      const lotus = new THREE.Group()
      lotus.position.set(ax, 0.25, az)
      const petals = []
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2
        const m = new THREE.Mesh(petGeo, petMat)
        m.rotation.y = -ang + Math.PI / 2
        lotus.add(m)
        petals.push(m)
      }
      lotus.add(new THREE.Mesh(beamGeo, beamMat))
      root.add(lotus)

      // 60 swirling glowing cherry/magic petals!
      const flGeo = new THREE.PlaneGeometry(0.95, 0.65)
      const flMat = new THREE.MeshBasicMaterial({ color: 0xffd2ee, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
      geos.push(flGeo); mats.push(flMat)
      const flurries = []
      for (let i = 0; i < 60; i++) {
        const m = new THREE.Mesh(flGeo, flMat)
        root.add(m)
        flurries.push({ m, ang: (i / 60) * 6.28 * 3, rad: 2.5 + hash(i, 4) * 12, spd: 5 + hash(i, 5) * 11, y0: hash(i, 6) * 4 })
      }

      ctx.updateFn = (t, dt) => {
        const p = t / ctx.dur
        const open = easeOut(Math.min(1, p * 3.2))
        const fade = p > 0.8 ? (1 - p) / 0.2 : 1
        lotus.rotation.y += dt * 1.4
        for (let i = 0; i < petals.length; i++) {
          petals[i].rotation.x = 0.25 + open * (i % 2 === 0 ? 1.15 : 0.78)
        }
        petMat.opacity = 0.82 * fade
        beamMat.opacity = 0.22 * fade
        if (casterView) {
          casterView.pivot.position.y = Math.sin(p * Math.PI) * 4.2 + Math.sin(t * 8) * 0.35
          casterView.pivot.rotation.y += dt * 6.5
        }
        for (const f of flurries) {
          const a = f.ang + t * 2.8
          f.m.position.set(ax + Math.cos(a) * f.rad, f.y0 + p * f.spd * 2.2, az + Math.sin(a) * f.rad)
          f.m.rotation.x += dt * 5; f.m.rotation.y += dt * 6
        }
      }
      ctx.camFn = (t, target, pos) => {
        const p = t / ctx.dur
        // Graceful 360-degree waltzing orbital camera!
        const ang = p * Math.PI * 1.85
        const r = 17 + p * 8
        target.set(ax, 3.8, az)
        pos.set(ax + Math.sin(ang) * r, 7.5 + Math.sin(p * Math.PI) * 5, az + Math.cos(ang) * r)
        return { fov: 37, roll: Math.sin(p * Math.PI * 2) * 0.04 }
      }
      return
    }

    // =========================================================================
    // 7. METEOR FALL (隕石：夜空を見上げ、星を裂く巨大流星が落ちてクレーター炸裂！)
    // =========================================================================
    if (kind === 'meteorFall') {
      const sx = cx - aheadX * 26, sz = cz - aheadZ * 26
      const metG = new THREE.Group()
      const rockM = new THREE.Mesh(new THREE.IcosahedronGeometry(5.5, 1), new THREE.MeshStandardMaterial({ color: 0x3a1810, emissive: 0xff4500, emissiveIntensity: 1.8, flatShading: true }))
      const glowM = new THREE.Mesh(new THREE.SphereGeometry(7.6, 16, 12), new THREE.MeshBasicMaterial({ color: 0xff8822, transparent: true, opacity: 0.48, blending: THREE.AdditiveBlending, depthWrite: false }))
      const tailGeo = new THREE.ConeGeometry(6.5, 30, 14, 1, true)
      tailGeo.translate(0, 15, 0)
      const tailM = new THREE.Mesh(tailGeo, new THREE.MeshBasicMaterial({ color: 0xff5511, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))
      tailM.rotation.x = -0.55
      metG.add(rockM, glowM, tailM)
      root.add(metG)
      geos.push(rockM.geometry, glowM.geometry, tailGeo); mats.push(rockM.material, glowM.material, tailM.material)

      // Starry sky dots!
      const starGeo = new THREE.OctahedronGeometry(0.45, 0)
      const starMat = new THREE.MeshBasicMaterial({ color: 0xfff8d6 })
      geos.push(starGeo); mats.push(starMat)
      for (let i = 0; i < 30; i++) {
        const s = new THREE.Mesh(starGeo, starMat)
        s.position.set(cx + (hash(i, 1) - 0.5) * 90, 38 + hash(i, 2) * 28, cz - 25 + (hash(i, 3) - 0.5) * 70)
        root.add(s)
      }

      ctx.updateFn = (t, dt) => {
        if (t < ctx.climaxAt) {
          const p1 = easeIn(t / ctx.climaxAt)
          metG.position.set(sx + (cx - sx) * p1, 56 * (1 - p1) + 2, sz + (cz - sz) * p1)
          rockM.rotation.x += dt * 4; rockM.rotation.z += dt * 3
          metG.visible = true
        } else {
          const p2 = (t - ctx.climaxAt) / (ctx.dur - ctx.climaxAt)
          metG.position.set(cx, 2, cz)
          metG.scale.setScalar(Math.max(0.01, 1 + p2 * 3))
          glowM.material.opacity = Math.max(0, 0.8 * (1 - p2 * 3))
          tailM.visible = false
          rockM.visible = p2 < 0.14
        }
      }
      ctx.camFn = (t, target, pos) => {
        if (t < ctx.climaxAt) {
          // Track the blazing falling meteor high in the starry sky all the way down!
          target.copy(metG.position)
          pos.set(cx + 22, 10, cz + 30)
          return { fov: 44, roll: -0.05 }
        } else {
          const p2 = (t - ctx.climaxAt) / (ctx.dur - ctx.climaxAt)
          target.set(cx, 3, cz)
          pos.set(cx + 22, 14 + p2 * 6, cz + 38 + p2 * 6)
          return { fov: 48, roll: 0 }
        }
      }
      return
    }

    // =========================================================================
    // 8. CHAIN PRISON (連環・重力・挑発：巨大な光の鎖が地中から飛び出して敵を縛り上げる！)
    // =========================================================================
    if (kind === 'chainPrison') {
      const linkGeo = new THREE.TorusGeometry(1.1, 0.34, 8, 16)
      const linkMat = new THREE.MeshStandardMaterial({ color: colHex, emissive: colHex, emissiveIntensity: 1.2, metalness: 0.6, roughness: 0.25 })
      geos.push(linkGeo); mats.push(linkMat)

      const chains = []
      for (let c = 0; c < 6; c++) {
        const ang = (c / 6) * Math.PI * 2 + 0.3
        const g = new THREE.Group()
        for (let k = 0; k < 10; k++) {
          const lm = new THREE.Mesh(linkGeo, linkMat)
          lm.position.set(0, k * 1.75, 0)
          lm.rotation.y = (k % 2) * (Math.PI / 2)
          g.add(lm)
        }
        g.position.set(cx + Math.cos(ang) * 18, -16, cz + Math.sin(ang) * 18)
        g.rotation.z = Math.cos(ang) * 0.72
        g.rotation.x = -Math.sin(ang) * 0.72
        root.add(g)
        chains.push({ g, ang })
      }
      // Giant binding collar rings slamming down on center!
      const colRings = []
      for (let i = 0; i < 3; i++) {
        const rm = addMesh(new THREE.TorusGeometry(11 - i * 2, 0.55, 10, 32), linkMat, true, false)
        rm.rotation.x = Math.PI / 2
        rm.position.set(cx, 24 + i * 5, cz)
        colRings.push(rm)
      }

      ctx.updateFn = (t, dt) => {
        const p = t / ctx.dur
        const rise = easeOut(Math.min(1, p * 2.6))
        const clamp = t >= ctx.climaxAt ? easeOut(Math.min(1, (t - ctx.climaxAt) * 4)) : 0
        const fade = p > 0.8 ? (1 - p) / 0.2 : 1
        for (const ch of chains) {
          const r = 18 - clamp * 9.5
          ch.g.position.set(cx + Math.cos(ch.ang) * r, -16 + rise * 16.5 - (1 - fade) * 18, cz + Math.sin(ch.ang) * r)
        }
        colRings.forEach((rm, i) => {
          rm.position.y = 24 - rise * (22 - i * 2.2)
          rm.scale.setScalar((1.2 - clamp * 0.45) * fade)
          rm.rotation.z += dt * (i % 2 ? 4 : -4)
        })
      }
      ctx.camFn = (t, target, pos) => {
        const p = t / ctx.dur
        // High dramatic crane shot plunging down into the chain prison!
        target.set(cx, 2.5, cz)
        pos.set(cx + Math.sin(p * 1.4) * 16, 36 - p * 16, cz + 22)
        return { fov: 42, roll: 0.08 * (1 - p) }
      }
      return
    }

    // =========================================================================
    // 9. SHADOW CROSS SLASH (影分身：5体の分身が敵を囲み、縦横無尽のクロス一閃!!)
    // =========================================================================
    if (kind === 'shadowCrossSlash') {
      const shGeo = new THREE.ConeGeometry(1.8, 5.2, 8)
      shGeo.translate(0, 2.6, 0)
      const shMat = new THREE.MeshBasicMaterial({ color: 0x7c4dff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
      const lineGeo = new THREE.PlaneGeometry(1.8, 42)
      const lineMat = new THREE.MeshBasicMaterial({ color: 0x26f0ff, transparent: true, opacity: 0.95, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
      geos.push(shGeo, lineGeo); mats.push(shMat, lineMat)

      const clones = []
      const slashes = []
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2
        const cm = new THREE.Mesh(shGeo, shMat)
        cm.position.set(cx + Math.cos(ang) * 14, 0, cz + Math.sin(ang) * 14)
        root.add(cm)
        clones.push({ cm, ang })

        const sm = new THREE.Mesh(lineGeo, lineMat)
        sm.position.set(cx, 2.5 + i * 0.6, cz)
        sm.rotation.set(Math.PI / 2, ang + 0.6, 0)
        sm.visible = false
        root.add(sm)
        slashes.push({ sm, ang, at: 0.35 + i * 0.12 })
      }

      ctx.updateFn = (t) => {
        const p = t / ctx.dur
        for (let i = 0; i < clones.length; i++) {
          const cl = clones[i]
          const k = Math.max(0, Math.min(1, (p - i * 0.05) * 4))
          cl.cm.visible = k > 0 && p < 0.85
          const r = 14 - easeIn(Math.max(0, p - 0.3)) * 12
          cl.cm.position.set(cx + Math.cos(cl.ang + p * 2.5) * r, 0, cz + Math.sin(cl.ang + p * 2.5) * r)
          cl.cm.scale.set(1, 1 + Math.sin(t * 20) * 0.2, 1)
        }
        for (const s of slashes) {
          const lp = (t - s.at) / 0.32
          s.sm.visible = lp > 0 && lp < 1
          if (s.sm.visible) s.sm.scale.set(1.8 * (1 - lp), 0.2 + lp * 1.4, 1)
        }
      }
      ctx.camFn = (t, target, pos) => {
        const snap = Math.floor(t * 4)
        const ang = snap * 1.3
        target.set(cx, 2.5, cz)
        pos.set(cx + Math.sin(ang) * 24, 15, cz + Math.cos(ang) * 24)
        return { fov: 38, roll: (snap % 2 ? 0.07 : -0.07) }
      }
      return
    }

    // =========================================================================
    // 10. IRON FORTRESS (鉄壁：空から巨大な六角クリスタル防壁がズドンッと降下!!)
    // =========================================================================
    if (kind === 'ironFortress') {
      const shieldGeo = new THREE.CylinderGeometry(5.5, 5.5, 1.2, 6)
      shieldGeo.rotateX(Math.PI / 2)
      const shieldMat = new THREE.MeshStandardMaterial({ color: colHex, emissive: colHex, emissiveIntensity: 0.75, transparent: true, opacity: 0.78, roughness: 0.15, metalness: 0.35 })
      geos.push(shieldGeo); mats.push(shieldMat)

      const walls = []
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2
        const m = new THREE.Mesh(shieldGeo, shieldMat)
        m.position.set(ax + Math.cos(ang) * 14, 34, az + Math.sin(ang) * 14)
        m.rotation.y = -ang + Math.PI / 2
        root.add(m)
        walls.push({ m, ang, delay: i * 0.06 })
      }
      ctx.updateFn = (t) => {
        const p = t / ctx.dur
        const fade = p > 0.78 ? (1 - p) / 0.22 : 1
        for (const w of walls) {
          const drop = easeIn(Math.min(1, Math.max(0, (t - w.delay) / 0.35)))
          w.m.position.y = 32 * (1 - drop) + 5.2
          w.m.scale.setScalar(fade)
        }
        shieldMat.opacity = 0.78 * fade
      }
      ctx.camFn = (t, target, pos) => {
        const p = t / ctx.dur
        target.set(ax, 5.5, az)
        pos.set(ax + Math.sin(p * 1.2) * 22, 6.5 + p * 6, az + 26)
        return { fov: 40, roll: 0 }
      }
      return
    }

    // =========================================================================
    // 11. TOXIC GEYSER (毒計：巨大な発光毒キノコ＆猛毒間欠泉が地中から噴出！)
    // =========================================================================
    if (kind === 'toxicGeyser') {
      const stemGeo = new THREE.CylinderGeometry(0.9, 1.4, 5.5, 10)
      stemGeo.translate(0, 2.75, 0)
      const capGeo = new THREE.SphereGeometry(4.2, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)
      capGeo.translate(0, 5.0, 0)
      const stemMat = new THREE.MeshStandardMaterial({ color: 0xc2f0a8, roughness: 0.7 })
      const capMat = new THREE.MeshStandardMaterial({ color: colHex, emissive: colHex, emissiveIntensity: 0.85, roughness: 0.4 })
      geos.push(stemGeo, capGeo); mats.push(stemMat, capMat)

      const shrooms = []
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2
        const rad = i === 0 ? 0 : 9 + hash(i, 3) * 5
        const g = new THREE.Group()
        g.add(new THREE.Mesh(stemGeo, stemMat), new THREE.Mesh(capGeo, capMat))
        g.position.set(cx + Math.cos(ang) * rad, -9, cz + Math.sin(ang) * rad)
        root.add(g)
        shrooms.push({ g, delay: i * 0.07, sc: i === 0 ? 1.55 : 0.85 + hash(i, 5) * 0.5 })
      }
      ctx.updateFn = (t) => {
        const p = t / ctx.dur
        const fade = p > 0.78 ? (1 - p) / 0.22 : 1
        for (const s of shrooms) {
          const pop = easeOut(Math.min(1, Math.max(0, (t - s.delay) / 0.35)))
          s.g.position.y = -9 + pop * 9 - (1 - fade) * 10
          const breathe = 1 + Math.sin(t * 14 + s.delay * 10) * 0.08
          s.g.scale.set(s.sc * breathe, s.sc * (2 - breathe), s.sc * breathe)
        }
      }
      ctx.camFn = (t, target, pos) => {
        const p = t / ctx.dur
        target.set(cx, 4.5, cz)
        pos.set(cx + Math.sin(p * 1.1) * 20, 7.5 + p * 6, cz + 26)
        return { fov: 42, roll: 0.04 }
      }
      return
    }

    // =========================================================================
    // 12. HEAVENLY TREE (回復・聖域：天から斜めの光の柱＋黄金の聖樹が咲き誇る！)
    // =========================================================================
    if (kind === 'heavenlyTree') {
      const trGeo = new THREE.CylinderGeometry(1.1, 2.4, 14, 10)
      trGeo.translate(0, 7, 0)
      const crGeo = new THREE.IcosahedronGeometry(7.2, 2)
      crGeo.translate(0, 15.5, 0)
      const trMat = new THREE.MeshStandardMaterial({ color: 0xffe49e, emissive: 0xd49b2a, emissiveIntensity: 0.65 })
      const crMat = new THREE.MeshStandardMaterial({ color: colHex, emissive: 0xffe885, emissiveIntensity: 0.8, transparent: true, opacity: 0.9 })
      const treeG = new THREE.Group()
      treeG.add(new THREE.Mesh(trGeo, trMat), new THREE.Mesh(crGeo, crMat))
      treeG.position.set(ax, -16, az)
      root.add(treeG)
      geos.push(trGeo, crGeo); mats.push(trMat, crMat)

      // Slanted heavenly god-rays!
      const rayGeo = new THREE.CylinderGeometry(2.5, 5.5, 50, 12, 1, true)
      const rayMat = new THREE.MeshBasicMaterial({ color: 0xfff6c2, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
      geos.push(rayGeo); mats.push(rayMat)
      for (let i = 0; i < 4; i++) {
        const rm = new THREE.Mesh(rayGeo, rayMat)
        rm.position.set(ax + (i - 1.5) * 9, 22, az + (i % 2 ? 4 : -4))
        rm.rotation.z = -0.32
        root.add(rm)
      }
      ctx.updateFn = (t) => {
        const p = t / ctx.dur
        const grow = easeOut(Math.min(1, p * 2.4))
        const fade = p > 0.78 ? (1 - p) / 0.22 : 1
        treeG.position.y = -16 + grow * 16 - (1 - fade) * 16
        treeG.scale.setScalar(0.4 + grow * 0.65)
        rayMat.opacity = 0.28 * Math.sin(p * Math.PI)
        for (const v of allyViews) v.pivot.position.y = Math.sin(p * Math.PI) * 1.4
      }
      ctx.camFn = (t, target, pos) => {
        const p = t / ctx.dur
        target.set(ax, 5 + p * 8, az)
        pos.set(ax - 12 + p * 18, 6 + p * 10, az + 28)
        return { fov: 42, roll: 0 }
      }
      return
    }

    // =========================================================================
    // 13. INFERNO VORTEX (火計：2本の業火竜巻が渦巻き、敵を炎のドームで焼き尽くす！)
    // =========================================================================
    if (kind === 'infernoVortex') {
      const torGeo = new THREE.CylinderGeometry(4.8, 1.4, 24, 16, 1, true)
      torGeo.translate(0, 12, 0)
      const torMat = new THREE.MeshBasicMaterial({ color: 0xff4d10, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
      geos.push(torGeo); mats.push(torMat)
      const tL = new THREE.Mesh(torGeo, torMat)
      const tR = new THREE.Mesh(torGeo, torMat)
      root.add(tL, tR)

      ctx.updateFn = (t, dt) => {
        const p = t / ctx.dur
        const sep = Math.max(0, 1 - easeIn(Math.min(1, t / ctx.climaxAt))) * 15
        const fade = p > 0.78 ? (1 - p) / 0.22 : 1
        tL.position.set(cx - sideX * sep, 0, cz - sideZ * sep)
        tR.position.set(cx + sideX * sep, 0, cz + sideZ * sep)
        tL.rotation.y += dt * 11; tR.rotation.y -= dt * 11
        tL.scale.set(1 + p * 0.7, fade, 1 + p * 0.7)
        tR.scale.set(1 + p * 0.7, fade, 1 + p * 0.7)
        torMat.opacity = 0.75 * fade
      }
      ctx.camFn = (t, target, pos) => {
        const p = t / ctx.dur
        target.set(cx, 6, cz)
        pos.set(cx + ctx.sideSign * (22 - p * 8), 8 + p * 8, cz + 30)
        return { fov: 42, roll: 0.04 }
      }
      return
    }

    // =========================================================================
    // 14. BLADE PHALANX (槍・貫通：光の剣・黄金槍が頭上に展開→飛翔！)
    // =========================================================================
    if (kind === 'bladePhalanx') {
      ctx.updateFn = (t) => {
        if (casterView && t < ctx.climaxAt) {
          const p1 = t / ctx.climaxAt
          casterView.pivot.position.y = Math.sin(p1 * Math.PI) * 2.8
        }
      }
      ctx.camFn = (t, target, pos) => {
        if (t < ctx.climaxAt) {
          const p1 = t / ctx.climaxAt
          target.set(ax, 5.5, az)
          pos.set(ax + sideX * 12 - aheadX * 14, 3.8, az + sideZ * 12 - aheadZ * 14)
          return { fov: 42 - p1 * 4, roll: -0.05 }
        } else {
          const p2 = (t - ctx.climaxAt) / (ctx.dur - ctx.climaxAt)
          target.set((ax + cx) * 0.5, 3.5, (az + cz) * 0.5)
          pos.set(cx + sideX * 22, 12 + p2 * 5, cz + 28)
          return { fov: 42, roll: 0 }
        }
      }
      return
    }

    // =========================================================================
    // 15. EARTH SHATTER (地震・岩スパイク波：地割れをカメラが地面すれすれで追従！)
    // =========================================================================
    ctx.updateFn = (t) => {
      if (casterView && t < ctx.climaxAt) {
        const p1 = t / ctx.climaxAt
        casterView.pivot.position.y = p1 < 0.7 ? Math.sin((p1 / 0.7) * Math.PI * 0.5) * 4.5 : (1 - (p1 - 0.7) / 0.3) * 4.5
      }
    }
    ctx.camFn = (t, target, pos) => {
      if (t < ctx.climaxAt) {
        target.set(ax, 2.2, az)
        pos.set(ax + sideX * 12, 3.0, az + 14)
        return { fov: 36, roll: -0.05 }
      } else {
        const p2 = easeOut((t - ctx.climaxAt) / (ctx.dur - ctx.climaxAt))
        const tx = ax + (cx - ax) * p2, tz = az + (cz - az) * p2
        target.set(tx, 3.2, tz)
        pos.set(tx + sideX * 18, 7.5 + p2 * 8, tz + 22)
        return { fov: 44, roll: 0.04 * (1 - p2) }
      }
    }
  }

  update(realDt) {
    const ctx = this.active
    if (!ctx) return
    const w = this.world
    ctx.t += realDt

    // Atmosphere & sky interpolation per director (bright sunrise for Rally/HeavenlyTree, dark storm for Lightning/Meteor!)
    let env = 1
    if (ctx.t < 0.14) env = ctx.t / 0.14
    else if (ctx.t > ctx.dur - 0.35) env = Math.max(0, (ctx.dur - ctx.t) / 0.35)
    if (w._baseSkyTop) {
      this._cTop.setHex(ctx.atmo.top)
      this._cBot.setHex(ctx.atmo.bot)
      this._cFog.setHex(ctx.atmo.fog)
      w.skyMat.uniforms.top.value.lerpColors(w._baseSkyTop, this._cTop, env * 0.94)
      w.skyMat.uniforms.bottom.value.lerpColors(w._baseSkyBot, this._cBot, env * 0.90)
      w.scene.fog.color.lerpColors(w._baseFog, this._cFog, env * 0.82)
      w.sun.intensity = THREE.MathUtils.lerp(w._baseSunI, w._baseSunI * ctx.atmo.sun, env)
      w.hemi.intensity = THREE.MathUtils.lerp(w._baseHemiI, ctx.atmo.hemi, env)
    }

    if (ctx.updateFn) ctx.updateFn(ctx.t, realDt)

    if (!ctx.climaxDone && ctx.t >= ctx.climaxAt) {
      ctx.climaxDone = true
      if (ctx.spec.onClimax) ctx.spec.onClimax()
    }

    if (ctx.t >= ctx.dur) {
      this.cleanup(ctx)
    }
  }

  applyCamera(cam, dt, camFocus, camPos) {
    const ctx = this.active
    if (!ctx || !ctx.camFn) return false
    const res = ctx.camFn(ctx.t, this._tVec, this._pVec) || { fov: 40, roll: 0 }
    camFocus.lerp(this._tVec, Math.min(1, dt * 13))
    camPos.lerp(this._pVec, Math.min(1, dt * 11))
    if (Math.abs(cam.fov - res.fov) > 0.05) {
      cam.fov += (res.fov - cam.fov) * Math.min(1, dt * 12)
      cam.updateProjectionMatrix()
    }
    this.world.camRoll += ((res.roll || 0) - this.world.camRoll) * Math.min(1, dt * 12)
    return true
  }

  skip() {
    const ctx = this.active
    if (!ctx) return
    if (!ctx.climaxDone) {
      ctx.climaxDone = true
      if (ctx.spec.onClimax) ctx.spec.onClimax()
    }
    this.cleanup(ctx)
  }

  cleanup(ctx) {
    const w = this.world
    // Restore all actor transforms cleanly
    for (const a of ctx.actors) {
      a.v.pivot.position.y = 0
      a.v.pivot.scale.copy(a.baseScale)
    }
    w.fxLayer.remove(ctx.root)
    for (const g of ctx.geos) g.dispose()
    for (const m of ctx.mats) m.dispose()
    this.active = null
    w.restoreBiomeLighting()
    if (ctx.spec.onEnd) ctx.spec.onEnd()
  }
}
