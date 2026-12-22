import * as THREE from 'three/webgpu'
import { mrt, vec4, packNormalToRGB, normalView, texture, positionWorld, vec3, smoothstep, abs, fract, uniform, cos, sin, length, vec2 } from 'three/tsl'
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
// A roof terrace at dusk with one car on it. Nothing from any track is needed here.
export async function showroom({ ui, sound }) {
  const { renderer, fit } = await view(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, .1, 9000), cond = { ...CONDITIONS[5], sky: 'qwantani_dusk_2', turn: 0, az: 1.5, tint: [1.1, .8, .92], exposure: .5, elevation: .016, sun: .5, sunTint: [1, .42, .16], ground: [.1, .06, .09], fog: [.42, .15, .12], density: .00012, height: 400, env: .9, glow: [1, .3, .07], wet: 0, rain: 0, lamps: 0, saturation: 1.22, contrast: 1.12 }, sky = await createSky(renderer, scene, cond)
  const spin = uniform(0), lx = positionWorld.x.mul(cos(spin)).sub(positionWorld.z.mul(sin(spin))), lz = positionWorld.x.mul(sin(spin)).add(positionWorld.z.mul(cos(spin))), under = smoothstep(.45, 1.25, length(vec2(lx.div(1.05), lz.div(2.35)))).mul(.93).add(.07)
  const n = texture(noiseTexture(), positionWorld.xz.mul(.11)).r, fine = texture(noiseTexture(), positionWorld.xz.mul(.9)).r, joint = v => smoothstep(.006, .016, abs(fract(v.div(5.2)).sub(.5))), slab = joint(positionWorld.x.add(1.4)).mul(joint(positionWorld.z.add(.6))), m = new THREE.MeshStandardNodeMaterial({ metalness: 0 })
  m.colorNode = vec4(vec3(.06, .052, .06).mul(n.mul(.5).add(.75)).mul(fine.mul(.2).add(.9)).mul(slab.mul(.75).add(.25)).mul(under), 1); m.aoNode = under; m.roughnessNode = n.mul(.3).add(.16).add(slab.oneMinus().mul(.4)); m.mrtNode = mrt({ normal: vec4(packNormalToRGB(normalView), n.oneMinus().mul(.5).add(.35)) }); const floor = new THREE.Mesh(new THREE.CircleGeometry(24, 64).rotateX(-Math.PI / 2), m); floor.receiveShadow = true; scene.add(floor)
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(24, 24, .8, 96, 1, true), new THREE.MeshStandardNodeMaterial({ color: 0x6d6068, roughness: .8, side: THREE.DoubleSide })), cap = new THREE.Mesh(new THREE.RingGeometry(23.75, 24.2, 96).rotateX(-Math.PI / 2), wall.material); wall.position.y = .4; cap.position.y = .8; scene.add(wall, cap)
  const land = new THREE.Mesh(new THREE.RingGeometry(60, 8000, 64, 4).rotateX(-Math.PI / 2), new THREE.MeshStandardNodeMaterial({ color: 0x140c14, roughness: 1 })); land.position.y = -45; scene.add(land)
  let car = null, want = 0, angle = 0, drag = 0, mode = 'home'; const swap = async (id, paint = 0) => { const k = ++want, p = PAINTS[paint || 0], c = await createCar(cars[id], { color: p[1], finish: p[1] ? p[2] : undefined, flip: p[3] }); if (k !== want) return; if (car) scene.remove(car.group); car = c; c.lights = true; for (const n in c.hubs) if (n[0] === 'F') c.hubs[n].pivot.rotation.y = .35; scene.add(c.group) }; await swap(cars[save.car]?.trial && !import.meta.env.DEV ? 0 : save.car, save.paint[save.car])
  const csm = shadows(sky, camera, renderer), pipe = createPipeline(renderer, scene, camera, cond); pipe.setSky(sky); fit(camera, () => csm.updateFrustums()); let last = 0, x0 = null; addEventListener('pointerdown', e => { if (!e.target.closest('button,input,.strip,.words')) x0 = e.clientX }); addEventListener('pointermove', e => { if (x0 !== null) { drag -= (e.clientX - x0) * .008; x0 = e.clientX } }); addEventListener('pointerup', () => { x0 = null }); const look = new THREE.Vector3(), menu = new Menu(ui, { swap, sound }); menu.view = v => { mode = v; home = null }
  // The camera stands still with the sun on its left; the car turns, slowly on its own or by hand.
  const az = Math.atan2(sky.sunDir.z, sky.sunDir.x); let home = null, wait = 0
  renderer.setAnimationLoop(now => {
    const dt = Math.min(.05, (now - last) / 1000); last = now; if (menu.still) return; const wide = camera.aspect > 1.2, R = (mode === 'garage' ? 11.2 : 12.4) * (wide ? 1 : 1.75), yaw = az + (wide ? .2 : 0), rest = mode === 'garage' ? 3.85 : 1.15, side = wide ? 1.75 : 0
    if (home === null) { home = rest; wait = 0 } if (x0 !== null) wait = 0; else wait += dt; if (Math.abs(drag) > .001 || x0 !== null) home += drag * Math.min(1, dt * 8); else if (wait > 1) home += dt * .05; drag *= Math.exp(-dt * 8); angle += (home - angle) * (1 - Math.exp(-dt * 6))
    // Look along the sun's direction, with the car moved to the right of the picture.
    const fx = Math.cos(yaw), fz = Math.sin(yaw), y = mode === 'garage' ? .5 : .42; camera.position.set(-fx * R + fz * side, 1.25, -fz * R - fx * side); look.set(fz * side, y, -fx * side); camera.lookAt(look); if (car) car.group.rotation.y = spin.value = angle - yaw; sky.dome.position.copy(camera.position); pipe.render()
  })
  window.game = { renderer, scene, camera, get car() { return car }, menu }; window.ready = true
  // While the player browses, quietly bring the selected track into the browser cache.
  const idle = window.requestIdleCallback || (f => setTimeout(f, 1200)); let done = -1; setInterval(() => { if (done !== save.track) { done = save.track; idle(async () => { const { filesFor } = await import('./files.js'); const list = await filesFor(save.track); for (const f of list) { if (done !== save.track) return; await fetch(f, { priority: 'low' }).then(r => r.arrayBuffer()).catch(() => {}) } }) } }, 1500)
}
