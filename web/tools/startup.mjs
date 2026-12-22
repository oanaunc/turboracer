// Run from web with: node tools/startup.mjs path/to/browser-release
// Hold the car download to prove that the menu works independently of the 3D scene.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

const server = await preview({ build: { outDir: process.argv[2] || 'release' }, preview: { host: '127.0.0.1' } })
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist'] })
const errors = []
try {
  for (const menu of [true, false]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    page.on('pageerror', e => errors.push(e.message))
    page.on('response', r => { if (!r.ok() && r.status() >= 400) errors.push(r.url()) })
    const requests = []
    page.on('request', r => requests.push(new URL(r.url()).pathname))
    if (menu) {
      let release
      const hold = new Promise(resolve => { release = resolve })
      await page.route('**/art/cars/**', async r => { await hold; await r.continue() })
      try {
        await page.goto(server.resolvedUrls.local[0] + '?menu', { waitUntil: 'commit' })
        await page.locator('[data-a=events]').click({ timeout: 10000 })
        await page.locator('.ev.sel').waitFor()
        assert.equal(await page.evaluate(() => !!window.ready), false)
        await page.locator('.back').click()
        await page.locator('[data-a=garage]').click()
        await page.locator('.cars [data-i="0"]').click()
      } finally { release() }
      await page.waitForFunction(() => window.ready && game.rooms.garage && game.room === game.rooms.garage)
      assert.equal(await page.locator('.cars .sel').getAttribute('data-i'), '0')
      assert.ok(!requests.some(url => /\/art\/(trees|facades|ranges)\//.test(url)))
    } else {
      await page.goto(server.resolvedUrls.local[0], { waitUntil: 'commit' })
      await page.waitForFunction(() => window.ready && game.n.frames >= 3)
      assert.equal(await page.evaluate(() => game.track.id), 1)
      assert.ok(!requests.some(url => /\/art\/(garage|small\/garage)\/|\/(lampA|lampB|coveredcar|barrier)\.glb/.test(url)))
    }
    console.log(await page.evaluate(() => performance.getEntriesByType('mark')
      .filter(x => x.name.startsWith('afterlight-')).map(x => [x.name, Math.round(x.startTime)])))
    await page.close()
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
