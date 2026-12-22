// Fetch CC0 workshop props from Poly Haven and pack them into one file: node tools/garage.mjs
// Everything the garage needs on top of the game's shared textures ends up in public/art/garage.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import sharp from 'sharp'
import { NodeIO, Document } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { mergeDocuments, unpartition, prune, dedup, weld, simplify, textureCompress, meshopt, flatten, join } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer'
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready])
const S = 'sources/garage', O = 'public/art/garage'; fs.mkdirSync(S, { recursive: true }); fs.mkdirSync(O, { recursive: true })
// name: [triangles kept, texture size]
const PROPS = { hanging_industrial_lamp: [2600, 512], metal_tool_chest: [5000, 1024], metal_toolbox: [2500, 512], tool_cart: [4500, 512], old_tyre: [3500, 1024], steel_frame_shelves_01: [2500, 512], bench_vice_01: [3500, 512], drill_press_01: [5000, 512], oil_tin: [700, 512], metal_jerrycan: [1500, 512], boombox: [2600, 512], spray_paint_bottles: [2500, 512], power_box_01: [2500, 512], adjustable_wrench: [900, 256], combination_wrench: [700, 256], cross_pein_hammer: [700, 256], pipe_wrench: [1200, 256], pliers: [900, 256], metal_stool_01: [1800, 512], rusted_wheel_rim_01: [2500, 512], ladder_sectioned_01: [2500, 512], cardboard_box_01: [500, 512], mounted_fluorescent_lights: [900, 512] }
const TEX = { red_brick_plaster_patch_02: 1024, concrete_floor_worn_001: 2048, garage_floor: 1024, metal_grate_rusty: 1024, wood_table_worn: 1024, rusty_metal_02: 1024 }
const api = s => fetch(`https://api.polyhaven.com/files/${s}`).then(r => { if (!r.ok) throw new Error(s + ' ' + r.status); return r.json() })
const get = async (url, file, md5) => { if (fs.existsSync(file) && crypto.createHash('md5').update(fs.readFileSync(file)).digest('hex') === md5) return; const b = Buffer.from(await (await fetch(url)).arrayBuffer()); if (md5 && crypto.createHash('md5').update(b).digest('hex') !== md5) throw new Error('checksum ' + file); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, b) }
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }), all = new Document(), scene = all.createScene('garage')
for (const [n, [tris, size]] of Object.entries(PROPS)) {
  try {
    const g = (await api(n)).gltf['1k'].gltf, dir = path.resolve(S, n), f = path.join(dir, n + '.gltf'); await get(g.url, f, g.md5)
    for (const [k, v] of Object.entries(g.include || {})) { const p = path.resolve(dir, k); if (!p.startsWith(dir + path.sep)) throw new Error('bad path'); await get(v.url, p, v.md5) }
    const d = await io.read(f); await d.transform(flatten(), dedup(), weld()); let count = 0; for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) count += (p.getIndices()?.getCount() || 0) / 3
    if (count > tris) await d.transform(simplify({ simplifier: MeshoptSimplifier, ratio: tris / count, error: .004 }))
    await d.transform(join(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [size, size], quality: 82 })); for (const t of d.getRoot().listMaterials()) t.setName(n)
    const top = d.createNode(n); for (const s of d.getRoot().listScenes()) for (const c of s.listChildren()) top.addChild(c); const holder = d.getRoot().listScenes()[0]; holder.addChild(top)
    const map = mergeDocuments(all, d); scene.addChild(map.get(top)); map.get(holder).dispose(); console.log(n, Math.round(count), '->', tris)
  } catch (e) { console.log('failed', n, e.message) }
}
for (const s of all.getRoot().listScenes()) if (s !== scene) s.dispose()
all.getRoot().setDefaultScene(scene); await all.transform(unpartition(), dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' })); await io.write(`${O}/props.glb`, all)
for (const [t, n] of Object.entries(TEX)) {
  try {
    const d = await api(t), pick = k => d[k]['2k'].jpg, F = {}; for (const [k, o] of [['Diffuse', 'diff'], ['nor_gl', 'nor'], ['Rough', 'rough']]) { F[o] = `${S}/${t}/${o}.jpg`; await get(pick(k).url, F[o], pick(k).md5) }
    const raw = async (f, c) => { const { data, info } = await sharp(f).resize(n, n).toColourspace('srgb').removeAlpha().raw().toBuffer({ resolveWithObject: true }); return i => data[i * info.channels + Math.min(c, info.channels - 1)] }, a = await raw(F.nor, 0), b = await raw(F.nor, 1), r = await raw(F.rough, 0), P = Buffer.alloc(n * n * 3); for (let i = 0; i < n * n; i++) { P[i * 3] = a(i); P[i * 3 + 1] = b(i); P[i * 3 + 2] = r(i) }
    await sharp(F.diff).resize(n, n).webp({ quality: 82, effort: 5 }).toFile(`${O}/${t}-c.webp`); await sharp(P, { raw: { width: n, height: n, channels: 3 } }).webp({ quality: 88, smartSubsample: true, effort: 5 }).toFile(`${O}/${t}-n.webp`); console.log('texture', t)
  } catch (e) { console.log('failed', t, e.message) }
}
for (const f of fs.readdirSync(O)) console.log(f, Math.round(fs.statSync(`${O}/${f}`).size / 1024) + ' KB')
