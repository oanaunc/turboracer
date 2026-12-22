// A tumbling car: one rigid box whose corners meet the road and the walls.
const HX = .94, HY = .58, HZ = 2.15, CM = .56, INV = [3 / (HY * HY + HZ * HZ), 3 / (HX * HX + HZ * HZ), 3 / (HX * HX + HY * HY)]
const CORNERS = [[-HX, -CM, HZ], [HX, -CM, HZ], [-HX, -CM, -HZ], [HX, -CM, -HZ], [-.62, .72, .35], [.62, .72, .35], [-.62, .7, -1.05], [.62, .7, -1.05], [-HX, .12, HZ], [HX, .12, HZ], [-HX, .2, -HZ], [HX, .2, -HZ]]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const turn = (q, v) => { const [x, y, z, w] = q, t = cross([x, y, z], v).map(k => k * 2), c = cross([x, y, z], t); return [v[0] + w * t[0] + c[0], v[1] + w * t[1] + c[1], v[2] + w * t[2] + c[2]] }
const back = (q, v) => turn([-q[0], -q[1], -q[2], q[3]], v), mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
export class Wreck {
  // hit: world direction the blow came from (pointing into the car), force in m/s.
  constructor(d, hit, force) {
    const h = d.yaw / 2, p = -d.pitch / 2; this.q = mul([0, Math.sin(h), 0, Math.cos(h)], [Math.sin(p), 0, 0, Math.cos(p)]); this.p = [d.x, d.y + CM, d.z]; this.v = [d.vx, 1.2 + Math.min(4.2, force * .13), d.vz]; const F = turn(this.q, [0, 0, 1]), roll = cross([0, 1, 0], hit), k = Math.min(1, force / 26)
    this.w = [roll[0] * 5.2 * k + F[0] * k, d.rate + (cross(F, hit)[1]) * 3.4 * k, roll[2] * 5.2 * k + F[2] * k]; this.speed = Math.hypot(...this.v); this.t = 0; this.s = d.s; this.hits = []; this.rest = 0
  }
  step(dt, track, limit) {
    this.t += dt; this.hits.length = 0; const n = 4, h = dt / n, o = {}
    for (let k = 0; k < n; k++) {
      this.v[1] -= 9.81 * h; for (let i = 0; i < 3; i++) this.p[i] += this.v[i] * h
      const w = this.w, l = Math.hypot(...w); if (l > 1e-6) { const a = l * h / 2, s = Math.sin(a) / l; this.q = mul([w[0] * s, w[1] * s, w[2] * s, Math.cos(a)], this.q); const m = Math.hypot(...this.q); this.q = this.q.map(v => v / m) }
      track.local(this.p[0], this.p[2], this.s, o); this.s = (o.s % track.length + track.length) % track.length; const f = track.frame(this.s, {}), lim = limit(this.s, o.lat); let push = 0, side = 0
      for (const c of CORNERS) {
        const r = turn(this.q, c), x = this.p[0] + r[0], y = this.p[1] + r[1], z = this.p[2] + r[2], lat = (x - f.x) * f.rx + (z - f.z) * f.rz, along = (x - f.x) * f.tx + (z - f.z) * f.tz, g = f.y + lat * f.bank + along * f.grade
        if (y < g) { this.contact(r, [-f.rx * f.bank - f.tx * f.grade, 1, -f.rz * f.bank - f.tz * f.grade], .16, .62, [x, g, z]); push = Math.max(push, g - y) }
        const over = Math.abs(lat) - lim; if (over > 0) { const sg = Math.sign(lat); this.contact(r, [-f.rx * sg, 0, -f.rz * sg], .22, .4, [x, y, z]); if (over > Math.abs(side)) side = over * sg }
      }
      this.p[1] += push * .7; this.p[0] -= f.rx * side; this.p[2] -= f.rz * side; const a = Math.exp(-h * .35); for (let i = 0; i < 3; i++) this.w[i] *= a
    }
    this.speed = Math.hypot(...this.v); this.rest = this.speed < 1.6 && Math.hypot(...this.w) < .8 ? this.rest + dt : 0
  }
  contact(r, n, e, mu, at) {
    const l = Math.hypot(...n); n = n.map(v => v / l); const vel = () => { const c = cross(this.w, r); return [this.v[0] + c[0], this.v[1] + c[1], this.v[2] + c[2]] }, push = (d, j) => { for (let i = 0; i < 3; i++) this.v[i] += d[i] * j; const a = back(this.q, cross(r, d)), b = turn(this.q, a.map((v, i) => v * INV[i])); for (let i = 0; i < 3; i++) this.w[i] += b[i] * j }, mass = d => { const a = back(this.q, cross(r, d)); return 1 + a[0] * a[0] * INV[0] + a[1] * a[1] * INV[1] + a[2] * a[2] * INV[2] }
    const u = vel(), vn = dot(u, n); if (vn >= 0) return; const j = -(1 + (vn < -1.5 ? e : 0)) * vn / mass(n); push(n, j); const t = vel(), tn = dot(t, n), s = t.map((v, i) => v - n[i] * tn), q = Math.hypot(...s); if (q > .01) { const d = s.map(v => -v / q); push(d, Math.min(mu * j, q / mass(d))) }
    if (vn < -2.5 || q > 6) this.hits.push({ at, n, force: -vn, slide: q })
  }
  // Group origin sits on the road under the body.
  origin() { const r = turn(this.q, [0, -CM, 0]); return [this.p[0] + r[0], this.p[1] + r[1], this.p[2] + r[2]] }
}
