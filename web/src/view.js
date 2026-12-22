import * as THREE from 'three/webgpu'
import { tier } from './gfx/tier.js'
import { lean } from './gfx/lean.js'
export async function view() {
  const q = new URLSearchParams(location.search), renderer = new THREE.WebGPURenderer({ canvas: document.getElementById('view'), antialias: false, powerPreference: 'high-performance', forceWebGL: q.has('webgl') }); await renderer.init(); if (q.get('lean') !== '0') lean(renderer); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping; if (tier.small) renderer.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.material.id - b.material.id || a.z - b.z); // same surface back to back: far fewer switches
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace
  // Pixel budget per device, then trimmed further if frames run long. Never raised again mid-race, so it cannot flicker.
  let trim = 1, slow = 0, t0 = 0, n = 0, run = () => {}; const fit = (camera, changed) => { run = () => { const w = innerWidth, h = innerHeight, r = Math.min(devicePixelRatio, Math.sqrt(tier.maxPixels / (w * h))) * trim; renderer.setPixelRatio(r); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); changed?.() }; addEventListener('resize', run); run() }
  const pace = now => { n++; if (now - t0 < 2000) return; const ms = (now - t0) / n; if (t0 && !document.hidden) { slow = ms > 21 && ms < 400 ? slow + 1 : 0; if (slow >= 2 && trim > .62) { trim *= .86; slow = -1; run() } } t0 = now; n = 0 }; return { renderer, fit, pace, get trim() { return trim } }
}
