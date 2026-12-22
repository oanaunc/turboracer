// Licensed models may not be offered as plain files, so public builds carry them scrambled. The same call scrambles and restores.
export function wrap(bytes, name) {
  let a = 0x9e3779b9; for (const c of 'afterlight/' + name) a = Math.imul(a ^ c.charCodeAt(0), 0x5bd1e995) ^ (a >>> 13); a = a >>> 0 || 1
  const out = new Uint8Array(bytes.length); for (let i = 0, w = 0; i < bytes.length; i++) { if (!(i & 3)) { a ^= a << 13; a ^= a >>> 17; a ^= a << 5; w = Math.imul(a, 0x2545f491) } out[i] = bytes[i] ^ (w >>> ((i & 3) * 8)) } return out
}
