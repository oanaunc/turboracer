import { sharpen } from './gfx/assets.js'
import * as THREE from 'three/webgpu'
import { cars, STARTER } from './data.js'
import { createPipeline } from './gfx/pipeline.js'
import { createCar, setReflections, FILL } from './world/cars.js'
import { night, workshop, spin } from './rooms.js'
import { Menu, PAINTS } from './menu.js'
import { save } from './save.js'
import { view } from './view.js'
// The live scenes behind the menus: a wet floor in violet fog, and the workshop, which loads when it is first opened.
export async function showroom({ ui, sound }) {
  const { renderer, fit } = await view(), camera = new THREE.PerspectiveCamera(30, 1, .1, 300), rooms = {}, flat = { fogColor: { value: new THREE.Vector3() }, glow: { value: new THREE.Vector3(1, 1, 1) }, sunDir: new THREE.Vector3(0, 1, 0) }; let car = null, room = null, mode = 'home', want = 0
  const enter = r => { room = r; if (car) r.scene.add(car.group); setReflections(r.env) }
  // Everything is prepared before a scene is shown, so opening the workshop never stops the picture.
  const open = async (name, r) => { r.env = await r.reflect(renderer, () => car); r.pipe = createPipeline(renderer, r.scene, camera, r.cond); r.pipe.setSky({ ...flat, mood: r.mood }); const copy = car.group.clone(true); r.scene.add(copy); await r.pipe.scenePass.compileAsync(renderer); r.scene.remove(copy); return rooms[name] = r }
  const swap = async (id, paint = 0) => { FILL.value.set(0, 0, 0); const k = ++want, p = PAINTS[paint || 0], c = await createCar(cars[id], { lod: 'show', color: p[1], finish: p[1] ? p[2] : undefined, flip: p[3] }); if (k !== want) return; car?.group.removeFromParent(); car = c; c.lights = true; for (const n in c.hubs) if (n[0] === 'F') c.hubs[n].pivot.rotation.y = .35; if (room) { room.scene.add(c.group); setReflections(room.env) } }
  await swap(cars[save.car]?.trial && !import.meta.env.DEV ? STARTER : save.car, save.paint[save.car]); enter(await open('home', night())); fit(camera)
  let last = 0, x0 = null, home = null, wait = 0, drag = 0, angle = 0, fade = 1, loading = null; addEventListener('pointerdown', e => { if (!e.target.closest('button,input,.strip,.words')) x0 = e.clientX }); addEventListener('pointermove', e => { if (x0 !== null) { drag -= (e.clientX - x0) * .008; x0 = e.clientX } }); addEventListener('pointerup', () => { x0 = null })
  const look = new THREE.Vector3(), menu = new Menu(ui, { swap, sound }), calm = matchMedia('(prefers-reduced-motion: reduce)').matches; menu.view = v => { mode = v; if (v === 'garage' && !rooms.garage) loading ||= workshop().then(r => open('garage', r)).catch(e => { console.error(e); loading = null }) }
  renderer.setAnimationLoop(now => {
    const dt = Math.min(.05, (now - last) / 1000); last = now; if (menu.still) return; const next = rooms[mode] || room; if (next !== room) { fade = Math.max(0, fade - dt * 6); if (!fade) { enter(next); home = null } } else fade = Math.min(1, fade + dt * 3)
    // In the fog the car turns on the spot; in the workshop the camera walks around it.
    const shop = room === rooms.garage, wide = camera.aspect > 1.2, fov = (shop ? 40 : 30) * (wide ? 1 : 1.55), rest = shop ? 0 : 2.2, R = shop ? 6.9 : 11.3; if (home === null) { home = angle = rest; wait = 0; drag = 0 } if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix() }
    if (x0 !== null) wait = 0; else wait += dt; if (Math.abs(drag) > .001 || x0 !== null) home += drag * Math.min(1, dt * 8); else if (wait > 1 && !calm) home += dt * (shop ? Math.cos(wait * .12) * .02 : .04); drag *= Math.exp(-dt * 8); angle += (home - angle) * (1 - Math.exp(-dt * 6))
    const span = 2 * Math.tan(fov * Math.PI / 360) * R, side = wide ? span * camera.aspect * (shop ? .1 : .2) : 0, yaw = shop ? angle : 0, s = Math.sin(yaw), c = Math.cos(yaw), y = span * (wide ? .25 : .06); camera.position.set(s * R - c * side, shop ? 1.4 : 1.15, c * R + s * side); look.set(-c * side, y, s * side); camera.lookAt(look); spin.value = shop ? .72 : angle; if (car) car.group.rotation.y = spin.value; room.turn?.(spin.value)
    room.pipe.u.fade.value = fade; room.pipe.render()
  })
  window.game = { renderer, camera, rooms, get room() { return room }, get car() { return car }, menu }; window.ready = true; sharpen()
  // While the player browses, quietly bring the selected track into the browser cache.
  const idle = window.requestIdleCallback || (f => setTimeout(f, 1200)); let done = -1; setInterval(() => { if (done !== save.track) { done = save.track; idle(async () => { const { filesFor } = await import('./files.js'); const list = await filesFor(save.track); for (const f of list) { if (done !== save.track) return; await fetch(f, { priority: 'low' }).then(r => r.arrayBuffer()).catch(() => {}) } }) } }, 1500)
}
