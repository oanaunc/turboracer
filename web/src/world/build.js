import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { tier } from '../gfx/tier.js'
// Collects quads per material, then emits one mesh per material and region so culling still works.
export class Builder {
  constructor(mats) { this.mats = mats; this.b = new Map(); this.region = 0 }
  bucket(m) { const k = m + '|' + this.region; let o = this.b.get(k); if (!o) this.b.set(k, o = { m, p: [], n: [], u: [], c: [], i: [] }); return o }
  // Corners run counter-clockwise seen from the front; uv given as [u0, v0, u1, v1].
  quad(m, a, b, c, d, uv = [0, 0, 1, 1], tone = 1) { const o = this.bucket(m), k = o.p.length / 3, e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1; o.p.push(...a, ...b, ...c, ...d); const c4 = Array.isArray(tone) ? tone : [tone, tone, tone]; for (let q = 0; q < 4; q++) { o.n.push(n[0] / l, n[1] / l, n[2] / l); o.c.push(...c4) } o.u.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]); o.i.push(k, k + 1, k + 2, k, k + 2, k + 3) }
  // Box in a local frame. F = { o:[x,y,z], x:[..], z:[..] }; spans [x0,x1] [y0,y1] [z0,z1]; uv scale in metres.
  box(m, F, x0, x1, y0, y1, z0, z1, { s = .25, tone = 1, top = m, skip = '', off = 0 } = {}) {
    const P = (x, y, z) => [F.o[0] + F.x[0] * x + F.z[0] * z, F.o[1] + y, F.o[2] + F.x[1] * x + F.z[1] * z], w = x1 - x0, h = y1 - y0, d = z1 - z0, sy = Array.isArray(s) ? s[1] : s, sx = Array.isArray(s) ? s[0] : s, v0 = off, v1 = off + h * sy
    if (!skip.includes('f')) this.quad(m, P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1), [0, v0, w * sx, v1], tone)
    if (!skip.includes('b')) this.quad(m, P(x1, y0, z0), P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0), [0, v0, w * sx, v1], tone)
    if (!skip.includes('l')) this.quad(m, P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0), [0, v0, d * sx, v1], tone)
    if (!skip.includes('r')) this.quad(m, P(x1, y0, z1), P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), [0, v0, d * sx, v1], tone)
    if (!skip.includes('t')) this.quad(top, P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0), P(x0, y1, z0), [0, 0, w * .25, d * .25], tone)
    if (!skip.includes('u')) this.quad(m, P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1), [0, 0, w * sx, d * sy], tone)
  }
  // Local-frame quad, for sloped or odd faces.
  face(m, F, a, b, c, d, uv, tone) { const P = ([x, y, z]) => [F.o[0] + F.x[0] * x + F.z[0] * z, F.o[1] + y, F.o[2] + F.x[1] * x + F.z[1] * z]; this.quad(m, P(a), P(b), P(c), P(d), uv, tone) }
  tube(m, F, x, z, r0, r1, y0, y1, { n = 16, s = .3, tone = 1, cap = true } = {}) { for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, q = (t, r, y) => [x + Math.sin(t) * r, y, z + Math.cos(t) * r]; this.face(m, F, q(a, r0, y0), q(b, r0, y0), q(b, r1, y1), q(a, r1, y1), [a * r0 * s, y0 * s, b * r0 * s, y1 * s], tone); if (cap && r1 > .02) this.face(m, F, q(a, r1, y1), q(b, r1, y1), [x, y1, z], [x, y1, z], [0, 0, .1, .1], tone) } }
  // Phones draw fewer, larger pieces: neighbouring regions of one material join until a piece holds about 20,000 triangles.
  fuse() { const open = new Map(), all = []; for (const o of this.b.values()) { const e = open.get(o.m); if (!e || e.i.length + o.i.length > 6e4) { open.set(o.m, o); all.push(o); continue } const k = e.p.length / 3; for (const q of ['p', 'n', 'u', 'c']) for (const v of o[q]) e[q].push(v); for (const v of o.i) e.i.push(v + k) } return all }
  emit(parent, { cast = true } = {}) { for (const o of tier.small ? this.fuse() : this.b.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2)); g.setAttribute('tone', new THREE.Float32BufferAttribute(o.c, 3)); g.setIndex(o.i); const m = new THREE.Mesh(g, this.mats[o.m]); m.castShadow = cast && !/sign|glass|shop|room|bulb/.test(o.m); m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = o.m; parent.add(m) } this.b.clear() }
}
// Frame whose +z faces the road from the given side.
export function facing(t, s, lat, y) { const p = t.point(s, lat), k = lat > 0 ? -1 : 1, z = [p.rx * k, p.rz * k]; return { o: [p.px, y ?? p.py, p.pz], z, x: [z[1], -z[0]], p } }
// Parts that would cover less than a pixel or two are not drawn at all: each has a distance set by its own size.
const props = new Set(), V3 = new THREE.Vector3()
export function hideSmall(camera, reach) { for (const m of props) { const s = m.boundingSphere, l = V3.copy(s.center).distanceTo(camera.position) - s.radius; m.visible = l < m.userData.size * reach } }
// Parts of a prop that share a surface become one piece.
function one(src) {
  const sets = new Map(), out = new THREE.Group(); src.traverse(o => { if (o.isMesh) (sets.get(o.material) || sets.set(o.material, []).get(o.material)).push(o) })
  for (const [m, list] of sets) { const names = [...new Set(list.flatMap(o => Object.keys(o.geometry.attributes)))].filter(k => list.every(o => o.geometry.attributes[k])), join = list.length > 1 && !Array.isArray(m) && mergeGeometries(list.map(o => { const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const k of Object.keys(g.attributes)) if (!names.includes(k)) g.deleteAttribute(k); g.morphAttributes = {}; return g.applyMatrix4(o.matrixWorld) })); if (join) out.add(new THREE.Mesh(join, m)); else for (const o of list) { const c = new THREE.Mesh(o.geometry, m); c.matrixAutoUpdate = false; c.matrix.copy(o.matrixWorld); out.add(c) } }
  out.updateMatrixWorld(true); return out
}
export function instances(parent, src, list, { cast = true, far } = {}) {
  // list of [x, y, z, yaw, scale]; one instanced mesh per primitive and region.
  if (!list.length) return; src.updateMatrixWorld(true); const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), regions = new Map(); let tris = 0; src.traverse(o => { if (o.isMesh) tris += (o.geometry.index?.count || o.geometry.attributes.position.count) / 3 * list.length }); const R = !tier.small ? 260 : tris < 5e4 ? 1e5 : tris < 1.5e5 ? 520 : 260; for (const e of list) { const k = R > 1e4 ? 0 : Math.floor(e[0] / R) + ',' + Math.floor(e[2] / R); (regions.get(k) || regions.set(k, []).get(k)).push(e) }
  if (tier.small) src = one(src); src.traverse(o => { if (!o.isMesh) return; for (const L of regions.values()) { const m = new THREE.InstancedMesh(o.geometry, o.material, L.length); L.forEach((e, i) => m.setMatrixAt(i, M.compose(new THREE.Vector3(e[0], e[1], e[2]), Q.setFromAxisAngle(Y, e[3]), new THREE.Vector3(e[4], e[4], e[4])).multiply(o.matrixWorld))); m.castShadow = cast; m.receiveShadow = true; m.computeBoundingSphere(); o.geometry.boundingSphere || o.geometry.computeBoundingSphere(); m.userData.size = Math.max(.12, o.geometry.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() * (L[0][4] ?? 1)); m.matrixAutoUpdate = false; props.add(m); parent.add(m) } })
}
