import { save, setPurchases, purchased, stage, STAGES, isOpen, nextTrack } from './save.js'
import { productID, known } from './products.js'

const ios = globalThis.webkit?.messageHandlers?.afterlight
const android = globalThis.AfterlightNative
const native = !!(ios || android?.store)
const mock = import.meta.env?.DEV && globalThis.location && new URLSearchParams(location.search).get('shop')
const prices = new Map()
const listeners = new Set()
let request = null

export function offered(kind, id) {
  if (!known.has(productID(kind, id))) return false
  return kind === 'track' ? !isOpen(id) && id === nextTrack() : save.owned.includes(id) && stage(id) < STAGES
}

function send(action, sku = '') {
  if (ios) ios.postMessage({ store: action, sku })
  else android.store(action, sku)
}
function run(action, sku) {
  if (!native || request) return Promise.resolve('silent')
  return new Promise(resolve => {
    const finish = result => { clearTimeout(timer); request = null; resolve(result) }
    const timer = setTimeout(() => finish('silent'), action === 'buy' ? 180000 : 30000)
    request = { action, sku, finish }
    try { send(action, sku) } catch { finish('silent') }
  })
}
export function receive({ prices: catalog, owned, action, sku, status }) {
  if (catalog) {
    prices.clear()
    for (const [key, price] of Object.entries(catalog)) {
      if (known.has(key) && typeof price === 'string' && price) prices.set(key, price)
    }
  }
  if (Array.isArray(owned)) setPurchases(owned)
  if (request && action === request.action && (action !== 'buy' || sku === request.sku)) {
    request.finish(status === 'paid' && !owned?.includes(sku) ? 'silent' : status)
  }
  for (const refresh of listeners) refresh()
}
export const shop = {
  available: native,
  watch(fn) { listeners.add(fn); return () => listeners.delete(fn) },
  price(kind, id) { return mock ? '$0.99' : prices.get(productID(kind, id)) || null },
  async buy(kind, id) {
    if (!offered(kind, id) || !this.price(kind, id)) return 'silent'
    const sku = productID(kind, id)
    if (mock) {
      if (mock === 'paid') setPurchases([...(save.purchases || []), sku])
      return mock
    }
    const result = await run('buy', sku)
    return result === 'paid' && !purchased(kind, id) ? 'silent' : result
  },
  restore() { return run('restore', '') }
}
if (native) {
  globalThis.afterlightStore = receive
  const refresh = () => { try { send('refresh') } catch {} }
  refresh()
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh() })
  globalThis.addEventListener('online', refresh)
}
export const SAYS = { failed: 'The purchase could not be completed.', silent: 'No confirmation from the store. Check Restore purchases before trying again.', asked: 'Waiting for approval. Access will unlock after approval.' }
