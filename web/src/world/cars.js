import * as THREE from 'three/webgpu'
import { attribute, max, texture, positionLocal, normalView, vec2, vec3, vec4, float, uniform, mix, smoothstep, positionGeometry, normalize, step, varying, fract, floor, dot, positionViewDirection, pow, saturate, uv } from 'three/tsl'
import { model } from '../gfx/assets.js'
import { noiseTexture } from '../gfx/noise.js'
// Swap a body by changing one entry here; every file uses the same nodes and material names.
export const BODIES = { MuscleGT: 'muscle', SportsCoupe: 'coupe', ConceptGT: 'gt', Roadster: 'coupe', Hyper: 'gt', RivalPickup: 'pickup', LuxurySedan: 'sedan', Type4: 'type4', Trial: 'trial', Curve: 'curve' }
const PLACE = { type4: 'cars' }
const P = o => new THREE.MeshPhysicalNodeMaterial(o)
const shared = {}
function common() {
  if (shared.trim) return shared
  Object.assign(shared, {
    trim: P({ color: 0x0b0b0c, roughness: .62 }), gloss: P({ color: 0x050506, roughness: .12, clearcoat: 1, clearcoatRoughness: .03 }), chrome: P({ color: 0xd8dadd, metalness: 1, roughness: .09 }), alloy: P({ color: 0x8d9096, metalness: 1, roughness: .26, clearcoat: .6, clearcoatRoughness: .1 }), rubber: P({ color: 0x0c0c0d, roughness: .86 }), caliper: P({ color: 0xb51212, roughness: .35, clearcoat: .7 }), carbon: P({ color: 0x0c0d0f, roughness: .35, clearcoat: 1, clearcoatRoughness: .04 }), interior: P({ color: 0x131314, roughness: .8 }), plate: P({ color: 0xc9cbd0, roughness: .45 }), grille: P({ color: 0x060607, roughness: .5, metalness: .4 }), reflector: P({ color: 0x4c5057, metalness: 1, roughness: .24 }), amber: P({ color: 0xc24a05, roughness: .15, clearcoat: 1 }),
    glass: P({ color: 0x05080a, roughness: .02, transparent: true, opacity: .8, side: THREE.DoubleSide, clearcoat: 1, clearcoatRoughness: .01, ior: 1.52, depthWrite: true }), lens: P({ color: 0xdfe6ee, roughness: .03, transparent: true, opacity: .16, clearcoat: 1, clearcoatRoughness: .01, depthWrite: false })
  }); return shared
}
// Finishes. `flip` is a second colour that takes over as the surface turns away, as on colour-shift wraps.
const FINISH = {
  metallic: { roughness: .34, metalness: .55, clearcoat: 1, clearcoatRoughness: .025 }, pearl: { roughness: .32, metalness: .5, clearcoat: 1, clearcoatRoughness: .02 }, matte: { roughness: .5, metalness: .15, clearcoat: .12, clearcoatRoughness: .5 },
  candy: { roughness: .24, metalness: .82, clearcoat: 1, clearcoatRoughness: .015 }, liquid: { roughness: .17, metalness: 1, clearcoat: 1, clearcoatRoughness: .01 }, satin: { roughness: .4, metalness: .72, clearcoat: .45, clearcoatRoughness: .34 }, flip: { roughness: .27, metalness: .72, clearcoat: 1, clearcoatRoughness: .018 }, weave: { roughness: .36, metalness: .25, clearcoat: 1, clearcoatRoughness: .012 }
}
export function paint(color, finish = 'metallic', scarred = false, flip) {
  const c = new THREE.Color(color), m = P(FINISH[finish] || FINISH.metallic), u = uniform(c), nt = noiseTexture(), face = saturate(dot(normalView, positionViewDirection))
  let tone = mix(u.mul(finish === 'candy' ? .3 : .55), u, pow(face, finish === 'candy' ? 1.3 : .8)); if (finish === 'pearl') tone = tone.mul(1.1)
  if (finish === 'flip') tone = mix(uniform(new THREE.Color(flip || color)), u, smoothstep(.38, .9, face)).mul(1.15)
  // Woven carbon: a 2x2 twill in the car's own space, tinted by its colour.
  if (finish === 'weave') { const q = vec2(positionGeometry.x.add(positionGeometry.y), positionGeometry.z).mul(38), a = step(.5, fract(q.x.add(q.y.floor().mul(.25)))), b = step(.5, fract(q.y)); tone = u.mul(mix(float(.45), float(1.5), a.mul(b).add(a.oneMinus().mul(b.oneMinus())))) }
  m.colorNode = vec4(tone, 1)
  // Bare scratched metal where the body has been struck.
  if (scarred) { const k = attribute('scar', 'float'), a = texture(nt, positionGeometry.zy.mul(vec2(.35, 5))).r, b = texture(nt, positionGeometry.xy.mul(vec2(3.1, 1.7))).g, w = smoothstep(.5, .62, max(a, b).add(k.mul(.55)).sub(.32)).mul(smoothstep(.05, .3, k)); m.colorNode = vec4(mix(m.colorNode.rgb, vec3(.2, .2, .21), w), 1); m.roughnessNode = mix(float(m.roughness), .62, w); m.clearcoatNode = float(m.clearcoat).mul(w.oneMinus()) }
  if (finish === 'pearl') { m.iridescence = .35; m.iridescenceIOR = 1.5; m.iridescenceThicknessMinimum = 180; m.iridescenceThicknessMaximum = 320 } m.userData.color = u; return m
}
// Only lamps on the nose glow white; the same glass at the back is a reversing lamp.
function lamp() { const m = P({ color: 0xbfc4cc, roughness: .1, clearcoat: 1 }), k = uniform(1.2), row = uniform(new THREE.Vector4(0, 0, 1, 0)); m.emissiveNode = vec3(.9, .95, 1).mul(k).mul(step(0, varying(dot(vec4(positionGeometry, 1), row)))); m.userData = { level: k, row }; return m }
export const reflective = new Set()
export function setReflections(tex) { for (const m of reflective) if (m.envMap !== tex) { const first = !m.envMap; m.envMap = tex; if (first) m.needsUpdate = true } }
export async function createCar(def, { lod = false, color, finish, flip, scarred = false } = {}) {
  const body = BODIES[def.design] || 'sedan', src = await model(`${PLACE[body] || 'licensed'}/${body}${lod ? '-lod' : ''}.glb`), root = src.scene.clone(true), group = new THREE.Group(), S = common(), own = { paint: paint(color || def.color, finish || def.finish, scarred, color ? flip : def.flip), tail: P({ color: 0x4a0204, roughness: .1, clearcoat: 1, emissive: 0xff0a06, emissiveIntensity: .35 }), head: lamp() }, wheels = {}; own.panel = def.design === 'Hyper' ? own.paint : P({ color: 0x0b0c0e, roughness: .22, metalness: .3, clearcoat: 1, clearcoatRoughness: .04 })
  const ready = body === 'trial' || body === 'curve'; root.updateMatrixWorld(true); root.traverse(o => { if (ready && o.isMesh) { reflective.add(o.material); o.castShadow = o.receiveShadow = true; if (o.material.emissiveIntensity > 1) own.glow = o.material } else if (o.isMesh) { const n = o.material.name.replace(/\.\d+$/, ''); o.material = own[n] || S[n] || S.trim; if (n === 'head') { const e = o.matrixWorld.elements; own.head.userData.row.value.set(e[2], e[6], e[10], e[14]) } reflective.add(o.material); o.castShadow = !['lens', 'glass'].includes(n); o.receiveShadow = true; if (n === 'glass') o.renderOrder = 2; if (n === 'lens') o.renderOrder = 3 } const w = /^wheel_?([FR][LR])/i.exec(o.name); if (w && !wheels[w[1]]) wheels[w[1]] = o })
  // The coupe's rear fins hang in open air in the source model: give them the tray they belong to.
  if (body === 'muscle') { const tray = new THREE.Mesh(new THREE.BoxGeometry(1.42, .2, .5).translate(0, .25, -1.8), S.trim); tray.castShadow = true; root.add(tray) }
  // Each wheel sits in a steering pivot so spin and steer never mix.
  const hubs = {}; for (const k in wheels) { const w = wheels[k], h = new THREE.Group(); h.position.copy(w.position); w.parent.add(h); const spin = new THREE.Group(); w.position.set(0, 0, 0); h.add(spin); spin.add(w); for (const part of ['Brake_', 'Caliper_']) { const b = root.getObjectByName(part + k); if (b) { b.position.set(b.position.x - h.position.x, 0, 0); h.add(b) } } hubs[k] = { pivot: h, wheel: spin, y: h.position.y, radius: h.position.y } }
  const shell = new THREE.Group(); shell.add(root); group.add(shell); const names = Object.keys(hubs); for (const k of names) { const h = hubs[k].pivot; h.parent.updateMatrixWorld(true); group.attach(h) }
  const box = new THREE.Box3().setFromObject(root); return { group, shell, hubs, own, def, box, body, set brake(v) { if (own.glow) own.glow.emissiveIntensity = v ? 6 : 2; own.tail.emissiveIntensity = v ? 5 : .35 }, set lights(v) { own.head.userData.level.value = v ? 9 : 1.2; if (v && own.tail.emissiveIntensity < 1) own.tail.emissiveIntensity = 1.4 } }
}
