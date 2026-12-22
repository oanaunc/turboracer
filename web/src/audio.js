// Engine, tyres, wind and rain are synthesised live; knocks and music are recordings.
const CODE = `registerProcessor('motor', class extends AudioWorkletProcessor {
  constructor(o) { super(); const c = o.processorOptions; this.t = { rpm: 900, load: 0, boost: 0, skid: 0, wind: 0, rain: 0, gain: 0 }; this.c = { ...this.t }; this.cyl = c.cyl; this.tune = c.tune; this.ph = 0; this.w = 0; this.l = [0,0,0,0,0,0,0,0]; this.n = 22222; this.port.onmessage = e => Object.assign(this.t, e.data) }
  process(_, [out]) { const o = out[0], c = this.c, t = this.t, l = this.l, k = 1 / (sampleRate * .03), T = 6.283185
    for (let i = 0; i < o.length; i++) {
      c.rpm += (t.rpm - c.rpm) * k * 1.4; c.load += (t.load - c.load) * k; c.boost += (t.boost - c.boost) * k * .6; c.skid += (t.skid - c.skid) * k * .8; c.wind += (t.wind - c.wind) * k * .3; c.rain += (t.rain - c.rain) * k * .2; c.gain += (t.gain - c.gain) * k * .5
      this.n = (Math.imul(this.n, 1664525) + 1013904223) | 0; const n = this.n / 2147483648; this.ph += c.rpm / 60 * this.cyl / 2 * this.tune / sampleRate; if (this.ph > 64) this.ph -= 64; const p = this.ph % 1
      let s = 0; for (let h = 1; h < 9; h++) s += Math.sin(T * p * h + h * h * .7) / Math.pow(h, .8 + (1 - c.load) * .35); s += .6 * Math.sin(T * this.ph * .5) + .34 * Math.sin(T * this.ph * .25 + 1) + .22 * Math.sin(T * this.ph * 1.5); let raw = s * .3 + n * Math.exp(-p * 7) * (.3 + c.load * .7); raw = Math.tanh(raw * (1 + c.load * 1.3)); const f = Math.min(.95, (420 + c.load * 3400 + c.rpm * .42) / sampleRate * T); l[0] += (raw - l[0]) * f; l[1] += (l[0] - l[1]) * f
      this.w += T * (2100 + c.rpm * .42) / sampleRate; if (this.w > T) this.w -= T; const turbo = c.boost * (.05 * Math.sin(this.w) + .07 * n) + c.load * .008 * Math.sin(this.w); l[2] += (n - l[2]) * .28; l[3] += (l[2] - l[3]) * .12; l[4] += (n - l[4]) * .02; l[5] += (n - l[5]) * .5; l[6] += (l[5] - l[6]) * .08; const sq = (l[2] - l[3]) * c.skid * 1.5 + Math.sin(T * this.ph * .013 + this.w * .37) * c.skid * .05
      o[i] = Math.tanh((l[1] * (.5 + c.load * .32) + turbo + sq + l[4] * c.wind * .8) * c.gain * 1.6) * .75 + (l[5] - l[6]) * c.rain * .09
    } return true } })`
export class Sound {
  constructor(options) { Object.assign(this, { fx: {}, last: {}, vol: { engine: .8, effects: .9, music: .5, ...options } })
    // Silence while the page is out of sight: another tab, a locked phone or another app.
    document.addEventListener('visibilitychange', () => { const s = this.song; if (document.hidden) { this.rest = !!s && !s.paused; s?.pause(); this.ctx?.suspend() } else if (this.ctx) { this.ctx.resume(); if (this.rest) s.play().catch(() => {}) } })
  }
  // Must be called from a tap or key press.
  async start(music) {
    if (this.ctx) { this.ctx.resume(); if (music) this.play(music); return } const x = this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.out = x.createDynamicsCompressor(); this.out.threshold.value = -14; this.out.ratio.value = 5; this.out.connect(x.destination); if (music) this.play(music)
    const url = URL.createObjectURL(new Blob([CODE], { type: 'text/javascript' })); try { await x.audioWorklet.addModule(url) } catch { return } const make = (cyl, tune) => { const n = new AudioWorkletNode(x, 'motor', { numberOfInputs: 0, outputChannelCount: [1], processorOptions: { cyl, tune } }), p = x.createStereoPanner(), g = x.createGain(); g.gain.value = this.vol.engine * .5; n.connect(p).connect(g).connect(this.out); return { n, p, g } }; this.me = make(8, 1); this.near = make(6, 1.12)
    await Promise.all(['impact', 'nitro', 'takedown', 'land', 'whoosh', 'spark'].map(async k => { try { this.fx[k] = await x.decodeAudioData(await (await fetch(new URL(`audio/${k}.wav`, document.baseURI))).arrayBuffer()) } catch {} }))
  }
  play(name) { if (this.tune === name) { this.song?.play().catch(() => {}); return } this.song?.pause(); this.tune = name; const a = this.song = new Audio(new URL(`audio/${name}.m4a`, document.baseURI)); a.loop = true; a.volume = this.vol.music; a.play().catch(() => {}) }
  hit(name, vol = 1, rate = 1, gap = .06) { const x = this.ctx, b = this.fx[name]; if (!x || !b || x.currentTime - (this.last[name] || -9) < gap) return; this.last[name] = x.currentTime; const s = x.createBufferSource(), g = x.createGain(); s.buffer = b; s.playbackRate.value = rate * (.93 + Math.random() * .14); g.gain.value = vol * this.vol.effects; s.connect(g).connect(this.out); s.start() }
  update(d, inp, near, rain, live) {
    if (!this.me) return; const sp = Math.abs(d.speed), idle = !live; this.me.n.port.postMessage({ rpm: 900 + d.rpm * 6700, load: inp.gas ? (d.boost ? 1 : .75) : .06, boost: d.boost ? 1 : 0, skid: d.drift && sp > 12 ? Math.min(1, Math.abs(d.slip) * 2.5) : inp.brake && sp > 24 ? .35 : 0, wind: Math.min(1, sp / 75), rain, gain: idle ? 0 : 1 })
    if (near && live) { const dx = near.x - d.x, dz = near.z - d.z, l = Math.hypot(dx, dz), dop = 1 + ((d.vx - near.vx) * dx + (d.vz - near.vz) * dz) / (l || 1) / 340; this.near.n.port.postMessage({ rpm: (900 + near.rpm * 6700) * dop, load: .8, wind: 0, gain: .75 / (1 + (l / 9) ** 2) }); this.near.p.pan.value = Math.max(-1, Math.min(1, (dx * -Math.cos(d.yaw) + dz * Math.sin(d.yaw)) / 9)) } else this.near.n.port.postMessage({ gain: 0 }); if (d.boost && !this.was) this.hit('nitro', .6); this.was = d.boost
  }
  set(k, v) { this.vol[k] = v; if (k === 'music' && this.song) this.song.volume = v; if (k === 'engine') for (const m of [this.me, this.near]) if (m) m.g.gain.value = v * .5 }
  hush(on) { if (this.me) for (const m of [this.me, this.near]) m.n.port.postMessage({ gain: on ? 0 : 1, rain: 0 }) }
}
