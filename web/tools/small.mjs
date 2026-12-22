// node tools/small.mjs: half-size copies of the pictures in public/art, used by phones and tablets.
import sharp from 'sharp'
import fs from 'node:fs'
sharp.cache(false)
const O = 'public/art', only = process.argv[2], jobs = ['ground', 'facades', 'trees', 'skies', 'garage'].filter(d => !only || d === only).flatMap(d => fs.readdirSync(`${O}/${d}`).filter(f => f.endsWith('.webp')).map(f => `${d}/${f}`)); let a = 0, b = 0
const one = async f => { const out = `${O}/small/${f}`; fs.mkdirSync(out.replace(/\/[^/]+$/, ''), { recursive: true }); const m = await sharp(`${O}/${f}`).metadata(); await sharp(`${O}/${f}`).resize(m.width / 2 | 0, m.height / 2 | 0, { kernel: 'lanczos3', fit: 'fill' }).webp({ quality: f.startsWith('skies') ? 88 : 82, alphaQuality: 88, exact: true, smartSubsample: true, effort: 4 }).toFile(out); a += fs.statSync(`${O}/${f}`).size; b += fs.statSync(out).size }
await Promise.all([0, 1, 2, 3, 4, 5].map(async () => { while (jobs.length) await one(jobs.pop()) })); console.log((a / 1e6).toFixed(1), 'MB to', (b / 1e6).toFixed(1), 'MB')
