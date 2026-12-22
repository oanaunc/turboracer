import test from 'node:test'
import assert from 'node:assert/strict'
import { Track } from '../src/track.js'
import { cars } from '../src/data.js'
import { Race } from '../src/race.js'
test('the first drive starts at speed, is won by holding the road, and never wrecks the player', () => {
  const t = new Track(1), def = cars[5]; let end = null, wrecks = 0; const r = new Race(t, null, [def, ...[0, 1, 2].map(i => ({ ...cars[7], speed: def.speed * (.7 + i * .025), handling: def.handling * .75 }))], { mode: 'opening', start: 1000, on: (e, d) => { if (e === 'finish') end = d.c.final; if (e === 'wreck' && d.c.player) wrecks++ } })
  assert.equal(r.state, 'race'); assert.ok(r.me.d.speed > 40); for (let i = 0; i < 60 * 70 && !end; i++) r.step(1 / 60, r.drive(r.me, 1 / 60)); assert.equal(end, 1); assert.equal(wrecks, 0)
  r.me.done = 0; r.crash(r.me, [1, 0, 0], 40); assert.equal(r.me.wreck, null)
})
