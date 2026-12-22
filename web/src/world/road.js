import * as THREE from 'three/webgpu'
import { texture, attribute, positionWorld, normalWorld, vec2, vec3, vec4, float, mix, smoothstep, saturate, abs, max, min, fract, step, cameraPosition, length, normalize, transformNormalToView, uniform, floor, sin, tangentWorld, time, mrt, packNormalToRGB, normalView, exp } from 'three/tsl'
import { material, texture as load } from '../gfx/assets.js'
import { noiseTexture } from '../gfx/noise.js'
import { fix } from './terrain.js'
export async function buildRoad(scene, t, { wet = 0, rain = 0, cover = 0 } = {}) {
  const [base, crack, fine] = await Promise.all([material('ground', 'asphalt_04'), material('ground', 'asphalt_02'), load('ground/clean_asphalt-n.webp')]), city = t.district.key === 'city', group = new THREE.Group(), over = city ? .02 : .55
  const cols = 14, W = t.half + over, seg = 128, uWet = uniform(wet)
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 }), a = attribute('road', 'vec2'), lat = a.x, s = a.y, p = positionWorld, nt = noiseTexture(), dist = length(cameraPosition.sub(p)), near = smoothstep(14, 60, dist).oneMinus()
  const N1 = texture(nt, p.xz.mul(.011)), N2 = texture(nt, p.xz.mul(.083)), N3 = texture(nt, p.xz.mul(.9)), uv = vec2(lat, s)
  const A = texture(base.c, uv.mul(.23)).rgb, A2 = texture(base.c, uv.yx.mul(.071)).rgb, An = texture(base.n, uv.mul(.45)).rgb, F = texture(fine, uv.mul(.8)).rgb, C = texture(crack.c, uv.mul(vec2(.18, .11)).add(vec2(N1.r.mul(.1), 0))).rgb, Cn = texture(crack.n, uv.mul(vec2(.18, .11)).add(vec2(N1.r.mul(.1), 0))).rgb
  let c = mix(A2, A, near.mul(.6).add(.25)).mul(vec3(.36, .365, .38)); const crackW = smoothstep(.42, .66, N1.g).mul(.85); c = mix(c, C.mul(vec3(.62, .62, .64)), crackW)
  // Polished wheel paths, oil line and resurfacing joints.
  const lane = t.half / 2, x = abs(abs(lat).sub(lane)), wheel = smoothstep(.55, .1, abs(x.sub(.82))), oil = smoothstep(.5, 0, x).mul(.12); c = c.mul(wheel.mul(-.13).add(1)).mul(oil.oneMinus()).mul(N1.r.mul(.34).add(.8)).mul(N2.r.mul(.18).add(.9))
  const patch = step(.82, texture(nt, vec2(floor(s.div(9)).mul(.137), step(0, lat).mul(.31))).b); c = c.mul(mix(1, .74, patch.mul(smoothstep(.06, .2, abs(lat)))))
  const grit = smoothstep(.0, 1.1, abs(lat).add(N2.g.sub(.5).mul(1.1)).sub(t.half - .5)); c = mix(c, vec3(.2, .175, .14), grit.mul(city ? .25 : .7))
  // Paint: worn edge lines and a broken centre line, thinning where tyres cross it.
  const aa = max(dist.mul(.0016), .008), band = (q, w) => smoothstep(aa, aa.negate(), abs(q).sub(w)), dash = smoothstep(aa, aa.negate(), abs(fract(s.div(9)).sub(.5).mul(9)).sub(1.9)), edgeLine = band(abs(lat).sub(t.half - .5), .075), twin = attribute('kind', 'float')
  const centre = mix(band(lat, .07).mul(dash), band(abs(lat).sub(.14), .055), twin), worn = smoothstep(.16, .5, N3.r.mul(.55).add(N2.b.mul(.5))).mul(.85).add(.08), white = max(edgeLine, centre.mul(twin.oneMinus())).mul(worn), yellow = centre.mul(twin).mul(worn)
  c = mix(c, vec3(.66, .66, .62), white.mul(.88)); c = mix(c, vec3(.68, .4, .06), yellow.mul(.88)); const paint = max(white, yellow)
  const puddle = smoothstep(.52, .62, N1.b.add(N2.g.mul(.18)).sub(wheel.mul(-.05))).mul(uWet), damp = uWet.mul(.55); c = c.mul(damp.mul(-.6).add(1)).mul(puddle.mul(-.35).add(1))
  m.colorNode = vec4(c, 1); m.roughnessNode = mix(mix(max(mix(An.z, Cn.z, crackW).mul(.95), .55).sub(wheel.mul(.12)), .5, paint.mul(.6)), mix(uWet.mul(uWet).mul(-.2).add(.5), .03, puddle), uWet)
  const n = An.xy.mul(2).sub(1).mul(near.mul(.55)).add(F.xy.mul(2).sub(1).mul(near.mul(.35))).add(Cn.xy.mul(2).sub(1).mul(crackW).mul(near.mul(.5).add(.25))).mul(puddle.oneMinus()), T = attribute('tan', 'vec2');
  // Rain rings on standing water, then a reflection amount for the screen-space pass.
  const ring = (k, o) => { const g = p.xz.mul(k).add(o), id = floor(g), r = fract(sin(id.x.mul(127.1).add(id.y.mul(311.7))).mul(43758.5)), t = fract(time.mul(1.4).add(r)), q = fract(g).sub(.5).sub(vec2(r.sub(.5), fract(r.mul(17)).sub(.5)).mul(.5)), d = length(q), e = d.sub(t.mul(.36)); return q.div(d.max(.01)).mul(sin(e.mul(70)).mul(exp(e.mul(e).mul(-420))).mul(t.oneMinus())) }, rip = rain ? ring(2.6, 0).add(ring(3.7, .37)).mul(puddle.mul(.16).add(.03)).mul(near).mul(rain) : vec2(0)
  m.normalNode = transformNormalToView(normalize(normalWorld.add(vec3(rip.x, 0, rip.y)).add(vec3(T.y.negate(), 0, T.x).mul(n.x)).add(vec3(T.x, 0, T.y).mul(n.y))))
  if (wet) m.mrtNode = mrt({ normal: vec4(packNormalToRGB(normalView), mix(.42, 1, puddle).mul(uWet)) })
  m.userData.road = n => cover ? smoothstep(.36, .7, n.mul(.5).add(N1.r.mul(.35)).add(smoothstep(t.half - 2.2, t.half + .3, abs(lat)).mul(.8)).sub(wheel.mul(.32)).add(smoothstep(.5, 0, x).mul(.14))).mul(.92) : float(0)
  if (!city) { m.alphaTest = .5; m.opacityNode = smoothstep(0, .12, float(W).sub(abs(lat)).sub(N2.r.mul(.35)).sub(N3.g.mul(.16)).add(.12)) }
  for (let s0 = 0; s0 < t.count; s0 += seg) {
    const n = Math.min(seg, t.count - s0) + 1, V = n * (cols + 1), P = new Float32Array(V * 3), Q = new Float32Array(V * 3), R = new Float32Array(V * 2), K = new Float32Array(V), X = new Float32Array(V * 2), ix = []
    for (let i = 0; i < n; i++) { const k = (s0 + i) % t.count; for (let j = 0; j <= cols; j++) { const l = (j / cols * 2 - 1) * W, v = i * (cols + 1) + j, crown = .05 * (1 - (l / W) ** 2); P.set([t.x[k] - t.tz[k] * l, t.y[k] + l * t.bank[k] + crown, t.z[k] + t.tx[k] * l], v * 3); const sl = t.bank[k] - .1 * l / (W * W), rx = -t.tz[k], rz = t.tx[k], nx = -sl * rx - t.grade[k] * t.tx[k], nz = -sl * rz - t.grade[k] * t.tz[k], q = 1 / Math.hypot(nx, 1, nz); Q.set([nx * q, q, nz * q], v * 3); R.set([l, (s0 + i) * t.step], v * 2); X.set([t.tx[k], t.tz[k]], v * 2); K[v] = Math.abs(t.curve[k]) > .0062 || Math.abs(t.grade[k]) > .09 ? 1 : 0; if (i < n - 1 && j < cols) { const c = v + cols + 1; ix.push(v, c, v + 1, v + 1, c, c + 1) } } }
    const g = new THREE.BufferGeometry(); for (const [name, arr, z] of [['position', P, 3], ['normal', Q, 3], ['road', R, 2], ['kind', K, 1], ['tan', X, 2]]) g.setAttribute(name, new THREE.BufferAttribute(arr, z)); fix(ix, P); g.setIndex(ix); const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.matrixAutoUpdate = false; group.add(o)
  }
  scene.add(group); return { group, wet: uWet }
}
