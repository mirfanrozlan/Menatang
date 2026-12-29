export function monitor() {
  let draws = 0,
    tri = 0,
    seed = 422
  let weather = false
  Math.random = () => {
    // Next random choice after filling the Three.js forest is rain vs clear.
    if (window.rancher?.wilds?.length !== 22) weather = false
    else if (!weather) {
      weather = true
      return 0.81
    }
    return (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  }
  const request = window.requestAnimationFrame.bind(window)
  // Sample only callbacks that actually draw. Query in a separate pass so
  // readbacks don't distort the frame interval sample.
  window.requestAnimationFrame = (fn) =>
    request((t) => {
      const probe = window.probe
      if (!probe || fn.name === 'step') return fn(t)
      const { gl, ext, pending } = probe
      const q = gl.createQuery(),
        start = draws
      gl.beginQuery(ext.TIME_ELAPSED_EXT, q)
      try {
        return fn(t)
      } finally {
        gl.endQuery(ext.TIME_ELAPSED_EXT)
        if (draws > start) pending.push(q)
        else gl.deleteQuery(q)
      }
    })
  // Include shadow, postprocessing and instanced passes on both engines.
  const proto = WebGL2RenderingContext.prototype
  for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    const old = proto[name]
    proto[name] = function (...args) {
      if (!window.firstDraw) window.firstDraw = performance.now()
      draws++
      if (args[0] === this.TRIANGLES)
        tri += (args[name.startsWith('drawArrays') ? 2 : 1] * (name.endsWith('Instanced') ? args.at(-1) : 1)) / 3
      return old.apply(this, args)
    }
  }
  window.take = () => {
    const pair = { draws, tri }
    draws = tri = 0
    return pair
  }
  window.testFrames = (n) =>
    new Promise((done) => {
      const next = () => (--n ? requestAnimationFrame(next) : done())
      requestAnimationFrame(next)
    })
}
export async function measure(page, quick = false) {
  return page.evaluate(
    async (count) => {
      await window.testFrames(count < 30 ? 6 : 60)
      const intervals = [],
        calls = [],
        triangles = []
      let prev = 0
      await new Promise((done) => {
        function step(t) {
          const { draws, tri } = window.take()
          if (prev) {
            intervals.push(t - prev)
            calls.push(draws)
            triangles.push(tri)
          }
          prev = t
          if (intervals.length < count) requestAnimationFrame(step)
          else done()
        }
        requestAnimationFrame(step)
      })
      const stat = (a, k = 0.5) => +a.sort((a, b) => a - b)[Math.floor(count * k)].toFixed(2)
      const canvas = document.getElementById('game'),
        gl = canvas.getContext('webgl2')
      const info = gl.getExtension('WEBGL_debug_renderer_info')
      const error = gl.getError()
      if (error !== gl.NO_ERROR) throw Error('WebGL error ' + error)
      const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
      const samples = []
      if (ext) {
        const pending = []
        window.probe = { gl, ext, pending }
        await window.testFrames(count > 30 ? 62 : 10)
        window.probe = null
        for (let i = 0; i < 30 && pending.length; i++) {
          await window.testFrames(1)
          if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
            samples.length = 0
            break
          }
          while (pending.length && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) {
            const q = pending.shift()
            samples.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6)
            gl.deleteQuery(q)
          }
        }
        for (const q of pending) gl.deleteQuery(q)
      }
      samples.sort((a, b) => a - b)
      return {
        count,
        width: canvas.width,
        height: canvas.height,
        gpu: info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
        gpuSamples: samples.length,
        gpuMs: samples.length ? +samples[Math.floor(samples.length / 2)].toFixed(3) : null,
        ms: stat(intervals),
        p95: stat(intervals, 0.95),
        fps: +((1000 * count) / intervals.reduce((a, b) => a + b)).toFixed(1),
        draws: stat(calls),
        triangles: stat(triangles),
        allocations: window.greenleaf?.engine
          .getLoadedTexturesCache()
          .map((t) => [t.width, t.height, t.format, t.type, t.generateMipMaps]),
        textures:
          window.greenleaf?.engine.getLoadedTexturesCache().length ?? window.rancher.renderer.info.memory.textures,
      }
    },
    quick ? 12 : 180,
  )
}
