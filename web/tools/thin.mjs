// node tools/thin.mjs NAME...: lighter cars from sources/raw into sources/cars.
// Shading is part of the measured error, and every point kept is an original point with its original normal,
// so panels stay smooth and panel gaps stay sharp. Errors are in metres.
import fs from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { weld, prune } from '@gltf-transform/functions'
import { MeshoptSimplifier as M } from 'meshoptimizer'
await M.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), SHOWN = new Set(['paint', 'panel', 'glass', 'lens', 'tail', 'head', 'gloss', 'carbon', 'amber', 'plate']), SMOOTH = new Set(['paint', 'panel', 'glass', 'lens', 'gloss']), UV = new Set((process.env.UV || 'carbon,plate').split(','))
// Full for the player's car and the garage, -lod for rivals on computers, -far for rivals on phones and parked cars.
const LEVELS = [['', { shown: .0004, rest: .0012, wheel: .0007, normal: 1, hidden: .06 }], ['-lod', { shown: .0008, rest: .005, wheel: .002, normal: .5, hidden: .03 }], ['-far', { shown: .0022, rest: .012, wheel: .005, normal: .16, hidden: .012 }]]
for (const name of process.argv.slice(2)) for (const [tag, L] of LEVELS) {
  // Textured cars come finished from sources/higgs and only need their lighter versions; the pickup is far denser than it looks.
  const ready = fs.existsSync(`sources/higgs/${name}.glb`), ease = name === 'pickup' ? 2.4 : 1, smooth = m => ready || SMOOTH.has(m) && !(name === 'pickup' && m === 'gloss'); if (ready && !tag) continue
  const doc = await io.read(ready ? `sources/cars/${name}.glb` : `sources/raw/${name}.glb`), count = {}, before = {}
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) if (!ready && !UV.has(p.getMaterial()?.getName())) p.setAttribute('TEXCOORD_0', null)
  await doc.transform(weld())
  // Finished cars may carry their size on the node instead of in the points.
  const size = new Map(); for (const n of doc.getRoot().listNodes()) if (n.getMesh()) size.set(n.getMesh(), Math.max(...n.getWorldScale()))
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
    let index = new Uint32Array(p.getIndices().getArray()); const m = (p.getMaterial()?.getName() || '').replace(/\.\d+$/, ''), wheel = mesh.getName().startsWith('wheel'), pos = p.getAttribute('POSITION').getArray(), nor = p.getAttribute('NORMAL').getArray(), err = ease * (wheel ? L.wheel : smooth(m) || m === 'tail' ? L.shown : SHOWN.has(m) ? L.shown * 1.8 : L.rest), uv = ready && p.getAttribute('TEXCOORD_0')?.getArray(), n = pos.length / 3, w = smooth(m) ? L.normal / ease : L.hidden, W = uv ? 5 : 3, A = new Float32Array(n * W); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) A[i * W + k] = nor[i * 3 + k]; if (uv) { A[i * W + 3] = uv[i * 2]; A[i * W + 4] = uv[i * 2 + 1] } }
    // Loose pieces of the originals: fins hanging in the air, and a lamp on one side only.
    const loose = name === 'muscle' && !/paint|chrome|glass|tail/.test(m) ? f => f.every(([x, y, z]) => y < .4 && z < -1.5 && Math.abs(x) < .78) : name === 'type4' && m === 'tail' ? f => f.every(([, y]) => y < .48) : 0
    if (loose && !wheel) { let k = 0; for (let i = 0; i < index.length; i += 3) if (!loose([0, 1, 2].map(j => Array.from(pos.subarray(index[i + j] * 3, index[i + j] * 3 + 3))))) { index.copyWithin(k, i, i + 3); k += 3 } if (k < index.length) console.log(name, m, 'dropped', (index.length - k) / 3); index = index.slice(0, k); if (!k) { p.dispose(); continue } }
    const [out] = M.simplifyWithAttributes(index, new Float32Array(pos).map(v => v * size.get(mesh)), 3, A, W, uv ? [w * .5, w * .5, w * .5, w, w] : [w, w, w], null, 0, err, ['ErrorAbsolute', 'Prune', ...(smooth(m) ? [] : ['Permissive'])])
    before[m] = (before[m] || 0) + index.length / 3; count[m] = (count[m] || 0) + out.length / 3
    if (!out.length) { p.dispose(); continue }
    p.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(out)))
  }
  await doc.transform(prune()); await io.write(`sources/cars/${name}${tag}.glb`, doc)
  console.log(name + tag, Math.round(Object.values(count).reduce((a, b) => a + b, 0)), Object.entries(count).map(([k, v]) => `${k} ${Math.round(before[k] / 1000)}k>${(v / 1000).toFixed(1)}k`).join(', '))
}
