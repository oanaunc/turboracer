import * as THREE from 'three/webgpu'
import { Fn, texture, attribute, positionWorld, normalWorld, vec2, vec3, vec4, float, mix, smoothstep, saturate, cameraPosition, length, abs, max, normalize, transformNormalToView, cameraViewMatrix, time, uniform, dot, pow, sin } from 'three/tsl'
import { fbm, ridge, noise, noiseTexture } from '../gfx/noise.js'
import { material } from '../gfx/assets.js'
const sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
export const BIOME = {
  coast: { hills: 13, freq: .0052, peaks: 150, sea: true, ground: ['sparse_grass', 'withered_grass', 'gravelly_sand', 'cliff_side'], tint: [[1.75, 1.95, 1.25], [.72, .74, .5], [1.05, 1.02, 1], [.85, .95, 1.05]], grass: 1 },
  city: { hills: 1.2, freq: .006, peaks: 60, ground: ['sparse_grass', 'concrete_pavers', 'gravelly_sand', 'rock_face'], tint: [[1.6, 1.85, 1.2], [1, 1, 1], [.8, .85, .95], [1, 1, 1]], grass: .7 },
  canyon: { hills: 26, freq: .0065, peaks: 170, mesa: true, ground: ['withered_grass', 'red_sand', 'red_laterite_soil_stones', 'cliff_side'], tint: [[.95, .72, .48], [1.15, .88, .68], [1.35, 1.05, .85], [1.1, .92, .82]], grass: .3 },
  summit: { hills: 34, freq: .0058, peaks: 420, snow: 190, ground: ['sparse_grass', 'forrest_ground_01', 'gravelly_sand', 'aerial_rocks_02'], tint: [[1.5, 1.75, 1.2], [.72, .8, .58], [.85, .85, .88], [.95, .98, 1.08]], grass: 1 }
}
export class Terrain {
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
    if (b.mesa) { const m = fbm(x * .0042 + id, z * .0042, 3) * 1.6; h = h * .45 + sm(.12, .22, m) * 26 + sm(.42, .5, m) * 24 + sm(.12, .5, m) * 6 }
    const r = Math.hypot(x, z), far = sm(this.track.radius + 90, this.track.radius + 900, r); let p = far * b.peaks * (b.mesa ? (sm(.38, .46, ridge(x * .0016 + id, z * .0016, 3)) * .6 + sm(.55, .6, ridge(x * .0016 + id, z * .0016, 4)) * .4) : (ridge(x * .0014 + id, z * .0014, 6) * 1.15 - .12))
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
export async function buildTerrain(scene, ter, sky, tier) {
  const t = ter.track, b = ter.b, group = new THREE.Group(), sets = await Promise.all(b.ground.map(n => material('ground', n))), N = Math.round(1700 / tier.terrain), H = t.radius + 160, FAR = t.radius + 1900
  const warp = u => { const k = .8, a = Math.abs(u), s = Math.sign(u); return s * (a < k ? a / k * H : H + (FAR - H) * ((a - k) / (1 - k)) ** 1.6 * 1) }
  const pos = new Float32Array((N + 1) ** 2 * 3), info = new Float32Array((N + 1) ** 2 * 2), W = N + 1, o = {}
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const k = j * W + i, x = warp(i / N * 2 - 1), z = warp(j / N * 2 - 1); t.nearest(x, z, 64, o); let y = ter.height(x, z, o); const d = o.d - t.half; if (d < 27) y -= .5 + sm(27, 12, d) * .9; pos.set([x, y, z], k * 3); info[k * 2] = Math.min(60, d); info[k * 2 + 1] = 0 }
  const nor = new Float32Array(pos.length); for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const l = j * W + Math.max(0, i - 1), r = j * W + Math.min(N, i + 1), d = Math.max(0, j - 1) * W + i, u = Math.min(N, j + 1) * W + i, gx = (pos[r * 3 + 1] - pos[l * 3 + 1]) / (pos[r * 3] - pos[l * 3]), gz = (pos[u * 3 + 1] - pos[d * 3 + 1]) / (pos[u * 3 + 2] - pos[d * 3 + 2]), q = 1 / Math.hypot(gx, 1, gz); nor.set([-gx * q, q, -gz * q], (j * W + i) * 3) }
  const mat = groundMaterial(ter, sets), C = 9
  for (let cj = 0; cj < C; cj++) for (let ci = 0; ci < C; ci++) {
    const i0 = Math.floor(ci * N / C), i1 = Math.floor((ci + 1) * N / C), j0 = Math.floor(cj * N / C), j1 = Math.floor((cj + 1) * N / C), w = i1 - i0 + 1, h = j1 - j0 + 1, P = new Float32Array(w * h * 3), Q = new Float32Array(w * h * 3), I = new Float32Array(w * h * 2), ix = new Uint32Array((w - 1) * (h - 1) * 6); let q = 0
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = (j + j0) * W + i + i0, m = j * w + i; for (let c = 0; c < 3; c++) { P[m * 3 + c] = pos[k * 3 + c]; Q[m * 3 + c] = nor[k * 3 + c] } I[m * 2] = info[k * 2]; if (i < w - 1 && j < h - 1) { ix.set([m, m + w, m + 1, m + 1, m + w, m + w + 1], q); q += 6 } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 3)); g.setAttribute('info', new THREE.BufferAttribute(I, 2)); g.setIndex(new THREE.BufferAttribute(ix, 1)); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = false; m.matrixAutoUpdate = false; group.add(m)
  }
  // Fine verge strips that follow the road: gutter, ditch, bank.
  const lat = [-.1, .25, .6, 1, 1.5, 2.1, 2.8, 3.6, 4.6, 6, 8, 10.5, 13.5, 17, 21, 25.5, 30], L = lat.length, seg = 128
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
function groundMaterial(ter, S) {
  const b = ter.b, nt = noiseTexture(), m = new THREE.MeshStandardNodeMaterial({ metalness: 0 }), p = positionWorld, d = attribute('info', 'vec2').x, dist = length(cameraPosition.sub(p)), T = b.tint.map(c => vec3(...c)), near = smoothstep(18, 70, dist).oneMinus()
  const lay = (i, s, w = 1) => { const u = p.xz.mul(s), v = p.zx.mul(s * .23).add(.37), k = near.mul(.62).add(.12), a = mix(texture(S[i].c, v).rgb, texture(S[i].c, u).rgb, k), n = texture(S[i].n, u).rgb; return { c: a.mul(T[i]), n: n.xy.mul(2).sub(1).mul(near.mul(.85).add(.15)), r: n.z } }
  const N1 = texture(nt, p.xz.mul(.0061)), N2 = texture(nt, p.xz.mul(.047)), N3 = texture(nt, p.xz.mul(.31)), slope = normalWorld.y.oneMinus()
  const g = lay(0, .42), h = lay(1, .3), v = lay(2, .55)
  const tri = abs(normalWorld), rx = texture(S[3].c, p.zy.mul(.085).add(N2.r.mul(.05))).rgb, rz = texture(S[3].c, p.xy.mul(.085).add(N2.r.mul(.05))).rgb, rn = texture(S[3].n, mix(p.xy, p.zy, smoothstep(-.1, .1, tri.x.sub(tri.z))).mul(.085)).rgb, rock = mix(rz, rx, smoothstep(-.12, .12, tri.x.sub(tri.z))).mul(T[3])
  const wh = smoothstep(.36, .64, N1.g.mul(.6).add(N2.g.mul(.4))), wr = smoothstep(b.mesa ? .16 : .2, b.mesa ? .34 : .4, slope.add(N2.b.sub(.5).mul(.16))), edge = d.add(N3.r.sub(.5).mul(1.5)).add(N2.r.sub(.5).mul(1.6)), wv = smoothstep(.5, 1.9, edge).oneMinus()
  let c = mix(g.c, h.c, wh), n = mix(g.n, h.n, wh), r = mix(g.r, h.r, wh); c = mix(c, v.c, wv); n = mix(n, v.n, wv); r = mix(r, v.r, wv)
  c = mix(c, rock, wr); n = mix(n, rn.xy.mul(2).sub(1).mul(1.3), wr); r = mix(r, rn.z, wr)
  if (b.sea) { const sand = smoothstep(2.2, .6, p.y.add(N2.r.mul(1.2))); c = mix(c, vec3(.52, .43, .3).mul(N3.r.mul(.3).add(.8)), sand); c = c.mul(mix(1, .5, smoothstep(.55, .1, p.y))) }
  if (b.snow) { const s = smoothstep(b.snow - 40, b.snow + 50, p.y.add(N1.r.sub(.5).mul(120))).mul(smoothstep(.55, .3, slope)); c = mix(c, vec3(.78, .82, .88), s) }
  // Meadow and forest tone read as soft patches from a distance.
  c = c.mul(N1.r.mul(.55).add(.72)).mul(N2.g.mul(.25).add(.88)); m.colorNode = vec4(c, 1); m.roughnessNode = max(r, .72)
  const nw = normalize(normalWorld.add(vec3(n.x, 0, n.y.negate()).mul(.75))); m.normalNode = transformNormalToView(nw); m.envMapIntensity = 1; return m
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
