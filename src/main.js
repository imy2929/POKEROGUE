// Main controller: screens, roguelite run flow, unit training camp, card-game tactics HUD, and battle loop.
import {
  SPECIES, SKILLS, TACTICS, CARDS, TRAITS, EVO_TREES, STAGE_COUNT, MAX_TEAM,
  biomeOf, stageEnemies, startingTeam, startingDeck, grantClearRewards,
  evolveMember, evoCost, getEvoNode, memberType, nextEvoKeys, mulberry32, setUidBase,
} from './data.js'
import { Battle, MORALE_MAX, getTacticTargets, getTacticCaster } from './sim.js'
import { Board } from './board.js'
import { World } from './world3d.js'
import { MOVIE_CRIES } from './movies.js'
import { EvoShowcase } from './showcase3d.js'
import { Audio } from './audio.js'
import { messages } from './i18n.js'

const SAVE_RUN = 'mofumofu_run_v2'
const SAVE_META = 'mofumofu_meta_v2'
const GAME_SPEED = 0.5 // Deliberate tactical arcade pacing (0.5x speed for clean micro!)

// ------------------------------------------------------------------ SVG icons
const ICONS = {
  fist: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 12V7a2 2 0 0 1 4 0v2m0-3a2 2 0 0 1 4 0v3m0-2a2 2 0 0 1 4 0v5a6 6 0 0 1-6 6H9a5 5 0 0 1-5-5v-2a2 2 0 0 1 2-2Z"/></svg>',
  spear: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20 18 6M13 5l6 1-1 6"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15M14 7l5 5-5 5"/></svg>',
  swirl: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12c4-6 14-6 18 0M5 17c3-3 10-3 14 0M7 7c2-2 8-2 10 0"/></svg>',
  rock: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"><polygon points="12,3 20,9 18,20 6,20 4,10"/></svg>',
  leaf: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19C5 9 12 4 20 4c0 8-5 15-15 15Z"/><path d="M5 19c4-4 7-7 11-10"/></svg>',
  spore: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.3"><circle cx="12" cy="12" r="4"/><circle cx="6" cy="7" r="1.5" fill="#fff"/><circle cx="18" cy="8" r="1.5" fill="#fff"/><circle cx="17" cy="18" r="1.5" fill="#fff"/><circle cx="6" cy="17" r="1.5" fill="#fff"/></svg>',
  flag: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4l14 4-14 5"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"><path d="M12 3 5 6v6c0 5 3.5 8 7 9 3.5-1 7-4 7-9V6Z"/></svg>',
  castle: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.3" stroke-linejoin="round"><path d="M4 20V7h3v3h3V7h4v3h3V7h3v13Z"/><path d="M10 20v-5h4v5"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"><path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10Z"/></svg>',
  crown: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"><path d="M3 18h18l-2-10-4 4-3-6-3 6-4-4Z"/></svg>',
  fire: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22c4.5 0 7-3.2 7-7.2 0-3.3-2-5.6-3.5-7.3-.4 1.8-1.4 2.8-2.5 3.1C13.8 7.5 12.6 4.4 10.5 2c-.2 3.4-2.5 5.4-4 7.5C5.5 11 5 12.8 5 14.8 5 18.8 7.5 22 12 22Z"/></svg>',
  bolt: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polygon points="13,2 4,14 11,14 10,22 20,10 13,10"/></svg>',
  wave: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12c2.5-3 5-3 7.5 0s5 3 7.5 0 4-2 5 0M2 17c2.5-3 5-3 7.5 0s5 3 7.5 0 4-2 5 0"/></svg>',
  chain: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"><rect x="3" y="8" width="8" height="8" rx="4"/><rect x="13" y="8" width="8" height="8" rx="4"/><path d="M9 12h6"/></svg>',
  spike: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.3" stroke-linejoin="round"><polygon points="12,3 15,9 21,12 15,15 12,21 9,15 3,12 9,9"/></svg>',
  dodge: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h11M11 7l5 5-5 5M19 6v12"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="#3a2a20"><rect x="6" y="4" width="4" height="16" rx="1.5"/><rect x="14" y="4" width="4" height="16" rx="1.5"/></svg>',
  soundOn: '<svg viewBox="0 0 24 24" fill="none" stroke="#3a2a20" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polygon points="4,9 9,9 14,5 14,19 9,15 4,15" fill="#3a2a20"/><path d="M17.5 8.5a5 5 0 0 1 0 7M20 6a8.5 8.5 0 0 1 0 12"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24" fill="none" stroke="#3a2a20" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polygon points="4,9 9,9 14,5 14,19 9,15 4,15" fill="#3a2a20"/><path d="m17 9 5 6m0-6-5 6"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="#fff" stroke="#3a2a20" stroke-width="1.8"><polygon points="12,2 15,9 22,9.5 16.5,14 18,21 12,17.5 6,21 7.5,14 2,9.5 9,9"/></svg>',
}

// ------------------------------------------------------------------ state
const $ = (s) => document.querySelector(s)
let lang = localStorage.getItem('mofumofu_lang') || (navigator.language?.startsWith('en') ? 'en' : 'ja')
if (!messages[lang]) lang = 'ja'
let castMode = localStorage.getItem('mofumofu_cast_mode') || 'normal'
if (castMode !== 'normal' && castMode !== 'quick') castMode = 'normal'
let controlMode = localStorage.getItem('mofumofu_ctrl_mode') || 'fullManual'
if (controlMode !== 'fullManual' && controlMode !== 'autoAssist') controlMode = 'fullManual'

function t(key, vars = {}) {
  let s = messages[lang]?.[key] ?? messages.ja[key] ?? key
  for (const [k, v] of Object.entries(vars)) s = s.replaceAll('{' + k + '}', String(v))
  return s
}

function loadMeta() {
  try { return JSON.parse(localStorage.getItem(SAVE_META)) || { bestStage: 0, clears: 0 } } catch { return { bestStage: 0, clears: 0 } }
}
function saveMeta(m) {
  try { localStorage.setItem(SAVE_META, JSON.stringify(m)) } catch {}
}
function loadRun() {
  try {
    const r = JSON.parse(localStorage.getItem(SAVE_RUN))
    if (r && Array.isArray(r.team) && r.team.length) {
      if (r.team.length > MAX_TEAM) r.team = r.team.slice(0, MAX_TEAM)
      if (!Array.isArray(r.deck) || !r.deck.length) r.deck = startingDeck()
      if (!r.cardOwners || typeof r.cardOwners !== 'object') r.cardOwners = {}
      if (typeof r.tp !== 'number') r.tp = 1
      let maxUid = 1
      for (const m of r.team) {
        if (!m.evoNode) m.evoNode = 'root'
        if (!m.stars) m.stars = 1
        if (m.uid > maxUid) maxUid = m.uid
      }
      setUidBase(maxUid)
      return r
    }
  } catch {}
  return null
}
function saveRun(r) {
  try {
    if (r) localStorage.setItem(SAVE_RUN, JSON.stringify(r))
    else localStorage.removeItem(SAVE_RUN)
  } catch {}
}

let meta = loadMeta()
let run = null
let battle = null
let mode = 'loading'
let paused = false
let countdown = 0
let lastCountInt = 0
let battleEndTimer = 0
let lastMoraleFloor = 0
let handCardIds = [null, null, null]
let unitCardEls = []
let moraleBarEls = []
let trainToastTimer = null
let cutinTimer = null
let chargePopTimer = null
let hintTimer = null
let tutStep = -1
let tutChargeHits = 0
let coachQueue = []
let coachPending = null
let coachPendingT = 0
let spotEls = []
let activeEffects = []
let evoModalUid = null
let evoSubPick = [0, 0]
let showcase = null
let armedSlot = -1
let hoverSlot = -1
let ctrlModalOpen = false

const audio = new Audio()
const world = new World($('#view'), $('#overlay'))
const board = new Board($('#board'))

// ------------------------------------------------------------------ helpers
function setMode(next) {
  mode = next
  if (next !== 'battle') {
    coachQueue = []
    coachPending = null
    clearSpotlights()
    clearArmedCard()
    closeCtrlModal()
    if (world.tacticMovie) world.skipTacticMovie()
    $('#tactic-movie')?.classList.add('hidden')
    $('#coach-wrap')?.classList.add('hidden')
    $('#tut-goal')?.classList.add('hidden')
  }
  if (next !== 'map') closeEvoModal()
  document.body.className = 'mode-' + next + (paused ? ' paused' : '')
}

function applyStaticI18n() {
  document.documentElement.lang = lang
  for (const el of document.querySelectorAll('[data-t]')) {
    el.textContent = t(el.dataset.t)
  }
  $('#lang-select').value = lang
  $('#lang-select2').value = lang
  for (const el of [$('#cast-select'), $('#cast-select2')]) if (el) el.value = castMode
  for (const el of [$('#ctrl-select'), $('#ctrl-select2')]) if (el) el.value = controlMode
  updateSoundButtons()
  renderModeBadges()
  world.missText = t('miss')
  world.chargeText = t('tagCharge')
  world.interceptText = t('tagIntercept')
  $('#morale .mlabel').textContent = t('moraleLabel')
  $('#dodge-btn .nm').textContent = t('dodge')
  $('#dodge-btn .ic').innerHTML = ICONS.dodge
  $('#hud-pause').innerHTML = ICONS.pause
  $('#mulligan-btn .mnm').textContent = t('mulligan')
  if (mode === 'title') renderTitle()
  else if (mode === 'map') renderMap()
  else if (mode === 'battle') { renderBattleCards(); renderHand(false); renderTutorialUi(); renderCoach() }
}

function updateSoundButtons() {
  const lbl = `${t('sound')}: ${audio.muted ? t('off') : t('on')}`
  $('#btn-sound').textContent = lbl
  $('#btn-sound2').textContent = lbl
  $('#hud-mute').innerHTML = audio.muted ? ICONS.soundOff : ICONS.soundOn
}

function showBanner(main, sub = '', cls = '', autoHideMs = 0) {
  const b = $('#banner')
  b.className = cls
  b.innerHTML = sub ? `${main}<small>${sub}</small>` : main
  void b.offsetWidth
  b.classList.add('show')
  if (autoHideMs > 0) {
    setTimeout(() => { b.classList.remove('show'); b.classList.add('hide') }, autoHideMs)
  }
}

function hideBanner() {
  const b = $('#banner')
  b.className = ''
  b.innerHTML = ''
}

function showCutin(title, subtitle, color, portraitUrl, isEnemy = false, effectDesc = '') {
  const el = $('#cutin')
  el.className = isEnemy ? 'enemy' : ''
  el.style.setProperty('--cc', color || '#f2b134')
  el.querySelector('img').src = portraitUrl || ''
  el.querySelector('small').textContent = subtitle
  el.querySelector('b').textContent = title
  const effEl = el.querySelector('.eff')
  if (effEl) {
    effEl.textContent = effectDesc || ''
    effEl.style.display = effectDesc ? 'inline-block' : 'none'
  }
  void el.offsetWidth
  el.classList.add('show')
  clearTimeout(cutinTimer)
  cutinTimer = setTimeout(() => el.classList.remove('show'), 1700)
}

function addActiveEffect(cardId) {
  const cd = CARDS[cardId]
  if (!cd || !cd.dur) return
  const ex = activeEffects.find((a) => a.cardId === cardId)
  if (ex) { ex.t = cd.dur; ex.max = cd.dur }
  else activeEffects.push({ cardId, color: cd.color, t: cd.dur, max: cd.dur })
  renderActiveEffects()
}

function updateActiveEffects(dt) {
  if (!activeEffects.length) return
  let changed = false
  for (let i = activeEffects.length - 1; i >= 0; i--) {
    activeEffects[i].t -= dt
    if (activeEffects[i].t <= 0) { activeEffects.splice(i, 1); changed = true }
  }
  if (changed) renderActiveEffects()
  else {
    const wrap = $('#active-effects')
    activeEffects.forEach((a, i) => {
      const el = wrap.children[i]
      if (!el) return
      const tm = el.querySelector('.aef-t')
      const bar = el.querySelector('.aef-bar i')
      if (tm) tm.textContent = a.t.toFixed(1) + 's'
      if (bar) bar.style.transform = `scaleX(${Math.max(0, a.t / a.max).toFixed(3)})`
    })
  }
}

function renderActiveEffects() {
  const wrap = $('#active-effects')
  if (!wrap) return
  wrap.innerHTML = ''
  for (const a of activeEffects) {
    const el = document.createElement('div')
    el.className = 'aef'
    el.style.setProperty('--ac', a.color)
    el.innerHTML = `
      <div class="aef-head"><span>${t('cd_' + a.cardId)}</span><span class="aef-t">${a.t.toFixed(1)}s</span></div>
      <div class="aef-desc">${t('cdD_' + a.cardId)}</div>
      <div class="aef-bar"><i style="transform:scaleX(${Math.max(0, a.t / a.max).toFixed(3)})"></i></div>
    `
    wrap.appendChild(el)
  }
}

function showHint(text, ms = 4200) {
  const h = $('#hint')
  h.textContent = text
  h.classList.remove('hidden')
  clearTimeout(hintTimer)
  hintTimer = setTimeout(() => h.classList.add('hidden'), ms)
}

function triggerChargeUiFeedback(combo, dmg = 0, isIntercept = false) {
  const fx = $('#impact-fx')
  fx.classList.remove('show')
  void fx.offsetWidth
  fx.classList.add('show')

  const vw = $('#view-wrap')
  vw.classList.remove('impact-punch')
  void vw.offsetWidth
  vw.classList.add('impact-punch')

  const pop = $('#charge-pop')
  pop.classList.toggle('intercept', isIntercept)
  const head = isIntercept ? t('tagIntercept') : (combo >= 2 ? t('chargeComboPop', { n: combo }) : t('chargePop'))
  const icon = isIntercept ? '🛡' : '⚡'
  pop.innerHTML = dmg > 0 ? `${icon} ${head}<small>${dmg} DMG!</small>` : `${icon} ${head}`
  pop.classList.remove('show')
  void pop.offsetWidth
  pop.classList.add('show')
  clearTimeout(chargePopTimer)
  chargePopTimer = setTimeout(() => pop.classList.remove('show'), 950)

  const mr = $('#morale')
  mr.classList.remove('pulse-pop')
  void mr.offsetWidth
  mr.classList.add('pulse-pop')
}

function evoNodeName(sp, nodeKey) {
  if (!nodeKey || nodeKey === 'root') return t('sp_' + sp)
  const node = getEvoNode(sp, nodeKey)
  if (!node) return t('sp_' + sp)
  const pfxKey = `rank${node.path}_${node.star}`
  const pfx = messages[lang]?.[pfxKey] || messages.ja?.[pfxKey] || ''
  const sep = lang === 'ja' && !pfx.endsWith('・') ? '・' : ''
  return `${pfx}${sep}${t('sp_' + sp)}`
}

function memberName(m) {
  return evoNodeName(m.sp, m.evoNode || 'root')
}

function memberPortraitUrl(m) {
  const key = m.evoNode && m.evoNode !== 'root' ? m.evoNode : null
  return world.getPortrait(m.sp, key)?.url || ''
}

function popScore(side) {
  const el = side === 0 ? $('.score-pill.p') : $('.score-pill.e')
  if (!el) return
  el.classList.remove('pop')
  void el.offsetWidth
  el.classList.add('pop')
}

// ------------------------------------------------------------------ screens: Title
function renderTitle() {
  const saved = loadRun()
  const cont = $('#btn-continue')
  if (saved) {
    cont.classList.remove('hidden')
    cont.textContent = t('continue', { stage: saved.stage })
    $('#btn-start').textContent = t('newRun')
  } else {
    cont.classList.add('hidden')
    $('#btn-start').textContent = t('start')
  }
  $('#title-best').textContent = meta.bestStage > 0
    ? t('best', { stage: meta.bestStage, clears: meta.clears })
    : t('noBest')
}

function openTitle() {
  paused = false
  battle = null
  setMode('title')
  world.setBiome('meadow')
  world.showDiorama(startingTeam())
  renderTitle()
  audio.play('title')
}

function startNewRun() {
  audio.unlock()
  audio.sfxPlay('pick')
  run = {
    stage: 1,
    team: startingTeam(),
    deck: startingDeck(),
    cardOwners: {},
    tp: 0, // Total TP earned across Stages 1-9 = 23 TP (fits 1x★5 + 2x★4 OR 2x★5 + 1x★3 by Final Stage!)
    tactic: 'advance',
    moraleStart: 4,
    moraleRate: 1,
    wins: 0,
    kills: 0,
    seed: Math.floor(Math.random() * 1e9),
  }
  saveRun(run)
  // Start immediately with Stage 1: solo Cavalry Charge Tutorial!
  startBattle()
}

// ------------------------------------------------------------------ screens: Map & Training Camp
function openMap() {
  paused = false
  battle = null
  setMode('map')
  const bio = biomeOf(run.stage)
  world.setBiome(bio)
  world.showDiorama(run.team)
  renderMap()
  audio.play('title')
}

function renderMap() {
  if (!run) return
  // Route nodes
  const route = $('#route')
  route.innerHTML = ''
  const bioCol = { meadow: '#7cc257', forest: '#4f9e3f', autumn: '#e07b39', grove: '#7a5fb0' }
  for (let i = 1; i <= STAGE_COUNT; i++) {
    if (i > 1) {
      const ln = document.createElement('div')
      ln.className = 'link'
      route.appendChild(ln)
    }
    const nd = document.createElement('div')
    const isBoss = i === 5 || i === 10
    nd.className = 'node' + (i < run.stage ? ' done' : i === run.stage ? ' cur' : '') + (isBoss ? ' boss' : '')
    nd.style.background = bioCol[biomeOf(i)]
    nd.innerHTML = (isBoss ? `<small>${t(i === 10 ? 'boss' : 'midboss')}</small>` : '') + i
    route.appendChild(nd)
  }

  // Team header + TP badge
  $('#team-h').textContent = t('team', { n: run.team.length })
  $('#tp-badge').textContent = t('tpLabel', { n: run.tp || 0 })

  // Team cards with Training buttons (MAX 3 characters)
  const list = $('#team-list')
  list.innerHTML = ''
  for (let i = 0; i < MAX_TEAM; i++) {
    const m = run.team[i]
    const el = document.createElement('div')
    if (!m) {
      el.className = 'tm empty'
      list.appendChild(el)
      continue
    }
    el.className = 'tm'
    const sp = SPECIES[m.sp]
    const effType = memberType(m)
    const hp = Math.round(sp.hp * m.hpMul)
    const atk = Math.round(sp.atk * m.atkMul)
    const spd = Math.round(sp.spd * m.spdMul * 10) / 10
    const stars = m.stars || 1
    const nextKeys = nextEvoKeys(m)
    const nextCost = nextKeys.length ? evoCost(stars + 1) : 0
    const canEvoNow = nextKeys.length > 0 && (run.tp || 0) >= nextCost
    const nextPreviewCards = nextKeys.map((k) => t('cd_' + getEvoNode(m.sp, k)?.card)).filter(Boolean)
    const unlockHtml = nextKeys.length
      ? `<div class="unlock-note">★${stars + 1}（${nextCost}TP）：${nextPreviewCards.join(' / ')}</div>`
      : `<div class="unlock-note done">${t('evoMaxDone')}</div>`
    const passivesHtml = (m.passives && m.passives.length)
      ? `<div class="traits">${m.passives.map((ps) => `<span style="background:#e2f9ff;border-color:#1f6d6b">★${t('ps_' + ps)}</span>`).join('')}</div>`
      : ''
    const traitsHtml = m.traits.length
      ? `<div class="traits">${m.traits.map((tr) => `<span>${t('tr_' + tr)}</span>`).join('')}</div>`
      : ''
    el.innerHTML = `
      <div class="pic">
        <img src="${memberPortraitUrl(m)}" alt="" />
        <span class="lv">${'★'.repeat(stars)}</span>
        <span class="ty">${t('type_' + effType)}</span>
      </div>
      <div class="body">
        <b class="n">${memberName(m)}</b>
        <div class="stats">
          <span>${t('hp')} ${hp}</span>
          <span>${t('atk')} ${atk}</span>
          <span>${t('spd')} ${spd}</span>
        </div>
        ${passivesHtml}
        ${unlockHtml}
        ${traitsHtml}
        <button class="train-btn ${canEvoNow ? 'evo-ready' : ''}">${t('evoTreeBtn', { s: stars })}</button>
      </div>
    `
    el.querySelector('.train-btn').addEventListener('click', () => {
      audio.unlock()
      audio.sfxPlay('click')
      openEvoShowcase(m)
    })
    list.appendChild(el)
  }

  // Deck preview box
  const deckBox = $('#deck-info')
  const deck = run.deck || startingDeck()
  const chips = deck.map((cid) => {
    const c = CARDS[cid]
    if (!c) return ''
    return `<span class="dchip ${c.tier}" title="${t('cdD_' + cid)}"><i>${c.cost}</i>${t('cd_' + cid)}</span>`
  }).join('')
  deckBox.innerHTML = `<h4>${t('deckTitle', { n: deck.length })}</h4><div class="deck-chips">${chips}</div>`

  // Morale info
  $('#morale-info').innerHTML = `<h4>${t('moraleLabel')}</h4><div>${t('moraleInfo', { start: run.moraleStart, rate: run.moraleRate.toFixed(2) })}</div>`

  // Next stage enemy preview
  const rng = mulberry32(run.seed + run.stage * 7919)
  const en = stageEnemies(run.stage, rng)
  const names = en.list.map((sp) => t('sp_' + sp)).join('・')
  const icons = en.list.map((sp) => `<img src="${world.portraits[sp]?.url || ''}" alt="${t('sp_' + sp)}" title="${t('sp_' + sp)}" />`).join('')
  $('#enemy-info').innerHTML = `<h4>${t('stageN', { n: run.stage })} — ${t('bi_' + biomeOf(run.stage))}</h4><div>${t('enemiesPreview', { list: names })}</div><div class="enemy-icons">${icons}</div>`
}

function getFinalKeysUnder(tree, nodeKey) {
  const out = []
  const walk = (k) => {
    const n = tree[k]
    if (!n) return
    if (!n.children || !n.children.length) { out.push(k); return }
    for (const ch of n.children) walk(ch)
  }
  walk(nodeKey)
  return out
}

function closeEvoModal() {
  $('#evo-modal')?.classList.add('hidden')
  if (showcase) showcase.stop()
}

function openEvoShowcase(m) {
  const tree = EVO_TREES[m.sp]
  if (!tree) return
  evoModalUid = m.uid
  evoSubPick = [0, 0]
  if (!showcase) showcase = new EvoShowcase($('#evo-canvas'))
  $('#evo-modal').classList.remove('hidden')
  renderEvoShowcase()
}

function renderEvoShowcase() {
  if (!run || !evoModalUid) return
  const m = run.team.find((x) => x.uid === evoModalUid)
  if (!m) return
  const tree = EVO_TREES[m.sp]
  const curKey = m.evoNode || 'root'
  const stars = m.stars || 1
  const nextKeys = nextEvoKeys(m)
  const stepCost = nextKeys.length ? evoCost(stars + 1) : 0
  const canPay = nextKeys.length > 0 && (run.tp || 0) >= stepCost

  $('#evo-tp-pill').textContent = t('tpLabel', { n: run.tp || 0 })
  $('#evo-cancel').textContent = t('evoClose')

  const stage = $('#evo-stage')
  const overlay = $('#evo-overlay')
  overlay.innerHTML = ''
  const configs = []

  const pct = (v) => (v >= 0 ? '+' : '') + Math.round(v * 100) + '%'

  if (nextKeys.length === 2) {
    // Left vs Right Live 3D Split-Screen Showcase: "Which Final Evolution Do You Want?"
    stage.classList.remove('single')
    $('#evo-title').textContent = t('evoChoiceTitle')
    $('#evo-sub').textContent = t('evoChoiceSub', { name: memberName(m), s: stars })

    nextKeys.forEach((stepKey, idx) => {
      const stepNode = tree[stepKey]
      const finals = getFinalKeysUnder(tree, stepKey)
      const pickIdx = Math.min(evoSubPick[idx] || 0, Math.max(0, finals.length - 1))
      const finalKey = finals[pickIdx] || stepKey
      const finalNode = tree[finalKey]
      const ultCardId = finalNode.card
      const ultCard = CARDS[ultCardId]
      const stepCardId = stepNode.card

      const pane = document.createElement('div')
      pane.className = 'evo-pane ' + (idx === 0 ? 'left' : 'right')
      const subTabsHtml = finals.length > 1
        ? `<div class="ep-subtabs">${finals.map((fk, fi) => {
            const fc = tree[fk].card
            return `<button class="ep-subtab ${fi === pickIdx ? 'on' : ''}" data-fi="${fi}">★5 ${t('cd_' + fc)}</button>`
          }).join('')}</div>`
        : ''
      pane.innerHTML = `
        <div class="ep-top">
          <div class="ep-route-row">
            <span class="ep-route">${t(idx === 0 ? 'evoLeftTag' : 'evoRightTag')}</span>
            <span class="ep-cls">${t('type_' + finalNode.type)}</span>
          </div>
          <h3 class="ep-name">${evoNodeName(m.sp, finalKey)}</h3>
          ${subTabsHtml}
        </div>
        <div class="ep-callout" style="--ec:${ultCard?.color || '#f2b134'}">⚡ ${t('cd_' + ultCardId)}!!</div>
        <div class="ep-bottom">
          ${finalNode.passive ? `<div class="ep-passive"><b>★ ${t('evoPassiveLabel')}【${t('ps_' + finalNode.passive)}】</b>：${t('psD_' + finalNode.passive)}</div>` : ''}
          <div class="ep-ult">
            <b>${t('evoUltHeader', { card: t('cd_' + ultCardId) })}</b>（${t('costN', { n: ultCard?.cost || 7 })}）<br/>
            <span>${t('cdD_' + ultCardId)}</span>
          </div>
          <div class="ep-now">
            <span>${t('evoStepUnlock', { s: stepNode.star, card: t('cd_' + stepCardId) })}</span>
            <div class="ep-stats">
              <span>${t('hp')} ${pct(stepNode.hpAdd)}</span>
              <span>${t('atk')} ${pct(stepNode.atkAdd)}</span>
              <span>${t('spd')} ${pct(stepNode.spdAdd)}</span>
            </div>
          </div>
          <button class="btn gold ep-pick" ${canPay ? '' : 'disabled'}>${canPay ? t('evoPickRoute', { cost: stepCost }) : t('evoPreviewNoTp', { cost: stepCost })}</button>
        </div>
      `
      const callout = pane.querySelector('.ep-callout')
      pane.querySelectorAll('.ep-subtab').forEach((tb) => {
        tb.addEventListener('click', () => {
          audio.sfxPlay('click')
          evoSubPick[idx] = Number(tb.dataset.fi)
          renderEvoShowcase()
        })
      })
      pane.querySelector('.ep-pick').addEventListener('click', () => {
        audio.unlock()
        const res = evolveMember(run, m.uid, stepKey)
        if (!res) { audio.sfxPlay('deny'); return }
        audio.sfxPlay('evolve')
        saveRun(run)
        world.showDiorama(run.team)
        const toast = $('#train-toast')
        toast.textContent = t('evoDoneToast', { name: memberName(m), card: res.unlocked[0] ? t('cd_' + res.unlocked[0]) : '' })
        toast.classList.remove('hidden')
        clearTimeout(trainToastTimer)
        trainToastTimer = setTimeout(() => toast.classList.add('hidden'), 4200)
        renderMap()
        const afterCost = evoCost((m.stars || 1) + 1)
        if ((run.tp || 0) >= afterCost && nextEvoKeys(m).length > 0) { evoSubPick = [0, 0]; renderEvoShowcase() }
        else closeEvoModal()
      })
      overlay.appendChild(pane)

      configs.push({
        sp: m.sp,
        evoKey: finalKey,
        cardId: ultCardId,
        onBurst: () => {
          callout.classList.remove('pop')
          void callout.offsetWidth
          callout.classList.add('pop')
        },
      })
    })
  } else {
    // Single Live 3D Showcase (★2→★3 Awakening, ★4→★5 Ultimate Awakening, or ★5 Max Showcase)
    stage.classList.add('single')
    const isMax = nextKeys.length === 0
    const stepKey = isMax ? curKey : nextKeys[0]
    const stepNode = tree[stepKey]
    const cardId = stepNode.card || 'grandOrder'
    const cd = CARDS[cardId]
    $('#evo-title').textContent = isMax ? t('evoMaxTitle') : t('evoSingleTitle', { next: stepNode.star })
    $('#evo-sub').textContent = isMax
      ? t('evoMaxSub', { name: memberName(m) })
      : t('evoSingleSub', { name: memberName(m), s: stars })

    const pane = document.createElement('div')
    pane.className = 'evo-pane left'
    pane.innerHTML = `
      <div class="ep-top">
        <div class="ep-route-row">
          <span class="ep-route">${'★'.repeat(stepNode.star)}</span>
          <span class="ep-cls">${t('type_' + stepNode.type)}</span>
        </div>
        <h3 class="ep-name">${evoNodeName(m.sp, stepKey)}</h3>
      </div>
      <div class="ep-callout" style="--ec:${cd?.color || '#f2b134'}">⚡ ${t('cd_' + cardId)}!!</div>
      <div class="ep-bottom">
        ${stepNode.passive ? `<div class="ep-passive"><b>★ ${t('evoPassiveLabel')}【${t('ps_' + stepNode.passive)}】</b>：${t('psD_' + stepNode.passive)}</div>` : ''}
        <div class="ep-ult">
          <b>🃏 ${t('cd_' + cardId)}</b>（${t('costN', { n: cd?.cost || 5 })}）<br/>
          <span>${t('cdD_' + cardId)}</span>
        </div>
        ${isMax ? '' : `
          <div class="ep-now">
            <span>${t('evoStepUnlock', { s: stepNode.star, card: t('cd_' + cardId) })}</span>
            <div class="ep-stats">
              <span>${t('hp')} ${pct(stepNode.hpAdd)}</span>
              <span>${t('atk')} ${pct(stepNode.atkAdd)}</span>
              <span>${t('spd')} ${pct(stepNode.spdAdd)}</span>
            </div>
          </div>
          <button class="btn gold ep-pick" ${canPay ? '' : 'disabled'}>${canPay ? t('evoPickSingle', { s: stepNode.star, cost: stepCost }) : t('evoPreviewNoTp', { cost: stepCost })}</button>
        `}
      </div>
    `
    const callout = pane.querySelector('.ep-callout')
    const pickBtn = pane.querySelector('.ep-pick')
    if (pickBtn) {
      pickBtn.addEventListener('click', () => {
        audio.unlock()
        const res = evolveMember(run, m.uid, stepKey)
        if (!res) { audio.sfxPlay('deny'); return }
        audio.sfxPlay('evolve')
        saveRun(run)
        world.showDiorama(run.team)
        const toast = $('#train-toast')
        toast.textContent = t('evoDoneToast', { name: memberName(m), card: res.unlocked[0] ? t('cd_' + res.unlocked[0]) : '' })
        toast.classList.remove('hidden')
        clearTimeout(trainToastTimer)
        trainToastTimer = setTimeout(() => toast.classList.add('hidden'), 4200)
        renderMap()
        const afterCost = evoCost((m.stars || 1) + 1)
        if ((run.tp || 0) >= afterCost && nextEvoKeys(m).length > 0) { evoSubPick = [0, 0]; renderEvoShowcase() }
        else closeEvoModal()
      })
    }
    overlay.appendChild(pane)

    configs.push({
      sp: m.sp,
      evoKey: stepKey,
      cardId,
      onBurst: () => {
        callout.classList.remove('pop')
        void callout.offsetWidth
        callout.classList.add('pop')
      },
    })
  }

  showcase.setConfigs(configs)
}

$('#evo-cancel').addEventListener('click', () => {
  audio.sfxPlay('click')
  closeEvoModal()
})

// ------------------------------------------------------------------ screens: Battle
function startBattle() {
  audio.unlock()
  audio.sfxPlay('click')
  paused = false
  setMode('battle')
  const bio = biomeOf(run.stage)
  const rng = mulberry32(run.seed + run.stage * 7919)
  const en = stageEnemies(run.stage, rng)
  battle = new Battle({
    team: run.team,
    enemies: en.list,
    enemyScale: en.scale,
    stage: run.stage,
    tactic: run.tactic || 'advance',
    deck: run.deck || startingDeck(),
    cardOwners: run.cardOwners || {},
    moraleStart: run.moraleStart,
    moraleRate: run.moraleRate,
    controlMode,
    rng,
  })
  world.setBiome(bio)
  // Ensure evolved portraits are cached before board renders them
  for (const m of run.team) if (m.evoNode && m.evoNode !== 'root') world.getPortrait(m.sp, m.evoNode)
  world.startBattle(battle)
  board.setBiome(bio)
  board.portraits = world.portraits
  board.battle = battle
  board.selected.clear()
  for (const id of battle.manualIds) board.selected.add(id)
  clearArmedCard()
  closeCtrlModal()
  renderModeBadges()

  $('#stage-tag').textContent = run.stage === 1
    ? `${t('stageN', { n: 1 })} — ${t('tutHeader')}`
    : `${t('stageN', { n: run.stage })} — ${t('bi_' + bio)}`
  tutStep = run.stage === 1 ? 0 : -1
  tutChargeHits = 0
  battle.freezeTimer = tutStep >= 0
  coachQueue = []
  coachPending = null
  coachPendingT = 0
  activeEffects = []
  renderActiveEffects()
  clearSpotlights()
  board.tutGuide = null
  renderTutorialUi()
  renderCoach()
  buildMoraleGauge()
  renderBattleCards()
  handCardIds = [null, null, null]
  renderHand(true)
  updateHud()
  countdown = 2.4
  lastCountInt = 3
  battleEndTimer = 0
  lastMoraleFloor = Math.floor(battle.sides[0].morale)
  board.enabled = false
  showBanner('3', '', '', 0)
  audio.sfxPlay('count')
  audio.play(run.stage === 10 || run.stage === 5 ? 'boss' : 'battle')
}

function buildMoraleGauge() {
  const g = $('#morale .mgauge')
  g.innerHTML = ''
  moraleBarEls = []
  for (let i = 0; i < MORALE_MAX; i++) {
    const cell = document.createElement('i')
    const fill = document.createElement('b')
    cell.appendChild(fill)
    g.appendChild(cell)
    moraleBarEls.push(fill)
  }
}

function renderBattleCards() {
  if (!battle) return
  const wrap = $('#cards')
  wrap.innerHTML = ''
  unitCardEls = []
  const allies = battle.units.filter((u) => u.side === 0)
  for (let i = 0; i < MAX_TEAM; i++) {
    const u = allies[i]
    const el = document.createElement('div')
    if (!u) {
      el.className = 'card empty'
      wrap.appendChild(el)
      continue
    }
    el.className = 'card'
    el.innerHTML = `
      <div class="top">
        <img src="${world.getPortrait(u.sp, u.evo)?.url || ''}" alt="" />
        <span class="slot">${'★'.repeat(u.stars || 1)}</span>
        <span class="ctl-tag">AUTO</span>
        <span class="type">${t('type_' + u.type)}</span>
        <div class="nm">${evoNodeName(u.sp, u.evo || 'root')}</div>
        <div class="dodgecd">${ICONS.dodge}</div>
        <div class="dead-t">3</div>
      </div>
      <div class="hp"><i></i></div>
    `
    el.querySelector('.top').addEventListener('click', () => {
      if (!u.alive) return
      audio.unlock()
      board.selected.clear()
      board.selected.add(u.id)
      battle.setManualIds([u.id])
      audio.sfxPlay('select', { pitch: SPECIES[u.sp].voice })
      updateUnitCards()
    })
    el.querySelector('.top').addEventListener('contextmenu', (e) => {
      e.preventDefault()
      if (u.alive && battle.dodge(u)) audio.sfxPlay('dodge')
    })
    wrap.appendChild(el)
    unitCardEls.push({
      u, el,
      hp: el.querySelector('.hp i'),
      ctl: el.querySelector('.ctl-tag'),
      dodge: el.querySelector('.dodgecd'),
      deadT: el.querySelector('.dead-t'),
    })
  }
  updateUnitCards()
}

function updateUnitCards() {
  for (const c of unitCardEls) {
    const u = c.u
    const isMan = battle && !battle.isAuto(u)
    c.el.classList.toggle('sel', board.selected.has(u.id))
    c.el.classList.toggle('manual', !!isMan)
    c.el.classList.toggle('dead', !u.alive)
    if (c.ctl) c.ctl.textContent = isMan ? (lang === 'ja' ? '操作中' : 'YOU') : 'AUTO'
    c.hp.style.width = Math.max(0, (u.hp / u.maxHp) * 100).toFixed(1) + '%'
    if (!u.alive) c.deadT.textContent = Math.ceil(u.respawnT)
    const dp = u.dodgeCd <= 0 ? 100 : Math.max(0, (1 - u.dodgeCd / 11) * 100)
    c.dodge.style.setProperty('--p', dp.toFixed(0) + '%')
  }
}

function renderHand(animateAll = false, animateSlot = -1) {
  if (!battle) return
  const handEl = $('#hand')
  const ds = battle.deckState
  if (handEl.children.length !== 3) {
    handEl.innerHTML = ''
    for (let i = 0; i < 3; i++) {
      const btn = document.createElement('button')
      btn.className = 'tcard'
      btn.addEventListener('click', () => handleCardClick(i))
      btn.addEventListener('mouseenter', () => {
        if (castMode === 'quick' && mode === 'battle' && !paused && countdown <= 0) {
          hoverSlot = i
          updateRangePreview()
        }
      })
      btn.addEventListener('mouseleave', () => {
        if (hoverSlot === i) {
          hoverSlot = -1
          updateRangePreview()
        }
      })
      handEl.appendChild(btn)
    }
  }
  const activePreview = getActivePreviewSlot()
  for (let i = 0; i < 3; i++) {
    const btn = handEl.children[i]
    const cid = ds.hand[i]
    const changed = handCardIds[i] !== cid
    handCardIds[i] = cid
    if (!cid || !CARDS[cid]) {
      btn.innerHTML = ''
      btn.className = 'tcard off'
      continue
    }
    const card = CARDS[cid]
    btn.style.setProperty('--cc', card.color)
    btn.classList.toggle('super', card.tier === 'super')
    btn.classList.toggle('ultimate', card.tier === 'ultimate')
    btn.classList.toggle('armed', activePreview === i)
    const tierKey = card.tier === 'ultimate' ? 'tierUltimate' : card.tier === 'super' ? 'tierSuper' : card.tier === 'unit' ? 'tierUnit' : 'tierBasic'
    const keyHint = castMode === 'quick' ? ['Q範囲 / 1発動', 'W範囲 / 2発動', 'E範囲 / 3発動'][i] : ['1 / Q', '2 / W', '3 / E'][i]
    const armTag = castMode === 'quick' ? t('armTagQuick') : t('armTagNormal')
    const owner = getTacticCaster(battle, 0, cid)
    const ownerHtml = card.generic
      ? `<span class="tc-owner generic">${t('ownerActive')}</span>`
      : (owner
        ? `<span class="tc-owner ${owner.alive ? '' : 'dead'}"><img src="${world.getPortrait(owner.sp, owner.evo)?.url || ''}" alt="" />${evoNodeName(owner.sp, owner.evo || 'root')}</span>`
        : `<span class="tc-owner generic">${t('ownerActive')}</span>`)
    btn.innerHTML = `
      <div class="tc-head">
        <span class="tc-tier">${t(tierKey)}</span>
        ${ownerHtml}
        <span class="tc-cost">${card.cost}</span>
      </div>
      <div class="tc-mid">
        <span class="tc-ic">${ICONS[card.icon] || ICONS.flag}</span>
        <b class="tc-nm">${t('cd_' + cid)}</b>
      </div>
      <div class="tc-desc">${t('cdD_' + cid)}</div>
      <span class="tc-arm-tag">${armTag}</span>
      <kbd>${keyHint}</kbd>
    `
    if (animateAll || animateSlot === i || changed) {
      btn.classList.remove('draw-in')
      void btn.offsetWidth
      btn.classList.add('draw-in')
    }
  }
  updateHandAffordability()
}

function getActivePreviewSlot() {
  if (!battle || mode !== 'battle' || paused || countdown > 0 || battle.over) return -1
  if (castMode === 'quick' && hoverSlot >= 0) return hoverSlot
  return armedSlot
}

function clearArmedCard() {
  armedSlot = -1
  hoverSlot = -1
  board.rangePreview = null
  world.setRangePreview(null)
  const handEl = $('#hand')
  if (handEl) for (const el of handEl.children) el.classList.remove('armed')
}

function updateRangePreview() {
  const slot = getActivePreviewSlot()
  const handEl = $('#hand')
  if (handEl) {
    for (let i = 0; i < handEl.children.length; i++) {
      handEl.children[i].classList.toggle('armed', slot === i)
    }
  }
  if (slot < 0 || !battle) {
    board.rangePreview = null
    world.setRangePreview(null)
    return
  }
  const cid = battle.deckState.hand[slot]
  const card = cid && CARDS[cid]
  if (!card) {
    board.rangePreview = null
    world.setRangePreview(null)
    return
  }
  const res = getTacticTargets(battle, 0, cid)
  if (!res.caster || !res.caster.alive) {
    board.rangePreview = null
    world.setRangePreview(null)
    return
  }
  const who = res.range?.who || 'ally'
  const targets = who === 'enemy' ? res.enemies : who === 'both' ? [...res.allies, ...res.enemies] : res.allies
  let label = t('rangeTargetsNone')
  if (who === 'enemy' && res.enemies.length) label = t('rangeTargetsEnemy', { n: res.enemies.length })
  else if (who === 'both' && (res.allies.length || res.enemies.length)) label = t('rangeTargetsBoth', { a: res.allies.length, e: res.enemies.length })
  else if ((who === 'ally' || who === 'self') && res.allies.length) label = t('rangeTargetsAlly', { n: res.allies.length })

  board.rangePreview = {
    cardId: cid,
    caster: res.caster,
    range: res.range,
    center: res.center,
    color: card.color,
    targets,
    label,
  }
  world.setRangePreview({
    x: res.caster.x,
    y: res.caster.y,
    face: res.caster.face,
    range: res.range,
    color: card.color,
  })
}

function renderModeBadges() {
  const wrap = $('#mode-badges')
  if (!wrap) return
  const castLbl = castMode === 'quick' ? t('castQuickBadge') : t('castNormalBadge')
  let html = `<button class="mbadge cast" type="button">${castLbl}</button>`
  if (battle && battle.stage >= 4) {
    const ctrlLbl = controlMode === 'fullManual' ? t('ctrlFullBadge') : t('ctrlAssistBadge')
    html += `<button class="mbadge ctrl" type="button">${ctrlLbl}</button>`
  }
  wrap.innerHTML = html
  for (const b of wrap.querySelectorAll('.mbadge')) {
    b.addEventListener('click', () => togglePause(true))
  }
}

function openCtrlModal() {
  ctrlModalOpen = true
  board.enabled = false
  $('#ctrl-modal')?.classList.remove('hidden')
  audio.sfxPlay('voice', { pitch: SPECIES.fox.voice })
}

function closeCtrlModal() {
  ctrlModalOpen = false
  $('#ctrl-modal')?.classList.add('hidden')
  if (battle && !battle.over && countdown <= 0 && !paused && coachQueue.length === 0) board.enabled = true
}

function pickStage4Control(modeChoice) {
  controlMode = modeChoice
  localStorage.setItem('mofumofu_ctrl_mode', controlMode)
  for (const el of [$('#ctrl-select'), $('#ctrl-select2')]) if (el) el.value = controlMode
  if (run) { run.stage4CtrlChosen = true; saveRun(run) }
  if (battle) {
    battle.setControlMode(controlMode)
    board.selected.clear()
    for (const id of battle.manualIds) board.selected.add(id)
    updateUnitCards()
  }
  renderModeBadges()
  audio.sfxPlay('pick')
  closeCtrlModal()
}

function handleCardClick(slot) {
  if (!battle || mode !== 'battle' || paused || countdown > 0 || ctrlModalOpen) return
  audio.unlock()
  if (castMode === 'quick') {
    tryPlayCard(slot)
  } else {
    if (armedSlot === slot) tryPlayCard(slot)
    else {
      const cid = battle.deckState.hand[slot]
      if (!cid) return
      armedSlot = slot
      audio.sfxPlay('select')
      updateRangePreview()
    }
  }
}

function updateHandAffordability() {
  if (!battle) return
  const handEl = $('#hand')
  const ds = battle.deckState
  const morale = battle.sides[0].morale
  for (let i = 0; i < 3; i++) {
    const btn = handEl.children[i]
    const cid = ds.hand[i]
    if (!btn || !cid || !CARDS[cid]) continue
    const owner = getTacticCaster(battle, 0, cid)
    const ownerAlive = !!(owner && owner.alive)
    const ok = countdown <= 0 && !battle.over && ownerAlive && morale >= CARDS[cid].cost
    btn.classList.toggle('ready', ok)
    btn.classList.toggle('off', !ok)
    const owEl = btn.querySelector('.tc-owner')
    if (owEl && !CARDS[cid].generic) owEl.classList.toggle('dead', !ownerAlive)
  }
  const mBtn = $('#mulligan-btn')
  const canM = countdown <= 0 && battle.canMulligan()
  mBtn.disabled = !canM
  mBtn.classList.toggle('off', !canM)
  mBtn.querySelector('.mleft').textContent = ds.mulligans > 0 ? t('mulliganLeft', { n: ds.mulligans }) : t('mulliganDone')
  $('#pile-draw').textContent = t('deckPile', { n: ds.draw.length })
  $('#pile-discard').textContent = t('discardPile', { n: ds.discard.length })
}

function openTacticMovieUi(cast) {
  const el = $('#tactic-movie')
  if (!el) return
  const card = cast.card
  const caster = cast.caster || battle?.units.find((u) => u.side === 0)
  const portUrl = caster ? world.getPortrait(caster.sp, caster.evo)?.url : world.getPortrait(card.sp || 'fox', null)?.url
  const tierKey = card.tier === 'ultimate' ? 'tierUltimate' : card.tier === 'super' ? 'tierSuper' : 'tacticLabel'
  const casterNm = caster ? evoNodeName(caster.sp, caster.evo || 'root') : ''
  const titleTxt = t('cd_' + cast.cardId) + '!!'
  const effTxt = t('cdD_' + cast.cardId)

  const movieKind = card.movie || 'soloGroundSplit'
  const cry = MOVIE_CRIES[movieKind]?.[lang] || MOVIE_CRIES[movieKind]?.ja || `${t(tierKey)}発動!!`

  el.style.setProperty('--tmc', card.color || '#f2b134')
  el.className = cast.isSuper ? 'ultimate' : ''
  el.querySelector('.tm-tier-pill').textContent = t(tierKey)
  el.querySelector('.tm-caster-name').textContent = casterNm
  $('#tm-img').src = portUrl || ''
  $('#tm-sub').textContent = `「${cry}」`
  $('#tm-title').textContent = titleTxt
  $('#tm-eff').textContent = effTxt
  $('#tm-bot-eff').textContent = `${titleTxt}　${effTxt}`
  const fl = $('#tm-flash')
  fl.classList.remove('boom')
  // Trigger fresh CSS animations
  el.classList.add('hidden')
  void el.offsetWidth
  el.classList.remove('hidden')
}

function triggerTacticMovieClimaxUi() {
  const el = $('#tactic-movie')
  if (!el) return
  el.classList.add('phase2')
  const fl = $('#tm-flash')
  fl.classList.remove('boom')
  void fl.offsetWidth
  fl.classList.add('boom')
}

function closeTacticMovieUi() {
  const el = $('#tactic-movie')
  if (!el) return
  el.classList.add('hidden')
  el.classList.remove('phase2', 'ultimate')
  $('#tm-flash')?.classList.remove('boom')
}

function tryPlayCard(slot) {
  if (!battle || mode !== 'battle' || paused || countdown > 0 || ctrlModalOpen || world.tacticMovie) return
  audio.unlock()
  const cast = battle.prepareCardCast(slot)
  if (!cast) { audio.sfxPlay('deny'); return }
  clearArmedCard()
  renderHand(false, slot)
  board.enabled = false
  openTacticMovieUi(cast)
  audio.sfxPlay('tacticMovieStart')
  world.startTacticMovie({
    ...cast,
    movie: cast.card.movie || 'soloGroundSplit',
    vfx: cast.card.vfx || 'runePillar',
    color: cast.card.color || '#f2b134',
    onClimax: () => {
      triggerTacticMovieClimaxUi()
      audio.sfxPlay('tacticMovieClimax')
      battle.executeCardCast(cast.cardId, cast.slot, cast.drawnId)
      processBattleEvents()
    },
    onEnd: () => {
      closeTacticMovieUi()
      if (battle && !battle.over && !paused && countdown <= 0 && !ctrlModalOpen && coachQueue.length === 0) {
        board.enabled = true
      }
    },
  })
}

function tryMulligan() {
  if (!battle || mode !== 'battle' || paused || countdown > 0) return
  audio.unlock()
  if (!battle.mulligan()) audio.sfxPlay('deny')
}

function tryStopSelected() {
  if (!battle || mode !== 'battle' || paused || countdown > 0 || ctrlModalOpen || world.tacticMovie) return
  audio.unlock()
  let targets = board.selectedUnits()
  if (!targets.length) {
    const active = getTacticCaster(battle, 0)
    if (active && active.alive) targets = [active]
  }
  if (!targets.length) return
  for (const u of targets) battle.stop(u)
  audio.sfxPlay('order')
}

function tryDodgeSelected() {
  if (!battle || mode !== 'battle' || paused || countdown > 0) return
  audio.unlock()
  let targets = board.selectedUnits()
  if (!targets.length) targets = battle.units.filter((u) => u.side === 0 && u.alive && u.dodgeCd <= 0).slice(0, 1)
  let any = false
  for (const u of targets) if (battle.dodge(u)) any = true
  if (!any) audio.sfxPlay('deny')
}

function updateHud() {
  if (!battle) return
  const [p, e] = battle.sides
  const pEl = $('.score-pill.p'), eEl = $('.score-pill.e')
  if (pEl) {
    pEl.querySelector('.knum').textContent = p.kills
    pEl.classList.toggle('lead', p.kills > e.kills)
  }
  if (eEl) {
    eEl.querySelector('.knum').textContent = e.kills
    eEl.classList.toggle('lead', e.kills > p.kills)
  }
  const sec = Math.ceil(battle.time)
  $('#timer span').textContent = sec
  $('#timer').classList.toggle('low', sec <= 10)

  // Morale bar
  const m = p.morale
  const mf = Math.floor(m)
  $('#morale .mnum').textContent = mf
  $('#morale').classList.toggle('full', m >= MORALE_MAX - 0.01)
  if (mf > lastMoraleFloor && mf === MORALE_MAX) audio.sfxPlay('moraleFull')
  lastMoraleFloor = mf
  for (let i = 0; i < MORALE_MAX; i++) {
    const f = Math.max(0, Math.min(1, m - i))
    moraleBarEls[i].style.transform = `scaleX(${f.toFixed(3)})`
  }

  // Dodge button state
  const sel = board.selectedUnits()
  const dodgeReady = countdown <= 0 && !battle.over && (sel.length ? sel.some((u) => u.dodgeCd <= 0) : battle.units.some((u) => u.side === 0 && u.alive && u.dodgeCd <= 0))
  $('#dodge-btn').classList.toggle('off', !dodgeReady)

  updateUnitCards()
  updateHandAffordability()
}

function processBattleEvents() {
  if (!battle) return
  const events = battle.events
  if (!events.length) return
  for (const e of events) {
    world.handle(e)
    switch (e.type) {
      case 'hit':
        audio.sfxPlay(e.u.side === 1 ? 'hit' : 'hitEnemy', { pitch: 0.9 + Math.random() * 0.2 })
        break
      case 'miss': audio.sfxPlay('miss'); break
      case 'heal': audio.sfxPlay('heal'); break
      case 'chargeOn':
        audio.sfxPlay('chargeOn')
        if (e.u.side === 0 && tutStep === 0) advanceTutorial(1, 0.28)
        break
      case 'chargeHit':
        board.addChargeFx(e.v.x, e.v.y, e.vx, e.vy, e.u.side)
        audio.sfxPlay('chargeHit', { pitch: 1 + Math.min(0.35, (e.combo || 0) * 0.08) })
        if (e.u.side === 0) {
          triggerChargeUiFeedback(e.combo || 1, e.dmg || 0)
          tutChargeHits += 1
          if (tutStep === 0 || tutStep === 1) advanceTutorial(2, 0.85)
          else if (tutStep === 2 && tutChargeHits >= 2) advanceTutorial(3, 0.85)
        }
        break
      case 'intercept':
        board.addChargeFx(e.v.x, e.v.y, e.v.x - e.u.x, e.v.y - e.u.y, e.u.side)
        audio.sfxPlay('intercept')
        triggerChargeUiFeedback(1, e.dmg || 0, true)
        break
      case 'pike': audio.sfxPlay('pike'); break
      case 'trample': audio.sfxPlay('trample'); break
      case 'shoot': audio.sfxPlay(e.p.kind === 'orb' ? 'orb' : 'shoot'); break
      case 'arrowHit': audio.sfxPlay('arrowHit'); break
      case 'dodge': audio.sfxPlay('dodge'); break
      case 'telegraph': if (e.tg.side === 1) audio.sfxPlay('telegraph'); break
      case 'aoe':
        if (e.tg.kind === 'quake') audio.sfxPlay('quake')
        else if (e.tg.kind === 'roar') audio.sfxPlay('roar')
        else if (e.tg.kind === 'feather') audio.sfxPlay('feather')
        break
      case 'zone': audio.sfxPlay('spore'); break
      case 'retreat': audio.sfxPlay('retreat', { pitch: SPECIES[e.u.sp].voice }); break
      case 'respawn':
        if (e.u.side === 0 && !battle.isAuto(e.u)) board.selected.add(e.u.id)
        audio.sfxPlay('respawn', { pitch: SPECIES[e.u.sp].voice })
        break
      case 'ko':
        popScore(e.side)
        if (e.side === 0) audio.sfxPlay('pick')
        break
      case 'skill': {
        const sk = SKILLS[e.skill]
        audio.sfxPlay('skill', { pitch: SPECIES[e.u.sp].voice })
        showCutin(t('sk_' + e.skill), t('sp_' + e.u.sp), sk.color, world.portraits[e.u.sp]?.url, e.u.side === 1)
        break
      }
      case 'tactic': {
        const tc = TACTICS[e.tactic]
        audio.sfxPlay('tactic')
        const rep = battle.units.find((u) => u.side === e.side)
        showCutin(t('tc_' + e.tactic), t(e.side === 1 ? 'enemyTactic' : 'myTactic', { name: '' }).replace(/[:：]$/, ''), tc.color, rep ? world.portraits[rep.sp]?.url : '', e.side === 1)
        break
      }
      case 'tacticFx':
        if (e.fx === 'fire') audio.sfxPlay('fire')
        else if (e.fx === 'lightning') audio.sfxPlay('lightning')
        else if (e.fx === 'water') audio.sfxPlay('water')
        else if (e.fx === 'chain' || e.fx === 'curse' || e.fx === 'taunt') audio.sfxPlay('chain')
        else if (e.fx === 'poison') audio.sfxPlay('spore')
        else if (e.fx === 'dance' || e.fx === 'sacred') audio.sfxPlay('heal')
        else if (e.fx === 'shadow') audio.sfxPlay('dodge')
        else if (e.fx === 'musou') audio.sfxPlay('cardSuper')
        break
      case 'tacticMovie':
        if (e.vfx === 'fireFissure' || e.vfx === 'meteorCrash' || e.vfx === 'fireball') audio.sfxPlay('fire')
        else if (e.vfx === 'lightningStrike') audio.sfxPlay('lightning')
        else if (e.vfx === 'energyBeam') audio.sfxPlay('water')
        else if (e.vfx === 'vortexPortal') audio.sfxPlay('chain')
        else if (e.vfx === 'toxicBloom') audio.sfxPlay('spore')
        else if (e.vfx === 'holyBloom') audio.sfxPlay('heal')
        else if (e.vfx === 'toonSlash' || e.vfx === 'spiritBlades') audio.sfxPlay('dodge')
        else if (e.vfx === 'arcaneMissiles') audio.sfxPlay('orb')
        else if (e.vfx === 'rockSpikes') audio.sfxPlay('quake')
        else if (e.vfx === 'iceShards') audio.sfxPlay('pike')
        else audio.sfxPlay(e.isSuper ? 'cardSuper' : 'tactic')
        break
      case 'card': {
        const card = CARDS[e.cardId]
        const isBig = e.isSuper || card.tier === 'ultimate'
        if (!world.tacticMovie) {
          audio.sfxPlay(isBig ? 'cardSuper' : 'cardPlay')
          const rep = battle.units.find((u) => u.side === 0 && u.sp === card.sp) || battle.units.find((u) => u.side === 0)
          const sub = card.tier === 'ultimate' ? t('tierUltimate') : e.isSuper ? t('tierSuper') : t('tacticLabel')
          const portUrl = rep ? world.getPortrait(rep.sp, rep.evo)?.url : world.getPortrait(card.sp || 'fox', null)?.url
          showCutin(t('cd_' + e.cardId), sub, card.color, portUrl, false, t('cdD_' + e.cardId))
        }
        addActiveEffect(e.cardId)
        renderHand(false, e.slot)
        if (tutStep === 3) advanceTutorial(4, 1.45)
        break
      }
      case 'mulligan':
        audio.sfxPlay('mulligan')
        renderHand(true)
        break
      case 'end': {
        board.enabled = false
        const win = e.winner === 0
        const [p, en] = battle.sides
        const isCold = e.reason === 'cold'
        const titleKey = isCold ? (win ? 'coldWin' : 'coldLose') : (win ? 'victory' : 'defeat')
        const reasonKey = isCold
          ? (win ? 'reasonColdWin' : 'reasonColdLose')
          : e.reason === 'tie' ? (win ? 'reasonTieWin' : 'reasonTieLose') : (win ? 'reasonKillsWin' : 'reasonKillsLose')
        showBanner(t(titleKey), t(reasonKey, { p: p.kills, e: en.kills }), win ? 'win' : 'lose')
        audio.stopMusic()
        audio.sfxPlay(win ? 'victory' : 'defeat')
        battleEndTimer = 2.2
        break
      }
    }
  }
  events.length = 0
}

function finishBattle() {
  const win = battle.winner === 0
  run.kills += battle.sides[0].kills
  if (win) {
    run.wins += 1
    if (run.stage >= STAGE_COUNT) {
      meta.bestStage = Math.max(meta.bestStage, STAGE_COUNT)
      meta.clears += 1
      saveMeta(meta)
      saveRun(null)
      openResult(true)
      return
    }
    const rng = mulberry32(run.seed + run.stage * 3571)
    const clearRewards = grantClearRewards(run, rng)
    run.stage += 1
    meta.bestStage = Math.max(meta.bestStage, run.stage)
    saveMeta(meta)
    saveRun(run)
    openClearRewards(clearRewards)
  } else {
    meta.bestStage = Math.max(meta.bestStage, run.stage)
    saveMeta(meta)
    saveRun(null)
    openResult(false)
  }
}

// ------------------------------------------------------------------ screens: Guaranteed Clear Rewards
function openClearRewards(rw) {
  setMode('reward')
  hideBanner()
  world.showDiorama(run.team)
  audio.sfxPlay('reward')
  $('#reward-title').textContent = t('clearRewardTitle')
  $('#reward-sub').textContent = t('clearRewardSub')
  const wrap = $('#reward-cards')
  wrap.innerHTML = ''

  const addTile = (cat, title, desc, art, rc, rc2) => {
    const el = document.createElement('div')
    el.className = 'rw'
    el.style.setProperty('--rc', rc)
    el.style.setProperty('--rc2', rc2)
    el.innerHTML = `<div class="cat">${cat}</div><div class="art">${art}</div><h3>${title}</h3><p>${desc}</p>`
    wrap.appendChild(el)
  }

  addTile(t('rwTp'), t('rwTpT', { n: rw.tp }), t('rwTpD'), ICONS.crown, '#f2b134', '#fff0c2')

  if (rw.recruit) {
    const sp = rw.recruit
    const tree = EVO_TREES[sp]
    const ultPreview = tree ? t('cd_' + tree.A1_5.card) : ''
    addTile(
      t('rwRecruit'),
      t('rwRecruitT', { name: t('sp_' + sp), type: t('type_' + SPECIES[sp].type) }),
      `${t('typeD_' + SPECIES[sp].type)}${ultPreview ? ` / ★5：${ultPreview}` : ''}`,
      `<img src="${world.getPortrait(sp, null)?.url || ''}" alt="" />`,
      '#3b82f6', '#cfe4ff'
    )
  }
  if (rw.moraleStart > 0 || rw.moraleRate > 0) {
    const title = rw.moraleStart > 0 ? `${t('moraleLabel')} +${rw.moraleStart}` : t('rwMoraleRate')
    const desc = rw.moraleStart > 0 ? t('rwMoraleStartD') : t('rwMoraleRateD')
    addTile(t('rwMorale'), title, desc, ICONS.flag, '#b46fd6', '#edd9fa')
  }
}

$('#btn-reward-next').addEventListener('click', () => {
  audio.sfxPlay('pick')
  openMap()
})

// ------------------------------------------------------------------ screens: Result
function openResult(cleared) {
  setMode('result')
  hideBanner()
  world.showDiorama(run.team)
  audio.play('result')
  $('#result-title').textContent = t(cleared ? 'runClear' : 'runOver')
  $('#result-team').innerHTML = run.team.map((m) => `<img src="${memberPortraitUrl(m)}" alt="" />`).join('')
  const score = run.wins * 1000 + run.kills * 120 + (cleared ? 5000 : 0)
  $('#result-stats').innerHTML = `
    <div>${t('resultStage', { stage: run.stage })}</div>
    <div>${t('resultWins', { n: run.wins })}　${t('resultKills', { n: run.kills })}</div>
    <div>${t('resultScore', { n: score })}</div>
  `
}

// ------------------------------------------------------------------ Pause & Input
function togglePause(force) {
  if (mode !== 'battle') return
  paused = force !== undefined ? force : !paused
  document.body.classList.toggle('paused', paused)
  audio.sfxPlay('click')
}

board.onCommand = (u, x, y, final) => {
  if (!battle || countdown > 0) return
  battle.command(u, x, y)
  if (final) audio.sfxPlay('order')
}
board.onDodge = (units) => {
  if (!battle || countdown > 0) return
  let any = false
  for (const u of units) if (battle.dodge(u)) any = true
  if (!any) audio.sfxPlay('deny')
}
board.onSelect = (u) => {
  if (battle) battle.setManualIds([...board.selected])
  if (u) audio.sfxPlay('select', { pitch: SPECIES[u.sp].voice })
  updateUnitCards()
}
board.onCancelRange = () => {
  if (armedSlot >= 0 || hoverSlot >= 0) {
    clearArmedCard()
    audio.sfxPlay('click')
  }
}

window.addEventListener('pagehide', () => audio.shutdown())
window.addEventListener('beforeunload', () => audio.shutdown())

$('#btn-start').addEventListener('click', startNewRun)
$('#btn-continue').addEventListener('click', () => {
  audio.unlock()
  const saved = loadRun()
  if (saved) { run = saved; audio.sfxPlay('pick'); openMap() }
})
$('#btn-battle').addEventListener('click', startBattle)
$('#btn-retry').addEventListener('click', startNewRun)
$('#btn-title').addEventListener('click', openTitle)
$('#hud-pause').addEventListener('click', () => togglePause(true))
$('#btn-resume').addEventListener('click', () => togglePause(false))
$('#btn-quit').addEventListener('click', () => { togglePause(false); openTitle() })
$('#dodge-btn').addEventListener('click', tryDodgeSelected)
$('#mulligan-btn').addEventListener('click', tryMulligan)

function toggleMute() {
  audio.unlock()
  audio.setMuted(!audio.muted)
  updateSoundButtons()
}
$('#btn-sound').addEventListener('click', toggleMute)
$('#btn-sound2').addEventListener('click', toggleMute)
$('#hud-mute').addEventListener('click', toggleMute)

for (const sel of [$('#lang-select'), $('#lang-select2')]) {
  sel.addEventListener('change', (e) => {
    lang = e.target.value
    localStorage.setItem('mofumofu_lang', lang)
    applyStaticI18n()
  })
}

for (const sel of [$('#cast-select'), $('#cast-select2')]) {
  if (!sel) continue
  sel.addEventListener('change', (e) => {
    castMode = e.target.value === 'quick' ? 'quick' : 'normal'
    localStorage.setItem('mofumofu_cast_mode', castMode)
    for (const s2 of [$('#cast-select'), $('#cast-select2')]) if (s2) s2.value = castMode
    clearArmedCard()
    renderModeBadges()
    if (mode === 'battle') renderHand(false)
    audio.sfxPlay('click')
  })
}

for (const sel of [$('#ctrl-select'), $('#ctrl-select2')]) {
  if (!sel) continue
  sel.addEventListener('change', (e) => {
    controlMode = e.target.value === 'autoAssist' ? 'autoAssist' : 'fullManual'
    localStorage.setItem('mofumofu_ctrl_mode', controlMode)
    for (const s2 of [$('#ctrl-select'), $('#ctrl-select2')]) if (s2) s2.value = controlMode
    if (battle) {
      battle.setControlMode(controlMode)
      board.selected.clear()
      for (const id of battle.manualIds) board.selected.add(id)
      updateUnitCards()
    }
    renderModeBadges()
    audio.sfxPlay('click')
  })
}

$('#ctrl-pick-full')?.addEventListener('click', () => pickStage4Control('fullManual'))
$('#ctrl-pick-assist')?.addEventListener('click', () => pickStage4Control('autoAssist'))
$('#tactic-movie')?.addEventListener('click', () => {
  if (world.tacticMovie && world.tacticMovie.t > 0.25) world.skipTacticMovie()
})

// IME-safe keyboard controls (checks e.code so Japanese IME never blocks tactics or dodge!)
window.addEventListener('keydown', (e) => {
  if (world.tacticMovie) {
    if ((e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') && world.tacticMovie.t > 0.25) {
      e.preventDefault()
      world.skipTacticMovie()
    }
    return
  }
  if (e.code === 'Escape' || e.key === 'Escape') {
    if (!$('#evo-modal').classList.contains('hidden')) { closeEvoModal(); return }
    if (ctrlModalOpen) return
    if (mode === 'battle' && armedSlot >= 0) { clearArmedCard(); audio.sfxPlay('click'); return }
    if (mode === 'battle') { togglePause(); return }
  }
  if (mode !== 'battle' || paused || ctrlModalOpen) return
  if (coachQueue.length > 0) {
    if (e.code === 'Space' || e.code === 'Enter' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); nextCoachLine() }
    return
  }
  const c = e.code
  const isNum1 = c === 'Digit1' || c === 'Numpad1' || e.key === '1'
  const isNum2 = c === 'Digit2' || c === 'Numpad2' || e.key === '2'
  const isNum3 = c === 'Digit3' || c === 'Numpad3' || e.key === '3'
  const isQ = c === 'KeyQ', isW = c === 'KeyW', isE = c === 'KeyE'
  if (castMode === 'quick') {
    if (isQ || isW || isE) {
      e.preventDefault()
      const idx = isQ ? 0 : isW ? 1 : 2
      armedSlot = armedSlot === idx ? -1 : idx
      audio.sfxPlay('select')
      updateRangePreview()
    } else if (isNum1 || isNum2 || isNum3) {
      e.preventDefault()
      tryPlayCard(isNum1 ? 0 : isNum2 ? 1 : 2)
    } else if ((c === 'Enter' || e.key === 'Enter') && armedSlot >= 0) {
      e.preventDefault()
      tryPlayCard(armedSlot)
    }
  } else {
    if (isNum1 || isQ) { e.preventDefault(); handleCardClick(0) }
    else if (isNum2 || isW) { e.preventDefault(); handleCardClick(1) }
    else if (isNum3 || isE) { e.preventDefault(); handleCardClick(2) }
    else if ((c === 'Enter' || e.key === 'Enter') && armedSlot >= 0) { e.preventDefault(); tryPlayCard(armedSlot) }
  }
  if (c === 'KeyR') { e.preventDefault(); tryMulligan() }
  else if (c === 'KeyS') { e.preventDefault(); tryStopSelected() }
  else if (c === 'KeyD' || c === 'Space') { e.preventDefault(); tryDodgeSelected() }
})

// ------------------------------------------------------------------ Step-by-step Coach Tutorial
const TUT_SCRIPTS = {
  0: [
    { key: 'tutD0_0', spot: ['#board-wrap'], tag: '1 / 4' },
    { key: 'tutD0_1', spot: ['#hud-top'], tag: '1 / 4' },
    { key: 'tutD0_2', spot: ['#board-wrap'], tag: '1 / 4' },
  ],
  1: [
    { key: 'tutD1_0', spot: [], tag: '2 / 4' },
    { key: 'tutD1_1', spot: ['#board-wrap'], tag: '2 / 4' },
  ],
  2: [
    { key: 'tutD2_0', spot: [], tag: '3 / 4' },
    { key: 'tutD2_1', spot: ['#board-wrap'], tag: '3 / 4' },
    { key: 'tutD2_2', spot: ['#board-wrap'], tag: '3 / 4' },
  ],
  3: [
    { key: 'tutD3_0', spot: [], tag: '4 / 4' },
    { key: 'tutD3_1', spot: ['#morale', '#tactic-deck-area'], tag: '4 / 4' },
    { key: 'tutD3_2', spot: ['#tactic-deck-area'], tag: '4 / 4' },
  ],
  4: [
    { key: 'tutD4_0', spot: [], tag: 'CLEAR!' },
    { key: 'tutD4_1', spot: ['#hud-top'], tag: 'CLEAR!' },
  ],
  stage2: [
    { key: 'tutS2_0', spot: ['#board-wrap'], tag: 'TIP' },
    { key: 'tutS2_1', spot: ['#board-wrap'], tag: 'TIP' },
  ],
}

function clearSpotlights() {
  for (const el of spotEls) el.classList.remove('tut-spotlight')
  spotEls = []
}

function showCoachScript(scriptId) {
  const lines = TUT_SCRIPTS[scriptId]
  if (!lines || !lines.length) return
  coachQueue = lines.map((l) => ({ ...l }))
  board.enabled = false
  audio.sfxPlay('voice', { pitch: SPECIES.fox.voice })
  renderCoach()
  renderTutorialUi()
}

function renderCoach() {
  const wrap = $('#coach-wrap')
  if (!coachQueue.length || mode !== 'battle') {
    wrap.classList.add('hidden')
    clearSpotlights()
    if (battle && !battle.over && countdown <= 0) board.enabled = true
    return
  }
  const cur = coachQueue[0]
  wrap.classList.remove('hidden')
  const coachUnit = battle?.units.find((u) => u.side === 0)
  $('#coach-img').src = coachUnit ? world.getPortrait(coachUnit.sp, coachUnit.evo)?.url : world.getPortrait('fox', null)?.url
  $('#coach-name').textContent = coachUnit ? evoNodeName(coachUnit.sp, coachUnit.evo || 'root') : t('sp_fox')
  $('#coach-step').textContent = cur.tag || ''
  $('#coach-skip').textContent = t('tutSkip')
  $('#coach-text').textContent = t(cur.key)
  $('#coach-next').textContent = coachQueue.length === 1 ? t('coachStart') : t('coachNext')
  clearSpotlights()
  for (const sel of (cur.spot || [])) {
    const el = $(sel)
    if (el) { el.classList.add('tut-spotlight'); spotEls.push(el) }
  }
}

function nextCoachLine() {
  if (!coachQueue.length) return
  coachQueue.shift()
  audio.sfxPlay(coachQueue.length ? 'voice' : 'pick', { pitch: SPECIES.fox.voice })
  renderCoach()
  renderTutorialUi()
}

function skipTutorial() {
  audio.sfxPlay('click')
  tutStep = -1
  coachQueue = []
  coachPending = null
  coachPendingT = 0
  if (battle) battle.freezeTimer = false
  clearSpotlights()
  board.tutGuide = null
  renderCoach()
  renderTutorialUi()
}

function renderTutorialUi() {
  const goal = $('#tut-goal')
  if (tutStep < 0 || mode !== 'battle' || coachQueue.length > 0 || countdown > 0) {
    goal.classList.add('hidden')
    return
  }
  goal.classList.remove('hidden')
  $('#tut-goal-txt').textContent = t('tutGoal' + Math.min(4, tutStep))
  $('#tut-skip-mini').textContent = t('tutSkip')
}

function advanceTutorial(next, delay = 0) {
  if (tutStep < 0 || next <= tutStep) return
  tutStep = next
  // Unfreeze the crisp 10-second tutorial battle countdown once all 4 interactive lessons are completed!
  if (next >= 4 && battle) battle.freezeTimer = false
  audio.sfxPlay(next >= 4 ? 'train' : 'pick')
  renderTutorialUi()
  if (delay > 0) {
    coachPending = next
    coachPendingT = delay
  } else {
    showCoachScript(next)
  }
}

function updateTutorialGuide() {
  if (tutStep < 0 || !battle || battle.over || countdown > 0 || coachQueue.length > 0) {
    board.tutGuide = null
    return
  }
  const cav = battle.units.find((u) => u.side === 0 && u.alive)
  if (!cav) { board.tutGuide = null; return }
  const foe = battle.nearestFoe(cav)
  if (tutStep === 0) {
    const tx = cav.x < 50 ? Math.min(82, cav.x + 28) : Math.max(18, cav.x - 28)
    const ty = Math.max(48, cav.y - 34)
    board.tutGuide = { x0: cav.x, y0: cav.y, x1: tx, y1: ty, color: '#22eeff', label: t('tutArrowRun') }
  } else if (tutStep === 1 && foe) {
    const dx = foe.x - cav.x, dy = foe.y - cav.y, l = Math.hypot(dx, dy) || 1
    board.tutGuide = {
      x0: cav.x, y0: cav.y,
      x1: Math.max(8, Math.min(92, foe.x + (dx / l) * 14)),
      y1: Math.max(10, Math.min(120, foe.y + (dy / l) * 14)),
      color: '#ffe066', label: t('tutArrowHit'),
    }
  } else if (tutStep === 2 && foe) {
    if (!cav.charging) {
      const px = cav.x < 50 ? cav.x + 22 : cav.x - 22
      const py = Math.min(116, Math.max(foe.y + 28, cav.y + 26))
      board.tutGuide = { x0: cav.x, y0: cav.y, x1: px, y1: py, color: '#ff9a3c', label: t('tutArrowPull') }
    } else {
      const dx = foe.x - cav.x, dy = foe.y - cav.y, l = Math.hypot(dx, dy) || 1
      board.tutGuide = {
        x0: cav.x, y0: cav.y,
        x1: Math.max(8, Math.min(92, foe.x + (dx / l) * 14)),
        y1: Math.max(10, Math.min(120, foe.y + (dy / l) * 14)),
        color: '#22eeff', label: t('tutArrowReHit'),
      }
    }
  } else if (tutStep === 3 && foe) {
    const dx = foe.x - cav.x, dy = foe.y - cav.y, l = Math.hypot(dx, dy) || 1
    board.tutGuide = {
      x0: cav.x, y0: cav.y,
      x1: Math.max(8, Math.min(92, foe.x + (dx / l) * 12)),
      y1: Math.max(10, Math.min(120, foe.y + (dy / l) * 12)),
      color: '#ff7a66', label: t('tutArrowKO'),
    }
  } else {
    board.tutGuide = null
  }
}

$('#coach-wrap').addEventListener('click', (e) => {
  if (e.target.id === 'coach-skip') { skipTutorial(); return }
  nextCoachLine()
})
$('#tut-skip-mini').addEventListener('click', skipTutorial)

// ------------------------------------------------------------------ main loop
let lastTs = 0
function frame(ts) {
  requestAnimationFrame(frame)
  const realDt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016
  lastTs = ts
  let simDt = 0
  if (mode === 'battle' && battle && !paused) {
    if (countdown > 0) {
      countdown -= realDt
      const c = Math.ceil(countdown)
      if (c !== lastCountInt && c > 0) {
        lastCountInt = c
        showBanner(String(c))
        audio.sfxPlay('count')
      }
      if (countdown <= 0) {
        countdown = 0
        board.enabled = true
        showBanner(t('countGo'), '', 'win', 700)
        audio.sfxPlay('go')
        if (run.stage === 1 && tutStep === 0) showCoachScript(0)
        else if (run.stage === 2) showCoachScript('stage2')
        else if (run.stage === 4 && !run.stage4CtrlChosen) openCtrlModal()
      }
    } else if (coachQueue.length > 0 || ctrlModalOpen) {
      // Pause battle simulation & timer cleanly while coach explains or player picks Stage 4 control mode!
      simDt = 0
    } else if (world.tacticMovie) {
      // Sangokushi Taisen Tactic Movie: Phase 1 = 100% TIME FREEZE (0x), Phase 2 = Dramatic Slow-Motion Impact (0.22x)!
      if (!world.tacticMovie.climaxDone) {
        simDt = 0
      } else {
        simDt = realDt * 0.16
        battle.step(simDt, 0)
        updateActiveEffects(simDt)
        processBattleEvents()
      }
    } else if (world.hitstop > 0) {
      // Layer 1 Hitstop: brief tactile freeze on heavy charge impact
      world.hitstop = Math.max(0, world.hitstop - realDt)
      simDt = realDt * 0.04
    } else {
      simDt = realDt * GAME_SPEED
      battle.step(simDt, realDt)
      updateActiveEffects(simDt)
      processBattleEvents()
      if (coachPending !== null && !battle.over) {
        coachPendingT -= realDt
        if (coachPendingT <= 0) {
          const nextScript = coachPending
          coachPending = null
          showCoachScript(nextScript)
        }
      }
      if (battle.over && battleEndTimer > 0) {
        battleEndTimer -= realDt
        if (battleEndTimer <= 0) finishBattle()
      }
    }
    updateTutorialGuide()
    updateRangePreview()
    updateHud()
    board.draw(ts / 1000)
  }
  world.update(simDt || (mode === 'battle' ? 0 : realDt), realDt)
  if (showcase && showcase.active) showcase.update(realDt)
}

// ------------------------------------------------------------------ boot
async function boot() {
  setMode('loading')
  applyStaticI18n()
  await world.loadExternalModels()
  world.makePortraits(Object.keys(SPECIES))
  openTitle()
  requestAnimationFrame(frame)
}
boot()
