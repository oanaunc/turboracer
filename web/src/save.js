import { cars } from './data.js'
const KEY = 'afterlight.save', first = { credits: 2500, owned: [0], car: 0, track: 1, mode: 'circuit', paint: {}, best: {}, stars: {}, engine: .8, effects: .9, music: .5, units: 'km/h' }
let data; try { data = { ...first, ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { data = { ...first } }
export const save = data; export const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(data)) } catch {} }
export const PRIZE = [3000, 2100, 1500, 1100, 800, 600, 450, 350]
export function reward(id, mode, r) { const stars = mode === 'free' ? 0 : r.lost ? 0 : r.place === 1 ? 3 : r.place <= 3 ? 2 : r.place <= 5 ? 1 : 0, key = id + '.' + mode, paid = mode === 'free' ? 0 : Math.round((PRIZE[r.place - 1] || 300) * (1 + (id % 5) * .1) + Math.min(2500, r.score / 12)), was = data.best[key]; data.credits += paid; data.stars[key] = Math.max(data.stars[key] || 0, stars); const record = r.best && (!was || r.best < was); if (record) data.best[key] = r.best; keep(); return { paid, stars, record } }
export function buy(id) { const c = cars[id]; if (data.owned.includes(id)) return true; if (data.credits < c.price) return false; data.credits -= c.price; data.owned.push(id); keep(); return true }
