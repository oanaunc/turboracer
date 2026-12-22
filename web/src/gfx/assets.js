import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { tier } from './tier.js'
import { wrap } from './wrap.js'
export const base = new URL('art/', document.baseURI).href
const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), images = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
// Phones and tablets fetch half-size pictures: a quarter of the memory, and far less to download.
const pic = path => base + (tier.small ? 'small/' : '') + path
// A computer seeing a picture for the first time also starts on the half-size copy, and gets the full one while driving.
const HAVE = 'afterlight.sharp', store = globalThis.localStorage, have = new Set((() => { try { return JSON.parse(store.getItem(HAVE)) || [] } catch { return [] } })()), later = []; let sharpening = false
const keep = () => { try { store.setItem(HAVE, JSON.stringify([...have])) } catch {} }
export async function sharpen() {
  if (sharpening) return; sharpening = true; await new Promise(r => setTimeout(r, 1500)); let n = 0
  while (later.length) { const [t, path] = later.shift(); try { const full = await images.loadAsync(base + path), old = t.image; t.dispose(); t.image = full; t.needsUpdate = true; old.close?.(); have.add(path); if (++n % 8 === 0) keep(); await new Promise(r => setTimeout(r, 60)) } catch {} }
  if (n) keep()
  sharpening = false
}
const cache = new Map(); export const progress = { done: 0, total: 0, on: null }
function track(p) { progress.total++; return p.finally(() => { progress.done++; progress.on?.(progress) }) }
export function once(key, make) { if (!cache.has(key)) cache.set(key, track(make())); return cache.get(key) }
export let anisotropy = 8; export function setAnisotropy(v) { anisotropy = v }
export function texture(path, { srgb = false, repeat = true, mip = true } = {}) {
  return once('t' + path, async () => {
    const light = !tier.small && !have.has(path) && /^(ground|facades|trees|garage)\//.test(path), t = new THREE.Texture(await images.loadAsync(light ? base + 'small/' + path : pic(path))); if (light) later.push([t, path]); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
    t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = anisotropy; t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.needsUpdate = true; return t
  })
}
export async function material(dir, name) { const [c, n] = await Promise.all([texture(`${dir}/${name}-c.webp`, { srgb: true }), texture(`${dir}/${name}-n.webp`)]); return { c, n } }
const STREET = /(hydrant|cabinet|lampA|lampB|barrier|coveredcar)\.glb$/ // passed at speed: half-size pictures are plenty
// Where a file is really fetched from on this device, for loading ahead.
export const address = path => /\.webp$/.test(path) ? (/^(shots|wide|story|cars|skies)\//.test(path) || tier.small || have.has(path) ? pic(path) : base + 'small/' + path) : base + (/^props\//.test(path) && (tier.small || STREET.test(path)) ? 'small/' : '') + (tier.small ? path.replace(/^(ranges\/\w+)\.bin$/, '$1-half.bin') : path)
const WRAPPED = !!import.meta.env?.VITE_WRAPPED, PACKED = !!import.meta.env?.VITE_PACK_CARS
export const model = path => once('m' + path, async () => {
  if (/^props\//.test(path) && (tier.small || STREET.test(path))) path = 'small/' + path
  const licensed = WRAPPED && /^licensed\/(.+)\.glb$/.exec(path)
  if (!licensed && !(PACKED && path.startsWith('cars/'))) return gltf.loadAsync(base + path)
  const file = licensed ? `cars/${licensed[1]}.bin` : path
  const r = await fetch(base + file + (PACKED ? '.pack.bin' : ''))
  if (!r.ok) throw new Error('missing model ' + path)
  const bytes = await r.arrayBuffer()
  const model = licensed ? wrap(new Uint8Array(bytes), licensed[1]).buffer : bytes
  return gltf.parseAsync(PACKED ? await unzip(model) : model, base)
})
export const json = path => once('j' + path, () => fetch(base + path).then(r => r.json()))
export const binary = path => once('b' + path, () => fetch(base + path).then(r => r.arrayBuffer()).then(unzip))
export async function unzip(b) { const z = new Uint8Array(b, 0, 2); return z[0] === 31 && z[1] === 139 ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b }
