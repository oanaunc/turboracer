// Where real-money prices would come from. Nothing sells anything yet: no store is connected, so every price is empty and the
// buttons stay hidden. A store build would replace `shop` with one that asks Apple or Google for prices and payment.
// On the development page, ?shop=paid|failed|asked|closed shows the screens with a pretend store that takes no money.
import { save, keep, STAGES, isOpen, nextTrack } from './save.js'
const none = { price: () => null, buy: async () => 'silent', restore: async () => null }
const mock = import.meta.env?.DEV && globalThis.location && new URLSearchParams(location.search).get('shop')
export const shop = mock ? { price: () => '$0.99', buy: () => new Promise(r => setTimeout(() => r(mock), 1200)), restore: async () => [] } : none
// What can be bought: the next track, or all four stages for a car the player owns.
export const offered = (kind, id) => kind === 'track' ? !isOpen(id) && id === nextTrack() : save.owned.includes(id) && (save.tune[id] || 0) < STAGES
export function grant(kind, id) { if (kind === 'track') { if (!isOpen(id)) save.open.push(id) } else save.tune[id] = STAGES; keep() }
export const SAYS = { failed: "The purchase didn't go through. You were not charged.", silent: "The store didn't answer. Check your connection and try again.", asked: "Waiting for approval. It opens once it's approved." }
