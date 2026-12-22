// What a track needs that the showroom has not already loaded; written by tools/weigh.mjs.
import { tier } from './gfx/tier.js'
export async function filesFor(id) { try { const m = await (await fetch(new URL('art/files.json', document.baseURI))).json(); return (m[id] || []).map(f => new URL('art/' + (tier.small && /\.webp$/.test(f) ? 'small/' : '') + f, document.baseURI).href) } catch { return [] } }
