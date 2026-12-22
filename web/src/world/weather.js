import * as THREE from 'three/webgpu'
import { texture, positionWorld, normalWorld, normalView, vec2, vec3, vec4, float, mix, smoothstep, saturate, max, materialColor, materialRoughness, mrt, packNormalToRGB, instanceIndex, hash, uniform, time, mod, normalize, cross, cameraPosition, positionGeometry, attribute, varying, length, sin, cos, fract, floor, step, dot, uv, velocity } from 'three/tsl'
import { noiseTexture } from '../gfx/noise.js'
// Every lamp, window and sign adds to one top-down light map, so hundreds of lights cost one texture read.
// rgb = light reaching the ground, a = ground height.
export function bakeLights(ter, lights) {
  const N = 1024, R = ter.track.radius + 90, d = new Float32Array(N * N * 4), px = 2 * R / (N - 1), o = {}
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i / (N - 1) * 2 - 1) * R, z = (j / (N - 1) * 2 - 1) * R; ter.track.nearest(x, z, 64, o); d[(j * N + i) * 4 + 3] = ter.height(x, z, o) }
  for (const [x, z, r, g, b, h] of lights) { const c = (x / R + 1) / 2 * (N - 1), v = (z / R + 1) / 2 * (N - 1), n = Math.ceil(h * 4.5 / px); for (let j = Math.max(0, Math.floor(v) - n); j <= Math.min(N - 1, v + n); j++) for (let i = Math.max(0, Math.floor(c) - n); i <= Math.min(N - 1, c + n); i++) { const q = ((i - c) ** 2 + (j - v) ** 2) * px * px, e = Math.sqrt(q) / (h * 4.5); if (e >= 1) continue; const w = (h * h / (h * h + q)) ** 1.5 * (1 - e * e), k = (j * N + i) * 4; d[k] += r * w; d[k + 1] += g * w; d[k + 2] += b * w } }
  const H = new Uint16Array(d.length); for (let i = 0; i < d.length; i++) H[i] = THREE.DataUtils.toHalfFloat(d[i]); const t = new THREE.DataTexture(H, N, N, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return { t, R }
}
// Rewrites the surface of every material once: snow on top faces, rain-darkened and glossy, lamp light added.
export function weatherise(root, c, map, { car = false, fill = null } = {}) {
  const nt = noiseTexture(), seen = new Set(), P = positionWorld
  // Scanned props arrive with plain materials; give them the node version so rain and snow reach them too.
  const swap = new Map(), node = m => { if (!m || m.isNodeMaterial || !m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) return m; if (!swap.has(m)) { const n = new THREE.MeshStandardNodeMaterial(); for (const k in m) if (k !== 'uuid' && k !== 'type' && typeof m[k] !== 'function' && !/^is[A-Z]/.test(k)) n[k] = m[k]; swap.set(m, n) } return swap.get(m) }
  root.traverse(o => {
    if (!car && o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(node) : node(o.material)
    for (const m of [o.material].flat()) {
      if (!m || seen.has(m) || m.userData.weather || !m.isNodeMaterial || !(m.isMeshStandardNodeMaterial || m.isMeshPhysicalNodeMaterial)) continue; seen.add(m); m.userData.weather = 1
      const plant = m.userData.plant, road = m.userData.road, base = vec4(m.colorNode || materialColor), up = plant ? float(.6) : normalWorld.y; let col = base.rgb, rough = m.roughnessNode ? float(m.roughnessNode) : materialRoughness, touched = false
      if (c.wet && !car && !road) { const w = c.wet * (plant ? .3 : 1); col = col.mul(1 - w * .42); rough = mix(rough, max(rough.mul(.42), .16), saturate(up.mul(.7).add(.3)).mul(w)); touched = true; if (!plant) m.mrtNode = mrt({ normal: vec4(packNormalToRGB(normalView), smoothstep(.8, .97, up).mul(c.wet * .45)) }) }
      if (c.cover && !car && !m.userData.dry) { const n = texture(nt, P.xz.mul(.07)).g, k = road ? m.userData.road(n) : (plant ? (m.userData.snow || float(0)) : smoothstep(.3, .62, up.add(n.sub(.5).mul(.5)))); col = mix(col, vec3(.74, .79, .87).mul(n.mul(.2).add(.86)), k.mul(c.cover)); rough = mix(rough, .82, k); touched = true }
      if (touched) { m.colorNode = vec4(col, base.a); m.roughnessNode = rough }
      if (map) { const L = texture(map.t, P.xz.div(map.R).mul(.5).add(.5)).level(0), h = max(P.y.sub(L.a), 0), k = smoothstep(13, 4, h).mul(car ? /^(rim|alloy|wheel)/i.test(m.name) ? float(.14) : saturate(up).pow(1.5).mul(.2).add(.07) : up.mul(.45).add(.55).max(.12)), e = col.mul(L.rgb).mul(k); m.emissiveNode = m.emissiveNode ? vec3(m.emissiveNode).add(e) : vec3(m.emissive.r, m.emissive.g, m.emissive.b).mul(m.emissiveIntensity).add(e) }
      // Air that glows around a car also lights it; fog is added after shading, so it is put back here.
      if (car && /^(rim|alloy|wheel)/i.test(m.name)) m.envMapIntensity = 1.3 // spokes face sideways, away from every lamp: let them catch the street
      if (fill) { const e = col.mul(fill).mul(up.mul(.35).add(.65)); m.emissiveNode = m.emissiveNode ? vec3(m.emissiveNode).add(e) : vec3(m.emissive.r, m.emissive.g, m.emissive.b).mul(m.emissiveIntensity).add(e) }
      m.needsUpdate = true
    }
  })
}
// Soft glow around each lamp head; stronger when the air is wet.
export function halos(scene, lights, amount) {
  const L = lights.filter(l => l[6]); if (!L.length || !amount) return; const g = new THREE.InstancedBufferGeometry(), A = new Float32Array(L.length * 4), B = new Float32Array(L.length * 4); L.forEach((l, i) => { A.set([l[0], l[6], l[1], l[7] || 2.4], i * 4); const m = Math.max(l[2], l[3], l[4], .001); B.set([l[2] / m, l[3] / m, l[4] / m, 0], i * 4) })
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('ia', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('ib', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = L.length; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), a = attribute('ia', 'vec4'), to = normalize(cameraPosition.sub(a.xyz)), r = normalize(cross(vec3(0, 1, 0), to)), u = cross(to, r), p = positionGeometry; m.positionNode = a.xyz.add(to.mul(.4)).add(r.mul(p.x).add(u.mul(p.y)).mul(a.w)); const d = length(varying(p.xy)), f = smoothstep(1, 0, d); m.colorNode = vec4(varying(attribute('ib', 'vec4').rgb).mul(f.mul(f).mul(f).mul(amount)), 1)
  m.mrtNode = mrt({ normal: vec4(0), velocity: vec4(0) }); const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 5; scene.add(o); return o
}
// Falling rain or snow: a box of particles that wraps around the camera, streaked by relative speed.
export function precipitation(scene, c, tier, map) {
  if (!c.rain && !c.snow && !c.embers) return null; const ember = !c.rain && !c.snow, snow = !!c.snow || ember, n = Math.round((ember ? 1600 : snow ? 9000 : 14000) * (c.snow || c.rain || c.embers) * (tier.name === 'low' ? .4 : 1)), S = vec3(46, 20, 46), eye = uniform(new THREE.Vector3()), vel = uniform(new THREE.Vector3()), tint = uniform(new THREE.Vector3(.5, .55, .62))
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)
  const r = k => hash(instanceIndex.add(k * 77777)), fall = ember ? vec3(1.6 * c.wind, 1.1, .7 * c.wind) : snow ? vec3(1.2 * c.wind, -1.5, .5 * c.wind) : vec3(.9 * c.wind, -10.5, .4), ph = r(3).mul(6.28), drift = snow ? vec3(sin(time.mul(1.3).add(ph)), 0, cos(time.mul(1.1).add(ph))).mul(.35) : vec3(0), q = vec3(r(0), r(1), r(2)).mul(S).add(fall.mul(time).mul(r(4).mul(.35).add(.82))).add(drift)
  const w = mod(q.sub(eye).add(S.mul(.5)), S).sub(S.mul(.5)).add(eye), rel = fall.sub(vel), dir = normalize(rel), to = normalize(cameraPosition.sub(w)), side = normalize(cross(dir, to)), d = length(cameraPosition.sub(w)), len = length(rel).mul(snow ? .0045 : .012).add(snow ? .012 : 0), wide = float(snow ? .013 : .0022).max(d.mul(snow ? .0008 : .00042)), p = positionGeometry
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }); m.positionNode = w.add(side.mul(p.x).mul(wide)).add(dir.mul(p.y).mul(len)); const v = varying(p.xy), e = snow ? smoothstep(1, .3, length(v)) : smoothstep(1, 0, v.x.abs()).mul(smoothstep(1, .3, v.y.abs())), fade = varying(smoothstep(.7, 2.2, d).mul(smoothstep(23, 12, d)))
  const near = map ? varying(texture(map.t, w.xz.div(map.R).mul(.5).add(.5)).level(0).rgb.mul(.55)) : vec3(0); m.colorNode = vec4(ember ? vec3(9, 2.4, .5).mul(varying(sin(time.mul(5).add(ph)).mul(.4).add(.6))) : tint.add(near), 1); m.opacityNode = e.mul(fade).mul(snow ? .85 : .3); m.mrtNode = mrt({ normal: vec4(0), velocity: vec4(0) }); const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 6; scene.add(o); const last = new THREE.Vector3(), cur = new THREE.Vector3()
  return { mesh: o, tint: tint.value, update(cam, dt) { cur.copy(cam).sub(last).divideScalar(Math.max(dt, .004)); if (cur.length() > 140) cur.set(0, 0, 0); vel.value.lerp(cur, .25); last.copy(cam); eye.value.copy(cam) } }
}
