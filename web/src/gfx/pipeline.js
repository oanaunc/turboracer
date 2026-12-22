import * as THREE from 'three/webgpu'
import { pass, mrt, output, normalView, velocity, uniform, vec2, vec3, vec4, float, Fn, Loop, int, screenUV, texture, mix, smoothstep, dot, exp, max, min, pow, saturate, length, getViewPosition, cameraProjectionMatrixInverse, renderOutput, interleavedGradientNoise, screenCoordinate, time, select, packNormalToRGB, unpackRGBToNormal, sample, fract, luminance, uv, cameraWorldMatrix, rtt } from 'three/tsl'
import { ao } from 'three/addons/tsl/display/GTAONode.js'
import { taau } from 'three/addons/tsl/display/TAAUNode.js'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js'
import { tier } from './tier.js'
export function shadows(sky, camera, renderer) {
  const l = sky.light, s = l.shadow; l.position.copy(sky.sunDir).multiplyScalar(400); s.mapSize.set(tier.shadow, tier.shadow); s.camera.near = 1; s.camera.far = 1400; s.bias = -.00012; s.normalBias = .045; s.radius = 1.6; s.intensity = 1
  const csm = new CSMShadowNode(l, { cascades: tier.cascades, maxFar: tier.shadowFar, mode: 'custom', lightMargin: 320, customSplitsCallback: (n, near, far, out) => { const f = n === 2 ? [.18] : n === 3 ? [.07, .3] : [.045, .14, .42]; f.forEach(v => out.push(v)); out.push(1) } }); csm.fade = true; csm._init({ camera, renderer }); s.shadowNode = csm; return csm
}
// Scene -> ambient occlusion -> aerial haze -> temporal upscaling -> motion blur -> lens and film.
export function createPipeline(renderer, scene, camera) {
  const p = new THREE.RenderPipeline(renderer); p.outputColorTransform = false
  const u = { fog: uniform(new THREE.Vector3(.6, .7, .85)), glow: uniform(new THREE.Vector3(1, .9, .7)), sun: uniform(new THREE.Vector3(0, 1, 0)), density: uniform(.0005), height: uniform(100), base: uniform(0), exposure: uniform(1), blur: uniform(1), boost: uniform(0), fade: uniform(1), inv: uniform(new THREE.Matrix4()), world: uniform(new THREE.Matrix4()), eye: uniform(new THREE.Vector3()), focus: uniform(vec2(0).value || new THREE.Vector2(0, 0)), saturation: uniform(1.08), contrast: uniform(1.06), warmth: uniform(0) }
  const scenePass = pass(scene, camera); scenePass.setResolutionScale(tier.scale)
  scenePass.setMRT(mrt({ output, normal: packNormalToRGB(normalView), velocity })); const nt = scenePass.getTexture('normal'); nt.type = THREE.UnsignedByteType
  const color = scenePass.getTextureNode('output'), depth = scenePass.getTextureNode('depth'), vel = scenePass.getTextureNode('velocity'), normal = scenePass.getTextureNode('normal')
  let aoTex = null
  if (tier.ao) { const g = ao(depth, sample(uvn => unpackRGBToNormal(normal.sample(uvn).rgb)), camera); g.resolutionScale = .5; g.radius.value = 1.1; g.thickness.value = 1.2; g.distanceExponent.value = 1.2; g.scale.value = 1.15; g.samples.value = tier.name === 'ultra' ? 16 : 10; g.useTemporalFiltering = true; aoTex = g.getTextureNode() }
  const lit = Fn(() => {
    const c = color.rgb.min(14).toVar(), d = depth.r, view = getViewPosition(screenUV, d, u.inv), dist = length(view), sky = d.greaterThanEqual(.999999)
    if (aoTex) { const a = aoTex.sample(screenUV).r; const lum = luminance(c); c.mulAssign(select(sky, float(1), mix(a, 1, saturate(lum.sub(.55).mul(.9)).mul(.6)).mul(1).add(smoothstep(60, 180, dist).mul(a.oneMinus())))) }
    // Height-weighted haze with forward scattering toward the sun.
    const wp = u.world.mul(vec4(view, 1)).xyz, dir = wp.sub(u.eye).div(dist.max(.001)), mid = max(wp.y.add(u.eye.y).mul(.5).sub(u.base), 0), od = dist.mul(u.density).mul(exp(mid.negate().div(u.height))), f = exp(od.negate()).oneMinus(), g = pow(saturate(dot(dir, u.sun)), 7), haze = mix(u.fog, u.glow.mul(length(u.fog)).mul(1.5), g.mul(.75))
    return vec4(select(sky, c, mix(c, haze, f)), 1)
  })()
  const resolved = taau(rtt(lit, null, null, { resolutionScale: tier.scale, depthBuffer: false }), depth, vel, camera), tex = resolved.getTextureNode()
  const moved = Fn(() => {
    // Streaks lengthen toward the frame edge; the car itself has almost no screen velocity.
    const st = screenUV, v = vel.sample(st).xy.mul(vec2(.5, -.5)).mul(u.blur), l = length(v), k = v.mul(min(float(.055).div(l.max(1e-5)), 1)), n = interleavedGradientNoise(screenCoordinate.xy).sub(.5), acc = vec3(0).toVar(), w = float(0).toVar(), N = tier.blur
    Loop({ start: int(0), end: int(N), type: 'int', condition: '<' }, ({ i }) => { const o = float(i).add(n).add(.5).div(N).sub(.5), p2 = st.add(k.mul(o)), other = length(vel.sample(p2).xy.mul(vec2(.5, -.5)).mul(u.blur)), ok = smoothstep(0, 1, other.add(.0006).div(l.max(.0006))).max(.02); acc.addAssign(tex.sample(p2).rgb.mul(ok)); w.addAssign(ok) })
    return vec4(max(acc.div(w), 0), 1)
  })()
  const glow = bloom(tex, .11, .7, 1.6)
  const film = Fn(() => {
    const st = screenUV, q = st.sub(.5), r2 = dot(q, q), c = moved.rgb.toVar(); c.addAssign(glow.rgb)
    c.mulAssign(u.exposure).mulAssign(mix(1, .74, smoothstep(.12, .62, r2)))
    // Filmic curve per channel with a soft shoulder (Hable/ACES family), then a light grade.
    const x = c.mul(.62), t = x.mul(x.mul(2.51).add(.03)).div(x.mul(x.mul(2.43).add(.59)).add(.14)).clamp(0, 1), l = luminance(t), g = mix(vec3(l), t, u.saturation).max(0), k = pow(g, vec3(1 / 2.2)), e = mix(k, k.mul(k).mul(k.mul(-2).add(3)), u.contrast.sub(1).mul(2)), w = e.mul(vec3(float(1).add(u.warmth), 1, float(1).sub(u.warmth)))
    const grain = fract(interleavedGradientNoise(screenCoordinate.xy.add(fract(time.mul(7.13)).mul(131))).add(.5)).sub(.5).mul(.016)
    return vec4(w.add(grain).mul(u.fade), 1)
  })()
  p.outputNode = film
  return { p, u, scenePass, setSky(s) { u.fog.value.copy(s.fogColor.value); u.glow.value.copy(s.glow.value); u.sun.value.copy(s.sunDir); u.density.value = s.mood.density; u.height.value = s.mood.height; u.exposure.value = s.mood.exposure }, render() { camera.updateMatrixWorld(); u.inv.value.copy(camera.projectionMatrixInverse); u.world.value.copy(camera.matrixWorld); u.eye.value.setFromMatrixPosition(camera.matrixWorld); p.render() } }
}
