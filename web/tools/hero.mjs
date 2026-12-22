// node tools/hero.mjs OUT "query" W H [step]: a clean, sharp still for web pages.
import { chromium } from 'playwright'
const [out, query, w, h, step = ''] = process.argv.slice(2), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: +w, height: +h } })
await p.goto('http://127.0.0.1:4390/?clean=1&' + query); await p.waitForFunction('window.ready', null, { timeout: 40000 }); await p.evaluate(`(async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms)),g=window.game;await wait(1800);${step}})()`); await p.screenshot({ path: out, type: 'png' }); await b.close()
