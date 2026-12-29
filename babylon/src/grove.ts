import { Model, polar, shade, mix, plant, levels, type V } from './geometry'
import { rng, tau, type Forest } from './layout'
import type { Lighting } from './light'

// Clustered crowns have a shady interior, rough lobes and curved leaf sprays.
export function crown(m: Model, p: V, r: number, c: number, tip: number, rand: () => number, hero = false) {
  m.bend = 0.62
  m.oval(p, [r, r * 0.73, r * 0.94], shade(c, 0.37), hero ? 13 : 8, hero ? 8 : 5, 0, 0.15, tip)
  const count = hero ? 16 : 7
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996,
      y = (rand() - 0.49) * 1.1,
      s = r * (0.22 + rand() * 0.26)
    const q = polar(p, a, r * (0.83 - Math.abs(y) * 0.43), y * r)
    const mid = mix(c, tip, 0.29 + 0.46 * y)
    m.oval(q, [s * 1.28, s * 0.88, s], shade(mid, 0.32), hero ? 8 : 5, hero ? 5 : 3, 0.14, 0.14, mix(mid, tip, 0.71))
    if (!hero && rand() < 0.56) continue
    m.bend = 1
    for (let j = 0; j < (hero ? 10 : 3); j++) {
      const b = a + rand() * 3 - 1.5
      const base = polar(q, b, s * 0.75, s * (rand() - 0.35))
      m.leaf(base, b, 0.3 + rand() * 0.22, rand() * 0.44 - 0.26, 0.105, mid, tip, 0.09)
    }
    m.bend = 0.65
  }
  m.bend = 0
}

export function trunk(m: Model, size: number, lean: number, rand: () => number) {
  // Continuous flutes carry bark color up the curve from the root flare.
  const widths = [0.66, 0.53, 0.36, 0.31, 0.24, 0.12],
    heights = [-0.53, 0.2, 1.1, 2.5, 3.66, 5.4]
  const n = 14
  for (let j = 0; j < 6; j++) {
    const cx = [0, 0, 0.12, 0.03, -0.24, -0.52][j] * lean,
      cz = Math.sin(j * 0.9) * 0.13
    for (let k = 0; k < n; k++) {
      const a = (k * tau) / n,
        radius = widths[j] * size * (k % 2 ? 0.96 : 1.1)
      const base = mix(0x523333, 0xad6441, Math.min(0.85, 0.1 + j * 0.18))
      m.vertex(
        [cx + radius * Math.cos(a), heights[j], cz + radius * Math.sin(a)],
        [Math.cos(a), 0.14, Math.sin(a)],
        shade(base, k % 2 ? 0.2 : 0),
      )
    }
    if (j > 0) m.join((j - 1) * n, j * n, n)
  }
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4,
      r = (0.78 + rand() * 0.45) * size
    const q = polar([0, 0, 0], a, r * 0.67, 0.19)
    m.tube([0.08, 1.2, 0.08], q, 0.22 * size, 0.23 * size, 0x804331, 6, 0x632f2d)
    m.tube(q, polar([0, 0, 0], a + 0.3, r, -0.21), 0.23 * size, 0.085, 0x632f2d, 6, 0x493131)
  }
}
export function oak(gold: boolean, seed: number, far = false, narrow = false) {
  const m = new Model(),
    rand = rng(seed)
  const low = gold ? 0xe36820 : seed % 2 ? 0x39865a : 0x277b5e
  const high = gold ? 0xffda45 : seed % 2 ? 0xaacd45 : 0x7eba4d
  if (far) m.tube([0, -0.56, 0], [0, 4.67, 0], 0.47, 0.205, 0x774334, 6)
  else trunk(m, gold ? 1.25 : 1, 1, rand)
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4,
      h = 3.4 + i * 0.29 + rand() * 0.46,
      r = 1.55 + rand() * 0.84
    const elbow = polar([0, h - 1.13, 0], a + 0.15, r * 0.67),
      end = polar([0, h, 0], a, r)
    if (far) {
      m.oval(polar(end, a, 0.1, 0.53), [1.61, 1.32, 1.6], low, 6, 3, 0, 0.14, high)
      continue
    }
    m.tube([0.05, 1.71 + i * 0.29, 0], elbow, 0.23, 0.174, 0x89472c, 8)
    m.tube(elbow, end, 0.176, 0.09, 0x89472c, 7, 0x593031)
    m.tube(elbow, polar(end, a + 1, 0.63, 0.25), 0.11, 0.06, 0x794133)
    crown(m, polar(end, a, 0.1, 0.48), 1.24 + rand() * 0.48, low, mix(low, high, 0.61 + i * 0.065), rand, gold)
    if (gold) {
      for (let j = 0; j < 7; j++) {
        const b = a + rand() * 2.1 - 1.05,
          q = polar(end, b, 0.52 + rand() * 0.71),
          len = 0.62 + rand() * 1.32
        m.tube(polar(q, 0, 0, 0.28), polar(q, 0, 0, -len), 0.023, 0.012, 0xa46920, 4)
        m.bend = 0.85
        for (let k = 0; k < 7; k++) {
          const bud = polar(q, k * 2.4, 0.094 * (1 - k / 9), (-len * k) / 6)
          const s = 0.167 - 0.014 * k
          m.oval(bud, [s, s * 1.48, s], mix(0xff9023, 0xffeb79, k / 6), 6, 4, 0.24)
        }
        m.bend = 0
      }
    }
  }
  if (far) {
    m.oval([-0.24, 5.86, 0], [2.3, 1.75, 2.4], low, 7, 4, 0, 0.2, high)
    return m
  }
  crown(m, [-0.24, 5.74, 0], 2.41, low, high, rand, gold)
  crown(m, [-0.59, 6.87, 0.24], 1.63, mix(low, high, 0.46), high, rand, gold)
  if (narrow) {
    for (let i = 0; i < m.pos.length; i += 3)
      if (m.pos[i + 1] > 1.35) {
        const scale = 1 - 0.34 * Math.min(1, (m.pos[i + 1] - 1.35) / 1.8)
        m.pos[i] *= scale
        m.pos[i + 2] *= scale
      }
  }
  return m
}

export function pine(seed: number, far = false) {
  const rand = rng(seed),
    m = new Model(),
    slim = 0.78 + 0.31 * rand(),
    tall = 0.88 + rand() * 0.33
  if (far) m.tube([0, -0.5, 0], [0, 4, 0], 0.41, 0.26, 0x763f31, 6)
  else trunk(m, 0.92, -0.84, rand)
  // Curving, swept skirts with scalloped edges and a lighter fringe.
  for (let j = 0; j < 5; j++) {
    const y = (2.22 + j * 1.27) * tall,
      r = (2.38 - j * 0.36) * slim
    const n = far ? 12 : 24,
      start = m.pos.length / 3
    const c = mix(0x165b56, seed % 2 ? 0x67b353 : 0x53a970, j / 4)
    const top = mix(0x279467, 0xaad966, j / 5)
    if (far) {
      for (let i = 0; i < n; i++) {
        const a = (i * tau) / n + j * 0.78,
          drop = (i % 2 ? 0.68 : -0.34) + 0.38 * Math.sin(a * 5)
        m.vertex(
          polar([j * 0.069, y - 0.35 * drop * tall, -j * 0.032], a, r * (1 + drop * 0.175)),
          [Math.cos(a), 0.67 - drop * 0.14, Math.sin(a)],
          shade(c, 0.22),
        )
      }
      const peak = m.vertex([0.21, y + (3.25 - j * 0.29) * tall, 0], [0, 1, 0], top)
      const base = m.vertex([0, y - 0.3, 0], [0, -1, 0], shade(c, 0.32))
      for (let i = 0; i < n; i++) {
        const u = start + i,
          v = start + ((i + 1) % n)
        m.indices.push(u, peak, v, v, base, u)
      }
      continue
    }
    for (let k = 0; k < 4; k++) {
      for (let i = 0; i < n; i++) {
        const a = (i * tau) / n + j * 0.78,
          drop = (i % 2 ? 0.68 : -0.34) + 0.38 * Math.sin(a * 5)
        const width = [1.0, 0.76, 0.41, 0.022][k] * (1 + drop * 0.175)
        const h = [-0.35 * drop, 0.29 - 0.15 * drop, 1.21 - 0.21 * drop, 3.25 - j * 0.29][k]
        const point = polar([j * 0.069, y + h * tall, -j * 0.032], a, r * width)
        m.vertex(
          point,
          [Math.cos(a) * 0.77, 0.71 - drop * 0.14, Math.sin(a) * 0.77],
          [mix(c, top, 0.63), c, shade(c, 0.13), top][k],
          k === 0 ? 1 : 0.47,
        )
      }
      if (k) m.join(start + (k - 1) * n, start + k * n, n)
    }
    const center = m.vertex([j * 0.069, y - 0.31, -j * 0.032], [0, -1, 0], shade(c, 0.29))
    for (let i = 0; i < n; i++) m.indices.push(start + i, center, start + ((i + 1) % n))
  }
  return m
}

export function rock() {
  const m = new Model()
  m.oval([0, 0.19, 0], [1, 0.81, 0.87], 0x514854, 8, 5, 0.21, 0.23, 0xb2a6a0)
  m.oval([-0.18, 0.78, 0.05], [0.77, 0.33, 0.74], 0x517349, 9, 5, 0.2, 0.21, 0xa4c94c)
  m.oval([0.64, 0.16, 0.39], [0.54, 0.52, 0.46], 0x786775, 7, 4, -0.4, 0.23, 0xb7b7a9)
  for (let j = 0; j < 5; j++) m.leaf([-0.43, 0.91, 0.28], j * 2.4, 0.29, 0.35, 0.073, 0x517c32, 0xbfdf65)
  return m
}

function log() {
  const m = new Model()
  const a: V = [-1.57, 0.24, 0],
    b: V = [1.55, 0.36, 0]
  m.tube(a, b, 0.37, 0.31, 0x603b2a, 11, 0x7c4930, true)
  for (const end of [-1, 1]) {
    const [x, y] = end === 1 ? b : a
    for (let j = 0; j < 4; j++) {
      const r = (end === 1 ? 0.275 : 0.33) - j * 0.08
      m.tube(
        [x, y, 0],
        [x + end * (0.021 + j * 0.006), y, 0],
        r,
        r,
        [0xf7b363, 0xa96a44, 0xe59c57, 0x925333][j],
        11,
        undefined,
        true,
      )
    }
  }
  m.tube([0.66, 0.48, 0], [1, 0.91, 0.27], 0.16, 0.11, 0x805338, 7, 0xb67b44, true)
  for (let j = 0; j < 6; j++)
    m.oval([j * 0.32 - 1.2, 0.58, 0.048], [0.46, 0.18, 0.34], 0x5a7631, 7, 4, 0.06, 0.19, 0xa1cc4b)
  return m
}

export function grove(light: Lighting, f: Forest) {
  const wood = light.paint('Orchard', 'PLANT', 'GROVE')
  const gold = f.oaks.find((t) => Math.hypot(t.x - 5, t.z - 14) < 1)!
  const stands: ReturnType<typeof levels>[] = []
  for (let j = 0; j < 2; j++) {
    stands.push(
      levels(
        'Fir',
        wood,
        f.pines.filter((_, i) => i % 2 === j),
        pine(33 + j),
        pine(33 + j, true),
      ),
      levels(
        'Oak',
        wood,
        f.oaks.filter((t, i) => t !== gold && !f.narrow.has(t) && i % 2 === j),
        oak(false, 320 + j),
        oak(false, 320 + j, true),
      ),
    )
  }
  for (const t of stands) light.add(t.close)
  light.add(...plant('Trail oak', oak(false, 320, false, true), wood, [...f.narrow]))
  light.add(...plant('Honey oak', oak(true, 555), wood, [gold]))
  light.add(...plant('Moss stone', rock(), wood, f.rocks))
  light.add(
    ...plant(
      'Deadwood',
      log(),
      wood,
      f.rocks.filter((_, i) => i % 4 === 1).map((t) => ({ ...t, s: t.s * 0.94 })),
    ),
  )
  let lastX = Infinity,
    lastZ = Infinity,
    lastQ = ''
  return (x: number, z: number, quality: string, range = 126) => {
    if (quality === lastQ && (lastX - x) ** 2 + (lastZ - z) ** 2 < 9) return
    lastX = x
    lastZ = z
    lastQ = quality
    const near = quality === 'High' ? 42 : quality === 'Medium' ? 32 : 21
    for (const t of stands) t.select(x, z, near, range)
  }
}
