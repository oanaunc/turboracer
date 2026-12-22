import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { products, known, productID } from '../src/products.js'
import { STARTER } from '../src/data.js'
import { ORDER } from '../src/prices.js'
import { save, setPurchases, stage, isOpen, nextTrack, openTrack, tune } from '../src/save.js'

let sent
globalThis.AfterlightNative = { store(action, sku) { sent = { action, sku } } }
globalThis.document = { addEventListener() {} }
globalThis.addEventListener = () => {}
const { shop, offered, receive } = await import('../src/shop.js')
const track = productID('track', 1), car = productID('tune', STARTER)
test('catalog has 19 paid tracks and 12 real cars', () => {
  assert.equal(known.size, 31)
  assert.equal(products.filter(p => p.kind === 'track').length, 19)
  assert.ok(!known.has(productID('track', 0)))
  assert.ok(!known.has(productID('tune', 12)))
  assert.equal(sent.action, 'refresh')
  assert.equal(shop.price('track', 1), null)
  receive({ prices: { [track]: '€1,19', [car]: '$0.99' } })
  assert.equal(shop.price('track', 1), '€1,19')
  assert.equal(offered('track', 2), false)
  assert.equal(offered('tune', 0), false)
})
test('unavailable, cancelled, pending and unconfirmed transactions never grant access', async () => {
  assert.equal(await shop.buy('track', 2), 'silent')
  for (const status of ['closed', 'asked', 'silent', 'failed', 'paid']) {
    const response = shop.buy('track', 1)
    assert.deepEqual(sent, { action: 'buy', sku: track })
    assert.equal(await shop.buy('tune', STARTER), 'silent')
    receive({ ...sent, status })
    assert.equal(await response, status === 'paid' ? 'silent' : status)
    assert.equal(isOpen(1), false)
  }
})
test('completed purchase advances track order once without spending coins', async () => {
  const before = save.credits, response = shop.buy('track', 1)
  receive({ ...sent, status: 'paid', owned: [track, track, 'bogus'] })
  assert.equal(await response, 'paid')
  assert.equal(nextTrack(), 2)
  assert.equal(await shop.buy('track', 1), 'silent')
  assert.deepEqual(save.purchases, [track])
  assert.equal(save.credits, before)
})
test('restore and revocation keep earned stages and tracks', async () => {
  save.credits = 10000
  assert.ok(openTrack(2))
  assert.ok(tune(STARTER))
  const before = save.credits
  const response = shop.restore()
  receive({ ...sent, status: 'restored', owned: [car, track] })
  assert.equal(await response, 'restored')
  assert.equal(stage(STARTER), 4)
  assert.equal(tune(STARTER), false)
  receive({ action: 'refresh', status: 'silent' })
  assert.equal(stage(STARTER), 4)
  setPurchases([])
  assert.equal(stage(STARTER), 1)
  assert.equal(isOpen(1), false)
  assert.equal(isOpen(2), true)
  assert.equal(save.credits, before)
})
test('StoreKit matches the game catalog and the US price for each permanent unlock', () => {
  const config = new URL('../../mobile/ios/Tests/Afterlight.storekit', import.meta.url)
  const entries = JSON.parse(readFileSync(config, 'utf8')).products
  assert.equal(entries.length, known.size)
  assert.deepEqual(new Set(entries.map(p => p.productID)), known)
  for (const entry of entries) {
    assert.equal(entry.displayPrice, '0.99')
    assert.equal(entry.type, 'NonConsumable')
  }
})
test('every track in progression and every owned car can be unlocked exactly once', async () => {
  const previous = structuredClone(save)
  const cars = products.filter(p => p.kind === 'tune').map(p => p.id)
  Object.assign(save, { open: [0], tune: {}, owned: cars, purchases: [], credits: 0 })
  const owned = []
  receive({ prices: Object.fromEntries([...known].map(id => [id, '$0.99'])) })
  async function complete(kind, id) {
    const sku = productID(kind, id)
    assert.ok(offered(kind, id))
    const response = shop.buy(kind, id)
    assert.deepEqual(sent, { action: 'buy', sku })
    owned.push(sku)
    receive({ ...sent, status: 'paid', owned })
    assert.equal(await response, 'paid')
    assert.equal(offered(kind, id), false)
  }
  try {
    for (const id of ORDER.slice(1)) {
      assert.equal(nextTrack(), id)
      await complete('track', id)
      assert.ok(isOpen(id))
    }
    assert.equal(nextTrack(), undefined)
    for (const id of cars) {
      await complete('tune', id)
      assert.equal(stage(id), 4)
    }
    assert.deepEqual(new Set(save.purchases), known)
    assert.equal(save.credits, 0)
    assert.deepEqual(save.tune, {})
    assert.deepEqual(save.open, [0])
  } finally { Object.assign(save, previous) }
})
