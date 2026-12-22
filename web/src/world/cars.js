import SEATS from './seats.json'
import * as THREE from 'three/webgpu'
import { attribute, max, texture, positionLocal, normalView, vec2, vec3, vec4, float, uniform, mix, smoothstep, positionGeometry, normalize, step, varying, fract, floor, dot, positionViewDirection, pow, saturate, uv, transformNormalToView } from 'three/tsl'
import { tier } from '../gfx/tier.js'
import { model } from '../gfx/assets.js'
import { noiseTexture } from '../gfx/noise.js'
import { join } from './join.js'
// Swap a body by changing one entry here; every file uses the same nodes and material names.
export const BODIES = { MuscleGT: 'muscle', SportsCoupe: 'coupe', ConceptGT: 'gt', Roadster: 'coupe', Hyper: 'gt', RivalPickup: 'pickup', LuxurySedan: 'sedan', Type4: 'type4', Trial: 'trial', Curve: 'curve', Retro: 'retro', Ruby: 'ruby', Copper: 'copper', Dusk: 'dusk', Aurora: 'aurora', Speedster: 'speedster', Spectre: 'spectre' }
// Bodies that arrive textured. Store builds use a car's `safe` body while its shape is still too close to a real one.
const TEXTURED = new Set(['trial', 'curve', 'retro', 'ruby', 'copper', 'dusk', 'aurora', 'speedster', 'spectre']), STORE = !!import.meta.env?.VITE_STORE
const PLACE = { type4: 'cars', dusk: 'cars', aurora: 'cars', speedster: 'cars', spectre: 'cars' }
const P = o => new THREE.MeshPhysicalNodeMaterial(o)
const shared = {}
// A soft light from above and behind the camera that only the cars feel; set once per track.
export const FILL = uniform(new THREE.Vector3())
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
export function paint(color, finish = 'metallic', scarred = false, flip, size = 1, weave = size) {
  const c = new THREE.Color(color), m = P(FINISH[finish] || FINISH.metallic), u = uniform(c), nt = noiseTexture(), face = saturate(dot(normalView, positionViewDirection))
  let tone = mix(u.mul(finish === 'candy' ? .3 : .55), u, pow(face, finish === 'candy' ? 1.3 : .8)); if (finish === 'pearl') tone = tone.mul(1.1)
  if (finish === 'flip') tone = mix(uniform(new THREE.Color(flip || color)), u, smoothstep(.1, .52, face)).mul(.82)
  // Real lacquer never reaches pure screen colour: pull it a little toward its own grey and let the clear coat do the shining.
  if (finish !== 'weave') tone = mix(vec3(dot(tone, vec3(.3, .55, .15))), tone, .78)
  // Woven carbon: a 2x2 twill in the car's own space, tinted by its colour.
  if (finish === 'weave') { const q = vec2(positionGeometry.x.add(positionGeometry.y), positionGeometry.z).mul(38 * weave), a = step(.5, fract(q.x.add(q.y.floor().mul(.25)))), b = step(.5, fract(q.y)); tone = u.mul(mix(float(.45), float(1.5), a.mul(b).add(a.oneMinus().mul(b.oneMinus())))) }
  m.colorNode = vec4(tone, 1); m.emissiveNode = tone.mul(FILL).mul(varying(transformNormalToView(vec3(0, 1, 0))).normalize().dot(normalView).mul(.45).add(.55).mul(face.mul(.6).add(.4)))
  // Bare scratched metal where the body has been struck.
  if (scarred) { const k = attribute('scar', 'float'), g = positionGeometry.mul(size), q = vec2(g.x.mul(.8).add(g.z.mul(.6)).add(g.y.mul(.3)), g.y.mul(.95).add(g.x.mul(.3)).sub(g.z.mul(.35)))
    // Broad scuffs broken up by fine grain, both turned off the body's axes so no grid shows.
    const a = texture(nt, q.mul(vec2(.31, .83))).r, b = texture(nt, vec2(q.x.mul(.94).add(q.y.mul(.34)), q.y.mul(.94).sub(q.x.mul(.34))).mul(vec2(.9, 3.7))).g, w = smoothstep(.5, .66, a.mul(.55).add(b.mul(.45)).add(k.mul(.3)).sub(.19)).mul(smoothstep(.1, .45, k)); m.colorNode = vec4(mix(m.colorNode.rgb, vec3(.2, .2, .21), w), 1); m.roughnessNode = mix(float(m.roughness), .62, w); m.clearcoatNode = float(m.clearcoat).mul(w.oneMinus()) }
  if (finish === 'pearl') { m.iridescence = .35; m.iridescenceIOR = 1.5; m.iridescenceThicknessMinimum = 180; m.iridescenceThicknessMaximum = 320 } m.envMapIntensity = finish === 'matte' ? 1 : 1.35; m.userData.color = u; return m
}
// Only lamps on the nose glow white; the same glass at the back is a reversing lamp.
function lamp() { const m = P({ color: 0xbfc4cc, roughness: .1, clearcoat: 1 }), k = uniform(1.2), row = uniform(new THREE.Vector4(0, 0, 1, 0)); m.emissiveNode = vec3(.9, .95, 1).mul(k).mul(step(0, varying(dot(vec4(positionGeometry, 1), row)))); m.userData = { level: k, row }; return m }
// Rear lamp glass: rows of small bright cells behind deep red, darker toward the rim. `q` is in metres across the lamp.
const cells = q => { const f = fract(q.mul(70)).sub(.5), d = f.length(); return smoothstep(.48, .12, d).mul(1.5).add(.22) }
function rear(size) { const m = P({ color: 0x3a0203, roughness: .08, clearcoat: 1, clearcoatRoughness: .02 }), k = uniform(.55), face = saturate(dot(normalView, positionViewDirection)); m.emissiveNode = vec3(1, .035, .02).mul(k).mul(cells(positionGeometry.xy.mul(size))).mul(face.mul(.6).add(.4)); m.userData = { level: k }; return m }
// A festival number plate, set into whichever part of the tail is flattest.
export const seats = { ...SEATS }
const PLATES = ['AF 247', 'LX 019', 'RF 308', 'GT 552', 'VN 731', 'KM 164', 'SO 905', 'NC 486'], plates = {}; const HEIGHT = { coupe: .47, retro: .42, ruby: .43, pickup: .66, dusk: .66, aurora: .63, speedster: .52, spectre: .63 }
function plateMaterial(n) {
  if (plates[n]) return plates[n]; const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 512; c.height = 128; g.fillStyle = '#a9aba6'; g.fillRect(0, 0, 512, 128); g.strokeStyle = '#23262a'; g.lineWidth = 5; g.beginPath(); g.roundRect(7, 7, 498, 114, 14); g.stroke(); g.fillStyle = '#1b3f9c'; g.fillRect(10, 10, 50, 108); g.fillStyle = '#ffd21f'; g.font = 'italic 800 40px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('A', 35, 88); g.fillStyle = '#15181b'; g.font = '800 104px "Barlow Condensed", sans-serif'; g.fillText(PLATES[n], 285, 70); for (const x of [78, 492]) { g.beginPath(); g.arc(x, 64, 5, 0, 7); g.fillStyle = '#7c8085'; g.fill() }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = plates[n] = P({ map: t, roughness: .38, metalness: .1, clearcoat: .35 }); return m
}
function seat(body, root, low) {
  const key = body + low; if (seats[key] !== undefined) return seats[key]; const ray = new THREE.Raycaster(), box = new THREE.Box3().setFromObject(root), O = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1); let best = null
  for (let y = .34; y < .86; y += .06) { const z = []; let bad = 0; for (const [x, e] of [[-.24, -.05], [.24, -.05], [0, 0], [-.24, .05], [.24, .05]]) { ray.set(O.set(x, y + e, box.min.z - 1), Z); const h = ray.intersectObject(root, true)[0]; if (!h || h.point.z > box.min.z + .75) { bad = 1; break } if (/glass|lens|tail/i.test(h.object.material.name || '')) bad = 1; z.push(h.point.z) } if (bad) continue; const lo = (z[0] + z[1]) / 2, hi = (z[3] + z[4]) / 2, out = Math.min(...z), flat = Math.max(...z) - out, cost = flat + Math.abs(y - (HEIGHT[body] || .56)) * (HEIGHT[body] ? 2 : .12); if (!best || cost < best.cost) best = { cost, flat, y, z: out, tilt: Math.atan2(hi - lo, .1) } }
  return seats[key] = best && best.flat < .16 ? best : null
}
// Textured bodies: the game's paint goes on the panels and keeps their gap shading; red lamps answer the brakes, the others the headlights.
function dress(o, own, make, seen) {
  const src = o.material, n = src.name.replace(/\.\d+$/, ''); if (seen.has(n)) { o.material = seen.get(n); return } let m = src
  if (/^(Car)?Paint$/.test(n)) { m = make(o.matrixWorld.getMaxScaleOnAxis()); if (src.map) m.colorNode = vec4(m.colorNode.rgb.mul(texture(src.map).rgb), 1); m.normalMap = src.normalMap; m.normalScale = src.normalScale; m.side = src.side; own.paint = m }
  else if (src.emissiveMap || /^(TailBar|TailLight|HeadLight)$/.test(n)) {
    m = new THREE.MeshPhysicalNodeMaterial(); for (const k in src) if (!['uuid', 'type', 'id', 'version'].includes(k) && !k.startsWith('_') && typeof src[k] !== 'function' && !/^is[A-Z]/.test(k)) m[k] = src[k]
    const tail = own.stop ||= uniform(1.6), beam = own.beam ||= uniform(1.6), e = src.emissiveMap ? texture(src.emissiveMap).rgb : n === 'HeadLight' ? vec3(.9, .95, 1) : vec3(1, .016, .01), red = src.emissiveMap ? smoothstep(.05, .3, e.r.sub(max(e.g, e.b))) : float(n === 'HeadLight' ? 0 : 1); m.emissiveNode = e.mul(mix(beam, tail.mul(src.emissiveMap ? cells(positionGeometry.xy.mul(o.matrixWorld.getMaxScaleOnAxis())) : pow(saturate(dot(normalView, positionViewDirection)), 5).mul(2.4).add(.06)), red)); if (!src.emissiveMap && n !== 'HeadLight') { m.color.setRGB(.05, .001, .001); m.roughness = .12 }
  }
  // The race car's lime stripes are a second paint, lit like the first; they and the panel gaps lie right on the body.
  if (n === 'CarPaintAccent') { m = paint('#AAE71C', 'matte'); m.color.set('#AAE71C'); m.roughness = .34; m.clearcoat = .7; m.clearcoatRoughness = .02; m.side = THREE.DoubleSide }
  if (n === 'PanelGap' || n === 'CarPaintAccent') { const k = n === 'PanelGap' ? -4 : -14; m.polygonOffset = true; m.polygonOffsetFactor = k; m.polygonOffsetUnits = k }
  o.material = m; seen.set(n, m)
}
export const reflective = new Set()
// A copy of a loaded material that the night light, rain and blur can work on.
export function asNode(src) { if (src.isNodeMaterial) return src.clone(); const m = new (src.isMeshPhysicalMaterial ? THREE.MeshPhysicalNodeMaterial : THREE.MeshStandardNodeMaterial)(); for (const k in src) if (!['uuid', 'type', 'id', 'version'].includes(k) && !k.startsWith('_') && typeof src[k] !== 'function' && !/^is[A-Z]/.test(k)) m[k] = src[k]; m.userData = {}; return m }
export function setReflections(tex) { for (const m of reflective) if (m.envMap !== tex) { const first = !m.envMap; m.envMap = tex; if (first) m.needsUpdate = true } }
// How many metres one unit of the painted mesh's own coordinates covers.
function span(root) { let k = 1; root.updateMatrixWorld(true); root.traverse(o => { if (o.isMesh && /^(car)?paint/i.test(o.material.name)) k = o.matrixWorld.getMaxScaleOnAxis() }); return k }
// Someone at the wheel of the open car: helmet with a dark visor, race suit, arms to the wheel.
function driver(level) {
  const g = new THREE.Group(), n = level > 1 ? 10 : 24, V = (...p) => new THREE.Vector3(...p), M = (name, color, roughness, o = {}) => Object.assign(new THREE.MeshPhysicalMaterial({ color, roughness, ...o }), { name }), suit = M('Suit', 0x17191f, .85), shell = M('Helmet', 0xe9e4da, .22, { clearcoat: 1, clearcoatRoughness: .05 }), stripe = M('HelmetStripe', 0xb3122a, .25, { clearcoat: 1 }), visor = M('Visor', 0x05070b, .06, { metalness: .6, clearcoat: 1 }), glove = M('Gloves', 0x7a2018, .8), add = (geo, m) => { const o = new THREE.Mesh(geo, m); g.add(o); return o }, limb = (a, b, r, s) => { const l = a.distanceTo(b), c = new THREE.CylinderGeometry(s, r, l, n).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize())); return c.translate(...a.clone().add(b).multiplyScalar(.5).toArray()) }
  const X = .36, head = V(X, 1.0, -.47); add(new THREE.CapsuleGeometry(.155, .3, 6, n).scale(1.22, 1, .8).rotateX(-.3).translate(X, .62, -.4), suit); for (const s of [-1, 1]) { const a = V(X + s * .19, .8, -.44), b = V(X + s * .25, .64, -.16), c = V(X + s * .14, .73, .08); add(limb(a, b, .062, .05), suit); add(limb(b, c, .05, .038), suit); add(new THREE.SphereGeometry(.05, n, n >> 1).translate(...c.toArray()), glove); add(new THREE.SphereGeometry(.08, n, n >> 1).translate(...a.toArray()), suit); add(new THREE.SphereGeometry(.052, n, n >> 1).translate(...b.toArray()), suit) }
  add(new THREE.CylinderGeometry(.07, .08, .12, n).translate(X, .87, -.46), suit); const H = new THREE.SphereGeometry(.142, n * 2, n), p = H.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i); if (y < -.03 && z > 0) p.setZ(i, z * 1.12); if (y < -.09) p.setY(i, -.09 + (y + .09) * .45) } H.computeVertexNormals(); add(H.translate(...head.toArray()), shell); add(new THREE.SphereGeometry(.1455, n * 2, n, Math.PI * .1, Math.PI * .8, 1.22, .52).scale(1, 1, 1.02).translate(...head.toArray()), visor); add(new THREE.SphereGeometry(.1445, 6, n * 2, Math.PI / 2 - .16, .32, 0, 1.15).translate(...head.toArray()), stripe); add(new THREE.SphereGeometry(.1445, 6, n * 2, -Math.PI / 2 - .16, .32, 0, 1.75).translate(...head.toArray()), stripe); g.position.set(0, .15, .07); return g
}
export async function createCar(def, { lod = false, color, finish, flip, scarred = false, plate = true } = {}) {
  const body = BODIES[def.safe || def.design] || 'coupe', level = tier.name === 'low' && lod !== 'show' ? lod ? 4 : 3 : lod === 'light' ? 3 : Math.min(2, (lod === 'far' ? 2 : lod && lod !== 'show' ? 1 : 0) + (tier.small ? 1 : 0)), src = await model(`${PLACE[body] || 'licensed'}/${body}${body === 'trial' ? (lod && lod !== 'show' ? '-lod' : '') : ['', '-lod', '-far', '-phone', '-small'][level]}.glb`), root = src.scene.clone(true), size = span(root), group = new THREE.Group(), S = common(), own = { paint: paint(color || def.color, finish || def.finish, scarred, color ? flip : def.flip, size, 1), tail: rear(size), head: lamp() }, wheels = {}; own.panel = P({ color: 0x0b0c0e, roughness: .22, metalness: .3, clearcoat: 1, clearcoatRoughness: .04 })
  if (body === 'speedster' && lod !== 'show') root.add(driver(level))
  const ready = TEXTURED.has(body), seen = new Map(), make = size => paint(color || def.color, finish || def.finish, scarred, color ? flip : def.flip, size); root.updateMatrixWorld(true); root.traverse(o => { if (o.isMesh) o.userData.part = o.material.name.replace(/\.\d+$/, ''); if (ready && o.isMesh) { dress(o, own, make, seen); reflective.add(o.material); o.castShadow = o.receiveShadow = true; if (o.material.transparent) o.renderOrder = 2 } else if (o.isMesh) { const n = o.material.name.replace(/\.\d+$/, ''); o.material = own[n] || S[n] || S.trim; if (n === 'head') { const e = o.matrixWorld.elements; own.head.userData.row.value.set(e[2], e[6], e[10], e[14]) } reflective.add(o.material); o.castShadow = !['lens', 'glass'].includes(n); o.receiveShadow = true; if (n === 'glass') o.renderOrder = 2; if (n === 'lens') o.renderOrder = 3 } const w = /^wheel_?([FR][LR])/i.exec(o.name); if (w && !wheels[w[1]]) wheels[w[1]] = o })
  // The coupe's rear fins hang in open air in the source model: give them the tray they belong to.
  if (body === 'muscle') { const tray = new THREE.Mesh(new THREE.BoxGeometry(1.3, .07, .55).translate(0, .3, -1.78), S.trim); tray.castShadow = true; root.add(tray) }
  if (plate) root.traverse(o => { if (o.isMesh && o.material === S.plate) o.visible = false })
  { const at = plate && seat(body, root, level); if (at) { const m = new THREE.Mesh(new THREE.PlaneGeometry(.46, .115, 6, 2), plateMaterial((def.id ?? 0) % 8)); m.position.set(0, at.y, at.z - .014); m.rotation.set(-Math.max(-.6, Math.min(.6, at.tilt)), Math.PI, 0, 'YXZ'); m.receiveShadow = true; root.updateMatrixWorld(true); m.applyMatrix4(new THREE.Matrix4().copy(root.matrixWorld).invert()); root.add(m) } }
  // Each wheel sits in a steering pivot so spin and steer never mix.
  const hubs = {}; for (const k in wheels) { const w = wheels[k], h = new THREE.Group(); h.position.copy(w.position); w.parent.add(h); const spin = new THREE.Group(); w.position.set(0, 0, 0); h.add(spin); spin.add(w); for (const part of ['Brake_', 'Caliper_']) { const b = root.getObjectByName(part + k); if (b) { b.position.set(b.position.x - h.position.x, 0, 0); h.add(b) } } hubs[k] = { pivot: h, wheel: spin, y: h.position.y, radius: h.position.y } }
  const shell = new THREE.Group(); shell.add(root); group.add(shell); const names = Object.keys(hubs); for (const k of names) { const h = hubs[k].pivot; h.parent.updateMatrixWorld(true); group.attach(h) }
  const box = new THREE.Box3().setFromObject(root), lit = level > 2 && body !== 'trial' ? join({ group, shell, hubs, own }, { rival: !!lod, reflective }) : null; return { group, shell, hubs, own, def, box, body, set brake(v) { if (lit) lit.red.value = v ? 7 : own.night ? 2.2 : 1.6; if (own.stop) own.stop.value = v ? 7 : 1.6; own.tail.userData.level.value = v ? 6 : own.night ? 1.6 : .55 }, set lights(v) { if (lit) lit.white.value = v ? 9 : 1.2; own.head.userData.level.value = v ? 9 : 1.2; if (own.beam) own.beam.value = v ? 7 : 1.6; own.night = v; if (v) own.tail.userData.level.value = 1.6 } }
}
