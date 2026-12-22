import './ui.css'
import './native.js'
import { save, isOpen, TEST, dailyTrack } from './save.js'
import { circuits } from './data.js'
import { CONDITIONS } from './conditions.js'
import { Sound } from './audio.js'
// Two light entry points: the showroom loads one car; a track is fetched only when it is about to be driven.
const q = new URLSearchParams(location.search), ui = document.getElementById('ui'), id = +(q.get('track') || 0), allowed = TEST || isOpen(id) || (q.has('daily') && id === dailyTrack() && q.get('race') === 'drift'), racing = allowed && ['track', 'race', 'car', 's'].some(k => q.has(k)), sound = new Sound({ engine: save.engine, effects: save.effects, music: save.music })
const load = document.createElement('div'); load.className = 'load'; load.innerHTML = racing ? `<h2>${circuits[id].name}</h2><div>${CONDITIONS[id].label}</div><i></i>` : '<div class="logo">AFTERLIGHT<small>Racing Festival</small></div><i></i>'; if (racing) { load.style.backgroundImage = `linear-gradient(0deg, #06090ee0, #06090e20 60%), url(${new URL(`art/shots/${id}.webp`, document.baseURI).href})` } ui.append(load); window.booted?.()
const bar = load.querySelector('i'); let shown = 0; const step = v => { shown = Math.max(shown, v); bar.style.setProperty('--v', shown * 100 + '%') }
try { const { progress } = await import('./gfx/assets.js'); progress.on = p => step(p.done / Math.max(p.total, racing ? 60 : 8) * .9); const run = racing ? (await import('./game.js')).play : (await import('./show.js')).showroom; await run({ q, ui, sound, id }); step(1); load.classList.add('done'); setTimeout(() => load.remove(), 700) } catch (e) { console.error(e); load.innerHTML = '<h2>This track could not load</h2><div>Check your connection, then try again.</div><div style="margin-top:1em"><button class="go">Try again</button></div>'; load.querySelector('button').onclick = () => location.reload() }
