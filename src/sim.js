// Battle simulation on a 2D field (x: 0..100, y: 0..130). Player castle at the bottom (y = 130), enemy at the top.
import { SPECIES, SKILLS, TACTICS, enemyDifficulty } from './data.js'

export const FW = 100
export const FH = 130
export const CASTLE_DEPTH = 7
export const BATTLE_TIME = 90
export const RESPAWN_TIME = 9
export const MORALE_MAX = 10
const MORALE_PERIOD = 3.2
const SKILL_CD = 12
const DODGE_TIME = 2.2
const DODGE_CD = 14

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

export function canPike(u) { return u.type === 'spear' || u.traits.has('pike') }
export function canCharge(u) { return u.type === 'cav' || u.traits.has('charge') }
export function canShoot(u) { return u.type === 'archer' || u.traits.has('shoot') }
export function canTrample(u) { return u.type === 'giant' || u.traits.has('trample') }

export class Battle {
  constructor({ team, enemies, enemyScale, stage, tactic, moraleStart = 2, moraleRate = 1, rng }) {
    this.rng = rng
    this.stage = stage
    this.time = BATTLE_TIME
    this.elapsed = 0
    this.over = false
    this.winner = -1
    this.units = []
    this.projectiles = []
    this.telegraphs = []
    this.zones = []
    this.events = []
    this.diff = enemyDifficulty(stage)
    const castleBase = 3000
    this.sides = [
      { morale: moraleStart, moraleRate, castle: castleBase, castleMax: castleBase, tactic, tacticUsed: false, kills: 0, dmg: 0 },
      {
        morale: stage <= 1 ? 1 : 2, moraleRate: this.diff.morale,
        castle: Math.round(castleBase * (0.85 + stage * 0.05)), castleMax: Math.round(castleBase * (0.85 + stage * 0.05)),
        tactic: this.diff.tactics[Math.floor(rng() * this.diff.tactics.length)], tacticUsed: !this.diff.tactic, kills: 0, dmg: 0,
      },
    ]
    let id = 1
    team.forEach((m, i) => this.units.push(this.makeUnit(id++, 0, m, 1, i, team.length)))
    enemies.forEach((sp, i) => {
      const s = SPECIES[sp]
      const bossMul = s.boss ? 1 : (sp === 'golem' && stage === 5) ? 1.15 : 1
      this.units.push(this.makeUnit(id++, 1, { sp, hpMul: bossMul, atkMul: 1, spdMul: 1, skill: s.skill, traits: [] }, enemyScale, i, enemies.length))
    })
    this.aiTimer = 0.8
    this.nextId = 1000
  }

  makeUnit(id, side, m, scale, slot, count) {
    const s = SPECIES[m.sp]
    const maxHp = Math.round(s.hp * (m.hpMul || 1) * scale)
    const lane = count <= 1 ? 50 : 18 + (64 * slot) / (count - 1)
    const u = {
      id, side, slot, sp: m.sp, type: s.type, member: m, boss: !!s.boss,
      maxHp, hp: maxHp, atk: s.atk * (m.atkMul || 1) * scale, baseSpd: s.spd * (m.spdMul || 1),
      r: s.r, range: s.range || 24, skill: m.skill || s.skill, traits: new Set(m.traits || []),
      x: lane, y: side === 0 ? FH - 12 : 12, vx: 0, vy: 0, tx: null, ty: null,
      face: side === 0 ? Math.PI : 0, moveAmt: 0, chargeT: 0, charging: false,
      atkCd: 0.5 + slot * 0.1, shootCd: 0.6, castleCd: 1, skillCd: 2, dodgeCd: 0, invT: 0, stunT: 0, slowT: 0, dashT: 0, dashX: 0, dashY: 0,
      buffs: [], cds: new Map(), alive: true, respawnT: 0, engaged: false, flash: 0, lungeT: 0, regenT: 0,
      aiRole: null, aiT: 0, kills: 0,
    }
    if (s.boss) { u.x = 50; u.y = 16 }
    return u
  }

  emit(e) { this.events.push(e) }
  sideUnits(side) { return this.units.filter((u) => u.side === side) }
  foesOf(u) { return this.units.filter((v) => v.side !== u.side && v.alive) }

  mul(u, k) {
    let m = 1
    for (const b of u.buffs) if (b.k === k) m *= b.mul
    return m
  }
  addBuff(u, k, mul, t) {
    const ex = u.buffs.find((b) => b.k === k && b.mul === mul)
    if (ex) ex.t = Math.max(ex.t, t)
    else u.buffs.push({ k, mul, t, max: t })
  }
  hasBuff(u, k) { return u.buffs.some((b) => b.k === k) }

  cdReady(u, key) { return (u.cds.get(key) || 0) <= this.elapsed }
  setCd(u, key, t) { u.cds.set(key, this.elapsed + t) }

  // ---------------------------------------------------------------- commands
  command(u, x, y) {
    if (!u.alive) return
    u.tx = clamp(x, 3, FW - 3)
    u.ty = clamp(y, 2, FH - 2)
  }

  dodge(u) {
    if (!u.alive || u.dodgeCd > 0 || this.over) return false
    u.invT = DODGE_TIME
    u.dodgeCd = DODGE_CD
    u.stunT = 0
    let dx = u.vx, dy = u.vy
    let l = Math.hypot(dx, dy)
    if (l < 1) {
      // standing still: hop sideways, away from the nearest danger
      const f = this.nearestFoe(u)
      if (f) { dx = u.x - f.x; dy = u.y - f.y; l = Math.hypot(dx, dy) || 1 }
      else { dx = 0; dy = u.side === 0 ? 1 : -1; l = 1 }
      const side = this.rng() < 0.5 ? 1 : -1
      const px = -dy / l, py = dx / l
      dx = dx / l * 0.5 + px * side
      dy = dy / l * 0.5 + py * side
      l = Math.hypot(dx, dy)
    }
    u.dashT = 0.28
    u.dashX = dx / l
    u.dashY = dy / l
    this.emit({ type: 'dodge', u })
    return true
  }

  canUseSkill(u) {
    return u.alive && !this.over && u.skillCd <= 0 && u.stunT <= 0 && this.sides[u.side].morale >= SKILLS[u.skill].cost
  }

  useSkill(u) {
    if (!this.canUseSkill(u)) return false
    const side = this.sides[u.side]
    side.morale -= SKILLS[u.skill].cost
    u.skillCd = SKILL_CD
    const k = u.skill
    if (k === 'guts') {
      this.addBuff(u, 'atk', 1.6, 8); this.addBuff(u, 'def', 0.6, 8)
    } else if (k === 'needles') {
      this.addBuff(u, 'pike', 1.8, 9); this.addBuff(u, 'atk', 1.4, 9)
    } else if (k === 'gale') {
      this.addBuff(u, 'spd', 1.7, 8); this.addBuff(u, 'chargeDmg', 1.6, 8); u.chargeT = 1.2
    } else if (k === 'feather') {
      const c = this.bestCluster(u, 50, 11) || this.nearestFoe(u)
      if (c) for (let i = 0; i < 3; i++) this.addTelegraph({ x: c.x + (this.rng() - 0.5) * 5, y: c.y + (this.rng() - 0.5) * 5, r: 11, t: 0.75 + i * 0.4, side: u.side, src: u, dmg: u.atk * 1.15, kind: 'feather' })
    } else if (k === 'quake') {
      this.addTelegraph({ x: u.x, y: u.y, r: 15, t: 0.85, side: u.side, src: u, dmg: u.atk * 2.2, stun: 1.6, kind: 'quake', follow: true })
    } else if (k === 'roar') {
      this.addTelegraph({ x: u.x, y: u.y, r: 34, t: 1.1, side: u.side, src: u, dmg: u.atk * 1.1, stun: 2.0, kind: 'roar', follow: true })
      this.addBuff(u, 'atk', 1.3, 10)
    } else if (k === 'spore') {
      const c = this.bestCluster(u, 45, 11) || this.nearestFoe(u)
      if (c) this.addTelegraph({ x: c.x, y: c.y, r: 11, t: 0.6, side: u.side, src: u, dmg: 0, kind: 'spore' })
    } else if (k === 'heal') {
      for (const a of this.units) {
        if (a.side !== u.side || !a.alive) continue
        if (Math.hypot(a.x - u.x, a.y - u.y) > 28 && a !== u) continue
        const amt = a.maxHp * 0.35
        a.hp = Math.min(a.maxHp, a.hp + amt)
        this.addBuff(a, 'regen', 1.02, 6)
        this.emit({ type: 'heal', u: a, amount: Math.round(amt) })
      }
    }
    this.emit({ type: 'skill', u, skill: k })
    return true
  }

  canUseTactic(side) {
    const s = this.sides[side]
    return !this.over && !s.tacticUsed && s.morale >= TACTICS[s.tactic].cost
  }

  useTactic(side) {
    if (!this.canUseTactic(side)) return false
    const s = this.sides[side]
    s.morale -= TACTICS[s.tactic].cost
    s.tacticUsed = true
    const k = s.tactic
    for (const u of this.units) {
      if (u.side !== side) continue
      if (k === 'rally' && !u.alive) { this.respawn(u, 0.6); u.invT = 2 }
      if (!u.alive) continue
      if (k === 'advance') { this.addBuff(u, 'spd', 1.35, 9); this.addBuff(u, 'atk', 1.25, 9) }
      else if (k === 'ironwall') this.addBuff(u, 'def', 0.5, 10)
      else if (k === 'breeze') { const a = u.maxHp * 0.4; u.hp = Math.min(u.maxHp, u.hp + a); u.slowT = 0; this.emit({ type: 'heal', u, amount: Math.round(a) }) }
      else if (k === 'siege') { this.addBuff(u, 'castle', 2.5, 10); this.addBuff(u, 'spd', 1.2, 10) }
      else if (k === 'rally') this.addBuff(u, 'atk', 1.15, 8)
    }
    this.emit({ type: 'tactic', side, tactic: k })
    return true
  }

  addTelegraph(t) {
    t.id = this.nextId++
    t.total = t.t
    this.telegraphs.push(t)
    this.emit({ type: 'telegraph', tg: t })
    // enemies that see a player's telegraph may dodge
    if (t.side === 0) {
      for (const u of this.units) {
        if (u.side !== 1 || !u.alive || u.dodgeCd > 0) continue
        if (Math.hypot(u.x - t.x, u.y - t.y) < t.r + u.r + 2 && this.rng() < this.diff.dodge) u.aiDodgeAt = this.elapsed + 0.2 + this.rng() * 0.35
      }
    }
  }

  // ---------------------------------------------------------------- helpers
  nearestFoe(u, maxD = 1e9) {
    let best = null, bd = maxD
    for (const v of this.units) {
      if (v.side === u.side || !v.alive) continue
      const d = Math.hypot(v.x - u.x, v.y - u.y) - v.r
      if (d < bd) { bd = d; best = v }
    }
    return best
  }

  bestCluster(u, maxD, r) {
    let best = null, bc = 0
    for (const v of this.units) {
      if (v.side === u.side || !v.alive) continue
      if (Math.hypot(v.x - u.x, v.y - u.y) > maxD) continue
      let c = 0
      for (const w of this.units) if (w.side === v.side && w.alive && Math.hypot(w.x - v.x, w.y - v.y) < r) c++
      if (c > bc) { bc = c; best = v }
    }
    return best
  }

  damage(src, tgt, amount, kind) {
    if (!tgt.alive || this.over) return 0
    if (tgt.invT > 0) {
      if (this.cdReady(tgt, 'missfx')) { this.setCd(tgt, 'missfx', 0.4); this.emit({ type: 'miss', u: tgt }) }
      return 0
    }
    let a = amount * this.mul(tgt, 'def') * (0.92 + this.rng() * 0.16)
    a = Math.max(1, Math.round(a))
    tgt.hp -= a
    tgt.flash = 0.12
    if (src) this.sides[src.side].dmg += a
    this.emit({ type: 'hit', u: tgt, src, amount: a, kind })
    if (src && tgt.traits.has('thorns') && kind === 'melee') {
      src.hp -= Math.round(a * 0.25)
      if (src.hp <= 0) this.kill(src, tgt)
    }
    if (tgt.hp <= 0) this.kill(tgt, src)
    return a
  }

  kill(u, by) {
    if (!u.alive) return
    u.alive = false
    u.hp = 0
    u.respawnT = RESPAWN_TIME
    u.buffs.length = 0
    u.charging = false
    u.chargeT = 0
    u.tx = u.ty = null
    if (by) { this.sides[by.side].kills++; by.kills++; this.sides[by.side].morale = Math.min(MORALE_MAX, this.sides[by.side].morale + 0.5) }
    this.emit({ type: 'retreat', u })
  }

  respawn(u, hpFrac = 1) {
    u.alive = true
    u.hp = Math.round(u.maxHp * hpFrac)
    u.x = clamp(18 + (64 * u.slot) / 4, 6, FW - 6)
    if (u.boss) u.x = 50
    u.y = u.side === 0 ? FH - 6 : 6
    u.vx = u.vy = 0
    u.tx = u.ty = null
    u.stunT = u.slowT = 0
    u.invT = Math.max(u.invT, 1)
    this.emit({ type: 'respawn', u })
  }

  inEnemyCastle(u) { return u.side === 0 ? u.y < CASTLE_DEPTH : u.y > FH - CASTLE_DEPTH }

  // ---------------------------------------------------------------- step
  step(dt) {
    if (this.over) return
    this.elapsed += dt
    this.time -= dt
    for (const s of this.sides) s.morale = Math.min(MORALE_MAX, s.morale + (dt / MORALE_PERIOD) * s.moraleRate)

    this.aiTimer -= dt
    if (this.aiTimer <= 0) { this.aiTimer = this.diff.think; this.think() }

    const U = this.units
    // timers, movement intent
    for (const u of U) {
      if (!u.alive) {
        u.respawnT -= dt
        if (u.respawnT <= 0) this.respawn(u)
        continue
      }
      u.atkCd -= dt; u.shootCd -= dt; u.castleCd -= dt; u.skillCd -= dt; u.dodgeCd -= dt
      u.invT -= dt; u.stunT -= dt; u.slowT -= dt; u.flash -= dt; u.lungeT -= dt
      for (let i = u.buffs.length - 1; i >= 0; i--) { u.buffs[i].t -= dt; if (u.buffs[i].t <= 0) u.buffs.splice(i, 1) }
      if (u.aiDodgeAt && this.elapsed >= u.aiDodgeAt) { u.aiDodgeAt = 0; this.dodge(u) }
      // regeneration
      const regen = (u.traits.has('regen') ? 0.015 : 0) + (this.hasBuff(u, 'regen') ? 0.02 : 0)
      if (regen > 0 && u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * regen * dt)
      // zones
      for (const z of this.zones) {
        if (z.side === u.side) continue
        if (Math.hypot(u.x - z.x, u.y - z.y) < z.r + u.r * 0.5) {
          u.slowT = Math.max(u.slowT, 0.3)
          if (this.cdReady(u, 'zone' + z.id)) { this.setCd(u, 'zone' + z.id, 1); this.damage(z.src, u, z.dps, 'spore') }
        }
      }
      if (!u.alive) continue

      // engaged = touching an enemy
      u.engaged = false
      for (const v of U) {
        if (v.side === u.side || !v.alive) continue
        if (Math.hypot(v.x - u.x, v.y - u.y) < u.r + v.r + 0.7) { u.engaged = true; break }
      }

      let spd = u.baseSpd * this.mul(u, 'spd')
      if (u.slowT > 0) spd *= 0.5
      if (u.engaged && !u.charging && u.type !== 'giant') spd *= 0.45
      let dvx = 0, dvy = 0
      if (u.stunT <= 0 && u.tx !== null) {
        const dx = u.tx - u.x, dy = u.ty - u.y
        const d = Math.hypot(dx, dy)
        if (d < 0.6) { u.tx = u.ty = null }
        else {
          const s = d < 3 ? spd * Math.max(0.35, d / 3) : spd
          dvx = (dx / d) * s; dvy = (dy / d) * s
        }
      }
      if (u.dashT > 0) {
        u.dashT -= dt
        u.vx = u.dashX * 42; u.vy = u.dashY * 42
      } else {
        const k = Math.min(1, dt * (u.type === 'giant' ? 4 : 9))
        u.vx += (dvx - u.vx) * k
        u.vy += (dvy - u.vy) * k
      }
      const sp = Math.hypot(u.vx, u.vy)
      u.moveAmt = sp / u.baseSpd
      if (sp > 0.8) u.face = Math.atan2(u.vx, u.vy)
      else if (u.engaged || u.moveAmt < 0.1) {
        const f = this.nearestFoe(u, 40)
        if (f) {
          const want = Math.atan2(f.x - u.x, f.y - u.y)
          let d = want - u.face
          while (d > Math.PI) d -= Math.PI * 2
          while (d < -Math.PI) d += Math.PI * 2
          u.face += d * Math.min(1, dt * 6)
        }
      }
      // charge build-up
      if (canCharge(u)) {
        if (u.moveAmt > 0.72 && u.stunT <= 0) u.chargeT = Math.min(1.5, u.chargeT + dt)
        else u.chargeT = Math.max(0, u.chargeT - dt * 2.5)
        const was = u.charging
        u.charging = u.chargeT > 0.6
        if (u.charging && !was) this.emit({ type: 'chargeOn', u })
      }
    }

    // collisions (soft); charging cavalry and dodging units pass through enemies
    for (let i = 0; i < U.length; i++) {
      const a = U[i]
      if (!a.alive) continue
      for (let j = i + 1; j < U.length; j++) {
        const b = U[j]
        if (!b.alive) continue
        const foes = a.side !== b.side
        if (foes && (a.charging || b.charging || a.invT > 0 || b.invT > 0)) continue
        const dx = b.x - a.x, dy = b.y - a.y
        const d = Math.hypot(dx, dy) || 0.001
        const min = a.r + b.r
        if (d >= min) continue
        const push = (min - d) * (foes ? 0.5 : 0.25)
        const ma = a.type === 'giant' ? 3 : 1, mb = b.type === 'giant' ? 3 : 1
        const wa = mb / (ma + mb), wb = ma / (ma + mb)
        a.x -= (dx / d) * push * wa * 2; a.y -= (dy / d) * push * wa * 2
        b.x += (dx / d) * push * wb * 2; b.y += (dy / d) * push * wb * 2
      }
    }

    // integrate
    for (const u of U) {
      if (!u.alive) continue
      u.x = clamp(u.x + u.vx * dt, 3, FW - 3)
      u.y = clamp(u.y + u.vy * dt, 2, FH - 2)
    }

    // combat
    for (const u of U) {
      if (!u.alive || u.stunT > 0) continue
      const foes = []
      for (const v of U) {
        if (v.side === u.side || !v.alive) continue
        const d = Math.hypot(v.x - u.x, v.y - u.y)
        if (d < u.r + v.r + 0.9) foes.push(v)
      }
      // charge hits
      if (u.charging && u.invT <= 0) {
        for (const v of foes) {
          if (!this.cdReady(u, 'ch' + v.id)) continue
          if (canPike(v) && this.pikeReady(v) && u.type !== 'giant') continue // spear handles it (intercept)
          this.setCd(u, 'ch' + v.id, 1.2)
          const dmg = u.atk * 2.4 * this.mul(u, 'chargeDmg') * this.mul(u, 'atk')
          this.damage(u, v, dmg, 'charge')
          if (v.alive && v.invT <= 0) {
            this.knock(v, u.vx, u.vy, 4)
            if (v.type !== 'giant') v.stunT = Math.max(v.stunT, 0.45)
          }
          this.emit({ type: 'chargeHit', u, v })
          u.chargeT = Math.max(0.65, u.chargeT - 0.35)
        }
      }
      // spear: 槍撃 and 迎撃
      if (canPike(u) && this.pikeReady(u)) {
        const pm = this.mul(u, 'pike')
        const R = u.r + 4.5 * pm
        for (const v of U) {
          if (v.side === u.side || !v.alive || v.invT > 0) continue
          const d = Math.hypot(v.x - u.x, v.y - u.y)
          if (d > R + v.r) continue
          if (!(v.moveAmt > 0.3 || v.charging)) continue
          if (!this.cdReady(u, 'pk' + v.id)) continue
          if (v.charging && v.type !== 'giant') {
            this.setCd(u, 'pk' + v.id, 1.6)
            this.damage(u, v, u.atk * 3.2 * pm * this.mul(u, 'atk'), 'intercept')
            if (v.alive) { v.stunT = Math.max(v.stunT, 1.3); v.chargeT = 0; v.charging = false; this.knock(v, v.x - u.x, v.y - u.y, 3) }
            this.emit({ type: 'intercept', u, v })
          } else {
            this.setCd(u, 'pk' + v.id, 1.2)
            this.damage(u, v, u.atk * 0.8 * pm * this.mul(u, 'atk'), 'pike')
            this.emit({ type: 'pike', u, v })
          }
        }
      }
      if (!u.alive) continue
      // trample
      if (canTrample(u) && u.moveAmt > 0.35) {
        for (const v of foes) {
          if (!this.cdReady(u, 'tr' + v.id)) continue
          this.setCd(u, 'tr' + v.id, 1.0)
          this.damage(u, v, u.atk * 0.7 * this.mul(u, 'atk'), 'trample')
          if (v.alive && v.invT <= 0) this.knock(v, v.x - u.x, v.y - u.y, 2.5)
          this.emit({ type: 'trample', u, v })
        }
      }
      // melee
      if (foes.length && u.atkCd <= 0) {
        let t = foes[0]
        for (const v of foes) if (v.hp < t.hp) t = v
        const m = u.type === 'archer' ? 0.5 : 1
        u.atkCd = u.type === 'giant' ? 1.35 : 1.0
        u.lungeT = 0.25
        u.face = Math.atan2(t.x - u.x, t.y - u.y)
        this.damage(u, t, u.atk * m * this.mul(u, 'atk'), 'melee')
        this.emit({ type: 'melee', u, v: t })
      }
      // shoot (only while standing still)
      if (canShoot(u) && !foes.length && u.moveAmt < 0.2 && u.shootCd <= 0) {
        const range = u.type === 'archer' ? u.range : 24
        const t = this.nearestFoe(u, range)
        if (t) {
          u.shootCd = u.type === 'archer' ? 1.5 : 2.0
          u.face = Math.atan2(t.x - u.x, t.y - u.y)
          const p = { id: this.nextId++, src: u, tgt: t, x: u.x, y: u.y, sx: u.x, sy: u.y, t: 0, dmg: u.atk * (u.type === 'archer' ? 1 : 0.6) * this.mul(u, 'atk'), kind: u.sp === 'shroom' ? 'orb' : 'arrow' }
          p.dur = Math.max(0.25, Math.hypot(t.x - u.x, t.y - u.y) / 60)
          this.projectiles.push(p)
          this.emit({ type: 'shoot', u, p })
        }
      }
      // castle attack
      if (this.inEnemyCastle(u) && u.castleCd <= 0) {
        u.castleCd = 1.0
        const side = this.sides[1 - u.side]
        const dmg = Math.round(u.atk * 1.6 * this.mul(u, 'castle') * this.mul(u, 'atk') * (u.traits.has('siege') ? 2 : 1))
        side.castle = Math.max(0, side.castle - dmg)
        this.sides[u.side].dmg += dmg
        u.lungeT = 0.25
        u.face = u.side === 0 ? Math.PI : 0
        this.emit({ type: 'castleHit', u, side: 1 - u.side, amount: dmg })
      }
    }

    // projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i]
      p.t += dt
      const k = Math.min(1, p.t / p.dur)
      if (p.tgt.alive) { p.ex = p.tgt.x; p.ey = p.tgt.y }
      const ex = p.ex ?? p.tgt.x, ey = p.ey ?? p.tgt.y
      p.x = p.sx + (ex - p.sx) * k
      p.y = p.sy + (ey - p.sy) * k
      p.k = k
      if (k >= 1) {
        if (p.tgt.alive) this.damage(p.src, p.tgt, p.dmg, 'arrow')
        this.emit({ type: 'arrowHit', p })
        this.projectiles.splice(i, 1)
      }
    }

    // telegraphs
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const t = this.telegraphs[i]
      if (t.follow && t.src.alive) { t.x = t.src.x; t.y = t.src.y }
      t.t -= dt
      if (t.t > 0) continue
      this.telegraphs.splice(i, 1)
      if (t.follow && !t.src.alive) { this.emit({ type: 'telegraphEnd', tg: t }); continue }
      if (t.kind === 'spore') {
        const z = { id: this.nextId++, x: t.x, y: t.y, r: t.r, life: 6, side: t.side, src: t.src, dps: t.src.atk * 0.45 }
        this.zones.push(z)
        this.emit({ type: 'zone', z })
      } else {
        for (const v of U) {
          if (v.side === t.side || !v.alive) continue
          if (Math.hypot(v.x - t.x, v.y - t.y) > t.r + v.r * 0.6) continue
          const before = v.invT > 0
          this.damage(t.src, v, t.dmg, t.kind)
          if (!before && v.alive && t.stun) v.stunT = Math.max(v.stunT, t.stun)
          if (!before && v.alive && t.kind !== 'feather') this.knock(v, v.x - t.x, v.y - t.y, 3)
        }
      }
      this.emit({ type: 'aoe', tg: t })
    }
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i]
      z.life -= dt
      if (z.life <= 0) { this.zones.splice(i, 1); this.emit({ type: 'zoneEnd', z }) }
    }

    // end
    const [p, e] = this.sides
    if (e.castle <= 0) this.finish(0, 'castle')
    else if (p.castle <= 0) this.finish(1, 'castle')
    else if (this.time <= 0) {
      this.time = 0
      this.finish(p.castle / p.castleMax > e.castle / e.castleMax ? 0 : 1, 'time')
    }
  }

  pikeReady(u) { return u.alive && u.moveAmt < 0.35 && u.stunT <= 0 && !u.charging && u.dashT <= 0 }

  knock(v, dx, dy, dist) {
    const l = Math.hypot(dx, dy) || 1
    v.x = clamp(v.x + (dx / l) * dist, 3, FW - 3)
    v.y = clamp(v.y + (dy / l) * dist, 2, FH - 2)
  }

  finish(winner, reason) {
    if (this.over) return
    this.over = true
    this.winner = winner
    this.reason = reason
    this.emit({ type: 'end', winner, reason })
  }

  // ---------------------------------------------------------------- enemy AI
  think() {
    const rng = this.rng
    const me = this.sides[1]
    const foes = this.units.filter((u) => u.side === 0 && u.alive)
    const mine = this.units.filter((u) => u.side === 1 && u.alive)
    const pushCastle = this.elapsed > 20 || this.stage >= 4

    for (const e of mine) {
      if (e.stunT > 0) continue
      const f = this.nearestFoe(e)
      const d = f ? Math.hypot(f.x - e.x, f.y - e.y) : 999
      const laneX = e.x
      const castleY = FH - 3
      if (canShoot(e) && e.type === 'archer') {
        const range = e.range
        if (f && d < 9 && rng() < 0.5) { // kite away from melee
          const l = d || 1
          this.command(e, e.x - ((f.x - e.x) / l) * 10, e.y - ((f.y - e.y) / l) * 10)
        } else if (f && d < range * 0.92) { e.tx = e.ty = null }
        else if (f && d < range + 30) {
          const l = d || 1
          this.command(e, f.x - ((f.x - e.x) / l) * range * 0.8, f.y - ((f.y - e.y) / l) * range * 0.8)
        } else this.command(e, laneX, Math.min(e.y + 20, FH * 0.6))
      } else if (canCharge(e) && e.type === 'cav') {
        // prefer archers, then weakest nearby
        let tgt = null, best = 1e9
        for (const v of foes) {
          const dv = Math.hypot(v.x - e.x, v.y - e.y)
          const score = dv - (v.type === 'archer' ? 30 : 0) + (canPike(v) && this.pikeReady(v) ? 35 : 0) + v.hp / v.maxHp * 10
          if (score < best) { best = score; tgt = v }
        }
        if (e.engaged && !e.charging && rng() < 0.45) {
          // pull back to build up a new charge
          this.command(e, e.x + (rng() - 0.5) * 30, e.y - 22)
        } else if (tgt && (!pushCastle || rng() < 0.7)) {
          const dx = tgt.x - e.x, dy = tgt.y - e.y, l = Math.hypot(dx, dy) || 1
          this.command(e, tgt.x + (dx / l) * 12, tgt.y + (dy / l) * 12)
        } else this.command(e, laneX, castleY)
      } else if (canPike(e) && e.type === 'spear') {
        const cav = foes.find((v) => v.type === 'cav' || v.charging)
        if (cav && Math.hypot(cav.x - e.x, cav.y - e.y) < 45) {
          if (Math.hypot(cav.x - e.x, cav.y - e.y) > 14) this.command(e, (cav.x + e.x) / 2, (cav.y + e.y) / 2)
          else e.tx = e.ty = null
        } else if (f && d < 28) this.command(e, f.x, f.y)
        else this.command(e, laneX, pushCastle ? castleY : Math.min(FH * 0.55, e.y + 18))
      } else {
        // infantry, giants, boss
        if (f && d < (e.boss ? 45 : 32)) this.command(e, f.x, f.y)
        else this.command(e, laneX + (50 - laneX) * 0.1, pushCastle ? castleY : Math.min(FH * 0.6, e.y + 20))
      }
      // panic dodge
      if (e.engaged && e.hp < e.maxHp * 0.25 && e.dodgeCd <= 0 && rng() < this.diff.dodge * 0.4) this.dodge(e)
      // skills
      if (this.canUseSkill(e) && rng() < this.diff.skill) {
        const k = e.skill
        let ok = false
        if (k === 'guts') ok = e.engaged
        else if (k === 'needles') ok = foes.some((v) => Math.hypot(v.x - e.x, v.y - e.y) < 25)
        else if (k === 'gale') ok = f && d < 45
        else if (k === 'feather' || k === 'spore') ok = f && d < 45
        else if (k === 'quake') ok = foes.filter((v) => Math.hypot(v.x - e.x, v.y - e.y) < 15).length >= (this.stage >= 6 ? 1 : 2)
        else if (k === 'roar') ok = foes.filter((v) => Math.hypot(v.x - e.x, v.y - e.y) < 32).length >= 2
        else if (k === 'heal') ok = mine.some((v) => v.hp < v.maxHp * 0.55)
        if (ok) this.useSkill(e)
      }
    }
    if (!me.tacticUsed && this.canUseTactic(1) && this.elapsed > 18) {
      const engaged = mine.filter((u) => u.engaged).length
      if (engaged >= 2 || this.time < 45 || rng() < 0.05) this.useTactic(1)
    }
  }
}
