// Pack sources/ into public/art: node tools/pack.mjs [trees|textures|facades|skies|cars|props ...]
import sharp from 'sharp'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
sharp.cache(false)
const S = 'sources', O = 'public/art', args = process.argv.slice(2), only = k => !args.length || args.includes(k) // cars may be followed by one body name
const mk = d => fs.mkdirSync(`${O}/${d}`, { recursive: true })
const raw = (f, n, c = 3) => sharp(f, { limitInputPixels: false }).resize(n, n, { kernel: 'lanczos3', fit: 'fill' }).toColourspace('srgb').removeAlpha().raw().toBuffer().then(b => b.length === n * n * c ? b : (() => { const k = b.length / (n * n), o = Buffer.alloc(n * n * 3); for (let i = 0; i < n * n; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = b[i * k + (k < 3 ? 0 : j)]; return o })())
// Colour in one image; normal X, normal Y and roughness share the second.
async function material(dir, color, normal, rough, out, n, extra = {}) {
  await sharp(color, { limitInputPixels: false }).resize(n, n, { fit: 'fill' }).removeAlpha().webp({ quality: 84, effort: 5 }).toFile(`${O}/${dir}/${out}-c.webp`)
  const N = await raw(normal, n), R = await raw(rough, n), P = Buffer.alloc(n * n * 3)
  for (let i = 0; i < n * n; i++) { P[i * 3] = N[i * 3]; P[i * 3 + 1] = N[i * 3 + 1]; P[i * 3 + 2] = R[i * 3] }
  await sharp(P, { raw: { width: n, height: n, channels: 3 } }).webp({ quality: 90, smartSubsample: true, effort: 5 }).toFile(`${O}/${dir}/${out}-n.webp`)
  if (extra.emission && fs.existsSync(extra.emission)) await sharp(extra.emission).resize(n / 2, n / 2, { fit: 'fill' }).webp({ quality: 80 }).toFile(`${O}/${dir}/${out}-e.webp`)
}
if (only('textures')) {
  mk('ground')
  const big = new Set(['asphalt_track', 'clean_asphalt', 'asphalt_04', 'asphalt_02'])
  await Promise.all(fs.readdirSync(`${S}/textures`).map(t => { const d = `${S}/textures/${t}`; return material('ground', `${d}/diff.jpg`, `${d}/nor.jpg`, `${d}/rough.jpg`, t, big.has(t) ? 2048 : 1024) }))
}
if (only('facades')) {
  mk('facades')
  for (const f of new Set(fs.readdirSync(`${S}/facades`).filter(f => f.endsWith('_Color.jpg')).map(f => f.split('_')[0]))) {
    const p = `${S}/facades/${f}_2K-JPG_`; await material('facades', `${p}Color.jpg`, `${p}NormalGL.jpg`, `${p}Roughness.jpg`, f, 1024, { emission: `${p}Emission.jpg` })
  }
}
// ---- trees ------------------------------------------------------------------
function npz(file) {
  const b = fs.readFileSync(file), out = {}; let p = 0
  while (b.readUInt32LE(p) === 0x04034b50) {
    let size = b.readUInt32LE(p + 18); const nl = b.readUInt16LE(p + 26), xl = b.readUInt16LE(p + 28), name = b.toString('utf8', p + 30, p + 30 + nl)
    if (size === 0xffffffff) size = Number(b.readBigUInt64LE(p + 30 + nl + 4 + 8))
    const s = p + 30 + nl + xl, hl = b.readUInt16LE(s + 8), h = b.toString('latin1', s + 10, s + 10 + hl), type = /'descr': '([^']+)'/.exec(h)[1], d = b.subarray(s + 10 + hl, s + size), c = Uint8Array.from(d).buffer
    out[name.replace('.npy', '')] = type === '<f4' ? new Float32Array(c) : type === '<u4' ? new Uint32Array(c) : new Uint8Array(c); p = s + size
  }
  return out
}
// Bleed leaf colour outward so mipmaps never pull in black edges.
async function bleed(file, out, n, quality = 86) {
  const m = sharp(file), { width: w, height: h } = await m.metadata(), b = await m.ensureAlpha().raw().toBuffer(), N = w * h, col = new Float32Array(N * 3), wt = new Float32Array(N)
  let levels = [[w, h, col, wt]]
  for (let i = 0; i < N; i++) { const a = b[i * 4 + 3] / 255, k = a > .5 ? 1 : 0; wt[i] = k; for (let j = 0; j < 3; j++) col[i * 3 + j] = b[i * 4 + j] * k }
  while (levels.at(-1)[0] > 1 && levels.at(-1)[1] > 1) {
    const [W, H, C, T] = levels.at(-1), ww = W >> 1, hh = H >> 1, c = new Float32Array(ww * hh * 3), t = new Float32Array(ww * hh)
    for (let y = 0; y < hh; y++) for (let x = 0; x < ww; x++) { const o = y * ww + x; for (const q of [y * 2 * W + x * 2, y * 2 * W + x * 2 + 1, (y * 2 + 1) * W + x * 2, (y * 2 + 1) * W + x * 2 + 1]) { t[o] += T[q]; for (let j = 0; j < 3; j++) c[o * 3 + j] += C[q * 3 + j] } }
    levels.push([ww, hh, c, t])
  }
  const o = Buffer.alloc(N * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; let l = 0; while (l < levels.length - 1 && !levels[l][3][(y >> l) * levels[l][0] + (x >> l)]) l++
    const [W, , C, T] = levels[l], q = (y >> l) * W + (x >> l), t = T[q] || 1; for (let j = 0; j < 3; j++) o[i * 4 + j] = C[q * 3 + j] / t; o[i * 4 + 3] = b[i * 4 + 3]
  }
  await sharp(o, { raw: { width: w, height: h, channels: 4 } }).webp({ quality, alphaQuality: 90, exact: true, effort: 5 }).toFile(out)
}
if (only('trees')) {
  mk('trees'); const meta = {}
  const bark = { firA: 'fir_tree_01/textures/fir_tree_01_trunk_a', firB: 'fir_tree_01/textures/fir_tree_01_trunk_b', pineA: 'pine_tree_01/textures/pine_tree_01_trunk_a', broad: 'tree_small_02/textures/tree_small_02', oakA: 'island_tree_02/textures/island_tree_02', oakB: 'island_tree_03/textures/island_tree_03', plane: 'jacaranda_tree/textures/jacaranda_tree_trunk', bushA: 'searsia_lucida/textures/searsia_lucida', bushB: 'searsia_lucida/textures/searsia_lucida' }
  for (const f of fs.readdirSync(`${S}/trees`).filter(f => f.endsWith('.npz'))) {
    const n = f.slice(0, -4), d = npz(`${S}/trees/${f}`), size = d.size[0]
    await bleed(`${S}/trees/${n}-atlas.png`, `${O}/trees/${n}-leaf.webp`); await bleed(`${S}/trees/${n}-far.png`, `${O}/trees/${n}-far.webp`)
    const dir = path.dirname(`${S}/models/${bark[n]}`), base = path.basename(bark[n]), img = fs.readdirSync(dir).find(x => new RegExp(`^${base}_diff_\\dk\\.(png|jpg)$`).test(x))
    await sharp(`${dir}/${img}`).resize(512, 512, { fit: 'fill' }).removeAlpha().webp({ quality: 82 }).toFile(`${O}/trees/${n}-bark.webp`)
    const cards = d.pos.length / 3, wood = d.wpos.length / 3, chunks = [], at = {}; let off = 0
    const put = (k, a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4; at[k] = [off, a.length]; chunks.push(b, Buffer.alloc(pad)); off += b.length + pad }
    const q16 = (a, s) => Int16Array.from(a, v => Math.max(-32767, Math.min(32767, Math.round(v / s * 32767)))), q8 = a => Int8Array.from(a, v => Math.round(v * 127)), u8 = a => Uint8Array.from(a, v => Math.round(Math.max(0, Math.min(1, v)) * 255)), scale = size * 1.2
    put('pos', q16(d.pos, scale)); put('nor', q8(d.nor)); put('uv', Uint16Array.from(d.uv, v => Math.round(Math.max(0, Math.min(1, v)) * 65535))); put('ao', u8(d.ao)); put('sway', u8(d.sway)); put('idx', d.idx)
    put('wpos', q16(d.wpos, scale)); put('wnor', q8(d.wnor)); put('wuv', d.wuv); put('wao', u8(d.wao))
    fs.writeFileSync(`${O}/trees/${n}.bin`, Buffer.concat(chunks)); meta[n] = { scale, size, height: d.height[0], cards, wood, at }; console.log(n, cards / 4, wood / 3, off)
  }
  fs.writeFileSync(`${O}/trees/trees.json`, JSON.stringify(meta))
}
// ---- skies ------------------------------------------------------------------
function hdr(file) {
  const b = fs.readFileSync(file); let p = 0, line = () => { const e = b.indexOf(10, p), s = b.toString('latin1', p, e); p = e + 1; return s }, l
  while ((l = line()) !== ''); const [, h, , w] = line().split(' ').map(Number), o = new Float32Array(w * h * 3), row = new Uint8Array(w * 4)
  for (let y = 0; y < h; y++) {
    if (b[p] !== 2 || b[p + 1] !== 2) throw new Error('flat rgbe'); p += 4
    for (let c = 0; c < 4; c++) for (let x = 0; x < w;) { let n = b[p++]; if (n > 128) { n -= 128; const v = b[p++]; while (n--) row[x++ * 4 + c] = v } else while (n--) row[x++ * 4 + c] = b[p++] }
    for (let x = 0; x < w; x++) { const e = row[x * 4 + 3], f = e ? 2 ** (e - 136) : 0, i = (y * w + x) * 3; o[i] = row[x * 4] * f; o[i + 1] = row[x * 4 + 1] * f; o[i + 2] = row[x * 4 + 2] * f }
  }
  return [w, h, o]
}
if (only('skies')) {
  mk('skies'); const meta = {}
  for (const f of fs.readdirSync(`${S}/hdri`).filter(f => f.endsWith('.hdr'))) {
    const n = f.replace(/(_puresky)?\.hdr/, ''), [w, h, a] = hdr(`${S}/hdri/${f}`), lum = i => a[i * 3] * .2126 + a[i * 3 + 1] * .7152 + a[i * 3 + 2] * .0722, half = n.startsWith('studio') ? h : h / 2
    let best = 0, at = 0; for (let i = 0; i < w * half; i++) if (lum(i) > best) { best = lum(i); at = i }
    // Energy above the clamp belongs to the sun and is handed to the directional light.
    const vals = []; for (let i = 0; i < w * half; i += 37) vals.push(lum(i)); vals.sort((x, y) => x - y); const med = vals[vals.length >> 1], clamp = Math.max(med * 14, vals[Math.floor(vals.length * .985)]), sun = [0, 0, 0]; let sx = 0, sy = 0, sz = 0
    for (let y = 0; y < half; y++) { const th = (y + .5) / h * Math.PI, om = Math.sin(th) * (Math.PI / h) * (2 * Math.PI / w); for (let x = 0; x < w; x++) { const i = y * w + x, L = lum(i); if (L > clamp) { const k = 1 - clamp / L, ph = (x + .5) / w * 2 * Math.PI; for (let j = 0; j < 3; j++) sun[j] += a[i * 3 + j] * k * om; const e = L * k * om; sx += e * -Math.sin(th) * Math.cos(ph); sy += e * Math.cos(th); sz += e * -Math.sin(th) * Math.sin(ph); for (let j = 0; j < 3; j++) a[i * 3 + j] *= clamp / L } } }
    const m = Math.hypot(sx, sy, sz) || 1, top = clamp, W = 4096, H = Math.round(half / h * 2048 * 1.04 / 4) * 4, P = Buffer.alloc(w * Math.min(h, Math.round(h * H / 2048)) * 3)
    for (let i = 0; i < P.length; i++) P[i] = Math.round(255 * Math.min(1, a[i] / top) ** (1 / 2.6) + (Math.random() - .5) * .8)
    await sharp(P, { raw: { width: w, height: P.length / 3 / w, channels: 3 } }).resize(W, H, { fit: 'fill' }).webp({ quality: 92, smartSubsample: true, effort: 5 }).toFile(`${O}/skies/${n}.webp`)
    // 256x128 linear light for reflections and ambient.
    const ew = 256, eh = 128, E = new Float32Array(ew * eh * 3), k = w / ew
    for (let y = 0; y < eh; y++) for (let x = 0; x < ew; x++) { const s = [0, 0, 0]; for (let v = 0; v < k; v++) for (let u = 0; u < k; u++) { const i = ((y * k + v) * w + x * k + u) * 3; s[0] += a[i]; s[1] += a[i + 1]; s[2] += a[i + 2] } for (let j = 0; j < 3; j++) E[(y * ew + x) * 3 + j] = s[j] / k / k }
    fs.writeFileSync(`${O}/skies/${n}.env`, Buffer.from(E.buffer)); meta[n] = { top, median: med, sun, dir: [sx / m, sy / m, sz / m], h: H / 2048 }; console.log(n, meta[n], best)
  }
  fs.writeFileSync(`${O}/skies/skies.json`, JSON.stringify(meta))
}
const gp = 'node_modules/.bin/gltfpack'
const free = f => /^(type4|dusk|aurora|speedster|spectre)/.test(f) ? 'cars' : 'licensed'
if (only('cars')) { mk('licensed'); mk('cars'); const pick = args[1]; for (const f of fs.readdirSync(`${S}/cars`).filter(f => f.endsWith('.glb') && (!pick || f.startsWith(pick)))) { execFileSync(gp, ['-i', `${S}/cars/${f}`, '-o', `${O}/${free(f)}/${f}`, '-cc', '-kn', '-km', '-vp', '16', '-vn', '14', '-vtf']); console.log(f, fs.statSync(`${O}/${free(f)}/${f}`).size) } }
if (only('props')) { mk('props'); for (const f of fs.readdirSync(`${S}/props`).filter(f => f.endsWith('.glb') && !f.startsWith('_'))) { const t = `${S}/props/_${f}`; execFileSync('node_modules/.bin/gltf-transform', ['optimize', `${S}/props/${f}`, `${O}/props/${f}`, '--texture-compress', 'webp', '--texture-size', '1024', '--compress', 'meshopt', '--simplify', 'false', '--flatten', 'true', '--join', 'true', '--palette', 'false']); console.log(f, fs.statSync(`${O}/props/${f}`).size) } }
// ---- eroded mountain ranges --------------------------------------------------
if (only('ranges')) {
  // Row deltas split into low and high bytes gzip far better than raw heights.
  mk('ranges'); const zlib = await import('node:zlib'), N = 1024; for (const f of fs.readdirSync(`${S}/ranges`).filter(f => f.endsWith('.raw'))) { const b = fs.readFileSync(`${S}/ranges/${f}`), h = new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + N * N * 2)), o = Buffer.alloc(N * N * 3); for (let i = 0; i < N * N; i++) { const v = (((h[i] >> 3) - (i % N ? h[i - 1] >> 3 : 0)) & 65535); o[i] = v & 255; o[i + N * N] = v >> 8; o[i + 2 * N * N] = b[2 * N * N + i] & 0xf0 } const z = zlib.gzipSync(o, { level: 9 }); fs.writeFileSync(`${O}/ranges/${f.replace('.raw', '.bin')}`, z); console.log(f, z.length) }
}
