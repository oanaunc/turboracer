import './ui.css'
import './native.js'
import { save, isOpen, TEST, dailyTrack } from './save.js'
import { circuits, nice } from './data.js'
import { CONDITIONS } from './conditions.js'
import { Sound } from './audio.js'
// Two light entry points: the showroom loads one car; a track is fetched only when it is about to be driven.
const q = new URLSearchParams(location.search), ui = document.getElementById('ui'), id = +(q.get('track') || 0), allowed = TEST || isOpen(id) || (q.has('daily') && id === dailyTrack() && q.get('race') === 'drift'), racing = allowed && ['track', 'race', 'car', 's'].some(k => q.has(k)), sound = new Sound({ engine: save.engine, effects: save.effects, music: save.music })
const load = document.createElement('div'); load.className = 'load'; const under = '<div class="line"><i class="sun"></i></div>'; load.innerHTML = racing ? `${under}<div class="shelf"><h2 class="title">${nice(circuits[id].name)}</h2><div>${CONDITIONS[id].label}</div></div>` : `${under}<div class="shelf"><div class="logo">Afterlight<small>Racing Festival</small></div></div>`; if (racing) load.style.backgroundImage = `url(${new URL(`art/wide/${id}.webp`, document.baseURI).href}), url(${new URL(`art/shots/${id}.webp`, document.baseURI).href})`; ui.append(load); window.booted?.()
const bar = load.querySelector('.sun'); let shown = 0; const step = v => { shown = Math.max(shown, v); bar.style.setProperty('--v', shown) }
try { const { progress } = await import('./gfx/assets.js'); progress.on = p => step(p.done / Math.max(p.total, racing ? 60 : 8) * .9); const run = racing ? (await import('./game.js')).play : (await import('./show.js')).showroom; await run({ q, ui, sound, id }); step(1); load.classList.add('done'); setTimeout(() => load.remove(), 700) } catch (e) { console.error(e); load.innerHTML = '<div class="line"></div><div class="shelf"><h2 class="title">This track could not load</h2><div>Check your connection, then try again.</div><button class="go">Try again</button></div>'; load.querySelector('button').onclick = () => location.reload() }
