// Game data: species, skills, tactics, traits, stages and rewards. Text lives in i18n.js (keys only here).

export const TYPES = ['inf', 'spear', 'cav', 'archer', 'giant']

// hp / atk are base values; spd in field units per second; r = body radius on the field
export const SPECIES = {
  mole:     { type: 'inf',    hp: 520,  atk: 34, spd: 9.0,  r: 2.3, skill: 'guts',    tier: 0, voice: 1.0 },
  chick:    { type: 'archer', hp: 360,  atk: 28, spd: 9.0,  r: 2.0, skill: 'feather', tier: 0, voice: 1.5, range: 45 },
  hedgehog: { type: 'spear',  hp: 470,  atk: 30, spd: 8.5,  r: 2.2, skill: 'needles', tier: 0, voice: 1.25 },
  fox:      { type: 'cav',    hp: 560,  atk: 42, spd: 15.5, r: 2.5, skill: 'gale',    tier: 1, voice: 1.15 },
  bluebird: { type: 'archer', hp: 500,  atk: 40, spd: 10,   r: 2.3, skill: 'feather', tier: 1, voice: 1.35, range: 51 },
  sprout:   { type: 'inf',    hp: 600,  atk: 30, spd: 9.5,  r: 2.3, skill: 'heal',    tier: 1, voice: 1.4 },
  bunny:    { type: 'spear',  hp: 600,  atk: 44, spd: 10.5, r: 2.3, skill: 'needles', tier: 1, voice: 1.3 },
  boar:     { type: 'cav',    hp: 660,  atk: 46, spd: 14,   r: 2.7, skill: 'gale',    tier: 1, voice: 0.8 },
  shroom:   { type: 'archer', hp: 470,  atk: 44, spd: 9,    r: 2.2, skill: 'spore',   tier: 1, voice: 1.2, range: 42 },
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

// LoL-inspired build-defining Champion Passives unlocked by evolution branches!
export const PASSIVES = {
  resetDash:      { icon: 'swirl',  color: '#22eeff' }, // On KO: resets かわせ！ CD, heals 35% HP & ignites charge!
  pierceCharge:   { icon: 'flag',   color: '#38c6ff' }, // Charges PIERCE straight through multiple enemies!
  shadowClone:    { icon: 'bolt',   color: '#9b59ff' }, // Dodge/Charge spawns explosive shadow clone AoE!
  lifesteal:      { icon: 'heart',  color: '#e03e52' }, // 35% lifesteal + huge berserk ATK/SPD boost at low HP!
  paralyzeArrows: { icon: 'bolt',   color: '#38d9f5' }, // Arrows slow -55% & shatter enemy charge auras!
  pierceArrows:   { icon: 'arrow',  color: '#ff9a2e' }, // Fires rapid 3-way fan / piercing arrow volleys!
  longBow:        { icon: 'arrow',  color: '#5aa7f0' }, // +75% sniper range & up to +80% long-distance bonus DMG!
  gravitySpear:   { icon: 'chain',  color: '#b466ff' }, // Spear pokes & intercepts PULL enemies inward + stun!
  frostAura:      { icon: 'wave',   color: '#4ef0ff' }, // Continuous freezing AoE aura slowing & burning nearby foes!
  poisonTouch:    { icon: 'spore',  color: '#6ad94a' }, // All hits inflict stacking poison DoT melting tanks!
  moraleEngine:   { icon: 'crown',  color: '#f2c938' }, // +35% Morale regen + bonus morale on hit!
  juggernaut:     { icon: 'rock',   color: '#e07b39' }, // Immune to stun/knockback; heavy AoE slam on melee!
}

export const MAX_TEAM = 3

// Card-game style tactics deck (48 distinct cards with authentic Sangokushi Taisen Effect Ranges + Owner Rules!):
// generic: true => caster is the currently operated manual unit; otherwise owned by the specific character who learned it!
// range shapes:
//   'self'        (小さな● around caster — solo buffs)
//   'centerRect'  (自分中心の横長四角 — team orders)
//   'circle'/'wide' (自分中心の大きな● — team orders / dances)
//   'frontCircle' (自分より前方の● — damage / debuff / zones)
//   'frontRect'   (自分より前方の四角 — damage / debuff / arrow barrages)
//   'frontCone'   (自分より前方の扇 — fire / tidal wave / lance)
export const CARDS = {
  // --- Generic Tactics (操作キャラが使用！ 単体強化は自分だけの小さな●、号令は横長四角／大きな〇) ---
  accel:       { cost: 3, tier: 'basic', generic: true, icon: 'swirl',  color: '#38c6d9', fx: 'speed',    vfx: 'toonSlash',      movie: 'shadowCrossSlash',  dur: 7,  range: { shape: 'self',       r: 9,  who: 'self' } },
  guard:       { cost: 3, tier: 'basic', generic: true, icon: 'shield', color: '#5aa7f0', fx: 'shield',   vfx: 'iceShards',      movie: 'ironFortress',      dur: 8,  range: { shape: 'self',       r: 9,  who: 'self' } },
  might:       { cost: 3, tier: 'basic', generic: true, icon: 'fist',   color: '#f2993a', fx: 'buff',     vfx: 'runePillar',     movie: 'soloGroundSplit',   dur: 8,  range: { shape: 'self',       r: 9,  who: 'self' } },
  mend:        { cost: 4, tier: 'basic', generic: true, icon: 'leaf',   color: '#59c46b', fx: 'heal',     vfx: 'holyBloom',      movie: 'heavenlyTree',      dur: 0,  range: { shape: 'self',       r: 9,  who: 'self' } },
  chargeOrder: { cost: 4, tier: 'basic', generic: true, icon: 'flag',   color: '#f2b134', fx: 'speed',    vfx: 'spiritBlades',   movie: 'bladePhalanx',      dur: 7,  range: { shape: 'centerRect', w: 54, h: 24, who: 'ally' } },
  grandOrder:  { cost: 7, tier: 'super', generic: true, icon: 'crown',  color: '#e85d8a', fx: 'ultimate', vfx: 'runePillar',     movie: 'teamRally',         dur: 10, range: { shape: 'circle',     r: 42, who: 'ally' } },

  // --- 刹那 (Cost 2 ultra-short solo explosive burst -> 小さな●) ---
  setsunaPower: { cost: 2, tier: 'unit', icon: 'fist',  color: '#ff622e', fx: 'musou', vfx: 'toonSlash', movie: 'soloGroundSplit', dur: 3.4, range: { shape: 'self', r: 9, who: 'self' } },
  setsunaSpeed: { cost: 2, tier: 'unit', icon: 'swirl', color: '#1ef0ff', fx: 'speed', vfx: 'toonSlash', movie: 'soloGroundSplit', dur: 3.4, range: { shape: 'self', r: 9, who: 'self' } },

  // --- 挑発 (前方の●) ---
  tauntPull:    { cost: 3, tier: 'unit', icon: 'chain', color: '#ff4f8b', fx: 'taunt', vfx: 'vortexPortal', movie: 'chainPrison', dur: 5.5, range: { shape: 'frontCircle', offset: 22, r: 19, who: 'enemy' } },

  // --- 麻痺矢・遠弓・貫通弓 (単体戦法 -> 自分だけの小さな●!) ---
  paralyzeVolley: { cost: 4, tier: 'unit', icon: 'bolt',  color: '#25d4f0', fx: 'arrows', vfx: 'arcaneMissiles', movie: 'arrowRain',    dur: 9, range: { shape: 'self', r: 9, who: 'self' } },
  longRangeSnipe: { cost: 5, tier: 'unit', icon: 'arrow', color: '#3b82f6', fx: 'arrows', vfx: 'arcaneMissiles', movie: 'arrowRain',    dur: 9, range: { shape: 'self', r: 9, who: 'self' } },
  pierceBarrage:  { cost: 5, tier: 'unit', icon: 'arrow', color: '#ff9a2e', fx: 'arrows', vfx: 'spiritBlades',   movie: 'bladePhalanx', dur: 8, range: { shape: 'self', r: 9, who: 'self' } },

  // --- 毒計 (前方の●) ---
  venomFog:     { cost: 4, tier: 'unit', icon: 'spore', color: '#52c43b', fx: 'poison', vfx: 'toxicBloom', movie: 'toxicGeyser', dur: 8, range: { shape: 'frontCircle', offset: 24, r: 18, who: 'enemy' } },

  // --- 陣略 (すべて陣の実体と同じ円形範囲に統一!) ---
  fireCamp:     { cost: 5, tier: 'unit', icon: 'fire',   color: '#ff5226', fx: 'zoneFire',    vfx: 'fireFissure',  movie: 'infernoVortex', dur: 10, range: { shape: 'frontCircle', offset: 24, r: 19, who: 'enemy' } },
  sacredZone:   { cost: 5, tier: 'unit', icon: 'shield', color: '#2ec4b6', fx: 'zoneSacred',  vfx: 'holyBloom',    movie: 'heavenlyTree',  dur: 10, range: { shape: 'circle',      r: 30, who: 'ally' } },
  gravityField: { cost: 5, tier: 'unit', icon: 'chain',  color: '#8844ee', fx: 'zoneGravity', vfx: 'vortexPortal', movie: 'chainPrison',   dur: 9,  range: { shape: 'frontCircle', offset: 24, r: 18, who: 'enemy' } },

  // --- 舞い (広域の大きな〇) ---
  warDance:     { cost: 5, tier: 'unit', icon: 'crown', color: '#ff85b3', fx: 'dance', vfx: 'holyBloom',    movie: 'sacredDance', dur: 14, range: { shape: 'wide', r: 78, who: 'ally' } },
  curseDance:   { cost: 6, tier: 'super',icon: 'spore', color: '#c845d9', fx: 'dance', vfx: 'vortexPortal', movie: 'sacredDance', dur: 14, range: { shape: 'wide', r: 82, who: 'enemy' } },

  // --- 影分身・神速・剛槍・八卦 ---
  phantomCharge: { cost: 5, tier: 'unit', icon: 'bolt',   color: '#7c4dff', fx: 'shadow', vfx: 'toonSlash',    movie: 'shadowCrossSlash', dur: 7, range: { shape: 'circle',     r: 18, who: 'both' } },
  godSpeed:      { cost: 5, tier: 'unit', icon: 'swirl',  color: '#19d4ec', fx: 'speed',  vfx: 'toonSlash',    movie: 'soloGroundSplit',  dur: 8, range: { shape: 'self',       r: 9,  who: 'self' } },
  pikeMaster:    { cost: 4, tier: 'unit', icon: 'spear',  color: '#e88b28', fx: 'buff',   vfx: 'spiritBlades', movie: 'bladePhalanx',     dur: 9, range: { shape: 'self',       r: 9,  who: 'self' } },
  eightTrigrams: { cost: 5, tier: 'unit', icon: 'shield', color: '#2e9c99', fx: 'shield', vfx: 'runePillar',   movie: 'teamRally',        dur: 9, range: { shape: 'centerRect', w: 56, h: 26, who: 'ally' } },

  // --- ダメージ計略・妨害計略 (演出・着弾形状と計略範囲を完全一致!) ---
  fireWall:      { cost: 5, tier: 'unit', icon: 'fire',  color: '#ff5a2a', fx: 'fire',      vfx: 'fireball',        movie: 'infernoVortex',     dur: 0, range: { shape: 'frontCircle', offset: 25, r: 20, who: 'enemy' } },
  thunderBolt:   { cost: 5, tier: 'unit', icon: 'bolt',  color: '#f2c938', fx: 'lightning', vfx: 'lightningStrike', movie: 'skyLightning',      dur: 0, range: { shape: 'frontCircle', offset: 26, r: 17, who: 'enemy' } },
  tidalWave:     { cost: 4, tier: 'unit', icon: 'wave',  color: '#2596e8', fx: 'water',     vfx: 'energyBeam',      movie: 'waterfallCollapse', dur: 0, range: { shape: 'frontRect',   len: 42, w: 28, who: 'enemy' } },
  chainBind:     { cost: 4, tier: 'unit', icon: 'chain', color: '#9b59d6', fx: 'chain',     vfx: 'vortexPortal',    movie: 'chainPrison',       dur: 8, range: { shape: 'frontCircle', offset: 24, r: 20, who: 'enemy' } },
  curseMist:     { cost: 4, tier: 'unit', icon: 'spore', color: '#7e3fb8', fx: 'curse',     vfx: 'toxicBloom',      movie: 'toxicGeyser',       dur: 8, range: { shape: 'frontCircle', offset: 24, r: 20, who: 'enemy' } },

  // --- Classic Unit Signatures (単体強化は小さな● / 全体は大きな●・横長四角 / 攻撃・陣は実体形状と完全一致) ---
  burrowStrike: { cost: 4, tier: 'unit',  icon: 'fist',   color: '#c9853a', fx: 'buff',   vfx: 'rockSpikes',     movie: 'earthShatter',  dur: 8,  range: { shape: 'self',        r: 9,  who: 'self' }, sp: 'mole' },
  featherStorm: { cost: 4, tier: 'unit',  icon: 'arrow',  color: '#5aa7f0', fx: 'arrows', vfx: 'arcaneMissiles', movie: 'arrowRain',     dur: 0,  range: { shape: 'frontCircle', offset: 24, r: 18, who: 'enemy' }, sp: 'chick' },
  needleWall:   { cost: 4, tier: 'unit',  icon: 'spear',  color: '#d48a34', fx: 'shield', vfx: 'rockSpikes',     movie: 'earthShatter',  dur: 9,  range: { shape: 'self',        r: 9,  who: 'self' }, sp: 'hedgehog' },
  galeCharge:   { cost: 4, tier: 'unit',  icon: 'swirl',  color: '#25b8cc', fx: 'speed',  vfx: 'toonSlash',      movie: 'soloGroundSplit',dur: 8, range: { shape: 'self',        r: 9,  who: 'self' }, sp: 'fox' },
  skyArrow:     { cost: 5, tier: 'unit',  icon: 'arrow',  color: '#3b82f6', fx: 'arrows', vfx: 'arcaneMissiles', movie: 'arrowRain',     dur: 0,  range: { shape: 'frontCircle', offset: 27, r: 21, who: 'enemy' }, sp: 'bluebird' },
  bloomField:   { cost: 4, tier: 'unit',  icon: 'leaf',   color: '#4eb862', fx: 'heal',   vfx: 'holyBloom',      movie: 'heavenlyTree',  dur: 7,  range: { shape: 'circle',      r: 36, who: 'ally' }, sp: 'sprout' },
  lanceThrust:  { cost: 4, tier: 'unit',  icon: 'spear',  color: '#4fe6b4', fx: 'buff',   vfx: 'spiritBlades',   movie: 'bladePhalanx',  dur: 9,  range: { shape: 'self',        r: 9,  who: 'self' }, sp: 'bunny' },
  wildStampede: { cost: 5, tier: 'unit',  icon: 'swirl',  color: '#d9534f', fx: 'speed',  vfx: 'fireball',       movie: 'soloGroundSplit',dur: 7, range: { shape: 'self',        r: 9,  who: 'self' }, sp: 'boar' },
  sporeTrap:    { cost: 4, tier: 'unit',  icon: 'spore',  color: '#b46fd6', fx: 'spore',  vfx: 'toxicBloom',     movie: 'toxicGeyser',   dur: 6,  range: { shape: 'frontCircle', offset: 24, r: 17, who: 'enemy' }, sp: 'shroom' },
  quakeStomp:   { cost: 6, tier: 'super', icon: 'rock',   color: '#d9a05a', fx: 'quake',  vfx: 'rockSpikes',     movie: 'earthShatter',  dur: 0,  range: { shape: 'frontCircle', offset: 18, r: 22, who: 'enemy' }, sp: 'mammoth' },
  rockAegis:    { cost: 5, tier: 'unit',  icon: 'shield', color: '#7a9ec2', fx: 'shield', vfx: 'iceShards',      movie: 'ironFortress',  dur: 10, range: { shape: 'self',        r: 9,  who: 'self' }, sp: 'golem' },
  reviveMarch:  { cost: 6, tier: 'super', icon: 'heart',  color: '#e85d8a', fx: 'revive', vfx: 'holyBloom',      movie: 'heavenlyTree',  dur: 9,  range: { shape: 'wide',        r: 58, who: 'ally' } },

  // --- ★5 Ultimate Final Tactics ---
  pierceStampede:  { cost: 7, tier: 'ultimate', icon: 'swirl', color: '#38f2c4', fx: 'speed',     vfx: 'spiritBlades',    movie: 'bladePhalanx',    dur: 10, range: { shape: 'centerRect',  w: 64, h: 30, who: 'ally' } },
  bloodFrenzy:     { cost: 7, tier: 'ultimate', icon: 'heart', color: '#e0243c', fx: 'musou',     vfx: 'toonSlash',       movie: 'soloGroundSplit', dur: 10, range: { shape: 'self',        r: 11, who: 'self' } },
  tenkaMusou:      { cost: 7, tier: 'ultimate', icon: 'crown', color: '#ff4d2e', fx: 'musou',     vfx: 'spiritBlades',    movie: 'soloGroundSplit', dur: 10, range: { shape: 'self',        r: 11, who: 'self' } },
  cataclysm:       { cost: 7, tier: 'ultimate', icon: 'bolt',  color: '#ff8a1f', fx: 'lightning', vfx: 'lightningStrike', movie: 'skyLightning',    dur: 0,  range: { shape: 'frontCircle', offset: 28, r: 26, who: 'enemy' } },
  plagueStorm:     { cost: 6, tier: 'ultimate', icon: 'spore', color: '#52d945', fx: 'poison',    vfx: 'toxicBloom',      movie: 'toxicGeyser',     dur: 10, range: { shape: 'frontCircle', offset: 26, r: 24, who: 'enemy' } },
  reviveDance:     { cost: 6, tier: 'ultimate', icon: 'crown', color: '#ff70c8', fx: 'dance',     vfx: 'holyBloom',       movie: 'sacredDance',     dur: 16, range: { shape: 'wide',        r: 62, who: 'ally' } },
  conquerorOrder:  { cost: 7, tier: 'ultimate', icon: 'flag',  color: '#f2b134', fx: 'ultimate',  vfx: 'runePillar',      movie: 'teamRally',       dur: 11, range: { shape: 'centerRect',  w: 66, h: 32, who: 'ally' } },
  divineSanctuary: { cost: 6, tier: 'ultimate', icon: 'heart', color: '#2bd4c5', fx: 'revive',    vfx: 'iceShards',       movie: 'heavenlyTree',    dur: 10, range: { shape: 'wide',        r: 58, who: 'both' } },
  meteorCharge:    { cost: 7, tier: 'ultimate', icon: 'swirl', color: '#ff5268', fx: 'speed',     vfx: 'meteorCrash',     movie: 'meteorFall',      dur: 9,  range: { shape: 'circle',      r: 44, who: 'ally' } },
}

export const STANDARD_DECK = ['accel', 'guard', 'might', 'mend', 'chargeOrder', 'grandOrder']

// ------------------------------------------------------------------
// Distinct LoL-style Champion Archetypes per Species!
// Every ★1→★2→★3→★4→★5 branch grants a DIFFERENT playstyle, build-defining passive, and tactic kit!
// ------------------------------------------------------------------
const BRANCH_SPEC = {
  fox: {
    // Path A: Assassin / Berserker Cavalry  |  Path B: Elemental Tactician / Dancer Cavalry (always stays Cav!)
    A:  { type: 'cav',    passive: 'shadowClone',  card2: 'setsunaSpeed',  card3: 'phantomCharge', trait2: 'siege',   vis2: { style: 'tempest', accent: 0x38d9f5, accent2: 0xffe066, cape: 0x1d6fe0 } },
    B:  { type: 'cav',    passive: 'moraleEngine', card2: 'fireWall',      card3: 'tauntPull',     trait2: 'regen',   vis2: { style: 'mystic',  accent: 0xff5a4a, accent2: 0xffd25a, cape: 0x9c2c6b } },
    A1: { type: 'cav',    passive: 'resetDash',    card4: 'godSpeed',      card5: 'pierceStampede',trait4: 'trample', vis4: { style: 'tempest', accent: 0x1ef0ff, accent2: 0xffffff, cape: 0x0b5ed7, star5: true } },
    A2: { type: 'cav',    passive: 'lifesteal',    card4: 'setsunaPower',  card5: 'bloodFrenzy',   trait4: 'thorns',  vis4: { style: 'dragoon', accent: 0xe0243c, accent2: 0xffe066, cape: 0x8a1018, star5: true } },
    B1: { type: 'cav',    passive: 'poisonTouch',  card4: 'thunderBolt',   card5: 'cataclysm',     trait4: 'siege',   vis4: { style: 'phoenix', accent: 0xff6b2b, accent2: 0xffe46b, cape: 0xc2284a, star5: true } },
    B2: { type: 'cav',    passive: 'frostAura',    card4: 'curseDance',    card5: 'reviveDance',   trait4: 'regen',   vis4: { style: 'seraph',  accent: 0xff85c8, accent2: 0xffe484, cape: 0x7a2e9c, star5: true } },
  },
  hedgehog: {
    // Path A: Gravity-Pull / Slayer Spear  |  Path B: Frost Fortress / Venom Tactician Spear (always stays Spear!)
    A:  { type: 'spear',  passive: 'gravitySpear', card2: 'tauntPull',     card3: 'pikeMaster',    trait2: 'siege',   vis2: { style: 'dragoon', accent: 0xe0504a, accent2: 0xffd25a, cape: 0xb82e2a } },
    B:  { type: 'spear',  passive: 'frostAura',    card2: 'needleWall',    card3: 'gravityField',  trait2: 'thorns',  vis2: { style: 'paladin', accent: 0x6ab8ff, accent2: 0xfff2a8, cape: 0x2e6cd6 } },
    A1: { type: 'spear',  passive: 'resetDash',    card4: 'setsunaPower',  card5: 'tenkaMusou',    trait4: 'trample', vis4: { style: 'dragoon', accent: 0xff4530, accent2: 0xffe066, cape: 0x9e1c18, star5: true } },
    A2: { type: 'spear',  passive: 'lifesteal',    card4: 'fireCamp',      card5: 'conquerorOrder',trait4: 'siege',   vis4: { style: 'knight',  accent: 0xffa82b, accent2: 0xffffff, cape: 0xc93828, star5: true } },
    B1: { type: 'spear',  passive: 'juggernaut',   card4: 'sacredZone',    card5: 'divineSanctuary',trait4:'regen',   vis4: { style: 'paladin', accent: 0x8ff3ff, accent2: 0xffe066, cape: 0x1e56b0, star5: true } },
    B2: { type: 'spear',  passive: 'poisonTouch',  card4: 'venomFog',      card5: 'plagueStorm',   trait4: 'regen',   vis4: { style: 'mystic',  accent: 0x6ad94a, accent2: 0xc86bff, cape: 0x2d6e34, star5: true } },
  },
  chick: {
    // Path A: Machine-gun Piercing / Paralyze Sniper  |  Path B: War Dancer / Flame Artillery Archer (always stays Archer!)
    A:  { type: 'archer', passive: 'paralyzeArrows',card2: 'paralyzeVolley',card3: 'longRangeSnipe',trait2: 'regen',  vis2: { style: 'knight',  accent: 0x38d9f5, accent2: 0xffe066, cape: 0x1e6cd6 } },
    B:  { type: 'archer', passive: 'moraleEngine', card2: 'warDance',      card3: 'sacredZone',    trait2: 'siege',   vis2: { style: 'phoenix', accent: 0xff6b35, accent2: 0xffe066, cape: 0xff9a2e } },
    A1: { type: 'archer', passive: 'pierceArrows', card4: 'pierceBarrage', card5: 'pierceStampede',trait4: 'siege',   vis4: { style: 'tempest', accent: 0xffa030, accent2: 0xffe066, cape: 0xc94a1c, star5: true } },
    A2: { type: 'archer', passive: 'longBow',      card4: 'thunderBolt',   card5: 'cataclysm',     trait4: 'regen',   vis4: { style: 'seraph',  accent: 0x38f0ff, accent2: 0xffffff, cape: 0x1f52b8, star5: true } },
    B1: { type: 'archer', passive: 'moraleEngine', card4: 'curseDance',    card5: 'reviveDance',   trait4: 'regen',   vis4: { style: 'seraph',  accent: 0xff85c8, accent2: 0xffe484, cape: 0x9c2c7a, star5: true } },
    B2: { type: 'archer', passive: 'lifesteal',    card4: 'fireCamp',      card5: 'bloodFrenzy',   trait4: 'siege',   vis4: { style: 'phoenix', accent: 0xff4520, accent2: 0xfff08a, cape: 0xb8241e, star5: true } },
  },
  mole: {
    A:  { type: 'inf',    passive: 'lifesteal',    card2: 'burrowStrike',  card3: 'setsunaPower',  trait2: 'siege',   vis2: { style: 'knight',  accent: 0xf2b134, accent2: 0xff6b35, cape: 0xd9483b } },
    B:  { type: 'inf',    passive: 'juggernaut',   card2: 'tauntPull',     card3: 'rockAegis',     trait2: 'thorns',  vis2: { style: 'paladin', accent: 0x7fd9c8, accent2: 0xffe066, cape: 0x2e8c8a } },
    A1: { type: 'inf',    passive: 'resetDash',    card4: 'phantomCharge', card5: 'tenkaMusou',    trait4: 'trample', vis4: { style: 'tempest', accent: 0xffc83a, accent2: 0x38f0ff, cape: 0xb85e10, star5: true } },
    A2: { type: 'inf',    passive: 'lifesteal',    card4: 'fireWall',      card5: 'bloodFrenzy',   trait4: 'thorns',  vis4: { style: 'dragoon', accent: 0xff4d2e, accent2: 0xffe066, cape: 0x8f1a16, star5: true } },
    B1: { type: 'inf',    passive: 'frostAura',    card4: 'gravityField',  card5: 'divineSanctuary',trait4:'regen',   vis4: { style: 'paladin', accent: 0x5ae6ff, accent2: 0xffe484, cape: 0x1d589c, star5: true } },
    B2: { type: 'inf',    passive: 'poisonTouch',  card4: 'quakeStomp',    card5: 'plagueStorm',   trait4: 'thorns',  vis4: { style: 'mystic',  accent: 0x62d948, accent2: 0xffe066, cape: 0x366b2a, star5: true } },
  },
  boar: {
    A:  { type: 'cav',    passive: 'lifesteal',    card2: 'setsunaPower',  card3: 'wildStampede',  trait2: 'trample', vis2: { style: 'dragoon', accent: 0xff5a36, accent2: 0xffe066, cape: 0xb82820 } },
    B:  { type: 'cav',    passive: 'juggernaut',   card2: 'tauntPull',     card3: 'fireCamp',      trait2: 'thorns',  vis2: { style: 'paladin', accent: 0xaad4ff, accent2: 0xffd25a, cape: 0x425c7a } },
    A1: { type: 'cav',    passive: 'pierceCharge', card4: 'godSpeed',      card5: 'bloodFrenzy',   trait4: 'siege',   vis4: { style: 'dragoon', accent: 0xe0243c, accent2: 0xffe066, cape: 0x801218, star5: true } },
    A2: { type: 'cav',    passive: 'resetDash',    card4: 'phantomCharge', card5: 'tenkaMusou',    trait4: 'thorns',  vis4: { style: 'phoenix', accent: 0xff8520, accent2: 0xffffff, cape: 0xb83814, star5: true } },
    B1: { type: 'cav',    passive: 'frostAura',    card4: 'tidalWave',     card5: 'conquerorOrder',trait4: 'regen',   vis4: { style: 'knight',  accent: 0x38d9ff, accent2: 0xffe066, cape: 0x225a9c, star5: true } },
    B2: { type: 'cav',    passive: 'poisonTouch',  card4: 'quakeStomp',    card5: 'cataclysm',     trait4: 'trample', vis4: { style: 'mystic',  accent: 0xff6b2b, accent2: 0xd46bff, cape: 0x6b287a, star5: true } },
  },
  shroom: {
    A:  { type: 'archer', passive: 'poisonTouch',  card2: 'venomFog',      card3: 'curseMist',     trait2: 'thorns',  vis2: { style: 'mystic',  accent: 0x62d948, accent2: 0xc86bff, cape: 0x4b287a } },
    B:  { type: 'archer', passive: 'moraleEngine', card2: 'warDance',      card3: 'gravityField',  trait2: 'regen',   vis2: { style: 'seraph',  accent: 0xffe066, accent2: 0x9ef0ff, cape: 0x2e8c8a } },
    A1: { type: 'archer', passive: 'paralyzeArrows',card4:'sporeTrap',     card5: 'plagueStorm',   trait4: 'siege',   vis4: { style: 'mystic',  accent: 0x52e048, accent2: 0xff66d9, cape: 0x325e28, star5: true } },
    A2: { type: 'archer', passive: 'longBow',      card4: 'thunderBolt',   card5: 'cataclysm',     trait4: 'regen',   vis4: { style: 'phoenix', accent: 0xc455ff, accent2: 0xffe46b, cape: 0x6e1f8c, star5: true } },
    B1: { type: 'archer', passive: 'frostAura',    card4: 'curseDance',    card5: 'reviveDance',   trait4: 'regen',   vis4: { style: 'seraph',  accent: 0xff7ad2, accent2: 0xffe484, cape: 0x8c2a6b, star5: true } },
    B2: { type: 'archer', passive: 'moraleEngine', card4: 'sacredZone',    card5: 'divineSanctuary',trait4:'regen',   vis4: { style: 'paladin', accent: 0x5ef6d8, accent2: 0xffe066, cape: 0x1e7a78, star5: true } },
  },
}

function makeDefaultSpec(sp) {
  const base = SPECIES[sp].type
  const sig = { bluebird: 'skyArrow', sprout: 'bloomField', bunny: 'lanceThrust', mammoth: 'quakeStomp', golem: 'rockAegis' }[sp] || 'might'
  return {
    A:  { type: base, passive: base === 'archer' ? 'pierceArrows' : (base === 'cav' ? 'pierceCharge' : 'gravitySpear'), card2: sig, card3: 'setsunaPower', trait2: 'siege', vis2: { style: 'dragoon', accent: 0xff6b35, accent2: 0xffe066, cape: 0xc2382b } },
    B:  { type: base, passive: 'moraleEngine', card2: 'tidalWave', card3: 'sacredZone', trait2: 'regen', vis2: { style: 'paladin', accent: 0x5ad4ff, accent2: 0xffe484, cape: 0x2e6cd6 } },
    A1: { type: base, passive: base === 'archer' ? 'longBow' : 'resetDash', card4: base === 'archer' ? 'pierceBarrage' : 'phantomCharge', card5: 'tenkaMusou', trait4: 'trample', vis4: { style: 'tempest', accent: 0x26f0ff, accent2: 0xffffff, cape: 0x1a68d6, star5: true } },
    A2: { type: base, passive: 'lifesteal', card4: 'fireCamp', card5: 'bloodFrenzy', trait4: 'thorns', vis4: { style: 'phoenix', accent: 0xff4520, accent2: 0xffe066, cape: 0xa81c18, star5: true } },
    B1: { type: base, passive: 'poisonTouch', card4: 'venomFog', card5: 'plagueStorm', trait4: 'siege', vis4: { style: 'mystic', accent: 0x62d948, accent2: 0xc46bff, cape: 0x3b6e28, star5: true } },
    B2: { type: base, passive: 'frostAura', card4: 'warDance', card5: 'reviveDance', trait4: 'regen', vis4: { style: 'seraph', accent: 0xff85c8, accent2: 0xffe066, cape: 0x7a2e8c, star5: true } },
  }
}

export const EVO_TREES = {}
for (const sp of RECRUITABLE) {
  const s = BRANCH_SPEC[sp] || makeDefaultSpec(sp)
  const bt = SPECIES[sp].type
  EVO_TREES[sp] = {
    root: { id: `${sp}_1`, star: 1, path: '', type: bt, passive: null, card: null, trait: null, hpAdd: 0, atkAdd: 0, spdAdd: 0, vis: null, children: ['A', 'B'] },
    A:  { id: `${sp}_A`,  star: 2, path: 'A',  parent: 'root', type: s.A.type,  passive: s.A.passive,  card: s.A.card2,  trait: s.A.trait2,  hpAdd: 0.20, atkAdd: 0.24, spdAdd: 0.14, vis: s.A.vis2, children: ['A_3'] },
    B:  { id: `${sp}_B`,  star: 2, path: 'B',  parent: 'root', type: s.B.type,  passive: s.B.passive,  card: s.B.card2,  trait: s.B.trait2,  hpAdd: 0.30, atkAdd: 0.18, spdAdd: 0.06, vis: s.B.vis2, children: ['B_3'] },
    A_3:{ id: `${sp}_A3`, star: 3, path: 'A',  parent: 'A',    type: s.A.type,  passive: s.A.passive,  card: s.A.card3,  trait: null,        hpAdd: 0.18, atkAdd: 0.22, spdAdd: 0.08, vis: s.A.vis2, children: ['A1', 'A2'] },
    B_3:{ id: `${sp}_B3`, star: 3, path: 'B',  parent: 'B',    type: s.B.type,  passive: s.B.passive,  card: s.B.card3,  trait: null,        hpAdd: 0.24, atkAdd: 0.18, spdAdd: 0.06, vis: s.B.vis2, children: ['B1', 'B2'] },
    A1: { id: `${sp}_A1`, star: 4, path: 'A1', parent: 'A_3',  type: s.A1.type, passive: s.A1.passive, card: s.A1.card4, trait: s.A1.trait4, hpAdd: 0.22, atkAdd: 0.28, spdAdd: 0.16, vis: s.A1.vis4, children: ['A1_5'] },
    A2: { id: `${sp}_A2`, star: 4, path: 'A2', parent: 'A_3',  type: s.A2.type, passive: s.A2.passive, card: s.A2.card4, trait: s.A2.trait4, hpAdd: 0.26, atkAdd: 0.34, spdAdd: 0.08, vis: s.A2.vis4, children: ['A2_5'] },
    B1: { id: `${sp}_B1`, star: 4, path: 'B1', parent: 'B_3',  type: s.B1.type, passive: s.B1.passive, card: s.B1.card4, trait: s.B1.trait4, hpAdd: 0.24, atkAdd: 0.32, spdAdd: 0.08, vis: s.B1.vis4, children: ['B1_5'] },
    B2: { id: `${sp}_B2`, star: 4, path: 'B2', parent: 'B_3',  type: s.B2.type, passive: s.B2.passive, card: s.B2.card4, trait: s.B2.trait4, hpAdd: 0.38, atkAdd: 0.22, spdAdd: 0.08, vis: s.B2.vis4, children: ['B2_5'] },
    A1_5:{ id: `${sp}_A1_5`, star: 5, path: 'A1', parent: 'A1', type: s.A1.type, passive: s.A1.passive, card: s.A1.card5, trait: null, hpAdd: 0.30, atkAdd: 0.35, spdAdd: 0.12, vis: { ...s.A1.vis4, ultimate: true }, children: [] },
    A2_5:{ id: `${sp}_A2_5`, star: 5, path: 'A2', parent: 'A2', type: s.A2.type, passive: s.A2.passive, card: s.A2.card5, trait: null, hpAdd: 0.32, atkAdd: 0.42, spdAdd: 0.08, vis: { ...s.A2.vis4, ultimate: true }, children: [] },
    B1_5:{ id: `${sp}_B1_5`, star: 5, path: 'B1', parent: 'B1', type: s.B1.type, passive: s.B1.passive, card: s.B1.card5, trait: null, hpAdd: 0.28, atkAdd: 0.40, spdAdd: 0.08, vis: { ...s.B1.vis4, ultimate: true }, children: [] },
    B2_5:{ id: `${sp}_B2_5`, star: 5, path: 'B2', parent: 'B2', type: s.B2.type, passive: s.B2.passive, card: s.B2.card5, trait: null, hpAdd: 0.45, atkAdd: 0.26, spdAdd: 0.08, vis: { ...s.B2.vis4, ultimate: true }, children: [] },
  }
}

export function getEvoNode(sp, nodeKey = 'root') {
  const tree = EVO_TREES[sp]
  if (!tree) return null
  return tree[nodeKey] || tree.root
}

export function getEvo(sp, evoNodeKey) {
  if (!evoNodeKey || evoNodeKey === 'root') return null
  return getEvoNode(sp, evoNodeKey)
}

export function memberType(m) {
  const node = getEvoNode(m.sp, m.evoNode || 'root')
  return node ? node.type : SPECIES[m.sp].type
}

export function nextEvoKeys(m) {
  const node = getEvoNode(m.sp, m.evoNode || 'root')
  return node ? (node.children || []) : []
}

export function startingDeck() {
  return [...STANDARD_DECK]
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
    case 1: list = ['mole', 'chick']; scale = 0.52; break
    case 2: list = ['mole', 'hedgehog']; scale = 0.68; break
    case 3: list = [pick(commons), 'chick', 'boar']; scale = 0.8; break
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
  return {
    uid: uidCounter++, sp, evoNode: 'root', stars: 1, hpMul: 1, atkMul: 1, spdMul: 1,
    skill: SPECIES[sp].skill, traits: [], passives: [], level: 1,
    ...extra,
  }
}

export function startingTeam() {
  // Start solo with 1 Cavalry (fox) for the Cavalry Charge tutorial; teammates join as Stage Clear Rewards!
  return [newMember('fox')]
}

export const EVO_COST = { 2: 1, 3: 2, 4: 3, 5: 4 }
export function evoCost(targetStar) { return EVO_COST[targetStar] ?? 1 }

// Advance a unit one ★ step along its ★1→★5 Evolution Tree (progressive TP cost: ★2=1TP, ★3=2TP, ★4=3TP, ★5=4TP)
export function evolveMember(run, uid, targetNodeKey) {
  if (!run) return null
  const m = run.team.find((x) => x.uid === uid)
  if (!m) return null
  const validNext = nextEvoKeys(m)
  if (!validNext.includes(targetNodeKey)) return null
  const node = getEvoNode(m.sp, targetNodeKey)
  if (!node) return null
  const cost = evoCost(node.star)
  if ((run.tp || 0) < cost) return null
  run.tp -= cost
  m.evoNode = targetNodeKey
  m.stars = node.star
  m.level = node.star
  m.hpMul += node.hpAdd
  m.atkMul += node.atkAdd
  m.spdMul = Math.max(0.75, m.spdMul + node.spdAdd)
  if (node.trait && !m.traits.includes(node.trait) && !TRAITS[node.trait].notFor.includes(node.type)) {
    m.traits.push(node.trait)
  }
  if (!Array.isArray(m.passives)) m.passives = []
  if (node.passive && !m.passives.includes(node.passive)) {
    m.passives.push(node.passive)
  }
  if (!run.deck) run.deck = startingDeck()
  if (!run.cardOwners) run.cardOwners = {}
  const unlocked = []
  if (node.card) {
    run.deck.push(node.card)
    run.cardOwners[node.card] = m.uid
    unlocked.push(node.card)
  }
  return { member: m, node, unlocked, cost }
}

// Guaranteed Clear Rewards after winning each battle (Max 3 allies! Total TP across Stages 1-9 = 23 TP!)
// ★1→2=1TP, ★2→3=2TP, ★3→4=3TP, ★4→5=4TP => ★5=10TP, ★4=6TP, ★3=3TP
// Before Final Stage 10 (23 TP): 1x★5 + 2x★4 (22 TP) OR 2x★5 + 1x★3 (23 TP)!
const STAGE_RECRUITS = {
  1: ['hedgehog'], // After Stage 1 Cavalry Lesson -> Spear ally joins (2/3)
  2: ['chick'],    // After Stage 2 -> Archer ally joins (3/3 MAX)
}

export function grantClearRewards(run, rng) {
  const clearedStage = run.stage
  const rewards = { tp: clearedStage >= 5 ? 3 : 2, recruit: null, moraleRate: 0, moraleStart: 0 }
  run.tp = (run.tp || 0) + rewards.tp

  // Recruit new ally automatically up to MAX_TEAM (3 members)
  if (run.team.length < MAX_TEAM) {
    const owned = new Set(run.team.map((m) => m.sp))
    const pref = (STAGE_RECRUITS[clearedStage] || RECRUITABLE).filter((sp) => !owned.has(sp))
    const pool = pref.length ? pref : RECRUITABLE.filter((sp) => !owned.has(sp))
    if (pool.length) {
      const sp = pool[Math.floor(rng() * pool.length)]
      run.team.push(newMember(sp))
      rewards.recruit = sp
    }
  } else {
    // Team full (3/3): grant morale regen upgrade!
    rewards.moraleRate = 0.12
    run.moraleRate += 0.12
  }
  if (clearedStage === 2 || clearedStage === 5 || clearedStage === 8) {
    rewards.moraleStart = 1
    run.moraleStart = Math.min(8, (run.moraleStart || 4) + 1)
  }
  // Small battle-experience boost to all existing allies
  run.team.forEach((m) => {
    m.hpMul += 0.04
    m.atkMul += 0.04
  })
  return rewards
}

export function canUseTrait(member, trait) {
  const t = memberType(member)
  return !TRAITS[trait].notFor.includes(t) && !member.traits.includes(trait)
}

const REWARD_CARDS = ['accel', 'guard', 'might', 'mend', 'chargeOrder', 'galeCharge', 'featherStorm', 'needleWall', 'bloomField', 'meteorCharge', 'reviveMarch']

// Rewards: 3 distinct options. Each is { kind, ... } and applied by applyReward.
export function rollRewards(run, rng) {
  const pick = (arr) => arr[Math.floor(rng() * arr.length)]
  const team = run.team
  const options = []
  const used = new Set()
  const tryAdd = (o) => {
    const key = o.kind + ':' + (o.sp || o.card || o.trait || o.stat || o.what || '') + ':' + (o.uid || '')
    if (used.has(key)) return false
    if (options.some((x) => x.kind === o.kind && x.kind !== 'stat')) return false
    used.add(key)
    options.push(o)
    return true
  }
  const maxTier = run.stage >= 6 ? 2 : run.stage >= 2 ? 1 : 1
  // Guarantee a new ally recruit option early while team has fewer than 3 members
  if (team.length < 3) {
    const owned = new Set(team.map((x) => x.sp))
    const recruitPool = ['hedgehog', 'chick', 'mole', 'sprout', 'bunny', 'bluebird'].filter((s) => !owned.has(s))
    if (recruitPool.length) tryAdd({ kind: 'recruit', sp: pick(recruitPool) })
  }
  const pool = []
  if (team.length < 5) {
    pool.push('recruit', 'recruit', 'recruit')
    if (team.length < 4) pool.push('recruit', 'recruit')
  }
  pool.push('card', 'card', 'trait', 'trait', 'stat', 'stat', 'stat', 'tp', 'morale')
  let guard = 0
  while (options.length < 3 && guard++ < 200) {
    const kind = pick(pool)
    const m = pick(team)
    if (kind === 'recruit') {
      const choices = RECRUITABLE.filter((s) => SPECIES[s].tier <= maxTier && SPECIES[s].tier >= (run.stage >= 4 ? 1 : 0))
      tryAdd({ kind, sp: pick(choices) })
    } else if (kind === 'card') {
      tryAdd({ kind, card: pick(REWARD_CARDS) })
    } else if (kind === 'trait') {
      const avail = Object.keys(TRAITS).filter((t) => canUseTrait(m, t))
      if (avail.length) tryAdd({ kind, uid: m.uid, trait: pick(avail) })
    } else if (kind === 'stat') {
      const stat = pick(['hp', 'atk', 'spd', 'allhp', 'allatk'])
      if (stat.startsWith('all')) tryAdd({ kind, stat })
      else tryAdd({ kind, uid: m.uid, stat })
    } else if (kind === 'tp') {
      tryAdd({ kind, amount: 2 })
    } else if (kind === 'morale') {
      tryAdd({ kind, what: pick(['start', 'rate']) })
    }
  }
  return options
}

export const STAT_GAIN = { hp: 0.3, atk: 0.25, spd: 0.15, allhp: 0.12, allatk: 0.1 }

export function applyReward(run, o) {
  const m = o.uid ? run.team.find((x) => x.uid === o.uid) : null
  if (!run.deck) run.deck = startingDeck()
  switch (o.kind) {
    case 'recruit': {
      // newcomers join at Lv1 with slight scaling so training them to Lv2 unlocks their signature card!
      const avg = Math.max(1, Math.round(run.team.reduce((a, b) => a + b.level, 0) / run.team.length))
      const g = 1 + (avg - 1) * 0.08
      run.team.push(newMember(o.sp, { level: 1, hpMul: g, atkMul: g }))
      break
    }
    case 'card': run.deck.push(o.card); break
    case 'trait': m.traits.push(o.trait); break
    case 'stat':
      if (o.stat === 'hp') m.hpMul += STAT_GAIN.hp
      else if (o.stat === 'atk') m.atkMul += STAT_GAIN.atk
      else if (o.stat === 'spd') m.spdMul += STAT_GAIN.spd
      else if (o.stat === 'allhp') run.team.forEach((x) => (x.hpMul += STAT_GAIN.allhp))
      else if (o.stat === 'allatk') run.team.forEach((x) => (x.atkMul += STAT_GAIN.allatk))
      break
    case 'tp': run.tp = (run.tp || 0) + (o.amount || 2); break
    case 'morale':
      if (o.what === 'start') run.moraleStart += 2
      else run.moraleRate += 0.15
      break
  }
}

// After every win the player earns Training Points (TP) and the team gets a small battle-hardened boost.
export function levelUpTeam(run) {
  run.tp = (run.tp || 0) + 2
  run.team.forEach((m) => {
    m.hpMul += 0.05
    m.atkMul += 0.05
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
