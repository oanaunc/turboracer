import { cars, circuits, nice, GARAGE } from './data.js'
import { inApp, link } from './native.js'
import { isTouch } from './gfx/tier.js'
import { MODES } from './race.js'
import { STAR, DRIFT_STARS } from './prices.js'
import { save, keep, buy, tune, stage, tuneCost, tuned, STAGES, DAILY, today, dailyTrack, level, TEST, isOpen, nextTrack, trackCoins, openTrack } from './save.js'
import { ORDER } from './prices.js'
import { shop, offered, SAYS } from './shop.js'
import { INTRO, CHAPTERS, CHIPS, chipsIn, chapter, milestones } from './story.js'
import { CONDITIONS } from './conditions.js'
import { clock } from './hud.js'
const el = (tag, cls, html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e }, money = n => n.toLocaleString('en') + ' coins', dev = TEST
export const PAINTS = [['Factory', null], ['Molten orange', '#ff5a0a', 'metallic'], ['Lagoon', '#0ea5a0', 'pearl'], ['Ultraviolet', '#5b2bd9', 'pearl'], ['Signal red', '#c8102e', 'metallic'], ['Midnight', '#0b1b3f', 'metallic'], ['Acid lime', '#9fd400', 'metallic'], ['Champagne', '#c7a573', 'pearl'], ['Moss', '#2f4a34', 'matte'], ['Graphite', '#2b2e33', 'matte'], ['Glacier', '#dfe8ee', 'pearl'], ['Aurora shift', '#5a25f0', 'flip', '#00d2b4'], ['Sunset shift', '#ff3fa4', 'flip', '#ff8a1e'], ['Liquid gold', '#e8a93a', 'liquid'], ['Candy red', '#d40a18', 'candy'], ['Carbon', '#1c2026', 'weave']]
export const go = o => { const u = new URL(location.href); u.search = new URLSearchParams(o); location.href = u }
export const shot = id => new URL(`art/shots/${id}.webp`, document.baseURI).href
const LINE = '<div class="line fresh"><i class="sun"></i></div>', wallet = () => `<div class="cash coins">${money(save.credits)}</div>`, back = t => `<button class="back" aria-label="Back"><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 1 3 6l5 5"/></svg>${t}</button>`
const wide = id => `url(${new URL(`art/wide/${id}.webp`, document.baseURI).href}), url(${shot(id)})`
// A thin glow on the horizon marks whatever is selected, and travels there.
export const sunAt = (box, e) => { const line = box?.querySelector('.line'); if (!line || !e) return; const sun = line.firstChild, a = e.getBoundingClientRect(), w = sun.offsetWidth; sun.style.setProperty('--x', a.left + (a.width - w) / 2 + 'px'); requestAnimationFrame(() => line.classList.remove('fresh')) }
const pick = (list, on) => list.forEach(e => e.classList.toggle('sel', e === on))
// A row of choices in which hovering or focusing moves the sun.
const row = (box, on) => { const list = [...box.querySelectorAll('.shelf button')], to = e => { pick(list, e); sunAt(box, e); on?.(e) }; list.forEach(b => { b.onfocus = () => to(b); b.onpointerenter = () => to(b) }); return to }
export class Menu {
  constructor(root, { swap, sound }) {
    this.root = root; this.swap = swap; this.sound = sound; addEventListener('pointerdown', () => sound.start('menu'), { once: true })
    this.key = e => { if (!this.box || e.target.type === 'range') return; const b = [...this.box.querySelectorAll('button:not([hidden])')].filter(x => x.offsetParent), i = b.indexOf(document.activeElement); if (e.code === 'Escape' && this.up) this.up(); else if (e.code === 'Enter' && i < 0) this.box.querySelector('.go, .nav .sel')?.click(); else if (/ArrowDown|ArrowRight/.test(e.code)) b[(i + 1) % b.length]?.focus(); else if (/ArrowUp|ArrowLeft/.test(e.code)) b[(i - 1 + b.length) % b.length]?.focus(); else return; e.preventDefault(); sound.start('menu') }
    addEventListener('keydown', this.key); addEventListener('resize', () => this.sun?.()); document.fonts?.ready.then(() => this.sun?.()); this.home()
  }
  // still: the scene behind is covered, so it need not be drawn.
  open(cls, html, up, still = false) { this.stopWatching?.(); this.box?.remove(); this.up = up; this.sun = null; this.still = still; document.body.classList.toggle('calm', still && cls !== 'pick'); const m = this.box = el('div', 'menu ' + cls, html); this.root.append(m); m.querySelector('.back')?.addEventListener('click', up); return s => m.querySelector(s) }
  home() {
    const c = circuits[save.track], here = `${nice(c.name)}, ${MODES[save.mode].name.toLowerCase()}`, says = { race: here, daily: save.daily === today() ? 'Done for today, back tomorrow' : `${nice(circuits[dailyTrack()].name)}, drift run, +${DAILY} coins` }, $ = this.open('', `<div class="head"><div class="logo">Afterlight</div>${wallet()}</div><div class="body"></div>${LINE}<div class="shelf nav">${['Race', 'Events', 'Daily', 'Garage', 'Story', 'Settings'].map(t => `<button data-a="${t.toLowerCase()}" data-t="${t}">${t}</button>`).join('')}<span class="hint"></span></div>`); this.view?.('home')
    const to = row(this.box, e => { $('.hint').textContent = says[e.dataset.a] || '' }); this.box.querySelectorAll('.nav button').forEach(b => b.onclick = () => b.dataset.a === 'race' ? this.race() : this[b.dataset.a]()); this.sun = () => sunAt(this.box, $('.nav .sel')); to($('.nav button'))
  }
  daily() {
    const id = dailyTrack(), done = save.daily === today(), left = Math.max(1, Math.floor((864e5 - Date.now() % 864e5) / 6e4)), h = Math.floor(left / 60), n = v => v.toLocaleString('en'), $ = this.open('pick day', `<div class="back1" style="background-image:url(${new URL(`art/wide/${id}.webp`, document.baseURI).href})"></div><div class="veil"></div><div class="head">${back('Daily')}${wallet()}</div><div class="body"><div class="title">${nice(circuits[id].name)}</div><p class="about">Drift run, one track for everyone today<i>. </i><br>${done ? 'Done, back tomorrow' : `Ends in ${h ? h + ' h ' : ''}${left % 60} min`}</p><div class="acts"><button class="go">${done ? 'Drive again' : 'Start'}</button></div></div>${LINE}<div class="shelf goals"><div class="on"><b>+${n(DAILY)} coins</b><span>${done ? 'Earned today' : 'Once today, with one star or more'}</span></div>${DRIFT_STARS.map((p, i) => `<div><b>${n(p)} points</b><span>${['One star', 'Two stars', 'Three stars'][i]}, +${n(STAR * (i + 1))}</span></div>`).join('')}</div>`, () => this.home(), true)
    $('.go').onclick = () => go({ race: 'drift', track: id, daily: 1 }); this.sun = () => sunAt(this.box, $('.goals .on b')); this.sun(); $('.go').focus({ preventScroll: true })
  }
  race() { if (!isOpen(save.track) && !TEST) return this.events(); keep(); go({ race: save.mode, track: save.track }) }
  events() {
    const stars = i => Math.max(0, ...Object.entries(save.stars).filter(([k]) => k.startsWith(i + '.')).map(e => e[1])), act = () => { if (isOpen(save.track)) return this.race(); if (openTrack(save.track)) { this.sound.hit('takedown', .5, 1.4); draw(); $('.ev.sel').classList.add('won') } }
    const $ = this.open('pick', `<div class="back1"></div><div class="veil"></div><div class="head">${back('Events')}${wallet()}</div><div class="body"><div class="title"></div><p class="about"></p><div class="acts"><button class="go">Race</button><button class="alt pay" hidden></button><button class="plain tune" hidden>Test drive</button></div><div class="modes"></div><div class="ends"><span>After sunset</span><span>Before dawn</span></div></div>${LINE}<div class="shelf strip"></div>`, () => { if (!isOpen(save.track)) save.track = [...save.open].pop(); keep(); this.home() }, true)
    // Warm only the selected race. Cancel downloads when the player browses away.
    let warm, timer, controller
    const cancel = () => { clearTimeout(timer); controller?.abort() }
    const prepare = id => {
      if (inApp || navigator.connection?.saveData || id === warm) return
      cancel()
      warm = id
      if (id == null) return
      controller = new AbortController()
      const { signal } = controller
      timer = setTimeout(async () => {
        if (document.hidden) return
        try {
          const { warmTrack } = await import('./files.js')
          await warmTrack(id, signal)
        } catch { /* Optional, the race loader retries on demand. */ }
      }, 900)
    }
    const draw = () => {
      const id = save.track, open = isOpen(id), next = nextTrack(), cost = open ? 0 : trackCoins(id), can = open || (id === next && save.credits >= cost), G = $('.go'), best = save.best[id + '.' + save.mode]; $('.coins').textContent = money(save.credits); $('.title').textContent = nice(circuits[id].name); $('.about').textContent = `${MODES[save.mode].name}, ${MODES[save.mode].line.replace(/^[A-Z]/, x => x.toLowerCase())}${best ? `. Best lap ${clock(best)}` : ''}`
      prepare(open ? id : null)
      G.textContent = open ? 'Race' : id !== next ? `Open ${nice(circuits[next].name)} first` : can ? money(cost) : `${money(cost - save.credits)} to go`; G.setAttribute('aria-label', can && !open ? `Open for ${money(cost)}` : G.textContent); G.classList.toggle('no', !can); $('.tune').hidden = open || !TEST; { const p = offered('track', id) && shop.price('track', id), P = $('.pay'); P.hidden = !p; P.textContent = p || ''; P.setAttribute('aria-label', `Open for ${p}`); P.onclick = () => this.pay('track', id, () => this.events()) } $('.back1').style.backgroundImage = wide(id)
      this.box.querySelectorAll('.ev').forEach(e => { const i = +e.dataset.i, o = isOpen(i), n = stars(i); e.classList.toggle('shut', !o); e.classList.toggle('sel', i === id); e.querySelector('em').textContent = o ? '★'.repeat(n) : trackCoins(i).toLocaleString('en') }); this.box.querySelectorAll('.modes button').forEach(e => e.classList.toggle('sel', e.dataset.m === save.mode)); this.sun()
    }; this.sun = () => sunAt(this.box, $('.ev.sel'), 1)
    const choose = (id, b) => { if (save.track !== id) { save.track = id; keep(); draw() } b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }
    ORDER.map(i => circuits[i]).forEach(c => { const b = el('button', 'ev', `<i></i><b>${nice(c.name)}</b><span>${CONDITIONS[c.id].label}</span><em></em>`); b.dataset.i = c.id; b.firstChild.style.backgroundImage = `url(${shot(c.id)})`; b.onclick = () => choose(c.id, b); b.onfocus = () => { if (b.matches(':focus-visible')) choose(c.id, b) }; b.ondblclick = () => act(); $('.strip').append(b) }); $('.strip').onscroll = () => this.sun()
    for (const m in MODES) { if (m === 'opening') continue; const b = el('button', '', MODES[m].name); b.dataset.t = MODES[m].name; b.dataset.m = m; b.onclick = () => { save.mode = m; keep(); draw() }; $('.modes').append(b) }
    const unwatch = shop.watch(draw)
    this.stopWatching = () => { cancel(); unwatch() }
    $('.go').onclick = () => act(); $('.tune').onclick = () => this.race(); $('.ev.sel, .ev'); draw(); $('.ev.sel').scrollIntoView({ block: 'nearest', inline: 'center' }); this.sun();
  }
  garage() {
    let id = save.car; const list = GARAGE.filter(c => !c.trial || dev), $ = this.open('left', `<div class="head">${back('Garage')}${wallet()}</div><div class="body"><div class="title"></div><div class="bars"><div class="bar"><span>Speed</span><i></i></div><div class="bar"><span>Grip</span><i></i></div><div class="bar tuned"><span>Tuning</span><i></i></div></div><div class="paints"></div><p class="deal"></p><div class="acts"><button class="go"></button><button class="alt pay" hidden></button></div></div>${LINE}<div class="shelf strip cars"></div>`, () => { if (id !== save.car) this.swap(save.car, save.paint[save.car]); this.home() }); this.view?.('garage')
    // An owned car is chosen by looking at it. The one button buys the car or its next upgrade.
    const has = i => save.owned.includes(i) || cars[i].trial, draw = () => {
      const c = cars[id], own = has(id), B = this.box.querySelectorAll('.bar i'), G = $('.go'), n = stage(id), full = n >= STAGES, cost = own ? tuneCost(id) : c.price, can = save.credits >= cost; $('.title').textContent = nice(c.name); $('.coins').textContent = money(save.credits); B[0].style.setProperty('--v', (tuned(c).speed - 45) / 49 * 100 + '%'); B[1].style.setProperty('--v', (c.handling - .75) / .6 * 100 + '%'); B[2].style.setProperty('--v', n / STAGES * 100 + '%')
      $('.tuned').style.visibility = $('.paints').style.visibility = own && !c.trial ? '' : 'hidden'; G.hidden = c.trial || own && full; $('.deal').textContent = c.trial ? 'On trial' : own && full ? 'Fully tuned' : can ? (own ? `Stage ${n + 1} upgrade` : `Class ${c.cls}`) : `${money(cost - save.credits)} to go`; G.textContent = own && innerHeight < 481 ? `Stage ${n + 1}, ${money(cost)}` : money(cost); { const p = own && !c.trial && offered('tune', id) && shop.price('tune', id), P = $('.pay'); P.hidden = !p; P.textContent = p ? `All stages, ${p}` : ''; P.onclick = () => this.pay('tune', id, () => this.garage()) } G.classList.toggle('no', !can); G.setAttribute('aria-label', own ? `Upgrade to stage ${n + 1} for ${money(cost)}` : `Buy for ${money(cost)}`)
      this.box.querySelectorAll('.cars button').forEach(b => { b.classList.toggle('sel', +b.dataset.i === id); b.lastChild.textContent = has(+b.dataset.i) ? '' : cars[b.dataset.i].price.toLocaleString('en') }); this.box.querySelectorAll('.paints button').forEach((b, i) => { b.classList.toggle('sel', (save.paint[id] || 0) === i); if (!i) b.firstChild.style.background = c.color }); this.sun()
    }; this.sun = () => sunAt(this.box, $('.cars .sel'))
    PAINTS.forEach(([n, h], i) => { const b = el('button', '', '<i></i>'); b.setAttribute('aria-label', n); b.title = n; b.firstChild.style.background = PAINTS[i][3] ? `linear-gradient(135deg, ${h}, ${PAINTS[i][3]})` : h || '#888'; b.onclick = () => { save.paint[id] = i; keep(); this.swap(id, i); draw() }; $('.paints').append(b) })
    list.forEach(c => { const b = el('button', '', `<b data-t="${nice(c.name)}">${nice(c.name)}</b><small></small>`); b.dataset.i = c.id; b.onclick = () => { id = c.id; if (has(id)) { save.car = id; keep() } this.swap(id, save.paint[id]); draw(); b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }) }; $('.cars').append(b) }); $('.cars').onscroll = () => this.sun()
    this.stopWatching = shop.watch(draw); $('.go').onclick = () => { if (has(id)) { if (tune(id)) this.sound.hit('impact', .5, 1.5) } else if (buy(id)) { save.car = id; keep(); this.sound.hit('spark', .6) } draw() }; draw(); $('.cars .sel').scrollIntoView({ block: 'nearest', inline: 'center' }); this.sun()
  }
  story() {
    const at = chapter(), $ = this.open('tale', `<div class="head">${back('Story')}</div><div class="body"><div class="words"></div><img alt=""></div>${LINE}<div class="shelf names">${CHAPTERS.map(c => `<button data-t="${c.who}">${c.who}</button>`).join('')}<button data-t="Milestones">Milestones</button></div>`, () => this.home(), true), tabs = [...this.box.querySelectorAll('.names button')]
    const show = i => {
      pick(tabs, tabs[i]); const W = $('.words'), img = $('img'), c = CHAPTERS[i]; W.scrollTop = 0; img.hidden = !c; if (!c) W.innerHTML = `<div class="title">Milestones</div><ul class="miles">${milestones().map(([t, d, ok]) => `<li><b>${t}</b><span>${d}</span><em>${ok ? 'Done' : ''}</em></li>`).join('')}</ul>`
      else { const n = chipsIn(i), open = i <= at; img.src = new URL(`art/story/${i}.webp`, document.baseURI).href; img.alt = c.who; img.style.filter = open ? '' : 'brightness(.3) saturate(.4)'; W.innerHTML = `<div class="title">${c.who}</div><p class="place">${c.place}</p>${i || !open ? '' : `<p>${INTRO}</p>`}<p>${open ? c.text : `Open ${c.place} to meet ${c.who}.`}</p>${open ? `<p class="says">“${c.says}”</p>` : ''}<div class="pages"><span>Father's notebook</span><i class="meter" style="--v:${n / CHIPS * 100}%"></i><span>${n} of ${CHIPS}</span></div>${n >= CHIPS ? `<blockquote>${c.page}</blockquote>` : ''}` } this.sun()
    }; this.sun = () => sunAt(this.box, $('.names .sel')); tabs.forEach((b, i) => { b.onclick = b.onfocus = () => show(i) }); show(at); 
  }
  // One screen for anything bought with money. It is only reachable when a store gives a price.
  pay(kind, id, done) {
    const name = nice((kind === 'track' ? circuits : cars)[id].name), price = shop.price(kind, id), what = kind === 'track' ? `Open ${name}` : `All four stages for ${name}`, $ = this.open(kind === 'track' ? 'pick buy' : 'left buy', `${kind === 'track' ? '<div class="back1"></div><div class="veil"></div>' : ''}<div class="head">${back(kind === 'track' ? 'Events' : 'Garage')}${wallet()}</div><div class="body"><div class="title"></div><p class="deal" role="status"></p><div class="acts"><button class="go"></button><button class="plain">Not now</button></div></div>${LINE}<div class="shelf"></div>`, done), G = $('.go'), N = $('.plain'), D = $('.deal'), about = kind === 'track' ? 'One track, yours to keep. You can also open it with coins.' : 'One payment for this car. Every stage can also be earned with coins.'
    if (kind === 'track') $('.back1').style.backgroundImage = wide(id); $('.title').textContent = what; D.textContent = about; G.textContent = `Buy for ${price}`; N.onclick = done; this.sun = () => sunAt(this.box, G, 1); this.sun(); G.focus({ preventScroll: true })
    G.onclick = async () => {
      const box = this.box; G.textContent = 'Waiting for the store'; G.classList.add('no'); G.disabled = N.hidden = true; let r; try { r = await shop.buy(kind, id) } catch { r = 'silent' }
      if (this.box !== box) return; G.disabled = N.hidden = false; G.classList.remove('no'); D.textContent = r === 'closed' || r === 'paid' ? about : SAYS[r] || SAYS.silent; G.textContent = `Buy for ${price}`
      if (r === 'paid') { this.sound.hit('takedown', .5, 1.4); $('.title').textContent = kind === 'track' ? `${name} is open` : `${name} is fully tuned`; D.textContent = ''; N.hidden = true; G.textContent = kind === 'track' ? 'Race' : 'Garage'; G.onclick = () => kind === 'track' ? (save.track = id, this.race()) : done() } else if (r === 'asked') { G.hidden = true; N.textContent = 'Back' }
      this.sun()
    }
  }
  settings() {
    const q = localStorage.getItem('afterlight.quality') || 'auto', pills = (id, list, on) => `<div class="pills" id="${id}" role="group" aria-labelledby="l-${id}">${list.map(([v, t]) => `<button aria-pressed="${v === on}" data-t="${t}" data-v="${v}">${t}</button>`).join('')}</div>`, $ = this.open('dim', `<div class="head">${back('Settings')}</div><div class="body"><div class="set">${['engine', 'effects', 'music'].map(k => `<label for="v-${k}">${k[0].toUpperCase() + k.slice(1)} volume</label><input id="v-${k}" type="range" min="0" max="1" step=".05" value="${save[k]}"><output for="v-${k}"></output>`).join('')}<label id="l-v-u">Speed</label>${pills('v-u', [['km/h', 'km/h'], ['mph', 'mph']], save.units)}<span></span><label id="l-v-q">Graphics</label>${pills('v-q', ['auto', 'low', 'medium', 'high', 'ultra'].map(v => [v, v[0].toUpperCase() + v.slice(1)]), q)}<span></span></div></div><div class="line"></div><div class="shelf foot"><span>${inApp || isTouch ? 'Hold the arrows to steer. Gas, brake, drift and nitro are on the right.' : 'Arrows or WASD to drive, Space to drift, Shift for nitro, C for camera, R to reset, Esc to pause'}</span><span>${shop.available ? '<button class="text restore">Restore purchases</button>' : ''}<button class="text" data-l="privacy">Privacy</button><button class="text" data-l="credits">Credits</button></span></div>`, () => this.home(), true)
    const restore = $('.restore')
    if (restore) restore.onclick = async () => {
      restore.disabled = true
      restore.textContent = 'Restoring…'
      const status = await shop.restore()
      restore.disabled = false
      restore.textContent = status === 'restored' ? (save.purchases?.length ? 'Restored' : 'No purchases') : 'Retry restore'
    }
    this.box.querySelectorAll('[data-l]').forEach(b => b.onclick = () => link(b.dataset.l === 'privacy' ? 'https://oanarinaldi.com/afterlightprivacy.html' : new URL('credits.txt', document.baseURI).href)); for (const k of ['engine', 'effects', 'music']) { const e = $('#v-' + k), show = () => { e.style.setProperty('--v', e.value * 100 + '%'); e.nextElementSibling.textContent = Math.round(e.value * 100) }; show(); e.oninput = () => { save[k] = +e.value; this.sound.set(k, save[k]); keep(); show() } }
    const set = (id, f) => { const all = [...$(id).children]; all.forEach(b => b.onclick = () => { all.forEach(x => x.setAttribute('aria-pressed', x === b)); f(b.dataset.v) }) }; set('#v-u', v => { save.units = v; keep() }); set('#v-q', v => { v === 'auto' ? localStorage.removeItem('afterlight.quality') : localStorage.setItem('afterlight.quality', v); location.reload() })
  }
}
const nth = n => n + (['th', 'st', 'nd', 'rd'][n > 10 && n < 14 ? 0 : n % 10] || 'th'), place = race => `${nice(race.track.circuit?.name || '')}, ${MODES[race.mode].name.toLowerCase()}`
// Between the line and the results: the race runs on behind a band with one word. `done` opens the results.
export function finish(root, race, { lost, record }, done) {
  const me = race.me, many = race.cars.length > 1, win = many && me.final === 1 && !lost, m = el('div', 'finish' + (win ? ' win' : ''), `<div class="soft"></div><div class="dark"></div><div class="band"><div class="word">${win ? 'Victory' : lost ? 'Out' : 'Finish'}</div><div class="where">${many ? nth(me.final) + ' place' : race.mode === 'drift' ? race.score.toLocaleString('en') + ' points' : record ? 'New best lap' : 'Best lap ' + clock(me.best)}<small>${clock(me.done)}</small></div></div><div class="rule r1"></div><div class="rule r2"></div><div class="shine"></div><button class="on">Continue</button>`); root.append(m)
  let over = false; const end = () => { if (over) return; over = true; removeEventListener('keydown', end); m.remove(); done() }; setTimeout(() => { if (over) return; m.onclick = end; addEventListener('keydown', end) }, 1000); setTimeout(end, 4000)
}
export function results(root, race, pay, { replay }) {
  const me = race.me, many = race.cars.length > 1, title = me.final === 1 && many ? 'Victory' : many ? `${nth(me.final)} place` : 'Finish', rows = [...race.cars].sort((a, b) => a.place - b.place).map(c => `<tr class="${c.player ? 'me' : ''}"><td>${c.place}</td><td>${c.name}</td><td>${nice(c.spec.name)}</td><td>${c.out ? 'Out' : c.done ? clock(c.done) : 'Racing'}</td></tr>`).join(''), id = nextTrack(), cost = id === undefined ? 0 : trackCoins(id), ok = id !== undefined && save.credits >= cost
  const m = el('div', 'menu race', `<div class="head"><span>${place(race)}${pay.record ? ', new best lap' : ''}</span></div><div class="body"><div class="title">${title}</div><table>${rows}</table><div class="earn"><b>+${money(pay.paid)}</b><span>${id === undefined ? '' : ok ? `Enough to open ${nice(circuits[id].name)}` : `${money(cost - save.credits)} to ${nice(circuits[id].name)}`}</span></div></div>${LINE}<div class="shelf after"><div class="acts"><button class="go" data-a="again">Race again</button><button class="plain" data-a="replay">Replay</button><button class="plain" data-a="menu">Menu</button></div><div class="next">${ok ? `<button class="go" data-a="open">${money(cost)}</button>` : ''}</div></div>`), $ = s => m.querySelector(s)
  root.append(m); sunAt(m, $('.go')); $('[data-a=menu]').onclick = () => go({}); $('[data-a=again]').onclick = () => location.reload(); $('[data-a=replay]').onclick = () => { m.hidden = true; replay(() => { m.hidden = false }) }
  const o = $('[data-a=open]'); if (o) { o.setAttribute('aria-label', `Open ${nice(circuits[id].name)} for ${money(cost)}`); o.onclick = () => { if (openTrack(id)) { save.track = id; keep(); go({ race: race.mode, track: id }) } } } $('.go').focus({ preventScroll: true }); return m
}
export function pause(root, resume, race) {
  const me = race?.me, m = el('div', 'menu held', `<div class="head quiet">${race ? place(race) : ''}</div><div class="body"><div class="title">Paused</div><p class="quiet" style="margin-top:1em">${race && Number.isFinite(race.laps) ? `Lap ${Math.min(me.lap + 1, race.laps)} of ${race.laps}${race.cars.length > 1 ? `, ${nth(me.place)} of ${race.cars.length}` : ''}` : ''}</p></div>${LINE}<div class="shelf acts"><button class="go" data-a="on">Continue</button><button class="plain" data-a="again">Restart</button><button class="plain" data-a="menu">Leave race</button></div>`), $ = s => m.querySelector(s); root.append(m); document.body.classList.add('calm'); m.querySelectorAll('button').forEach(b => { b.onfocus = b.onpointerenter = () => sunAt(m, b) })
  $('[data-a=on]').onclick = () => { m.remove(); document.body.classList.remove('calm'); resume() }; $('[data-a=again]').onclick = () => location.reload(); $('[data-a=menu]').onclick = () => go({}); $('button').focus({ preventScroll: true }); sunAt(m, $('button')); return m
}
