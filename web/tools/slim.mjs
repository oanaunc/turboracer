// node tools/slim.mjs NAME...: phone versions of the cars, each cut to a fixed number of triangles.
// -phone is the player's car, -small the rivals. Both start from the finished levels in sources/cars.
import fs from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { weld, prune } from '@gltf-transform/functions'
import { MeshoptSimplifier as M } from 'meshoptimizer'
await M.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), LEVELS = [['-phone', '-lod', 70000, .25], ['-small', '-far', 22000, .08]], SEEN = /paint|panel|CarBody|glass|tail|head/i
for (const name of process.argv.slice(2)) for (const [tag, from, goal, bend] of LEVELS) {
  const doc = await io.read(`sources/cars/${name}${from}.glb`); await doc.transform(weld()); const size = new Map(), uses = new Map(), list = []
  for (const n of doc.getRoot().listNodes()) if (n.getMesh()) { size.set(n.getMesh(), Math.max(...n.getWorldScale())); uses.set(n.getMesh(), (uses.get(n.getMesh()) || 0) + 1) }
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
    const k = size.get(mesh) || 1, m = p.getMaterial()?.getName() || '', acc = (s, n) => { const a = p.getAttribute(s); if (!a) return null; const o = new Float32Array(a.getCount() * n), e = []; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, e); for (let j = 0; j < n; j++) o[i * n + j] = e[j] } return o }
    const pos = acc('POSITION', 3).map(v => v * k), nor = acc('NORMAL', 3), uv = p.getMaterial()?.getBaseColorTexture() || p.getMaterial()?.getNormalTexture() ? acc('TEXCOORD_0', 2) : null, W = uv ? 5 : 3, n = pos.length / 3, A = new Float32Array(n * W)
    for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) A[i * W + j] = nor[i * 3 + j]; if (uv) { A[i * W + 3] = uv[i * 2]; A[i * W + 4] = uv[i * 2 + 1] } }
    const ease = /^wheel/i.test(mesh.getName()) || /wheel|rubber|chrome/i.test(m) ? 1.5 : SEEN.test(m) ? 1 : 3, w = SEEN.test(m) ? bend : bend * .3
    list.push({ p, m, pos, A, W, w, ease, uses: uses.get(mesh) || 1, index: new Uint32Array(p.getIndices().getArray()) })
  }
  const cut = e => { let t = 0; for (const c of list) { c.out = M.simplifyWithAttributes(c.index, c.pos, 3, c.A, c.W, c.W > 3 ? [c.w, c.w, c.w, 1, 1] : [c.w, c.w, c.w], null, 0, e * c.ease, ['ErrorAbsolute', 'Prune', ...(c.W > 3 ? [] : ['Permissive'])])[0]; t += c.out.length / 3 * c.uses } return t }
  let lo = .0004, hi = .06, total = 0; for (let i = 0; i < 11; i++) { const mid = Math.sqrt(lo * hi); total = cut(mid); total > goal ? lo = mid : hi = mid } total = cut(hi)
  for (const c of list) c.out.length ? c.p.setIndices(doc.createAccessor().setType('SCALAR').setArray(c.out)) : c.p.dispose()
  await doc.transform(prune()); await io.write(`sources/cars/${name}${tag}.glb`, doc); console.log(name + tag, Math.round(total / 1000) + 'k', 'largest change', (hi * 1000).toFixed(1) + ' mm')
}
