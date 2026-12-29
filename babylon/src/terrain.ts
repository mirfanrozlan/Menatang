import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { height, noise, onPath, paths, rng, tau, clamp, type Forest } from './layout'
import { Model, mix, type V } from './geometry'
import type { Lighting } from './light'

const grid = 192,
  step = 224 / grid
const heights = new Float32Array((grid + 1) ** 2)
for (let i = 0; i < heights.length; i++)
  heights[i] = height((i % (grid + 1)) * step - 112, Math.floor(i / (grid + 1)) * step - 112)

// Match the actual terrain triangles at the feet of small decorations.
export function surface(x: number, z: number) {
  const u = (x + 112) / step,
    v = (z + 112) / step,
    i = Math.floor(u),
    j = Math.floor(v)
  const k = i + j * (grid + 1),
    a = u - i,
    b = v - j
  return a + b <= 1
    ? heights[k] * (1 - a - b) + heights[k + 1] * a + heights[k + grid + 1] * b
    : heights[k + grid + 2] * (a + b - 1) + heights[k + 1] * (1 - b) + heights[k + grid + 1] * (1 - a)
}

function paint(light: Lighting, forest: Forest) {
  const texture = new DynamicTexture('Trail and undergrowth', 2048, light.scene, true, Texture.TRILINEAR_SAMPLINGMODE)
  texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE
  texture.anisotropicFilteringLevel = 4
  const c = texture.getContext() as CanvasRenderingContext2D
  const rand = rng(773)
  c.translate(1024, 1024)
  c.scale(2048 / 88, 2048 / 88)
  c.fillStyle = '#fff'
  c.fillRect(-112, -112, 224, 224)
  function dab(x: number, z: number, r: number, h: number, color: string, a = 0) {
    c.beginPath()
    c.ellipse(x, z, r, h, a, 0, tau)
    c.fillStyle = color
    c.fill()
  }
  for (let i = 0; i < 480; i++) {
    const x = rand() * 72 - 36,
      z = rand() * 72 - 36
    const color = rand() < 0.52 ? '#669c871d' : '#ffda6721'
    for (let j = 0; j < 5; j++)
      dab(x + rand() * 4, z + rand() * 3, 0.45 + rand() * 2, 0.2 + rand() * 0.8, color, rand() - 0.5)
  }
  const stamps = paths.flat()
  for (const [r, color] of [
    [1.42, '#d9c08050'],
    [1.27, '#f6ce74ac'],
    [1.12, '#d69d55'],
    [1, '#ecc079'],
    [0.72, '#ffdf97'],
  ] as const) {
    for (const p of stamps) {
      const w = r * p.w * (0.92 + rand() * 0.14)
      dab(p.x, p.z, w, w, color)
    }
  }
  for (const p of stamps) {
    for (let j = 0; j < 15; j++) {
      const a = rand() * tau,
        r = p.w * (rand() * 1.53)
      const x = p.x + r * Math.cos(a),
        z = p.z + r * Math.sin(a)
      const soil = onPath(x, z)
      dab(
        x,
        z,
        0.03 + rand() * 0.31,
        0.035 + rand() * 0.13,
        soil ? (rand() < 0.5 ? '#a0582f24' : '#fffbe632') : '#a9b747aa',
        rand() * 2,
      )
    }
  }
  for (const tree of [...forest.oaks, ...forest.pines, ...forest.rocks, ...forest.crops]) {
    const { x, z, s } = tree
    if (Math.abs(x) > 37 || Math.abs(z) > 37) continue
    const gradient = c.createRadialGradient(x, z, 0, x, z, 3.6 * s)
    gradient.addColorStop(0, '#194435c5')
    gradient.addColorStop(0.38, '#23656960')
    gradient.addColorStop(1, '#26596000')
    c.fillStyle = gradient
    c.fillRect(x - 4 * s, z - 4 * s, 8 * s, 8 * s)
  }
  for (let i = 0; i < 14500; i++) {
    const x = rand() * 80 - 40,
      z = rand() * 80 - 40
    dab(
      x,
      z,
      0.042 + rand() * 0.161,
      0.02 + rand() * 0.035,
      rand() < 0.38 ? '#fff49844' : '#593d2222',
      rand() * 1.6 - 0.8,
    )
  }
  return texture
}

export function terrain(light: Lighting, forest: Forest) {
  const mat = light.paint('Worn sandstone & meadow', 'TERRAIN')
  const texture = paint(light, forest)
  mat.setTexture('meadow', texture)
  const land = new Model()
  for (let j = 0; j <= grid; j++)
    for (let i = 0; i <= grid; i++) {
      const x = i * step - 112,
        z = j * step - 112,
        k = j * (grid + 1) + i,
        y = Math.max(Math.abs(x), Math.abs(z)) > 105 ? height(clamp(x, -105, 105), clamp(z, -105, 105)) : heights[k]
      const normal: V = [
        heights[k - 1] - heights[k + 1] || 0,
        step * 2,
        heights[k - grid - 1] - heights[k + grid + 1] || 0,
      ]
      const patch =
        noise(x * 0.125 + 8, z * 0.125) * 0.49 + noise(x * 0.32, z * 0.32) * 0.18 + noise(x * 0.05, z * 0.05) * 0.33
      let col = mix(0x237e70, 0x9ac644, clamp(patch * 1.43 - 0.18 + y * 0.037))
      if (y > 7) col = mix(col, 0x647781, clamp((y - 7) / 8))
      if (onPath(x, z, 2.1)) col = mix(col, 0xf2e4da, onPath(x, z, 0.32) ? 1 : onPath(x, z, 0.96) ? 0.49 : 0.09)
      land.vertex([x, y, z], normal, col)
      if (i < grid && j < grid) land.indices.push(k, k + grid + 1, k + 1, k + 1, k + grid + 1, k + grid + 2)
    }
  land.mesh('Greenleaf', mat).freezeWorldMatrix()
  // A distant, uneven tree line breaks up the square rim outside the bound.
  const ridge = new Model(),
    rand = rng(106)
  for (let i = 0; i < 650; i++) {
    const a = rand() * tau,
      x = Math.cos(a),
      z = Math.sin(a)
    const d = (105 + rand() * 4) / Math.max(Math.abs(x), Math.abs(z))
    const h = height(clamp(d * x, -105, 105), clamp(d * z, -105, 105)) - 4,
      r = 2 + rand() * 1.8
    const c = rand() > 0.4 ? 0x246866 : 0x31765d
    const peak = 9 + rand() * 7 + Math.sin(a * 15) * 2.3 + Math.sin(a * 7) * 2.4
    for (let j = 0; j < 3; j++) {
      const p: V = [d * x, h + peak * j * 0.27, d * z]
      const start = ridge.pos.length / 3
      for (let k = 0; k < 10; k++) {
        const t = (k * tau) / 10 + j * 0.29,
          side = k % 2,
          radius = r * (1 - j * 0.19) * (1 - side * 0.28)
        ridge.vertex(
          [p[0] + Math.cos(t) * radius, p[1] + side * 1.5, p[2] + Math.sin(t) * radius],
          [Math.cos(t), 0.69, Math.sin(t)],
          c,
        )
      }
      const apex = ridge.vertex([p[0], p[1] + peak * 0.54, p[2]], [0, 1, 0], 0x58a26e)
      for (let k = 0; k < 10; k++) ridge.indices.push(start + k, apex, start + ((k + 1) % 10))
    }
  }
  // Pigment under the understory gives contact even with the shadow map off.
  const c = texture.getContext() as CanvasRenderingContext2D
  function contacts(plots: { x: number; z: number; s: number }[][]) {
    for (const [i, list] of plots.entries())
      for (const { x, z, s } of list) {
        if (Math.max(Math.abs(x), Math.abs(z)) > 41) continue
        const r = s * (i === 3 ? 1.4 : i === 6 ? 1 : 0.51)
        const g = c.createRadialGradient(x, z, 0, x, z, r)
        g.addColorStop(0, i === 3 ? '#193959cb' : '#26453070')
        g.addColorStop(1, '#15383900')
        c.fillStyle = g
        c.fillRect(x - r, z - r, 2 * r, 2 * r)
      }
    texture.update(false)
  }
  ridge.mesh('Far ridge', light.paint('Distant firs', 'RIDGE')).freezeWorldMatrix()
  return contacts
}
