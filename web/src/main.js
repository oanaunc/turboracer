import * as THREE from 'three/webgpu'
import { Track } from './track.js'
import { cars } from './data.js'
import { tier } from './gfx/tier.js'
import { createSky } from './gfx/sky.js'
import { createPipeline, shadows } from './gfx/pipeline.js'
import { Terrain, buildTerrain } from './world/terrain.js'
import { buildRoad } from './world/road.js'
import { buildPlants, buildGrass, sunDir, sunCol } from './world/plants.js'
import { buildCity } from './world/city.js'
import { buildRoadside } from './world/roadside.js'
import { CONDITIONS } from './conditions.js'
import { bakeLights, weatherise, halos, precipitation } from './world/weather.js'
import { createProbe } from './gfx/probe.js'
import { createCar, setReflections } from './world/cars.js'
import { Driver } from './drive.js'
const q = new URLSearchParams(location.search), renderer = new THREE.WebGPURenderer({ canvas: document.getElementById('view'), antialias: false, powerPreference: 'high-performance', forceWebGL: q.has('webgl') })
await renderer.init(); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, 1, .25, 6000), id = +(q.get('track') || 0), track = new Track(id), ter = await new Terrain(track).load(), cond = CONDITIONS[+(q.get('mood') ?? id)]
const sky = await createSky(renderer, scene, cond); sunDir.value.copy(sky.sunDir); sunCol.value.set(sky.light.color.r, sky.light.color.g, sky.light.color.b).multiplyScalar(sky.light.intensity)
await Promise.all([buildTerrain(scene, ter, sky, tier, cond), buildRoad(scene, track, { wet: cond.wet, rain: cond.rain, cover: cond.cover })]); const city = track.district.key === 'city' ? await buildCity(scene, ter, tier, cond) : null; await buildRoadside(scene, ter, { city, night: sky.night }); const plants = await buildPlants(scene, ter, tier, city?.blocked, cond.season); const grass = cond.cover ? null : buildGrass(scene, ter, tier)
const lights = track.lights || [], map = cond.lamps && lights.length ? bakeLights(ter, lights.map(l => [l[0], l[1], l[2] * cond.lamps, l[3] * cond.lamps, l[4] * cond.lamps, ...l.slice(5)])) : null; weatherise(scene, cond, map); halos(scene, lights, cond.lamps * (.12 + Math.min(.3, cond.density * 60))); const falling = precipitation(scene, cond, tier); if (falling) falling.tint.copy(sky.fogColor.value).multiplyScalar(cond.lamps > .8 ? 5 : 1.3).addScalar(.02)
const def = cars[+(q.get('car') || 0)], car = await createCar(def); weatherise(car.group, cond, map, { car: true }); scene.add(car.group); if (cond.lamps > .3) { car.lights = true; const beam = new THREE.SpotLight(0xfff0dc, 420 * cond.lamps, 90, .5, .75, 1.7); beam.position.set(0, .75, car.box.max.z - .1); beam.target.position.set(0, -.6, 26); car.group.add(beam, beam.target) } const me = new Driver(track, ter, def).place(+(q.get('s') || 40), 2.4)
const csm = shadows(sky, camera, renderer), probe = createProbe(renderer, scene, () => [car.group, grass, falling?.mesh].filter(Boolean)); let probed = 0, lastFov = 0; const pipe = createPipeline(renderer, scene, camera, cond); pipe.setSky(sky); pipe.u.base.value = Math.min(...track.y) - 2
const size = () => { const w = innerWidth, h = innerHeight, r = Math.min(devicePixelRatio, Math.sqrt(tier.maxPixels / (w * h))); renderer.setPixelRatio(r); renderer.setSize(w, h, false); camera.aspect = w / h; lastFov = 0; camera.updateProjectionMatrix() }; addEventListener('resize', size); size()
const keys = {}; addEventListener('keydown', e => keys[e.code] = 1); addEventListener('keyup', e => keys[e.code] = 0)
const input = () => ({ steer: (keys.ArrowRight || keys.KeyD || 0) - (keys.ArrowLeft || keys.KeyA || 0), gas: keys.ArrowUp || keys.KeyW ? 1 : 0, brake: keys.ArrowDown || keys.KeyS ? 1 : 0, hand: !!keys.Space, nitro: !!keys.ShiftLeft })
const auto = () => { const f = track.frame(me.s + 14 + me.speed * .55, {}), want = Math.atan2(f.x + f.rx * 2.2 - me.x, f.z + f.rz * 2.2 - me.z); let e = want - me.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); return { steer: Math.max(-1, Math.min(1, -e * 3)), gas: 1, brake: 0, hand: false, nitro: false } }
let last = 0, camYaw = me.yaw; const look = new THREE.Vector3(), n = { frames: 0, t: 0 }
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; const inp = q.has('auto') ? auto() : input(); if (!q.has('still')) for (let i = 0; i < 2; i++) me.step(dt / 2, inp); me.apply(car); car.brake = inp.brake
  let e = me.yaw - camYaw; e = Math.atan2(Math.sin(e), Math.cos(e)); camYaw += e * Math.min(1, dt * 6); const D = +(q.get('dist') || 5.3) + me.speed * .012, a = camYaw + +(q.get('orbit') || 0), h = +(q.get('h') || 1.75); camera.position.set(me.x - Math.sin(a) * D, me.y + h, me.z - Math.cos(a) * D); camera.position.y = Math.max(camera.position.y, ter.height(camera.position.x, camera.position.z) + .4); look.set(me.x + Math.sin(a) * 3, me.y + 1.05, me.z + Math.cos(a) * 3); camera.lookAt(look); camera.fov = 56 + me.speed * .22; camera.updateProjectionMatrix(); if (Math.abs(camera.fov - lastFov) > 1.5) { lastFov = camera.fov; csm.updateFrustums() } sky.dome.position.copy(camera.position); plants.update(camera.position); falling?.update(camera.position, dt); city?.update?.(dt); look.y += .2; if (q.get('probe') !== '0') { look.set(me.x, me.y + 1.1, me.z); if (probe.update(look, !probed)) { if (!probed) setReflections(probe.texture()); probed = 1 } } pipe.render(); n.frames++
}
renderer.setAnimationLoop(frame); window.game = { me, renderer, scene, camera, pipe, sky, track, ter, plants, car, n, THREE }; window.ready = true
