import * as THREE from 'three/webgpu'
import { Fn, texture, uniform, vec2, vec3, vec4, float, positionWorld, cameraPosition, normalize, atan, acos, mix, smoothstep, dot, max, pow, saturate, PI } from 'three/tsl'
import { base, json, texture as load, binary } from './assets.js'
// One light setup per district. `turn` rotates the photographed sky so the sun
// rakes across the road; ground is the average colour that bounces back up.
export const MOODS = {
  coast: { sky: 'kloofendal_48d_partly_cloudy', turn: 2.4, exposure: 1.0, sun: 1.55, sunTint: [1, .93, .82], elevation: .52, ground: [.13, .13, .07], fog: [.55, .69, .86], density: .00042, height: 90, glow: [1, .87, .68], env: 1.15 },
  city: { sky: 'kloofendal_48d_partly_cloudy', turn: .7, exposure: 1.0, sun: 1.5, sunTint: [1, .92, .8], elevation: .6, ground: [.16, .16, .16], fog: [.58, .69, .82], density: .0006, height: 110, glow: [1, .88, .7], env: 1.15 },
  canyon: { sky: 'qwantani_late_afternoon', turn: 1.2, exposure: 1.0, sun: 1.0, sunTint: [1, .86, .68], elevation: .4, ground: [.3, .15, .08], fog: [.78, .62, .5], density: .00055, height: 140, glow: [1, .74, .46], env: 1.2 },
  summit: { sky: 'kloofendal_43d_clear', turn: 2.9, exposure: 1.0, sun: 1.0, sunTint: [1, .93, .82], elevation: .47, ground: [.1, .12, .07], fog: [.5, .64, .84], density: .00038, height: 200, glow: [1, .88, .7], env: 1.2 },
  night: { sky: 'qwantani_night', turn: 0, exposure: 1.25, sun: .1, sunTint: [.55, .68, 1], elevation: .6, ground: [.05, .05, .06], fog: [.035, .045, .075], density: .0009, height: 70, glow: [.2, .22, .32], env: .09, night: 1, background: .035 },
  dusk: { sky: 'qwantani_sunset', turn: 1.0, exposure: 1.05, sun: .7, sunTint: [1, .8, .62], elevation: .17, ground: [.13, .1, .08], fog: [.66, .47, .42], density: .0007, height: 110, glow: [1, .55, .28], env: .9, night: .45 }
}
export async function createSky(renderer, scene, mood) {
  const m = MOODS[mood], all = await json('skies/skies.json'), info = all[m.sky], [img, env] = await Promise.all([load(`skies/${m.sky}.webp`, { mip: false }), binary(`skies/${m.sky}.env`)])
  img.wrapT = THREE.ClampToEdgeWrapping
  // Sun azimuth follows the photograph; its height can be art directed.
  const d = new THREE.Vector3(...info.dir); if (d.lengthSq() < .1) d.set(.6, .5, .5); const az = Math.atan2(d.z, d.x) + m.turn, el = m.elevation, sunDir = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize()
  // Reflection environment: photographed sky above, lit ground below.
  const W = 256, H = 128, src = new Float32Array(env), data = new Float32Array(W * H * 4), shift = Math.round(m.turn / (Math.PI * 2) * W), sunE = Math.max(...info.sun) * m.sun, sky = [0, 0, 0]
  for (let i = 0; i < W * 40; i++) for (let j = 0; j < 3; j++) sky[j] += src[i * 3 + j] / (W * 40)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = ((H - 1 - y) * W + x) * 4, s = (y * W + ((x - shift) % W + W) % W) * 3, below = Math.min(1, Math.max(0, (y - H / 2 + 1) / 5))
    for (let j = 0; j < 3; j++) { const g = m.ground[j] * (sky[j] * 2.4 + sunE * m.sunTint[j] * Math.sin(el) / Math.PI * 1.1) * (m.night ? .6 : 1); data[o + j] = src[s + j] * (1 - below) + g * below }
    data[o + 3] = 1
  }
  const eq = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType); eq.mapping = THREE.EquirectangularReflectionMapping; eq.minFilter = eq.magFilter = THREE.LinearFilter; eq.wrapS = THREE.RepeatWrapping; eq.needsUpdate = true
  scene.environment = eq; scene.environmentIntensity = m.env
  const top = info.top * (m.background ?? 1), turn = m.turn / (Math.PI * 2), uSun = uniform(sunDir), uFog = uniform(new THREE.Vector3(...m.fog)), uGlow = uniform(new THREE.Vector3(...m.glow))
  const skyColor = Fn(([dir]) => {
    const u = atan(dir.z, dir.x).div(PI.mul(2)).add(.5).sub(turn), v = acos(dir.y.clamp(-1, 1)).div(PI).div(info.h), c = img && texture(img, vec2(u, float(1).sub(v))).level(0).rgb
    return pow(c, vec3(2.6)).mul(top)
  })
  const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }), dir = normalize(positionWorld.sub(cameraPosition)), low = smoothstep(.0, .22, dir.y).oneMinus(), amb = uniform(new THREE.Vector3(...m.fog).multiplyScalar(info.median * 2.1 * (m.background ?? 1)))
  const sd = saturate(dot(dir, uSun)), disc = m.night === 1 ? float(0) : smoothstep(.99985, .99996, sd).mul(60)
  mat.colorNode = vec4(mix(skyColor(dir), amb, low.mul(low).mul(.75)).add(uGlow.mul(disc)).add(uGlow.mul(pow(sd, 260).mul(m.night === 1 ? 0 : 1.4))), 1)
  const dome = new THREE.Mesh(new THREE.SphereGeometry(4500, 48, 24), mat); dome.frustumCulled = false; dome.renderOrder = -10; dome.castShadow = dome.receiveShadow = false; dome.onBeforeRender = (r, s, cam) => {}; scene.add(dome)
  const light = new THREE.DirectionalLight(new THREE.Color().setRGB(...m.sunTint), m.night === 1 ? .16 : sunE); light.castShadow = true; scene.add(light, light.target)
  return { mood: m, dome, light, sunDir, fogColor: amb, glow: uGlow, sun: uSun, info, night: m.night || 0, dispose() { scene.remove(dome, light, light.target); eq.dispose() } }
}
