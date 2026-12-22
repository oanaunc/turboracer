// node tools/film.mjs OUTDIR W H FPS shot.json: films the game frame by frame, so the result is smooth however heavy the scene is.
// A shot is { q: "track=0&car=5", wait: seconds driven before filming, at: or metres past the track's special moment, time: seconds, from: { orbit, h, dist }, to: { ... } }.
import { chromium } from 'playwright'
import fs from 'node:fs'
const [out, w, h, fps, file] = process.argv.slice(2), shots = JSON.parse(fs.readFileSync(file)), W = +w, H = +h, F = +fps, SUB = Math.max(1, Math.round(60 / F))
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] })
fs.mkdirSync(out, { recursive: true })
for (const [i, s] of shots.entries()) {
  const p = await b.newPage({ viewport: { width: W, height: H } }); p.on('pageerror', e => console.log('PAGE', String(e).slice(0, 300)))
  await p.goto(`http://127.0.0.1:4390/?clean=1&auto=1&${s.q}`); await p.waitForFunction('window.ready', null, { timeout: 90000 })
  await p.evaluate(async ({ s, step }) => { const g = window.game; g.renderer.setAnimationLoop(null); await new Promise(r => setTimeout(r, 200)); g.V.pace = () => {}; g.now = performance.now(); Object.assign(g.aim, s.from); g.damage.repair(); g.damage.dent = () => {}; g.go = n => { for (let k = 0; k < n; k++) g.frame(g.now += step) }; const L = g.track.length, near = () => ((g.me.s - g.moment?.s) % L + L * 1.5) % L - L / 2; for (let k = 0; s.at == null ? k < (s.wait || 4) * 1000 / step : k < 6e4 / step && near() < s.at; k += 4) { g.go(4); await new Promise(requestAnimationFrame) } }, { s, step: 1000 / F / SUB })
  const n = Math.round(s.time * F); for (let k = 0; k < n; k++) {
    await p.evaluate(async ({ s, u, SUB }) => { const g = window.game, e = u * u * (3 - 2 * u); for (const c in s.from) g.aim[c] = s.from[c] + (s.to[c] - s.from[c]) * e; g.go(SUB); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))) }, { s, u: n > 1 ? k / (n - 1) : 0, SUB })
    await p.screenshot({ path: `${out}/${i}-${String(k).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 95 }) }
  console.log('shot', i, n, 'frames'); await p.close()
}
await b.close()
