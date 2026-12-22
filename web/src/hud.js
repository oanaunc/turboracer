const el = (tag, cls, html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e }
export const clock = t => t > 0 ? `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}.${String(Math.floor(t * 1000 % 1000)).padStart(3, '0')}` : '--:--.---'
export class Hud {
  constructor(root, race, { units = 'km/h' } = {}) {
    this.race = race; this.units = units; const h = this.root = el('div', 'hud'), solo = race.cars.length < 2, free = race.mode === 'free', open = race.mode === 'opening'; h.innerHTML = `<div class="shade"></div><div class="pos"></div><div class="laps"><i></i><b></b></div><canvas class="map"></canvas><div class="dial"><canvas></canvas><div class="kph">0</div><div class="unit">${units}</div><div class="gear"></div></div><div class="skill"><b></b><em></em><span></span></div><div class="tags"></div><div class="chips" hidden><i></i><b></b></div>`
    root.append(h); this.fade = el('div', 'fade'); root.append(this.fade); const $ = s => h.querySelector(s); this.lap = $('.laps b'); this.time = $('.laps i'); this.pos = $('.pos'); this.mapc = $('.map'); this.dialc = $('.dial canvas'); this.kph = $('.kph'); this.gear = $('.gear'); this.ui = root; this.sk = $('.skill'); this.label = ''; this.till = 0
    if (free || open) $('.laps').hidden = true; if (open) this.mapc.hidden = true; if (free || (solo && race.mode !== 'drift')) this.pos.hidden = true
    this.tags = race.cars.slice(1).map(c => { const t = el('div', 'tag', `<i></i>${c.name}`); $('.tags').append(t); return { c, t, n: t.firstChild, p: c.place, till: performance.now() + 6500 } }); this.scale = 0; this.mctx = this.mapc.getContext('2d'); this.dctx = this.dialc.getContext('2d')
  }
  // The countdown. Messages wait until it has gone.
  big(text) { this.hot?.remove(); const e = this.hot = el('div', 'big', text); this.root.append(e); this.busy = performance.now() + 900; setTimeout(() => e.remove(), 900) }
  // Messages share one place, so they take turns; what no longer matters by its turn is dropped.
  note(text) { const now = performance.now(); (this.queue ||= []).push([text, now + 7000]); if (this.queue.length > 3) this.queue.shift() }
  next(now) { if (!this.queue?.length || now < (this.busy || 0)) return; const [text, till] = this.queue.shift(); if (now > till) return this.next(now); const e = this.said = el('div', 'note', text); this.root.append(e); this.busy = now + 1900; setTimeout(() => { e.remove(); if (this.said === e) this.said = null }, 1850) }
  chip(n) { const e = this.root.querySelector('.chips'); e.hidden = false; e.lastChild.textContent = `${n}/12`; e.classList.remove('hit'); void e.offsetWidth; e.classList.add('hit') }
  skill(label) { this.label = label; this.till = performance.now() + 1300 } lost() { this.sk.classList.add('lost'); this.lostAt = performance.now() }
  size() { const r = Math.min(2, devicePixelRatio); for (const c of [this.mapc, this.dialc]) { const w = Math.round(c.clientWidth * r), h = Math.round(c.clientHeight * r); if (c.width !== w || c.height !== h) { c.width = w; c.height = h } }
    // Everything a rival's name must keep clear of.
    this.keep = [...this.ui.querySelectorAll('.pos, .laps, .map, .dial, .touch button, .pausebtn')].map(e => e.getBoundingClientRect()).filter(b => b.width); for (const q of this.tags) { q.w = q.t.offsetWidth || q.w || 60; q.h = q.t.offsetHeight || q.h || 20 } }
  update(camera, V) {
    const R = this.race, m = R.me, d = m.d, now = performance.now(), set = (e, v) => { if (e._v !== v) { e._v = v; e.textContent = v } }; if (this.scale++ % 30 === 0) this.size()
    const laps = R.laps; if (this.lap._v !== m.lap) { this.lap._v = m.lap; this.lap.innerHTML = R.mode === 'elimination' ? 'Elimination' : `Lap ${Math.min(m.lap + 1, laps)} of ${laps}` } set(this.time, clock(m.done || Math.max(.001, R.clock))); if (m.best && m.best !== this.best) { if (this.best || m.lap < laps) this.note(`Best lap ${clock(m.best)}`); this.best = m.best }
    const p = R.mode === 'drift' ? `Score|${R.score.toLocaleString('en')}|` : R.mode === 'knockdown' ? `Takedowns|${R.knocked}|/3` : `|${m.place}|/${R.cars.filter(c => !c.out).length}`; if (this.pos._v !== p) { this.pos._v = p; const [a, b, c] = p.split('|'); this.pos.innerHTML = `${a ? `<span>${a}</span>` : ''}<b>${b}</b><small>${c}</small>`; this.pos.classList.toggle('count', a === 'Score'); this.pos.classList.toggle('two', !!a) }
    set(this.kph, String(Math.round(Math.abs(m.wreck ? m.wreck.speed || 0 : d.speed) * (this.units === 'mph' ? 2.237 : 3.6)))); const show = R.chain > 60 || now < this.till || now - (this.lostAt || -9e9) < 700; this.sk.style.opacity = show ? 1 : 0; if (show) { if (now - (this.lostAt || -9e9) > 700) this.sk.classList.remove('lost'); set(this.sk.children[0], Math.round(R.chain).toLocaleString('en')); set(this.sk.children[1], R.multi > 1 ? '×' + R.multi.toFixed(1) : ''); set(this.sk.children[2], now < this.till ? this.label : d.drift && R.chain > 60 ? 'Drift' : '') }
    for (const q of this.tags) if (q.p !== q.c.place) { q.p = q.c.place; if (Math.abs(q.p - m.place) < 2) q.till = now + 2600 }
    this.next(now); const near = this.tags.map(q => [Math.hypot(q.c.d.x - d.x, q.c.d.z - d.z), q]).sort((a, b) => a[0] - b[0]), placed = [...this.keep]; for (const e of [this.said, this.hot?.isConnected && this.hot, show && this.sk]) if (e) placed.push(e.getBoundingClientRect())
    for (const [, q] of near) {
      const { c, t, n, till } = q; V.set(c.d.x, c.d.y + 1.38, c.d.z); const l = V.distanceTo(camera.position); V.project(camera); const k = Math.max(.72, 1.1 - l / 160), x = (V.x + 1) / 2 * innerWidth, y = (1 - V.y) / 2 * innerHeight, w = q.w * k / 2 + 12, b = { left: x - w, right: x + w, top: y - q.h * k - 12, bottom: y + 4 }
      const on = !c.out && V.z < 1 && l < 110 && now < till + 300 && b.left > 0 && b.right < innerWidth && !placed.some(a => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top); if (on) placed.push(b)
      t.style.visibility = on ? 'visible' : 'hidden'; if (on) { set(n, String(c.place)); t.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%) scale(${k})`; t.style.opacity = now > till ? 0 : Math.min(1, (110 - l) / 30) }
    }
    this.map(d); this.dial(d)
  }
  // A thin round map: the whole circuit, north up, with the rivals and the player on it.
  map(d) {
    const g = this.mctx, W = this.mapc.width, t = this.race.track, q = W / this.mapc.clientWidth, R = W / 2 - q; if (!W) return; if (this.mapW !== W) {
      this.mapW = W; let a = 1e9, b = -1e9, c = 1e9, e = -1e9; for (let i = 0; i < t.count; i++) { a = Math.min(a, t.x[i]); b = Math.max(b, t.x[i]); c = Math.min(c, t.z[i]); e = Math.max(e, t.z[i]) } let far = 1; for (let i = 0; i < t.count; i++) far = Math.max(far, Math.hypot(t.x[i] - (a + b) / 2, t.z[i] - (c + e) / 2)); const k = R * .8 / far, P = this.road = new Path2D(), T = this.ticks = new Path2D(); this.at = (x, z) => [W / 2 + (x - (a + b) / 2) * k, W / 2 + (z - (c + e) / 2) * k]; for (let i = 0; i < t.count; i += 4) P.lineTo(...this.at(t.x[i], t.z[i])); P.closePath(); for (let i = 0; i < 12; i++) { const s = Math.sin(i * Math.PI / 6), o = Math.cos(i * Math.PI / 6); T.moveTo(W / 2 + s * R, W / 2 + o * R); T.lineTo(W / 2 + s * R * .93, W / 2 + o * R * .93) }
    } g.clearRect(0, 0, W, W); g.beginPath(); g.arc(W / 2, W / 2, R, 0, 7); g.fillStyle = 'rgba(29,13,36,.42)'; g.fill(); g.lineWidth = q; g.strokeStyle = 'rgba(176,210,255,.5)'; g.stroke(); g.strokeStyle = 'rgba(176,210,255,.6)'; g.stroke(this.ticks); g.lineJoin = 'round'; g.strokeStyle = '#e3efff'; g.lineWidth = q * 2; g.stroke(this.road)
    const dot = (x, z, r, c, l) => { g.beginPath(); g.arc(...this.at(x, z), W * r, 0, 7); g.fillStyle = c; g.fill(); if (l) { g.strokeStyle = 'rgba(29,13,36,.9)'; g.lineWidth = q * 1.5; g.stroke() } }; for (const c of this.race.cars) if (!c.player && !c.out) dot(c.d.x, c.d.z, .024, '#e3efff'); dot(d.x, d.z, .036, '#ff9147', 1)
  }
  // Engine speed in 45 fine marks around the ring, clockwise from the bottom; the inner line is nitro.
  dial(d) {
    const g = this.dctx, W = this.dialc.width, C = W / 2, q = W / this.dialc.clientWidth, v = Math.min(1, Math.max(0, d.rpm)), at = (a, r) => { const t = a * Math.PI / 180; return [C - Math.sin(t) * r * C, C + Math.cos(t) * r * C] }, arc = (r, a, b, c, w) => { g.beginPath(); g.arc(C, C, r * C, (a + 90) * Math.PI / 180, (b + 90) * Math.PI / 180); g.strokeStyle = c; g.lineWidth = w * q; g.stroke() }; if (!W) return; g.clearRect(0, 0, W, W)
    g.beginPath(); g.arc(C, C, C * .976, 0, 7); g.fillStyle = 'rgba(29,13,36,.38)'; g.fill(); g.strokeStyle = 'rgba(176,210,255,.38)'; g.lineWidth = q; g.stroke()
    for (let i = 0; i < 45; i++) { const a = 40 + i * 280 / 44, on = i / 44 <= v, end = i > 37; g.beginPath(); g.moveTo(...at(a, .906)); g.lineTo(...at(a, on ? .736 : .8)); g.strokeStyle = end ? '#ff9147' : on ? '#8fc4ff' : 'rgba(176,210,255,.5)'; g.lineWidth = (on ? 2.4 : 1) * q * Math.max(.75, W / q / 250); g.stroke() }
    g.beginPath(); g.arc(...at(40 + v * 280, .976), W * .02, 0, 7); g.fillStyle = '#ff9147'; g.fill(); arc(.646, 40, 320, 'rgba(176,210,255,.3)', 1); if (d.nitro > .01) arc(.646, 40, 40 + 280 * d.nitro, '#ff9147', d.boost ? 4 : 2.5)
    const n = Math.round(d.nitro * 50) * 2, k = d.speed < -1 ? 'R' : String(d.gear); if (this.gear._v !== k) { this.gear._v = k; this.gear.textContent = k } if (this.pad ||= this.ui.querySelector('.touch .nitro1')) if (this.n0 !== n) { this.n0 = n; this.pad.style.setProperty('--n', n + '%') }
  }
}
