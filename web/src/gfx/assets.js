import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { tier } from './tier.js'
import { wrap } from './wrap.js'
export const base = new URL('art/', document.baseURI).href
const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), images = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
// Phones and tablets fetch half-size pictures: a quarter of the memory, and far less to download.
const pic = path => base + (tier.small ? 'small/' : '') + path
const cache = new Map(); export const progress = { done: 0, total: 0, on: null }
function track(p) { progress.total++; return p.finally(() => { progress.done++; progress.on?.(progress) }) }
export function once(key, make) { if (!cache.has(key)) cache.set(key, track(make())); return cache.get(key) }
export let anisotropy = 8; export function setAnisotropy(v) { anisotropy = v }
export function texture(path, { srgb = false, repeat = true, mip = true } = {}) {
  return once('t' + path, async () => {
    const t = new THREE.Texture(await images.loadAsync(pic(path))); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
    t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = anisotropy; t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.needsUpdate = true; return t
  })
}
export async function material(dir, name) { const [c, n] = await Promise.all([texture(`${dir}/${name}-c.webp`, { srgb: true }), texture(`${dir}/${name}-n.webp`)]); return { c, n } }
const WRAPPED = !!import.meta.env?.VITE_WRAPPED
export const model = path => once('m' + path, async () => {
  const m = WRAPPED && /^licensed\/(.+)\.glb$/.exec(path); if (!m) return gltf.loadAsync(base + path)
  const r = await fetch(`${base}cars/${m[1]}.bin`); if (!r.ok) throw new Error('missing model ' + m[1]); return gltf.parseAsync(wrap(new Uint8Array(await r.arrayBuffer()), m[1]).buffer, base)
})
export const json = path => once('j' + path, () => fetch(base + path).then(r => r.json()))
export const binary = path => once('b' + path, () => fetch(base + path).then(r => r.arrayBuffer()))
