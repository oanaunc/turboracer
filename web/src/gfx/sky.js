import * as THREE from 'three/webgpu'
import { Fn, texture, uniform, vec2, vec3, vec4, float, min, abs, floor, fract, step, sin, length, time, luminance, positionWorld, cameraPosition, normalize, atan, acos, mix, smoothstep, dot, max, pow, saturate, PI } from 'three/tsl'
import { noiseTexture } from './noise.js'
import { base, json, texture as load, binary } from './assets.js'
// `turn` rotates the photographed sky so the sun rakes across the road; ground is the colour that bounces back up.
export async function createSky(renderer, scene, cond) {
  const m = { ...cond, night: cond.lamps }, all = await json('skies/skies.json'), info = all[m.sky], [img, env] = await Promise.all([load(`skies/${m.sky}.webp`, { mip: false }), binary(`skies/${m.sky}.env`)])
  img.wrapT = THREE.ClampToEdgeWrapping
  // Night skies name the brightness they want (`level`); the bright spot in the photograph is held down to a soft glow.
  if (m.level) m.background = m.level / info.median; const cap = m.level ? m.level * (m.cap || 3) : 1e4, tone = m.tint || [1, 1, 1], aur = m.aurora || 0; if (m.moon) m.elevation = Math.asin(info.dir[1])
  // Sun azimuth follows the photograph; its height can be art directed.
  const d = new THREE.Vector3(...info.dir); if (d.lengthSq() < .1) d.set(.6, .5, .5); const az = m.az ?? Math.atan2(d.z, d.x) + m.turn, el = m.elevation, sunDir = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize()
  // Reflection environment: photographed sky above, lit ground below.
  const W = 256, H = 128, src = new Float32Array(env), data = new Float32Array(W * H * 4), shift = Math.round(m.turn / (Math.PI * 2) * W), sunE = Math.max(5.2, Math.min(7, Math.max(...info.sun))) * m.sun, sky = [0, 0, 0]
  for (let i = 0; i < W * 40; i++) for (let j = 0; j < 3; j++) sky[j] += src[i * 3 + j] / (W * 40)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = ((H - 1 - y) * W + x) * 4, s = (y * W + ((x - shift) % W + W) % W) * 3, below = Math.min(1, Math.max(0, (y - H / 2 + 1) / 5))
    for (let j = 0; j < 3; j++) { const g = m.ground[j] * (sky[j] * 2.4 + sunE * m.sunTint[j] * Math.sin(el) / Math.PI * 1.1) * m.background; data[o + j] = (Math.min(src[s + j] * m.background, cap) * tone[j] + aur * [.03, .16, .1][j] * Math.sin(Math.PI * y / H)) * (1 - below) + g * below }
    data[o + 3] = 1
  }
  const eq = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType); eq.mapping = THREE.EquirectangularReflectionMapping; eq.minFilter = eq.magFilter = THREE.LinearFilter; eq.wrapS = THREE.RepeatWrapping; eq.needsUpdate = true
  scene.environment = eq; scene.environmentIntensity = m.env
  // Haze takes the colour of the horizon unless a circuit asks for its own.
  if (!m.fog) { m.fog = [0, 1, 2].map(j => { let v = 0; for (let y = 54; y < 63; y++) for (let x = 0; x < W; x++) v += src[(y * W + x) * 3 + j]; return v / W / 9 * m.fogGain * m.background }) }
  const top = info.top * (m.background ?? 1), turn = m.turn / (Math.PI * 2), uSun = uniform(sunDir), uFog = uniform(new THREE.Vector3(...m.fog)), uGlow = uniform(new THREE.Vector3(...m.glow))
  const flash = uniform(0)
  const skyColor = Fn(([dir]) => {
    const u = atan(dir.z, dir.x).div(PI.mul(2)).add(.5).sub(turn), v = acos(dir.y.clamp(-1, 1)).div(PI).div(info.h), c = img && texture(img, vec2(u, float(1).sub(v))).level(0).rgb
    const lit = pow(c, vec3(2.6)).mul(top), l = luminance(lit).max(1e-5); let out = lit.mul(min(l, float(cap)).div(l)).mul(vec3(...tone)), n = noiseTexture()
    if (m.stars) { const q = dir.mul(170), id = floor(q), h = fract(sin(dot(id, vec3(12.9898, 78.233, 37.719))).mul(43758.5453)), f = fract(q).sub(.5), g = fract(h.mul(917.3)); out = out.add(vec3(.8, .88, 1).mul(step(.972, h)).mul(smoothstep(.34, .02, length(f))).mul(g.mul(g).mul(1.5).add(.12)).mul(smoothstep(.03, .3, dir.y)).mul(m.stars)) }
    if (aur) { const p = dir.xz.div(dir.y.max(0).add(.22)), a = texture(n, p.mul(.055).add(vec2(time.mul(.0016), 0))).level(0).r, b = texture(n, p.mul(.09).add(vec2(.37, time.mul(-.0021)))).level(0).g, band = pow(abs(a.sub(b)).mul(-3.4).add(1).max(0), 3), ray = texture(n, vec2(atan(dir.z, dir.x).mul(2.2), time.mul(.004))).level(0).b.mul(1.1).add(.35), y = dir.y; out = out.add(mix(vec3(...(m.aurA || [.04, .9, .42])), vec3(...(m.aurB || [.5, .12, .95])), smoothstep(.16, .62, y)).mul(band).mul(ray).mul(smoothstep(.03, .2, y)).mul(smoothstep(1, .35, y)).mul(aur)) }
    return out.mul(flash.mul(9).add(1)).add(vec3(.3, .36, .55).mul(flash).mul(.16))
  })
  const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }), dir = normalize(positionWorld.sub(cameraPosition)), low = smoothstep(.0, .22, dir.y).oneMinus(), amb = uniform(new THREE.Vector3(...m.fog).multiplyScalar(info.median * 2.1 * (m.background ?? 1)))
  const sd = saturate(dot(dir, uSun)), disc = smoothstep(.99985, .99996, sd).mul(60 * Math.min(1, m.sun * .8))
  mat.colorNode = vec4(mix(skyColor(dir), amb, low.mul(low).mul(.75))
    .add(m.level ? (m.moon ? vec3(.86, .93, 1).mul(smoothstep(.99955, .99966, sd).mul(texture(noiseTexture(), dir.xy.mul(3.1)).level(0).r.mul(1.1).add(.5)).mul(2.6 * m.moon).add(pow(sd, 900).mul(.32 * m.moon)).add(pow(sd, 60).mul(.05 * m.moon))) : vec3(0)) : uGlow.mul(disc).add(uGlow.mul(pow(sd, 260).mul(1.4 * Math.min(1, m.sun))))), 1)
  const dome = new THREE.Mesh(new THREE.SphereGeometry(4500, 48, 24), mat); dome.frustumCulled = false; dome.renderOrder = -10; dome.castShadow = dome.receiveShadow = false; dome.onBeforeRender = (r, s, cam) => {}; scene.add(dome)
  const light = new THREE.DirectionalLight(new THREE.Color().setRGB(...m.sunTint), Math.min(sunE, 9)); light.castShadow = true; scene.add(light, light.target)
  return { flash, mood: m, dome, light, sunDir, fogColor: amb, glow: uGlow, sun: uSun, info, night: m.night || 0, dispose() { scene.remove(dome, light, light.target); eq.dispose() } }
}
