// Battle simulation on a 2D field (x: 0..100, y: 0..130). Player castle at the bottom (y = 130), enemy at the top.
import { SPECIES, SKILLS, TACTICS, CARDS, EVO_TREES, startingDeck, memberType, enemyDifficulty } from './data.js'

export const FW = 100
export const FH = 130
export const CASTLE_DEPTH = 7
export const BATTLE_TIME = 90
export const RESPAWN_TIME = 3
export const MORALE_MAX = 10
export const COLD_GAME_KILLS = 20
const MORALE_PERIOD = 2.8
const SKILL_CD = 12
const DODGE_TIME = 2.6
const DODGE_CD = 11

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

export function canPike(u) { return u.type === 'spear' || u.traits.has('pike') }
export function canCharge(u) { return u.type === 'cav' || u.traits.has('charge') }
export function canShoot(u) { return u.type === 'archer' || u.traits.has('shoot') }
export function canTrample(u) { return u.type === 'giant' || u.traits.has('trample') }

// ---------------------------------------------------------------- Geometric Tactic Ranges & Owner Resolution
function speciesLearnsCard(sp, cardId) {
  const tree = EVO_TREES[sp]
  if (!tree) return false
  for (const node of Object.values(tree)) {
    if (node.card === cardId) return true
  }
  return false
}

export function getTacticCaster(battle, side = 0, cardId = null) {
  if (!battle) return null
  const sideUnits = battle.units.filter((u) => u.side === side)
  if (!sideUnits.length) return null
  const card = cardId && CARDS[cardId]

  // Non-generic character tactics belong to their specific owner character!
  if (side === 0 && card && !card.generic) {
    const ownerUid = battle.cardOwners?.[cardId]
    if (ownerUid) {
      const byUid = sideUnits.find((u) => u.member && u.member.uid === ownerUid)
      if (byUid) return byUid
    }
    if (card.sp) {
      const bySp = sideUnits.find((u) => u.sp === card.sp)
      if (bySp) return bySp
    }
    const byTree = sideUnits.find((u) => speciesLearnsCard(u.sp, cardId))
    if (byTree) return byTree
  }

  // Generic tactics (or fallback): use the currently operated manual unit!
  const alive = sideUnits.filter((u) => u.alive)
  if (!alive.length) return sideUnits[0] || null
  if (side === 0 && battle.lastManualId) {
    const last = alive.find((u) => u.id === battle.lastManualId)
    if (last) return last
  }
  if (side === 0 && battle.manualIds) {
    const man = alive.find((u) => battle.manualIds.has(u.id))
    if (man) return man
  }
  return alive[0]
}

export function getTacticCenter(caster, range) {
  if (!caster) return { x: 50, y: 65 }
  const shape = range?.shape || 'circle'
  const fx = Math.sin(caster.face), fy = Math.cos(caster.face)
  if (shape === 'frontCircle') {
    const off = range.offset || 24
    return { x: clamp(caster.x + fx * off, 5, FW - 5), y: clamp(caster.y + fy * off, 5, FH - 5) }
  }
  if (shape === 'frontRect') {
    const len = range.len || 36
    return { x: clamp(caster.x + fx * len * 0.5, 5, FW - 5), y: clamp(caster.y + fy * len * 0.5, 5, FH - 5) }
  }
  if (shape === 'frontCone') {
    const r = range.r || 36
    return { x: clamp(caster.x + fx * r * 0.52, 5, FW - 5), y: clamp(caster.y + fy * r * 0.52, 5, FH - 5) }
  }
  return { x: caster.x, y: caster.y }
}

export function isUnitInTacticRange(caster, target, range) {
  if (!caster || !target || !range) return false
  const shape = range.shape || 'circle'
  if (shape === 'self') return target === caster
  const dx = target.x - caster.x
  const dy = target.y - caster.y
  const d = Math.hypot(dx, dy)
  const tr = target.r || 2
  if (shape === 'circle' || shape === 'wide') {
    return d <= (range.r || 28) + tr
  }
  if (shape === 'centerRect') {
    const halfW = (range.w || 52) * 0.5
    const halfH = (range.h || 24) * 0.5
    return Math.abs(dx) <= halfW + tr && Math.abs(dy) <= halfH + tr
  }
  if (shape === 'frontCircle') {
    const off = range.offset || 24
    const cx = caster.x + Math.sin(caster.face) * off
    const cy = caster.y + Math.cos(caster.face) * off
    return Math.hypot(target.x - cx, target.y - cy) <= (range.r || 18) + tr
  }
  if (shape === 'frontCone') {
    const r = range.r || 36
    if (d > r + tr) return false
    if (d < 0.01) return true
    const ang = Math.atan2(dx, dy)
    let diff = ang - caster.face
    while (diff > Math.PI) diff -= Math.PI * 2
    while (diff < -Math.PI) diff += Math.PI * 2
    const halfArc = (range.arc || 1.1) * 0.5
    const angPad = Math.atan2(tr * 0.7, Math.max(2, d))
    return Math.abs(diff) <= halfArc + angPad
  }
  if (shape === 'frontRect') {
    const fx = Math.sin(caster.face), fy = Math.cos(caster.face)
    const rx = Math.cos(caster.face), ry = -Math.sin(caster.face)
    const fwd = dx * fx + dy * fy
    const lat = Math.abs(dx * rx + dy * ry)
    const len = range.len || 36
    const halfW = (range.w || 24) * 0.5
    return fwd >= -tr * 0.8 && fwd <= len + tr && lat <= halfW + tr
  }
  return d <= (range.r || 28) + tr
}

export function getTacticTargets(battle, side, cardId) {
  const card = CARDS[cardId]
  const range = card?.range || { shape: 'circle', r: 30, who: 'ally' }
  const caster = getTacticCaster(battle, side, cardId)
  if (!caster) return { caster: null, range, allies: [], enemies: [], revivable: [], center: { x: 50, y: 65 } }
  const allies = []
  const enemies = []
  const revivable = []
  for (const u of battle.units) {
    if (u.side === side) {
      if (!u.alive) revivable.push(u)
      else if (isUnitInTacticRange(caster, u, range)) allies.push(u)
    } else if (u.alive) {
      if (isUnitInTacticRange(caster, u, range)) enemies.push(u)
    }
  }
  if (caster.alive && (range.who === 'ally' || range.who === 'self' || range.who === 'both') && !allies.includes(caster)) {
    allies.unshift(caster)
  }
  return { caster, range, allies, enemies, revivable, center: getTacticCenter(caster, range) }
}

export class Battle {
  constructor({ team, enemies, enemyScale, stage, tactic, deck, cardOwners = {}, moraleStart = 2, moraleRate = 1, controlMode = 'autoAssist', rng }) {
    this.rng = rng
    this.stage = stage
    this.controlMode = controlMode
    this.cardOwners = { ...cardOwners }
    this.time = stage === 1 ? 12 : (stage <= 3 ? 25 : BATTLE_TIME)
    this.freezeTimer = false
    this.elapsed = 0
    this.over = false
    this.winner = -1
    this.units = []
    this.projectiles = []
    this.telegraphs = []
    this.zones = []
    this.events = []
    this.chargeCombo = 0
    this.chargeComboT = 0
    this.diff = enemyDifficulty(stage)
    this.sides = [
      { morale: moraleStart, moraleRate, tactic, tacticUsed: false, kills: 0, dmg: 0 },
      {
        morale: stage <= 1 ? 0 : 2, moraleRate: stage <= 1 ? 0.45 : this.diff.morale,
        tactic: this.diff.tactics[Math.floor(rng() * this.diff.tactics.length)], tacticUsed: !this.diff.tactic, kills: 0, dmg: 0,
      },
    ]
    // Card-game style tactics deck for player
    const baseDeck = (deck && deck.length) ? [...deck] : startingDeck()
    this.deckState = { draw: baseDeck, hand: [null, null, null], discard: [], mulligans: 1 }
    this.shufflePile(this.deckState.draw)
    for (let i = 0; i < 3; i++) this.deckState.hand[i] = this.drawOne()

    let id = 1
    team.forEach((m, i) => this.units.push(this.makeUnit(id++, 0, m, 1, i, team.length)))
    enemies.forEach((sp, i) => {
      const s = SPECIES[sp]
      const bossMul = s.boss ? 1 : (sp === 'golem' && stage === 5) ? 1.15 : 1
      this.units.push(this.makeUnit(id++, 1, { sp, hpMul: bossMul, atkMul: 1, spdMul: 1, skill: s.skill, traits: [] }, enemyScale, i, enemies.length))
    })
    this.manualIds = new Set()
    this.lastManualId = null
    this.setControlMode(controlMode)
    this.aiTimer = 0.45
    this.allyAiTimer = 0.25
    this.nextId = 1000
  }

  isFullManual() {
    return this.stage >= 4 && this.controlMode === 'fullManual'
  }

  setControlMode(mode) {
    this.controlMode = mode || 'autoAssist'
    const playerUnits = this.units.filter((u) => u.side === 0)
    if (this.isFullManual()) {
      this.manualIds = new Set(playerUnits.map((u) => u.id))
      for (const u of playerUnits) { u.tx = null; u.ty = null }
      if (!this.lastManualId && playerUnits[0]) this.lastManualId = playerUnits[0].id
    } else {
      const cur = playerUnits.find((u) => u.id === this.lastManualId && u.alive)
        || playerUnits.find((u) => canCharge(u)) || playerUnits[0]
      this.manualIds = new Set(cur ? [cur.id] : [])
      this.lastManualId = cur ? cur.id : null
    }
  }

  setManualIds(ids) {
    const arr = [...ids]
    if (arr.length) this.lastManualId = arr[0]
    if (this.isFullManual()) {
      // In Full Manual (Stage 4+), all player units remain manually playable!
      this.manualIds = new Set(this.units.filter((u) => u.side === 0).map((u) => u.id))
    } else {
      this.manualIds = new Set(arr)
    }
  }

  isAuto(u) {
    if (u.side !== 0) return false
    if (this.isFullManual()) return false
    return !this.manualIds.has(u.id)
  }

  shufflePile(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1))
      const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp
    }
  }

  drawOne() {
    const ds = this.deckState
    if (!ds.draw.length && ds.discard.length) {
      ds.draw.push(...ds.discard)
      ds.discard.length = 0
      this.shufflePile(ds.draw)
    }
    return ds.draw.length ? ds.draw.pop() : null
  }

  canPlayCard(slot) {
    if (this.over) return false
    const id = this.deckState.hand[slot]
    if (!id || !CARDS[id]) return false
    const caster = getTacticCaster(this, 0, id)
    if (!caster || !caster.alive) return false
    return this.sides[0].morale >= CARDS[id].cost
  }

  playCard(slot) {
    if (!this.canPlayCard(slot)) return false
    const ds = this.deckState
    const cardId = ds.hand[slot]
    const card = CARDS[cardId]
    this.sides[0].morale -= card.cost
    this.applyCardEffect(0, cardId)
    ds.discard.push(cardId)
    const drawnId = this.drawOne()
    ds.hand[slot] = drawnId
    this.emit({ type: 'card', side: 0, cardId, slot, isSuper: card.tier === 'super' || card.tier === 'ultimate', drawnId })
    return true
  }

  // Two-stage cinematic cast: deducts morale & swaps card immediately on freeze, then applies effect on Climax beat!
  prepareCardCast(slot) {
    if (!this.canPlayCard(slot)) return null
    const ds = this.deckState
    const cardId = ds.hand[slot]
    const card = CARDS[cardId]
    this.sides[0].morale -= card.cost
    const info = getTacticTargets(this, 0, cardId)
    ds.discard.push(cardId)
    const drawnId = this.drawOne()
    ds.hand[slot] = drawnId
    return {
      cardId, slot, card, drawnId,
      caster: info.caster,
      range: info.range,
      center: info.center,
      allies: info.allies,
      enemies: info.enemies,
      isSuper: card.tier === 'super' || card.tier === 'ultimate',
    }
  }

  executeCardCast(cardId, slot, drawnId) {
    const card = CARDS[cardId]
    if (!card) return false
    this.applyCardEffect(0, cardId)
    this.emit({ type: 'card', side: 0, cardId, slot, isSuper: card.tier === 'super' || card.tier === 'ultimate', drawnId })
    return true
  }

  canMulligan() {
    return !this.over && this.deckState.mulligans > 0
  }

  mulligan() {
    if (!this.canMulligan()) return false
    const ds = this.deckState
    ds.mulligans -= 1
    for (let i = 0; i < 3; i++) {
      if (ds.hand[i]) { ds.draw.push(ds.hand[i]); ds.hand[i] = null }
    }
    this.shufflePile(ds.draw)
    for (let i = 0; i < 3; i++) ds.hand[i] = this.drawOne()
    this.emit({ type: 'mulligan', side: 0 })
    return true
  }

  applyCardEffect(side, cardId) {
    const card = CARDS[cardId] || {}
    const { caster, range, allies, enemies, revivable, center } = getTacticTargets(this, side, cardId)
    const foes = enemies
    const hero = caster && caster.alive ? caster : allies[0]
    const lead = hero || caster || this.units.find((u) => u.side === side)
    const allSideAlive = this.units.filter((u) => u.side === side && u.alive)
    const avgAtk = allSideAlive.length ? allSideAlive.reduce((a, u) => a + u.atk, 0) / allSideAlive.length : 46
    const c = center || (lead ? { x: lead.x, y: lead.y } : { x: 50, y: 65 })
    const rngR = range?.r || (range?.len ? Math.max(14, range.w * 0.65) : 24)

    switch (cardId) {
      case 'accel':
        for (const u of allies) {
          this.addBuff(u, 'spd', 1.45, 7)
          if (canCharge(u) && !u.engaged) u.chargeT = Math.max(u.chargeT, 0.45)
        }
        break
      case 'guard':
        for (const u of allies) this.addBuff(u, 'def', 0.55, 8)
        break
      case 'might':
        for (const u of allies) this.addBuff(u, 'atk', 1.35, 8)
        break
      case 'mend':
        for (const u of allies) {
          const amt = u.maxHp * 0.45
          u.hp = Math.min(u.maxHp, u.hp + amt)
          u.slowT = 0
          u.paraT = 0
          this.emit({ type: 'heal', u, amount: Math.round(amt) })
        }
        break
      case 'chargeOrder':
        for (const u of allies) {
          this.addBuff(u, 'spd', 1.35, 7)
          this.addBuff(u, 'chargeDmg', 1.55, 7)
          if (canCharge(u) && !u.engaged && u.moveAmt > 0.25) { u.chargeT = 0.9; u.charging = true; this.emit({ type: 'chargeOn', u }) }
        }
        break
      case 'grandOrder':
        for (const u of allies) {
          this.addBuff(u, 'atk', 1.5, 10)
          this.addBuff(u, 'spd', 1.4, 10)
          this.addBuff(u, 'def', 0.65, 10)
          if (canCharge(u) && !u.engaged && u.moveAmt > 0.25) { u.chargeT = 0.9; u.charging = true }
          const amt = u.maxHp * 0.25
          u.hp = Math.min(u.maxHp, u.hp + amt)
          this.emit({ type: 'heal', u, amount: Math.round(amt) })
        }
        break
      // --- 刹那 (Cost 2 ultra-short explosive spikes!) ---
      case 'setsunaPower':
        if (hero && hero.alive) {
          this.addBuff(hero, 'atk', 2.35, 3.4)
          this.addBuff(hero, 'lifesteal', 1.4, 3.4)
        }
        break
      case 'setsunaSpeed':
        if (hero && hero.alive) {
          this.addBuff(hero, 'spd', 2.1, 3.4)
          this.addBuff(hero, 'chargeDmg', 1.9, 3.4)
          hero.invT = Math.max(hero.invT, 1.8)
          if (canCharge(hero)) { hero.chargeT = 1.2; hero.charging = true; this.emit({ type: 'chargeOn', u: hero }) }
        }
        break
      // --- 挑発 (Taunt: pulls all enemies in range straight toward caster!) ---
      case 'tauntPull': {
        if (lead) {
          for (const f of foes) {
            f.tauntT = 5.5
            f.tauntBy = lead
            f.charging = false; f.chargeT = 0
          }
          if (lead.alive) this.addBuff(lead, 'def', 0.55, 5.5)
        }
        break
      }
      // --- 麻痺矢・遠弓・貫通弓 ---
      case 'paralyzeVolley':
        for (const u of allies) {
          this.addBuff(u, 'paralyze', 1.5, 9)
          this.addBuff(u, 'atk', 1.25, 9)
        }
        break
      case 'longRangeSnipe':
        for (const u of allies) {
          this.addBuff(u, 'longBow', 1.8, 9)
          this.addBuff(u, 'paralyze', 1.5, 9)
          this.addBuff(u, 'atk', 1.35, 9)
        }
        break
      case 'pierceBarrage':
        for (const u of allies) {
          this.addBuff(u, 'pierceBow', 1.5, 8)
          this.addBuff(u, 'atk', 1.3, 8)
        }
        break
      // --- 毒計 (Stacking Venom Cloud matching aimed circle range 1:1!) ---
      case 'venomFog': {
        const z = { id: this.nextId++, kind: 'venom', x: c.x, y: c.y, r: range?.r || 18, life: 8, side, src: lead, dps: avgAtk * 0.55 }
        this.zones.push(z)
        for (const f of foes) {
          f.poisonT = Math.max(f.poisonT, 8)
          f.poisonDps = Math.max(f.poisonDps, avgAtk * 0.6)
          f.poisonSrc = lead
        }
        this.emit({ type: 'zone', z })
        break
      }
      // --- 陣略 (Persistent Tactical Magic Circles matching aimed circle range 1:1!) ---
      case 'fireCamp': {
        const z = { id: this.nextId++, kind: 'fireCamp', x: c.x, y: c.y, r: range?.r || 19, life: 10, side, src: lead, dps: avgAtk * 0.95 }
        this.zones.push(z)
        for (const f of foes) this.damage(lead, f, avgAtk * 1.1, 'fire')
        this.emit({ type: 'zone', z })
        break
      }
      case 'sacredZone': {
        const z = { id: this.nextId++, kind: 'sacredZone', x: c.x, y: c.y, r: range?.r || 30, life: 10, side, src: lead, dps: 0 }
        this.zones.push(z)
        this.emit({ type: 'zone', z })
        break
      }
      case 'gravityField': {
        const z = { id: this.nextId++, kind: 'gravityField', x: c.x, y: c.y, r: range?.r || 18, life: 9, side, src: lead, dps: avgAtk * 0.35 }
        this.zones.push(z)
        for (const f of foes) f.slowT = Math.max(f.slowT, 2.5)
        this.emit({ type: 'zone', z })
        break
      }
      // --- 舞い (Iconic Sangokushi Taisen Channeling Dance!) ---
      case 'warDance':
      case 'curseDance':
      case 'reviveDance': {
        const dancer = hero || allies[0]
        if (dancer && dancer.alive) {
          dancer.danceT = cardId === 'reviveDance' ? 16 : 14
          dancer.danceKind = cardId
          dancer.dancePulseT = 0.05 // Fire first pulse immediately so player sees instant impact!
          dancer.tx = dancer.ty = null
          dancer.charging = false; dancer.chargeT = 0
          this.addBuff(dancer, 'def', 0.6, dancer.danceT)
        }
        break
      }
      // --- 影分身・瞬迅突撃 ---
      case 'phantomCharge': {
        if (hero && hero.alive) {
          hero.dodgeCd = 0
          hero.invT = Math.max(hero.invT, 2.2)
          this.addBuff(hero, 'spd', 1.75, 7)
          this.addBuff(hero, 'pierceCharge', 1.5, 7)
          if (canCharge(hero)) { hero.chargeT = 1.2; hero.charging = true }
          for (const f of foes) {
            this.damage(hero, f, hero.atk * 1.9, 'shadow')
            if (f.alive) this.knock(f, f.x - hero.x, f.y - hero.y, 5)
          }
        }
        break
      }
      // --- ★5 Ultimate Tactics ---
      case 'pierceStampede':
        for (const u of allies) {
          this.addBuff(u, 'spd', 1.85, 10)
          this.addBuff(u, 'atk', 1.55, 10)
          this.addBuff(u, 'chargeDmg', 2.0, 10)
          this.addBuff(u, 'pierceCharge', 1.5, 10)
          u.invT = Math.max(u.invT, 2.2)
          if (canCharge(u)) { u.chargeT = 1.3; u.charging = true; this.emit({ type: 'chargeOn', u }) }
        }
        break
      case 'bloodFrenzy':
        if (hero && hero.alive) {
          this.addBuff(hero, 'atk', 2.4, 10)
          this.addBuff(hero, 'spd', 1.6, 10)
          this.addBuff(hero, 'lifesteal', 1.5, 10)
          hero.invT = Math.max(hero.invT, 2.4)
        }
        break
      case 'plagueStorm': {
        for (const f of foes) {
          this.damage(lead, f, avgAtk * 1.6, 'spore')
          f.poisonT = Math.max(f.poisonT, 10)
          f.poisonDps = Math.max(f.poisonDps, avgAtk * 0.95)
          f.poisonSrc = lead
          this.addBuff(f, 'spd', 0.45, 8)
          this.addBuff(f, 'def', 1.35, 8)
        }
        const z = { id: this.nextId++, kind: 'venom', x: c.x, y: c.y, r: range?.r || 24, life: 10, side, src: lead, dps: avgAtk * 0.65 }
        this.zones.push(z)
        this.emit({ type: 'zone', z })
        break
      }
      // --- Sangokushi Taisen Damage & Debuff & Hyper-Buff Tactics ---
      case 'fireWall': {
        for (const f of foes) {
          this.damage(lead, f, avgAtk * 2.85, 'fire')
          if (f.alive) { this.knock(f, f.x - c.x, f.y - c.y, 6); f.recoilT = 0.45 }
        }
        break
      }
      case 'thunderBolt': {
        const tgts = [...foes].sort((a, b) => a.hp - b.hp).slice(0, 3)
        for (const f of tgts) {
          this.damage(lead, f, avgAtk * 3.0, 'lightning')
          if (f.alive) { f.stunT = Math.max(f.stunT, 1.6); f.recoilT = 0.5 }
        }
        break
      }
      case 'tidalWave': {
        const fx = lead ? Math.sin(lead.face) : 0
        const fy = lead ? Math.cos(lead.face) : (side === 0 ? -1 : 1)
        for (const f of foes) {
          this.damage(lead, f, avgAtk * 2.0, 'water')
          if (f.alive) {
            this.knock(f, fx, fy, 13)
            f.slowT = Math.max(f.slowT, 4.0)
            f.recoilT = 0.45
          }
        }
        break
      }
      case 'chainBind': {
        for (const f of foes) {
          this.addBuff(f, 'spd', 0.35, 8)
          f.charging = false; f.chargeT = 0
          f.stunT = Math.max(f.stunT, 0.85)
        }
        break
      }
      case 'curseMist': {
        for (const f of foes) {
          this.addBuff(f, 'atk', 0.6, 8)
          this.addBuff(f, 'def', 1.45, 8)
        }
        break
      }
      case 'godSpeed': {
        if (hero && hero.alive) {
          this.addBuff(hero, 'spd', 1.85, 8)
          this.addBuff(hero, 'atk', 1.45, 8)
          this.addBuff(hero, 'chargeDmg', 1.85, 8)
          hero.invT = Math.max(hero.invT, 1.8)
          if (canCharge(hero)) { hero.chargeT = 1.0; hero.charging = true; this.emit({ type: 'chargeOn', u: hero }) }
        }
        break
      }
      case 'pikeMaster':
        for (const u of allies) {
          this.addBuff(u, 'pike', 2.1, 9)
          this.addBuff(u, 'atk', 1.4, 9)
          this.addBuff(u, 'def', 0.75, 9)
        }
        break
      case 'eightTrigrams':
        for (const u of allies) {
          this.addBuff(u, 'atk', 1.35, 9)
          this.addBuff(u, 'def', 0.65, 9)
          this.addBuff(u, 'spd', 1.3, 9)
        }
        break
      // --- Unit Signature Tactics ---
      case 'burrowStrike':
        for (const u of allies) {
          this.addBuff(u, 'atk', 1.45, 8)
          u.invT = Math.max(u.invT, 1.6)
        }
        break
      case 'featherStorm': {
        const rad = range?.r || 18
        for (const f of foes) this.damage(lead, f, avgAtk * 1.45, 'arrow')
        for (let i = 0; i < 3; i++) {
          this.addTelegraph({ x: c.x, y: c.y, r: rad, t: 0.55 + i * 0.3, side, src: lead, dmg: avgAtk * 1.35, kind: 'feather' })
        }
        break
      }
      case 'needleWall':
        for (const u of allies) {
          this.addBuff(u, 'pike', 1.8, 9)
          this.addBuff(u, 'def', 0.65, 9)
        }
        break
      case 'galeCharge':
        for (const u of allies) {
          this.addBuff(u, 'spd', 1.65, 8)
          this.addBuff(u, 'chargeDmg', 1.6, 8)
          if (canCharge(u) && !u.engaged && u.moveAmt > 0.25) { u.chargeT = 0.9; u.charging = true; this.emit({ type: 'chargeOn', u }) }
        }
        break
      case 'skyArrow': {
        const rad = range?.r || 21
        for (const f of foes) this.damage(lead, f, avgAtk * 1.6, 'arrow')
        for (let i = 0; i < 4; i++) {
          this.addTelegraph({ x: c.x, y: c.y, r: rad, t: 0.45 + i * 0.28, side, src: lead, dmg: avgAtk * 1.45, kind: 'feather' })
        }
        break
      }
      case 'bloomField':
        for (const u of allies) {
          const amt = u.maxHp * 0.4
          u.hp = Math.min(u.maxHp, u.hp + amt)
          this.addBuff(u, 'regen', 1.03, 7)
          this.emit({ type: 'heal', u, amount: Math.round(amt) })
        }
        break
      case 'lanceThrust':
        for (const u of allies) {
          this.addBuff(u, 'atk', 1.4, 9)
          this.addBuff(u, 'pike', 1.8, 9)
        }
        break
      case 'wildStampede':
        for (const u of allies) {
          this.addBuff(u, 'spd', 1.6, 7)
          this.addBuff(u, 'chargeDmg', 1.8, 7)
          u.stunT = 0
          if (canCharge(u) && !u.engaged && u.moveAmt > 0.25) { u.chargeT = 0.9; u.charging = true; this.emit({ type: 'chargeOn', u }) }
        }
        break
      case 'sporeTrap': {
        for (const f of foes) f.slowT = Math.max(f.slowT, 2.5)
        this.addTelegraph({ x: c.x, y: c.y, r: range?.r || 17, t: 0.45, side, src: lead, dmg: 0, kind: 'spore' })
        break
      }
      case 'quakeStomp':
        for (const f of foes) {
          this.damage(lead, f, avgAtk * 2.3, 'quake')
          if (f.alive) { f.stunT = Math.max(f.stunT, 1.6); this.knock(f, f.x - c.x, f.y - c.y, 6) }
        }
        break
      case 'rockAegis':
        for (const u of allies) {
          this.addBuff(u, 'def', 0.45, 10)
          this.addBuff(u, 'atk', 1.25, 10)
        }
        break
      case 'reviveMarch':
        for (const u of revivable) {
          this.respawn(u, 0.8); u.invT = 2.5
          this.addBuff(u, 'atk', 1.35, 9)
          this.addBuff(u, 'spd', 1.25, 9)
        }
        for (const u of allies) {
          this.addBuff(u, 'atk', 1.35, 9)
          this.addBuff(u, 'spd', 1.25, 9)
        }
        break
      // --- ★5 Ultimate Final Tactics (最終超計略) ---
      case 'tenkaMusou': {
        if (hero && hero.alive) {
          this.addBuff(hero, 'atk', 2.2, 10)
          this.addBuff(hero, 'spd', 1.75, 10)
          this.addBuff(hero, 'chargeDmg', 2.2, 10)
          hero.invT = Math.max(hero.invT, 3.5)
          if (canCharge(hero)) { hero.chargeT = 1.2; hero.charging = true }
        }
        break
      }
      case 'cataclysm': {
        for (const f of foes) {
          this.damage(lead, f, avgAtk * 3.5, 'lightning')
          if (f.alive) { f.stunT = Math.max(f.stunT, 2.0); f.recoilT = 0.55; this.knock(f, (this.rng() - 0.5) * 6, side === 0 ? -1 : 1, 9) }
        }
        break
      }
      case 'conquerorOrder':
        for (const u of allies) {
          this.addBuff(u, 'atk', 1.65, 11)
          this.addBuff(u, 'spd', 1.5, 11)
          this.addBuff(u, 'def', 0.6, 11)
          const amt = u.maxHp * 0.35
          u.hp = Math.min(u.maxHp, u.hp + amt)
          this.emit({ type: 'heal', u, amount: Math.round(amt) })
        }
        break
      case 'divineSanctuary': {
        for (const u of revivable) {
          this.respawn(u, 1.0)
          u.invT = Math.max(u.invT, 3.0)
          this.addBuff(u, 'regen', 1.03, 10)
        }
        for (const u of allies) {
          const amt = u.maxHp * 0.5
          u.hp = Math.min(u.maxHp, u.hp + amt)
          this.emit({ type: 'heal', u, amount: Math.round(amt) })
          u.invT = Math.max(u.invT, 3.0)
          this.addBuff(u, 'regen', 1.03, 10)
        }
        for (const f of foes) {
          this.addBuff(f, 'spd', 0.4, 6)
          f.charging = false; f.chargeT = 0
        }
        break
      }
      case 'meteorCharge':
        for (const u of allies) {
          this.addBuff(u, 'spd', 1.8, 9)
          this.addBuff(u, 'atk', 1.6, 9)
          this.addBuff(u, 'chargeDmg', 2.2, 9)
          u.invT = Math.max(u.invT, 1.8)
          if (canCharge(u)) { u.chargeT = 1.2; u.charging = true; this.emit({ type: 'chargeOn', u }) }
        }
        break
    }

    // Emit unified maneki-vfx Tactic Movie event for EVERY single one of the 48 tactics!
    const anchor = caster || lead || { x: 50, y: 65, face: side === 0 ? Math.PI : 0 }
    this.emit({
      type: 'tacticMovie',
      side,
      cardId,
      caster: anchor,
      x: anchor.x,
      y: anchor.y,
      face: anchor.face ?? (side === 0 ? Math.PI : 0),
      center: c,
      range,
      vfx: card.vfx || 'runePillar',
      color: card.color || '#f2b134',
      isSuper: card.tier === 'super' || card.tier === 'ultimate',
      allies: allies.map((u) => ({ x: u.x, y: u.y })),
      enemies: foes.map((u) => ({ x: u.x, y: u.y })),
    })
  }

  makeUnit(id, side, m, scale, slot, count) {
    const s = SPECIES[m.sp]
    const effType = memberType(m)
    const maxHp = Math.round(s.hp * (m.hpMul || 1) * scale)
    const lane = count <= 1 ? 50 : 18 + (64 * slot) / (count - 1)
    const evoKey = m.evoNode && m.evoNode !== 'root' ? m.evoNode : (m.evo || null)
    const u = {
      id, side, slot, sp: m.sp, evo: evoKey, stars: m.stars || 1, type: effType, member: m, boss: !!s.boss,
      maxHp, hp: maxHp, atk: s.atk * (m.atkMul || 1) * scale, baseSpd: s.spd * (m.spdMul || 1),
      r: s.r * (evoKey ? 1.08 : 1), range: s.range || 36, skill: m.skill || s.skill,
      traits: new Set(m.traits || []), passives: new Set(m.passives || []),
      x: lane, y: side === 0 ? FH - 12 : 12, vx: 0, vy: 0, tx: null, ty: null,
      face: side === 0 ? Math.PI : 0, moveAmt: 0, chargeT: 0, postChargeCd: 0, charging: false,
      atkCd: 0.5 + slot * 0.1, shootCd: 0.6, castleCd: 1, skillCd: 2, dodgeCd: 0, invT: 0, stunT: 0, slowT: 0, paraT: 0, dashT: 0, dashX: 0, dashY: 0,
      knockVx: 0, knockVy: 0, recoilT: 0,
      poisonT: 0, poisonDps: 0, poisonSrc: null, tauntT: 0, tauntBy: null, danceT: 0, danceKind: null, dancePulseT: 0,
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

  // Instant "ピタ止まり" halt (S key) — cancels movement & charge cleanly on the spot!
  stop(u) {
    if (!u.alive) return
    u.tx = null
    u.ty = null
    u.vx = 0
    u.vy = 0
    u.charging = false
    u.chargeT = 0
  }

  dodge(u) {
    if (!u.alive || u.dodgeCd > 0 || this.over) return false
    u.invT = DODGE_TIME
    u.dodgeCd = DODGE_CD
    u.stunT = 0
    u.slowT = 0
    u.paraT = 0
    u.postChargeCd = 0
    // "かわせ！" grants invincible burst speed AND allows one-sided unstoppable charging!
    this.addBuff(u, 'spd', 1.45, DODGE_TIME)
    let dx = u.vx, dy = u.vy
    let l = Math.hypot(dx, dy)
    if (l < 1) {
      const f = this.nearestFoe(u)
      if (f) { dx = f.x - u.x; dy = f.y - u.y; l = Math.hypot(dx, dy) || 1 }
      else { dx = 0; dy = u.side === 0 ? -1 : 1; l = 1 }
    }
    u.dashT = 0.24
    u.dashX = dx / l
    u.dashY = dy / l
    if (canCharge(u)) {
      u.chargeT = 0.95
      u.charging = true
      this.emit({ type: 'chargeOn', u })
    }
    // LoL-style Passive: shadowClone bursts shadow damage around origin on dodge!
    if (u.passives.has('shadowClone')) {
      for (const f of this.foesOf(u)) {
        if (Math.hypot(f.x - u.x, f.y - u.y) <= 14) this.damage(u, f, u.atk * 1.4, 'shadow')
      }
      this.emit({ type: 'tacticFx', fx: 'shadow', x: u.x, y: u.y, r: 12 })
    }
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
    // Finisher trait (siege id): +20% combat damage
    if (src && src.traits.has('siege')) a *= 1.2
    // Berserker lifesteal passive: up to +60% bonus damage as HP drops!
    if (src && (src.passives.has('lifesteal') || this.hasBuff(src, 'lifesteal'))) {
      const missing = 1 - src.hp / Math.max(1, src.maxHp)
      a *= 1 + missing * 0.6
    }
    // Authentic Taisen rule: charging cavalry takes reduced arrow damage
    if (kind === 'arrow' && tgt.charging) a *= 0.7
    a = Math.max(1, Math.round(a))
    tgt.hp -= a
    tgt.flash = 0.12
    if (src) {
      this.sides[src.side].dmg += a
      // Lifesteal healing!
      if (src.alive && (src.passives.has('lifesteal') || this.hasBuff(src, 'lifesteal'))) {
        const ls = this.hasBuff(src, 'lifesteal') ? 0.45 : 0.32
        const heal = Math.max(1, Math.round(a * ls))
        src.hp = Math.min(src.maxHp, src.hp + heal)
      }
      // Poison Touch passive!
      if (src.passives.has('poisonTouch') && kind !== 'spore') {
        tgt.poisonT = Math.max(tgt.poisonT, 6)
        tgt.poisonDps = Math.max(tgt.poisonDps, src.atk * 0.45)
        tgt.poisonSrc = src
      }
      // Morale Engine bonus morale on hit!
      if (src.passives.has('moraleEngine') && this.cdReady(src, 'mEng')) {
        this.setCd(src, 'mEng', 1.4)
        this.sides[src.side].morale = Math.min(MORALE_MAX, this.sides[src.side].morale + 0.35)
      }
    }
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
    const winSide = 1 - u.side
    const pts = u.boss ? 3 : 1
    this.sides[winSide].kills += pts
    this.sides[winSide].morale = Math.min(MORALE_MAX, this.sides[winSide].morale + 0.6)
    if (by) {
      by.kills++
      if (by.alive && by.traits.has('siege')) {
        const heal = Math.round(by.maxHp * 0.2)
        by.hp = Math.min(by.maxHp, by.hp + heal)
        this.sides[winSide].morale = Math.min(MORALE_MAX, this.sides[winSide].morale + 0.6)
        this.emit({ type: 'heal', u: by, amount: heal })
      }
      // LoL-style Passive: resetDash (Katarina/Darius reset on KO!)
      if (by.alive && by.passives.has('resetDash')) {
        by.dodgeCd = 0
        const heal = Math.round(by.maxHp * 0.35)
        by.hp = Math.min(by.maxHp, by.hp + heal)
        if (canCharge(by)) { by.chargeT = 1.0; by.charging = true }
        this.emit({ type: 'heal', u: by, amount: heal })
      }
    }
    this.emit({ type: 'ko', side: winSide, u, by, pts, kills: this.sides[winSide].kills })
    this.emit({ type: 'retreat', u })
    // Cold game: instant win/loss as soon as either side reaches 20 KOs!
    if (this.sides[winSide].kills >= COLD_GAME_KILLS) {
      this.finish(winSide, 'cold')
    }
  }

  respawn(u, hpFrac = 1) {
    u.alive = true
    u.hp = Math.round(u.maxHp * hpFrac)
    const cnt = Math.max(1, this.sideUnits(u.side).length)
    u.x = cnt <= 1 ? 50 : clamp(18 + (64 * u.slot) / (cnt - 1), 6, FW - 6)
    if (u.boss) u.x = 50
    u.y = u.side === 0 ? FH - 6 : 6
    u.vx = u.vy = 0
    u.tx = u.ty = null
    u.stunT = u.slowT = u.paraT = 0
    u.invT = Math.max(u.invT, 1)
    this.emit({ type: 'respawn', u })
  }

  inEnemyCastle(u) { return u.side === 0 ? u.y < CASTLE_DEPTH : u.y > FH - CASTLE_DEPTH }

  // ---------------------------------------------------------------- step
  step(dt, timerDt = dt) {
    if (this.over) return
    this.elapsed += dt
    if (!this.freezeTimer) this.time -= timerDt
    if (this.chargeComboT > 0) {
      this.chargeComboT -= dt
      if (this.chargeComboT <= 0) this.chargeCombo = 0
    }
    this.sides.forEach((s, si) => {
      const mBonus = this.units.some((u) => u.side === si && u.alive && u.passives.has('moraleEngine')) ? 1.35 : 1
      s.morale = Math.min(MORALE_MAX, s.morale + (dt / MORALE_PERIOD) * s.moraleRate * mBonus)
    })

    this.aiTimer -= dt
    if (this.aiTimer <= 0) { this.aiTimer = this.diff.think; this.think() }
    this.allyAiTimer -= dt
    if (this.allyAiTimer <= 0) { this.allyAiTimer = 0.32; this.thinkAllies() }

    const U = this.units
    // timers, movement intent
    for (const u of U) {
      if (!u.alive) {
        u.respawnT -= dt
        if (u.respawnT <= 0) this.respawn(u)
        continue
      }
      u.atkCd -= dt; u.shootCd -= dt; u.castleCd -= dt; u.skillCd -= dt; u.dodgeCd -= dt
      u.invT -= dt; u.stunT -= dt; u.slowT -= dt; u.paraT = Math.max(0, (u.paraT || 0) - dt); u.flash -= dt; u.lungeT -= dt; u.recoilT = Math.max(0, u.recoilT - dt)
      u.postChargeCd = Math.max(0, (u.postChargeCd || 0) - dt)
      if (u.passives.has('juggernaut')) u.stunT = 0
      // Stacking Poison DoT
      if (u.poisonT > 0) {
        u.poisonT -= dt
        if (this.cdReady(u, 'poisonTick')) {
          this.setCd(u, 'poisonTick', 0.85)
          this.damage(u.poisonSrc, u, u.poisonDps || 22, 'spore')
        }
      }
      // Channeling Dance (舞い: stationary caster radiates wide power every pulse!)
      if (u.danceT > 0) {
        u.danceT -= dt
        u.dancePulseT -= dt
        u.tx = u.ty = null
        if (u.dancePulseT <= 0) {
          u.dancePulseT = 1.15
          const danceR = CARDS[u.danceKind]?.range?.r || 78
          if (u.danceKind === 'warDance') {
            const hitAllies = []
            for (const a of U) {
              if (a.side === u.side && a.alive && a !== u && Math.hypot(a.x - u.x, a.y - u.y) <= danceR + a.r) {
                this.addBuff(a, 'atk', 1.55, 2.0); this.addBuff(a, 'spd', 1.35, 2.0)
                a.hp = Math.min(a.maxHp, a.hp + a.maxHp * 0.06)
                hitAllies.push({ x: a.x, y: a.y })
              }
            }
            this.emit({ type: 'tacticFx', fx: 'dance', kind: 'war', x: u.x, y: u.y, r: danceR, targets: hitAllies })
          } else if (u.danceKind === 'curseDance') {
            const hitFoes = []
            const dmg = u.atk * 1.45 * this.mul(u, 'atk')
            for (const f of U) {
              if (f.side !== u.side && f.alive && Math.hypot(f.x - u.x, f.y - u.y) <= danceR + f.r) {
                this.damage(u, f, dmg, 'spore')
                if (f.alive) {
                  this.addBuff(f, 'def', 1.25, 1.8)
                  f.slowT = Math.max(f.slowT, 0.7)
                }
                hitFoes.push({ x: f.x, y: f.y })
              }
            }
            this.emit({ type: 'tacticFx', fx: 'dance', kind: 'curse', x: u.x, y: u.y, r: danceR, targets: hitFoes })
          } else if (u.danceKind === 'reviveDance') {
            for (const a of U) {
              if (a.side !== u.side) continue
              if (!a.alive && a.respawnT > 0.4) a.respawnT = 0.4
              else if (a.alive && Math.hypot(a.x - u.x, a.y - u.y) <= danceR + a.r) { a.hp = Math.min(a.maxHp, a.hp + a.maxHp * 0.1); this.addBuff(a, 'atk', 1.35, 2.0) }
            }
            this.emit({ type: 'tacticFx', fx: 'dance', kind: 'revive', x: u.x, y: u.y, r: danceR })
          }
        }
      }
      // Frost Aura passive (Amumu/Anivia style continuous AoE chill & burn!)
      if (u.passives.has('frostAura') && this.cdReady(u, 'frost')) {
        this.setCd(u, 'frost', 0.8)
        for (const f of U) {
          if (f.side === u.side || !f.alive) continue
          if (Math.hypot(f.x - u.x, f.y - u.y) <= 11.5 + f.r) {
            f.slowT = Math.max(f.slowT, 1.1)
            this.damage(u, f, u.atk * 0.45, 'water')
          }
        }
      }
      // Taunt override (挑発: forces enemy to march straight toward taunter!)
      if (u.tauntT > 0) {
        u.tauntT -= dt
        if (u.tauntBy && u.tauntBy.alive) { u.tx = u.tauntBy.x; u.ty = u.tauntBy.y }
        else u.tauntT = 0
      }
      for (let i = u.buffs.length - 1; i >= 0; i--) { u.buffs[i].t -= dt; if (u.buffs[i].t <= 0) u.buffs.splice(i, 1) }
      if (u.aiDodgeAt && this.elapsed >= u.aiDodgeAt) { u.aiDodgeAt = 0; this.dodge(u) }
      // regeneration
      const regen = (u.traits.has('regen') ? 0.015 : 0) + (this.hasBuff(u, 'regen') ? 0.02 : 0)
      if (regen > 0 && u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * regen * dt)
      // Tactical Zones (陣略 & 毒霧 & 胞子)
      for (const z of this.zones) {
        const d = Math.hypot(u.x - z.x, u.y - z.y)
        if (d >= z.r + u.r * 0.5) continue
        if (z.kind === 'sacredZone') {
          if (z.side === u.side) {
            this.addBuff(u, 'atk', 1.45, 0.4)
            this.addBuff(u, 'def', 0.55, 0.4)
            u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.05 * dt)
          }
        } else if (z.side !== u.side) {
          if (z.kind === 'gravityField') {
            u.slowT = Math.max(u.slowT, 0.5)
            const dx = z.x - u.x, dy = z.y - u.y, l = Math.hypot(dx, dy) || 1
            if (l > 2) { u.x += (dx / l) * 9 * dt; u.y += (dy / l) * 9 * dt }
            if (this.cdReady(u, 'zone' + z.id)) { this.setCd(u, 'zone' + z.id, 1.0); this.damage(z.src, u, z.dps, 'spore') }
          } else if (z.kind === 'fireCamp') {
            if (this.cdReady(u, 'zone' + z.id)) { this.setCd(u, 'zone' + z.id, 0.8); this.damage(z.src, u, z.dps, 'fire') }
          } else if (z.kind === 'venom') {
            u.slowT = Math.max(u.slowT, 0.35)
            u.poisonT = Math.max(u.poisonT, 5)
            u.poisonDps = Math.max(u.poisonDps, z.dps)
            u.poisonSrc = z.src
            if (this.cdReady(u, 'zone' + z.id)) { this.setCd(u, 'zone' + z.id, 0.9); this.damage(z.src, u, z.dps, 'spore') }
          } else {
            u.slowT = Math.max(u.slowT, 0.3)
            if (this.cdReady(u, 'zone' + z.id)) { this.setCd(u, 'zone' + z.id, 1); this.damage(z.src, u, z.dps, 'spore') }
          }
        }
      }
      if (!u.alive) continue

      // engaged = touching an enemy (乱戦判定)
      u.engaged = false
      for (const v of U) {
        if (v.side === u.side || !v.alive) continue
        if (Math.hypot(v.x - u.x, v.y - u.y) < u.r + v.r + 0.75) { u.engaged = true; break }
      }

      // Authentic Taisen rule: stun, slow, or paralyze immediately cancels charge aura!
      // Melee (乱戦) prevents building charge and cancels aura if not resolving an incoming charge collision this tick.
      if (u.stunT > 0 || u.slowT > 0 || u.paraT > 0) {
        u.charging = false
        u.chargeT = 0
      }
      if (u.engaged && !u.charging) {
        u.chargeT = 0
      }

      let spd = u.baseSpd * this.mul(u, 'spd')
      if (u.charging) spd *= 1.18
      if (u.paraT > 0) spd *= 0.12 // Ultra-heavy 麻痺矢 paralysis (-88% speed!): enemy can NEVER reach the archer!
      else if (u.slowT > 0) spd *= 0.5
      if (u.engaged && u.type !== 'giant') spd *= 0.52
      let dvx = 0, dvy = 0
      if (u.stunT <= 0 && u.danceT <= 0 && u.tx !== null) {
        const dx = u.tx - u.x, dy = u.ty - u.y
        const d = Math.hypot(dx, dy)
        if (d < 0.7) { u.tx = u.ty = null }
        else {
          // Stop cleanly when reaching destination (allows "ピタ止まり" before enemy spears!)
          const s = d < 2.2 ? spd * Math.max(0.25, d / 2.2) : spd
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
      // Authentic Taisen charge build-up: ONLY while running cleanly OUTSIDE melee (unless invincible "かわせ！" one-sided dash!)
      if (canCharge(u)) {
        if (u.invT > 0 && u.moveAmt > 0.35) {
          // Invincible "かわせ！" allows fast one-sided charging right through enemies!
          u.chargeT = Math.min(1.5, u.chargeT + dt * 2.8)
          const was = u.charging
          u.charging = u.chargeT >= 0.42
          if (u.charging && !was) this.emit({ type: 'chargeOn', u })
        } else if (u.engaged) {
          if (!u.charging) u.chargeT = 0
        } else if (u.stunT <= 0 && u.slowT <= 0 && u.paraT <= 0 && u.postChargeCd <= 0 && u.moveAmt > 0.62) {
          u.chargeT = Math.min(1.5, u.chargeT + dt * 1.45)
          const was = u.charging
          u.charging = u.chargeT >= 0.52
          if (u.charging && !was) this.emit({ type: 'chargeOn', u })
        } else {
          u.chargeT = 0
          u.charging = false
        }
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
        // Charging cavalry passes smoothly through both allies (for 壁突!) and enemies until impact; dodging units phase through foes
        if (a.charging || b.charging || (foes && (a.invT > 0 || b.invT > 0))) continue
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

    // integrate (including smooth knockback impulse)
    const knockDrag = Math.exp(-dt * 8.5)
    for (const u of U) {
      if (!u.alive) continue
      u.x = clamp(u.x + (u.vx + u.knockVx) * dt, 3, FW - 3)
      u.y = clamp(u.y + (u.vy + u.knockVy) * dt, 2, FH - 2)
      u.knockVx *= knockDrag
      u.knockVy *= knockDrag
      if (Math.hypot(u.knockVx, u.knockVy) < 0.2) { u.knockVx = 0; u.knockVy = 0 }
    }

    // combat: First resolve Spear Intercepts & Pike Aura (迎撃・槍撃), THEN Cavalry Charges (突撃)
    // Authentic Taisen rule: active frontal Spear Aura intercepts charging cavalry BEFORE the cavalry's charge lands!
    for (const u of U) {
      if (!u.alive || u.stunT > 0) continue
      if (canPike(u) && this.pikeReady(u)) {
        const pm = this.mul(u, 'pike')
        for (const v of U) {
          if (v.side === u.side || !v.alive || v.invT > 0) continue
          if (!this.inPikeArc(u, v)) continue
          if (!this.cdReady(u, 'pk' + v.id)) continue
          if (v.charging && v.type !== 'giant') {
            // 迎撃!! Huge counter damage, shatters charge aura, heavy knockback & slow/stun!
            this.setCd(u, 'pk' + v.id, 1.4)
            const dealt = this.damage(u, v, u.atk * 3.4 * pm * this.mul(u, 'atk'), 'intercept')
            v.charging = false
            v.chargeT = 0
            v.postChargeCd = 1.0
            if (v.alive) {
              v.stunT = Math.max(v.stunT, 1.1)
              v.slowT = Math.max(v.slowT, 2.0)
              v.recoilT = 0.55
              this.knock(v, v.x - u.x, v.y - u.y, 7.5)
            }
            this.emit({ type: 'intercept', u, v, dmg: dealt })
          } else if (v.moveAmt > 0.25 || Math.hypot(v.x - u.x, v.y - u.y) > u.r + v.r + 0.6) {
            // 槍撃 / spear tip poke (+ gravitySpear passive pulls enemy inward & stuns!)
            this.setCd(u, 'pk' + v.id, 1.15)
            this.damage(u, v, u.atk * 0.85 * pm * this.mul(u, 'atk'), 'pike')
            if (v.alive) {
              v.slowT = Math.max(v.slowT, 0.45)
              if (u.passives.has('gravitySpear')) {
                this.knock(v, u.x - v.x, u.y - v.y, 4.5)
                v.stunT = Math.max(v.stunT, 0.55)
              }
            }
            this.emit({ type: 'pike', u, v })
          }
        }
      }
    }

    for (const u of U) {
      if (!u.alive || u.stunT > 0) continue
      const foes = []
      for (const v of U) {
        if (v.side === u.side || !v.alive) continue
        const d = Math.hypot(v.x - u.x, v.y - u.y)
        if (d < u.r + v.r + 0.9) foes.push(v)
      }
      // Authentic Taisen charge hit: resolves on first contact with active aura, then consumes aura!
      // Invincible ("かわせ！") OR pierceCharge passive/buff pierces straight through multiple enemies!
      if (u.charging && u.danceT <= 0) {
        const canPierce = u.invT > 0 || u.passives.has('pierceCharge') || this.hasBuff(u, 'pierceCharge')
        const targets = []
        for (const v of U) {
          if (v.side === u.side || !v.alive) continue
          const d = Math.hypot(v.x - u.x, v.y - u.y)
          if (d < u.r + v.r + 1.5) {
            if (!this.cdReady(u, 'ch' + v.id)) continue
            if (u.invT <= 0 && canPike(v) && this.pikeReady(v) && this.inPikeArc(v, u) && u.type !== 'giant') continue
            targets.push(v)
            if (!canPierce) break
          }
        }
        if (targets.length) {
          if (!canPierce) {
            u.charging = false
            u.chargeT = 0
            u.postChargeCd = 0.6
          }
          for (const v of targets) {
            this.setCd(u, 'ch' + v.id, canPierce ? 0.85 : 1.2)
            const dmg = u.atk * 2.5 * this.mul(u, 'chargeDmg') * this.mul(u, 'atk')
            const dealt = this.damage(u, v, dmg, 'charge')
            const dodged = dealt === 0 && v.invT > 0
            if (!dodged) {
              const cvx = Math.hypot(u.vx, u.vy) > 1 ? u.vx : Math.sin(u.face) * u.baseSpd
              const cvy = Math.hypot(u.vx, u.vy) > 1 ? u.vy : Math.cos(u.face) * u.baseSpd
              if (v.alive && v.invT <= 0) {
                this.knock(v, cvx, cvy, 9.5)
                v.flash = 0.28
                v.recoilT = 0.52
                if (v.type !== 'giant') v.stunT = Math.max(v.stunT, 0.65)
              }
              if (u.side === 0) {
                this.chargeCombo += 1
                this.chargeComboT = 4.5
              }
              this.emit({ type: 'chargeHit', u, v, vx: cvx, vy: cvy, dmg: dealt, lethal: !v.alive, combo: u.side === 0 ? this.chargeCombo : 0 })
            }
          }
          if (u.passives.has('shadowClone')) {
            for (const f of this.foesOf(u)) if (Math.hypot(f.x - u.x, f.y - u.y) <= 13) this.damage(u, f, u.atk * 1.1, 'shadow')
          }
        } else if (u.engaged && !canPierce) {
          u.charging = false
          u.chargeT = 0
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
      // melee (+ juggernaut splash slam!)
      if (foes.length && u.atkCd <= 0 && u.danceT <= 0) {
        let t = foes[0]
        for (const v of foes) if (v.hp < t.hp) t = v
        const m = u.type === 'archer' ? 0.5 : 1
        u.atkCd = u.type === 'giant' ? 1.35 : 1.0
        u.lungeT = 0.25
        u.face = Math.atan2(t.x - u.x, t.y - u.y)
        this.damage(u, t, u.atk * m * this.mul(u, 'atk'), 'melee')
        if (u.passives.has('juggernaut')) {
          for (const v of foes) if (v !== t && v.alive) { this.damage(u, v, u.atk * 0.65, 'trample'); this.knock(v, v.x - u.x, v.y - u.y, 3.5) }
        }
        this.emit({ type: 'melee', u, v: t })
      }
      // shoot (with 麻痺矢 paralyzeArrows, 遠弓 longBow, and 貫通連射 pierceArrows!)
      if (canShoot(u) && !foes.length && u.moveAmt < 0.2 && u.shootCd <= 0 && u.danceT <= 0) {
        const hasLong = u.passives.has('longBow') || this.hasBuff(u, 'longBow')
        const hasPierce = u.passives.has('pierceArrows') || this.hasBuff(u, 'pierceBow')
        const hasParalyze = u.passives.has('paralyzeArrows') || this.hasBuff(u, 'paralyze')
        const range = (u.type === 'archer' ? u.range : 36) * (hasLong ? 1.75 : 1)
        const targets = hasPierce
          ? this.foesOf(u).filter((f) => Math.hypot(f.x - u.x, f.y - u.y) <= range + f.r).sort((a, b) => Math.hypot(a.x - u.x, a.y - u.y) - Math.hypot(b.x - u.x, b.y - u.y)).slice(0, 3)
          : [this.nearestFoe(u, range)].filter(Boolean)
        if (targets.length) {
          u.shootCd = (u.type === 'archer' ? 1.45 : 1.9) * (hasPierce ? 0.68 : 1)
          u.face = Math.atan2(targets[0].x - u.x, targets[0].y - u.y)
          for (const t of targets) {
            const dist = Math.hypot(t.x - u.x, t.y - u.y)
            const sniperMul = hasLong ? 1 + Math.min(0.8, dist / 60) : 1
            const dmgVal = u.atk * (u.type === 'archer' ? 1 : 0.65) * sniperMul * this.mul(u, 'atk')
            // Visual arrow rain count scales strictly proportionally with estimated damage dealt to target!
            let estDmg = dmgVal * this.mul(t, 'def') * (t.charging ? 0.7 : 1)
            if (u.traits.has('siege')) estDmg *= 1.2
            if (u.passives.has('lifesteal') || this.hasBuff(u, 'lifesteal')) estDmg *= 1 + (1 - u.hp / Math.max(1, u.maxHp)) * 0.6
            const volley = clamp(Math.round(estDmg / 16), 1, 14)
            const p = {
              id: this.nextId++, side: u.side, src: u, tgt: t, x: u.x, y: u.y, sx: u.x, sy: u.y, t: 0,
              dmg: dmgVal, estDmg, volley, longBow: hasLong, pierce: hasPierce,
              kind: hasParalyze ? 'orb' : (u.sp === 'shroom' ? 'orb' : 'arrow'),
              paralyze: hasParalyze,
            }
            p.dur = Math.max(0.24, dist / 74)
            this.projectiles.push(p)
            this.emit({ type: 'shoot', u, p })
          }
        }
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
        if (p.tgt.alive) {
          const wasCharging = p.tgt.charging
          this.damage(p.src, p.tgt, p.dmg, 'arrow')
          if (p.tgt.alive && p.tgt.invT <= 0) {
            const adx = ex - p.sx, ady = ey - p.sy
            if (p.paralyze) {
              // Authentic heavy 麻痺矢: destroys charge, strong knockback, -84% paralysis slow -> impossible to reach archer!
              p.tgt.paraT = Math.max(p.tgt.paraT || 0, 3.4)
              p.tgt.slowT = Math.max(p.tgt.slowT, 3.4)
              p.tgt.stunT = Math.max(p.tgt.stunT, 0.28)
              p.tgt.charging = false
              p.tgt.chargeT = 0
              p.tgt.postChargeCd = 1.8
              this.knock(p.tgt, adx, ady, 6.2)
            } else if (!wasCharging) {
              // Standard arrow: knocks back & slows non-charging foes (must Charge to close in fast!)
              this.knock(p.tgt, adx, ady, 4.4)
              p.tgt.slowT = Math.max(p.tgt.slowT, 0.65)
            }
          }
        }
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

    // end: timed KO-count battle (most enemies defeated within the time limit wins!)
    const [p, e] = this.sides
    if (this.time <= 0) {
      this.time = 0
      if (p.kills > e.kills) this.finish(0, 'kills')
      else if (e.kills > p.kills) this.finish(1, 'kills')
      else this.finish(p.dmg >= e.dmg ? 0 : 1, 'tie')
    }
  }

  // Authentic Taisen spear aura: active ONLY when NOT in melee (乱戦) and not stunned!
  pikeReady(u) {
    return u.alive && !u.engaged && u.stunT <= 0 && !u.charging && u.dashT <= 0
  }

  pikeReach(u) {
    return u.r + 6.5 * this.mul(u, 'pike')
  }

  // Frontal cone check (±58° in front of spear's facing direction)
  inPikeArc(spear, target) {
    const dx = target.x - spear.x, dy = target.y - spear.y
    const d = Math.hypot(dx, dy)
    if (d > this.pikeReach(spear) + target.r) return false
    const ang = Math.atan2(dx, dy)
    let diff = ang - spear.face
    while (diff > Math.PI) diff -= Math.PI * 2
    while (diff < -Math.PI) diff += Math.PI * 2
    return Math.abs(diff) <= 1.02
  }

  knock(v, dx, dy, dist) {
    if (v.passives && v.passives.has('juggernaut')) return
    const l = Math.hypot(dx, dy) || 1
    const nx = dx / l, ny = dy / l
    // Immediate small shove + smooth high-velocity skid for juicy hit reaction
    v.x = clamp(v.x + nx * dist * 0.28, 3, FW - 3)
    v.y = clamp(v.y + ny * dist * 0.28, 2, FH - 2)
    const speed = dist * 7.5 * (v.type === 'giant' ? 0.5 : 1)
    v.knockVx += nx * speed
    v.knockVy += ny * speed
  }

  finish(winner, reason) {
    if (this.over) return
    this.over = true
    this.winner = winner
    this.reason = reason
    this.emit({ type: 'end', winner, reason })
  }

  // Smart archer AI: stand firm & shoot whenever enemy is comfortably in range (even after 遠弓!); only kite if an enemy gets dangerously close!
  thinkArcher(u, foes) {
    const hasLong = u.passives.has('longBow') || this.hasBuff(u, 'longBow')
    const effRange = (u.range || 45) * (hasLong ? 1.75 : 1)
    const homeY = u.side === 0 ? FH - 12 : 12
    const idleY = u.side === 0 ? FH * 0.72 : FH * 0.28
    const f = this.nearestFoe(u)
    if (!f) {
      this.command(u, clamp(u.x, 16, FW - 16), idleY)
      return
    }
    const d = Math.hypot(f.x - u.x, f.y - u.y)
    const cavThreat = f.charging || f.type === 'cav'
    // Fixed close-danger radius (does NOT jump when 遠弓 activates, so archer immediately stands & snipes!)
    const dangerDist = cavThreat ? 22 : 16
    const retreatTargetDist = dangerDist + 10

    if (d < dangerDist) {
      // Enemy is actually getting dangerously close -> kite smoothly away from nearby threats
      let rx = 0, ry = 0
      for (const v of foes) {
        const dx = u.x - v.x, dy = u.y - v.y
        const dv = Math.hypot(dx, dy) || 0.1
        if (dv < dangerDist + 10) {
          const w = 1 / Math.max(4, dv)
          rx += (dx / dv) * w
          ry += (dy / dv) * w
        }
      }
      ry += (u.side === 0 ? 0.2 : -0.2) * (Math.hypot(rx, ry) || 1)
      const rl = Math.hypot(rx, ry) || 1
      rx /= rl; ry /= rl
      const stepDist = Math.max(10, retreatTargetDist - d + 4)
      let tx = u.x + rx * stepDist
      let ty = u.y + ry * stepDist
      const nearBack = u.side === 0 ? (u.y > FH - 16 && ry > 0.35) : (u.y < 16 && ry < -0.35)
      if (nearBack) {
        const openRight = FW - 10 - u.x
        const openLeft = u.x - 10
        let sideDir = Math.abs(rx) > 0.2 ? Math.sign(rx) : (openRight >= openLeft ? 1 : -1)
        if ((sideDir > 0 && openRight < 16) || (sideDir < 0 && openLeft < 16)) sideDir = -sideDir
        tx = clamp(u.x + sideDir * 22, 10, FW - 10)
        ty = homeY
      }
      this.command(u, clamp(tx, 8, FW - 8), clamp(ty, 10, FH - 10))
    } else if (d <= effRange * 0.96) {
      // Enemy is safely inside shooting range -> DO NOT back up, stop cleanly and rain arrows!
      u.tx = u.ty = null
    } else {
      // Enemy is out of range -> advance ONLY to near-max range (never walk unnecessarily close)
      const l = d || 1
      const approachDist = effRange * 0.88
      const tx = f.x - ((f.x - u.x) / l) * approachDist
      const ty = f.y - ((f.y - u.y) / l) * approachDist
      this.command(u, clamp(tx, 8, FW - 8), clamp(ty, 10, FH - 10))
    }
  }

  // ---------------------------------------------------------------- ally AUTO AI (controls all non-manual player units!)
  thinkAllies() {
    const rng = this.rng
    const foes = this.units.filter((u) => u.side === 1 && u.alive)
    const autos = this.units.filter((u) => this.isAuto(u) && u.alive)
    for (const a of autos) {
      if (a.stunT > 0) continue
      // Auto-dodge enemy telegraphs!
      if (a.dodgeCd <= 0) {
        const danger = this.telegraphs.find((tg) => tg.side === 1 && tg.t < 0.45 && Math.hypot(a.x - tg.x, a.y - tg.y) < tg.r + a.r + 1.5)
        if (danger) { this.dodge(a); continue }
      }
      const f = this.nearestFoe(a)
      const d = f ? Math.hypot(f.x - a.x, f.y - a.y) : 999
      if (canShoot(a) && a.type === 'archer') {
        this.thinkArcher(a, foes)
      } else if (canCharge(a) && a.type === 'cav') {
        if (a.engaged || a.postChargeCd > 0) {
          this.command(a, clamp(a.x + (rng() - 0.5) * 26, 10, FW - 10), Math.min(FH - 12, a.y + 22))
        } else {
          let tgt = null, best = 1e9
          for (const v of foes) {
            const dv = Math.hypot(v.x - a.x, v.y - a.y)
            const dangerSpear = canPike(v) && this.pikeReady(v) && this.inPikeArc(v, a)
            const score = dv - (v.type === 'archer' ? 28 : 0) + (dangerSpear ? 45 : 0)
            if (score < best) { best = score; tgt = v }
          }
          if (tgt) {
            const dx = tgt.x - a.x, dy = tgt.y - a.y, l = Math.hypot(dx, dy) || 1
            this.command(a, tgt.x + (dx / l) * 10, tgt.y + (dy / l) * 10)
          } else {
            this.command(a, 50, FH * 0.45)
          }
        }
      } else if (canPike(a) && a.type === 'spear') {
        const cav = foes.find((v) => (v.type === 'cav' || v.charging) && Math.hypot(v.x - a.x, v.y - a.y) < 42)
        if (cav) {
          const dc = Math.hypot(cav.x - a.x, cav.y - a.y)
          if (dc > 10) this.command(a, (cav.x + a.x) * 0.5, (cav.y + a.y) * 0.5)
          else { a.tx = a.ty = null; a.face = Math.atan2(cav.x - a.x, cav.y - a.y) }
        } else if (f) {
          this.command(a, f.x, f.y)
        } else {
          this.command(a, 50 + (a.slot - 2) * 14, FH * 0.45)
        }
      } else {
        if (f) this.command(a, f.x, f.y)
        else this.command(a, 50, FH * 0.45)
      }
    }
  }

  // ---------------------------------------------------------------- enemy AI
  think() {
    const rng = this.rng
    const me = this.sides[1]
    const foes = this.units.filter((u) => u.side === 0 && u.alive)
    const mine = this.units.filter((u) => u.side === 1 && u.alive)

    for (const e of mine) {
      if (e.stunT > 0) continue
      const f = this.nearestFoe(e)
      const d = f ? Math.hypot(f.x - e.x, f.y - e.y) : 999
      const laneX = e.x
      if (canShoot(e) && e.type === 'archer') {
        this.thinkArcher(e, foes)
      } else if (canCharge(e) && e.type === 'cav') {
        let tgt = null, best = 1e9
        for (const v of foes) {
          const dv = Math.hypot(v.x - e.x, v.y - e.y)
          const score = dv - (v.type === 'archer' ? 30 : 0) + (canPike(v) && this.pikeReady(v) ? 35 : 0) + v.hp / v.maxHp * 10
          if (score < best) { best = score; tgt = v }
        }
        if ((e.engaged || e.postChargeCd > 0) && rng() < 0.72) {
          this.command(e, clamp(e.x + (rng() - 0.5) * 30, 10, FW - 10), Math.max(12, e.y - 24))
        } else if (tgt) {
          const dx = tgt.x - e.x, dy = tgt.y - e.y, l = Math.hypot(dx, dy) || 1
          this.command(e, tgt.x + (dx / l) * 12, tgt.y + (dy / l) * 12)
        } else this.command(e, 50, FH * 0.5)
      } else if (canPike(e) && e.type === 'spear') {
        const cav = foes.find((v) => v.type === 'cav' || v.charging)
        if (cav && Math.hypot(cav.x - e.x, cav.y - e.y) < 45) {
          if (Math.hypot(cav.x - e.x, cav.y - e.y) > 14) this.command(e, (cav.x + e.x) / 2, (cav.y + e.y) / 2)
          else { e.tx = e.ty = null; e.face = Math.atan2(cav.x - e.x, cav.y - e.y) }
        } else if (f) this.command(e, f.x, f.y)
        else this.command(e, laneX, FH * 0.5)
      } else {
        if (f) this.command(e, f.x, f.y)
        else this.command(e, 50, FH * 0.5)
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
