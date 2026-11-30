// Game data: species, skills, tactics, traits, stages and rewards. Text lives in i18n.js (keys only here).

export const TYPES = ['inf', 'spear', 'cav', 'archer', 'giant']

// hp / atk are base values; spd in field units per second; r = body radius on the field
export const SPECIES = {
  mole:     { type: 'inf',    hp: 520,  atk: 34, spd: 9.0,  r: 2.3, skill: 'guts',    tier: 0, voice: 1.0 },
  chick:    { type: 'archer', hp: 360,  atk: 28, spd: 9.0,  r: 2.0, skill: 'feather', tier: 0, voice: 1.5, range: 30 },
  hedgehog: { type: 'spear',  hp: 470,  atk: 30, spd: 8.5,  r: 2.2, skill: 'needles', tier: 0, voice: 1.25 },
  fox:      { type: 'cav',    hp: 560,  atk: 42, spd: 15.5, r: 2.5, skill: 'gale',    tier: 1, voice: 1.15 },
  bluebird: { type: 'archer', hp: 500,  atk: 40, spd: 10,   r: 2.3, skill: 'feather', tier: 1, voice: 1.35, range: 34 },
  sprout:   { type: 'inf',    hp: 600,  atk: 30, spd: 9.5,  r: 2.3, skill: 'heal',    tier: 1, voice: 1.4 },
  bunny:    { type: 'spear',  hp: 600,  atk: 44, spd: 10.5, r: 2.3, skill: 'needles', tier: 1, voice: 1.3 },
  boar:     { type: 'cav',    hp: 660,  atk: 46, spd: 14,   r: 2.7, skill: 'gale',    tier: 1, voice: 0.8 },
  shroom:   { type: 'archer', hp: 470,  atk: 44, spd: 9,    r: 2.2, skill: 'spore',   tier: 1, voice: 1.2, range: 28 },
  mammoth:  { type: 'giant',  hp: 1350, atk: 60, spd: 6.8,  r: 3.6, skill: 'quake',   tier: 2, voice: 0.6 },
  golem:    { type: 'giant',  hp: 1600, atk: 64, spd: 5.8,  r: 3.7, skill: 'quake',   tier: 2, voice: 0.5 },
  bear:     { type: 'giant',  hp: 4600, atk: 92, spd: 6.4,  r: 5.0, skill: 'roar',    tier: 9, voice: 0.45, boss: true },
}

export const RECRUITABLE = ['mole', 'chick', 'hedgehog', 'fox', 'bluebird', 'sprout', 'bunny', 'boar', 'shroom', 'mammoth', 'golem']

// kind: self (buff the user), aoe (telegraphed area), team (allies around)
export const SKILLS = {
  guts:    { cost: 3, icon: 'fist',   color: '#f2a23a' },
  needles: { cost: 4, icon: 'spear',  color: '#c9853a' },
  feather: { cost: 5, icon: 'arrow',  color: '#5aa7f0' },
  gale:    { cost: 4, icon: 'swirl',  color: '#38c6d9' },
  quake:   { cost: 6, icon: 'rock',   color: '#b98a5a' },
  heal:    { cost: 5, icon: 'leaf',   color: '#59c46b' },
  spore:   { cost: 5, icon: 'spore',  color: '#b46fd6' },
  roar:    { cost: 7, icon: 'roar',   color: '#e0504a' },
}
export const LEARNABLE_SKILLS = ['guts', 'needles', 'feather', 'gale', 'quake', 'heal', 'spore']

export const TACTICS = {
  advance:  { cost: 5, icon: 'flag',   color: '#f2b134' },
  ironwall: { cost: 5, icon: 'shield', color: '#5aa7f0' },
  breeze:   { cost: 6, icon: 'leaf',   color: '#59c46b' },
  siege:    { cost: 5, icon: 'castle', color: '#e07b39' },
  rally:    { cost: 4, icon: 'heart',  color: '#e85d8a' },
}

// attack methods that can be learned
export const TRAITS = {
  shoot:   { icon: 'arrow',  notFor: ['archer'] },
  charge:  { icon: 'swirl',  notFor: ['cav'] },
  pike:    { icon: 'spear',  notFor: ['spear'] },
  trample: { icon: 'rock',   notFor: ['giant'] },
  thorns:  { icon: 'spike',  notFor: [] },
  regen:   { icon: 'heart',  notFor: [] },
  siege:   { icon: 'castle', notFor: [] },
}

export const BIOMES = ['meadow', 'forest', 'autumn', 'grove']
export const STAGE_COUNT = 10

export function biomeOf(stage) {
  if (stage >= 10) return 'grove'
  if (stage >= 7) return 'autumn'
  if (stage >= 4) return 'forest'
  return 'meadow'
}

// enemy line-ups per stage; scale = stat multiplier
export function stageEnemies(stage, rng) {
  const pick = (arr) => arr[Math.floor(rng() * arr.length)]
  const commons = ['mole', 'chick', 'hedgehog']
  const mids = ['boar', 'bunny', 'shroom', 'fox', 'bluebird', 'sprout']
  let list, scale
  switch (stage) {
    case 1: list = ['mole', 'chick', 'hedgehog']; scale = 0.72; break
    case 2: list = ['mole', 'hedgehog', 'boar']; scale = 0.78; break
    case 3: list = [pick(commons), 'chick', 'boar', 'bunny']; scale = 0.84; break
    case 4: list = ['bunny', 'shroom', 'boar', pick(commons)]; scale = 0.92; break
    case 5: list = ['golem', 'bunny', 'shroom', 'boar']; scale = 0.98; break
    case 6: list = ['boar', 'bunny', 'shroom', pick(mids), pick(commons)]; scale = 1.04; break
    case 7: list = ['fox', 'bunny', 'bluebird', 'sprout', pick(mids)]; scale = 1.12; break
    case 8: list = ['mammoth', 'boar', 'bunny', 'shroom', pick(mids)]; scale = 1.2; break
    case 9: list = ['golem', 'fox', 'bunny', 'bluebird', 'sprout']; scale = 1.28; break
    default: list = ['bear', 'boar', 'bunny', 'shroom', 'bluebird']; scale = 1.32; break
  }
  return { list, scale }
}

export function enemyDifficulty(stage) {
  return {
    think: Math.max(0.25, 0.55 - stage * 0.03),     // seconds between AI decisions
    dodge: Math.min(0.55, 0.05 + stage * 0.055),    // chance to dodge a telegraphed skill
    skill: stage <= 1 ? 0.15 : Math.min(0.8, 0.25 + stage * 0.06), // chance per think to use an affordable skill
    morale: stage <= 2 ? 0.8 : Math.min(1.1, 0.85 + stage * 0.03),
    tactic: stage >= 3,
    tactics: stage >= 8 ? ['advance', 'ironwall', 'siege'] : stage >= 5 ? ['advance', 'ironwall'] : ['advance'],
  }
}

let uidCounter = 1
export function newMember(sp, extra = {}) {
  return { uid: uidCounter++, sp, hpMul: 1, atkMul: 1, spdMul: 1, skill: SPECIES[sp].skill, traits: [], level: 1, ...extra }
}

export function startingTeam() {
  return [newMember('mole'), newMember('chick'), newMember('hedgehog')]
}

export function canUseTrait(member, trait) {
  const t = SPECIES[member.sp].type
  return !TRAITS[trait].notFor.includes(t) && !member.traits.includes(trait)
}

// Rewards: 3 distinct options. Each is { kind, ... } and applied by applyReward.
export function rollRewards(run, rng) {
  const pick = (arr) => arr[Math.floor(rng() * arr.length)]
  const team = run.team
  const options = []
  const used = new Set()
  const tryAdd = (o) => {
    const key = o.kind + ':' + (o.sp || o.skill || o.trait || o.stat || o.tactic || o.what || '') + ':' + (o.uid || '')
    if (used.has(key)) return false
    if (options.some((x) => x.kind === o.kind && x.kind !== 'stat')) return false
    used.add(key)
    options.push(o)
    return true
  }
  const maxTier = run.stage >= 6 ? 2 : run.stage >= 2 ? 1 : 1
  const pool = []
  if (team.length < 5) {
    pool.push('recruit', 'recruit', 'recruit')
    if (team.length < 4) pool.push('recruit', 'recruit')
  }
  pool.push('skill', 'skill', 'trait', 'trait', 'stat', 'stat', 'stat', 'tactic', 'morale')
  let guard = 0
  while (options.length < 3 && guard++ < 200) {
    const kind = pick(pool)
    const m = pick(team)
    if (kind === 'recruit') {
      const choices = RECRUITABLE.filter((s) => SPECIES[s].tier <= maxTier && SPECIES[s].tier >= (run.stage >= 4 ? 1 : 0))
      tryAdd({ kind, sp: pick(choices) })
    } else if (kind === 'skill') {
      const sk = pick(LEARNABLE_SKILLS.filter((s) => s !== m.skill))
      tryAdd({ kind, uid: m.uid, skill: sk })
    } else if (kind === 'trait') {
      const avail = Object.keys(TRAITS).filter((t) => canUseTrait(m, t))
      if (avail.length) tryAdd({ kind, uid: m.uid, trait: pick(avail) })
    } else if (kind === 'stat') {
      const stat = pick(['hp', 'atk', 'spd', 'allhp', 'allatk'])
      if (stat.startsWith('all')) tryAdd({ kind, stat })
      else tryAdd({ kind, uid: m.uid, stat })
    } else if (kind === 'tactic') {
      const t = pick(Object.keys(TACTICS).filter((x) => x !== run.tactic))
      tryAdd({ kind, tactic: t })
    } else if (kind === 'morale') {
      tryAdd({ kind, what: pick(['start', 'rate']) })
    }
  }
  return options
}

export const STAT_GAIN = { hp: 0.3, atk: 0.25, spd: 0.15, allhp: 0.12, allatk: 0.1 }

export function applyReward(run, o) {
  const m = o.uid ? run.team.find((x) => x.uid === o.uid) : null
  switch (o.kind) {
    case 'recruit': {
      // newcomers join at the team's average level so they are useful right away
      const lvl = Math.max(1, Math.round(run.team.reduce((a, b) => a + b.level, 0) / run.team.length))
      const g = 1 + (lvl - 1) * 0.06
      run.team.push(newMember(o.sp, { level: lvl, hpMul: g, atkMul: g }))
      break
    }
    case 'skill': m.skill = o.skill; break
    case 'trait': m.traits.push(o.trait); break
    case 'stat':
      if (o.stat === 'hp') m.hpMul += STAT_GAIN.hp
      else if (o.stat === 'atk') m.atkMul += STAT_GAIN.atk
      else if (o.stat === 'spd') m.spdMul += STAT_GAIN.spd
      else if (o.stat === 'allhp') run.team.forEach((x) => (x.hpMul += STAT_GAIN.allhp))
      else if (o.stat === 'allatk') run.team.forEach((x) => (x.atkMul += STAT_GAIN.allatk))
      break
    case 'tactic': run.tactic = o.tactic; break
    case 'morale':
      if (o.what === 'start') run.moraleStart += 2
      else run.moraleRate += 0.15
      break
  }
}

// After every win the whole team levels up a little.
export function levelUpTeam(run) {
  run.team.forEach((m) => {
    m.level += 1
    m.hpMul += 0.06
    m.atkMul += 0.06
  })
}

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function setUidBase(n) { uidCounter = Math.max(uidCounter, n + 1) }
