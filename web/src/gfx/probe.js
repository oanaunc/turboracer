import * as THREE from 'three/webgpu'
// A small live reflection of the surroundings, one cube face per frame, then blurred for rough surfaces.
export function createProbe(renderer, scene, hide = () => []) {
  const rt = new THREE.CubeRenderTarget(160, { type: THREE.HalfFloatType, generateMipmaps: false }), cam = new THREE.CubeCamera(1.2, 2500, rt), gen = new THREE.PMREMGenerator(renderer), out = [null, null]; scene.add(cam); let face = 0, k = 0, ready = false
  const one = f => { const t = renderer.getRenderTarget(), hidden = hide().filter(o => o.visible); hidden.forEach(o => o.visible = false); if (cam.coordinateSystem !== renderer.coordinateSystem) { cam.coordinateSystem = renderer.coordinateSystem; cam.updateCoordinateSystem() } renderer.setRenderTarget(rt, f); renderer.render(scene, cam.children[f]); renderer.setRenderTarget(t); hidden.forEach(o => o.visible = true) }
  // Prepares every material for the reflection pictures without holding up the page.
  const warm = async () => { const t = renderer.getRenderTarget(); if (cam.coordinateSystem !== renderer.coordinateSystem) { cam.coordinateSystem = renderer.coordinateSystem; cam.updateCoordinateSystem() } cam.updateMatrixWorld(true); renderer.setRenderTarget(rt, 0); const p = renderer.compileAsync(scene, cam.children[0]); renderer.setRenderTarget(t); await p }
  return { warm, texture: () => out[k]?.texture, update(p, all) { if (face === 0 || all) { cam.position.copy(p); cam.updateMatrixWorld(true) } if (all) { for (let i = 0; i < 6; i++) one(i); face = 0 } else { one(face); face = (face + 1) % 6; if (face) return false } k = out[0] ? 0 : 0; out[k] = gen.fromCubemap(rt.texture, out[k]); ready = true; return ready } }
}
