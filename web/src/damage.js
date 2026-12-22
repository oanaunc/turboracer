import * as THREE from 'three/webgpu'
// Body panels that crumple where they were struck and carry scratches there, until the car is repaired.
export class Damage {
  constructor(car) {
    this.car = car; this.parts = []; this.dirty = false; car.group.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(car.shell.matrixWorld).invert()
    // Painted wheel parts never dent, but their paint still looks for the scratch amount.
    car.group.traverse(o => { if (o.isMesh && !o.geometry.attributes.scar) o.geometry.setAttribute('scar', new THREE.BufferAttribute(new Float32Array(o.geometry.attributes.position.count), 1)) })
    car.shell.traverse(o => {
      if (!o.isMesh) return; const src = o.geometry, n = src.attributes.position.count, p = new Float32Array(n * 3), m = new Float32Array(n * 3), P = src.attributes.position, N = src.attributes.normal; for (let i = 0; i < n; i++) { p[i * 3] = P.getX(i); p[i * 3 + 1] = P.getY(i); p[i * 3 + 2] = P.getZ(i); m[i * 3] = N.getX(i); m[i * 3 + 1] = N.getY(i); m[i * 3 + 2] = N.getZ(i) }
      const g = new THREE.BufferGeometry(); for (const k in src.attributes) if (k !== 'position' && k !== 'normal' && k !== 'scar') g.setAttribute(k, src.attributes[k]); g.setIndex(src.index); g.setAttribute('position', new THREE.BufferAttribute(p.slice(), 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.slice(), 3)); g.setAttribute('scar', new THREE.BufferAttribute(new Float32Array(n), 1)); g.groups = src.groups; g.boundingSphere = src.boundingSphere; o.geometry = g; this.parts.push({ g, p, m, n, M: new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld) })
    })
  }
  // at and dir are in the car's own space: metres, dir pointing into the body.
  dent(at, dir, force) {
    const depth = Math.min(.24, .02 + force * .008), rad = Math.min(1.25, .45 + force * .03), w = [dir[0] * depth, dir[1] * depth, dir[2] * depth], ph = Math.random() * 9
    for (const q of this.parts) {
      const e = q.M.elements, sx = Math.hypot(e[0], e[1], e[2]) || 1, P = q.g.attributes.position.array, N = q.g.attributes.normal.array, S = q.g.attributes.scar.array, I = new THREE.Matrix4().copy(q.M).invert().elements, dx = I[0] * w[0] + I[4] * w[1] + I[8] * w[2], dy = I[1] * w[0] + I[5] * w[1] + I[9] * w[2], dz = I[2] * w[0] + I[6] * w[1] + I[10] * w[2], l = Math.hypot(dx, dy, dz) || 1, ux = dx / l, uy = dy / l, uz = dz / l; let hit = false
      for (let i = 0; i < q.n; i++) {
        const j = i * 3, x = P[j], y = P[j + 1], z = P[j + 2], X = e[0] * x + e[4] * y + e[8] * z + e[12] - at[0], Y = e[1] * x + e[5] * y + e[9] * z + e[13] - at[1], Z = e[2] * x + e[6] * y + e[10] * z + e[14] - at[2], d2 = (X * X + Y * Y * 1.6 + Z * Z) / (rad * rad); if (d2 >= 1) continue
        hit = true; const a = 1 - d2, r1 = Math.sin(X * 7.3 + Z * 5.1 + ph), r2 = Math.sin(Y * 9.7 - Z * 6.3 + ph * 2), k = a * a * (.62 + .22 * r1 + .16 * r2); P[j] += dx * k; P[j + 1] += dy * k; P[j + 2] += dz * k; S[i] = Math.min(1, S[i] + a * Math.min(1, force / 16))
        // Tilt the normal by the slope of the displacement.
        const b = -4 * a / (rad * rad) * .62, c1 = a * a * .22 * Math.cos(X * 7.3 + Z * 5.1 + ph), c2 = a * a * .16 * Math.cos(Y * 9.7 - Z * 6.3 + ph * 2), gx = b * X + c1 * 7.3, gy = b * Y * 1.6 + c2 * 9.7, gz = b * Z + c1 * 5.1 - c2 * 6.3, nd = (N[j] * ux + N[j + 1] * uy + N[j + 2] * uz) * depth, lx = (e[0] * gx + e[1] * gy + e[2] * gz) / sx, ly = (e[4] * gx + e[5] * gy + e[6] * gz) / sx, lz = (e[8] * gx + e[9] * gy + e[10] * gz) / sx; let a0 = N[j] - lx * nd, a1 = N[j + 1] - ly * nd, a2 = N[j + 2] - lz * nd; const h = Math.hypot(a0, a1, a2) || 1; N[j] = a0 / h; N[j + 1] = a1 / h; N[j + 2] = a2 / h
      }
      if (hit) { q.g.attributes.position.needsUpdate = q.g.attributes.normal.needsUpdate = q.g.attributes.scar.needsUpdate = true; q.dirty = this.dirty = true }
    }
  }
  repair() { if (!this.dirty) return; for (const q of this.parts) { if (!q.dirty) continue; q.dirty = false; q.g.attributes.position.array.set(q.p); q.g.attributes.normal.array.set(q.m); q.g.attributes.scar.array.fill(0); for (const k of ['position', 'normal', 'scar']) q.g.attributes[k].needsUpdate = true } this.dirty = false }
}
