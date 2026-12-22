import * as THREE from 'three/webgpu'
import { Fn, texture, textureLoad, attribute, instancedBufferAttribute, positionGeometry, positionLocal, normalGeometry, positionWorld, normalWorld, vec2, vec3, vec4, float, int, ivec2, mix, smoothstep, saturate, abs, max, min, fract, floor, sin, cos, atan, length, normalize, cross, dot, time, uniform, instanceIndex, hash as tslHash, transformNormalToView, cameraPosition, cameraViewMatrix, screenCoordinate, interleavedGradientNoise, step, mod, positionPrevious, varying, pow, faceDirection, uv, frameId } from 'three/tsl'
import { json, binary, texture as load, model } from '../gfx/assets.js'
import { noiseTexture, noise, fbm } from '../gfx/noise.js'
import { random } from '../track.js'
import { heightTexture } from './terrain.js'
export const eye = uniform(new THREE.Vector3()), wind = uniform(1), sunDir = uniform(new THREE.Vector3(0, 1, 0)), sunCol = uniform(new THREE.Vector3(1, 1, 1))
// Plants stand still: last frame's position is this frame's, so motion vectors only hold the camera.
const still = v => Fn(() => { const p = vec3(v).toVar(); positionPrevious.assign(p); return p })()
const dither = () => interleavedGradientNoise(screenCoordinate.xy)
// Light coming through a leaf toward the viewer.
const through = (albedo, amount) => { const v = normalize(cameraPosition.sub(positionWorld)); return albedo.mul(sunCol).mul(pow(saturate(dot(v, sunDir.negate()).mul(.5).add(.5)), 3)).mul(amount) }
const FLORA = {
  coast: { mix: [['broad', .34], ['oakA', .26], ['oakB', .2], ['firB', .2]], bush: [['bushA', .6], ['bushB', .4]], density: 1, tint: [1.06, 1.05, .9] },
  city: { mix: [['broad', .6], ['oakA', .4]], bush: [['bushB', 1]], density: .5, tint: [1, 1.02, .92] },
  canyon: { mix: [['oakA', .5], ['oakB', .5]], bush: [['bushB', .7], ['bushA', .3]], density: .22, tint: [1.12, 1, .76] },
  summit: { mix: [['firA', .46], ['firB', .42], ['broad', .12]], bush: [['bushA', 1]], density: 1.35, tint: [.92, 1, .9] }
}
function treeGeometry(meta, buf) {
  const at = (k, T) => new T(buf, meta.at[k][0], meta.at[k][1]), pack = (a, z) => { const n = a.length / 3, o = new a.constructor(n * 4); for (let i = 0; i < n; i++) { o[i * 4] = a[i * 3]; o[i * 4 + 1] = a[i * 3 + 1]; o[i * 4 + 2] = a[i * 3 + 2]; o[i * 4 + 3] = z ? z[i] : 0 } return o }
  const norm = u => Int8Array.from(u, v => v >> 1), g = new THREE.BufferGeometry(), w = new THREE.BufferGeometry()
  g.setAttribute('pos4', new THREE.BufferAttribute(pack(at('pos', Int16Array), Int16Array.from(at('sway', Uint8Array), v => v * 128)), 4, true)); g.setAttribute('nor4', new THREE.BufferAttribute(pack(at('nor', Int8Array), norm(at('ao', Uint8Array))), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(at('uv', Uint16Array), 2, true)); g.setIndex(new THREE.BufferAttribute(at('idx', Uint32Array), 1))
  w.setAttribute('pos4', new THREE.BufferAttribute(pack(at('wpos', Int16Array)), 4, true)); w.setAttribute('nor4', new THREE.BufferAttribute(pack(at('wnor', Int8Array), norm(at('wao', Uint8Array))), 4, true)); w.setAttribute('uv', new THREE.BufferAttribute(at('wuv', Float32Array), 2))
  // three still wants a position attribute for draw counts and bounds.
  for (const x of [g, w]) { x.setAttribute('position', x.attributes.pos4); x.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6) } return { g, w }
}
export async function plantAssets(t, season = 'summer', share = 1) {
  const base = FLORA[t.district.key], f0 = { ...base, density: base.density * share }, f = season === 'winter' ? { ...f0, mix: [['firA', .55], ['firB', .45]], tint: [.85, .95, .95] } : season === 'autumn' && t.district.key === 'summit' ? { ...f0, mix: [['broad', .52], ['firA', .26], ['firB', .22]] } : f0
  const kinds = [...f.mix, ...f.bush].map(k => k[0])
  const [meta, ...trees] = await Promise.all([json('trees/trees.json'), ...kinds.map(k => Promise.all([binary(`trees/${k}.bin`), load(`trees/${k}-leaf.webp`, { srgb: true, repeat: false }), load(`trees/${k}-far.webp`, { srgb: true, repeat: false }), load(`trees/${k}-bark.webp`, { srgb: true })]))])
  return { f, kinds, meta, trees, season }
}
export function buildPlants(scene, ter, tier, blocked = () => false, { f, kinds, meta, trees, season }) {
  const t = ter.track, group = new THREE.Group(), rnd = random(500 + t.id), o = {}
  const lists = Object.fromEntries(kinds.map(k => [k, []])), pick = m => { let r = rnd(); for (const [k, w] of m) if ((r -= w) <= 0) return k; return m[0][0] }, city = t.district.key === 'city'
  const place = (k, x, z, s, sink = .08) => { const y = ter.height(x, z); if (ter.b.sea && y < 1.6) return; const e = 1.2, sl = Math.hypot(ter.height(x + e, z) - ter.height(x - e, z), ter.height(x, z + e) - ter.height(x, z - e)) / (2 * e); if (sl > .85) return; lists[k].push([x, y - sink * s, z, s, rnd() * 6.283, .86 + rnd() * .28]) }
  // Forest in noise-shaped stands, thicker beside the road so it encloses the drive.
  const R = t.radius + 620, cell = city ? 9.5 : tier.small ? 9 : 7.8, area = Math.ceil(R / cell)
  for (let i = -area; i <= area; i++) for (let j = -area; j <= area; j++) {
    const x = (i + rnd() * .95) * cell, z = (j + rnd() * .95) * cell, r = Math.hypot(x, z); if (r > R) continue; t.nearest(x, z, 64, o); const d = o.d - t.half; if (d < (city ? 34 : 7.5) || blocked(x, z, d)) continue
    const stand = fbm(x * .0075 + t.id * 3, z * .0075, 3), near = d < 60 ? .24 : d < 200 ? .1 : 0, far = r > t.radius + 260 ? .55 : 1; if (rnd() > Math.min(1, Math.max(0, (stand + .16 + near) * 3.2)) * f.density * tier.trees * far * .8) { if (rnd() < .1 * f.density + .03) place(pick(f.bush), x, z, .7 + rnd() * .8); continue }
    place(pick(f.mix), x, z, .72 + rnd() ** 1.6 * .62)
  }
  for (let k = 0; k < t.count; k += tier.small ? 3 : 2) for (const side of [-1, 1]) { if (rnd() < .5 * Math.min(1.2, f.density + .2) && !city) { const l = side * (t.half + 4.2 + rnd() ** 1.4 * 11), p = t.point(k * t.step, l); if (!blocked(p.px, p.pz, Math.abs(l) - t.half)) place(pick(f.bush), p.px, p.pz, .5 + rnd() * .7) } }
  for (const [x, z, sc] of t.trees || []) { const y = ter.height(x, z); lists[f.mix[0][0]].push([x, y, z, sc, rnd() * 6.283, .86 + rnd() * .28]) }
  const near = [], stats = {}, leafTint = k => { const leafy = !/fir|bush/.test(k); return vec3(...(season === 'autumn' && leafy ? { broad: [2.5, .95, .3], oakA: [2.3, 1.25, .35], oakB: [2, .7, .3] }[k] : season === 'spring' && k === 'broad' ? [2.6, 1.55, 2.1] : season === 'spring' ? [1.1, 1.18, .8] : f.tint)) }
  kinds.forEach((k, i) => {
    const L = lists[k], M = meta[k], tint = leafTint(k); stats[k] = L.length; if (!L.length) return
    const [buf, leaf, far, bark] = trees[i], bush = k.startsWith('bush'), reach = bush ? tier.near * .7 : tier.near, { g, w } = treeGeometry(M, buf), cap = Math.min(L.length, tier.small ? (bush ? 260 : 150) : bush ? 300 : 130)
    const A = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); A.setUsage(THREE.DynamicDrawUsage); B.setUsage(THREE.DynamicDrawUsage)
    const parts = [[g, true], [w, false]].map(([geo, leaves]) => {
      const ig = new THREE.InstancedBufferGeometry(); ig.index = geo.index; for (const n in geo.attributes) ig.setAttribute(n, geo.attributes[n]); ig.setAttribute('ia', A); ig.setAttribute('ib', B); ig.instanceCount = 0; ig.boundingSphere = geo.boundingSphere
      const a = attribute('ia', 'vec4'), b = attribute('ib', 'vec4'), P = attribute('pos4', 'vec4'), N = attribute('nor4', 'vec4'), c = cos(b.x), s = sin(b.x), rot = v => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)))
      const mat = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: .8, side: leaves ? THREE.DoubleSide : THREE.FrontSide }), local = P.xyz.mul(M.scale).mul(a.w), ph = a.x.add(a.z).mul(.21), lean = sin(time.mul(1.1).add(ph)).mul(.6).add(sin(time.mul(2.3).add(ph.mul(3))).mul(.4)).mul(local.y.mul(local.y)).mul(.00035).mul(wind), fl = leaves ? sin(time.mul(5.5).add(local.x.add(local.z).mul(2.7)).add(ph)).mul(P.w).mul(.028).mul(wind) : float(0)
      mat.positionNode = still(rot(local).add(a.xyz).add(vec3(lean.add(fl), fl.mul(.6), lean.mul(.6))))
      const nn = varying(normalize(rot(N.xyz))), ao = varying(N.w), v = varying(length(a.xz.sub(eye.xz))), fade = smoothstep(reach - 12, reach - 1, v)
      if (leaves) { const tx = texture(leaf, uv()); mat.maskNode = tx.a.greaterThan(.42).and(dither().greaterThan(fade)); const al = tx.rgb.mul(tint).mul(varying(b.y)); mat.colorNode = vec4(al.mul(ao.mul(.75).add(.32)), 1); mat.normalNode = transformNormalToView(nn); mat.emissiveNode = through(al, season === 'winter' ? .05 : .3).mul(ao); mat.roughnessNode = float(.72); mat.userData.snow = smoothstep(.3, .95, nn.y.add(ao.mul(.45)).sub(.2)).mul(.72); }
      else { mat.userData.snow = float(0); mat.maskNode = dither().greaterThan(fade); mat.colorNode = vec4(texture(bark, uv()).rgb.mul(ao.mul(.7).add(.3)).mul(.9), 1); mat.normalNode = transformNormalToView(nn) }
      mat.userData.plant = true; const m = new THREE.Mesh(ig, mat); m.frustumCulled = false; m.castShadow = !tier.small; m.receiveShadow = true; m.userData.instanced = true; group.add(m); return ig
    })
    near.push({ L, A, B, cap, reach, parts })
    // Eight-view photographic cards everywhere else.
    const q = new THREE.InstancedBufferGeometry(), S = M.size / 2; q.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 2, 0, -1, 2, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); q.instanceCount = L.length; q.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)
    const FA = new Float32Array(L.length * 4), FB = new Float32Array(L.length * 4); L.forEach((e, i) => { FA.set(e.slice(0, 4), i * 4); FB.set([e[4], e[5], 0, 0], i * 4) }); q.setAttribute('ia', new THREE.InstancedBufferAttribute(FA, 4)); q.setAttribute('ib', new THREE.InstancedBufferAttribute(FB, 4))
    const a = attribute('ia', 'vec4'), b = attribute('ib', 'vec4'), P = positionGeometry, to = normalize(cameraPosition.xz.sub(a.xz)), right = vec3(to.y, 0, to.x.negate()), d = length(a.xz.sub(eye.xz)), vis = step(reach - 13, d), mat = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: .85, side: THREE.DoubleSide })
    mat.positionNode = still(a.xyz.add(right.mul(P.x.mul(S)).mul(a.w).mul(vis)).add(vec3(0, P.y.mul(S).mul(a.w).mul(vis), 0)))
    // Phones: every tree throws its shadow from this card, turned to the sun, instead of from all its leaves.
    if (tier.small) mat.castShadowPositionNode = a.xyz.add(right.mul(P.x.mul(S)).mul(a.w)).add(vec3(0, P.y.mul(S).mul(a.w), 0))
    const view = atan(to.x, to.y).sub(b.x).div(Math.PI / 4).add(16), vv = varying(view), pc = varying(vec2(P.x.mul(.5).add(.5), P.y.mul(.5))), fr = fract(vv), cellI = mod(floor(vv).add(step(dither().mul(.5).add(.25), fr)), 8), cu = vec2(mod(cellI, 4), float(1).sub(floor(cellI.div(4)))), st = cu.add(vec2(pc.x, pc.y).mul(.992).add(.004)).div(vec2(4, 2)), tx = texture(far, st), fd = smoothstep(reach - 12, reach - 1, varying(d))
    mat.maskNode = tx.a.greaterThan(.4).and(dither().lessThanEqual(fd)); if (tier.small) mat.maskShadowNode = tx.a.greaterThan(.4); const al = tx.rgb.mul(tint).mul(varying(b.y)), up = pc.y; mat.colorNode = vec4(al.mul(smoothstep(0, .55, up).mul(.5).add(.5)), 1); mat.emissiveNode = through(al, .2)
    const rr = varying(right), tt = varying(vec3(to.x, 0, to.y)), nx = pc.x.mul(2).sub(1); mat.normalNode = transformNormalToView(normalize(rr.mul(nx.mul(.9)).add(tt.mul(.55)).add(vec3(0, up.mul(.9).add(.15), 0))))
    mat.userData.plant = true; mat.userData.snow = smoothstep(.015, .11, tx.g.add(up.mul(.03))).mul(.6); const m = new THREE.Mesh(q, mat); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; group.add(m)
  })
  scene.add(group); let lx = 1e9, lz = 1e9
  const update = cam => { eye.value.copy(cam); if ((cam.x - lx) ** 2 + (cam.z - lz) ** 2 < 16) return; lx = cam.x; lz = cam.z; for (const n of near) { const c = []; for (const e of n.L) { const d = (e[0] - lx) ** 2 + (e[2] - lz) ** 2; if (d < (n.reach + 5) ** 2) c.push([d, e]) } c.sort((a, b) => a[0] - b[0]); const k = Math.min(n.cap, c.length); for (let i = 0; i < k; i++) { const e = c[i][1]; n.A.array.set([e[0], e[1], e[2], e[3]], i * 4); n.B.array.set([e[4], e[5], 0, 0], i * 4) } n.A.needsUpdate = n.B.needsUpdate = true; n.parts.forEach(p => p.instanceCount = k) } }
  return { group, update, lists, stats }
}
// Real blades that wrap around the camera, standing on the baked height field.
export function buildGrass(scene, ter, tier) {
  const dens = ter.b.grass; if (!dens || ter.track.district.key === 'city') return null
  const { t: ht, N, R } = heightTexture(ter), count = Math.round(tier.grass * Math.max(.5, dens)), far = tier.grassFar, side = Math.ceil(Math.sqrt(count)), span = far * 2, g = new THREE.InstancedBufferGeometry(), P = [], ix = [], rnd = random(8), dry = ter.track.district.key === 'canyon'
  for (let b = 0; b < 6; b++) { const a = rnd() * 6.28, x = (rnd() - .5) * .5, z = (rnd() - .5) * .5, h = .6 + rnd() * .55, l = .1 + rnd() * .3, k = P.length / 4; for (let i = 0; i < 3; i++) { const v = i / 3, w = .5 * (1 - v * .55); for (const e of [-1, 1]) P.push(x, z, a, v * h + e * w * 10 + (e > 0 ? 100 : 0)) } P.push(x, z, a, h); void l; ix.push(k, k + 1, k + 2, k + 2, k + 1, k + 3, k + 2, k + 3, k + 4, k + 4, k + 3, k + 5, k + 4, k + 5, k + 6) }
  // blade: base x/z, facing angle, then height and signed width kept apart
  const V = P.length / 4, pos = new Float32Array(V * 3), ext = new Float32Array(V * 3); const q = random(8); let v = 0; for (let b = 0; b < 6; b++) { const a = q() * 6.28, x = (q() - .5) * .62, z = (q() - .5) * .62, h = .55 + q() * .6, l = .15 + q() * .4; for (let i = 0; i < 7; i++) { const u = Math.floor(i / 2) / 3, e = i === 6 ? 0 : i % 2 ? 1 : -1, w = .011 * (1 - u * .5) * e, bend = u * u * l; pos.set([x + Math.cos(a) * w + -Math.sin(a) * bend * .4, u * h, z + Math.sin(a) * w + Math.cos(a) * bend * .4], v * 3); ext.set([u, b / 6, a], v * 3); v++ } }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('ext', new THREE.BufferAttribute(ext, 3)); g.setIndex(ix); g.instanceCount = side * side; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)
  const id = float(instanceIndex), cx = mod(id, side), cz = floor(id.div(side)), r1 = tslHash(instanceIndex), r2 = tslHash(instanceIndex.add(91337)), r3 = tslHash(instanceIndex.add(5501)), cell = span / side, bx = cx.add(r1).mul(cell), bz = cz.add(r2).mul(cell)
  const wx = mod(bx.sub(eye.x).add(far), span).sub(far).add(eye.x), wz = mod(bz.sub(eye.z).add(far), span).sub(far).add(eye.z)
  const hf = Fn(() => { const u = vec2(wx, wz).div(R).mul(.5).add(.5).mul(N - 1).clamp(0, N - 2), i = ivec2(floor(u)), f = fract(u), s = (a, b) => textureLoad(ht, i.add(ivec2(a, b))).xy; return mix(mix(s(0, 0), s(1, 0), f.x), mix(s(0, 1), s(1, 1), f.x), f.y) })(), hv = hf.toVar(), steep = Fn(() => { const u = vec2(wx, wz).div(R).mul(.5).add(.5).mul(N - 1).clamp(0, N - 2), i = ivec2(floor(u)), o = textureLoad(ht, i).x; return abs(textureLoad(ht, i.add(ivec2(1, 0))).x.sub(o)).add(abs(textureLoad(ht, i.add(ivec2(0, 1))).x.sub(o))).div(2 * R / (N - 1)) })()
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: .7, side: THREE.DoubleSide }), nt = noiseTexture(), e = attribute('ext', 'vec3'), patch = texture(nt, vec2(wx, wz).mul(.0061)).level(0), patch2 = texture(nt, vec2(wx, wz).mul(.047)).level(0), dd = length(vec2(wx, wz).sub(eye.xz)), wild = smoothstep(.36, .64, patch.g.mul(.6).add(patch2.g.mul(.4)))
  const road = smoothstep(1.3, 3.2, hv.y.add(r3.mul(1.2))), size = mix(.26, .62, wild.mul(r3.mul(.6).add(.5))).mul(road).mul(smoothstep(far, far * .72, dd)).mul(hv.x.greaterThan(ter.b.sea ? 2 : -99).select(1, 0)).mul(dry ? step(.62, r1) : 1).mul(smoothstep(.85, .5, steep)), wide = smoothstep(4, far * .8, dd).mul(3.2).add(1)
  const ang = r3.mul(6.283), c = cos(ang), s = sin(ang), lp = vec3(positionGeometry.x.mul(wide), positionGeometry.y.mul(size), positionGeometry.z.mul(wide)), gust = texture(nt, vec2(wx, wz).mul(.013).add(time.mul(.045))).level(0).r.sub(.4).mul(wind).add(sin(time.mul(3.1).add(wx.mul(1.7))).mul(.05)), sway = e.x.mul(e.x).mul(gust).mul(size).mul(.55)
  m.positionNode = still(vec3(wx, hv.x.sub(.02), wz).add(vec3(lp.x.mul(c).sub(lp.z.mul(s)).mul(step(.02, size)).add(sway), lp.y, lp.x.mul(s).add(lp.z.mul(c)).mul(step(.02, size)).add(sway.mul(.6)))))
  const vv = varying(e.x), vr = varying(r1), vw = varying(wild), green = dry ? vec3(.3, .22, .1) : vec3(.085, .125, .028), gold = dry ? vec3(.4, .29, .14) : vec3(.24, .2, .085), al = mix(green, gold, saturate(vw.mul(.65).add(vr.sub(.5).mul(.7)))).mul(vr.mul(.5).add(.75))
  m.colorNode = vec4(al.mul(mix(.3, 1.15, vv)), 1); m.emissiveNode = through(al, .5).mul(vv); m.normalNode = transformNormalToView(normalize(vec3(sin(e.z.add(ang)).mul(.35), 1, cos(e.z.add(ang)).mul(.35)))); m.userData.plant = true; const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.receiveShadow = true; o.castShadow = false; scene.add(o); return o
}
