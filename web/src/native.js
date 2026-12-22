// The iPhone and Android apps run this same game in a full-screen web view. These hooks join it to the phone.
const ios = globalThis.webkit?.messageHandlers?.afterlight, android = globalThis.AfterlightNative
export const inApp = !!(ios || android)
let last = 0
// Strength 0..1: a tap for a scrape, a thud for a crash.
export function haptic(v = .5) { const now = performance.now(); if (now - last < 90) return; last = now; ios ? ios.postMessage({ haptic: v }) : android?.haptic?.(v) }
export function link(url) { ios ? ios.postMessage({ open: url }) : android ? android.open(url) : open(url, '_blank', 'noopener') }
// The Android back button: leaves a menu, pauses a race, and reports false on the home screen so the app can close.
globalThis.afterlightBack = () => { const b = document.querySelector('#ui button.back'); if (b) { b.click(); return true } const p = document.querySelector('.pausebtn'); if (p) { p.click(); return true } return false }
