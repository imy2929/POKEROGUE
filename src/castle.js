// Stylized toy-diorama stone castles: crenellated curtain walls, round gatehouse towers with flared shingle
// roofs, an arched gate with portcullis, corner towers, a tall keep with turrets, hanging banners, glowing
// windows and gate braziers. Stone pieces are merged into a few draw calls (world-unit UVs + baked AO).
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const TEX_M = 4.8 // metres covered by one repeat of the stone texture

function mulberry(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ------------------------------------------------------------------ procedural textures
function rrect(g, x, y, w, h, r) {
  g.beginPath()
  g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r)
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r)
  g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y)
  g.closePath()
}

function stoneTextures(seed) {
  const S = 512
  const c = document.createElement('canvas'); c.width = c.height = S
  const b = document.createElement('canvas'); b.width = b.height = S
  const g = c.getContext('2d'), bg = b.getContext('2d')
  const rnd = mulberry(seed)
  g.fillStyle = '#5a554e'; g.fillRect(0, 0, S, S)
  bg.fillStyle = '#000'; bg.fillRect(0, 0, S, S)
  const rows = 8, rh = S / rows
  for (let r = 0; r < rows; r++) {
    const bw = S / 4
    const off = (r % 2) * bw * 0.5 + (rnd() - 0.5) * 10
    for (let k = -1; k < 5; k++) {
      const w = bw * (0.8 + rnd() * 0.35)
      const x = off + k * bw + (bw - w) * 0.5
      const y = r * rh
      const l = 168 + Math.floor(rnd() * 62)
      const warm = Math.floor(rnd() * 10)
      for (const [ctx, dx] of [[g, 0], [g, S], [g, -S]]) {
        rrect(ctx, x + 4 + dx, y + 4, w - 8, rh - 8, 12)
        const gr = ctx.createLinearGradient(0, y, 0, y + rh)
        gr.addColorStop(0, `rgb(${l + 14},${l + 12 - warm},${l + 6 - warm})`)
        gr.addColorStop(1, `rgb(${l - 26},${l - 28 - warm},${l - 32 - warm})`)
        ctx.fillStyle = gr
        ctx.fill()
      }
      for (const dx of [0, S, -S]) {
        rrect(bg, x + 4 + dx, y + 4, w - 8, rh - 8, 12)
        const gr = bg.createLinearGradient(0, y + 4, 0, y + rh - 4)
        gr.addColorStop(0, '#d8d8d8'); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(1, '#b0b0b0')
        bg.fillStyle = gr
        bg.fill()
      }
    }
  }
  // speckles, chips and moss stains
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * S, y = rnd() * S, s = 1 + rnd() * 2.5
    g.fillStyle = rnd() < 0.5 ? 'rgba(40,36,30,0.25)' : 'rgba(255,250,240,0.18)'
    g.fillRect(x, y, s, s)
  }
  for (let i = 0; i < 14; i++) {
    const x = rnd() * S, y = S * 0.55 + rnd() * S * 0.45, r = 20 + rnd() * 50
    const gr = g.createRadialGradient(x, y, 0, x, y, r)
    gr.addColorStop(0, 'rgba(84,104,52,0.35)'); gr.addColorStop(1, 'rgba(84,104,52,0)')
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.anisotropy = 8
  const bump = new THREE.CanvasTexture(b)
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping
  return { map, bump }
}

function shingleTexture(seed) {
  const S = 256
  const c = document.createElement('canvas'); c.width = c.height = S
  const g = c.getContext('2d')
  const rnd = mulberry(seed)
  g.fillStyle = '#4a4a4a'; g.fillRect(0, 0, S, S)
  const rows = 6, rh = S / rows, cols = 6, cw = S / cols
  for (let r = rows - 1; r >= 0; r--) {
    const off = (r % 2) * cw * 0.5
    for (let k = -1; k <= cols; k++) {
      const x = off + k * cw, y = r * rh
      const l = 200 + Math.floor(rnd() * 55)
      g.beginPath()
      g.moveTo(x + 2, y)
      g.lineTo(x + cw - 2, y)
      g.lineTo(x + cw - 2, y + rh * 0.55)
      g.quadraticCurveTo(x + cw - 2, y + rh + 6, x + cw * 0.5, y + rh + 6)
      g.quadraticCurveTo(x + 2, y + rh + 6, x + 2, y + rh * 0.55)
      g.closePath()
      const gr = g.createLinearGradient(0, y, 0, y + rh + 6)
      gr.addColorStop(0, `rgb(${l - 70},${l - 70},${l - 70})`)
      gr.addColorStop(0.75, `rgb(${l},${l},${l})`)
      gr.addColorStop(1, `rgb(${l - 40},${l - 40},${l - 40})`)
      g.fillStyle = gr
      g.fill()
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 4
  return t
}

function woodTexture(seed) {
  const S = 256
  const c = document.createElement('canvas'); c.width = c.height = S
  const g = c.getContext('2d')
  const rnd = mulberry(seed)
  const planks = 5, pw = S / planks
  for (let i = 0; i < planks; i++) {
    const l = 150 + Math.floor(rnd() * 50)
    g.fillStyle = `rgb(${l},${Math.floor(l * 0.72)},${Math.floor(l * 0.5)})`
    g.fillRect(i * pw, 0, pw, S)
    g.strokeStyle = 'rgba(60,35,20,0.35)'
    for (let k = 0; k < 7; k++) {
      g.lineWidth = 1 + rnd()
      g.beginPath()
      const x = i * pw + 4 + rnd() * (pw - 8)
      g.moveTo(x, 0)
      g.bezierCurveTo(x + (rnd() - 0.5) * 8, S * 0.3, x + (rnd() - 0.5) * 8, S * 0.7, x + (rnd() - 0.5) * 6, S)
      g.stroke()
    }
    g.fillStyle = 'rgba(30,18,10,0.85)'
    g.fillRect(i * pw, 0, 3, S)
  }
  // iron bands with rivets
  for (const y of [S * 0.18, S * 0.78]) {
    g.fillStyle = '#2e2b2a'; g.fillRect(0, y, S, 16)
    g.fillStyle = '#6a6460'
    for (let x = 10; x < S; x += 26) { g.beginPath(); g.arc(x, y + 8, 3, 0, 7); g.fill() }
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function bannerTexture(colorHex) {
  const W = 128, H = 320
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d')
  const col = '#' + new THREE.Color(colorHex).getHexString()
  g.fillStyle = col; g.fillRect(0, 0, W, H)
  // swallow-tail cut
  g.globalCompositeOperation = 'destination-out'
  g.beginPath(); g.moveTo(W * 0.5, H - 46); g.lineTo(W * 0.2, H); g.lineTo(W * 0.8, H); g.closePath(); g.fill()
  g.globalCompositeOperation = 'source-over'
  g.strokeStyle = '#f2b134'; g.lineWidth = 9
  g.beginPath(); g.moveTo(6, 0); g.lineTo(6, H - 18); g.moveTo(W - 6, 0); g.lineTo(W - 6, H - 18); g.stroke()
  g.fillStyle = '#f2b134'; g.fillRect(0, 0, W, 22)
  // emblem: cream paw / flower roundel
  g.fillStyle = '#fff6e6'
  g.beginPath(); g.arc(W / 2, 130, 34, 0, 7); g.fill()
  g.fillStyle = col
  g.beginPath(); g.arc(W / 2, 140, 14, 0, 7); g.fill()
  for (let i = 0; i < 4; i++) {
    const a = -Math.PI * 0.85 + i * (Math.PI * 0.7 / 3)
    g.beginPath(); g.arc(W / 2 + Math.cos(a) * 22, 136 + Math.sin(a) * 22, 7, 0, 7); g.fill()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function flameTexture() {
  const S = 64
  const c = document.createElement('canvas'); c.width = c.height = S
  const g = c.getContext('2d')
  const gr = g.createRadialGradient(S / 2, S * 0.62, 0, S / 2, S * 0.55, S * 0.48)
  gr.addColorStop(0, 'rgba(255,250,220,1)')
  gr.addColorStop(0.3, 'rgba(255,190,80,0.95)')
  gr.addColorStop(0.65, 'rgba(255,90,20,0.55)')
  gr.addColorStop(1, 'rgba(255,40,0,0)')
  g.fillStyle = gr
  g.beginPath()
  g.moveTo(S / 2, 2)
  g.bezierCurveTo(S * 0.85, S * 0.45, S * 0.95, S * 0.95, S / 2, S - 2)
  g.bezierCurveTo(S * 0.05, S * 0.95, S * 0.15, S * 0.45, S / 2, 2)
  g.fill()
  return new THREE.CanvasTexture(c)
}

// ------------------------------------------------------------------ geometry helpers
const _c = new THREE.Color()
// Bake world-unit UVs (box projection, or cylindrical around (cx, cz)), tint & height AO into a non-indexed geometry
function piece(geo, tintHex, { cyl = null, ao = [0, 3.2, 0.5], uvScale = TEX_M } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo
  g.computeVertexNormals()
  const p = g.attributes.position, n = g.attributes.normal
  const uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i))
    let u, v
    if (ay > 0.6) { u = x; v = z } else if (cyl) { u = Math.atan2(z - cyl.z, x - cyl.x) * cyl.r; v = y } else if (ax >= az) { u = z; v = y } else { u = x; v = y }
    uv[i * 2] = u / uvScale; uv[i * 2 + 1] = v / uvScale
  }
  if (cyl) {
    // fix the atan2 seam per triangle
    const C = (Math.PI * 2 * cyl.r) / uvScale
    for (let t = 0; t < p.count; t += 3) {
      const us = [uv[t * 2], uv[t * 2 + 2], uv[t * 2 + 4]]
      if (Math.max(...us) - Math.min(...us) > C * 0.5) for (let k = 0; k < 3; k++) if (us[k] < 0) uv[(t + k) * 2] += C
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  const col = new Float32Array(p.count * 3)
  _c.setHex(tintHex)
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    const k = THREE.MathUtils.smoothstep(y, ao[0], ao[1])
    const a = ao[2] + (1 - ao[2]) * k
    col[i * 3] = _c.r * a; col[i * 3 + 1] = _c.g * a; col[i * 3 + 2] = _c.b * a
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}

function box(w, h, d, x, y, z, ry = 0) {
  const g = new THREE.BoxGeometry(w, h, d)
  if (ry) g.rotateY(ry)
  g.translate(x, y + h / 2, z)
  return g
}
function cyl(rt, rb, h, x, y, z, seg = 20) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, false)
  g.translate(x, y + h / 2, z)
  return g
}
// flared "witch hat" roof via lathe
function roofGeo(r, h, x, y, z, seg = 20) {
  const pts = [new THREE.Vector2(0.01, -0.35), new THREE.Vector2(r * 1.24, -0.35), new THREE.Vector2(r * 1.3, -0.05)]
  for (let i = 1; i <= 12; i++) {
    const t = i / 12
    pts.push(new THREE.Vector2(Math.max(0.04, r * 1.22 * Math.pow(1 - t, 1.45)), h * t))
  }
  const g = new THREE.LatheGeometry(pts.reverse(), seg)
  g.translate(x, y, z)
  return g
}
function merlonRing(list, r, y, x, z, n, w = 1.05, h = 1.2, d = 0.7) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const g = new THREE.BoxGeometry(w, h, d)
    g.rotateY(-a + Math.PI / 2)
    g.translate(x + Math.cos(a) * r, y + h / 2, z + Math.sin(a) * r)
    list.push(g)
  }
}
function archShape(w, h) {
  // rectangle with semicircular top, base at y = 0
  const r = w / 2, s = new THREE.Shape()
  s.moveTo(-r, 0); s.lineTo(-r, h - r); s.absarc(0, h - r, r, Math.PI, 0, true); s.lineTo(r, 0); s.lineTo(-r, 0)
  return s
}

// ------------------------------------------------------------------ castle
// side = 1 → player (z = +), -1 → enemy (z = -). biome: BIOME entry (night → lit windows)
export function buildCastle({ color, side, biome = {}, seed = 1 }) {
  const g = new THREE.Group()
  const rnd = mulberry(seed * 977 + (side > 0 ? 11 : 37))
  const z0 = side * 69
  const fz = -side // direction toward the battlefield
  const night = !!biome.night
  const stoneTint = 0xd9d0c0, stoneDark = 0xa69c8c, trim = 0xeae2d2
  const teamC = new THREE.Color(color)

  const stoneList = [], roofList = [], woodList = [], ironList = [], winList = [], goldList = [], ringList = []
  const S = (geo, tint = stoneTint, opts) => stoneList.push(piece(geo, tint, opts))

  // ---------------- curtain walls with plinth, wall-walk, merlons and buttresses
  const WH = 7.6, WT = 2.8
  for (const sx of [-1, 1]) {
    const x0 = 15.5, x1 = 60, cx = sx * (x0 + x1) / 2, len = x1 - x0
    S(box(len, 1.1, WT + 1.0, cx, 0, z0), stoneDark)
    S(box(len, WH, WT, cx, 0, z0))
    S(box(len, 0.45, WT + 0.5, cx, WH - 0.2, z0), trim) // string course / walkway lip
    // front + rear merlons
    for (let x = x0 + 1.2; x < x1 - 0.6; x += 2.5) {
      S(box(1.4, 1.35, 0.75, sx * x, WH + 0.25, z0 + fz * (WT / 2 - 0.2)), stoneTint, { ao: [WH, WH + 1.6, 0.85] })
      S(box(1.4, 0.9, 0.6, sx * x, WH + 0.25, z0 - fz * (WT / 2 - 0.15)), stoneTint, { ao: [WH, WH + 1.6, 0.85] })
    }
    // buttresses
    for (let x = x0 + 9; x < x1 - 4; x += 11) S(box(1.8, WH - 1.2, 1.4, sx * x, 0, z0 + fz * (WT / 2 + 0.6)), stoneDark)
  }

  // ---------------- gatehouse: arched gate block between two round towers
  const GW = 22, GH = 11.5, GT = 5.0
  {
    const shape = new THREE.Shape()
    shape.moveTo(-GW / 2, 0); shape.lineTo(GW / 2, 0); shape.lineTo(GW / 2, GH); shape.lineTo(-GW / 2, GH); shape.lineTo(-GW / 2, 0)
    const hole = archShape(7.2, 8.6)
    shape.holes.push(new THREE.Path(hole.getPoints(24)))
    const eg = new THREE.ExtrudeGeometry(shape, { depth: GT, bevelEnabled: false, curveSegments: 16 })
    eg.translate(0, 0, -GT / 2)
    eg.translate(0, 0, z0)
    S(eg)
    // arch voussoir trim
    const ring = new THREE.Shape()
    ring.absarc(0, 8.6 - 3.6, 4.5, 0, Math.PI, false)
    ring.lineTo(-3.6, 8.6 - 3.6)
    ring.absarc(0, 8.6 - 3.6, 3.6, Math.PI, 0, true)
    ring.lineTo(4.5, 8.6 - 3.6)
    const rg = new THREE.ExtrudeGeometry(ring, { depth: 0.5, bevelEnabled: false, curveSegments: 16 })
    rg.translate(0, 0, z0 + fz * (GT / 2) + (fz > 0 ? 0 : -0.5))
    S(rg, trim, { ao: [0, 1, 1] })
    // parapet & merlons on top of the gatehouse
    S(box(GW + 1, 0.5, GT + 0.8, 0, GH, z0), trim)
    for (let x = -GW / 2 + 1; x <= GW / 2 - 1; x += 2.4) S(box(1.3, 1.4, 0.8, x, GH + 0.5, z0 + fz * (GT / 2)), stoneTint, { ao: [GH, GH + 1.8, 0.85] })
    // door (closed, planks) and raised portcullis
    const door = new THREE.ExtrudeGeometry(archShape(7.2, 8.6), { depth: 0.5, bevelEnabled: false, curveSegments: 16 })
    door.translate(0, 0, z0 + fz * 0.6)
    const dpos = door.attributes.position
    const duv = new Float32Array(dpos.count * 2)
    for (let i = 0; i < dpos.count; i++) { duv[i * 2] = (dpos.getX(i) + 3.6) / 7.2; duv[i * 2 + 1] = dpos.getY(i) / 8.6 }
    door.setAttribute('uv', new THREE.BufferAttribute(duv, 2))
    woodList.push(door)
    for (let x = -3.2; x <= 3.21; x += 0.8) ironList.push(box(0.16, 5.4, 0.16, x, 5.0, z0 + fz * 1.5))
    for (let y = 5.4; y <= 10; y += 0.9) ironList.push(box(7.2, 0.16, 0.16, 0, y, z0 + fz * 1.5))
    // team shield over the arch
    const sh = new THREE.Shape()
    sh.moveTo(-1.6, 1.4); sh.lineTo(1.6, 1.4); sh.lineTo(1.6, 0); sh.quadraticCurveTo(1.5, -1.6, 0, -2.2); sh.quadraticCurveTo(-1.5, -1.6, -1.6, 0); sh.lineTo(-1.6, 1.4)
    const shield = new THREE.ExtrudeGeometry(sh, { depth: 0.35, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.1, bevelSegments: 2 })
    shield.translate(0, 9.9, z0 + fz * (GT / 2 + 0.2) + (fz > 0 ? 0 : -0.35))
    g.userData._shield = shield
  }
  // round gate towers
  const towerAt = (tx, tz, r, h, roofH, withRoof) => {
    S(cyl(r * 1.12, r * 1.18, 1.2, tx, 0, tz, 22), stoneDark, { cyl: { x: tx, z: tz, r: r * 1.15 } })
    S(cyl(r, r * 1.08, h, tx, 0, tz, 22), stoneTint, { cyl: { x: tx, z: tz, r } })
    S(cyl(r * 1.2, r * 1.02, 0.9, tx, h, tz, 22), trim, { cyl: { x: tx, z: tz, r: r * 1.1 }, ao: [0, 1, 1] }) // corbel ring
    if (withRoof) {
      S(cyl(r * 1.14, r * 1.14, 2.2, tx, h + 0.9, tz, 22), stoneTint, { cyl: { x: tx, z: tz, r: r * 1.14 }, ao: [h, h + 3, 0.75] })
      roofList.push(roofGeo(r * 1.08, roofH, tx, h + 3.1, tz, 22))
      goldList.push(cyl(0.12, 0.12, 2.2, tx, h + 3.1 + roofH - 0.2, tz, 6))
      const ball = new THREE.SphereGeometry(0.42, 12, 8); ball.translate(tx, h + 3.1 + roofH + 0.1, tz); goldList.push(ball)
    } else {
      merlonRing(ringList, r * 1.08, h + 0.9, tx, tz, 10)
    }
    // windows facing the battlefield (and sides)
    for (const [a, wy] of [[0, h * 0.55], [0.85, h * 0.32], [-0.85, h * 0.32], [0, h + 1.5]]) {
      if (!withRoof && wy > h) continue
      const ang = Math.atan2(fz, 0) + a
      const rr = (wy > h ? r * 1.14 : r * 1.04) + 0.06
      const wg = new THREE.ShapeGeometry(archShape(0.9, 1.7), 8)
      wg.rotateY(Math.PI / 2 - ang)
      wg.translate(tx + Math.cos(ang) * rr, wy, tz + Math.sin(ang) * rr)
      winList.push(wg)
    }
  }
  towerAt(-12.5, z0, 4.2, 14, 8.5, true)
  towerAt(12.5, z0, 4.2, 14, 8.5, true)
  towerAt(-61, z0, 3.6, 10.5, 0, false)
  towerAt(61, z0, 3.6, 10.5, 0, false)

  // ---------------- keep behind the gate
  const kz = z0 - fz * 15, KW = 11, KH = 19
  S(box(KW + 1.2, 1.2, KW + 1.2, 0, 0, kz), stoneDark)
  S(box(KW, KH, KW, 0, 0, kz))
  S(box(KW + 1.0, 0.7, KW + 1.0, 0, KH, kz), trim, { ao: [0, 1, 1] })
  {
    const pr = new THREE.ConeGeometry(KW * 0.82, 9, 4, 1, true)
    pr.rotateY(Math.PI / 4)
    pr.translate(0, KH + 0.7 + 4.5, kz)
    roofList.push(pr)
    goldList.push(cyl(0.14, 0.14, 3.0, 0, KH + 9.2, kz, 6))
  }
  for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const tx = cx * KW / 2, tz = kz + cz * KW / 2
    S(cyl(1.6, 1.3, 3.4, tx, KH - 1.5, tz, 14), stoneTint, { cyl: { x: tx, z: tz, r: 1.5 }, ao: [KH - 2, KH, 0.8] })
    roofList.push(roofGeo(1.55, 4.2, tx, KH + 1.9, tz, 14))
  }
  for (const [wx, wy] of [[-3, 8], [3, 8], [0, 13.5], [-3, 3.5], [3, 3.5]]) {
    const wg = new THREE.ShapeGeometry(archShape(1.3, 2.3), 8)
    if (fz < 0) wg.rotateY(Math.PI)
    wg.translate(wx, wy, kz + fz * (KW / 2 + 0.05))
    winList.push(wg)
  }

  // ---------------- materials & merged meshes
  const st = stoneTextures(seed * 7 + 3)
  const stoneMat = new THREE.MeshStandardMaterial({ map: st.map, bumpMap: st.bump, bumpScale: 1.6, vertexColors: true, roughness: 0.92, metalness: 0.0 })
  for (const r of ringList) stoneList.push(piece(r, stoneTint, { ao: [9, 12, 0.85] }))
  const stoneMesh = new THREE.Mesh(mergeGeometries(stoneList), stoneMat)
  stoneMesh.castShadow = stoneMesh.receiveShadow = true
  g.add(stoneMesh)

  const shTex = shingleTexture(seed * 13 + 5)
  shTex.repeat.set(10, 4)
  const roofCol = teamC.clone().multiplyScalar(0.95)
  const roofMat = new THREE.MeshStandardMaterial({ map: shTex, color: roofCol, roughness: 0.7, side: THREE.DoubleSide })
  const roofMesh = new THREE.Mesh(mergeGeometries(roofList.map((r) => (r.index ? r.toNonIndexed() : r)).map((r) => { r.deleteAttribute('normal'); r.computeVertexNormals(); return r })), roofMat)
  roofMesh.castShadow = roofMesh.receiveShadow = true
  g.add(roofMesh)

  const woodMat = new THREE.MeshStandardMaterial({ map: woodTexture(seed + 2), roughness: 0.85 })
  const doorMesh = new THREE.Mesh(woodList[0], woodMat)
  doorMesh.castShadow = doorMesh.receiveShadow = true
  g.add(doorMesh)

  const ironMat = new THREE.MeshStandardMaterial({ color: 0x2b2a2c, roughness: 0.55, metalness: 0.6 })
  const iron = new THREE.Mesh(mergeGeometries(ironList.map((x) => x.toNonIndexed())), ironMat)
  iron.castShadow = true
  g.add(iron)

  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf2b134, roughness: 0.35, metalness: 0.7, emissive: 0x3a2400 })
  g.add(new THREE.Mesh(mergeGeometries(goldList.map((x) => x.toNonIndexed())), goldMat))

  const shieldMat = new THREE.MeshStandardMaterial({ color: teamC, roughness: 0.5, metalness: 0.15 })
  const shieldMesh = new THREE.Mesh(g.userData._shield, shieldMat)
  delete g.userData._shield
  g.add(shieldMesh)
  const star = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i / 10) * Math.PI * 2, rr = i % 2 ? 0.42 : 1.0
    i ? star.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : star.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
  }
  const starG = new THREE.ExtrudeGeometry(star, { depth: 0.2, bevelEnabled: false })
  starG.translate(0, 9.7, z0 + fz * (GT / 2 + 0.75) + (fz > 0 ? 0 : -0.2))
  g.add(new THREE.Mesh(starG, new THREE.MeshStandardMaterial({ color: 0xfff6e6, roughness: 0.4, emissive: 0x2a2418 })))

  const winMat = new THREE.MeshStandardMaterial({
    color: 0x2a1c14, roughness: 0.6, side: THREE.DoubleSide,
    emissive: new THREE.Color(0xffa648), emissiveIntensity: night ? 2.6 : 0.35,
  })
  g.add(new THREE.Mesh(mergeGeometries(winList.map((x) => x.toNonIndexed())), winMat))

  // ---------------- banners hanging from the wall + flags on towers
  const banTex = bannerTexture(color)
  const banMat = new THREE.MeshStandardMaterial({ map: banTex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.75 })
  const banGeo = new THREE.PlaneGeometry(3.1, 6.6, 1, 6)
  banGeo.translate(0, -3.3, 0)
  for (const x of [-49, -38.5, -27, 27, 38.5, 49]) {
    const m = new THREE.Mesh(banGeo, banMat)
    m.position.set(x, WH - 0.1, z0 + fz * (WT / 2 + 0.12))
    m.rotation.y = fz > 0 ? 0 : Math.PI
    m.userData.banner = true
    m.castShadow = true
    g.add(m)
  }
  const flagMat = new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.7 })
  const flagGeo = new THREE.BufferGeometry()
  flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 3.4, -0.9, 0, 0, -1.9, 0], 3))
  flagGeo.computeVertexNormals()
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x5a3e2a, roughness: 0.8 })
  const flagSpots = [[-12.5, 14 + 3.1 + 8.5 + 2.0], [12.5, 14 + 3.1 + 8.5 + 2.0], [-61, 11.4 + 4], [61, 11.4 + 4], [0, KH + 12]]
  for (const [fx, fy] of flagSpots) {
    const fzp = Math.abs(fx) < 1 ? kz : z0
    if (Math.abs(fx) > 50) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 5, 6), poleMat)
      pole.position.set(fx, fy - 2.5, fzp)
      g.add(pole)
    }
    const flag = new THREE.Mesh(flagGeo, flagMat)
    flag.position.set(fx, fy, fzp)
    flag.userData.flag = true
    flag.scale.setScalar(Math.abs(fx) < 1 ? 1.5 : 1.15)
    g.add(flag)
  }

  // ---------------- braziers flanking the gate
  const fires = []
  const flameTex = flameTexture()
  const flameMat = new THREE.SpriteMaterial({ map: flameTex, color: 0xffc070, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })
  for (const sx of [-1, 1]) {
    const bx = sx * 6.2, bz = z0 + fz * (GT / 2 + 1.6)
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.45, 0.7, 10), ironMat)
    bowl.position.set(bx, 3.3, bz)
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 3.0, 6), ironMat)
    leg.position.set(bx, 1.5, bz)
    const fl = new THREE.Sprite(flameMat)
    fl.position.set(bx, 4.4, bz)
    fl.scale.set(1.8, 2.4, 1)
    g.add(bowl, leg, fl)
    fires.push({ sprite: fl, x: bx, y: 4.2, z: bz, ph: rnd() * 10 })
  }

  g.userData.base = g.position.clone()
  g.userData.shake = 0
  g.userData.z = z0
  g.userData.fires = fires
  g.userData.textures = [st.map, st.bump, shTex, woodMat.map, banTex, flameTex]
  return g
}

// Per-frame castle animation: banners sway, flags flutter, braziers flicker & shed embers
export function animateCastle(f, t, realDt, glow, color) {
  for (const ch of f.children) {
    if (ch.userData.flag) ch.rotation.y = Math.sin(t * 2.5 + ch.position.x) * 0.3
    else if (ch.userData.banner) ch.rotation.x = Math.sin(t * 1.6 + ch.position.x * 0.7) * 0.06 + 0.02
  }
  const fires = f.userData.fires
  if (!fires) return
  for (const fi of fires) {
    const k = 1 + Math.sin(t * 13 + fi.ph) * 0.08 + Math.sin(t * 23 + fi.ph * 2) * 0.06
    fi.sprite.scale.set(1.8 * (2 - k), 2.4 * k, 1)
    if (glow && Math.random() < realDt * 9) {
      glow.emit(fi.x + (Math.random() - 0.5) * 0.6, fi.y + 0.8, fi.z + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.8, 2.2 + Math.random() * 2, (Math.random() - 0.5) * 0.8, color, 0.45, 0.9 + Math.random() * 0.6, -0.6)
    }
  }
}
