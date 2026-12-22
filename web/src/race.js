import { Driver } from './drive.js'
import { Wreck } from './wreck.js'
import { random } from './track.js'
import { ORDER } from './prices.js'
export const MODES = {
  circuit: { name: 'Circuit', line: '3 laps, 7 rivals', laps: 3, rivals: 7 }, sprint: { name: 'Time attack', line: '2 laps against the clock', laps: 2, rivals: 0 }, drift: { name: 'Drift run', line: '1 lap, highest score', laps: 1, rivals: 0 },
  elimination: { name: 'Elimination', line: 'Last place is out every 20 seconds', laps: 9, rivals: 7 }, knockdown: { name: 'Knockdown', line: 'Wreck 3 rivals in 3 laps', laps: 3, rivals: 7 }, duel: { name: 'Duel', line: '3 laps against the district champion', laps: 3, rivals: 1 }, opening: { name: 'First drive', line: 'A night on loan', laps: Infinity, rivals: 3, length: 2100, roll: 44 }, free: { name: 'Free drive', line: 'No clock, no rivals', laps: Infinity, rivals: 0 }
}
export const NAMES = ['Mika', 'Sol', 'Juno', 'Dario', 'Wren', 'Kaito', 'Ines', 'Bruno', 'Tova', 'Rafa', 'Lior', 'Nadia']
// How much a rival who is far ahead slows for corners, on top of easing off on the straights.
const EASE = 1
// Rivals grow with the player: gentle on the first track, at full pace on the last.
export const FIELD = { first: .86, last: 1.04 }, field = id => FIELD.first + (FIELD.last - FIELD.first) * Math.max(0, ORDER.indexOf(id)) / (ORDER.length - 1)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
export const WRECK_WALL = 15, WRECK_CAR = 15, LIFT = 2.8
export class Race {
  // cars: specs, player first. on(event, data) reports crashes, laps, finishes and countdown ticks.
  constructor(track, ter, cars, { mode = 'circuit', laps, on = () => {}, seed = 7, start } = {}) {
    const M = MODES[mode]; Object.assign(this, { track, mode, on, laps: laps ?? M.laps, time: 0, clock: -3.6, state: 'grid', score: 0, chain: 0, multi: 1, hold: 0, knocked: 0, nextOut: 20, slow: 0, got: 0 }); this.chips = mode === 'free' || M.roll ? [] : this.scatter(); const r = random(seed + track.id * 13), n = cars.length
    this.cars = cars.map((spec, i) => { const d = new Driver(track, ter, spec), slot = i ? i - 1 : n - 1, L = track.length; d.place(start != null ? start : ((L - 9 - slot * 8.5) % L + L) % L, start != null ? 2.4 : slot % 2 ? 2.6 : -2.6); return { d, spec, i, player: !i, name: i ? NAMES[(i * 5 + track.id * 3) % 12] : 'You', lap: 0, best: 0, lapAt: 0, last: 0, done: 0, out: false, wreck: null, ghost: 0, line: (r() - .5) * track.half, want: 0, skill: (.93 + r() * .09) * (i ? field(track.id) : 1), react: r() * .35, stuck: 0, place: i + 1 } })
    // A rolling start: everyone is already at speed, the rivals strung out ahead.
    if (M.roll) for (const c of this.cars) { const d = c.d; d.place((start + c.i * 34) % track.length, c.i ? (c.i % 2 ? 2.4 : -2.4) : 0); d.vx = Math.sin(d.yaw) * (d.speed = M.roll); d.vz = Math.cos(d.yaw) * M.roll; d.progress = start + c.i * 34; c.react = 0 } this.from = start || 0; this.until = M.length || 0
    if (mode === 'free' || M.roll) { this.state = 'race'; this.clock = 0 } this.me = this.cars[0]; this.rank()
  }
  // Twelve memory chips from the father's notebook, spread over a lap; each one also refills nitro.
  scatter() { const t = this.track, L = t.length; return Array.from({ length: 12 }, (_, i) => { const s = (L * (i + 1) / 13 + 30) % L, p = t.point(s, (i % 3 - 1) * t.half * .5); return { s, x: p.px, y: p.py, z: p.pz, got: false } }) }
  collect() { const c = this.me, d = c.d; if (c.wreck || c.done) return; for (const p of this.chips) if (!p.got && (p.x - d.x) ** 2 + (p.z - d.z) ** 2 < 6.8) { p.got = true; this.got++; d.nitro = Math.min(1, d.nitro + .22); this.on('chip', { p, n: this.got }) } }
  limit = (s, lat) => { const t = this.track; return t.limit ? t.limit[lat > 0 ? 1 : 0][Math.floor(s / t.step) % t.count] : t.half + 1 }
  // Corner speed from grip, looking ahead far enough to brake.
  pace(c) { const t = this.track, d = c.d, grip = 16.2 * d.grip * c.skill, o = {}; let v = 200; for (let a = 0; a < 130; a += 8) { const k = Math.abs(t.frame(d.s + a, o).curve), top = Math.sqrt(grip / Math.max(k, 1e-4)); v = Math.min(v, Math.sqrt(top * top + 2 * 15 * a)) } return v }
  drive(c, dt) {
    const t = this.track, d = c.d, me = this.me.d, o = {}, ahead = 9 + d.speed * .5, room = t.half - 1.7; let bend = t.frame(d.s + ahead * 2, o).curve; let block = 200, want = clamp(c.line * .55 + clamp(bend * 420, -1, 1) * room * .5, -room, room)
    for (const e of this.cars) { if (e === c || e.out || c.ghost > 0) continue; const gap = ((e.d.s - d.s + t.length * 1.5) % t.length) - t.length / 2; if (gap > 0 && gap < 9 + Math.max(0, d.speed - e.d.speed) * 1.6 + 6 && Math.abs(e.d.lat - d.lat) < 2.5) want = e.d.lat + (e.d.lat > 0 ? -1 : 1) * 3.1
      // Same line and closing: match the car ahead before contact. Leave a little nerve against the player.
      if (gap > 0 && Math.abs(e.d.lat - d.lat) < 2.1) { const vs = e.wreck ? 0 : Math.max(0, e.d.speed); block = Math.min(block, Math.sqrt(vs * vs + 2 * (e.player ? 16 : 12) * Math.max(0, gap - 5.2))) } }
    c.want += (clamp(want, -room, room) - c.want) * Math.min(1, dt * 1.6); const f = t.frame(d.s + ahead, o), a = Math.atan2(f.x + f.rx * c.want - d.x, f.z + f.rz * c.want - d.z), e = wrap(a - d.yaw); let gap = d.progress - me.progress, band = this.mode === 'free' ? 0 : clamp(-gap / 260, -.09, .1), v = Math.min(this.pace(c) * (1 + Math.min(0, band) * EASE), block); // a rival far ahead eases off in corners too, so twisty tracks stay open to the end
     d.top = c.spec.speed * 1.22 * (c.skill + band)
    const drift = d.lat + (d.vx * f.rx + d.vz * f.rz) * .55; if (Math.abs(drift) > t.half + .3) v = Math.min(v, Math.max(10, d.speed * .8))
    return { steer: clamp(-e * 3.2, -1, 1), gas: d.speed < v ? 1 : 0, brake: d.speed > v + 2.5 ? clamp((d.speed - v) / 9, .25, 1) : 0, hand: false, nitro: gap < -30 && Math.abs(bend) < .003 }
  }
  crash(c, hit, force, by) {
    if (this.until && c.player) return // nobody's first minute ends on its roof
    if (c.wreck || c.ghost > 0 || c.out) return; c.wreck = new Wreck(c.d, hit, force); c.at = c.d.s; this.on('wreck', { c, hit, force, by }); if (c.player) { this.slow = .9; this.chain = 0; this.multi = 1 } else if (by?.player) { this.knocked++; this.add(1500, 'TAKEDOWN'); if (this.mode === 'knockdown' && this.knocked >= 3) this.finish(this.me) }
  }
  reset(c) { const d = c.d, p = d.progress, nitro = d.nitro, s = c.wreck ? c.wreck.s : d.s, o = {}; let ds = ((s - d.s + this.track.length * 1.5) % this.track.length) - this.track.length / 2; const wreck = c.wreck; c.wreck = null; let lat = 0; for (const l of [0, 3, -3]) if (!this.cars.some(e => e !== c && !e.wreck && Math.abs(((e.d.s - s + this.track.length * 1.5) % this.track.length) - this.track.length / 2) < 7 && Math.abs(e.d.lat - l) < 2.4)) { lat = l; break }
    const roll = this.state === 'grid' ? 0 : wreck ? 22 : 12; d.place(s, lat); d.progress = p + ds; d.nitro = nitro; const f = this.track.frame(s, o); d.vx = f.tx * roll; d.vz = f.tz * roll; d.speed = roll; d.drift = false; d.steer = 0; d.pitch = d.pitchT; d.roll = d.rollT; c.want = lat; c.ghost = 1.8; c.stuck = 0; this.on('reset', { c }) }
  add(n, label) { this.chain += n; this.hold = 1.6; if (label) this.on('skill', { label, n }) }
  step(dt, input) {
    if (this.slow > 0) { this.slow -= dt; dt *= .42 } this.clock += dt; if (this.state === 'grid') { const k = Math.ceil(-this.clock); if (k !== this.tick) { this.tick = k; this.on('count', { n: k }) } if (this.clock >= 0) { this.state = 'race'; this.clock = 0 } }
    const go = this.state !== 'grid', idle = { steer: 0, gas: 0, brake: 0, hand: false, nitro: false }
    for (const c of this.cars) {
      if (c.out) continue; c.ghost = Math.max(0, c.ghost - dt); const d = c.d
      if (c.wreck) { const w = c.wreck; w.step(dt, this.track, this.limit); for (const h of w.hits) this.on('scrape', { c, ...h }); [d.x, d.y, d.z] = w.origin(); if (w.t > LIFT + (c.player ? 0 : .4) || (w.rest > .5 && w.t > 1.5)) this.reset(c); continue }
      let inp = !go ? idle : c.player && !c.done ? input : this.drive(c, dt); if (c.done) inp = { ...inp, gas: d.speed > 26 ? 0 : inp.gas, nitro: false }; if (go && !c.player && this.clock < c.react) inp = idle
      for (let i = 0; i < 2; i++) { const was = d.impact, vx = d.vx, vz = d.vz; d.step(dt / 2, inp); if (d.impact > was + .02) { const f = this.track.frame(d.s, {}), sg = Math.sign(d.lat), force = d.impact * 14, hit = [-f.rx * sg, 0, -f.rz * sg], real = Math.max(force, Math.abs((vx * f.rx + vz * f.rz))); this.on('bump', { c, hit, force: real }); if (c.player && this.chain && real > 5) { this.chain = 0; this.multi = 1; this.on('lost', {}) } if (real > WRECK_WALL && !(this.until && c.player)) { d.vx = vx; d.vz = vz; this.crash(c, hit, real) ; break } } }
      if (go && !c.player && !c.done) { c.stuck = d.speed < 4 ? c.stuck + dt : 0; if (c.stuck > 2.5) this.reset(c) }
      if (this.until && c.player && !c.done && d.progress - this.from >= this.until) this.finish(c)
      const lap = Math.floor(d.progress / this.track.length); if (go && lap > c.lap) { c.lap = lap; const t = this.clock - c.lapAt; c.lapAt = this.clock; c.last = t; if (!c.best || t < c.best) c.best = t; this.on('lap', { c, lap, t }); if (lap >= this.laps) this.finish(c) }
    }
    this.touch(dt); this.rank(); if (this.state === 'race') { this.skills(dt); this.collect() }
    if (this.mode === 'elimination' && this.state === 'race' && this.clock > this.nextOut) { this.nextOut += 20; const live = this.cars.filter(c => !c.out && !c.done); const l = live.sort((a, b) => b.place - a.place)[0]; if (l) { l.out = !l.player; this.on('out', { c: l }); if (l.player) this.finish(l, true) } const left = this.cars.filter(c => !c.out); if (left.length === 1 && !this.me.done) this.finish(this.me) }
  }
  // Two circles a car: enough for side swipes, nudges and spins.
  touch(dt) {
    const L = this.cars.filter(c => !c.out && !c.wreck); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j], A = a.d, B = b.d; if (a.ghost > 0 || b.ghost > 0 || (A.x - B.x) ** 2 + (A.z - B.z) ** 2 > 36 || Math.abs(A.y - B.y) > 3) continue; let best = 0, nx = 0, nz = 0, ea = 0, eb = 0
      for (const p of [-1.15, 1.15]) for (const q of [-1.15, 1.15]) { const dx = B.x + Math.sin(B.yaw) * q - A.x - Math.sin(A.yaw) * p, dz = B.z + Math.cos(B.yaw) * q - A.z - Math.cos(A.yaw) * p, l = Math.hypot(dx, dz) || .01, over = 2.02 - l; if (over > best) { best = over; nx = dx / l; nz = dz / l; ea = p; eb = q } }
      if (!best) continue; A.x -= nx * best / 2; A.z -= nz * best / 2; B.x += nx * best / 2; B.z += nz * best / 2; const v = (A.vx - B.vx) * nx + (A.vz - B.vz) * nz; if (v <= 0) continue; const k = v * .66; A.vx -= nx * k; A.vz -= nz * k; B.vx += nx * k; B.vz += nz * k
      const twist = (d, e, s) => { d.rate += (Math.cos(d.yaw) * nx - Math.sin(d.yaw) * nz) * e * k * .16 * s }; twist(A, ea, -1); twist(B, eb, 1); if (v > 1.5) this.on('bump', { c: a, hit: [-nx, 0, -nz], force: v, other: b }); if (v > (a.player || b.player ? WRECK_CAR : 23)) { const fa = Math.sin(A.yaw) * nx + Math.cos(A.yaw) * nz, fb = -(Math.sin(B.yaw) * nx + Math.cos(B.yaw) * nz), loser = fa > fb ? b : a, by = loser === a ? b : a; this.crash(loser, loser === b ? [nx, 0, nz] : [-nx, 0, -nz], v, by); if (v > 26) this.crash(by, loser === b ? [-nx, 0, -nz] : [nx, 0, nz], v, loser) }
    } void dt
  }
  // Clean driving, slides, near misses and drafting build a chain that banks when you settle.
  skills(dt) {
    const c = this.me, d = c.d; if (c.wreck || c.done) return; if (d.drift && Math.abs(d.slip) > .14 && d.speed > 14) this.add(dt * (90 + Math.abs(d.slip) * 420)); if (d.speed > d.top * .92) this.add(dt * 40)
    for (const e of this.cars) { if (e.player || e.out || e.wreck) continue; const dx = Math.hypot(e.d.x - d.x, e.d.z - d.z); if (dx < 3.4 && d.speed - e.d.speed > 6 && !e.near) { e.near = 1; this.add(250, 'NEAR MISS'); this.multi = Math.min(5, this.multi + .5) } else if (dx > 8) e.near = 0 }
    if (this.chain > 0) { this.multi = Math.min(5, 1 + Math.floor(this.chain / 1200) * .5 + (this.multi % .5)); this.hold -= dt; if (this.hold <= 0) { const n = Math.round(this.chain * this.multi); this.score += n; this.on('bank', { n }); this.chain = 0; this.multi = 1 } }
  }
  rank() { const v = c => c.out ? -1e9 + c.i : c.done ? 1e9 - c.done : c.d.progress; [...this.cars].sort((a, b) => v(b) - v(a)).forEach((c, i) => { c.place = i + 1 }) }
  finish(c, lost = false) { if (c.done) return; c.done = this.clock || .001; this.rank(); c.final = lost ? this.cars.filter(e => !e.out).length : c.place; if (c.player) { if (this.chain) { this.score += Math.round(this.chain * this.multi); this.chain = 0 } this.on('finish', { c, lost }) } }
}
