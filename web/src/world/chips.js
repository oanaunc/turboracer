// Memory chips from the father's notebook: small glowing wafers with gold pins that turn above the road.
import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { abs, attribute, float, max, mix, smoothstep, step, uv, vec3 } from 'three/tsl'
export function createChips(scene, list) {
  if (!list.length) return { update() {} }
  const p = uv().sub(.5).abs(), core = step(max(p.x, p.y), .19), rim = smoothstep(.4, .43, max(p.x, p.y)).mul(smoothstep(.49, .46, max(p.x, p.y))), lines = step(abs(p.x.mul(9).fract().sub(.5)), .09).mul(step(.19, p.y)).add(step(abs(p.y.mul(9).fract().sub(.5)), .09).mul(step(.19, p.x))).clamp(0, 1).mul(step(max(p.x, p.y), .4)), glow = core.mul(.55).add(rim).add(lines.mul(.8))
  const face = new THREE.MeshStandardNodeMaterial({ metalness: .5, roughness: .3 }); face.colorNode = mix(vec3(.01, .035, .05), vec3(.05, .5, .6), glow); face.emissiveNode = vec3(.04, 1.1, 1.5).mul(glow).mul(float(2.6))
  const metal = new THREE.MeshStandardNodeMaterial({ metalness: 1, roughness: .23 }); metal.colorNode = attribute('tone', 'vec3')
  // One piece of metal (rim and twenty pins) and one lit face, so a chip costs two draws.
  const tint = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('tone', new THREE.BufferAttribute(a, 3)); return g }, parts = [tint(new THREE.BoxGeometry(.8, .8, .088), [.58, .67, .72])], M = new THREE.Matrix4()
  for (let s = 0; s < 4; s++) for (let k = 0; k < 5; k++) { const a = s * Math.PI / 2, u = (k - 2) * .14; parts.push(tint(new THREE.BoxGeometry(.06, .12, .03).applyMatrix4(M.makeRotationZ(a).setPosition(Math.cos(a) * u - Math.sin(a) * .45, Math.sin(a) * u + Math.cos(a) * .45, 0)), [1, .55, .1])) }
  const solid = mergeGeometries(parts), panes = mergeGeometries([new THREE.PlaneGeometry(.8, .8).translate(0, 0, .046), new THREE.PlaneGeometry(.8, .8).rotateY(Math.PI).translate(0, 0, -.046)])
  const all = list.map(c => { const g = new THREE.Group(), m = new THREE.Mesh(solid, metal); m.castShadow = true; g.add(m, new THREE.Mesh(panes, face)); g.position.set(c.x, c.y + 1.15, c.z); scene.add(g); return g })
  return { update(t, live, eye) { all.forEach((g, i) => { g.visible = live && !list[i].got && (!eye || Math.hypot(eye.x - list[i].x, eye.z - list[i].z) < 260); g.rotation.y = t * 1.5 + i; g.position.y = list[i].y + 1.15 + Math.sin(t * 2 + i) * .08 }) } }
}
