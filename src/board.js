// Left tactical board: top-down field (100 x 130), tokens, drag to move, box select, right-click to dodge.
import { FW, FH, CASTLE_DEPTH, canPike, canCharge } from './sim.js'

const BIOME2D = {
  meadow: { grass: '#7cc257', g2: '#62ad47', g3: '#9bd46a', path: '#e2cc95', tree: ['#4f9e3f', '#67b84b', '#3f8a3a'], flower: ['#ffffff', '#ffe066', '#ff9ec4'] },
  forest: { grass: '#5ea44c', g2: '#4a8a3e', g3: '#7cbd5c', path: '#d4b47f', tree: ['#2f7a3a', '#3e8e46', '#1f5e3a'], flower: ['#fff6d0', '#b8e0ff', '#ff6a5a'] },
  autumn: { grass: '#b4b65c', g2: '#9c9a48', g3: '#cfcf72', path: '#e2c48e', tree: ['#e07b39', '#f2b134', '#c94c3a'], flower: ['#ffd36b', '#ff8a3a', '#ffffff'] },
  grove: { grass: '#4f9060', g2: '#3c7548', g3: '#69ad78', path: '#b8a588', tree: ['#2c6e4f', '#3f8f62', '#7a5fb0'], flower: ['#ffc2f0', '#9ae6ff', '#fff2a8'] },
}

function rng(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

export function tokenRadius(u) {
  return u.boss ? 6.2 : Math.max(3.5, u.r * 1.3)
}

export class Board {
  constructor(canvas) {
    this.canvas = canvas
    this.g = canvas.getContext('2d')
    this.selected = new Set()
    this.battle = null
    this.portraits = {}
    this.drag = null
    this.hover = null
    this.biome = null
    this.bg = null
    this.onCommand = () => {}
    this.onDodge = () => {}
    this.onSelect = () => {}
    this.enabled = true
    canvas.addEventListener('pointerdown', (e) => this.down(e))
    canvas.addEventListener('pointermove', (e) => this.move(e))
    canvas.addEventListener('pointerup', (e) => this.up(e))
    canvas.addEventListener('pointercancel', () => { this.drag = null })
    canvas.addEventListener('contextmenu', (e) => e.preventDefault())
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight
    if (!w || !h) return
    if (this.cw === w && this.ch === h && this.dpr === dpr) return
    this.cw = w; this.ch = h; this.dpr = dpr
    this.canvas.width = Math.round(w * dpr)
    this.canvas.height = Math.round(h * dpr)
    this.paintBg()
  }

  setBiome(b) {
    if (this.biome === b) return
    this.biome = b
    this.paintBg()
  }

  // ------------------------------------------------------------ background
  paintBg() {
    if (!this.cw || !this.biome) return
    const W = this.canvas.width, H = this.canvas.height
    const c = document.createElement('canvas')
    c.width = W; c.height = H
    const g = c.getContext('2d')
    const b = BIOME2D[this.biome]
    const k = W / FW
    const X = (x) => x * k, Y = (y) => (y / FH) * H
    const r = rng(42)
    g.fillStyle = b.grass
    g.fillRect(0, 0, W, H)
    for (let i = 0; i < 90; i++) {
      const x = r() * W, y = r() * H, rad = (6 + r() * 18) * k
      const gr = g.createRadialGradient(x, y, 0, x, y, rad)
      const col = r() < 0.5 ? b.g2 : b.g3
      gr.addColorStop(0, col + '88'); gr.addColorStop(1, col + '00')
      g.fillStyle = gr
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2)
    }
    // paths (same shape as the 3D ground)
    g.lineCap = 'round'; g.lineJoin = 'round'
    const stroke = (pts, w, col) => { g.strokeStyle = col; g.lineWidth = w * k; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke() }
    const main = []
    for (let y = -5; y <= FH + 5; y += 3) main.push([50 + Math.sin((y - 65) * 0.06) * 6, y])
    stroke(main, 11, b.path + '66')
    stroke(main, 7, b.path)
    const side = [[46, 25]]
    for (let y = 25; y <= 105; y += 4) side.push([20 + Math.sin((y - 65) * 0.08) * 8, y])
    side.push([46, 105])
    stroke(side, 2.6, b.path + 'aa')
    // grass ticks
    for (let i = 0; i < 2600; i++) {
      const x = r() * W, y = r() * H
      g.strokeStyle = (r() < 0.5 ? b.g2 : b.g3) + 'b0'
      g.lineWidth = Math.max(1, k * 0.22)
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * k * 0.6, y - k * (0.5 + r() * 0.8)); g.stroke()
    }
    for (let i = 0; i < 220; i++) {
      g.fillStyle = b.flower[Math.floor(r() * 3)]
      g.beginPath(); g.arc(r() * W, r() * H, k * (0.25 + r() * 0.25), 0, 7); g.fill()
    }
    // trees along both edges
    const tree = (x, y, s) => {
      g.fillStyle = 'rgba(30,40,20,0.25)'
      g.beginPath(); g.ellipse(X(x) + s * k * 0.4, Y(y) + s * k * 0.5, s * k, s * k * 0.8, 0, 0, 7); g.fill()
      const col = b.tree[Math.floor(r() * b.tree.length)]
      g.fillStyle = col
      g.beginPath(); g.arc(X(x), Y(y), s * k, 0, 7); g.fill()
      g.fillStyle = 'rgba(255,255,255,0.18)'
      g.beginPath(); g.arc(X(x) - s * k * 0.3, Y(y) - s * k * 0.3, s * k * 0.5, 0, 7); g.fill()
    }
    for (let y = 10; y < FH - 8; y += 3.5) {
      tree(-1 + r() * 2.5, y + r() * 2, 2 + r() * 1.5)
      tree(FW + 1 - r() * 2.5, y + r() * 2, 2 + r() * 1.5)
    }
    // rocks
    for (let i = 0; i < 10; i++) {
      const x = r() < 0.5 ? 4 + r() * 5 : 91 + r() * 5, y = 15 + r() * 100
      g.fillStyle = '#a8a49c'
      g.beginPath(); g.ellipse(X(x), Y(y), k * 1.3, k, r(), 0, 7); g.fill()
      g.fillStyle = '#ccc8be'
      g.beginPath(); g.ellipse(X(x) - k * 0.3, Y(y) - k * 0.3, k * 0.6, k * 0.4, 0, 0, 7); g.fill()
    }
    // castle zones
    for (const [y0, col] of [[0, '#e0504a'], [FH - CASTLE_DEPTH, '#3b82f6']]) {
      g.fillStyle = col + '22'
      g.fillRect(0, Y(y0), W, Y(CASTLE_DEPTH))
      g.save()
      g.beginPath(); g.rect(0, Y(y0), W, Y(CASTLE_DEPTH)); g.clip()
      g.strokeStyle = col + '38'
      g.lineWidth = k * 0.5
      for (let x = -H; x < W + H; x += k * 3) { g.beginPath(); g.moveTo(x, Y(y0)); g.lineTo(x + Y(CASTLE_DEPTH), Y(y0 + CASTLE_DEPTH)); g.stroke() }
      g.restore()
      g.strokeStyle = col + 'aa'
      g.setLineDash([k * 1.5, k * 1.2])
      g.lineWidth = k * 0.35
      const yy = y0 === 0 ? Y(CASTLE_DEPTH) : Y(y0)
      g.beginPath(); g.moveTo(0, yy); g.lineTo(W, yy); g.stroke()
      g.setLineDash([])
    }
    // mid line
    g.strokeStyle = 'rgba(255,255,255,0.25)'
    g.setLineDash([k * 2, k * 2])
    g.lineWidth = k * 0.3
    g.beginPath(); g.moveTo(0, Y(FH / 2)); g.lineTo(W, Y(FH / 2)); g.stroke()
    g.setLineDash([])
    // castles
    this.paintFort(g, W, Y, k, 0, '#e0504a')
    this.paintFort(g, W, Y, k, 1, '#3b82f6')
    // vignette
    const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75)
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(30,20,10,0.28)')
    g.fillStyle = vg
    g.fillRect(0, 0, W, H)
    this.bg = c
  }

  paintFort(g, W, Y, k, side, col) {
    // side 0 = enemy (top), 1 = player (bottom)
    const top = side === 0
    const wallY = top ? Y(1.2) : Y(FH - 1.2)
    g.fillStyle = '#8a5d3b'
    g.fillRect(0, wallY - k * 1.1, W, k * 2.2)
    g.fillStyle = '#b07d52'
    for (let x = 0; x < W; x += k * 1.6) { g.beginPath(); g.arc(x + k * 0.8, wallY, k * 0.75, 0, 7); g.fill() }
    // gate + towers
    const gx = W / 2
    g.fillStyle = '#6b4428'
    g.fillRect(gx - k * 6, wallY - k * 1.6, k * 12, k * 3.2)
    for (const sx of [-1, 1]) {
      const tx = gx + sx * k * 9
      g.fillStyle = 'rgba(0,0,0,0.25)'
      g.beginPath(); g.arc(tx + k * 0.5, wallY + k * 0.6, k * 3.3, 0, 7); g.fill()
      g.fillStyle = '#c9c2b4'
      g.beginPath(); g.arc(tx, wallY, k * 3.2, 0, 7); g.fill()
      g.fillStyle = col
      g.beginPath(); g.arc(tx, wallY, k * 2.4, 0, 7); g.fill()
      g.fillStyle = 'rgba(255,255,255,0.35)'
      g.beginPath(); g.arc(tx - k * 0.7, wallY - k * 0.7, k * 1, 0, 7); g.fill()
    }
    g.fillStyle = '#fff6e6'
    g.beginPath(); g.arc(gx, wallY, k * 1.4, 0, 7); g.fill()
    g.fillStyle = col
    g.beginPath(); g.arc(gx, wallY, k * 0.9, 0, 7); g.fill()
  }

  // ------------------------------------------------------------ input
  toField(e) {
    const rect = this.canvas.getBoundingClientRect()
    return { x: ((e.clientX - rect.left) / rect.width) * FW, y: ((e.clientY - rect.top) / rect.height) * FH }
  }
  pick(p, side = 0) {
    if (!this.battle) return null
    let best = null, bd = 1e9
    for (const u of this.battle.units) {
      if (u.side !== side || !u.alive) continue
      const d = Math.hypot(u.x - p.x, u.y - p.y)
      if (d < tokenRadius(u) * 1.2 && d < bd) { bd = d; best = u }
    }
    return best
  }
  down(e) {
    if (!this.battle || !this.enabled) return
    this.canvas.setPointerCapture(e.pointerId)
    const p = this.toField(e)
    const hit = this.pick(p)
    if (e.button === 2) {
      if (hit) this.onDodge([hit])
      else if (this.selected.size) this.onDodge(this.selectedUnits())
      return
    }
    if (hit) {
      if (e.shiftKey) { this.selected.has(hit.id) ? this.selected.delete(hit.id) : this.selected.add(hit.id) }
      else if (!this.selected.has(hit.id)) { this.selected.clear(); this.selected.add(hit.id) }
      this.onSelect(hit)
      const group = this.selectedUnits()
      this.drag = { mode: 'move', anchor: hit, sx: p.x, sy: p.y, moved: false, offs: group.map((u) => ({ u, dx: u.x - hit.x, dy: u.y - hit.y })) }
    } else {
      this.drag = { mode: 'box', sx: p.x, sy: p.y, x: p.x, y: p.y, shift: e.shiftKey }
    }
  }
  move(e) {
    const p = this.toField(e)
    if (!this.drag) {
      this.hover = this.pick(p)
      this.canvas.style.cursor = this.hover ? 'grab' : 'crosshair'
      return
    }
    const d = this.drag
    if (d.mode === 'move') {
      if (!d.moved && Math.hypot(p.x - d.sx, p.y - d.sy) < 1.2) return
      d.moved = true
      this.canvas.style.cursor = 'grabbing'
      for (const o of d.offs) this.onCommand(o.u, p.x + o.dx, p.y + o.dy, false)
    } else { d.x = p.x; d.y = p.y }
  }
  up(e) {
    const d = this.drag
    this.drag = null
    if (!d || !this.battle) return
    const p = this.toField(e)
    if (d.mode === 'move') {
      if (d.moved) for (const o of d.offs) this.onCommand(o.u, p.x + o.dx, p.y + o.dy, true)
      return
    }
    const w = Math.abs(d.x - d.sx), h = Math.abs(d.y - d.sy)
    if (w < 2 && h < 2) {
      // click on the ground: move the selection there (keeping formation)
      const sel = this.selectedUnits()
      if (!sel.length) return
      const cx = sel.reduce((a, u) => a + u.x, 0) / sel.length, cy = sel.reduce((a, u) => a + u.y, 0) / sel.length
      for (const u of sel) this.onCommand(u, p.x + (u.x - cx) * 0.8, p.y + (u.y - cy) * 0.8, true)
      return
    }
    const x0 = Math.min(d.sx, d.x), x1 = Math.max(d.sx, d.x), y0 = Math.min(d.sy, d.y), y1 = Math.max(d.sy, d.y)
    if (!d.shift) this.selected.clear()
    for (const u of this.battle.units) if (u.side === 0 && u.alive && u.x >= x0 && u.x <= x1 && u.y >= y0 && u.y <= y1) this.selected.add(u.id)
    if (this.selected.size) this.onSelect(null)
  }
  selectedUnits() {
    if (!this.battle) return []
    return this.battle.units.filter((u) => this.selected.has(u.id) && u.side === 0 && u.alive)
  }

  // ------------------------------------------------------------ draw
  draw(t) {
    this.resize()
    const g = this.g
    const W = this.canvas.width, H = this.canvas.height
    if (!this.bg) return
    g.drawImage(this.bg, 0, 0)
    const b = this.battle
    if (!b) return
    const k = W / FW
    const X = (x) => x * k, Y = (y) => (y / FH) * H
    // drop selection of retreated units
    for (const id of [...this.selected]) { const u = b.units.find((v) => v.id === id); if (!u || !u.alive) this.selected.delete(id) }

    // zones + telegraphs
    for (const z of b.zones) {
      g.fillStyle = 'rgba(180,80,220,0.28)'
      g.beginPath(); g.arc(X(z.x), Y(z.y), z.r * k, 0, 7); g.fill()
      g.strokeStyle = 'rgba(200,120,240,0.7)'; g.lineWidth = k * 0.3
      g.stroke()
    }
    for (const tg of b.telegraphs) {
      const prog = 1 - Math.max(0, tg.t / tg.total)
      const col = tg.side === 1 ? '255,59,48' : '255,194,61'
      g.fillStyle = `rgba(${col},0.16)`
      g.beginPath(); g.arc(X(tg.x), Y(tg.y), tg.r * k, 0, 7); g.fill()
      g.fillStyle = `rgba(${col},0.35)`
      g.beginPath(); g.arc(X(tg.x), Y(tg.y), tg.r * k * prog, 0, 7); g.fill()
      g.strokeStyle = `rgba(${col},${0.6 + Math.sin(t * 25) * 0.35})`
      g.lineWidth = k * 0.5
      g.beginPath(); g.arc(X(tg.x), Y(tg.y), tg.r * k, 0, 7); g.stroke()
      if (tg.side === 1) {
        g.fillStyle = `rgba(255,255,255,${0.7 + Math.sin(t * 25) * 0.3})`
        g.font = `900 ${Math.round(k * 4)}px "M PLUS Rounded 1c", sans-serif`
        g.textAlign = 'center'; g.textBaseline = 'middle'
        g.fillText('!', X(tg.x), Y(tg.y))
      }
    }

    // order lines for player units
    for (const u of b.units) {
      if (u.side !== 0 || !u.alive || u.tx === null) continue
      const sel = this.selected.has(u.id)
      g.strokeStyle = sel ? 'rgba(255,240,150,0.95)' : 'rgba(255,255,255,0.55)'
      g.lineWidth = k * (sel ? 0.45 : 0.3)
      g.setLineDash([k * 1.2, k * 0.9])
      g.lineDashOffset = -t * k * 6
      g.beginPath(); g.moveTo(X(u.x), Y(u.y)); g.lineTo(X(u.tx), Y(u.ty)); g.stroke()
      g.setLineDash([])
      g.fillStyle = sel ? 'rgba(255,240,150,0.9)' : 'rgba(255,255,255,0.7)'
      g.beginPath(); g.arc(X(u.tx), Y(u.ty), k * 0.8, 0, 7); g.fill()
      if (this.drag && this.drag.mode === 'move' && sel) {
        g.globalAlpha = 0.4
        this.drawToken(g, u, X(u.tx), Y(u.ty), tokenRadius(u) * k, t, true)
        g.globalAlpha = 1
      }
    }

    // retreated units waiting at their castle
    for (const u of b.units) {
      if (u.alive) continue
      const x = X(Math.min(FW - 6, Math.max(6, 18 + (64 * u.slot) / 4))), y = Y(u.side === 0 ? FH - 4 : 4)
      const r = k * 2.6
      g.save()
      g.globalAlpha = 0.85
      g.beginPath(); g.arc(x, y, r, 0, 7); g.closePath()
      g.fillStyle = '#3a2a20'; g.fill()
      g.clip()
      const p = this.portraits[u.sp]
      if (p) { g.filter = 'grayscale(1) brightness(0.7)'; g.drawImage(p.canvas, x - r, y - r, r * 2, r * 2); g.filter = 'none' }
      g.restore()
      g.fillStyle = '#fff'
      g.font = `800 ${Math.round(k * 2.4)}px "M PLUS Rounded 1c", sans-serif`
      g.textAlign = 'center'; g.textBaseline = 'middle'
      g.lineWidth = k * 0.5; g.strokeStyle = '#3a2a20'
      g.strokeText(Math.ceil(u.respawnT), x, y)
      g.fillText(Math.ceil(u.respawnT), x, y)
    }

    // tokens: enemies first, then player; larger below smaller
    const list = b.units.filter((u) => u.alive).sort((a, c) => (a.side - c.side) * -1 || tokenRadius(c) - tokenRadius(a))
    for (const u of list) this.drawToken(g, u, X(u.x), Y(u.y), tokenRadius(u) * k, t, false)

    // projectiles
    for (const p of b.projectiles) {
      const dx = (p.ex ?? p.tgt.x) - p.sx, dy = (p.ey ?? p.tgt.y) - p.sy
      const l = Math.hypot(dx, dy) || 1
      g.strokeStyle = p.kind === 'orb' ? '#d9a0ff' : '#fff8dc'
      g.lineWidth = k * (p.kind === 'orb' ? 0.9 : 0.4)
      g.beginPath(); g.moveTo(X(p.x), Y(p.y)); g.lineTo(X(p.x - (dx / l) * 2.2), Y(p.y - (dy / l) * 2.2)); g.stroke()
    }

    // box selection
    if (this.drag && this.drag.mode === 'box') {
      const d = this.drag
      g.fillStyle = 'rgba(255,240,150,0.12)'
      g.strokeStyle = 'rgba(255,240,150,0.9)'
      g.lineWidth = k * 0.3
      g.fillRect(X(Math.min(d.sx, d.x)), Y(Math.min(d.sy, d.y)), Math.abs(d.x - d.sx) * k, (Math.abs(d.y - d.sy) / FH) * H)
      g.strokeRect(X(Math.min(d.sx, d.x)), Y(Math.min(d.sy, d.y)), Math.abs(d.x - d.sx) * k, (Math.abs(d.y - d.sy) / FH) * H)
    }
  }

  drawToken(g, u, x, y, r, t, ghost) {
    const team = u.side === 0 ? '#3b82f6' : '#e0504a'
    const sel = this.selected.has(u.id) && !ghost
    const k = this.canvas.width / FW
    if (!ghost) {
      // shadow
      g.fillStyle = 'rgba(20,30,10,0.35)'
      g.beginPath(); g.ellipse(x + r * 0.12, y + r * 0.22, r * 1.05, r * 0.95, 0, 0, 7); g.fill()
      // charge aura
      if (u.charging) {
        const gr = g.createRadialGradient(x, y, r * 0.6, x, y, r * 2.1)
        const c = u.side === 0 ? '120,230,255' : '255,160,90'
        gr.addColorStop(0, `rgba(${c},0.9)`); gr.addColorStop(1, `rgba(${c},0)`)
        g.fillStyle = gr
        g.beginPath(); g.arc(x, y, r * 2.1, 0, 7); g.fill()
        // speed streaks behind
        const a = Math.atan2(u.vx, u.vy)
        g.strokeStyle = `rgba(${c},0.8)`
        g.lineWidth = k * 0.35
        for (let i = -1; i <= 1; i++) {
          const ox = Math.cos(a) * i * r * 0.5, oy = -Math.sin(a) * i * r * 0.5
          g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox - Math.sin(a) * r * 2.2, y + oy - Math.cos(a) * r * 2.2); g.stroke()
        }
      }
      // spear wall
      if (canPike(u) && this.battle.pikeReady(u)) {
        const pm = this.battle.mul(u, 'pike')
        const R = r + (4.5 * pm) * k * 0.55
        g.fillStyle = u.side === 0 ? 'rgba(255,230,160,0.95)' : 'rgba(255,190,150,0.95)'
        g.strokeStyle = 'rgba(60,40,20,0.6)'
        g.lineWidth = k * 0.15
        const n = 12
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + t * 0.4
          g.beginPath()
          g.moveTo(x + Math.cos(a - 0.12) * (r + k * 0.3), y + Math.sin(a - 0.12) * (r + k * 0.3))
          g.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R)
          g.lineTo(x + Math.cos(a + 0.12) * (r + k * 0.3), y + Math.sin(a + 0.12) * (r + k * 0.3))
          g.closePath(); g.fill(); g.stroke()
        }
      }
      if (u.invT > 0 && u.dodgeCd > 10) {
        g.strokeStyle = `rgba(140,240,255,${0.6 + Math.sin(t * 30) * 0.4})`
        g.lineWidth = k * 0.8
        g.beginPath(); g.arc(x, y, r * 1.35, 0, 7); g.stroke()
      }
    }
    // selection
    if (sel) {
      g.strokeStyle = `rgba(255,232,120,${0.75 + Math.sin(t * 8) * 0.25})`
      g.lineWidth = k * 0.7
      g.beginPath(); g.arc(x, y, r * 1.28, 0, 7); g.stroke()
    }
    // portrait
    g.save()
    g.beginPath(); g.arc(x, y, r, 0, 7); g.closePath()
    const bgc = g.createRadialGradient(x, y - r * 0.3, 0, x, y, r)
    bgc.addColorStop(0, u.side === 0 ? '#e8f3ff' : '#ffe9e4'); bgc.addColorStop(1, u.side === 0 ? '#9cc4f5' : '#f2a49a')
    g.fillStyle = bgc
    g.fill()
    g.clip()
    const p = this.portraits[u.sp]
    if (p) g.drawImage(p.canvas, x - r * 1.05, y - r * 1.05, r * 2.1, r * 2.1)
    if (u.flash > 0) { g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(x - r, y - r, r * 2, r * 2) }
    if (u.stunT > 0) { g.fillStyle = 'rgba(60,40,90,0.35)'; g.fillRect(x - r, y - r, r * 2, r * 2) }
    g.restore()
    // team ring + hp arc
    g.strokeStyle = team
    g.lineWidth = k * 0.65
    g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke()
    if (!ghost) {
      const f = Math.max(0, u.hp / u.maxHp)
      g.strokeStyle = 'rgba(30,20,10,0.55)'
      g.lineWidth = k * 0.6
      g.beginPath(); g.arc(x, y, r + k * 0.7, 0, 7); g.stroke()
      g.strokeStyle = f > 0.5 ? '#5ad15a' : f > 0.25 ? '#f2c14e' : '#ff5a4a'
      g.beginPath(); g.arc(x, y, r + k * 0.7, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); g.stroke()
      // type badge
      this.drawTypeBadge(g, u, x + r * 0.72, y + r * 0.72, Math.max(k * 1.15, r * 0.34))
      // facing pip
      g.fillStyle = team
      const fa = u.face
      g.beginPath()
      g.arc(x + Math.sin(fa) * (r + k * 1.4), y + Math.cos(fa) * (r + k * 1.4), k * 0.45, 0, 7)
      g.fill()
      if (u.stunT > 0) {
        g.fillStyle = '#ffe066'
        for (let i = 0; i < 3; i++) { const a = t * 5 + (i * Math.PI * 2) / 3; g.beginPath(); g.arc(x + Math.cos(a) * r * 0.8, y - r * 0.9 + Math.sin(a) * r * 0.25, k * 0.5, 0, 7); g.fill() }
      }
      if (this.hover === u && !sel) {
        g.strokeStyle = 'rgba(255,255,255,0.7)'
        g.lineWidth = k * 0.3
        g.beginPath(); g.arc(x, y, r * 1.2, 0, 7); g.stroke()
      }
    }
  }

  drawTypeBadge(g, u, x, y, r) {
    const type = u.type
    g.fillStyle = '#fff6e6'
    g.strokeStyle = '#3a2a20'
    g.lineWidth = r * 0.18
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke()
    g.strokeStyle = '#3a2a20'
    g.fillStyle = '#3a2a20'
    g.lineWidth = r * 0.22
    g.lineCap = 'round'
    const s = r * 0.55
    g.beginPath()
    if (type === 'spear') { g.moveTo(x - s, y + s); g.lineTo(x + s * 0.6, y - s * 0.6); g.stroke(); g.beginPath(); g.moveTo(x + s, y - s); g.lineTo(x + s * 0.2, y - s * 0.75); g.lineTo(x + s * 0.75, y - s * 0.2); g.closePath(); g.fill() }
    else if (type === 'cav') { g.moveTo(x - s, y - s * 0.7); g.lineTo(x - s * 0.1, y); g.lineTo(x - s, y + s * 0.7); g.moveTo(x, y - s * 0.7); g.lineTo(x + s * 0.9, y); g.lineTo(x, y + s * 0.7); g.stroke() }
    else if (type === 'archer') { g.arc(x - s * 0.3, y, s, -1.1, 1.1); g.stroke(); g.beginPath(); g.moveTo(x - s * 0.6, y); g.lineTo(x + s, y); g.stroke() }
    else if (type === 'giant') { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; i ? g.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s) : g.moveTo(x + Math.cos(a) * s, y + Math.sin(a) * s) } g.closePath(); g.fill() }
    else { g.moveTo(x - s * 0.7, y + s * 0.7); g.lineTo(x + s * 0.7, y - s * 0.7); g.moveTo(x + s * 0.7, y + s * 0.7); g.lineTo(x - s * 0.7, y - s * 0.7); g.stroke() }
    // learned attack methods as small dots
    let i = 0
    for (const tr of u.traits) { g.fillStyle = TRAIT_COL[tr] || '#fff'; g.beginPath(); g.arc(x - r * 1.6 - i * r * 0.9, y + r * 0.2, r * 0.38, 0, 7); g.fill(); i++ }
    void canCharge
  }
}

const TRAIT_COL = { shoot: '#5aa7f0', charge: '#38c6d9', pike: '#f2a23a', trample: '#b98a5a', thorns: '#8a5a3b', regen: '#e85d8a', siege: '#e07b39' }
