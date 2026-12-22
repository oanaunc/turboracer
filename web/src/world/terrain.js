import * as THREE from 'three/webgpu'
import { Fn, texture, attribute, positionWorld, normalWorld, vec2, vec3, vec4, float, mix, smoothstep, saturate, cameraPosition, length, abs, max, normalize, transformNormalToView, cameraViewMatrix, time, uniform, dot, pow, sin, floor, fract, dFdx, dFdy } from 'three/tsl'
import { fbm, ridge, noise, noiseTexture } from '../gfx/noise.js'
import { material, once, base, unzip } from '../gfx/assets.js'
import { random } from '../track.js'
import { tier } from '../gfx/tier.js'
const sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
export const BIOME = {
  coast: { hills: 13, freq: .0052, peaks: 210, range: ['hills1', 'hills2', 'hills3'], sea: true, ground: ['sparse_grass', 'withered_grass', 'gravelly_sand', 'cliff_side'], tint: [[1.75, 1.95, 1.25], [.72, .74, .5], [1.05, 1.02, 1], [.85, .95, 1.05]], grass: 1 },
  city: { hills: 1.2, freq: .006, peaks: 130, range: ['hills3', 'hills1'], ground: ['sparse_grass', 'concrete_pavers', 'gravelly_sand', 'rock_face'], tint: [[1.6, 1.85, 1.2], [1, 1, 1], [.8, .85, .95], [1, 1, 1]], grass: .7 },
  canyon: { hills: 26, freq: .0065, peaks: 250, range: ['canyon1', 'canyon2'], mesa: true, ground: ['withered_grass', 'red_sand', 'red_laterite_soil_stones', 'cliff_side'], tint: [[.95, .72, .48], [1.15, .88, .68], [1.35, 1.05, .85], [1.1, .92, .82]], grass: .3 },
  summit: { hills: 34, freq: .0058, peaks: 640, range: ['alpine1', 'alpine2', 'alpine3'], snow: 230, ground: ['sparse_grass', 'forrest_ground_01', 'gravelly_sand', 'aerial_rocks_02'], tint: [[1.5, 1.75, 1.2], [.72, .8, .58], [.85, .85, .88], [.95, .98, 1.08]], grass: 1 }
}
// River-eroded ranges from tools/mountains.c: height plus drainage, turned to a new angle on every circuit.
// The city at night only shows a far skyline of them, and phones a small picture: both load a half-size grid and smooth it back up.
const N0 = 1024, CELL = 5
const unpack = (b, n) => { const h = new Float32Array(n * n); for (let j = 0; j < n; j++) { let v = 0; for (let i = 0; i < n; i++) { const k = j * n + i; v = (v + b[k] + (b[k + n * n] << 8)) & 65535; h[k] = (v & 8191) / 8191 } } return { h, flow: b.subarray(2 * n * n) } }
const double = (a, n, out) => { const at = (x, y) => a[Math.min(n - 1, Math.max(0, y)) * n + Math.min(n - 1, Math.max(0, x))], W = [[0, 1, 0, 0], [-.0625, .5625, .5625, -.0625]], tmp = new Float32Array(n * 2 * n); for (let j = 0; j < n; j++) for (let i = 0; i < n * 2; i++) { const w = W[i & 1], x = i >> 1; tmp[j * n * 2 + i] = w[0] * at(x - 1, j) + w[1] * at(x, j) + w[2] * at(x + 1, j) + w[3] * at(x + 2, j) }; for (let j = 0; j < n * 2; j++) { const w = W[j & 1], y = j >> 1; for (let i = 0; i < n * 2; i++) { let v = 0; for (let k = 0; k < 4; k++) v += w[k] * tmp[Math.min(n - 1, Math.max(0, y - 1 + k)) * n * 2 + i]; out[j * n * 2 + i] = v } } return out }
const half = async name => { const { h, flow } = unpack(new Uint8Array(await unzip(await (await fetch(`${base}ranges/${name}-half.bin`)).arrayBuffer())), N0 / 2); return { h: double(h, N0 / 2, new Float32Array(N0 * N0)), flow: double(flow, N0 / 2, new Uint8ClampedArray(N0 * N0)) } }
const range = (name, light) => once('range' + name, async () => light ? half(name) : unpack(new Uint8Array(await unzip(await (await fetch(`${base}ranges/${name}.bin`)).arrayBuffer())), N0))
export class Terrain {
  async load() { const id = this.track.id, r = random(77 + id), a = r() * 6.283; this.range = await range(this.b.range[(id >> 2) % this.b.range.length], tier.small || this.track.district.key === 'city'); this.turn = [Math.cos(a), Math.sin(a), r() < .5 ? -1 : 1]; this.fit = 720 / (this.track.radius + 70); return this }
  sample(a, x, z) { const [c, s, m] = this.turn, f = this.fit / CELL, u = (x * c + z * s) * f * m + N0 / 2, v = (z * c - x * s) * f + N0 / 2; if (u < 1 || v < 1 || u > N0 - 2.01 || v > N0 - 2.01) return 0; const i = Math.floor(u), j = Math.floor(v), p = u - i, q = v - j, k = j * N0 + i; return (a[k] * (1 - p) + a[k + 1] * p) * (1 - q) + (a[k + N0] * (1 - p) + a[k + N0 + 1] * p) * q }
  constructor(track) {
    this.track = track; this.b = BIOME[track.district.key]; this.reach = track.radius + 260
    // Broad land surface follows the average road level so cuttings and banks stay plausible.
    const n = this.cn = 44, R = this.cr = track.radius + 900; this.coarse = new Float32Array(n * n)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * R, z = (j / (n - 1) * 2 - 1) * R; let s = 0, w = 0; for (let k = 0; k < track.count; k += 24) { const d2 = (track.x[k] - x) ** 2 + (track.z[k] - z) ** 2, q = 1 / (d2 + 900) ** 1.5; s += track.y[k] * q; w += q } this.coarse[j * n + i] = s / w }
    const a = 1.1 + track.id * 1.7; this.seaDir = [Math.cos(a), Math.sin(a)]; let m = -1e9; for (let i = 0; i < track.count; i++) m = Math.max(m, track.x[i] * this.seaDir[0] + track.z[i] * this.seaDir[1]); this.seaAt = m + 34; this.o = {}
  }
  low(x, z) { const n = this.cn, u = Math.min(n - 1.001, Math.max(0, (x / this.cr + 1) / 2 * (n - 1))), v = Math.min(n - 1.001, Math.max(0, (z / this.cr + 1) / 2 * (n - 1))), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, c = this.coarse, k = j * n + i; return (c[k] * (1 - a) + c[k + 1] * a) * (1 - b) + (c[k + n] * (1 - a) + c[k + n + 1] * a) * b }
  natural(x, z) {
    const b = this.b, id = this.track.id * 13.7, f = b.freq; let y = this.low(x, z), h = fbm(x * f + id, z * f - id, 5) * b.hills * 1.5 + noise(x * .045, z * .045) * .5
    if (b.mesa) {
      // Flat-topped buttes: broad shapes with a warped outline, side gullies, and hard rock ledges between softer slopes.
      const wx = x + noise(x * .021 + id, z * .021) * 15 + noise(x * .058, z * .058 + id) * 5, wz = z + noise(x * .021, z * .021 - id) * 15 + noise(x * .058 + id, z * .058) * 5, m = fbm(wx * .0036 + id, wz * .0036, 2) * 1.6, gully = Math.abs(noise(wx * .034 + id, wz * .034)), wall = sm(.1, .24, m) * (1 - sm(.24, .3, m)) + sm(.33, .42, m) * (1 - sm(.42, .48, m))
      let k = sm(.1, .24, m) * 27 + sm(.33, .42, m) * 23 - wall * gully * 9; const st = 7.5, q = k / st, e = q - Math.floor(q); k = k * .35 + (Math.floor(q) + sm(.05, .5, e)) * st * .65; h = h * .4 + k
    }
    const r = Math.hypot(x, z), far = sm(this.track.radius + 40, this.track.radius + 240, r), p = far * b.peaks * this.sample(this.range.h, x, z); h *= 1 - far * .75
    y += h + p
    if (b.sea) { const s = x * this.seaDir[0] + z * this.seaDir[1] - this.seaAt + fbm(x * .008, z * .008, 3) * 46; y = y * (1 - sm(-10, 90, s)) + (-9) * sm(-10, 90, s) }
    return y
  }
  height(x, z, q) {
    const t = this.track, o = q || t.nearest(x, z, 64, this.o); if (o.d === Infinity) return this.natural(x, z)
    const i = o.i, u = ((o.s / t.step) % t.count + t.count) % t.count, a = Math.floor(u), k = u - a, c = (a + 1) % t.count, y = t.y[a] * (1 - k) + t.y[c] * k, edge = Math.max(-t.half - 2, Math.min(t.half + 2, o.lat)), road = y + edge * t.bank[i], d = o.d - t.half, city = t.district.key === 'city'
    const w = sm(city ? 12 : 3.2, city ? 42 : 40, d); if (d < .2) return road - .07
    const ditch = city ? 0 : -.42 * sm(.9, 2.6, d) * (1 - sm(3, 5.4, d)); return (road - .05 + ditch) * (1 - w) + (w > 0 ? this.natural(x, z) * w : 0)
  }
}
export function sampleGround(set, uv1, w) { const a = texture(set.c, uv1), n = texture(set.n, uv1); return { c: a.rgb, n: n.rgb } }
export async function buildTerrain(scene, ter, sky, tier, cond = {}) {
  const t = ter.track, b = ter.b, group = new THREE.Group(), sets = await Promise.all(b.ground.map(n => material('ground', n))), N = Math.round(1500 / tier.terrain), H = t.radius + 160, FAR = Math.min(t.radius + 1900, 2480 / ter.fit)
  const warp = u => u * H
  const pos = new Float32Array((N + 1) ** 2 * 3), info = new Float32Array((N + 1) ** 2 * 2), W = N + 1, o = {}
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const k = j * W + i, x = warp(i / N * 2 - 1), z = warp(j / N * 2 - 1); t.nearest(x, z, 64, o); let y = ter.height(x, z, o); const d = o.d - t.half; if (d < 27) y -= .5 + sm(27, 12, d) * .9; pos.set([x, y, z], k * 3); info[k * 2] = Math.min(60, d); info[k * 2 + 1] = 0 }
  const nor = new Float32Array(pos.length); for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const l = j * W + Math.max(0, i - 1), r = j * W + Math.min(N, i + 1), d = Math.max(0, j - 1) * W + i, u = Math.min(N, j + 1) * W + i, gx = (pos[r * 3 + 1] - pos[l * 3 + 1]) / (pos[r * 3] - pos[l * 3]), gz = (pos[u * 3 + 1] - pos[d * 3 + 1]) / (pos[u * 3 + 2] - pos[d * 3 + 2]), q = 1 / Math.hypot(gx, 1, gz); nor.set([-gx * q, q, -gz * q], (j * W + i) * 3) }
  const mat = groundMaterial(ter, sets, cond), C = tier.small ? 3 : 9
  for (let cj = 0; cj < C; cj++) for (let ci = 0; ci < C; ci++) {
    const i0 = Math.floor(ci * N / C), i1 = Math.floor((ci + 1) * N / C), j0 = Math.floor(cj * N / C), j1 = Math.floor((cj + 1) * N / C), w = i1 - i0 + 1, h = j1 - j0 + 1, P = new Float32Array(w * h * 3), Q = new Float32Array(w * h * 3), I = new Float32Array(w * h * 2), ix = new Uint32Array((w - 1) * (h - 1) * 6); let q = 0
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = (j + j0) * W + i + i0, m = j * w + i; for (let c = 0; c < 3; c++) { P[m * 3 + c] = pos[k * 3 + c]; Q[m * 3 + c] = nor[k * 3 + c] } I[m * 2] = info[k * 2]; if (i < w - 1 && j < h - 1) { ix.set([m, m + w, m + 1, m + 1, m + w, m + w + 1], q); q += 6 } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); g.setAttribute('info', new THREE.BufferAttribute(I, 2)); g.setIndex(new THREE.BufferAttribute(ix, 1)); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = false; m.matrixAutoUpdate = false; group.add(m)
  }
  // Mountains get their own even grid so ridges and gullies keep their shape to the horizon.
  { const step = tier.terrain * 2.9, n = Math.ceil(2 * FAR / step), w = n + 1, Y = new Float32Array(w * w), F = new Float32Array(w * w); for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const x = -FAR + i * step, z = -FAR + j * step, k = j * w + i; if (Math.max(Math.abs(x), Math.abs(z)) < H - step * 3) continue; Y[k] = ter.natural(x, z) - (Math.max(Math.abs(x), Math.abs(z)) < H ? 2.5 : 0); F[k] = ter.sample(ter.range.flow, x, z) / 255 }
    const C = tier.small ? 4 : 8; for (let cj = 0; cj < C; cj++) for (let ci = 0; ci < C; ci++) { const i0 = Math.floor(ci * n / C), i1 = Math.floor((ci + 1) * n / C), j0 = Math.floor(cj * n / C), j1 = Math.floor((cj + 1) * n / C), cw = i1 - i0 + 1, ch = j1 - j0 + 1, P = new Float32Array(cw * ch * 3), Q = new Float32Array(cw * ch * 3), I = new Float32Array(cw * ch * 2), ix = []
      for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) { const gi = i + i0, gj = j + j0, k = gj * w + gi, m = j * cw + i, x = -FAR + gi * step, z = -FAR + gj * step, l = Y[gj * w + Math.max(0, gi - 1)], r = Y[gj * w + Math.min(n, gi + 1)], d = Y[Math.max(0, gj - 1) * w + gi], u = Y[Math.min(n, gj + 1) * w + gi], gx = (r - l) / (2 * step), gz = (u - d) / (2 * step), q = 1 / Math.hypot(gx, 1, gz); P.set([x, Y[k], z], m * 3); Q.set([-gx * q, q, -gz * q], m * 3); I[m * 2] = 90; I[m * 2 + 1] = F[k]; if (i < cw - 1 && j < ch - 1 && Math.max(Math.abs(x + step / 2), Math.abs(z + step / 2)) > H - step) ix.push(m, m + cw, m + 1, m + 1, m + cw, m + cw + 1) }
      if (!ix.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); g.setAttribute('info', new THREE.BufferAttribute(I, 2)); g.setIndex(ix); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m) } }
  // Fine verge strips that follow the road: gutter, ditch, bank.
  const lat = [-.1, .25, .6, 1, 1.5, 2.1, 2.8, 3.6, 4.6, 6, 8, 10.5, 13.5, 17, 21, 25.5, 30], L = lat.length, seg = tier.small ? 320 : 128
  for (const side of [-1, 1]) for (let s0 = 0; s0 < t.count; s0 += seg) {
    const n = Math.min(seg, t.count - s0) + 1, P = new Float32Array(n * L * 3), Q = new Float32Array(n * L * 3), I = new Float32Array(n * L * 2), ix = []
    for (let a = 0; a < n; a++) { const i = (s0 + a) % t.count; for (let k = 0; k < L; k++) { const l = side * (t.half + lat[k]), x = t.x[i] - t.tz[i] * l, z = t.z[i] + t.tx[i] * l, e = .5, hh = (X, Z) => ter.height(X, Z), y = hh(x, z) + (k ? noise(x * .5, z * .5) * .05 : 0) - (k === L - 1 ? .7 : 0), m = a * L + k, gx = (hh(x + e, z) - hh(x - e, z)) / (2 * e), gz = (hh(x, z + e) - hh(x, z - e)) / (2 * e), q = 1 / Math.hypot(gx, 1, gz); P.set([x, y, z], m * 3); Q.set([-gx * q, q, -gz * q], m * 3); I[m * 2] = lat[k]; if (a < n - 1 && k < L - 1) { const c = m + L; side > 0 ? ix.push(m, c, m + 1, m + 1, c, c + 1) : ix.push(m, m + 1, c, m + 1, c + 1, c) } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); g.setAttribute('info', new THREE.BufferAttribute(I, 2)); fix(ix, P); g.setIndex(ix); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m)
  }
  if (b.sea) group.add(sea(ter, sky, FAR))
  scene.add(group); return group
}
// Make every triangle face up.
export function fix(ix, P) { for (let i = 0; i < ix.length; i += 3) { const [a, b, c] = [ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3], ny = (P[b + 2] - P[a + 2]) * (P[c] - P[a]) - (P[b] - P[a]) * (P[c + 2] - P[a + 2]); if (ny < 0) { const k = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = k } } }
// Two shifted samples blended by slow noise: the photograph never lines up with itself, so nothing tiles.
function scatter(tex, u, k) { const l = k.mul(8), i = floor(l), f = fract(l), a = sin(vec2(3, 7).mul(i)).mul(.5), b = sin(vec2(3, 7).mul(i.add(1))).mul(.5), dx = dFdx(u), dy = dFdy(u), A = texture(tex, u.add(a)).grad(dx, dy).rgb, B = texture(tex, u.add(b)).grad(dx, dy).rgb; return mix(A, B, smoothstep(.2, .8, f.sub(A.sub(B).dot(vec3(1)).mul(.1)))) }
function groundMaterial(ter, S, cond) {
  const b = ter.b, nt = noiseTexture(), m = new THREE.MeshStandardNodeMaterial({ metalness: 0 }), p = positionWorld, info = attribute('info', 'vec2'), d = info.x, flow = info.y, dist = length(cameraPosition.sub(p)), T = b.tint.map(c => vec3(...c)), near = smoothstep(18, 70, dist).oneMinus()
  const N0 = texture(nt, p.xz.mul(.0013)), N1 = texture(nt, p.xz.mul(.0061)), N2 = texture(nt, p.xz.mul(.047)), N3 = texture(nt, p.xz.mul(.31)), slope = normalWorld.y.oneMinus(), pick = texture(nt, p.xz.mul(.004)).b
  const autumn = cond.season === 'autumn' ? vec3(1.18, .98, .66) : cond.season === 'spring' ? vec3(.92, 1.12, .8) : vec3(1)
  const lay = (i, s) => { const u = p.xz.mul(s), v = p.zx.mul(s * .137).add(.37), a = mix(scatter(S[i].c, v, pick), texture(S[i].c, u).rgb, near.mul(.75)), n = texture(S[i].n, u).rgb; return { c: a.mul(T[i]), n: n.xy.mul(2).sub(1).mul(near.mul(.85).add(.15)), r: n.z } }
  const g = lay(0, .42), h = lay(1, .3), v = lay(2, .55); g.c = g.c.mul(autumn)
  // Cliffs: two scales of rock on whichever wall faces us, with bedding that follows height.
  const tri = abs(normalWorld), side = smoothstep(-.12, .12, tri.x.sub(tri.z)), wall = q => { const a = vec2(p.x, p.y).mul(q), c = vec2(p.z, p.y).mul(q); return mix(scatter(S[3].c, a, pick), scatter(S[3].c, c, pick), side) }, far = smoothstep(40, 260, dist), rock0 = mix(wall(.085), wall(.0135), far.mul(.7).add(.15)), rn = mix(texture(S[3].n, mix(p.xy, p.zy, side).mul(.085)).rgb, texture(S[3].n, mix(p.xy, p.zy, side).mul(.0135)).rgb, far)
  const bed = p.y.add(N0.r.mul(b.mesa ? 26 : 90)).add(N2.g.mul(4)), strata = texture(nt, vec2(bed.mul(b.mesa ? .021 : .009), N0.g.mul(.2))).r, rock1 = rock0.mul(T[3]).mul(mix(vec3(.72, .7, .7), vec3(1.2, 1.12, 1.04), strata)).mul(b.mesa ? mix(vec3(1.12, .78, .62), vec3(1.1, 1.02, .86), smoothstep(.45, .62, strata)) : mix(vec3(.92, .95, 1.02), vec3(1.08, 1, .92), N0.b)), rock = b.snow ? mix(vec3(rock1.dot(vec3(.3, .55, .15))).mul(vec3(1.02, 1, 1)), rock1, .22).mul(.92) : rock1
  const wh = smoothstep(.36, .64, N1.g.mul(.6).add(N2.g.mul(.4))), cut = slope.add(N2.b.sub(.5).mul(.14)).add(N1.b.sub(.5).mul(.1)), green = b.mesa ? float(0) : smoothstep(b.snow ? 250 : 170, b.snow ? 60 : 50, p.y.add(N1.r.sub(.5).mul(150)).add(N0.g.sub(.5).mul(120))).mul(.2), wr = smoothstep(float(b.mesa ? .13 : .17).add(green), float(b.mesa ? .26 : .31).add(green.mul(1.15)), cut), scree = smoothstep(.09, .16, cut).mul(wr.oneMinus()).mul(smoothstep(80, 200, d.mul(3))), edge = d.add(N3.r.sub(.5).mul(1.5)).add(N2.r.sub(.5).mul(1.6)), wv = smoothstep(b.mesa ? .5 : 0, b.mesa ? 1.9 : 1, edge).oneMinus().mul(b.mesa ? 1 : .85)
  let c = mix(g.c, h.c, wh), n = mix(g.n, h.n, wh), r = mix(g.r, h.r, wh); c = mix(c, b.mesa ? v.c : v.c.dot(vec3(.33)).mul(vec3(.78, .75, .68)), wv); n = mix(n, v.n, wv); r = mix(r, v.r, wv)
  if (ter.track.district.key === 'city') { const u = smoothstep(70, 46, d.add(N1.r.mul(14))); c = mix(c, h.c, u); n = mix(n, h.n, u); r = mix(r, h.r, u) }
  c = mix(c, v.c.mul(.8), scree.mul(.75)); c = mix(c, rock, wr); n = mix(n, rn.xy.mul(2).sub(1).mul(1.3), wr); r = mix(r, rn.z, wr)
  // Forest canopy seen from afar: dark mottled crowns over the lower slopes.
  if (!b.mesa && ter.track.district.key !== 'city') { const crown = texture(nt, p.xz.mul(.021)).g.mul(.55).add(texture(nt, p.xz.mul(.083)).b.mul(.45)), wood = smoothstep(.38, .56, N1.g.mul(.55).add(N0.b.mul(.3)).add(flow.mul(.25))).mul(smoothstep(b.snow ? 300 : 220, b.snow ? 150 : 110, p.y.add(N1.b.sub(.5).mul(120)))).mul(smoothstep(90, 330, dist)).mul(smoothstep(.62, .42, slope)), leaf = cond.season === 'autumn' ? mix(vec3(.05, .06, .022), vec3(.2, .09, .025), smoothstep(.42, .6, N2.b)) : vec3(.032, .052, .02); c = mix(c, leaf.mul(smoothstep(.25, .75, crown).mul(1.5).add(.35)), wood.mul(.88)); n = mix(n, vec2(crown.sub(.5), N2.r.sub(.5)).mul(1.4), wood) }
  // Gullies hold damp soil and scrub.
  c = c.mul(mix(1, .68, smoothstep(.35, .8, flow).mul(smoothstep(60, 90, d))))
  if (b.sea) { const sand = smoothstep(2.2, .6, p.y.add(N2.r.mul(1.2))); c = mix(c, vec3(.52, .43, .3).mul(N3.r.mul(.3).add(.8)), sand); c = c.mul(mix(1, .5, smoothstep(.55, .1, p.y))) }
  c = c.mul(N1.r.mul(.5).add(.74)).mul(N0.r.mul(.5).add(.75)).mul(N2.g.mul(.25).add(.88))
  // Snow lies on ledges and fills gullies; steep faces stay bare rock.
  if (b.snow || cond.cover) {
    const low = cond.cover ? 1 : 0, line = b.snow || 160, alt = low ? float(1) : smoothstep(line - 50, line + 70, p.y.add(N1.r.sub(.5).mul(130))), hold = smoothstep(.36, .2, slope.add(N2.g.sub(.5).mul(.2)).add(N1.g.sub(.5).mul(.12)).sub(flow.mul(.1))), k = alt.mul(hold), G1 = texture(nt, p.xz.mul(1.7)), sc = vec3(.8).mul(mix(1, G1.r.mul(.16).add(.92), near)), sn = vec2(G1.g, G1.b).sub(.5).mul(.5).add(N3.rb.sub(.5).mul(.5))
    const drift = texture(nt, p.xz.mul(vec2(.021, .055))).r; c = mix(c, sc.mul(mix(vec3(.8, .87, .98), vec3(.98, .98, .97), drift.mul(.7).add(N1.b.mul(.3)))), k); n = mix(n, sn.mul(near).add(vec2(drift.sub(.5).mul(.3), N2.r.sub(.5).mul(.2))), k); r = mix(r, .74, k)
  }
  m.colorNode = vec4(c, 1); m.roughnessNode = max(r, .7); m.userData.dry = true
  const nw = normalize(normalWorld.add(vec3(n.x, 0, n.y.negate()).mul(.75))); m.normalNode = transformNormalToView(nw); return m
}
function sea(ter, sky, R) {
  const nt = noiseTexture(), g = new THREE.CircleGeometry(4200, 64); g.rotateX(-Math.PI / 2); const m = new THREE.MeshPhysicalNodeMaterial({ metalness: 0, roughness: .08 }), p = positionWorld, dist = length(cameraPosition.sub(p))
  const w = (s, vx, vz) => texture(nt, p.xz.mul(s).add(vec2(time.mul(vx), time.mul(vz)))).rg.sub(.5), k = smoothstep(900, 60, dist).mul(.8).add(.2), n = w(.012, .006, .004).add(w(.041, -.01, .012).mul(.8)).add(w(.17, .03, -.02).mul(.55)).mul(k).mul(.55)
  m.colorNode = vec4(mix(vec3(.006, .05, .07), vec3(.004, .02, .042), smoothstep(20, 300, dist)), 1); m.roughnessNode = mix(.07, .28, smoothstep(40, 900, dist)); m.normalNode = transformNormalToView(normalize(vec3(n.x, 1, n.y))); m.ior = 1.33
  const o = new THREE.Mesh(g, m); o.position.y = .15; o.receiveShadow = true; return o
}
// Height and road distance for shaders that plant things on the ground.
export function heightTexture(ter) {
  const N = 1024, R = ter.track.radius + 90, d = new Float32Array(N * N * 4), o = {}
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i / (N - 1) * 2 - 1) * R, z = (j / (N - 1) * 2 - 1) * R; ter.track.nearest(x, z, 64, o); const k = (j * N + i) * 4; d[k] = ter.height(x, z, o); d[k + 1] = Math.min(64, o.d - ter.track.half) }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return { t, N, R }
}
