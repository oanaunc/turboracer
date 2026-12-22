import { read } from './input.js'
import { cars, circuits, nice } from './data.js'
import { go, sunAt } from './menu.js'
import { OPENING } from './prices.js'
import { save, keep } from './save.js'
// The first minute of a first visit: already moving, in a borrowed Afterlight, on wet neon streets. The car holds the road
// by itself until the player steers, so nobody meets the game with a crash.
export const LOAN = 5, HANDS = 3, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
export class Opening {
  constructor(race, ui, { touch, calm, watch } = {}) { Object.assign(this, { race, ui, touch, calm, watch, t: 0, idle: 9, end: 0, step: 0, orbit: 0 }) }
  input(dt) {
    this.t += dt; const { race } = this, ai = race.drive(race.me, dt), r = this.watch ? { steer: 0, brake: 0 } : read(), mine = this.t > HANDS; if (mine && (Math.abs(r.steer) > .05 || r.hand)) { this.idle = 0; this.steered = true } else this.idle += dt
    if (!mine) race.me.d.nitro = 1; const k = clamp((this.idle - .3) / .7, 0, 1), help = r.steer * .78 + ai.steer * .22, brake = mine && r.brake ? r.brake : ai.brake * (.45 + .55 * k); if (mine && r.nitro) this.boosted = true
    return { steer: help + (ai.steer - help) * k, gas: brake > .1 ? 0 : 1, brake, hand: mine && !!r.hand, nitro: this.t < 1.9 || (mine && !!r.nitro) }
  }
  // Low beside the nose, then round to the driving view; after the line, a slow drift to one side.
  view(aim, dt) {
    const p = this.calm ? 1 : ease(.8, 3.8, this.t); if (this.race.me.done) this.end = Math.min(1, this.end + dt / 3.2); const e = this.end * this.end * (3 - 2 * this.end)
    aim.orbit = (1 - p) * 2.62 + e * .62; aim.h = .62 + p * .78 - e * .5; aim.dist = 5.7 - p * .5 + e * 1.4; this.ask()
  }
  // One instruction at a time, gone as soon as it has been followed.
  ask() {
    const { t } = this, want = this.race.me.done || this.watch ? 0 : !this.steered && t > HANDS && t < 13 ? 1 : this.steered && !this.boosted && t > 8 && t < 20 ? 2 : 0; if (want === this.step) return; this.step = want; this.tip?.remove(); this.tip = null; if (!want) return
    const e = this.tip = document.createElement('div'); e.className = 'ask'; e.setAttribute('role', 'status'); e.innerHTML = want === 1 ? this.touch ? 'Steer with your left thumb' : 'Steer with <kbd>←</kbd> <kbd>→</kbd>' : this.touch ? 'Hold the bolt for nitro' : 'Hold <kbd>Shift</kbd> for nitro'; this.ui.append(e)
  }
  // Coins once, the player's own car, and where to go next.
  finish() {
    const paid = save.opened < 2; if (paid) { save.credits += OPENING; save.opened = 2; keep() } this.tip?.remove()
    const own = cars[save.car], next = circuits[0], m = document.createElement('div'); m.className = 'menu race first'; m.innerHTML = `<div class="head"><span>${nice(this.race.track.circuit?.name || '')}</span></div><div class="body"><div class="title">${nice(own.name)} is yours</div><p>The Afterlight was on loan for one night. Win races to earn the ${cars[LOAN].price.toLocaleString('en')} coins that make it yours.</p><div class="earn">${paid ? `<b>+${OPENING} coins</b><span>to start with</span>` : ''}</div></div><div class="line fresh"><i class="sun"></i></div><div class="shelf after"><div class="acts"><button class="go" data-a="race">Race ${nice(next.name)}</button><button class="plain" data-a="menu">Main menu</button></div></div><i class="ahead" style="background-image:url(${new URL('art/wide/0.webp', document.baseURI).href})"></i>`
    this.ui.append(m); const $ = s => m.querySelector(s); $('[data-a=race]').onclick = () => { save.track = 0; save.mode = 'circuit'; keep(); go({ race: 'circuit', track: 0 }) }; $('[data-a=menu]').onclick = () => go({}); $('.go').focus({ preventScroll: true }); sunAt(m, $('.go')); return m
  }
}
