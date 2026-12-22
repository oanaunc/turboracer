import * as THREE from 'three/webgpu'
import { pass, mrt, output, normalView, velocity, uniform, vec2, vec3, vec4, float, Fn, Loop, int, screenUV, texture, mix, smoothstep, dot, exp, max, min, pow, saturate, length, getViewPosition, cameraProjectionMatrixInverse, renderOutput, interleavedGradientNoise, screenCoordinate, time, select, packNormalToRGB, unpackRGBToNormal, sample, fract, luminance, uv, cameraWorldMatrix, rtt, If, Break, normalize, reflect, cos } from 'three/tsl'
import { ao } from 'three/addons/tsl/display/GTAONode.js'
import { taau } from 'three/addons/tsl/display/TAAUNode.js'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js'
import { noiseTexture } from './noise.js'
import { tier } from './tier.js'
export function shadows(sky, camera, renderer) {
  const l = sky.light, s = l.shadow; l.position.copy(sky.sunDir).multiplyScalar(400); s.mapSize.set(tier.shadow, tier.shadow); s.camera.near = 1; s.camera.far = 1400; s.bias = -.00012; s.normalBias = .045; s.radius = 1.6; s.intensity = 1
  const csm = new CSMShadowNode(l, { cascades: tier.cascades, maxFar: tier.shadowFar, mode: 'custom', lightMargin: 320, customSplitsCallback: (n, near, far, out) => { const f = n === 1 ? [] : n === 2 ? [.18] : n === 3 ? [.07, .3] : [.045, .14, .42]; f.forEach(v => out.push(v)); out.push(1) } }); csm.fade = true; csm._init({ camera, renderer }); s.shadowNode = csm; return csm
}
// Scene -> ambient occlusion -> aerial haze -> temporal upscaling -> motion blur -> lens and film.
export function createPipeline(renderer, scene, camera, cond = {}, map = null) {
  const p = new THREE.RenderPipeline(renderer); p.outputColorTransform = false
  const u = { fog: uniform(new THREE.Vector3(.6, .7, .85)), glow: uniform(new THREE.Vector3(1, .9, .7)), sun: uniform(new THREE.Vector3(0, 1, 0)), density: uniform(.0005), height: uniform(100), base: uniform(0), exposure: uniform(1), blur: uniform(1), boost: uniform(0), fade: uniform(1), layer: uniform(0), layerHeight: uniform(10), inv: uniform(new THREE.Matrix4()), proj: uniform(new THREE.Matrix4()), up: uniform(new THREE.Vector3(0, 1, 0)), world: uniform(new THREE.Matrix4()), eye: uniform(new THREE.Vector3()), focus: uniform(vec2(0).value || new THREE.Vector2(0, 0)), saturation: uniform(1.08), contrast: uniform(1.06), warmth: uniform(0), car: uniform(new THREE.Vector3()), face: uniform(new THREE.Vector3(0, 0, 1)), beam: uniform(0), stop: uniform(0) }
  const scenePass = pass(scene, camera); scenePass.setResolutionScale(tier.scale)
  // Rain and halos blend into these too; without a blend mode they would punch zeroed holes in them.
  const targets = mrt({ output, normal: vec4(packNormalToRGB(normalView), 0), velocity }); for (const n of ['normal', 'velocity']) targets.setBlendMode(n, new THREE.BlendMode(THREE.MaterialBlending)); scenePass.setMRT(targets); const nt = scenePass.getTexture('normal'); nt.type = THREE.UnsignedByteType
  const color = scenePass.getTextureNode('output'), depth = scenePass.getTextureNode('depth'), vel = scenePass.getTextureNode('velocity'), normal = scenePass.getTextureNode('normal')
  let aoTex = null
  if (tier.ao) { const g = ao(depth, sample(uvn => unpackRGBToNormal(normal.sample(uvn).rgb)), camera); g.resolutionScale = .5; g.radius.value = 1.1; g.thickness.value = 1.2; g.distanceExponent.value = 1.2; g.scale.value = 1.15; g.samples.value = tier.name === 'ultra' ? 16 : 10; g.useTemporalFiltering = true; aoTex = g.getTextureNode() }
  const lit = Fn(() => {
    const c = color.rgb.min(14).toVar(), d = depth.r, view = getViewPosition(screenUV, d, u.inv), dist = length(view), sky = d.greaterThanEqual(.999999)
    if (aoTex) { const a = aoTex.sample(screenUV).r; const lum = luminance(c); c.mulAssign(select(sky, float(1), mix(a, 1, saturate(lum.sub(.55).mul(.9)).mul(.6)).mul(1).add(smoothstep(60, 180, dist).mul(a.oneMinus())))) }
    // Wet ground mirrors what is on screen; anything off screen keeps the sky reflection it already has.
    if (cond.wet && tier.ao) {
      const N4 = normal.sample(screenUV), amt = N4.a
      If(amt.greaterThan(.04).and(sky.not()), () => {
        const n = normalize(unpackRGBToNormal(N4.rgb)), I = normalize(view), j = interleavedGradientNoise(screenCoordinate.xy.add(fract(time.mul(5.31)).mul(97))), j2 = fract(j.mul(7.77)), R = normalize(reflect(I, n).add(u.up.mul(j.sub(.5)).mul(mix(.22, .03, amt)))), F = pow(saturate(dot(I, n).add(1)), 4).mul(.9).add(.05), hit = vec3(0).toVar(), got = float(0).toVar(), t = float(.25).toVar()
        Loop({ start: int(0), end: int(26), type: 'int', condition: '<' }, () => {
          const s0 = t.mul(j2.mul(.24).add(1)), q = view.add(R.mul(s0)), h = u.proj.mul(vec4(q, 1)), st = h.xy.div(h.w).mul(vec2(.5, -.5)).add(.5)
          If(h.w.lessThan(.1).or(st.x.lessThan(0)).or(st.x.greaterThan(1)).or(st.y.lessThan(0)).or(st.y.greaterThan(1)), () => { Break() })
          const dz = depth.sample(st).r, z = getViewPosition(st, dz, u.inv).z, gap = z.sub(q.z)
          If(gap.greaterThan(.02).and(gap.lessThan(s0.mul(.3).add(.35))).and(dz.lessThan(.99999)), () => { hit.assign(color.sample(st).rgb.min(9)); got.assign(smoothstep(0, .08, st.x).mul(smoothstep(1, .92, st.x)).mul(smoothstep(0, .06, st.y))); Break() })
          t.mulAssign(1.235)
        })
        c.assign(mix(c, hit, got.mul(F).mul(amt)))
      })
    }
    // Lamps, signs and headlights light the damp air: a few steps along the ray through the same map that lights the ground.
    if (map && cond.mist) {
      const wp0 = u.world.mul(vec4(view, 1)).xyz, dir0 = wp0.sub(u.eye).div(dist.max(.001)), end = min(dist, 95), N = tier.small ? 6 : 11, jit = fract(interleavedGradientNoise(screenCoordinate.xy).add(fract(time.mul(7.77)))), sum = vec3(0).toVar()
      Loop({ start: int(0), end: int(N), type: 'int', condition: '<' }, ({ i }) => {
        const k = float(i).add(jit).div(N), t = end.mul(pow(k, 1.5)), w = end.mul(1.5 / N).mul(pow(k, .5)), q = u.eye.add(dir0.mul(t)), L = texture(map.t, q.xz.div(map.R).mul(.5).add(.5)).level(0), bank = texture(noiseTexture(), q.xz.mul(.012).add(vec2(time.mul(.006), q.y.mul(.03)))).level(0).g.mul(1.7).add(.15), o = q.sub(u.car), a = dot(o, u.face), side = length(o.sub(u.face.mul(a))), cone = side.div(a.mul(.2).add(.55)), head = exp(cone.mul(cone).negate()).mul(smoothstep(1.6, 2.6, a)).div(a.mul(.1).add(1).pow(2)).mul(u.beam), r = length(o.add(u.face.mul(2.6))), tail = u.stop.div(r.mul(r).mul(1.6).add(1))
        sum.addAssign(max(mix(vec3(luminance(L.rgb)), L.rgb, 1.55), 0).mul(exp(max(q.y.sub(L.a), 0).div(6.5).negate())).add(vec3(1, .92, .78).mul(head)).add(vec3(1, .05, .03).mul(tail)).mul(bank).mul(w).mul(exp(t.mul(-.013))))
      })
      c.addAssign(sum.mul(.02 * cond.mist))
    }
    // The menu scenes describe their own lit air: light scattered toward the eye at a point.
    if (cond.air) {
      const wa = u.world.mul(vec4(view, 1)).xyz, da = wa.sub(u.eye).div(dist.max(.001)), end = min(dist, cond.reach || 30), N = tier.small ? 9 : 18, jit = fract(interleavedGradientNoise(screenCoordinate.xy).add(fract(time.mul(7.77)))), sum = vec3(0).toVar()
      Loop({ start: int(0), end: int(N), type: 'int', condition: '<' }, ({ i }) => { sum.addAssign(cond.air(u.eye.add(da.mul(end.mul(float(i).add(jit)).div(N))))) })
      c.assign(c.mul(exp(end.mul(-(cond.dim || 0)))).add(sum.mul(end).div(N)))
    }
    // Height-weighted haze with forward scattering toward the sun.
    const wp = u.world.mul(vec4(view, 1)).xyz, dir = wp.sub(u.eye).div(dist.max(.001)), mid = max(wp.y.add(u.eye.y).mul(.5).sub(u.base), 0), od = max(dist.sub(28), 0).mul(u.density).mul(exp(mid.negate().div(u.height))), bank = texture(noiseTexture(), wp.xz.mul(.0035).add(time.mul(.002))).g.mul(1.5).add(.2), low = max(dist.sub(14), 0).min(900).mul(u.layer).mul(exp(max(min(wp.y, u.eye.y).add(max(wp.y.sub(u.eye.y), 0).mul(.3)).sub(u.base), 0).div(u.layerHeight).negate())).mul(bank), f = exp(od.add(low).negate()).oneMinus(), g = pow(saturate(dot(dir, u.sun)), 7), haze = mix(u.fog, u.glow.mul(length(u.fog)).mul(1.5), g.mul(.75))
    return vec4(select(sky, c, mix(c, haze, f)), 1)
  })()
  const resolved = taau(rtt(lit, null, null, { resolutionScale: tier.scale, depthBuffer: false }), depth, vel, camera), tex = resolved.getTextureNode()
  // Earlier frames are always reused and kept honest by colour clipping alone. The stock "thin feature lock" held stale pixels on the car: dashed edges and smears.
  resolved.depthThreshold = -1; resolved.edgeDepthDiff = -1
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
    const x = max(c.mul(.64).sub(.0045), 0), t = x.mul(x.mul(2.51).add(.03)).div(x.mul(x.mul(2.43).add(.59)).add(.14)).clamp(0, 1), l = luminance(t), g = mix(vec3(l), t, u.saturation).max(0), k = pow(g, vec3(1 / 2.2)), e = mix(k, k.mul(k).mul(k.mul(-2).add(3)), u.contrast.sub(1).mul(2)), w = e.mul(vec3(float(1).add(u.warmth), 1, float(1).sub(u.warmth)))
    const grain = fract(interleavedGradientNoise(screenCoordinate.xy.add(fract(time.mul(7.13)).mul(131))).add(.5)).sub(.5).mul(.016)
    return vec4(w.add(grain).mul(u.fade), 1)
  })()
  p.outputNode = film
  return { p, u, scenePass, setSky(s) { u.fog.value.copy(s.fogColor.value); u.glow.value.copy(s.glow.value); u.sun.value.copy(s.sunDir); u.density.value = s.mood.density; u.height.value = s.mood.height; u.exposure.value = s.mood.exposure; u.layer.value = s.mood.layer; u.layerHeight.value = s.mood.layerHeight; u.saturation.value = s.mood.saturation; u.contrast.value = s.mood.contrast; u.warmth.value = s.mood.warmth }, render() { camera.updateMatrixWorld(); u.inv.value.copy(camera.projectionMatrixInverse); u.world.value.copy(camera.matrixWorld); u.proj.value.copy(camera.projectionMatrix); u.up.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse); u.eye.value.setFromMatrixPosition(camera.matrixWorld); p.render() } }
}
