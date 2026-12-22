import { sharpen, progress } from './gfx/assets.js'
import * as THREE from 'three/webgpu'
import { hideSmall } from './world/build.js'
import { haptic } from './native.js'
import { mix, positionGeometry, varying, vec4, vec3, smoothstep, mrt, uniform, float, time, sin, length, vec2, pow, abs, dot, normalView, positionViewDirection } from 'three/tsl'
import { Track } from './track.js'
import { cars, STARTER } from './data.js'
import { tier, isTouch } from './gfx/tier.js'
import { createSky } from './gfx/sky.js'
import { createPipeline, shadows } from './gfx/pipeline.js'
import { Terrain, buildTerrain } from './world/terrain.js'
import { buildRoad } from './world/road.js'
import { plantAssets, buildPlants, buildGrass, sunDir, sunCol } from './world/plants.js'
import { buildRoadside, roadsideProps } from './world/roadside.js'
import { CONDITIONS } from './conditions.js'
import { bakeLights, weatherise, halos, precipitation } from './world/weather.js'
import { createProbe } from './gfx/probe.js'
import { buildScenes } from './world/scenes.js'
import { createCar, setReflections, FILL, reflective, asNode } from './world/cars.js'
import { Race, MODES } from './race.js'
import { turn } from './wreck.js'
import { Damage } from './damage.js'
import { createFx } from './fx.js'
import { Hud } from './hud.js'
import { Replay } from './replay.js'
import { read, on, touchPad } from './input.js'
import { PAINTS, results, pause, finish } from './menu.js'
import { save, keep, reward, tuned, answered, stage } from './save.js'
import { createChips } from './world/chips.js'
import { createMoment } from './world/moments.js'
import { view } from './view.js'
import { Opening, LOAN } from './opening.js'
const SONG = { coast: 'coast', city: 'city', canyon: 'badlands', summit: 'summit' }, clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export async function play({ q, ui, sound, id, loading, drawing }) {
  progress.on = loading
  const marks = [], t0 = performance.now(), mark = k => marks.push([k, Math.round(performance.now() - t0)]); let first = true
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(58, 1, .25, 6000)
  const track = new Track(id), cond = CONDITIONS[+(q.get('mood') ?? id)], district = track.district.key
  const [V, ter, sky, urban] = await Promise.all([
    view(), new Terrain(track).load(), createSky(scene, cond), district === 'city' ? import('./world/city.js') : null
  ])
  const { renderer } = V
  mark('sky+terrain data'); sunDir.value.copy(sky.sunDir); sunCol.value.set(sky.light.color.r, sky.light.color.g, sky.light.color.b).multiplyScalar(sky.light.intensity); const mode = q.get('race') || 'free', M = MODES[mode] || MODES.free, open = mode === 'opening', mine = open ? LOAN : q.has('car') ? +q.get('car') : save.car, def = cars[mine]
  // Rivals drive cars near the player's class, each in its own colour.
  // The daily drift is the same for everyone, whatever they own.
  const level = open || q.has('daily') || q.has('car') ? 0 : stage(mine), foe = answered(def, level), pick = cars.filter(c => !c.trial && c.id !== mine).sort((a, b) => Math.abs(a.speed - def.speed) - Math.abs(b.speed - def.speed)).slice(0, 7), n = Math.min(tier.rivals, M.rivals), field = open ? [def, ...['#d8dde2', '#0c6fd1', '#f2a900'].slice(0, n).map((c, i) => ({ ...cars[STARTER], tone: c, speed: def.speed * (.7 + i * .025), handling: def.handling * .75 }))] : [level ? tuned(def, level) : def, ...Array.from({ length: n }, (_, i) => ({ ...pick[(i * 3 + id) % 7], speed: foe.speed * (.96 + (i * 5 % 7) * .011), pull: foe.pull, handling: def.handling * (.97 + (i * 3 % 5) * .015) }))], paint = open || q.has('car') ? 0 : save.paint[mine] || 0, tones = ['#d8dde2', '#d61f2c', '#0c6fd1', '#f2a900', '#13805a', '#25282d', '#e8590c', '#7a2cc9', '#9ab8c4', '#b0124a']
  { const f = cond.fog || [1, 1, 1], m = Math.max(...f), k = .16 * cond.fill; FILL.value.set(...f.map(v => (.55 + .45 * v / m) * k)) }
  // Start independent downloads together, preserving the placement order. Trees need the
  // completed city and roadside collision masks, but their models can arrive much earlier.
  async function streets() {
    const [, , city] = await Promise.all([
      buildTerrain(scene, ter, sky, tier, cond),
      buildRoad(scene, track, { wet: cond.wet, rain: cond.rain, cover: cond.cover }),
      urban?.buildCity(scene, ter, tier, cond)
    ])
    mark('streets')
    return city
  }
  function loadCars() {
    return Promise.all(field.map((s, i) => createCar(s, i ? { lod: open ? 'light' : true, color: s.tone || tones[(i * 3 + id) % 10] } : { scarred: true, color: PAINTS[paint][1], finish: PAINTS[paint][1] ? PAINTS[paint][2] : undefined, flip: PAINTS[paint][3] })))
  }
  const [city, props, models, flora] = await Promise.all([
    streets(), roadsideProps(district), loadCars(), plantAssets(track, cond.season, cond.trees)
  ])
  await buildRoadside(scene, ter, { city, props, night: sky.night, cond })
  mark('roadside')
  const built = city ? null : buildScenes(scene, ter, cond); const moment = open || q.has('plain') ? null : createMoment(scene, ter, { lights: track.lights ||= [], calm: matchMedia('(prefers-reduced-motion: reduce)').matches }), blocksScenery = moment?.blocked, solid = city?.blocked || built;
  const plants = buildPlants(scene, ter, tier, blocksScenery ? (x, z) => blocksScenery(x, z) || solid?.(x, z) : solid, flora)
  const grass = cond.cover ? null : buildGrass(scene, ter, tier)
  const lights = track.lights ||= [], map = cond.lamps && lights.length ? bakeLights(ter, lights.map(l => [l[0], l[1], l[2] * cond.lamps, l[3] * cond.lamps, l[4] * cond.lamps, ...l.slice(5)])) : null; weatherise(scene, cond, map); halos(scene, lights, cond.lamps * (.12 + Math.min(.3, cond.density * 60))); const falling = precipitation(scene, cond, tier, map); if (falling) falling.tint.copy(sky.fogColor.value).multiplyScalar(cond.lamps > .8 ? 5 : 1.3).addScalar(.02)
  mark('world'); let hud = null, replay = null, shake = 0, state = 'race', cam = 0, press = null; const spec = {}, race = new Race(track, ter, field, { mode: MODES[mode] ? mode : 'free', laps: q.has('laps') ? +q.get('laps') : undefined, start: mode === 'free' || open ? +(q.get('s') || (open ? 1000 : 40)) : undefined, on: (e, d) => events[e]?.(d) }), me = race.me.d, car = models[0], floor = d => d.y; void spec
  // Lamps that throw light: beams you can see when the air is thick, and flames under boost.
  const beamM = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }), bz = varying(positionGeometry.z), air = clamp((cond.density - .0008) * 32, 0, .14) * cond.lamps; beamM.colorNode = vec4(vec3(1, .93, .8), 1); beamM.opacityNode = smoothstep(17, 0, bz).pow(2).mul(smoothstep(0, .6, bz)).mul(pow(abs(dot(normalView, positionViewDirection)), 1.6).mul(1.7)).mul(air); beamM.mrtNode = mrt({ normal: vec4(0), velocity: vec4(0) }); const beamG = new THREE.ConeGeometry(2.6, 17, 20, 6, true).rotateX(-Math.PI / 2).translate(0, 0, 8.5)
  // The player's own wheels stay with the car on screen: without this the motion blur wipes them away at speed.
  { const still = mrt({ velocity: vec4(0) }), own = new Map(); for (const k in car.hubs) car.hubs[k].wheel.traverse(o => { if (!o.isMesh) return; if (!own.has(o.material)) { const m = asNode(o.material); m.mrtNode = still; reflective.add(m); own.set(o.material, m) } o.material = own.get(o.material) }) }
  const heat = uniform(0), fireM = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }), fz = varying(positionGeometry.z.negate()); fireM.colorNode = vec4(mix(vec3(.3, .55, 1.6), vec3(1.5, .5, .14), smoothstep(.3, .9, fz)).mul(mix(float(6), float(1.6), fz)), 1); fireM.opacityNode = smoothstep(.95, .05, fz).mul(sin(time.mul(71)).mul(.2).add(.8)).mul(heat); fireM.mrtNode = mrt({ normal: vec4(0), velocity: vec4(0) }); const fireG = new THREE.ConeGeometry(.06, 1, 14, 6, true).rotateX(-Math.PI / 2).translate(0, 0, -.5); void float
  const fill = uniform(sky.fogColor.value.clone().multiplyScalar(.1 + .34 * Math.min(1, cond.density / .0024)))
  race.cars.forEach((c, i) => { c.car = models[i]; weatherise(c.car.group, cond, map, { car: true, fill }); scene.add(c.car.group); if (cond.lamps > .3) { c.car.lights = true; if (air > .004) for (const e of [-.62, .62]) { const b = new THREE.Mesh(beamG, beamM); b.position.set(e, .66, c.car.box.max.z - .25); b.rotation.x = .035; b.renderOrder = 4; c.car.group.add(b) } } }); const flames = [-.42, .42].map(e => { const f = new THREE.Mesh(fireG, fireM); f.position.set(e, .34, car.box.min.z + .04); f.renderOrder = 4; car.group.add(f); return f })
  if (cond.lamps > .3) { const beam = new THREE.SpotLight(0xfff0dc, 1250 * cond.lamps * (cond.cover ? .5 : 1), 150, .5, .95, 1.02); beam.position.set(0, .75, car.box.max.z - .1); beam.target.position.set(0, -.6, 26); car.group.add(beam, beam.target) }
  // Coloured light spilling from under the player's car.
  const neon = cond.under || [.35, .5, 2.2], underM = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), up2 = varying(positionGeometry.xz); underM.opacityNode = smoothstep(1, .15, length(up2.div(vec2(1.75, 3.1)))).pow(2).mul(.5); underM.mrtNode = mrt({ normal: vec4(0), velocity: vec4(0) }); const under = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 6.4).rotateX(-Math.PI / 2), underM); under.position.y = .035; under.renderOrder = 2; car.group.add(under)
  const chips = createChips(scene, race.chips);
  const tint = sky.fogColor.value.clone().multiplyScalar(cond.lamps > .8 ? 3.4 : .95); if (cond.dusty) tint.multiply(new THREE.Vector3(1, .82, .62)); const fx = createFx(scene, { ground: (d, x, z) => { const o = track.local(x, z, d.s, {}); const f = track.frame(o.s, {}); return f.y + o.lat * f.bank + .05 * Math.max(0, 1 - (o.lat / (track.half + .5)) ** 2) }, cond, tier, tint, map }), damage = new Damage(car), inv = new THREE.Quaternion(), hv = new THREE.Vector3(), hp = new THREE.Vector3()
  const strike = (c, at, dir, force) => { if (!c.player) return; const g = car.group; inv.copy(g.quaternion).invert(); hp.set(...at).sub(g.position).applyQuaternion(inv); hv.set(...dir).applyQuaternion(inv); hp.x = clamp(hp.x, -.95, .95); hp.z = clamp(hp.z, car.box.min.z, car.box.max.z); hp.y = clamp(hp.y, .2, 1.1); damage.dent(hp.toArray(), hv.toArray(), force) }
  // Where a blow from `dir` lands on the body.
  const edge = (d, dir) => { const S = Math.sin(d.yaw), C = Math.cos(d.yaw), f = -(dir[0] * S + dir[2] * C), r = -(dir[0] * -C + dir[2] * S), z = Math.abs(f) > .35 ? Math.sign(f) * 2.1 : clamp(-Math.sign(d.speed) * -1.4, -1.6, 1.6), x = Math.abs(r) > .2 ? Math.sign(r) * .92 : 0; return [d.x + S * z - C * x, d.y + .55, d.z + C * z + S * x] }, loud = c => c.player ? 1 : clamp(1 - Math.hypot(c.d.x - me.x, c.d.z - me.z) / 45, 0, 1) * .6
  const events = {
    count({ n: k }) { if (k > 0 && k <= 3) { hud?.big(k); sound.hit('spark', .7, .8, 0) } else if (k <= 0) { hud?.big('GO'); sound.hit('whoosh', .8, 1.2) } },
    bump({ c, hit, force, other }) { const v = loud(c), at = edge(c.d, hit); if (force > 2 && v) { fx.sparks(at, Math.min(46, force * 3 | 0), hit, [c.d.vx, 0, c.d.vz], .5 + force / 26); sound.hit(force > 9 ? 'impact' : 'land', v * clamp(force / 14, .15, 1), 1.1 - force / 60) } if (force > 4) { strike(c, at, hit, force * .7); if (other?.player) strike(other, edge(other.d, hit.map(k => -k)), hit.map(k => -k), force * .7) } if (c.player) { shake = Math.max(shake, Math.min(1, force / 16)); if (force > 7) haptic(40) } },
    wreck({ c, hit, force }) { const v = loud(c), at = edge(c.d, hit); if (v) { if (c === race.me) haptic(1); fx.sparks(at, 110, hit, [c.d.vx, 0, c.d.vz], 1.5); fx.debris(at, 34, [c.d.vx, 0, c.d.vz], c.car.own.paint.userData.color.value); sound.hit('takedown', v, .95); sound.hit('impact', v, .8, 0) } strike(c, at, hit, force); if (c.player) { shake = 1; haptic([80, 30, 60]) } },
    scrape({ c, at, n: k, force, slide }) { const v = loud(c); if (!v) return; if (slide > 6 && Math.random() < .5) fx.sparks(at, 3 + slide / 5 | 0, k, c.wreck.v, .7); if (force > 3) { fx.sparks(at, force * 3 | 0, k, c.wreck.v, 1); if (c === race.me) haptic(.4); if (force > 5) fx.debris(at, force | 0, c.wreck.v, c.car.own.paint.userData.color.value); sound.hit('impact', v * clamp(force / 12, .2, 1), .9, .09); strike(c, at, k, Math.min(15, force * 1.3)); if (c.player) shake = Math.max(shake, clamp(force / 14, 0, 1)) } },
    reset({ c }) { if (c.player) { hud?.fade && (hud.fade.style.opacity = 1, setTimeout(() => { hud.fade.style.opacity = 0 }, 130)); damage.repair(); camYaw = me.yaw } },
    lap({ c, lap, t }) { if (c.player && lap < race.laps && mode !== 'free') hud?.note(lap === race.laps - 1 ? 'Final lap' : `Lap ${lap + 1}`); void t }, chip({ p, n: k }) { hud?.chip(k); sound.hit('spark', .55, 1.7, 0); fx.sparks([p.x, p.y + 1.1, p.z], 16, [0, 1, 0], [me.vx, 0, me.vz], .6) }, skill({ label }) { hud?.skill(label) }, lost() { hud?.lost() }, bank() { sound.hit('spark', .35, 1.3) }, out({ c }) { hud?.note(c.player ? 'You are out' : `${c.name} is out`); if (!c.player) c.car.group.visible = false },
    finish({ c, lost }) { if (open) { party = 22; boom = .1; sound.hit('whoosh', 1, .8); hud?.root.classList.add('off'); ui.querySelector('.touch')?.classList.add('off'); stop.hidden = true; setTimeout(() => { state = 'done'; sound.hush(true); if (!q.has('clean')) panel = first1.finish() }, 4600); return } const win = !lost && race.cars.length > 1 && c.final === 1; sound.hit('whoosh', 1, .8); party = win ? 5 : 0; const pay = reward(id, mode, { place: c.final, lost, score: race.score, best: c.best, chips: race.got, knocked: race.knocked, time: c.done, speed: def.speed, daily: q.has('daily') }); hud?.root.classList.add('off'); ui.querySelector('.touch')?.classList.add('off'); stop.hidden = true; const show = () => { state = 'done'; sound.hush(true); panel = results(ui, race, pay, { replay: back => { state = 'replay'; replay.start(0); ends = back } }) }; quiet ? setTimeout(show, 4200) : finish(ui, race, { lost, record: pay.record }, show) }
  }; const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, base = []; let bolt = 3, blaze = 0, party = 0, boom = 0, panel = null, ends = null, camYaw = me.yaw, last = 0, probed = 0, lastFov = 0; void panel
  replay = new Replay(field.length, track, ter); const quiet = q.has('still') || q.has('clean'); if (!quiet) { hud = new Hud(ui, race, { units: save.units }); if (isTouch) press = touchPad(ui) } const stop = document.createElement('button'); stop.className = 'pausebtn'; stop.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 4v16M16 4v16"/></svg>'; stop.setAttribute('aria-label', 'Pause'); if (!quiet) ui.append(stop); const hold = () => { if (state === 'replay') { state = 'done'; ends?.(); return } if (state !== 'race') return; if (race.me.done) return; state = 'paused'; sound.hush(true); const parts = [hud?.root, ui.querySelector('.touch')]; parts.forEach(e => e?.classList.add('off')); stop.hidden = true; pause(ui, () => { state = 'race'; sound.hush(false); parts.forEach(e => e?.classList.remove('off')); stop.hidden = false }, race) }; stop.onclick = hold; on.pause = hold; on.reset = () => { if (state === 'race' && race.state === 'race' && !race.me.done) race.reset(race.me) }; on.camera = () => { cam = (cam + 1) % 3 }; document.addEventListener('visibilitychange', () => { if (document.hidden && !q.has('auto')) hold() })
  const wake = () => { sound.start(SONG[track.district.key]) }; for (const e of ['pointerdown', 'keydown']) addEventListener(e, wake, { once: true }); if (navigator.userActivation?.hasBeenActive) wake()
  mark('cars+fx'); drawing?.(); const csm = shadows(sky, camera, renderer), probe = createProbe(renderer, scene, () => [car.group, grass, falling?.mesh, ...fx.meshes].filter(Boolean)), pipe = createPipeline(renderer, scene, camera, cond, map); pipe.setSky(sky); pipe.u.base.value = Math.min(...track.y) - 2; V.fit(camera, () => { lastFov = 0 })
  const look = new THREE.Vector3(), T = new THREE.Vector3(), n2 = { frames: 0 }, pose = c => { const d = c.d, w = c.wreck; if (w) { const g = c.car.group; g.quaternion.set(...w.q); g.position.set(...w.origin()); for (const k in c.car.hubs) c.car.hubs[k].wheel.rotation.x += w.speed * .01 } else d.apply(c.car); c.car.brake = c.braking }
  const film = +(q.get('film') ?? -1), auto = q.has('auto'), aim = {}, first1 = open && new Opening(race, ui, { touch: isTouch, calm, watch: q.has('auto') }) // aim: camera moves set by the film tool
  function frame(now) {
    const dt = Math.min(.05, Math.max(0, now - last) / 1000 || .016); last = now; if (state === 'paused') return; const run = state === 'race' || state === 'done', inp = first1 ? first1.input(run ? dt : 0) : auto ? race.drive(race.me, dt) : read(); if (first1 && run) { first1.view(aim, dt); if (first1.t > 6 && !save.opened) { save.opened = 1; keep() } }
    if (run && !q.has('still')) { race.step(dt, inp); if (state === 'race') replay.record(dt, race.cars) } const live = race.slow > 0 ? dt * .42 : dt
    if (state !== 'replay') for (const c of race.cars) { c.braking = c.player ? inp.brake > .1 : c.d.squat < -.35; if (!c.out) pose(c) } if (run) { for (const c of race.cars) if (!c.out && !c.wreck && Math.hypot(c.d.x - me.x, c.d.z - me.z) < 70) fx.wheels(c.i, c.d, c.car, live); fx.update(live, floor(me)) }
    { const S = Math.sin(me.yaw), C = Math.cos(me.yaw), on = cond.lamps > .3 ? 1 : 0, b = race.me.braking ? 1 : 0; pipe.u.car.value.set(me.x, me.y + .7, me.z); pipe.u.face.value.set(S, 0, C); pipe.u.beam.value = on * 3; pipe.u.stop.value = on * (.35 + b * 1.6); fx.tail.set(me.x - S * 2.3, me.y + .7, me.z - C * 2.3); fx.head.set(me.x + S * 5, me.y + .6, me.z + C * 5); fx.red.value = on * (.8 + b * 3); fx.white.value = on * 1.6; under.material.color.setRGB(...neon).multiplyScalar(on * (.5 + heat.value * .8)) }
    if (cond.storm && !calm) { if ((bolt -= dt) < 0) { bolt = 7 + Math.random() * 9; blaze = 1; setTimeout(() => state === 'race' && sound.hit('land', .55, .38, 0), 700 + Math.random() * 1500) } if (blaze > 0 || sky.flash.value > .002) { blaze = Math.max(0, blaze - dt * 1.7); const f = blaze * blaze * (.72 + .28 * Math.sin(blaze * 19)); sky.flash.value = f * .5; scene.environmentIntensity = cond.env * (1 + f * 2.6); csm.lights.forEach((l, i) => { base[i] ??= l.intensity; l.intensity = base[i] + f * 1.3 }) } }
    heat.value += ((me.boost && !race.me.wreck ? 1 : 0) - heat.value) * Math.min(1, dt * 14); for (const f of flames) f.scale.z = heat.value * (.5 + Math.random() * .22) + .001; shake = Math.max(0, shake - dt * 2.2)
    if (party > 0 && (boom -= dt) < 0) { party -= .45; boom = (open ? .13 : .28) + Math.random() * (open ? .2 : .3); const p = track.point(me.s + 55 + Math.random() * 50, (Math.random() - .5) * (open ? 34 : 60)); fx.firework(p.px, p.py + 30 + Math.random() * 16, p.pz, ['#ff2f7d', '#25d9ff', '#e6ff2a', '#ffffff', '#a24bff'][Math.random() * 5 | 0]); for (let i = 0; i < 9; i++) fx.leaf(me.x + (Math.random() - .5) * 8, me.y + 4, me.z + (Math.random() - .5) * 8, me.vx, me.vz, Math.random()); sound.hit('land', .5, .6) }
    const far = camera.fov; if (state === 'replay' || film >= 0) { if (film >= 0 && state !== 'replay') { if (replay.count > 60) { replay.t = replay.length - .1; replay.update(0, race.cars, camera, { who: film, kind: q.get('shot') || undefined }) } } else replay.update(dt, race.cars, camera); pipe.u.boost && 0 }
    else {
      let e = me.yaw - camYaw; e = Math.atan2(Math.sin(e), Math.cos(e)); const w = race.me.wreck; if (!w) camYaw += e * Math.min(1, dt * 6); const sp = w ? w.speed : me.speed, intro = race.state === 'grid' ? clamp((-race.clock - 2.2) / 1.4, 0, 1) : 0, D = ((aim.dist ?? +(q.get('dist') || 5.3)) + sp * .012 + (w ? 2.2 : 0)) * [1, 1.45, 1][cam] * (camera.aspect < 1 ? 1.45 : 1) + intro * 3, a = camYaw + (aim.orbit ?? +(q.get('orbit') || 0)) + intro * .9, h = (aim.h ?? +(q.get('h') || 1.75)) * [1, 1.3, 1][cam] * (camera.aspect < 1 ? 1.35 : 1) - intro * .7
      if (cam === 2 && !w) { T.set(Math.sin(me.yaw), 0, Math.cos(me.yaw)); camera.position.set(me.x, me.y + 1.02, me.z).addScaledVector(T, .55); look.copy(camera.position).addScaledVector(T, 10); look.y -= Math.tan(me.pitch) * -10 * -1 + .1 } else { camera.position.set(me.x - Math.sin(a) * D, me.y + h, me.z - Math.cos(a) * D); camera.position.y = Math.max(camera.position.y, ter.height(camera.position.x, camera.position.z) + .4); look.set(me.x + Math.sin(a) * 3 * (w ? 0 : 1), me.y + 1.05 - (w ? .4 : 0), me.z + Math.cos(a) * 3 * (w ? 0 : 1)) }
      const j = shake * shake * .16 + (me.boost ? .008 : 0) + Math.max(0, sp - 45) * .0002; camera.position.x += (Math.random() - .5) * j; camera.position.y += (Math.random() - .5) * j; look.y += (Math.random() - .5) * j; camera.lookAt(look); camera.fov += (56 + sp * .22 + heat.value * 9 - camera.fov) * Math.min(1, dt * 7); if (q.has('still')) camera.fov = 56 + sp * .22; camera.updateProjectionMatrix()
    }
    // A rival between the camera and the player steps out of the picture instead of filling it.
    if (state === 'race') for (const c of race.cars) if (!c.player && !c.out) { const dx = c.d.x - camera.position.x, dz = c.d.z - camera.position.z; c.car.group.visible = dx * dx + dz * dz > 11 && (dx * dx + dz * dz > 30 || dx * (me.x - camera.position.x) + dz * (me.z - camera.position.z) > 0 && Math.hypot(c.d.x - me.x, c.d.z - me.z) < Math.hypot(dx, dz) + .5); if (tier.small) for (const k in c.car.hubs) for (const p of c.car.hubs[k].pivot.children) if (p !== c.car.hubs[k].wheel) p.visible = dx * dx + dz * dz < 500 }
    if (Math.abs(camera.fov - lastFov) > 1.5) { lastFov = camera.fov; csm.updateFrustums() } void far; sky.dome.position.copy(camera.position); plants.update(camera.position); if (n2.frames % 8 === 0) hideSmall(camera, tier.small ? 150 : 420); falling?.update(camera.position, dt); chips.update(now / 1000, state !== 'replay', camera.position); city?.update?.(live); if (state !== 'replay') moment?.update(live, me, fx, (n, v, r) => sound.hit(n, v, r, 0))
    if (hud && state === 'race') { hud.update(camera, T); let near = null, l = 60; for (const c of race.cars) if (!c.player && !c.out && !c.wreck) { const k = Math.hypot(c.d.x - me.x, c.d.z - me.z); if (k < l) { l = k; near = c.d } } sound.update(me, race.me.wreck ? { gas: 0, brake: 0 } : inp, near, cond.rain, true) }
    if (q.get('probe') !== '0' && (!probed || !tier.small || n2.frames % 6 === 0)) { look.set(me.x, me.y + 1.3, me.z); if (probe.update(look, !probed)) { if (!probed) setReflections(probe.texture()); probed = 1 } } // Each shadow map is drawn at most once a frame, however many views use it; phones refresh the wide one every third frame.
    csm.lights.forEach((l, i) => { l.shadow.autoUpdate = false; if (!i || !tier.small || n2.frames < 9 || n2.frames % 3 === i % 3) l.shadow.needsUpdate = true })
    V.pace(now); pipe.render(); if (first) { first = false; mark('first frame') } n2.frames++
  }
  window.game = { moment, marks, me, race, renderer, scene, camera, pipe, sky, track, ter, plants, car, n: n2, THREE, replay, fx, damage, events, V, aim, frame }; frame(performance.now()); const drawn = () => renderer.backend.device?.queue.onSubmittedWorkDone(); await drawn(); last = performance.now() - 1; frame(performance.now()); await drawn(); mark('smooth'); last = performance.now(); renderer.setAnimationLoop(frame); window.ready = true; sharpen(); void press; void turn
}
