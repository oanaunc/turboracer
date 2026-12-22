import * as THREE from 'three/webgpu'
import { random } from '../track.js'
// CPU value/gradient noise for terrain, and one tiling RGBA noise texture for shaders.
const P = new Uint8Array(512), r = random(9181); { const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1));[p[i], p[j]] = [p[j], p[i]] } for (let i = 0; i < 512; i++) P[i] = p[i & 255] }
const G = Float32Array.from({ length: 512 }, (_, i) => i % 2 ? Math.sin((i >> 1) / 256 * Math.PI * 2) : Math.cos((i >> 1) / 256 * Math.PI * 2))
export function noise(x, y) {
  const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10), a = X & 255, b = Y & 255
  const g = (i, j, dx, dy) => { const h = P[P[(a + i) & 255] + ((b + j) & 255)]; return G[h * 2] * dx + G[h * 2 + 1] * dy }
  const l = g(0, 0, fx, fy), m = g(1, 0, fx - 1, fy), n = g(0, 1, fx, fy - 1), o = g(1, 1, fx - 1, fy - 1); return (l + (m - l) * u + (n + (o - n) * u - l - (m - l) * u) * v) * 1.5
}
export function fbm(x, y, n = 4) { let s = 0, a = .5; for (let i = 0; i < n; i++) { s += noise(x, y) * a; x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; a *= .5 } return s }
export function ridge(x, y, n = 5) { let s = 0, a = .5, w = 1; for (let i = 0; i < n; i++) { let v = 1 - Math.abs(noise(x, y)); v *= v * w; w = Math.min(1, v * 1.6); s += v * a; x = x * 2.07 + 31; y = y * 2.07 - 13; a *= .5 } return s }
let tex
export function noiseTexture() {
  if (tex) return tex; const N = 256, d = new Uint8Array(N * N * 4), rnd = random(77)
  for (let c = 0; c < 4; c++) {
    const f = new Float32Array(N * N); let lo = 9, hi = -9
    for (let o = 0, cells = [4, 8, 16, 32][c], amp = 1; cells <= 128; o++, cells *= 2, amp *= .55) { const g = Float32Array.from({ length: cells * cells }, () => rnd()); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N * cells, v = y / N * cells, X = Math.floor(u), Y = Math.floor(v), fx = u - X, fy = v - Y, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), q = (i, j) => g[((Y + j) % cells) * cells + (X + i) % cells]; f[y * N + x] += amp * ((q(0, 0) * (1 - sx) + q(1, 0) * sx) * (1 - sy) + (q(0, 1) * (1 - sx) + q(1, 1) * sx) * sy) } }
    for (const v of f) { lo = Math.min(lo, v); hi = Math.max(hi, v) } for (let i = 0; i < f.length; i++) d[i * 4 + c] = (f[i] - lo) / (hi - lo) * 255
  }
  tex = new THREE.DataTexture(d, N, N); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true; return tex
}
