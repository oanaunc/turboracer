import test from 'node:test'
import assert from 'node:assert/strict'
import { Track } from '../src/track.js'
import { cars, circuits } from '../src/data.js'
import { Race, WRECK_WALL } from '../src/race.js'
const field = n => cars.filter(c => !c.trial).slice(0, n + 1), idle = { steer: 0, gas: 0, brake: 0, hand: false, nitro: false }
const run = (race, sec, input = () => idle, dt = 1 / 60) => { for (let i = 0; i < sec / dt; i++) { race.step(dt, input(race)); for (const c of race.cars) assert.ok(Number.isFinite(c.d.x + c.d.y + c.d.z + c.d.speed + c.d.progress), `${c.name} left the world at ${race.clock}`) } }
for (const c of circuits) test(`${c.name}: rivals finish and stay on the road`, () => {
  const t = new Track(c.id), log = {}, why = [], r = new Race(t, null, field(7), { laps: 1, on: (e, d) => { if (e === 'wreck') { log[d.c.i] = (log[d.c.i] || 0) + 1; why.push(`${d.by ? 'car' : 'wall'}@${d.c.d.s | 0} v${d.force | 0} t${r.clock | 0}`) } } }); let last = 0
  const ai = race => race.drive(race.me, 1 / 60)
  while (r.cars.some(c => !c.done) && last < 240) { run(r, 5, ai); last += 5; for (const c of r.cars) assert.ok(c.wreck || Math.abs(c.d.lat) <= t.half + 1.5, `${c.name} off the road`) }
  assert.ok(r.cars.every(c => c.done), `unfinished after ${last}s: ` + r.cars.filter(c => !c.done).map(c => c.name + ' ' + (c.d.progress / t.length).toFixed(2))); const n = Object.values(log).reduce((a, b) => a + b, 0); assert.ok(n <= 4, `rivals wrecked ${n} times: ${why.join(', ')}`)
  assert.deepEqual(r.cars.map(c => c.place).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8])
})
test('a hard wall hit rolls the car, settles, then returns it to the road repaired', () => {
  const t = new Track(1); let wrecks = 0, resets = 0, up = 0, spin = 0; const r = new Race(t, null, field(0), { mode: 'free', start: 300, on: (e, d) => { if (e === 'wreck') { wrecks++; assert.ok(d.force > WRECK_WALL) } if (e === 'reset') resets++ } }), d = r.me.d, f = t.frame(300, {}), a = Math.atan2(f.tx + f.rx * .9, f.tz + f.rz * .9); d.yaw = a; d.vx = Math.sin(a) * 48; d.vz = Math.cos(a) * 48
  const s0 = d.progress; for (let i = 0; i < 60 * 9 && !resets; i++) { r.step(1 / 60, idle); if (r.me.wreck) { const w = r.me.wreck, g = t.frame(w.s, {}).y; up = Math.max(up, w.p[1] - g); spin = Math.max(spin, Math.hypot(...w.w)); assert.ok(w.p[1] > g - .4, 'sank into the road'); assert.ok(w.p[1] < g + 9, 'flew away'); assert.ok(Math.hypot(...w.v) < 60) } }
  assert.equal(wrecks, 1); assert.equal(resets, 1); assert.ok(spin > 2, 'no tumble ' + spin); assert.ok(up > .7, 'never left the ground ' + up); assert.ok(Math.abs(d.lat) < 4 && !r.me.wreck && d.speed > 5); assert.ok(d.progress - s0 < 130 && d.progress > s0 - 5, 'progress jumped')
})
test('a light brush with the wall only costs speed', () => { const t = new Track(1); let wreck = 0, bump = 0; const r = new Race(t, null, field(0), { mode: 'free', start: 300, on: e => { if (e === 'wreck') wreck++; if (e === 'bump') bump++ } }), d = r.me.d; d.yaw -= .12; d.vx = Math.sin(d.yaw) * 45; d.vz = Math.cos(d.yaw) * 45; run(r, 2, () => ({ ...idle, gas: 1 })); assert.equal(wreck, 0); assert.ok(bump > 0); assert.ok(d.speed > 25) })
test('elimination removes one car every 20 seconds and ends with a result', () => { const t = new Track(1), outs = []; let end = null; const r = new Race(t, null, field(7), { mode: 'elimination', on: (e, d) => { if (e === 'out') outs.push(d.c); if (e === 'finish') end = d } }); run(r, 60 * 3, race => race.drive(race.me, 1 / 60)); assert.ok(end); assert.ok(outs.length >= 1 && new Set(outs).size === outs.length); assert.ok(end.c.final >= 1 && end.c.final <= 8) })
test('parked player is overtaken, never pushed through the world', () => { const t = new Track(9), r = new Race(t, null, field(7), {}); run(r, 25); assert.equal(r.me.place, 8); assert.equal(r.me.lap, 0) })

test('a wreck has a speed from the very first frame, before it is stepped', async () => {
  const { Wreck } = await import('../src/wreck.js'), w = new Wreck({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, rate: 0, vx: 0, vz: 40, s: 0 }, [1, 0, 0], 30)
  assert.ok(Number.isFinite(w.speed) && w.speed >= 40)
})

test('a car that has run wide drives itself back on to the road', () => {
  const t = new Track(13), r = new Race(t, null, [cars[7]], { mode: 'free', start: 212 }), d = r.me.d; d.place(212, t.half + 2); run(r, 6, race => race.drive(race.me, 1 / 60)); assert.ok(d.speed > 10 && Math.abs(d.lat) < t.half, `speed ${d.speed}, lateral ${d.lat}`)
})
test('driving through a notebook chip collects it once and refills nitro', () => { let hits = 0; const t = new Track(1), r = new Race(t, null, field(0), { mode: 'sprint', on: e => { if (e === 'chip') hits++ } }); run(r, 4); assert.equal(r.chips.length, 12); const p = r.chips[0], d = r.me.d; d.place(p.s, (0 % 3 - 1) * t.half * .5); d.nitro = .2; run(r, .1); assert.equal(hits, 1); assert.ok(d.nitro > .4); run(r, .5); assert.equal(r.got, 1); assert.equal(new Race(t, null, field(0), { mode: 'free' }).chips.length, 0) })
test('no coast road dips under the sea', () => { for (const c of circuits.filter(c => c.district === 0)) assert.ok(Math.min(...new Track(c.id).y) > 2, c.name) })
test('rivals grow from the first track to the last', async () => { const { field, FIELD } = await import('../src/race.js'), { ORDER } = await import('../src/prices.js'); assert.equal(field(ORDER[0]), FIELD.first); assert.equal(field(ORDER.at(-1)), FIELD.last); ORDER.slice(1).forEach((id, i) => assert.ok(field(id) > field(ORDER[i]))) })
