import test from 'node:test'
import assert from 'node:assert/strict'
const { save, buy, reward } = await import('../src/save.js')
test('a car can only be bought once and only with enough credits', () => { save.credits = 2000; save.owned = [0]; assert.equal(buy(11), false); assert.equal(save.credits, 2000); assert.equal(buy(1), true); assert.equal(save.credits, 200); assert.equal(buy(1), true); assert.equal(save.credits, 200) })
test('a win pays more than eighth, keeps the best lap and best stars', () => { const a = save.credits, w = reward(1, 'circuit', { place: 1, score: 0, best: 80 }), b = save.credits, l = reward(1, 'circuit', { place: 8, score: 0, best: 90 }); assert.ok(w.paid > l.paid); assert.equal(b - a, w.paid); assert.equal(save.best['1.circuit'], 80); assert.equal(save.stars['1.circuit'], 3); assert.equal(l.record, false) })
