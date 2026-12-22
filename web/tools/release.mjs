// node tools/release.mjs OUT [--web]: builds the public version into OUT. Only the files the game asks for are kept, licensed car models are wrapped, trial cars are left out and cars with a `safe` body use it.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { gzipSync, gunzipSync } from 'node:zlib'
import path from 'node:path'
import { wrap } from '../src/gfx/wrap.js'
import { cars } from '../src/data.js'
const out = path.resolve(process.argv[2] || 'release'); if (!/release|play\/afterlight$/.test(out)) throw new Error('refusing to write to ' + out)
// The website serves GLBs uncompressed. Keep mobile packages directly readable from disk.
const pack = process.argv.includes('--web') || out.endsWith('/play/afterlight')
execFileSync('npx', ['vite', 'build', '--outDir', out, '--emptyOutDir'], { stdio: 'inherit', env: { ...process.env, VITE_STORE: '1', VITE_WRAPPED: '1', VITE_PACK_CARS: pack ? '1' : '' } })
const art = path.join(out, 'art'), src = fs.readFileSync('src/world/cars.js', 'utf8'), BODY = Object.fromEntries([...src.match(/BODIES = \{([^}]+)\}/)[1].matchAll(/(\w+): '(\w+)'/g)].map(m => [m[1], m[2]])), bodies = new Set(cars.filter(c => !c.trial).map(c => BODY[c.safe || c.design]))
const list = JSON.parse(fs.readFileSync(path.join(art, 'files.json'))), used = new Set(Object.values(list).flat()); for (const k in list) list[k] = list[k].filter(f => !/^(licensed|cars)\//.test(f) && !/^props\/(lampA|lampB|barrier|coveredcar)\./.test(f)); fs.writeFileSync(path.join(art, 'files.json'), JSON.stringify(list))
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]); let kept = 0, gone = 0
for (const f of walk(art)) {
  const r = path.relative(art, f).split(path.sep).join('/'), car = /^(licensed|cars)\/(\w+?)(-lod|-far|-phone|-small)?\.glb$/.exec(r), size = fs.statSync(f).size
  const keep = car ? bodies.has(car[2]) && (car[1] === 'cars') === ['type4', 'dusk', 'aurora', 'speedster', 'spectre'].includes(car[2]) : r === 'files.json' || /studio_small_09\./.test(r) || /^(shots|story|wide|garage|small\/garage)\//.test(r) || (used.has(r.replace(/^small\//, '')) || used.has(r.replace('-half.bin', '.bin'))) && !/^props\/(hydrant|cabinet|lampA|lampB|barrier|coveredcar)\./.test(r)
  if (!keep) { fs.rmSync(f); gone += size; continue } kept += size
  if (car && (pack || car[1] === 'licensed')) {
    const name = car[2] + (car[3] || ''), licensed = car[1] === 'licensed'
    const raw = fs.readFileSync(f), bytes = pack ? gzipSync(raw, { level: 9 }) : raw
    const dest = licensed ? path.join(art, 'cars', name + '.bin') : f
    const data = licensed ? wrap(bytes, name) : bytes
    if (pack && !gunzipSync(licensed ? wrap(data, name) : data).equals(raw)) throw new Error('Model mismatch: ' + name)
    fs.writeFileSync(dest + (pack ? '.pack.bin' : ''), data)
    fs.rmSync(f)
  }
}
if (fs.existsSync(path.join(art, 'licensed'))) fs.rmSync(path.join(art, 'licensed'), { recursive: true }); fs.copyFileSync('CREDITS.txt', path.join(out, 'credits.txt'))
for (const f of walk(out)) if (fs.readFileSync(f).subarray(0, 4).toString() === 'glTF' && /\/cars\//.test(f) && !/type4|dusk|aurora|speedster|spectre/.test(f)) throw new Error('unwrapped model ' + f)
console.log([...bodies].join(' '), '| kept', (kept / 1e6).toFixed(0), 'MB, left out', (gone / 1e6).toFixed(0), 'MB')
