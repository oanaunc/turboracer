import { circuits } from './data.js'
// A closed course in metres. Control points come from the original routes and are
// scaled to real road lengths, then given gradients so crests and dips frame the view.
export const DISTRICTS = [
  { key: 'coast', scale: 3.3, width: 12, relief: 7, base: 7, crests: [[2, .9], [3, .5], [5, .28]] },
  { key: 'city', scale: 3.1, width: 15, relief: 2.6, base: 4, crests: [[2, .8], [3, .5]] },
  { key: 'canyon', scale: 3.4, width: 11.5, relief: 17, base: 24, crests: [[2, .8], [3, .55], [5, .25]] },
  { key: 'summit', scale: 3.4, width: 11, relief: 24, base: 60, crests: [[1, .7], [2, .7], [3, .3]] }
]
export const STEP = 2
export function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }
export function random(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
export class Track {
  constructor(id) {
    const c = circuits[id], d = DISTRICTS[c.district]; Object.assign(this, { id, circuit: c, district: d, width: d.width, half: d.width / 2 })
    const P = c.points.map(([x, z]) => [x * d.scale, z * d.scale]), n = P.length, R = 4096, raw = []
    for (let k = 0; k <= R; k++) {
      const u = k / R * n, i = Math.floor(u) % n, f = u - Math.floor(u), a = P[(i + n - 1) % n], b = P[i], q = P[(i + 1) % n], e = P[(i + 2) % n]
      raw.push([0, 1].map(j => .5 * (b[j] * 2 + (q[j] - a[j]) * f + (a[j] * 2 - b[j] * 5 + q[j] * 4 - e[j]) * f * f + (-a[j] + b[j] * 3 - q[j] * 3 + e[j]) * f ** 3)))
    }
    const D = [0]; for (let k = 1; k <= R; k++) D.push(D[k - 1] + Math.hypot(raw[k][0] - raw[k - 1][0], raw[k][1] - raw[k - 1][1]))
    const total = D[R]; this.count = Math.round(total / STEP); this.step = total / this.count; this.length = total
    const N = this.count; this.x = new Float32Array(N); this.y = new Float32Array(N); this.z = new Float32Array(N); this.tx = new Float32Array(N); this.tz = new Float32Array(N); this.curve = new Float32Array(N); this.bank = new Float32Array(N); this.grade = new Float32Array(N)
    for (let i = 0, k = 1; i < N; i++) {
      const s = i * this.step; while (k < R && D[k] < s) k++
      const f = (s - D[k - 1]) / Math.max(1e-6, D[k] - D[k - 1]); this.x[i] = raw[k - 1][0] + (raw[k][0] - raw[k - 1][0]) * f; this.z[i] = raw[k - 1][1] + (raw[k][1] - raw[k - 1][1]) * f
      const t = i / N * Math.PI * 2; let y = 0; d.crests.forEach(([h, a], j) => { y += a * Math.sin(t * h + hash(id * 7 + j) * 6.28) }); y = d.base + y * d.relief; this.y[i] = d.key === 'coast' ? 2.8 + Math.log1p(Math.exp((y - 2.8) * .7)) / .7 : y
    }
    // Round corners tighter than a road could be built.
    for (let pass = 0; pass < 60; pass++) for (const a of [this.x, this.z]) { const o = a.slice(); for (let i = 0; i < N; i++) a[i] = o[i] * .5 + (o[(i + N - 3) % N] + o[(i + 3) % N]) * .25 }
    const at = (a, i) => a[(i + N) % N]
    for (let i = 0; i < N; i++) { const x = at(this.x, i + 1) - at(this.x, i - 1), z = at(this.z, i + 1) - at(this.z, i - 1), l = Math.hypot(x, z); this.tx[i] = x / l; this.tz[i] = z / l; this.grade[i] = (at(this.y, i + 1) - at(this.y, i - 1)) / l }
    const c0 = new Float32Array(N); for (let i = 0; i < N; i++) { const a = Math.atan2(at(this.tx, i + 1), at(this.tz, i + 1)) - Math.atan2(at(this.tx, i - 1), at(this.tz, i - 1)); c0[i] = Math.atan2(Math.sin(a), Math.cos(a)) / (2 * this.step) }
    for (let i = 0; i < N; i++) { let s = 0; for (let k = -10; k <= 10; k++) s += at(c0, i + k); this.curve[i] = s / 21; this.bank[i] = Math.max(-.075, Math.min(.075, -this.curve[i] * 5)) }
    // Spatial index for nearest-road queries.
    this.cell = 40; this.grid = new Map(); for (let i = 0; i < N; i += 2) { const k = this.key(this.x[i], this.z[i]); (this.grid.get(k) || this.grid.set(k, []).get(k)).push(i) }
    this.radius = 0; for (let i = 0; i < N; i++) this.radius = Math.max(this.radius, Math.hypot(this.x[i], this.z[i]))
  }
  key(x, z) { return (Math.floor(x / this.cell) + 5000) * 10000 + Math.floor(z / this.cell) + 5000 }
  // Interpolated frame at distance s: right points to +lateral.
  frame(s, o = {}) {
    const N = this.count, u = ((s / this.step) % N + N) % N, i = Math.floor(u), j = (i + 1) % N, f = u - i, m = (a) => a[i] + (a[j] - a[i]) * f
    o.x = m(this.x); o.y = m(this.y); o.z = m(this.z); const tx = m(this.tx), tz = m(this.tz), l = Math.hypot(tx, tz); o.tx = tx / l; o.tz = tz / l; o.rx = -o.tz; o.rz = o.tx; o.curve = m(this.curve); o.bank = m(this.bank); o.grade = m(this.grade); return o
  }
  point(s, lat, o = {}) { this.frame(s, o); o.px = o.x + o.rx * lat; o.pz = o.z + o.rz * lat; o.py = o.y + lat * o.bank; return o }
  // Nearest sample: { d: unsigned distance, s, lat }, searching out to `reach`.
  nearest(x, z, reach = 120, o = {}) {
    const r = Math.ceil(reach / this.cell); let best = reach * reach, bi = -1; const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell)
    for (let ring = 0; ring <= r; ring++) {
      if (bi >= 0 && (ring - 1) * this.cell > Math.sqrt(best)) break
      for (let a = -ring; a <= ring; a++) for (let b = -ring; b <= ring; b++) { if (Math.max(Math.abs(a), Math.abs(b)) !== ring) continue; const g = this.grid.get((cx + a + 5000) * 10000 + cz + b + 5000); if (g) for (const i of g) { const dx = this.x[i] - x, dz = this.z[i] - z, q = dx * dx + dz * dz; if (q < best) { best = q; bi = i } } }
    }
    if (bi < 0) { o.d = Infinity; o.i = -1; return o }
    const dx = x - this.x[bi], dz = z - this.z[bi], along = dx * this.tx[bi] + dz * this.tz[bi]; o.i = bi; o.s = bi * this.step + along; o.lat = dx * -this.tz[bi] + dz * this.tx[bi]; o.d = Math.abs(o.lat); if (Math.abs(along) > this.step * 3) o.d = Math.sqrt(best); return o
  }
  // Refine a known position without a global search.
  local(x, z, s, o = {}) {
    const N = this.count, i0 = Math.round(s / this.step); let best = Infinity, bi = 0
    for (let k = -14; k <= 14; k++) { const i = ((i0 + k) % N + N) % N, q = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2; if (q < best) { best = q; bi = i } }
    const dx = x - this.x[bi], dz = z - this.z[bi]; o.s = bi * this.step + dx * this.tx[bi] + dz * this.tz[bi]; o.lat = dx * -this.tz[bi] + dz * this.tx[bi]; o.i = bi; return o
  }
}
