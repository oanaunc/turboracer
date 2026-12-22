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
  const t = document.createElement('div'); t.className = 'touch'; const u = v => `calc(var(--u) * ${v} + env(safe-area-inset-bottom, 0px))`, L = 'env(safe-area-inset-left, 0px)', Q = 'env(safe-area-inset-right, 0px)'
  for (const [k, text, side, x, y] of [['left', '◀', 'left', 3, 3], ['right', '▶', 'left', 16, 3], ['gas', 'GAS', 'right', 3, 3], ['brake', 'BRAKE', 'right', 19, 3], ['drift', 'DRIFT', 'right', 17, 16], ['nitro', 'NITRO', 'right', 4, 19]]) { const b = document.createElement('button'); b.textContent = text; b.className = k; b.style[side] = `calc(var(--u) * ${x} + ${side === 'left' ? L : Q})`; b.style.bottom = u(y); b.setAttribute('aria-label', k); const set = v => e => { e.preventDefault(); hold[k] = v; b.classList.toggle('on', !!v) }; b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); set(1)(e) }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, set(0)); t.append(b) } root.prepend(t); return t
}
