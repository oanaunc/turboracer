// What a track needs that the showroom has not already loaded; written by tools/weigh.mjs.
import { address } from './gfx/assets.js'
export async function filesFor(id) { try { const m = await (await fetch(new URL('art/files.json', document.baseURI))).json(); return (m[id] || []).map(f => address(f)) } catch { return [] } }
