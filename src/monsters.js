// Procedural toy monsters: rounded clay-like parts merged per articulated group, animated in code.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const SPH = new THREE.SphereGeometry(1, 26, 18)
const SPH_LO = new THREE.SphereGeometry(1, 14, 10)
const HEMI = new THREE.SphereGeometry(1, 26, 12, 0, Math.PI * 2, 0, Math.PI / 2)
const ICO = new THREE.IcosahedronGeometry(1, 1)
const UP = new THREE.Vector3(0, 1, 0)

let grainTex = null
function grain() {
  if (grainTex) return grainTex
  const S = 256
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')
  g.fillStyle = '#c8c8c8'
  g.fillRect(0, 0, S, S)
  // Soft brushed micro-fur / plush weave strokes so monsters have tactile surface depth instead of flat plastic!
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * S, y = Math.random() * S
    const v = 155 + Math.floor(Math.random() * 95)
    g.strokeStyle = `rgba(${v},${v},${v},0.38)`
    g.lineWidth = 0.8 + Math.random() * 1.3
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + (Math.random() - 0.5) * 3.5, y + 3 + Math.random() * 5)
    g.stroke()
  }
  grainTex = new THREE.CanvasTexture(c)
  grainTex.wrapS = grainTex.wrapT = THREE.RepeatWrapping
  grainTex.repeat.set(4, 4)
  return grainTex
}

function clay(hex, extra = {}) {
  const tex = grain()
  return new THREE.MeshStandardMaterial({
    color: hex,
    roughness: 0.72,
    metalness: 0.03,
    roughnessMap: tex,
    bumpMap: tex,
    bumpScale: 0.026,
    ...extra,
  })
}

class Builder {
  constructor() {
    this.root = new THREE.Group()
    this.g = { root: this.root }
    this.mats = {}
  }
  mat(key, hex, extra) {
    if (!this.mats[key]) this.mats[key] = clay(hex, extra)
    return this.mats[key]
  }
  group(name, parent = 'root', pos = [0, 0, 0]) {
    const gr = new THREE.Group()
    gr.position.set(...pos)
    gr.userData.base = gr.position.clone()
    this.g[parent].add(gr)
    this.g[name] = gr
    return gr
  }
  mesh(parent, geo, mat, pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0]) {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(...pos)
    m.scale.set(...scale)
    m.rotation.set(...rot)
    this.g[parent].add(m)
    return m
  }
  ell(parent, mat, pos, s, rot) { return this.mesh(parent, SPH, mat, pos, s, rot) }
  ball(parent, mat, pos, r) { return this.mesh(parent, SPH_LO, mat, pos, [r, r, r]) }
  rock(parent, mat, pos, s, rot) { return this.mesh(parent, ICO, mat, pos, s, rot) }
  cone(parent, mat, pos, r, h, dir = [0, 1, 0]) {
    const geo = new THREE.ConeGeometry(r, h, 12, 1)
    geo.translate(0, h / 2, 0)
    const m = new THREE.Mesh(geo, mat)
    m.position.set(...pos)
    m.quaternion.setFromUnitVectors(UP, new THREE.Vector3(...dir).normalize())
    this.g[parent].add(m)
    return m
  }
  cyl(parent, mat, pos, r1, r2, h, rot = [0, 0, 0]) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 12, 1), mat)
    m.position.set(...pos)
    m.rotation.set(...rot)
    this.g[parent].add(m)
    return m
  }
  torus(parent, mat, pos, R, r, rot = [0, 0, 0], arc = Math.PI * 2) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(R, r, 10, 28, arc), mat)
    m.position.set(...pos)
    m.rotation.set(...rot)
    this.g[parent].add(m)
    return m
  }
  tube(parent, mat, pts, r, taper = false) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)))
    const geo = new THREE.TubeGeometry(curve, 24, r, 10, false)
    if (taper) {
      // shrink towards the end
      const pos = geo.attributes.position
      const v = new THREE.Vector3()
      const segs = 25, radial = 11
      for (let i = 0; i < segs; i++) {
        const t = i / (segs - 1)
        const c = curve.getPointAt(t)
        const k = 1 - t * 0.65
        for (let j = 0; j < radial; j++) {
          const idx = i * radial + j
          v.fromBufferAttribute(pos, idx).sub(c).multiplyScalar(k).add(c)
          pos.setXYZ(idx, v.x, v.y, v.z)
        }
      }
      geo.computeVertexNormals()
    }
    const m = new THREE.Mesh(geo, mat)
    this.g[parent].add(m)
    return m
  }
  // two shiny eyes with highlights (+ optional blush), on a face looking +z
  eyes(parent, y, z, dx, r = 0.06, blush = true, eyeHex = 0x1d1410, glow = false) {
    const eye = this.mat('eye', eyeHex, glow ? { emissive: eyeHex, emissiveIntensity: 1.6, roughness: 0.3 } : { roughness: 0.18 })
    const hi = this.mats.hi || (this.mats.hi = new THREE.MeshBasicMaterial({ color: 0xffffff }))
    for (const s of [-1, 1]) {
      this.ell(parent, eye, [s * dx, y, z], [r, r * 1.25, r * 0.7])
      if (!glow) this.ball(parent, hi, [s * dx + r * 0.35, y + r * 0.45, z + r * 0.55], r * 0.32)
      if (blush) {
        const b = this.mats.blush || (this.mats.blush = new THREE.MeshBasicMaterial({ color: 0xff8fa3, transparent: true, opacity: 0.55, depthWrite: false }))
        this.ell(parent, b, [s * (dx + r * 1.3), y - r * 1.5, z - r * 0.55], [r * 0.95, r * 0.55, r * 0.3])
      }
    }
  }
  finalize() {
    // merge each group's direct mesh children by material → few draw calls per monster
    for (const [name, gr] of Object.entries(this.g)) {
      const byMat = new Map()
      for (const ch of [...gr.children]) {
        if (!ch.isMesh) continue
        ch.updateMatrix()
        const geo = ch.geometry.index ? ch.geometry.toNonIndexed() : ch.geometry.clone()
        geo.applyMatrix4(ch.matrix)
        for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k)
        if (!byMat.has(ch.material)) byMat.set(ch.material, [])
        byMat.get(ch.material).push(geo)
        gr.remove(ch)
      }
      for (const [mat, geos] of byMat) {
        const merged = mergeGeometries(geos, false)
        const m = new THREE.Mesh(merged, mat)
        m.castShadow = true
        m.receiveShadow = false
        m.name = name
        gr.add(m)
      }
    }
    return this.root
  }
}

// --- quadruped legs helper
function legs4(b, mat, sock, hipY, dx, dz, len, rad) {
  const names = ['legFL', 'legFR', 'legBL', 'legBR']
  const pos = [[-dx, hipY, dz], [dx, hipY, dz], [-dx, hipY, -dz], [dx, hipY, -dz]]
  names.forEach((n, i) => {
    b.group(n, 'root', pos[i])
    b.ell(n, mat, [0, -len * 0.45, 0], [rad, len * 0.55, rad])
    if (sock) b.ell(n, sock, [0, -len * 0.92, rad * 0.25], [rad * 1.05, rad * 0.65, rad * 1.3])
  })
  return names
}
function legs2(b, mat, hipY, dx, footS = [0.14, 0.08, 0.18]) {
  b.group('legL', 'root', [-dx, hipY, 0])
  b.group('legR', 'root', [dx, hipY, 0])
  for (const n of ['legL', 'legR']) b.ell(n, mat, [0, -hipY + footS[1], 0.05], footS)
  return ['legL', 'legR']
}

const BUILD = {
  mole(b) {
    const fur = b.mat('fur', 0x7a5640), belly = b.mat('belly', 0xe2bf98), pink = b.mat('pink', 0xf28aa0), cream = b.mat('cream', 0xf5e6cc), leaf = b.mat('leaf', 0x5fb04a)
    const legs = legs2(b, b.mat('dark', 0x5a3d2c), 0.2, 0.2)
    b.group('body')
    b.ell('body', fur, [0, 0.58, 0], [0.5, 0.56, 0.46])
    b.ell('body', belly, [0, 0.52, 0.2], [0.35, 0.4, 0.3])
    b.ell('body', belly, [0, 0.74, 0.36], [0.17, 0.13, 0.15])
    b.ell('body', pink, [0, 0.79, 0.5], [0.1, 0.08, 0.08])
    b.cone('body', fur, [0, 1.08, -0.02], 0.08, 0.16, [0.2, 1, -0.3])
    b.eyes('body', 0.9, 0.39, 0.15, 0.05)
    b.torus('body', leaf, [0, 0.4, 0.02], 0.4, 0.06, [Math.PI / 2 - 0.15, 0, 0])
    b.ell('body', leaf, [0.24, 0.42, 0.38], [0.15, 0.05, 0.1], [0.4, 0.3, 0.5])
    b.ell('body', fur, [0, 0.25, -0.44], [0.07, 0.07, 0.07])
    for (const [n, s] of [['armL', -1], ['armR', 1]]) {
      b.group(n, 'body', [s * 0.42, 0.55, 0.16])
      b.ell(n, cream, [s * 0.05, -0.04, 0.08], [0.16, 0.13, 0.13])
      for (let k = -1; k <= 1; k++) b.cone(n, cream, [s * 0.05 + k * 0.07, -0.08, 0.17], 0.035, 0.12, [k * 0.2, -0.3, 1])
    }
    return { legs, arms: ['armL', 'armR'], height: 1.15, biped: true }
  },
  chick(b) {
    const y = b.mat('y', 0xffd23f), y2 = b.mat('y2', 0xf3b52a), o = b.mat('o', 0xff9a2e), wood = b.mat('wood', 0x9a6332), leather = b.mat('lea', 0x7a4a2a)
    const legs = legs2(b, o, 0.12, 0.15, [0.1, 0.045, 0.15])
    b.group('body')
    b.ell('body', y, [0, 0.5, 0], [0.46, 0.46, 0.44])
    b.ell('body', b.mat('cream', 0xfff1b8), [0, 0.42, 0.18], [0.3, 0.3, 0.28])
    for (let i = -1; i <= 1; i++) b.cone('body', y2, [i * 0.05, 0.9, -0.02], 0.05, 0.22, [i * 0.5, 1, -0.2])
    b.cone('body', o, [0, 0.55, 0.42], 0.07, 0.15, [0, -0.15, 1])
    b.eyes('body', 0.66, 0.37, 0.16, 0.055)
    b.cyl('body', leather, [0.14, 0.62, -0.38], 0.09, 0.08, 0.38, [0.5, 0, -0.35])
    for (let i = 0; i < 3; i++) b.cyl('body', wood, [0.2 + i * 0.04, 0.88, -0.5 + i * 0.02], 0.015, 0.015, 0.22, [0.5, 0, -0.35])
    for (const [n, s] of [['armL', -1], ['armR', 1]]) {
      b.group(n, 'body', [s * 0.43, 0.52, 0])
      b.ell(n, y2, [s * 0.03, -0.05, 0], [0.08, 0.2, 0.18], [0, 0, s * 0.3])
    }
    b.group('weapon', 'armR', [0.06, 0, 0.18])
    b.torus('weapon', wood, [0, 0, 0], 0.26, 0.025, [0, Math.PI / 2, 0], Math.PI * 1.1)
    b.cyl('weapon', b.mat('str', 0xf5f0e1), [0, 0, -0.0], 0.006, 0.006, 0.5)
    return { legs, arms: ['armL', 'armR'], height: 1.0, biped: true }
  },
  hedgehog(b) {
    const cream = b.mat('cream', 0xf2d7b0), shell = b.mat('shell', 0x8a5a3b), spike = b.mat('spike', 0x5e3a24), acorn = b.mat('acorn', 0xa86a32), acornCap = b.mat('cap', 0x6e4424), stone = b.mat('stone', 0xa7adb3), wood = b.mat('wood', 0x8c5a2e)
    const legs = legs2(b, b.mat('feet', 0xd9b48a), 0.16, 0.18)
    b.group('body')
    b.ell('body', cream, [0, 0.52, 0.04], [0.4, 0.48, 0.38])
    b.ell('body', shell, [0, 0.58, -0.1], [0.45, 0.52, 0.38])
    const c = new THREE.Vector3(0, 0.58, -0.1), rad = new THREE.Vector3(0.45, 0.52, 0.38)
    for (let u = 0.25; u < 2.2; u += 0.32) {
      for (let v = Math.PI * 0.55; v <= Math.PI * 1.45; v += 0.3) {
        const d = new THREE.Vector3(Math.sin(u) * Math.sin(v), Math.cos(u), Math.sin(u) * Math.cos(v))
        const p = c.clone().add(d.clone().multiply(rad))
        b.cone('body', spike, [p.x, p.y, p.z], 0.065, 0.24, [d.x, d.y + 0.2, d.z])
      }
    }
    b.ell('body', cream, [0, 0.6, 0.38], [0.12, 0.09, 0.12])
    b.ell('body', b.mat('nose', 0x2a1a12, { roughness: 0.3 }), [0, 0.63, 0.5], [0.04, 0.035, 0.03])
    b.eyes('body', 0.74, 0.35, 0.14, 0.05)
    b.mesh('body', HEMI, acornCap, [0, 0.92, 0.0], [0.32, 0.2, 0.32])
    b.cyl('body', acorn, [0, 1.14, 0], 0.025, 0.035, 0.1)
    for (const [n, s] of [['armL', -1], ['armR', 1]]) {
      b.group(n, 'body', [s * 0.36, 0.5, 0.18])
      b.ell(n, cream, [0, 0, 0.02], [0.09, 0.09, 0.09])
    }
    b.group('weapon', 'armR', [0.04, 0, 0.04])
    b.cyl('weapon', wood, [0, 0.25, 0], 0.03, 0.03, 1.15)
    b.cone('weapon', stone, [0, 0.82, 0], 0.07, 0.2)
    return { legs, arms: ['armL', 'armR'], height: 1.15, biped: true }
  },
  fox(b) {
    const fur = b.mat('fur', 0xf08a3c), white = b.mat('w', 0xfff4e6), sock = b.mat('sock', 0x3a2a20), blue = b.mat('blue', 0x3d7be0), sad = b.mat('sad', 0x8b5a2b)
    const legs = legs4(b, fur, sock, 0.42, 0.2, 0.36, 0.42, 0.1)
    b.group('body')
    b.ell('body', fur, [0, 0.62, 0], [0.34, 0.32, 0.6])
    b.ell('body', white, [0, 0.58, 0.38], [0.25, 0.25, 0.22])
    b.ell('body', sad, [0, 0.9, -0.02], [0.28, 0.07, 0.3])
    b.group('head', 'body', [0, 0.98, 0.58])
    b.ell('head', fur, [0, 0, 0], [0.33, 0.29, 0.29])
    b.ell('head', white, [0, -0.07, 0.25], [0.15, 0.12, 0.17])
    b.ball('head', b.mat('nose', 0x2a1a12, { roughness: 0.3 }), [0, -0.02, 0.42], 0.05)
    for (const s of [-1, 1]) {
      b.cone('head', fur, [s * 0.17, 0.2, -0.04], 0.12, 0.32, [s * 0.35, 1, -0.1])
      b.cone('head', sock, [s * 0.19, 0.26, 0.0], 0.06, 0.18, [s * 0.35, 1, -0.1])
    }
    b.eyes('head', 0.06, 0.24, 0.13, 0.05)
    b.torus('body', blue, [0, 0.84, 0.4], 0.24, 0.06, [Math.PI / 2 + 0.6, 0, 0])
    b.group('scarf', 'body', [0.12, 0.86, 0.26])
    b.ell('scarf', blue, [0.05, 0, -0.25], [0.08, 0.04, 0.28], [0.2, 0.3, 0])
    b.group('tail', 'body', [0, 0.72, -0.56])
    b.ell('tail', fur, [0, 0.16, -0.22], [0.2, 0.2, 0.42], [-0.7, 0, 0])
    b.ell('tail', white, [0, 0.42, -0.5], [0.13, 0.13, 0.16], [-0.7, 0, 0])
    return { legs, quad: true, height: 1.3 }
  },
  bluebird(b) {
    const white = b.mat('w', 0xf7f7f2), blue = b.mat('blue', 0x3b7be0), y = b.mat('y', 0xffc83a), o = b.mat('o', 0xff9a2e), wood = b.mat('wood', 0x9a6332)
    const legs = legs2(b, o, 0.12, 0.17, [0.1, 0.045, 0.15])
    b.group('body')
    b.ell('body', white, [0, 0.55, 0], [0.48, 0.5, 0.46])
    b.ell('body', blue, [0, 0.82, -0.12], [0.36, 0.26, 0.34])
    for (let i = -1; i <= 1; i++) b.cone('body', blue, [i * 0.06, 0.98, -0.08], 0.06, 0.3, [i * 0.4, 1, -0.45])
    b.cone('body', y, [0, 0.62, 0.45], 0.07, 0.16, [0, -0.15, 1])
    b.eyes('body', 0.72, 0.39, 0.17, 0.055)
    b.group('tail', 'body', [0, 0.45, -0.42])
    for (let i = -1; i <= 1; i++) b.ell('tail', blue, [i * 0.1, 0.05, -0.12], [0.07, 0.04, 0.22], [0.3, i * 0.35, 0])
    for (const [n, s] of [['armL', -1], ['armR', 1]]) {
      b.group(n, 'body', [s * 0.45, 0.58, 0])
      b.ell(n, blue, [s * 0.04, -0.05, -0.02], [0.1, 0.26, 0.24], [0, 0, s * 0.3])
    }
    b.group('weapon', 'armR', [0.08, 0, 0.2])
    b.torus('weapon', wood, [0, 0, 0], 0.34, 0.03, [0, Math.PI / 2, 0], Math.PI * 1.1)
    b.cyl('weapon', b.mat('str', 0xf5f0e1), [0, 0, 0], 0.006, 0.006, 0.66)
    return { legs, arms: ['armL', 'armR'], height: 1.15, biped: true }
  },
  sprout(b) {
    const w = b.mat('w', 0xf5f0e2), leaf = b.mat('leaf', 0x5cbf4a), leaf2 = b.mat('leaf2', 0x3f9a3a), stem = b.mat('stem', 0x6aa84f)
    const legs = legs2(b, b.mat('feet', 0xe2dccb), 0.14, 0.17, [0.11, 0.06, 0.15])
    b.group('body')
    b.ell('body', w, [0, 0.47, 0], [0.42, 0.44, 0.4])
    b.eyes('body', 0.56, 0.36, 0.15, 0.055)
    b.cyl('body', stem, [0, 0.95, 0], 0.03, 0.04, 0.16)
    b.group('head', 'body', [0, 1.02, 0])
    b.ell('head', leaf, [-0.2, 0.12, 0], [0.12, 0.3, 0.05], [0, 0, 0.9])
    b.ell('head', leaf, [0.2, 0.12, 0], [0.12, 0.3, 0.05], [0, 0, -0.9])
    b.ell('head', leaf2, [0, 0.22, -0.05], [0.1, 0.24, 0.05], [-0.25, 0, 0])
    for (const [n, s] of [['armL', -1], ['armR', 1]]) {
      b.group(n, 'body', [s * 0.4, 0.48, 0.06])
      b.ell(n, leaf, [s * 0.08, 0, 0], [0.14, 0.06, 0.09], [0, 0, s * -0.4])
    }
    return { legs, arms: ['armL', 'armR'], height: 1.2, biped: true }
  },
  bunny(b) {
    const fur = b.mat('fur', 0xe9cfa8), w = b.mat('w', 0xfffaf0), pink = b.mat('pink', 0xf5a3b5), red = b.mat('red', 0xd94a3e), carrot = b.mat('car', 0xff8a2a), green = b.mat('g', 0x55b043), wood = b.mat('wood', 0x8c5a2e)
    const legs = legs2(b, w, 0.16, 0.18, [0.12, 0.06, 0.2])
    b.group('body')
    b.ell('body', fur, [0, 0.48, 0], [0.36, 0.42, 0.34])
    b.ell('body', w, [0, 0.45, 0.16], [0.24, 0.3, 0.22])
    b.group('head', 'body', [0, 0.95, 0.04])
    b.ell('head', fur, [0, 0, 0], [0.32, 0.28, 0.28])
    b.ell('head', w, [0, -0.08, 0.2], [0.14, 0.1, 0.1])
    b.ball('head', pink, [0, -0.02, 0.28], 0.035)
    b.eyes('head', 0.04, 0.24, 0.13, 0.05)
    for (const s of [-1, 1]) {
      b.ell('head', fur, [s * 0.12, 0.42, -0.04], [0.08, 0.32, 0.06], [-0.1, 0, s * -0.15])
      b.ell('head', pink, [s * 0.12, 0.42, -0.0], [0.045, 0.24, 0.03], [-0.1, 0, s * -0.15])
    }
    b.torus('body', red, [0, 0.74, 0.02], 0.25, 0.055, [Math.PI / 2 - 0.1, 0, 0])
    b.ell('body', red, [0.14, 0.62, 0.22], [0.06, 0.14, 0.04], [0.2, 0, 0.3])
    b.ball('body', w, [0, 0.3, -0.34], 0.1)
    for (const [n, s] of [['armL', -1], ['armR', 1]]) {
      b.group(n, 'body', [s * 0.34, 0.5, 0.14])
      b.ell(n, fur, [0, 0, 0.02], [0.09, 0.09, 0.09])
    }
    b.group('weapon', 'armR', [0.04, 0, 0.04])
    b.cyl('weapon', wood, [0, 0.2, 0], 0.03, 0.03, 1.0)
    b.cone('weapon', carrot, [0, 0.68, 0], 0.08, 0.32)
    for (let i = -1; i <= 1; i++) b.ell('weapon', green, [i * 0.04, -0.33, 0], [0.03, 0.09, 0.03], [0, 0, i * 0.4])
    return { legs, arms: ['armL', 'armR'], height: 1.35, biped: true }
  },
  boar(b) {
    const fur = b.mat('fur', 0x6e4a35), dark = b.mat('dark', 0x4a3024), red = b.mat('red', 0xd6453b), snout = b.mat('snout', 0xd99a8a), tusk = b.mat('tusk', 0xfaf3e3)
    const legs = legs4(b, fur, dark, 0.36, 0.22, 0.34, 0.36, 0.11)
    b.group('body')
    b.ell('body', fur, [0, 0.62, 0], [0.42, 0.38, 0.6])
    b.ell('body', b.mat('belly', 0x9a6c4f), [0, 0.5, 0.1], [0.32, 0.26, 0.45])
    for (let i = 0; i < 6; i++) b.cone('body', red, [0, 0.94 - i * 0.015, 0.34 - i * 0.14], 0.07, 0.2 - i * 0.015, [0, 1, -0.3])
    b.group('head', 'body', [0, 0.7, 0.55])
    b.ell('head', fur, [0, 0, 0], [0.34, 0.3, 0.3])
    b.cyl('head', snout, [0, -0.06, 0.32], 0.12, 0.14, 0.14, [Math.PI / 2, 0, 0])
    for (const s of [-1, 1]) {
      b.ball('head', dark, [s * 0.05, -0.06, 0.4], 0.025)
      b.cone('head', tusk, [s * 0.12, -0.12, 0.3], 0.03, 0.14, [s * 0.3, 1, 0.4])
      b.cone('head', fur, [s * 0.2, 0.2, -0.05], 0.08, 0.16, [s * 0.6, 1, -0.2])
    }
    b.eyes('head', 0.08, 0.24, 0.13, 0.045, false)
    b.group('tail', 'body', [0, 0.7, -0.6])
    b.cone('tail', dark, [0, 0, 0], 0.03, 0.2, [0, 0.4, -1])
    return { legs, quad: true, height: 1.15 }
  },
  shroom(b) {
    const stem = b.mat('stem', 0xf1dfc4), cap = b.mat('cap', 0xe2453c), dot = b.mat('dot', 0xfff8ee), wood = b.mat('wood', 0x7a4a2a)
    const orb = b.mat('orb', 0xc47ef0, { emissive: 0xa050e0, emissiveIntensity: 1.2, roughness: 0.3 })
    const legs = legs2(b, b.mat('feet', 0xd8c3a5), 0.12, 0.15, [0.1, 0.05, 0.14])
    b.group('body')
    b.ell('body', stem, [0, 0.42, 0], [0.32, 0.38, 0.3])
    b.eyes('body', 0.52, 0.27, 0.12, 0.05)
    b.group('head', 'body', [0, 0.72, 0])
    b.mesh('head', HEMI, cap, [0, 0, 0], [0.58, 0.44, 0.58])
    b.ell('head', b.mat('under', 0xe9d6b8), [0, 0.01, 0], [0.56, 0.06, 0.56])
    const spots = [[0, 0.44, 0], [0.32, 0.25, 0.25], [-0.3, 0.28, 0.22], [0.1, 0.3, -0.38], [-0.28, 0.22, -0.3], [0.4, 0.2, -0.12]]
    for (const p of spots) {
      const n = new THREE.Vector3(p[0] / 0.58, p[1] / 0.44, p[2] / 0.58).normalize()
      const s = b.ell('head', dot, [n.x * 0.58, n.y * 0.44, n.z * 0.58], [0.09, 0.03, 0.09])
      s.quaternion.setFromUnitVectors(UP, n)
    }
    for (const [n, s] of [['armL', -1], ['armR', 1]]) {
      b.group(n, 'body', [s * 0.3, 0.42, 0.1])
      b.ell(n, stem, [0, 0, 0.02], [0.08, 0.08, 0.08])
    }
    b.group('weapon', 'armR', [0.04, 0, 0.04])
    b.cyl('weapon', wood, [0, 0.15, 0], 0.025, 0.03, 0.8)
    b.ball('weapon', orb, [0, 0.6, 0], 0.1)
    return { legs, arms: ['armL', 'armR'], height: 1.15, biped: true }
  },
  mammoth(b) {
    const fur = b.mat('fur', 0x8a5a3c), dark = b.mat('dark', 0x6a4430), tusk = b.mat('tusk', 0xf2e6c8), cloth = b.mat('cloth', 0x4f9e5a), gold = b.mat('gold', 0xf2c14e)
    const legs = legs4(b, fur, b.mat('toe', 0xd8c4a4), 0.62, 0.38, 0.48, 0.62, 0.2)
    b.group('body')
    b.ell('body', fur, [0, 0.98, -0.05], [0.68, 0.6, 0.82])
    for (let i = 0; i < 7; i++) b.ell('body', dark, [Math.sin(i * 2.3) * 0.35, 1.45 + Math.cos(i * 1.7) * 0.05, -0.55 + i * 0.16], [0.18, 0.12, 0.18])
    b.ell('body', cloth, [0, 1.45, -0.05], [0.55, 0.12, 0.6])
    b.ell('body', gold, [0.0, 1.57, -0.05], [0.14, 0.03, 0.14])
    b.group('head', 'body', [0, 1.2, 0.78])
    b.ell('head', fur, [0, 0, 0], [0.48, 0.46, 0.42])
    b.ell('head', dark, [0, 0.36, -0.05], [0.25, 0.16, 0.25])
    for (const s of [-1, 1]) {
      b.ell('head', dark, [s * 0.45, 0.02, -0.1], [0.08, 0.3, 0.24], [0, s * 0.3, 0])
      b.tube('head', tusk, [[s * 0.18, -0.2, 0.3], [s * 0.28, -0.45, 0.48], [s * 0.26, -0.45, 0.72], [s * 0.14, -0.28, 0.86]], 0.07, true)
    }
    b.tube('head', fur, [[0, -0.05, 0.38], [0, -0.35, 0.52], [0, -0.62, 0.56], [0, -0.75, 0.68], [0, -0.68, 0.78]], 0.12, true)
    b.eyes('head', 0.08, 0.36, 0.2, 0.06)
    b.group('tail', 'body', [0, 1.0, -0.86])
    b.cone('tail', dark, [0, 0, 0], 0.05, 0.3, [0, -0.6, -1])
    return { legs, quad: true, height: 1.9 }
  },
  golem(b) {
    const rock = b.mat('rock', 0x8f9397, { flatShading: true }), rock2 = b.mat('rock2', 0x767a80, { flatShading: true }), moss = b.mat('moss', 0x6aa84f), flower = b.mat('fl', 0xf5d33b)
    b.group('legL', 'root', [-0.35, 0.5, 0])
    b.group('legR', 'root', [0.35, 0.5, 0])
    for (const n of ['legL', 'legR']) b.rock(n, rock2, [0, -0.25, 0.02], [0.27, 0.3, 0.3])
    b.group('body')
    b.rock('body', rock, [0, 1.05, 0], [0.7, 0.62, 0.55])
    b.rock('body', rock2, [0.2, 0.92, 0.38], [0.25, 0.22, 0.2])
    b.ell('body', moss, [0, 1.6, -0.05], [0.5, 0.12, 0.42])
    b.ell('body', moss, [-0.45, 1.45, 0.1], [0.22, 0.1, 0.2])
    b.ball('body', flower, [0.2, 1.7, 0.1], 0.06)
    b.ball('body', b.mat('fl2', 0xff8fb0), [-0.15, 1.7, -0.15], 0.06)
    b.group('head', 'body', [0, 1.78, 0.12])
    b.rock('head', rock, [0, 0, 0], [0.36, 0.3, 0.32])
    b.ell('head', moss, [0, 0.24, -0.02], [0.3, 0.08, 0.26])
    b.eyes('head', 0.02, 0.27, 0.13, 0.055, false, 0xffa733, true)
    for (const [n, s] of [['armL', -1], ['armR', 1]]) {
      b.group(n, 'body', [s * 0.82, 1.3, 0])
      b.rock(n, rock2, [s * 0.05, -0.32, 0.05], [0.26, 0.4, 0.26])
      b.rock(n, rock, [s * 0.05, -0.82, 0.12], [0.3, 0.28, 0.3])
      b.ell(n, moss, [0, 0.06, 0], [0.24, 0.08, 0.22])
    }
    return { legs: ['legL', 'legR'], arms: ['armL', 'armR'], height: 2.1, biped: true }
  },
  bear(b) {
    const fur = b.mat('fur', 0x5a4632), moss = b.mat('moss', 0x4c8a45), cream = b.mat('cream', 0xd9c3a0), branch = b.mat('br', 0x6b4a2e), leaf = b.mat('leaf', 0x6cc24a), pink = b.mat('pink', 0xff8fb7), gold = b.mat('gold', 0xffd36b)
    b.group('legL', 'root', [-0.48, 0.5, 0])
    b.group('legR', 'root', [0.48, 0.5, 0])
    for (const n of ['legL', 'legR']) { b.ell(n, fur, [0, -0.15, 0.05], [0.32, 0.4, 0.36]); b.ell(n, cream, [0, -0.45, 0.2], [0.22, 0.08, 0.18]) }
    b.group('body')
    b.ell('body', fur, [0, 1.15, 0], [0.95, 0.92, 0.82])
    b.ell('body', cream, [0, 1.05, 0.5], [0.55, 0.6, 0.38])
    b.ell('body', moss, [0, 1.6, -0.35], [0.85, 0.5, 0.55])
    for (let i = 0; i < 9; i++) b.ball('body', i % 2 ? pink : gold, [Math.sin(i * 2.1) * 0.6, 1.95 + Math.cos(i * 1.3) * 0.12, -0.3 - Math.cos(i * 2.7) * 0.3], 0.08)
    b.group('head', 'body', [0, 2.15, 0.42])
    b.ell('head', fur, [0, 0, 0], [0.58, 0.5, 0.5])
    b.ell('head', cream, [0, -0.14, 0.38], [0.26, 0.2, 0.2])
    b.ell('head', b.mat('nose', 0x221812, { roughness: 0.3 }), [0, -0.06, 0.56], [0.1, 0.07, 0.06])
    for (const s of [-1, 1]) {
      b.ell('head', fur, [s * 0.42, 0.38, -0.05], [0.17, 0.17, 0.1])
      b.ell('head', moss, [s * 0.42, 0.38, 0.0], [0.1, 0.1, 0.06])
      b.tube('head', branch, [[s * 0.25, 0.4, -0.1], [s * 0.45, 0.85, -0.15], [s * 0.7, 1.15, -0.1]], 0.06, true)
      b.tube('head', branch, [[s * 0.42, 0.75, -0.14], [s * 0.25, 1.05, -0.12]], 0.04, true)
      b.ell('head', leaf, [s * 0.72, 1.18, -0.1], [0.14, 0.07, 0.1], [0, 0, s * 0.5])
      b.ell('head', leaf, [s * 0.26, 1.08, -0.12], [0.11, 0.06, 0.08], [0, 0, s * -0.4])
    }
    b.eyes('head', 0.1, 0.42, 0.2, 0.07, false, 0xffc23d, true)
    for (const [n, s] of [['armL', -1], ['armR', 1]]) {
      b.group(n, 'body', [s * 0.92, 1.55, 0.2])
      b.ell(n, fur, [s * 0.05, -0.4, 0.05], [0.28, 0.55, 0.3])
      for (let k = -1; k <= 1; k++) b.cone(n, cream, [s * 0.05 + k * 0.1, -0.9, 0.22], 0.05, 0.16, [0, -0.6, 1])
    }
    return { legs: ['legL', 'legR'], arms: ['armL', 'armR'], height: 3.0, biped: true }
  },
}

// Adds unmistakable Digimon / FF Tactics evolution gear (horns, crown, wings, halo, cape, pauldrons, spirit orbs)
function applyEvolutionGear(b, info, vis) {
  if (!vis) return
  const headParent = b.g.head ? 'head' : 'body'
  const topY = b.g.head ? 0.32 : info.height * 0.92
  const bodyY = info.height * 0.54
  const acc = b.mat('evoAcc', vis.accent, { emissive: vis.accent, emissiveIntensity: 0.45, roughness: 0.35, metalness: 0.2 })
  const acc2 = b.mat('evoAcc2', vis.accent2, { emissive: vis.accent2, emissiveIntensity: 0.65, roughness: 0.25, metalness: 0.25 })
  const capeMat = b.mat('evoCape', vis.cape || vis.accent, { roughness: 0.65 })
  const gold = b.mat('evoGold', 0xffd25a, { emissive: 0xffa820, emissiveIntensity: 0.25, roughness: 0.3, metalness: 0.35 })

  // Heroic flowing cape on back of body
  b.ell('body', capeMat, [0, bodyY - 0.05, -0.46], [0.36, 0.42, 0.1], [0.32, 0, 0])
  b.torus('body', gold, [0, bodyY + 0.24, 0.02], 0.36, 0.045, [Math.PI / 2, 0, 0])

  const st = vis.style
  if (st === 'tempest' || st === 'dragoon') {
    // Swept dragon/lightning horns + shoulder pauldrons
    for (const s of [-1, 1]) {
      b.cone(headParent, acc, [s * 0.2, topY, 0.02], 0.08, 0.42, [s * 0.6, 1, -0.35])
      b.cone(headParent, acc2, [s * 0.14, topY + 0.08, 0.12], 0.05, 0.26, [s * 0.3, 1, 0.3])
      b.ell('body', gold, [s * 0.46, bodyY + 0.14, 0.04], [0.16, 0.12, 0.18], [0, 0, s * -0.4])
    }
    b.ball(headParent, acc2, [0, topY + 0.06, 0.22], 0.07)
  } else if (st === 'knight') {
    // Winged knight helm crest + golden visor gem + pauldrons
    b.cone(headParent, acc, [0, topY + 0.04, 0.05], 0.09, 0.46, [0, 1, -0.25])
    for (const s of [-1, 1]) {
      b.ell(headParent, acc2, [s * 0.3, topY + 0.1, -0.02], [0.22, 0.09, 0.07], [0, s * -0.3, s * 0.65])
      b.ell('body', acc, [s * 0.46, bodyY + 0.12, 0.04], [0.17, 0.13, 0.18], [0, 0, s * -0.35])
    }
  } else if (st === 'paladin') {
    // Royal crown + glowing shield shoulder plates
    b.torus(headParent, gold, [0, topY + 0.02, 0], 0.24, 0.045, [Math.PI / 2, 0, 0])
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2
      b.cone(headParent, acc2, [Math.cos(a) * 0.23, topY + 0.06, Math.sin(a) * 0.23], 0.045, 0.18, [0, 1, 0])
    }
    for (const s of [-1, 1]) {
      b.ell('body', acc, [s * 0.48, bodyY + 0.14, 0.06], [0.15, 0.18, 0.2], [0, 0, s * -0.25])
    }
  } else if (st === 'phoenix' || st === 'seraph') {
    // Glowing angel/phoenix wings + floating halo above head
    b.torus(headParent, acc2, [0, topY + 0.34, -0.02], 0.26, 0.038, [Math.PI / 2, 0, 0])
    for (const s of [-1, 1]) {
      b.ell('body', acc, [s * 0.52, bodyY + 0.18, -0.28], [0.42, 0.18, 0.08], [0.25, s * -0.45, s * 0.48])
      b.ell('body', acc2, [s * 0.44, bodyY + 0.02, -0.32], [0.32, 0.13, 0.07], [0.25, s * -0.35, s * 0.2])
    }
  } else if (st === 'mystic') {
    // Crown + floating mystic spirit orbs orbiting behind the back!
    b.cone(headParent, acc, [0, topY + 0.02, 0.05], 0.12, 0.3, [0, 1, -0.15])
    for (let i = -2; i <= 2; i++) {
      const a = i * 0.55
      b.ball('body', i % 2 === 0 ? acc2 : acc, [Math.sin(a) * 0.72, bodyY + 0.38 + Math.cos(a) * 0.24, -0.34], 0.11)
    }
  }

  // ★4 / ★5 Ascended Halo & Twin Back Crest Wings so higher star tiers look unmistakably epic!
  if (vis.star5 || vis.ultimate) {
    const rad = vis.ultimate ? 0.56 : 0.44
    b.torus('body', gold, [0, bodyY + 0.48, -0.34], rad, 0.042, [0.1, 0, 0])
    if (vis.ultimate) {
      // ★5 Ultimate: radiant golden floating stars + celestial crown ring
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2
        b.ball('body', acc2, [Math.cos(a) * (rad + 0.14), bodyY + 0.48 + Math.sin(a) * (rad + 0.14), -0.34], 0.07)
      }
    }
  }
}

/** Builds a monster. Returns { root, parts, info, mats }. root faces +Z, feet on y = 0, height ≈ info.height */
export function buildMonster(sp, evoVis = null) {
  const b = new Builder()
  const info = BUILD[sp](b)
  if (evoVis) {
    applyEvolutionGear(b, info, evoVis)
    info.height *= 1.08
  }
  const root = b.finalize()
  const parts = {}
  for (const [k, v] of Object.entries(b.g)) parts[k] = v
  const mats = Object.values(b.mats).filter((m) => m.isMeshStandardMaterial)
  mats.forEach((m) => { m.userData.baseEmissive = m.emissive.clone(); m.userData.baseEI = m.emissiveIntensity })
  return { root, parts, info, mats }
}

export const MONSTER_IDS = Object.keys(BUILD)
