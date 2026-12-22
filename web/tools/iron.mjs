// node tools/iron.mjs NAME...: evens out the small dents in generated bodywork, sources/higgs to sources/cars.
// Face directions are averaged with neighbours that already point almost the same way, so real creases and panel gaps stay;
// the points then move until the faces agree with those directions.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { weld } from '@gltf-transform/functions'
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), SPREAD = +(process.env.SPREAD || .9), PASSES = +(process.env.PASSES || 8), PANELS = /^(paint|glass|carbody)/i, sq = v => v * v
for (const name of process.argv.slice(2)) {
  const doc = await io.read(`sources/higgs/${name}.glb`); await doc.transform(weld())
  const key = (a, i) => `${Math.round(a[i * 3] * 2e5)},${Math.round(a[i * 3 + 1] * 2e5)},${Math.round(a[i * 3 + 2] * 2e5)}`
  for (const mesh of doc.getRoot().listMeshes()) {
    if (mesh.getName().toLowerCase().startsWith('wheel')) continue
    for (const p of mesh.listPrimitives()) {
      const mat = p.getMaterial()?.getName() || ''; if (!PANELS.test(mat)) { console.log(name, mesh.getName(), mat, p.getIndices().getCount() / 3); continue }
      const pos = Float64Array.from(p.getAttribute('POSITION').getArray()), idx = p.getIndices().getArray(), n = pos.length / 3, F = idx.length / 3, map = new Map(), id = new Uint32Array(n); let N = 0; const P = []
      for (let i = 0; i < n; i++) { const k = key(pos, i); let v = map.get(k); if (v === undefined) { map.set(k, v = N++); P.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]) } id[i] = v }
      const T = Uint32Array.from(idx, i => id[i]), at = Array.from({ length: N }, () => []); for (let f = 0; f < F; f++) for (let k = 0; k < 3; k++) at[T[f * 3 + k]].push(f)
      const faces = () => { const D = new Float64Array(F * 3), A = new Float64Array(F), C = new Float64Array(F * 3); for (let f = 0; f < F; f++) { const [a, b, c] = [T[f * 3] * 3, T[f * 3 + 1] * 3, T[f * 3 + 2] * 3], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1e-20; D.set([x / l, y / l, z / l], f * 3); A[f] = l / 2; C.set([(P[a] + P[b] + P[c]) / 3, (P[a + 1] + P[b + 1] + P[c + 1]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3], f * 3) } return { D, A, C } }
      let { D, A } = faces(); const near = Array.from({ length: F }, (_, f) => { const s = new Set(); for (let k = 0; k < 3; k++) for (const g of at[T[f * 3 + k]]) if (g !== f) s.add(g); return [...s] })
      for (let q = 0; q < PASSES; q++) { const E = new Float64Array(F * 3); for (let f = 0; f < F; f++) { const x = D[f * 3], y = D[f * 3 + 1], z = D[f * 3 + 2]; let X = x * A[f], Y = y * A[f], Z = z * A[f]; for (const g of near[f]) { const gx = D[g * 3], gy = D[g * 3 + 1], gz = D[g * 3 + 2], w = A[g] * Math.exp(-(sq(gx - x) + sq(gy - y) + sq(gz - z)) / (2 * SPREAD * SPREAD)); X += gx * w; Y += gy * w; Z += gz * w } const l = Math.hypot(X, Y, Z) || 1; E[f * 3] = X / l; E[f * 3 + 1] = Y / l; E[f * 3 + 2] = Z / l } D = E }
      // Open edges stay where they are, so neighbouring parts still meet.
      const edge = new Map(); for (let f = 0; f < F; f++) for (let k = 0; k < 3; k++) { const a = T[f * 3 + k], b = T[f * 3 + (k + 1) % 3], e = a < b ? a * N + b : b * N + a; edge.set(e, (edge.get(e) || 0) + 1) } const fixed = new Uint8Array(N); for (const [e, c] of edge) if (c === 1) { fixed[Math.floor(e / N)] = 1; fixed[e % N] = 1 }
      const start = Float64Array.from(P); for (let q = 0; q < 14; q++) { const { C } = faces(); for (let v = 0; v < N; v++) { if (fixed[v] || !at[v].length) continue; let X = 0, Y = 0, Z = 0; for (const f of at[v]) { const x = D[f * 3], y = D[f * 3 + 1], z = D[f * 3 + 2], d = x * (C[f * 3] - P[v * 3]) + y * (C[f * 3 + 1] - P[v * 3 + 1]) + z * (C[f * 3 + 2] - P[v * 3 + 2]); X += x * d; Y += y * d; Z += z * d } const k = at[v].length; P[v * 3] += X / k; P[v * 3 + 1] += Y / k; P[v * 3 + 2] += Z / k } }
      let far = 0; for (let v = 0; v < N; v++) far = Math.max(far, Math.hypot(P[v * 3] - start[v * 3], P[v * 3 + 1] - start[v * 3 + 1], P[v * 3 + 2] - start[v * 3 + 2]))
      // Each corner takes the directions of the faces around it that lie within a crease of its own.
      const own = Array.from({ length: n }, () => [0, 0, 0]); for (let f = 0; f < F; f++) for (let k = 0; k < 3; k++) { const o = own[idx[f * 3 + k]]; for (let j = 0; j < 3; j++) o[j] += D[f * 3 + j] * A[f] }
      const nor = new Float32Array(n * 3), out = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const v = id[i], o = own[i], l = Math.hypot(...o) || 1; let X = 0, Y = 0, Z = 0; for (const f of at[v]) { const x = D[f * 3], y = D[f * 3 + 1], z = D[f * 3 + 2]; if ((x * o[0] + y * o[1] + z * o[2]) / l > .8) { X += x * A[f]; Y += y * A[f]; Z += z * A[f] } } const m = Math.hypot(X, Y, Z) || 1; nor.set(X ? [X / m, Y / m, Z / m] : o.map(c => c / l), i * 3); out.set([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], i * 3) }
      p.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(out)); p.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(nor)); p.setAttribute('TANGENT', null)
      console.log(name, mesh.getName(), mat, F, 'ironed, farthest move', far.toFixed(4))
    }
  }
  await io.write(`sources/cars/${name}.glb`, doc)
}
