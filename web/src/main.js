import './ui.css'
import './native.js'
import { save, isOpen, TEST, dailyTrack } from './save.js'
import { circuits, nice } from './data.js'
import { CONDITIONS } from './conditions.js'
import { Sound } from './audio.js'

const q = new URLSearchParams(location.search), ui = document.getElementById('ui')
const fresh = !save.opened && !['track', 'race', 'car', 's', 'menu'].some(k => q.has(k))
const open = fresh || q.get('race') === 'opening'
if (open) { q.set('race', 'opening'); q.set('track', 1) }
const id = +(q.get('track') || 0)
const allowed = open || TEST || isOpen(id) || (q.has('daily') && id === dailyTrack() && q.get('race') === 'drift')
const racing = allowed && ['track', 'race', 'car', 's'].some(k => q.has(k))
const sound = new Sound({ engine: save.engine, effects: save.effects, music: save.music })
const load = document.createElement('div')
load.className = 'load'
ui.append(load)
const poster = document.getElementById('poster')
load.append(poster)
window.booted?.()

async function drive() {
  const title = open ? '<div class="logo">Afterlight</div>' : `<h2 class="title">${nice(circuits[id].name)}</h2><div>${CONDITIONS[id].label}</div>`
  load.insertAdjacentHTML('beforeend', `<div class="line"><i class="sun"></i></div><div class="shelf">${title}<span role="status">Loading ${nice(circuits[id].name)}…</span></div>`)
  const bar = load.querySelector('.sun'), status = load.querySelector('[role=status]')
  let shown = 0
  const step = v => { shown = Math.max(shown, v); bar.style.setProperty('--v', shown) }
  const { play } = await import('./game.js')
  await play({
    q, ui, sound, id,
    loading: p => step(p.done / Math.max(p.total, 60) * .9),
    drawing() { step(.95); status.textContent = 'Starting engines…' }
  })
  step(1)
}

async function home() {
  // The menu works while the GPU starts up. Keep only the latest garage selection.
  const { Menu } = await import('./menu.js')
  load.classList.add('backdrop')
  const menu = new Menu(ui, { sound, swap: (id, paint) => { menu.preview = [id, paint] } })
  menu.view = name => { menu.room = name }
  performance.mark('afterlight-menu')
  const { showroom } = await import('./show.js')
  await showroom({ menu })
}

try {
  await (racing ? drive() : home())
  performance.mark('afterlight-ready')
  load.classList.add('done')
  setTimeout(() => load.remove(), 700)
} catch (e) {
  console.error(e)
  load.classList.remove('backdrop')
  load.innerHTML = '<div class="line"></div><div class="shelf"><h2 class="title">The game could not load</h2><div>Check your connection, then try again.</div><button class="go">Try again</button></div>'
  load.querySelector('button').onclick = () => location.reload()
}
