// node tools/shots.mjs [ids]: the picture of every track, 1600x900 for its own screen and 640x360 for the strip.
import { chromium } from 'playwright'
import sharp from 'sharp'
import fs from 'node:fs'
const VIEW = { 1: [5, 240], 4: [8, 600], 5: [4, 2030], 6: [0, 730], 7: [2, 2600], 12: [4, 1520], 13: [6, 610], 14: [6, 3770], 15: [5, 3250], 17: [7, 3000] }, CAR = [5, 5, 8, 4, 8, 1, 0, 9, 7, 0, 11, 2, 4, 6, 9, 5, 1, 7, 11, 5], ids = process.argv[2] ? process.argv[2].split(',').map(Number) : [...Array(20).keys()]
fs.mkdirSync('public/art/wide', { recursive: true }); const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] })
for (const id of ids) {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } }), [car, s] = VIEW[id] || [CAR[id], 300]; await p.goto(`http://127.0.0.1:4390/?clean=1&auto=1&track=${id}&car=${car}&s=${s}`); await p.waitForFunction('window.ready', null, { timeout: 90000 })
  await p.evaluate(async () => { const g = window.game; g.renderer.setAnimationLoop(null); await new Promise(r => setTimeout(r, 200)); g.V.pace = () => {}; g.now = performance.now(); Object.assign(g.aim, { orbit: .62, h: 1.35, dist: 5.6 }); g.damage.repair(); g.damage.dent = () => {}; for (let k = 0; k < 240; k++) { g.frame(g.now += 1000 / 60); if (k % 4 === 0) await new Promise(requestAnimationFrame) } await new Promise(r => setTimeout(r, 300)) })
  const png = await p.screenshot({ type: 'png' }); await sharp(png).webp({ quality: 78 }).toFile(`public/art/wide/${id}.webp`); await sharp(png).resize(640, 360).webp({ quality: 78 }).toFile(`public/art/shots/${id}.webp`); console.log(id, fs.statSync(`public/art/wide/${id}.webp`).size >> 10, 'KB'); await p.close()
}
await b.close()
