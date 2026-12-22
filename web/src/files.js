// Low-priority requests for an Events selection. Reuse the normal browser cache.
import { address } from './gfx/assets.js'
let files
export async function warmTrack(id, signal) {
  const options = { priority: 'low', signal }
  files ??= await (await fetch(new URL('art/files.json', document.baseURI), options)).json()
  for (const path of files[id] || []) {
    if (document.hidden) return
    if (path.startsWith('wide/')) continue
    const response = await fetch(address(path), options)
    if (response.ok) await response.arrayBuffer()
  }
}
