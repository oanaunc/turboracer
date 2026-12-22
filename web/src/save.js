import { productID, known } from './products.js'
import { cars, circuits, STARTER } from './data.js'
import { ORDER, TRACK_COINS, START, FINISH, STAR, CHIP, TAKEDOWN, SKILL_MAX, SKILL_PER, DAILY, TUNE_MIN, TUNE_PARTS, TUNE_SPEED, PAR, DRIFT_STARS } from './prices.js'
export { DAILY }
const KEY = 'afterlight.save', first = { credits: START, owned: [STARTER], open: [0], car: STARTER, track: 0, mode: 'circuit', paint: {}, best: {}, stars: {}, tune: {}, chips: {}, races: 0, wins: 0, xp: 0, daily: '', engine: .8, effects: .9, music: .5, units: 'km/h', opened: 0 }
// Version 1 of the phone apps kept its progress under another name. Coins, cars, upgrades, stars, notebook chips and opened tracks move over; lap times don't, because the tracks are new.
export function carry(v) {
  if (!v || typeof v !== 'object') return {}; const N = (n, max = 1e9) => Number.isFinite(n) && n > 0 ? Math.min(max, Math.floor(n)) : 0, map = (o, max, key) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).map(([k, n]) => [key(+k), N(n, max)]).filter(([k, n]) => k != null && n))
  const owned = (Array.isArray(v.owned) ? v.owned : []).filter(i => Number.isInteger(i) && i >= 0 && i < 12), stars = map(v.medals, 3, k => k >= 0 && k < 60 ? Math.floor(k / 3) + '.' + ['circuit', 'sprint', 'drift'][k % 3] : k >= 1000 && k < 1020 ? k - 1000 + '.' + ['elimination', 'knockdown', 'duel'][(k - 1000) % 3] : null)
  // A region was open once the one before it held five stars.
  const area = id => circuits[id].district, held = r => Object.entries(stars).reduce((n, [k, s]) => n + (area(parseInt(k)) === r ? s : 0), 0); let top = 0; while (top < 3 && held(top) >= 5) top++
  return { credits: START + N(v.credits) + (owned.includes(STARTER) ? 2400 : 0), owned: [...new Set([STARTER, 0, ...owned])], car: owned.includes(v.selectedCar) ? v.selectedCar : STARTER, tune: map(v.upgrades, 4, k => k < 12 ? k : null), stars, open: ORDER.filter(id => area(id) <= top), chips: map(v.memorySparks, 12, k => k < 20 ? k : null), races: N(v.races), wins: N(v.wins), xp: N(v.xp), daily: typeof v.dailyRewardStamp === 'string' ? v.dailyRewardStamp : '', ...v.music === false && { music: 0 }, ...v.sounds === false && { engine: 0, effects: 0 } }
}
// The opening scene is for people who have not seen this version yet.
let data; try { const old = localStorage.getItem(KEY); data = { ...first, ...old ? { opened: 2, ...JSON.parse(old) } : carry(JSON.parse(localStorage.getItem(KEY + '.v1') || 'null')) } } catch { data = { ...first } }
// Players from before the Meridian was the free car get it too, and keep what they own.
if (!data.owned.includes(STARTER)) { data.owned = [STARTER, ...data.owned]; if (data.car === 0) data.car = STARTER }
if (!cars[data.car]) data.car = STARTER
export const save = data; export const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(data)) } catch {} }
export const today = () => new Date().toISOString().slice(0, 10), dailyTrack = () => Math.floor(Date.now() / 864e5) % 20, level = () => 1 + Math.floor(data.xp / 1200)
// Tracks open in a fixed order. TEST builds can still drive the locked ones.
// Keep paid access separate so a refund never removes a coin purchase.
export function setPurchases(ids) {
  data.purchases = [...new Set(ids.filter(id => known.has(id)))]
  keep()
}
export const purchased = (kind, id) => data.purchases?.includes(productID(kind, id)) || false
export const TEST = !!import.meta.env?.DEV, isOpen = id => data.open.includes(id) || purchased('track', id), nextTrack = () => ORDER.find(id => !isOpen(id)), trackCoins = id => TRACK_COINS[ORDER.indexOf(id)]
export function openTrack(id) { if (isOpen(id)) return true; const n = trackCoins(id); if (id !== nextTrack() || data.credits < n) return false; data.credits -= n; data.open.push(id); keep(); return true }
export function starsFor(id, mode, r) {
  if (mode === 'free' || r.lost) return 0; if (mode === 'duel') return r.place === 1 ? 3 : 0; if (mode === 'knockdown') return Math.min(3, r.knocked || 0); if (mode === 'drift') return DRIFT_STARS.filter(n => r.score >= n).length
  if (mode === 'sprint') { const k = r.time / (PAR[id] * (cars[STARTER].speed / (r.speed || cars[STARTER].speed)) ** .6); return k <= 1 ? 3 : k <= 1.12 ? 2 : k <= 1.3 ? 1 : 0 } return Math.max(0, 4 - r.place)
}
export function reward(id, mode, r) {
  const none = { paid: 0, stars: 0, record: false, parts: [] }; if (mode === 'free') return none
  const stars = starsFor(id, mode, r), key = id + '.' + mode, was = data.best[key], chips = r.chips || 0, knocked = r.knocked || 0, daily = r.daily && stars && data.daily !== today(), parts = [['Finish', FINISH], ['Stars', stars * STAR], ['Skill', Math.min(SKILL_MAX, Math.round((r.score || 0) / SKILL_PER))], ['Notebook chips', chips * CHIP], ['Takedowns', knocked * TAKEDOWN], ['Daily bonus', daily ? DAILY : 0]].filter(p => p[1]), paid = parts.reduce((n, p) => n + p[1], 0)
  data.credits += paid; data.races++; if (mode === 'circuit' && r.place === 1 && !r.lost) data.wins++; data.chips[id] = Math.min(12, (data.chips[id] || 0) + chips); data.xp += 120 + stars * 90 + knocked * 40 + chips * 8; if (daily) data.daily = today(); data.stars[key] = Math.max(data.stars[key] || 0, stars)
  const record = !!r.best && (!was || r.best < was); if (record) data.best[key] = r.best; keep(); return { paid, stars, record, parts }
}
export function buy(id) { const c = cars[id]; if (data.owned.includes(id)) return true; if (data.credits < c.price) return false; data.credits -= c.price; data.owned.push(id); keep(); return true }
// Four workshop stages a car, each worth 2 m/s of top speed and a harder launch. All four together cost as much as the car, or 2,000 for the cheapest.
export const STAGES = 4, stage = id => purchased('tune', id) ? STAGES : data.tune[id] || 0, tuneCost = (id, n = stage(id)) => n < STAGES ? Math.round(Math.max(TUNE_MIN, cars[id].price) * TUNE_PARTS[n] / 25) * 25 : 0
export function tune(id) { const n = tuneCost(id); if (!data.owned.includes(id) || stage(id) >= STAGES || data.credits < n) return false; data.credits -= n; data.tune[id] = stage(id) + 1; keep(); return true }
export const tuned = (car, n = stage(car.id)) => ({ ...car, speed: car.speed + n * TUNE_SPEED, pull: 1 + n * .045 })
// Rivals gain half of what the player's car gains, so upgrades help without making races empty.
export const answered = (car, n = stage(car.id)) => tuned(car, n / 2)
