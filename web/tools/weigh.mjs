// node tools/weigh.mjs [ids…]: event pictures, plus what each track downloads and how long it takes to start.
import { chromium } from 'playwright'
import sharp from 'sharp'
import fs from 'node:fs'
const ids = process.argv.slice(2).length ? process.argv.slice(2).map(Number) : [...Array(20).keys()], O = 'public/art', b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] }), out = `${O}/files.json`, all = {}
const one = async id => {
  const x = await b.newContext({ viewport: { width: 960, height: 540 } }), p = await x.newPage(), got = new Set(); p.on('request', r => { const m = /\/art\/([^?]+)/.exec(r.url()); if (m && !m[1].startsWith('shots/')) got.add(m[1]) }); const t = Date.now()
  await p.goto(`http://127.0.0.1:4390/?track=${id}&car=${[7, 11, 0, 5][id % 4]}&s=${260 + id * 37}&still=1&clean=1&orbit=${[.5, -.55, .35, -.4][id % 4]}&dist=6.5&h=1.5`); try { await p.waitForFunction('window.ready', null, { timeout: 40000 }) } catch { console.log(id, 'NOT READY') } const ready = Date.now() - t; await p.waitForTimeout(2200)
  await sharp(await p.screenshot({ type: 'png' })).resize(640, 360).webp({ quality: 80 }).toFile(`${O}/shots/${id}.webp`); const f = [...got].filter(f => fs.existsSync(`${O}/${f}`)); all[id] = f; const kb = f.reduce((a, f) => a + fs.statSync(`${O}/${f}`).size, 0) / 1e6; console.log(id, kb.toFixed(1), 'MB', f.length, 'files', ready, 'ms'); await x.close()
}
const q = [...ids]; await Promise.all([0, 1, 2].map(async () => { while (q.length) await one(q.shift()) })); await b.close()
const old = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out)) : {}; fs.writeFileSync(out, JSON.stringify({ ...old, ...all }))
