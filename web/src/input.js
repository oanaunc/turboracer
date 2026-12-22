// Keyboard, gamepad and touch folded into one state.
const keys = {}, hold = {}; export const on = {}
const once = { KeyR: 'reset', KeyC: 'camera', Escape: 'pause', KeyP: 'pause' }
addEventListener('keydown', e => { if (/INPUT|SELECT/.test(e.target.tagName)) return; if (!keys[e.code] && once[e.code]) on[once[e.code]]?.(); keys[e.code] = 1; if (/^(Arrow|Space)/.test(e.code)) e.preventDefault() }); addEventListener('keyup', e => { keys[e.code] = 0 }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0 })
let pad = {}; const clamp = v => Math.max(-1, Math.min(1, v))
export function read() {
  const g = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected), b = i => g?.buttons[i]?.value || 0, ax = g ? (Math.abs(g.axes[0]) > .1 ? g.axes[0] : 0) : 0; if (g) { const now = { reset: b(3), camera: b(5), pause: b(9) }; for (const k in now) if (now[k] && !pad[k]) on[k]?.(); pad = now }
  return { steer: clamp((keys.ArrowRight || keys.KeyD || hold.right || 0) - (keys.ArrowLeft || keys.KeyA || hold.left || 0) + Math.sign(ax) * Math.abs(ax) ** 1.4 + b(15) - b(14)), gas: Math.max(keys.ArrowUp || keys.KeyW ? 1 : 0, hold.gas || 0, b(7)), brake: Math.max(keys.ArrowDown || keys.KeyS ? 1 : 0, hold.brake || 0, b(6)), hand: !!(keys.Space || hold.drift || b(0)), nitro: !!(keys.ShiftLeft || keys.ShiftRight || hold.nitro || b(1)) }
}
export function touchPad(root) {
  const t = document.createElement('div'); t.className = 'touch'; const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`
  // Name, icon, label, side, distance from the side, distance from the bottom, size.
  for (const [k, d, name, side, x, y, s] of [['left', 'M15 5 7 12l8 7', 'Steer left', 'left', 0, 20, 80], ['right', 'M9 5l8 7-8 7', 'Steer right', 'left', 96, 20, 80], ['gas', 'M12 19V6M6 11l6-6 6 6', 'Gas', 'right', 0, 20, 92], ['brake', 'M12 5v13M6 13l6 6 6-6', 'Brake', 'right', 106, 20, 76], ['drift', 'M4 18c6 0 5-12 12-12M12 3l5 3-3 5', 'Drift', 'right', 88, 110, 64], ['nitro', 'M13 3 6 13h5l-1 8 7-10h-5z', 'Nitro', 'right', 2, 122, 68]]) { const b = document.createElement('button'); b.innerHTML = svg(d); b.className = k === 'nitro' ? 'nitro1' : k; b.style[side] = `calc(var(--in) + var(--b) * ${x} + env(safe-area-inset-${side}, 0px))`; b.style.setProperty('--y', y); b.style.setProperty('--s', s); b.setAttribute('aria-label', name); const set = v => e => { e.preventDefault(); hold[k] = v; b.classList.toggle('on', !!v) }; b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); set(1)(e) }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, set(0)); t.append(b) } root.prepend(t); return t
}
