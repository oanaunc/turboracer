import * as THREE from 'three/webgpu'
import { mrt, vec4, packNormalToRGB, normalView, texture, positionWorld, vec3, smoothstep, length } from 'three/tsl'
import { cars } from './data.js'
import { tier } from './gfx/tier.js'
import { createSky } from './gfx/sky.js'
import { createPipeline, shadows } from './gfx/pipeline.js'
import { noiseTexture } from './gfx/noise.js'
import { CONDITIONS } from './conditions.js'
import { createCar } from './world/cars.js'
import { Menu, PAINTS } from './menu.js'
import { save } from './save.js'
import { view } from './view.js'
// A dark studio with one car in it. Nothing from any track is needed here.
export async function showroom({ ui, sound }) {
  const { renderer, fit } = await view(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, .1, 400), cond = { ...CONDITIONS[0], sky: 'studio_small_09', turn: 0, exposure: 1.05, elevation: 1.1, sun: .55, sunTint: [1, .96, .9], fog: [.012, .015, .02], density: .004, height: 400, background: 1, env: .8, glow: [.02, .02, .03], wet: 1, rain: 0, lamps: 0, saturation: 1.1, contrast: 1.1 }, sky = await createSky(renderer, scene, cond); sky.dome.visible = false; scene.background = new THREE.Color(.004, .005, .007)
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 }), n = texture(noiseTexture(), positionWorld.xz.mul(.21)).r, far = smoothstep(14, 3, length(positionWorld.xz)); m.colorNode = vec4(vec3(.028, .03, .034).mul(n.mul(.5).add(.75)).mul(far), 1); m.roughnessNode = n.mul(.22).add(.24); m.envMapIntensity = .15; m.mrtNode = mrt({ normal: vec4(packNormalToRGB(normalView), far.mul(.85)) }); const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 48).rotateX(-Math.PI / 2), m); floor.receiveShadow = true; scene.add(floor)
  let car = null, want = 0, angle = .72, drag = 0, mode = 'home'; const swap = async (id, paint = 0) => { const k = ++want, p = PAINTS[paint || 0], c = await createCar(cars[id], { color: p[1], finish: p[1] ? p[2] : undefined, flip: p[3] }); if (k !== want) return; if (car) scene.remove(car.group); car = c; c.lights = true; for (const n in c.hubs) if (n[0] === 'F') c.hubs[n].pivot.rotation.y = .35; scene.add(c.group) }; await swap(cars[save.car]?.trial && !import.meta.env.DEV ? 0 : save.car, save.paint[save.car])
  const csm = shadows(sky, camera, renderer), pipe = createPipeline(renderer, scene, camera, cond); pipe.setSky(sky); fit(camera, () => csm.updateFrustums()); let last = 0, x0 = null; addEventListener('pointerdown', e => { if (!e.target.closest('button,input,select,.events')) x0 = e.clientX }); addEventListener('pointermove', e => { if (x0 !== null) { drag -= (e.clientX - x0) * .008; x0 = e.clientX } }); addEventListener('pointerup', () => { x0 = null }); const look = new THREE.Vector3(), menu = new Menu(ui, { swap, sound }); menu.view = v => { mode = v }
  renderer.setAnimationLoop(now => { const dt = Math.min(.05, (now - last) / 1000); last = now; angle += drag * Math.min(1, dt * 8) + (x0 === null ? dt * .045 : 0); drag *= Math.exp(-dt * 8); const R = mode === 'garage' ? 8.4 : 7.6, wide = camera.aspect > 1.2, off = wide ? 1.15 : 0; look.set(-Math.cos(angle) * off, .55, Math.sin(angle) * off); camera.position.set(Math.sin(angle) * R + look.x, 1.15, Math.cos(angle) * R + look.z); camera.lookAt(look); sky.dome.position.copy(camera.position); pipe.render() })
  window.game = { renderer, scene, camera, get car() { return car }, menu }; window.ready = true
  // While the player browses, quietly bring the selected track into the browser cache.
  const idle = window.requestIdleCallback || (f => setTimeout(f, 1200)); let done = -1; setInterval(() => { if (done !== save.track) { done = save.track; idle(async () => { const { filesFor } = await import('./files.js'); const list = await filesFor(save.track); for (const f of list) { if (done !== save.track) return; await fetch(f, { priority: 'low' }).then(r => r.arrayBuffer()).catch(() => {}) } }) } }, 1500)
}
