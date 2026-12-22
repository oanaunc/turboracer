import * as THREE from 'three/webgpu'
import { texture, positionLocal, normalView, vec2, vec3, vec4, float, uniform, mix, smoothstep, positionGeometry, normalize, step, varying, fract, floor, dot, positionViewDirection, pow, saturate, uv } from 'three/tsl'
import { model } from '../gfx/assets.js'
import { noiseTexture } from '../gfx/noise.js'
// Swap a body by changing one entry here; every file uses the same nodes and material names.
export const BODIES = { MuscleGT: 'muscle', SportsCoupe: 'coupe', ConceptGT: 'gt', Roadster: 'coupe', Hyper: 'gt', RivalPickup: 'pickup', LuxurySedan: 'sedan' }
const P = o => new THREE.MeshPhysicalNodeMaterial(o)
const shared = {}
function common() {
  if (shared.trim) return shared
  Object.assign(shared, {
    trim: P({ color: 0x0b0b0c, roughness: .62 }), gloss: P({ color: 0x050506, roughness: .12, clearcoat: 1, clearcoatRoughness: .03 }), chrome: P({ color: 0xd8dadd, metalness: 1, roughness: .09 }), alloy: P({ color: 0x8d9096, metalness: 1, roughness: .26, clearcoat: .6, clearcoatRoughness: .1 }), rubber: P({ color: 0x0c0c0d, roughness: .86 }), caliper: P({ color: 0xb51212, roughness: .35, clearcoat: .7 }), carbon: P({ color: 0x0c0d0f, roughness: .35, clearcoat: 1, clearcoatRoughness: .04 }), interior: P({ color: 0x131314, roughness: .8 }), plate: P({ color: 0xc9cbd0, roughness: .45 }), grille: P({ color: 0x060607, roughness: .5, metalness: .4 }), reflector: P({ color: 0xc8ccd2, metalness: 1, roughness: .14 }), amber: P({ color: 0xc24a05, roughness: .15, clearcoat: 1 }),
    glass: P({ color: 0x05080a, roughness: .02, transparent: true, opacity: .8, side: THREE.DoubleSide, clearcoat: 1, clearcoatRoughness: .01, ior: 1.52, depthWrite: true }), lens: P({ color: 0xdfe6ee, roughness: .03, transparent: true, opacity: .16, clearcoat: 1, clearcoatRoughness: .01, depthWrite: false })
  }); return shared
}
export function paint(color, finish = 'metallic') {
  const c = new THREE.Color(color), m = P({ roughness: finish === 'matte' ? .5 : .34, metalness: finish === 'matte' ? .15 : .55, clearcoat: finish === 'matte' ? .12 : 1, clearcoatRoughness: finish === 'matte' ? .5 : .025 }), u = uniform(c), f = positionGeometry.mul(.02), nt = noiseTexture()
  const face = saturate(dot(normalView, positionViewDirection)); m.colorNode = vec4(mix(u.mul(.55), u, pow(face, .8)).mul(finish === 'pearl' ? 1.1 : 1), 1); void f; void nt
  if (finish === 'pearl') { m.iridescence = .35; m.iridescenceIOR = 1.5; m.iridescenceThicknessMinimum = 180; m.iridescenceThicknessMaximum = 320 } m.userData.color = u; return m
}
// Only lamps on the nose glow white; the same glass at the back is a reversing lamp.
function lamp() { const m = P({ color: 0xbfc4cc, roughness: .1, clearcoat: 1 }), k = uniform(1.2), sz = uniform(1), tz = uniform(0); m.emissiveNode = vec3(.9, .95, 1).mul(k).mul(step(0, varying(positionGeometry.z.mul(sz).add(tz)))); m.userData = { level: k, sz, tz }; return m }
export const reflective = new Set()
export function setReflections(tex) { for (const m of reflective) if (m.envMap !== tex) { const first = !m.envMap; m.envMap = tex; if (first) m.needsUpdate = true } }
export async function createCar(def, { lod = false, color, finish } = {}) {
  const body = BODIES[def.design] || 'sedan', src = await model(`licensed/${body}${lod ? '-lod' : ''}.glb`), root = src.scene.clone(true), group = new THREE.Group(), S = common(), own = { paint: paint(color || def.color, finish || def.finish), tail: P({ color: 0x4a0204, roughness: .1, clearcoat: 1, emissive: 0xff0a06, emissiveIntensity: .35 }), head: lamp() }, wheels = {}
  root.traverse(o => { if (o.isMesh) { const n = o.material.name.replace(/\.\d+$/, ''); o.material = own[n] || S[n] || S.trim; if (n === 'head') { own.head.userData.sz.value = o.scale.z; own.head.userData.tz.value = o.position.z } reflective.add(o.material); o.castShadow = !['lens', 'glass'].includes(n); o.receiveShadow = true; if (n === 'glass') o.renderOrder = 2; if (n === 'lens') o.renderOrder = 3 } if (/^wheel[FR][LR]/.test(o.name)) wheels[o.name.slice(5, 7)] = o })
  // Each wheel sits in a steering pivot so spin and steer never mix.
  const hubs = {}; for (const k in wheels) { const w = wheels[k], h = new THREE.Group(); h.position.copy(w.position); w.parent.add(h); w.position.set(0, 0, 0); h.add(w); hubs[k] = { pivot: h, wheel: w, y: h.position.y, radius: h.position.y } }
  const shell = new THREE.Group(); shell.add(root); group.add(shell); const names = Object.keys(hubs); for (const k of names) { const h = hubs[k].pivot; h.parent.updateMatrixWorld(true); group.attach(h) }
  const box = new THREE.Box3().setFromObject(root); return { group, shell, hubs, own, def, box, body, set brake(v) { own.tail.emissiveIntensity = v ? 5 : .35 }, set lights(v) { own.head.userData.level.value = v ? 9 : 1.2; if (v && own.tail.emissiveIntensity < 1) own.tail.emissiveIntensity = 1.4 } }
}
