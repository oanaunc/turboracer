// Memory chips from the father's notebook: small glowing wafers with gold pins that turn above the road.
import * as THREE from 'three/webgpu'
import { abs, float, max, mix, smoothstep, step, uv, vec3 } from 'three/tsl'
export function createChips(scene, list) {
  if (!list.length) return { update() {} }
  const p = uv().sub(.5).abs(), core = step(max(p.x, p.y), .19), rim = smoothstep(.4, .43, max(p.x, p.y)).mul(smoothstep(.49, .46, max(p.x, p.y))), lines = step(abs(p.x.mul(9).fract().sub(.5)), .09).mul(step(.19, p.y)).add(step(abs(p.y.mul(9).fract().sub(.5)), .09).mul(step(.19, p.x))).clamp(0, 1).mul(step(max(p.x, p.y), .4)), glow = core.mul(.55).add(rim).add(lines.mul(.8))
  const face = new THREE.MeshStandardNodeMaterial({ metalness: .5, roughness: .3 }); face.colorNode = mix(vec3(.01, .035, .05), vec3(.05, .5, .6), glow); face.emissiveNode = vec3(.04, 1.1, 1.5).mul(glow).mul(float(2.6))
  const gold = new THREE.MeshStandardNodeMaterial({ color: 0xffc35a, metalness: 1, roughness: .25 }), edge = new THREE.MeshStandardNodeMaterial({ color: 0xc9d6dd, metalness: 1, roughness: .2 }), body = new THREE.BoxGeometry(.8, .8, .09), pin = new THREE.BoxGeometry(.06, .12, .03)
  const all = list.map(c => { const g = new THREE.Group(), m = new THREE.Mesh(body, [edge, edge, edge, edge, face, face]); m.castShadow = true; g.add(m); for (let s = 0; s < 4; s++) for (let k = 0; k < 5; k++) { const e = new THREE.Mesh(pin, gold), a = s * Math.PI / 2, u = (k - 2) * .14; e.position.set(Math.cos(a) * u - Math.sin(a) * .45, Math.sin(a) * u + Math.cos(a) * .45, 0); e.rotation.z = a; g.add(e) } g.position.set(c.x, c.y + 1.15, c.z); scene.add(g); return g })
  return { update(t, live) { all.forEach((g, i) => { g.visible = live && !list[i].got; g.rotation.y = t * 1.5 + i; g.position.y = list[i].y + 1.15 + Math.sin(t * 2 + i) * .08 }) } }
}
