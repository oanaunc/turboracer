import { cars } from './data.js'
const KEY = 'afterlight.save', first = { credits: 2500, owned: [0], car: 0, track: 1, mode: 'circuit', paint: {}, best: {}, stars: {}, tune: {}, chips: {}, races: 0, wins: 0, xp: 0, daily: '', engine: .8, effects: .9, music: .5, units: 'km/h' }
let data; try { data = { ...first, ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { data = { ...first } }
export const save = data; export const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(data)) } catch {} }
export const PRIZE = [3000, 2100, 1500, 1100, 800, 600, 450, 350]
export const DAILY = 350, today = () => new Date().toISOString().slice(0, 10), dailyTrack = () => Math.floor(Date.now() / 864e5) % 20, level = () => 1 + Math.floor(data.xp / 1200)
export function reward(id, mode, r) { let bonus = 0; const stars = mode === 'free' ? 0 : r.lost ? 0 : r.place === 1 ? 3 : r.place <= 3 ? 2 : r.place <= 5 ? 1 : 0, key = id + '.' + mode, paid = mode === 'free' ? 0 : Math.round((PRIZE[r.place - 1] || 300) * (1 + (id % 5) * .1) + Math.min(2500, r.score / 12)), was = data.best[key]; data.credits += paid; if (mode !== 'free') { data.races++; if (mode === 'circuit' && r.place === 1 && !r.lost) data.wins++; data.chips[id] = Math.min(12, (data.chips[id] || 0) + (r.chips || 0)); data.xp += 120 + stars * 90 + (r.knocked || 0) * 40 + (r.chips || 0) * 8; if (r.daily && data.daily !== today() && stars) { data.daily = today(); data.credits += DAILY; bonus = DAILY } } data.stars[key] = Math.max(data.stars[key] || 0, stars); const record = r.best && (!was || r.best < was); if (record) data.best[key] = r.best; keep(); return { paid: paid + bonus, stars, record } }
export function buy(id) { const c = cars[id]; if (data.owned.includes(id)) return true; if (data.credits < c.price) return false; data.credits -= c.price; data.owned.push(id); keep(); return true }
// Four workshop stages a car, each worth 3 m/s of top speed and a harder launch.
export const STAGES = 4, stage = id => data.tune[id] || 0, tuneCost = id => (stage(id) + 1) * 600
export function tune(id) { const n = tuneCost(id); if (!data.owned.includes(id) || stage(id) >= STAGES || data.credits < n) return false; data.credits -= n; data.tune[id] = stage(id) + 1; keep(); return true }
export const tuned = (car, n = stage(car.id)) => ({ ...car, speed: car.speed + n * 3, pull: 1 + n * .045 })
