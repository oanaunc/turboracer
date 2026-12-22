// Quality levels. Desktop GPUs start on high, phones and tablets on low or medium.
const T = {
  low: { name: 'low', small: true, scale: .62, maxPixels: 1.0e6, ao: false, shadow: 1024, cascades: 1, shadowFar: 45, grass: 9000, grassFar: 38, near: 46, trees: .55, blur: 5, bloom: true, terrain: 6, rivals: 5 },
  medium: { name: 'medium', small: true, scale: .72, maxPixels: 1.9e6, ao: true, shadow: 1536, cascades: 2, shadowFar: 110, grass: 26000, grassFar: 60, near: 70, trees: .8, blur: 7, bloom: true, terrain: 5, rivals: 7 },
  high: { name: 'high', scale: .8, maxPixels: 3.8e6, ao: true, shadow: 2048, cascades: 4, shadowFar: 260, grass: 70000, grassFar: 85, near: 120, trees: 1, blur: 11, bloom: true, terrain: 4, rivals: 7 },
  ultra: { name: 'ultra', scale: 1, maxPixels: 6e6, ao: true, shadow: 3072, cascades: 4, shadowFar: 340, grass: 110000, grassFar: 100, near: 170, trees: 1, blur: 15, bloom: true, terrain: 3.5, rivals: 7 }
}
const q = new URLSearchParams(location.search).get('quality'), mobile = /iPhone|iPad|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform))
export const isTouch = mobile || matchMedia('(pointer: coarse)').matches
export const tier = T[q] || T[localStorage.getItem('afterlight.quality')] || (mobile ? T.low : T.high)
// Dev only: try single values, as in ?set=cascades:1,scale:.5
if (import.meta.env?.DEV) for (const p of (new URLSearchParams(location.search).get('set') || '').split(',').filter(Boolean)) { const [k, v] = p.split(':'); tier[k] = v === 'false' ? false : +v }
