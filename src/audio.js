// Web Audio: a small synth sequencer for music and synthesized sound effects.
export class Audio {
  constructor() {
    this.ctx = null
    this.muted = false
    this.track = null
    this.nextTime = 0
    this.step = 0
    this.timer = null
  }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return }
    const AC = window.AudioContext || window.webkitAudioContext
    const ctx = new AC()
    this.ctx = ctx
    this.master = ctx.createGain()
    this.master.gain.value = this.muted ? 0 : 0.55
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -14
    comp.ratio.value = 4
    this.master.connect(comp)
    comp.connect(ctx.destination)
    this.music = ctx.createGain()
    this.music.gain.value = 0.42
    this.music.connect(this.master)
    this.sfx = ctx.createGain()
    this.sfx.gain.value = 0.9
    this.sfx.connect(this.master)
    // shared noise buffer
    const len = ctx.sampleRate * 1.5
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = this.noise.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
    // small reverb for music
    this.verb = ctx.createConvolver()
    const ir = ctx.createBuffer(2, ctx.sampleRate * 1.6, ctx.sampleRate)
    for (let c = 0; c < 2; c++) {
      const ch = ir.getChannelData(c)
      for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / ch.length, 3)
    }
    this.verb.buffer = ir
    const vg = ctx.createGain()
    vg.gain.value = 0.25
    this.verb.connect(vg)
    vg.connect(this.music)
    this.timer = setInterval(() => this.schedule(), 25)
    if (this.pending) { const p = this.pending; this.pending = null; this.play(p) }
  }

  setMuted(m) {
    this.muted = m
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.05)
  }

  // ------------------------------------------------------------ music
  play(name) {
    if (!this.ctx) { this.pending = name; return }
    if (this.track && this.track.name === name) return
    const tr = TRACKS[name]
    if (!tr) { this.track = null; return }
    this.track = { name, ...tr }
    this.step = 0
    this.nextTime = this.ctx.currentTime + 0.12
  }
  stopMusic() { this.track = null }

  shutdown() {
    this.track = null
    if (this.timer) { clearInterval(this.timer); this.timer = null }
    if (this.ctx && this.ctx.state !== 'closed') {
      try {
        if (this.master) this.master.gain.value = 0
        this.ctx.close().catch(() => {})
      } catch {}
    }
  }

  schedule() {
    const tr = this.track
    if (!tr || !this.ctx) return
    const spb = 60 / tr.bpm / 4 // seconds per 16th
    while (this.nextTime < this.ctx.currentTime + 0.12) {
      const s = this.step % tr.len
      for (const part of tr.parts) {
        const ev = part.seq(s, Math.floor(this.step / tr.len))
        if (ev == null) continue
        const list = Array.isArray(ev) ? ev : [ev]
        for (const n of list) this.inst(part.inst, n, this.nextTime, spb, part.vol ?? 1)
      }
      this.nextTime += spb
      this.step++
    }
  }

  inst(kind, note, t, spb, vol) {
    const ctx = this.ctx
    const f = 440 * Math.pow(2, (note - 69) / 12)
    const out = this.music
    if (kind === 'marimba') {
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain()
      o.type = 'sine'; o.frequency.value = f
      o2.type = 'sine'; o2.frequency.value = f * 4
      const g2 = ctx.createGain(); g2.gain.value = 0.12
      o2.connect(g2); g2.connect(g)
      o.connect(g)
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(0.28 * vol, t + 0.008)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55)
      g.connect(out); g.connect(this.verb)
      o.start(t); o2.start(t); o.stop(t + 0.6); o2.stop(t + 0.6)
    } else if (kind === 'pluck' || kind === 'lead') {
      const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter()
      o.type = kind === 'lead' ? 'square' : 'triangle'
      o.frequency.value = f
      fl.type = 'lowpass'
      fl.frequency.setValueAtTime(kind === 'lead' ? 2600 : 3200, t)
      fl.frequency.exponentialRampToValueAtTime(700, t + spb * 3)
      o.connect(fl); fl.connect(g)
      const dur = kind === 'lead' ? spb * 1.8 : spb * 2.5
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime((kind === 'lead' ? 0.09 : 0.2) * vol, t + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
      g.connect(out); g.connect(this.verb)
      o.start(t); o.stop(t + dur + 0.05)
    } else if (kind === 'bass') {
      const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter()
      o.type = 'sawtooth'; o.frequency.value = f
      fl.type = 'lowpass'; fl.frequency.value = 520; fl.Q.value = 3
      o.connect(fl); fl.connect(g)
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(0.22 * vol, t + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, t + spb * 1.9)
      g.connect(out)
      o.start(t); o.stop(t + spb * 2)
    } else if (kind === 'pad') {
      for (const det of [-6, 6]) {
        const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter()
        o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det
        fl.type = 'lowpass'; fl.frequency.value = 900
        o.connect(fl); fl.connect(g)
        const dur = spb * 16
        g.gain.setValueAtTime(0.0001, t)
        g.gain.linearRampToValueAtTime(0.03 * vol, t + spb * 4)
        g.gain.linearRampToValueAtTime(0.0001, t + dur)
        g.connect(out); g.connect(this.verb)
        o.start(t); o.stop(t + dur + 0.05)
      }
    } else if (kind === 'kick' || kind === 'taiko') {
      const o = ctx.createOscillator(), g = ctx.createGain()
      const taiko = kind === 'taiko'
      o.frequency.setValueAtTime(taiko ? 160 : 140, t)
      o.frequency.exponentialRampToValueAtTime(taiko ? 60 : 45, t + (taiko ? 0.25 : 0.12))
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime((taiko ? 0.55 : 0.5) * vol, t + 0.005)
      g.gain.exponentialRampToValueAtTime(0.0001, t + (taiko ? 0.45 : 0.25))
      o.connect(g); g.connect(out)
      o.start(t); o.stop(t + 0.5)
      if (taiko) this.noiseHit(t, 0.06, 'bandpass', 900, 0.12 * vol, out)
    } else if (kind === 'snare') {
      this.noiseHit(t, 0.14, 'bandpass', 1800, 0.22 * vol, out)
      const o = ctx.createOscillator(), g = ctx.createGain()
      o.frequency.value = 220
      g.gain.setValueAtTime(0.12 * vol, t)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08)
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.1)
    } else if (kind === 'hat') {
      this.noiseHit(t, 0.04, 'highpass', 7000, 0.08 * vol, out)
    } else if (kind === 'shaker') {
      this.noiseHit(t, 0.05, 'highpass', 5000, 0.05 * vol, out)
    }
  }

  noiseHit(t, dur, type, freq, vol, out, q = 1) {
    const ctx = this.ctx
    const s = ctx.createBufferSource()
    s.buffer = this.noise
    const fl = ctx.createBiquadFilter()
    fl.type = type; fl.frequency.value = freq; fl.Q.value = q
    const g = ctx.createGain()
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    s.connect(fl); fl.connect(g); g.connect(out || this.sfx)
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02)
    return { fl, g }
  }

  tone(type, f0, f1, dur, vol, t = this.ctx.currentTime, out = this.sfx, attack = 0.005) {
    const ctx = this.ctx
    const o = ctx.createOscillator(), g = ctx.createGain()
    o.type = type
    o.frequency.setValueAtTime(f0, t)
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g); g.connect(out)
    o.start(t); o.stop(t + dur + 0.02)
  }

  // ------------------------------------------------------------ sound effects
  sfxPlay(name, opt = {}) {
    if (!this.ctx || this.muted) return
    const now = this.ctx.currentTime
    // throttle identical sounds
    this.last = this.last || {}
    const gap = THROTTLE[name] ?? 0.03
    if (this.last[name] && now - this.last[name] < gap) return
    this.last[name] = now
    const p = opt.pitch || 1
    const t = now
    switch (name) {
      case 'click': this.tone('triangle', 880, 660, 0.07, 0.18); break
      case 'hover': this.tone('sine', 1200, 1300, 0.04, 0.05); break
      case 'select': this.tone('triangle', 660 * p, 990 * p, 0.09, 0.16); break
      case 'order': this.tone('sine', 520, 780, 0.08, 0.12); this.noiseHit(t, 0.05, 'highpass', 3000, 0.05); break
      case 'hit':
        this.tone('sine', 180 * p, 70, 0.12, 0.35)
        this.noiseHit(t, 0.08, 'lowpass', 1400, 0.25)
        break
      case 'hitEnemy':
        this.tone('triangle', 320 * p, 120, 0.1, 0.25)
        this.noiseHit(t, 0.06, 'bandpass', 2200, 0.18)
        break
      case 'shoot': { const n = this.noiseHit(t, 0.16, 'bandpass', 2500, 0.12, undefined, 4); n.fl.frequency.exponentialRampToValueAtTime(5000, t + 0.15); this.tone('triangle', 900, 300, 0.06, 0.06); break }
      case 'orb': this.tone('sine', 500, 1200, 0.2, 0.12); this.tone('sine', 750, 1800, 0.2, 0.06); break
      case 'arrowHit': this.noiseHit(t, 0.05, 'bandpass', 1500, 0.15); this.tone('square', 260, 160, 0.04, 0.05); break
      case 'chargeOn': {
        const n = this.noiseHit(t, 0.5, 'bandpass', 600, 0.2, undefined, 2)
        n.fl.frequency.exponentialRampToValueAtTime(3500, t + 0.45)
        this.tone('sawtooth', 220, 440, 0.35, 0.05)
        break
      }
      case 'chargeHit':
        // Layered punch: sub-bass slam + crack transient + wind burst + bright chime
        this.tone('sine', 150, 34, 0.34, 0.68)
        this.noiseHit(t, 0.24, 'lowpass', 2800, 0.48)
        this.tone('square', 720 * p, 210, 0.085, 0.14)
        this.tone('triangle', 980 * p, 1480 * p, 0.14, 0.12, t + 0.02)
        break
      case 'cardPlay':
        this.tone('triangle', 520, 880, 0.14, 0.2)
        this.tone('sine', 880, 1320, 0.2, 0.14, t + 0.05)
        this.noiseHit(t, 0.12, 'bandpass', 2400, 0.14)
        break
      case 'cardSuper': {
        for (const [f, d] of [[261.6, 0], [329.6, 0.08], [392, 0.16], [523.25, 0.24], [659.25, 0.32]]) {
          this.tone('sawtooth', f, f * 1.01, 0.45, 0.1, t + d)
          this.tone('triangle', f * 2, f * 2, 0.38, 0.09, t + d)
        }
        this.tone('sine', 120, 48, 0.6, 0.45, t + 0.24)
        break
      }
      case 'tacticMovieStart': {
        // Iconic Sangokushi Taisen time-freeze Taiko + Gong + rising shimmer!
        this.tone('sine', 140, 38, 0.42, 0.72) // heavy Taiko slam
        this.noiseHit(t, 0.18, 'lowpass', 1100, 0.42)
        // Metallic gong overtones
        for (const [f, v] of [[293.66, 0.14], [440, 0.11], [622.25, 0.09], [880, 0.08], [1318.5, 0.06]]) {
          this.tone('triangle', f, f * 0.992, 0.85, v, t + 0.02)
        }
        // Rising tension whoosh into climax
        const n = this.noiseHit(t + 0.08, 0.58, 'bandpass', 500, 0.28, undefined, 2.2)
        n.fl.frequency.exponentialRampToValueAtTime(4800, t + 0.64)
        this.tone('sawtooth', 196, 392, 0.56, 0.09, t + 0.08)
        break
      }
      case 'tacticMovieClimax': {
        // Massive arcade climax release BOOM + bright fanfare chord!
        this.tone('sine', 165, 32, 0.65, 0.82)
        this.tone('triangle', 98, 42, 0.55, 0.55, t + 0.02)
        this.noiseHit(t, 0.48, 'lowpass', 2400, 0.58)
        for (const [f, d] of [[392, 0], [493.88, 0.04], [587.33, 0.08], [783.99, 0.12]]) {
          this.tone('sawtooth', f, f * 1.008, 0.52, 0.11, t + d)
          this.tone('triangle', f * 2, f * 2, 0.42, 0.08, t + d)
        }
        break
      }
      case 'fire':
        this.noiseHit(t, 0.75, 'lowpass', 950, 0.5)
        this.tone('sawtooth', 160, 55, 0.55, 0.22)
        break
      case 'lightning':
        this.noiseHit(t, 0.45, 'highpass', 1800, 0.48)
        this.tone('sawtooth', 1200, 140, 0.28, 0.28)
        this.tone('sine', 130, 36, 0.45, 0.55, t + 0.04)
        break
      case 'water': {
        const n = this.noiseHit(t, 0.7, 'bandpass', 700, 0.42, undefined, 1.5)
        n.fl.frequency.exponentialRampToValueAtTime(2400, t + 0.35)
        this.tone('sine', 240, 110, 0.45, 0.25)
        break
      }
      case 'chain':
        for (let i = 0; i < 4; i++) this.tone('square', 920 - i * 140, 540 - i * 80, 0.12, 0.1, t + i * 0.06)
        this.noiseHit(t, 0.25, 'highpass', 3000, 0.18)
        break
      case 'mulligan':
        for (let i = 0; i < 3; i++) {
          this.noiseHit(t + i * 0.07, 0.07, 'highpass', 2400, 0.14)
          this.tone('triangle', 480 + i * 140, 620 + i * 160, 0.08, 0.1, t + i * 0.07)
        }
        break
      case 'train':
        ;[0, 4, 7, 12].forEach((s, i) => this.tone('triangle', 523.25 * Math.pow(2, s / 12), 523.25 * Math.pow(2, s / 12), 0.22, 0.14, t + i * 0.055))
        break
      case 'evolve': {
        // Digimon / FFT celebratory evolution fanfare
        const notes = [[0, 0], [4, 0.07], [7, 0.14], [12, 0.21], [16, 0.30], [19, 0.40]]
        for (const [s, d] of notes) {
          const f = 392 * Math.pow(2, s / 12)
          this.tone('triangle', f, f * 1.005, d === 0.40 ? 0.65 : 0.22, 0.16, t + d)
          this.tone('sine', f * 2, f * 2, d === 0.40 ? 0.55 : 0.15, 0.08, t + d)
        }
        const n = this.noiseHit(t + 0.18, 0.45, 'bandpass', 1400, 0.14, undefined, 2)
        n.fl.frequency.exponentialRampToValueAtTime(5200, t + 0.6)
        break
      }
      case 'intercept':
        for (const [f, v] of [[1200, 0.12], [1720, 0.08], [2630, 0.06], [3400, 0.04]]) this.tone('sine', f, f * 0.98, 0.5, v)
        this.noiseHit(t, 0.12, 'highpass', 3000, 0.25)
        this.tone('sine', 150, 60, 0.25, 0.4)
        break
      case 'pike': this.tone('square', 900, 500, 0.05, 0.05); this.noiseHit(t, 0.05, 'highpass', 4000, 0.1); break
      case 'trample': this.tone('sine', 90, 45, 0.25, 0.4); this.noiseHit(t, 0.15, 'lowpass', 600, 0.25); break
      case 'dodge': {
        const n = this.noiseHit(t, 0.3, 'bandpass', 3000, 0.25, undefined, 3)
        n.fl.frequency.exponentialRampToValueAtTime(800, t + 0.28)
        for (let i = 0; i < 4; i++) this.tone('sine', 1500 + i * 400, 2000 + i * 400, 0.12, 0.06, t + 0.08 + i * 0.05)
        break
      }
      case 'miss': this.tone('sine', 1800, 2400, 0.1, 0.07); break
      case 'skill': {
        const base = 523.25 * p
        ;[0, 4, 7, 12, 16].forEach((s, i) => this.tone('triangle', base * Math.pow(2, s / 12), base * Math.pow(2, s / 12), 0.25, 0.13, t + i * 0.045))
        const n = this.noiseHit(t, 0.5, 'bandpass', 800, 0.15, undefined, 2)
        n.fl.frequency.exponentialRampToValueAtTime(6000, t + 0.45)
        break
      }
      case 'voice': {
        // cute chirp, pitched per species
        const f = 600 * p
        this.tone('sine', f, f * 1.5, 0.08, 0.12)
        this.tone('sine', f * 1.5, f * 1.1, 0.1, 0.1, t + 0.08)
        break
      }
      case 'tactic': {
        // horn call
        for (const [f, d] of [[196, 0], [293.66, 0.18], [392, 0.36]]) {
          const o = this.ctx.createOscillator(), g = this.ctx.createGain(), fl = this.ctx.createBiquadFilter()
          o.type = 'sawtooth'; o.frequency.value = f
          fl.type = 'lowpass'; fl.frequency.setValueAtTime(400, t + d); fl.frequency.linearRampToValueAtTime(2200, t + d + 0.2)
          o.connect(fl); fl.connect(g); g.connect(this.sfx)
          g.gain.setValueAtTime(0.0001, t + d)
          g.gain.exponentialRampToValueAtTime(0.16, t + d + 0.05)
          g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.7)
          o.start(t + d); o.stop(t + d + 0.75)
        }
        this.tone('sine', 110, 55, 0.6, 0.4, t + 0.36)
        break
      }
      case 'telegraph': this.tone('square', 880, 880, 0.08, 0.05); this.tone('square', 880, 880, 0.08, 0.05, t + 0.14); break
      case 'quake':
        this.tone('sine', 70, 30, 0.9, 0.7)
        this.noiseHit(t, 0.9, 'lowpass', 400, 0.5)
        break
      case 'roar': {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain(), fl = this.ctx.createBiquadFilter()
        o.type = 'sawtooth'; o.frequency.setValueAtTime(110, t); o.frequency.linearRampToValueAtTime(80, t + 1)
        fl.type = 'lowpass'; fl.frequency.value = 700
        o.connect(fl); fl.connect(g); g.connect(this.sfx)
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.4, t + 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1)
        o.start(t); o.stop(t + 1.2)
        this.noiseHit(t, 1.0, 'lowpass', 500, 0.4)
        break
      }
      case 'feather': this.noiseHit(t, 0.35, 'highpass', 2500, 0.12); this.tone('triangle', 1400, 700, 0.2, 0.06); break
      case 'heal': [0, 4, 7, 11].forEach((s, i) => this.tone('sine', 880 * Math.pow(2, s / 12), 880 * Math.pow(2, s / 12), 0.35, 0.08, t + i * 0.06)); break
      case 'spore': for (let i = 0; i < 6; i++) this.tone('sine', 300 + Math.random() * 300, 600 + Math.random() * 400, 0.1, 0.07, t + i * 0.05); break
      case 'retreat': this.tone('triangle', 700 * p, 200 * p, 0.35, 0.16); this.noiseHit(t, 0.25, 'highpass', 1500, 0.1); break
      case 'respawn': this.tone('sine', 400 * p, 900 * p, 0.15, 0.12); break
      case 'castleHit':
        this.noiseHit(t, 0.15, 'bandpass', 700, 0.3, undefined, 2)
        this.tone('triangle', 200, 90, 0.15, 0.25)
        break
      case 'moraleFull': this.tone('sine', 1320, 1320, 0.15, 0.08); this.tone('sine', 1760, 1760, 0.2, 0.08, t + 0.08); break
      case 'count': this.tone('square', 660, 660, 0.12, 0.08); break
      case 'go': {
        this.tone('sine', 110, 55, 0.8, 0.5)
        this.noiseHit(t, 0.6, 'bandpass', 500, 0.2)
        ;[0, 7, 12].forEach((s, i) => this.tone('sawtooth', 220 * Math.pow(2, s / 12), 220 * Math.pow(2, s / 12), 0.6, 0.06, t + 0.02 * i))
        break
      }
      case 'victory': {
        const notes = [[72, 0], [76, 0.14], [79, 0.28], [84, 0.42], [79, 0.62], [84, 0.76]]
        for (const [n, d] of notes) { const f = 440 * Math.pow(2, (n - 69) / 12); this.tone('square', f, f, d === 0.76 ? 0.8 : 0.18, 0.08, t + d); this.tone('triangle', f / 2, f / 2, 0.2, 0.1, t + d) }
        this.tone('sine', 110, 55, 0.5, 0.35, t + 0.76)
        break
      }
      case 'defeat': {
        const notes = [[67, 0], [66, 0.25], [65, 0.5], [64, 0.8]]
        for (const [n, d] of notes) { const f = 440 * Math.pow(2, (n - 69) / 12); this.tone('triangle', f, f, d === 0.8 ? 1.0 : 0.25, 0.12, t + d) }
        break
      }
      case 'reward': [0, 7, 12, 19].forEach((s, i) => this.tone('triangle', 660 * Math.pow(2, s / 12), 660 * Math.pow(2, s / 12), 0.25, 0.1, t + i * 0.06)); break
      case 'pick': this.tone('sine', 520, 1040, 0.18, 0.18); this.tone('triangle', 1040, 1040, 0.3, 0.08, t + 0.1); break
      case 'deny': this.tone('square', 200, 160, 0.12, 0.08); break
    }
  }
}

const THROTTLE = { hit: 0.05, hitEnemy: 0.05, shoot: 0.06, arrowHit: 0.05, pike: 0.08, trample: 0.12, castleHit: 0.12, miss: 0.1, voice: 0.08, hover: 0.05 }

// ---------------------------------------------------------------- tracks
// helpers: note numbers (MIDI). Each part returns note(s) or null for a 16th step.
const C4 = 60
const at = (pattern) => (s) => pattern[s] ?? null

function seqFrom(bars, stepsPerNote = 2) {
  // bars: array of notes (or null) each lasting stepsPerNote 16ths
  return (s) => (s % stepsPerNote === 0 ? bars[s / stepsPerNote] ?? null : null)
}

// Title / map: gentle C major adventure, 96 BPM, 4 bars x 16 = 64 steps (x2 variations)
const titleMel = [
  76, null, 79, null, 81, 79, 76, null, 74, null, 72, null, 74, 76, null, null,
  76, null, 79, null, 84, 83, 81, null, 79, null, 76, null, 74, null, null, null,
  72, null, 74, null, 76, 79, 81, null, 79, null, 76, null, 74, 72, 74, null,
  76, null, 72, null, 74, null, 67, null, 72, null, null, null, null, null, null, null,
]
const titleChords = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]]
const TRACKS = {
  title: {
    bpm: 96, len: 128,
    parts: [
      { inst: 'marimba', seq: (s) => (s % 2 === 0 ? titleMel[(s / 2) % 64] : null), vol: 0.9 },
      { inst: 'pad', seq: (s) => (s % 32 === 0 ? titleChords[Math.floor(s / 32) % 4] : null), vol: 1 },
      { inst: 'bass', seq: (s) => { const r = [48, 45, 41, 43][Math.floor(s / 32) % 4]; return s % 8 === 0 ? r : s % 8 === 6 ? r + 7 : null }, vol: 0.7 },
      { inst: 'shaker', seq: (s) => (s % 2 === 1 ? 1 : null), vol: 0.8 },
      { inst: 'kick', seq: (s) => (s % 16 === 0 ? 1 : null), vol: 0.5 },
    ],
  },
  battle: {
    bpm: 136, len: 64,
    parts: [
      { inst: 'taiko', seq: at({ 0: 1, 6: 1, 8: 1, 12: 1, 14: 1, 16: 1, 22: 1, 24: 1, 28: 1, 30: 1, 32: 1, 38: 1, 40: 1, 44: 1, 46: 1, 48: 1, 52: 1, 54: 1, 56: 1, 58: 1, 60: 1, 62: 1 }), vol: 0.9 },
      { inst: 'snare', seq: (s) => (s % 8 === 4 ? 1 : null), vol: 0.7 },
      { inst: 'hat', seq: (s) => (s % 2 === 0 ? 1 : null), vol: 0.8 },
      { inst: 'bass', seq: (s) => { const r = [50, 50, 48, 45][Math.floor(s / 16) % 4]; return [r, null, r + 12, null, r, r, null, r + 10][s % 8] ?? null }, vol: 0.8 },
      { inst: 'lead', seq: (s, bar) => {
        const a = [74, null, 77, 79, 81, null, 79, 77, 74, null, 72, 74, 77, null, null, null, 74, null, 77, 79, 81, null, 84, 81, 79, null, 77, 79, 74, null, null, null]
        const b = [86, null, 84, 81, 79, null, 81, 84, 81, null, 79, 77, 79, null, null, null, 77, null, 79, 81, 79, null, 77, 74, 72, null, 74, 77, 74, null, null, null]
        const m = bar % 2 ? b : a
        return s % 2 === 0 ? m[(s / 2) % 32] : null
      }, vol: 1 },
      { inst: 'pad', seq: (s) => (s % 16 === 0 ? [[62, 65, 69], [62, 65, 69], [60, 64, 67], [57, 60, 64]][Math.floor(s / 16) % 4] : null), vol: 0.8 },
    ],
  },
  boss: {
    bpm: 148, len: 64,
    parts: [
      { inst: 'taiko', seq: (s) => ([0, 3, 6, 8, 10, 12, 14].includes(s % 16) ? 1 : null), vol: 1 },
      { inst: 'snare', seq: (s) => (s % 8 === 4 ? 1 : s % 16 === 15 ? 1 : null), vol: 0.8 },
      { inst: 'hat', seq: () => 1, vol: 0.6 },
      { inst: 'bass', seq: (s) => { const r = [40, 40, 43, 38][Math.floor(s / 16) % 4]; return s % 2 === 0 ? (s % 4 === 0 ? r : r + 12) : null }, vol: 0.9 },
      { inst: 'lead', seq: (s, bar) => {
        const a = [76, null, 79, null, 76, 74, 76, null, 71, null, 72, 74, 76, null, 79, 81, 83, null, 81, 79, 76, null, 74, null, 76, null, null, null, null, null, null, null]
        const b = [88, null, 86, 83, 81, null, 79, 81, 83, null, 79, null, 76, null, 74, 76, 79, null, 76, 74, 71, null, 72, 74, 76, null, null, null, null, null, null, null]
        const m = bar % 2 ? b : a
        return s % 2 === 0 ? m[(s / 2) % 32] : null
      }, vol: 1 },
      { inst: 'pad', seq: (s) => (s % 16 === 0 ? [[64, 67, 71], [64, 67, 71], [60, 64, 67], [62, 66, 69]][Math.floor(s / 16) % 4] : null), vol: 0.9 },
    ],
  },
  result: {
    bpm: 88, len: 64,
    parts: [
      { inst: 'marimba', seq: seqFrom([72, 76, 79, 76, 77, 81, 84, 81, 79, 76, 72, 76, 74, 71, 67, null, 72, 76, 79, 84, 81, 77, 74, 77, 76, 72, 67, 71, 72, null, null, null], 2), vol: 0.8 },
      { inst: 'pad', seq: (s) => (s % 16 === 0 ? [[60, 64, 67], [53, 57, 60], [55, 59, 62], [60, 64, 67]][Math.floor(s / 16) % 4] : null) },
      { inst: 'bass', seq: (s) => (s % 8 === 0 ? [48, 41, 43, 48][Math.floor(s / 16) % 4] : null), vol: 0.6 },
    ],
  },
}
void C4
