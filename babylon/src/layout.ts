// Numeric port of js/world.js, forest on High. No scene, DOM or visual RNG.
import { BIOMES } from '../../js/data.js'

export type XZ = { x: number; z: number }
export type Spot = XZ & { y: number; s: number; ry: number }
export const half = 110,
  bound = half * 0.95,
  tau = 2 * Math.PI
export const spawn = { x: 0, z: 4 },
  kai = { x: 4.5, z: -6 },
  gate = { x: 0, z: -9 }
export const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n))
export const dist = (a: XZ, b: XZ) => Math.hypot(a.x - b.x, a.z - b.z)
export function rng(seed: number) {
  return () => {
    seed = ((seed | 0) + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const shuffle = rng(11)
const p = Uint8Array.from({ length: 256 }, (_, i) => i)
for (let i = 255; i > 0; --i) {
  const j = Math.floor(shuffle() * (i + 1))
  ;[p[i], p[j]] = [p[j], p[i]]
}
const val = (x: number, z: number) => p[(p[x & 255] + z) & 255] / 255
export const smooth = (t: number) => t * t * (3 - 2 * t)
export function noise(x: number, z: number) {
  const i = Math.floor(x),
    j = Math.floor(z),
    u = smooth(x - i),
    v = smooth(z - j)
  const a = val(i, j),
    b = val(i + 1, j),
    c = val(i, j + 1),
    d = val(i + 1, j + 1)
  const top = a + (b - a) * u,
    bot = c + (d - c) * u
  return top + (bot - top) * v
}
function fbm(x: number, z: number) {
  let sum = 0,
    norm = 0,
    amp = 0.5,
    freq = 1
  for (let i = 0; i < 4; ++i) {
    sum += amp * noise(x * freq, z * freq)
    norm += amp
    amp *= 0.5
    freq *= 2.03
  }
  return sum / norm
}
export function height(x: number, z: number) {
  const h = (fbm(x * 0.018, z * 0.018) - 0.5) * 16 + (noise(x * 0.09, z * 0.09) - 0.5) * 1.2
  const d = Math.hypot(x, z),
    wall = Math.max(Math.abs(x), Math.abs(z)) / half
  return (d >= 18 ? h : 0.6 + (h - 0.6) * smooth(d / 18)) + (wall > 0.82 ? ((wall - 0.82) / 0.18) ** 2 * 28 : 0)
}
export function layout() {
  const random = rng(11 * 7919)
  function scatter(count: number, valid: (y: number, x: number, z: number) => boolean, min: number) {
    const list: Spot[] = []
    for (let tries = 0; list.length < count && tries < count * 25; tries++) {
      const x = (random() * 2 - 1) * 88,
        z = (random() * 2 - 1) * 88
      if (Math.hypot(x, z) < min) continue
      const y = height(x, z)
      if (valid(y, x, z)) list.push({ x, y, z, s: 0.7 + random() * 0.7, ry: random() * tau })
    }
    return list
  }
  const dry = (h: number) => h > 0.4 && h < 11
  const pines = scatter(110, (y, x, z) => dry(y) && fbm(x * 0.03, z * 0.03) > 0.48, 14)
  const oaks = scatter(70, dry, 14),
    rocks = scatter(40, dry, 10),
    flowers = scatter(160, dry, 4)
  // Leave the riding camera some space under the two overhanging side oaks.
  // Keep the trunk footprint and the golden landmark unchanged.
  const narrow = new Set(oaks.filter((t) => onPath(t.x, t.z, 4) && dist(t, { x: 5, z: 14 }) > 1))
  const obstacle = (r: number, h: number) => (t: Spot) => ({ x: t.x, z: t.z, r: t.s * r, top: t.y + t.s * h })
  const colliders = [
    ...pines.map(obstacle(0.45, 10)),
    ...oaks.map(obstacle(0.5, 10)),
    ...rocks.map(obstacle(0.8, 1)),
    { ...gate, r: 1.2, top: height(0, -9) + 6 },
  ]
  // Consume the exact High grass and cloud samples before the food rolls.
  // Keep accepted grass sites as part of the meadow planting plan.
  const grass: Spot[] = []
  for (let i = 0; i < 11000 * 6 && grass.length < 11000; ++i) {
    const x = (random() * 2 - 1) * half * 0.82,
      z = (random() * 2 - 1) * half * 0.82,
      y = height(x, z)
    if (y > 10 || y < -100) continue
    const s = 0.25 + random() * 0.29
    random()
    grass.push({ x, y, z, s, ry: random() * Math.PI })
    random()
    random()
    random()
  }
  for (let i = 0; i < 26 * (1 + 4 * 3 + 3); i++) random()
  const def = BIOMES.forest
  const crops = def.forage.flatMap((f) => scatter(f.count, (h) => h < 12, 12).map((t) => ({ ...t, ...f, readyAt: 0 })))
  const capacity = Math.min(
    22,
    def.zones.reduce((a, b) => a + b.max, 0),
  )
  return { pines, oaks, rocks, flowers, narrow, colliders, crops, grass, capacity }
}
export type Forest = ReturnType<typeof layout>
export type Crop = Forest['crops'][number]

// Greenleaf's three paths. Interpolate all three components, including width,
// using the original centripetal Catmull-Rom parametrization.
function trail(knots: number[][]) {
  const out: { x: number; z: number; w: number }[] = []
  const extend = (a: number[], b: number[]) => a.map((v, i) => 2 * v - b[i])
  const length = (a: number[], b: number[]) => Math.sqrt(Math.hypot(...a.map((v, i) => v - b[i])))
  for (let k = 0; k < knots.length - 1; k++) {
    const b = knots[k],
      c = knots[k + 1],
      a = knots[k - 1] ?? extend(b, c),
      d = knots[k + 2] ?? extend(c, b)
    const u = length(a, b),
      v = length(b, c),
      w = length(c, d)
    const steps = Math.ceil(v * v * 5)
    for (let j = 0; j <= steps; j++) {
      const t = j / steps
      const [x, z, r] = b.map((n, i) => {
        const m0 = ((n - a[i]) / u - (c[i] - a[i]) / (u + v) + (c[i] - n) / v) * v
        const m1 = ((c[i] - n) / v - (d[i] - n) / (v + w) + (d[i] - c[i]) / w) * v
        return n + (c[i] - n) * smooth(t) + t * (1 - t) * ((1 - t) * m0 - t * m1)
      })
      out.push({ x, z, w: r })
    }
  }
  return out
}
export const paths = [
  trail([
    [0, -9, 3.8],
    [0, -5, 1.6],
    [1, 0, 1.35],
    [0, 4, 1.55],
    [-2, 9, 1.45],
    [-8, 14, 1.23],
    [-12, 21, 1.04],
    [-16, 25.3, 1],
    [-19.8, 26.6, 0.92],
    [-30, 23, 0.25],
  ]),
  trail([
    [-1, 6, 1.32],
    [4, 8, 1.12],
    [10, 10, 1.05],
    [15, 12, 1],
    [22, 15, 0.87],
    [26, 18, 0.83],
    [30, 22, 0.25],
  ]),
  trail([
    [0, -5, 1.3],
    [2.4, -4.7, 1],
    [4.5, -6, 1.15],
  ]),
]
const stamps = paths.flat()
export function onPath(x: number, z: number, margin = 0) {
  if (x < -35 - margin || x > 35 + margin || z < -14 - margin || z > 31 + margin) return false
  for (const p of stamps) if ((p.x - x) ** 2 + (p.z - z) ** 2 < (p.w + margin) ** 2) return true
  return false
}
