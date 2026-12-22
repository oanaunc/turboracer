import * as THREE from 'three/webgpu'
import { attribute, vec3, vec4, uniform } from 'three/tsl'
// Linings are a single skin, so they get a second one facing the other way.
// Phones pay for every separate piece they draw. This turns a finished car into a few: paint, glass, one piece with every
// plain part, and one per wheel. Colour, shine and lamps of the plain parts move into the points themselves.
const NONE = /^(lens)$/i, THIN = /^(ArchLiner|PipeInner)$/, LAMP = { tail: 'r', TailBar: 'r', TailLight: 'r', head: 'w', HeadLight: 'w' }
export function join(car, { rival, reflective }) {
  const red = uniform(1.6), white = uniform(1.2), looks = new Map()
  const look = () => { const m = new THREE.MeshStandardNodeMaterial(), t = attribute('tone', 'vec4'), g = attribute('glow', 'vec3'); m.colorNode = vec4(t.rgb, 1); m.roughnessNode = t.a; m.metalnessNode = g.x; m.emissiveNode = vec3(1, .03, .02).mul(g.y.mul(red)).add(vec3(.9, .95, 1).mul(g.z.mul(white))); m.envMapIntensity = 1.15; reflective.add(m); return m }, plain = look()
  const gather = (root, skip, wheel) => {
    root.updateWorldMatrix(true, true); const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), sets = new Map(), found = []
    root.traverse(o => { if (o.isMesh && !skip(o)) found.push(o) })
    for (const o of found) {
      const m = o.material, name = o.userData.part || m.name.replace(/\.\d+$/, ''), glass = m.transparent, lamp = LAMP[name]; let hid = !o.visible; for (let p = o.parent; p && p !== root; p = p.parent) hid ||= !p.visible
      if (hid) continue; if (rival && (NONE.test(name) || name === 'PanelGap')) { o.visible = false; continue }
      const own = m === car.own.paint || m.map || m.normalMap || (glass && !rival) || (lamp && !rival) || (!m.color); const key = own ? m : plain; if (!sets.has(key)) sets.set(key, []); sets.get(key).push([o, m, own ? null : lamp])
    }
    for (const [mat, list] of sets) {
      if (mat !== plain && list.length < 2) { if (rival && wheel) list[0][0].castShadow = false; continue }
      let n = 0, k = 0; for (const [o] of list) { n += o.geometry.attributes.position.count; k += (o.geometry.index?.count || o.geometry.attributes.position.count) * (mat === plain && THIN.test(o.userData.part) ? 2 : 1) } const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), idx = new (n > 65535 ? Uint32Array : Uint16Array)(k), tone = mat === plain && new Float32Array(n * 4), glow = mat === plain && new Float32Array(n * 3), uv = mat !== plain && list[0][0].geometry.attributes.uv && new Float32Array(n * 2), M = new THREE.Matrix4(), N = new THREE.Matrix3(), v = new THREE.Vector3(); let a = 0, b = 0
      for (const [o, m, lamp] of list) {
        const g = o.geometry, P = g.attributes.position, Q = g.attributes.normal, U = g.attributes.uv, c = P.count; M.multiplyMatrices(inv, o.matrixWorld); N.getNormalMatrix(M); const turned = M.determinant() < 0
        for (let i = 0; i < c; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M).toArray(pos, (a + i) * 3); v.fromBufferAttribute(Q, i).applyMatrix3(N).normalize().toArray(nor, (a + i) * 3); if (uv && U) { uv[(a + i) * 2] = U.getX(i); uv[(a + i) * 2 + 1] = U.getY(i) } if (tone) { const j = (a + i) * 4, h = (a + i) * 3; tone[j] = m.color.r; tone[j + 1] = m.color.g; tone[j + 2] = m.color.b; tone[j + 3] = Math.max(.06, m.clearcoat > .5 ? Math.min(m.roughness, .2) : m.roughness); glow[h] = m.metalness; glow[h + 1] = lamp === 'r' ? .55 : 0; glow[h + 2] = lamp === 'w' && pos[h + 2] > 0 ? .6 : 0 } }
        const I = g.index, e = I ? I.count : c; for (let i = 0; i < e; i++) idx[b + i] = a + (I ? I.getX(i) : i); if (turned) for (let i = 0; i < e; i += 3) { const s = idx[b + i]; idx[b + i] = idx[b + i + 2]; idx[b + i + 2] = s } if (mat === plain && THIN.test(o.userData.part)) { for (let i = 0; i < e; i += 3) { idx[b + e + i] = idx[b + i]; idx[b + e + i + 1] = idx[b + i + 2]; idx[b + e + i + 2] = idx[b + i + 1] } b += e } a += c; b += e
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); if (tone) { g.setAttribute('tone', new THREE.BufferAttribute(tone, 4)); g.setAttribute('glow', new THREE.BufferAttribute(glow, 3)) } g.setIndex(new THREE.BufferAttribute(idx, 1))
      const one = new THREE.Mesh(g, mat); one.name = 'joined'; one.castShadow = !wheel && !mat.transparent; one.receiveShadow = true; one.renderOrder = list[0][0].renderOrder; for (const [o] of list) o.removeFromParent(); root.add(one)
    }
  }
  for (const k in car.hubs) { const h = car.hubs[k]; gather(h.wheel, () => false, true); const spin = new Set(); h.wheel.traverse(o => spin.add(o)); gather(h.pivot, o => spin.has(o), true) }
  gather(car.shell, () => false, false); return { red, white }
}
