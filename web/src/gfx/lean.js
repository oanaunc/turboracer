// Phones spend most of a frame handing small blocks of values to the graphics driver, not on pixels.
// three.js uploads every changed stretch of a block separately, and some blocks even when nothing changed.
// Here each block goes up at most once, in one piece, and only when its contents differ.
export function lean(renderer) {
  const b = renderer.backend, gl = b.gl; if (!b.isWebGLBackend) return; const seen = new WeakMap(), whole = b.updateBinding
  b.updateBinding = function (x) {
    if (!(x.isUniformsGroup || x.isUniformBuffer)) return whole.call(this, x); const a = x.buffer, now = a instanceof Float32Array ? a : null; if (!now) return whole.call(this, x)
    const bits = new Uint32Array(now.buffer, now.byteOffset, now.length), was = seen.get(x), at = this.get(x).bufferGPU; let i = 0, j = bits.length - 1
    if (was && was.at === at && was.v.length === bits.length) { const v = was.v; while (i <= j && v[i] === bits[i]) i++; if (i > j) return; while (v[j] === bits[j]) j--; v.set(bits.subarray(i, j + 1), i) } else seen.set(x, { at, v: bits.slice() })
    gl.bindBuffer(gl.UNIFORM_BUFFER, at); gl.bufferSubData(gl.UNIFORM_BUFFER, i * 4, now, i, j - i + 1)
  }
}
