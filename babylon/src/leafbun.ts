import { Model, mix, type V } from './geometry'
import { tau } from './layout'

type Style = {
  coat: number // body, legs and face
  fur: number // cap between the ears and down the neck
  leaf: number
  tip: number
  vein: number
  mark: number // sign on the haunch
  toe: number
  iris: number
  blush: number
  rim: number // light along the silhouette
  shine: number // strength of that light
  shape: 'sprout' | 'fan' | 'silk' | 'thorn' | 'petal' | 'crescent'
  finish: 'soft' | 'satin' | 'pearl' | 'velvet' | 'moon'
  effect: 'none' | 'leaves' | 'spark' | 'mist' | 'petals' | 'stars'
  day: number
  night: number
}
// Appearance only. Spawning, taming and taste live elsewhere.
export const styles: Record<string, Style> = {
  normal: { coat: 0xece3d4, fur: 0x6fb52c, leaf: 0x3a8f1e, tip: 0x86cb35, vein: 0xd4ee90, mark: 0x5fb02c, toe: 0xf0c8b0, iris: 0x22c23a, blush: 0xffa79a, rim: 0xd8f0a0, shine: 0.05, shape: 'sprout', finish: 'soft', effect: 'leaves', day: 1, night: 0.8 },
  golden: { coat: 0xffe9bd, fur: 0xf9b827, leaf: 0xf09a10, tip: 0xffdc55, vein: 0xfff6c0, mark: 0xffc02e, toe: 0xf7b45c, iris: 0xff9a00, blush: 0xffab7a, rim: 0xffb21c, shine: 1, shape: 'fan', finish: 'satin', effect: 'spark', day: 1, night: 1.25 },
  albino: { coat: 0xe9e4ee, fur: 0xe9e4f2, leaf: 0xd9d2ea, tip: 0xffffff, vein: 0xffb0cb, mark: 0xb9b2ee, toe: 0xf6c6d0, iris: 0xff1f86, blush: 0xffa9c0, rim: 0xd9c8ff, shine: 0.2, shape: 'silk', finish: 'pearl', effect: 'none', day: 0, night: 0 },
  shadow: { coat: 0x1c1628, fur: 0x140f1e, leaf: 0x1d1528, tip: 0x40305c, vein: 0xc044ff, mark: 0xc65cff, toe: 0x43355a, iris: 0xa52cff, blush: 0x6d3f8c, rim: 0x9a35ff, shine: 0.9, shape: 'thorn', finish: 'velvet', effect: 'mist', day: 0.85, night: 1.1 },
  blossom: { coat: 0xfadfd2, fur: 0xfb8fb4, leaf: 0xffe6c0, tip: 0xff639c, vein: 0xfff3e6, mark: 0xff86ae, toe: 0xfbb0bc, iris: 0xf0247c, blush: 0xff9ab0, rim: 0xff5fa6, shine: 0.8, shape: 'petal', finish: 'soft', effect: 'petals', day: 1, night: 0.9 },
  moonlight: { coat: 0xe0eafa, fur: 0x8cc4ff, leaf: 0x2f7ff0, tip: 0x8fd2ff, vein: 0xe2fbff, mark: 0x3f97f2, toe: 0xc6dcf8, iris: 0x1486ff, blush: 0xf5b2c8, rim: 0x2f8dff, shine: 1, shape: 'crescent', finish: 'moon', effect: 'stars', day: 0.72, night: 1.6 },
}

// Everything is authored slightly large and brought to in-game size once.
export const size = 0.84
const headSize = 1.16
const eyeAt = [0.87, 0.2] // angle round from the nose, height
export const pivots: V[] = [
  [0, 0, 0],
  // Slim forelegs, long hind feet under the haunches, head on a raised neck.
  [-0.135, 0.42, 0.24],
  [0.135, 0.42, 0.24],
  [-0.3, 0.14, -0.3],
  [0.3, 0.14, -0.3],
  [0, 0.82, 0.24],
  [-0.15, 0.585, -0.09],
  [0.15, 0.585, -0.09],
  [0, eyeAt[1] * 1.16, 0],
  [0, 0, 0],
].map((p) => p.map((v) => v * size) as V)
export const parents = [undefined, undefined, undefined, undefined, undefined, undefined, 5, 5, 5, 0]

// Material regions, read back by the coat shader.
const plain = 0.2,
  face = 0.63,
  leaf = 0.42,
  glow = 1

const rotate = ([x, y, z]: V, rx: number, ry: number, rz: number): V => {
  ;[x, z] = [x * Math.cos(ry) + z * Math.sin(ry), z * Math.cos(ry) - x * Math.sin(ry)]
  ;[y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)]
  return [x * Math.cos(rz) - y * Math.sin(rz), y * Math.cos(rz) + x * Math.sin(rz), z]
}
// Turn everything added since `from` about a point.
function turn(m: Model, from: number, c: V, rx: number, ry: number, rz: number) {
  for (let i = from; i < m.pos.length; i += 3) {
    const p = rotate([m.pos[i] - c[0], m.pos[i + 1] - c[1], m.pos[i + 2] - c[2]], rx, ry, rz)
    const n = rotate([m.norm[i], m.norm[i + 1], m.norm[i + 2]], rx, ry, rz)
    for (let k = 0; k < 3; k++) {
      m.pos[i + k] = p[k] + c[k]
      m.norm[i + k] = n[k]
    }
  }
}

type Blade = {
  at: V
  long: number
  wide: number
  roll?: number // + leans towards -x
  pitch?: number // - leans back
  yaw?: number
  curl?: number // sideways bow, + towards +x
  hook?: number // tip flicks sideways
  back?: number // tip curls backwards
  cup?: number
  blunt?: boolean
  jag?: boolean
  veins?: number
  stem?: boolean // narrow at the root, fullest below the middle, long point
  skin?: boolean // shaded like the face
  small?: boolean // cheaper, for collars and tails
  bold?: number // vein thickness
  inner?: [number, number] // hollow of an ear, root to tip, inside a paler rim
  rings?: number
  from: number
  to: number
  vein?: number
}
// One fleshy leaf or petal, closed all round, with raised veins on both faces.
function blade(m: Model, b: Blade) {
  const rings = b.rings ?? 12,
    sides = b.small ? 8 : b.inner ? 24 : 12,
    first = m.pos.length,
    base = first / 3
  const width = (u: number) =>
    b.blunt
      ? Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, 1.25))), 0.55) * (0.62 + 0.4 * u)
      : b.stem
        ? 0.3 * (1 - u) ** 3 + 6.3 * Math.pow(u, 1.15) * Math.pow(1 - u, 1.55)
        : 2.02 * Math.pow(u + 0.012, 0.66) * Math.pow(1 - u, 0.72)
  const point = (u: number, x: number, z: number, tooth = 1): V => {
    const w = b.wide * width(u) * tooth
    return [
      x * w + (b.curl ?? 0) * b.long * Math.sin(Math.PI * u) + (b.hook ?? 0) * b.long * u ** 3.5,
      b.long * u - (b.blunt ? 0.05 * b.long * u ** 12 * Math.exp(-((x * 2) ** 2)) : 0),
      z * (0.012 + w * 0.13) + (b.cup ?? 0.35) * b.wide * (x * x - 0.4) * width(u) - (b.back ?? 0.12) * b.long * u * u,
    ]
  }
  m.bend = b.skin ? 0 : leaf
  for (let i = 0; i <= rings; i++) {
    const u = i / rings
    const tooth = b.jag && i > 2 && i < rings ? [0.9, 1.01, 1.13][i % 3] : 1
    for (let j = 0; j < sides; j++) {
      const a = (tau * j) / sides,
        x = Math.cos(a)
      const hollow = b.inner && Math.sin(a) > 0 && Math.abs(x) < 0.8 && u > 0.04 && u < 0.95
      const tint = hollow
        ? mix(mix(b.inner![0], b.inner![1], u), 0, 0.1 * (1 - Math.abs(x)))
        : mix(b.from, b.to, Math.min(1, u * 0.85 + 0.25 * Math.abs(x)))
      m.vertex(point(u, x, Math.sin(a), tooth), [0, 0, 1], tint)
    }
    if (i) m.join(base + (i - 1) * sides, base + i * sides, sides)
  }
  smooth(m, first, base, rings, sides)
  if (b.vein !== undefined) {
    m.bend = glow
    const r = (b.bold ?? 1) * 0.032 * Math.sqrt(b.wide) * Math.sqrt(b.long)
    const line = (u0: number, u1: number, x: number, side: number, thick: number, n: number) => {
      const at = (t: number) => {
        const s = x * t
        return point(u0 + (u1 - u0) * t, s, side * Math.sqrt(1 - s * s) * 1.05)
      }
      for (let k = 0; k < n; k++)
        m.tube(at(k / n), at((k + 1) / n), thick * (1 - (k / n) * 0.8), thick * (1 - ((k + 1) / n) * 0.8), b.vein!, 4)
    }
    for (const side of b.small ? [1] : [1, -1]) {
      line(0.03, 0.93, 0, side, r, b.small ? 3 : 7)
      for (let k = 0; k < (b.veins ?? 0); k++) {
        const u = 0.16 + (0.58 * k) / Math.max(1, b.veins! - 1)
        for (const s of [-1, 1]) line(u, u + 0.17, s * 0.8, side, r * 0.55, 3)
      }
    }
  }
  turn(m, first, [0, 0, 0], b.pitch ?? 0, b.yaw ?? 0, b.roll ?? 0)
  for (let i = first; i < m.pos.length; i++) m.pos[i] += b.at[(i - first) % 3]
  // Where a point of this leaf ended up, for hanging things from it.
  return (u: number, x: number): V => {
    const p = rotate(point(u, x, 0), b.pitch ?? 0, b.yaw ?? 0, b.roll ?? 0)
    return [p[0] + b.at[0], p[1] + b.at[1], p[2] + b.at[2]]
  }
}
// Outward normals for a closed stack of rings.
function smooth(m: Model, first: number, base: number, rings: number, sides: number) {
  const p = (i: number, j: number) => {
    const k = (base + Math.max(0, Math.min(rings, i)) * sides + ((j + sides) % sides)) * 3
    return [m.pos[k], m.pos[k + 1], m.pos[k + 2]]
  }
  for (let i = 0; i <= rings; i++) {
    for (let j = 0; j < sides; j++) {
      const a = p(i, j + 1),
        b = p(i, j - 1),
        c = p(i + 1, j),
        d = p(i - 1, j)
      const e = [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
        f = [c[0] - d[0], c[1] - d[1], c[2] - d[2]]
      const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
      const l = Math.hypot(...n),
        s = Math.sin((tau * j) / sides) || 0.01,
        k = first + (i * sides + j) * 3
      if (l < 1e-9) {
        m.norm[k + 2] = Math.sign(s)
        continue
      }
      // Face the front half forwards and the back half backwards.
      const sign = Math.abs(n[2] / l) > 0.05 ? Math.sign(n[2] * s) : Math.sign(n[0] * Math.cos((tau * j) / sides)) || 1
      for (let q = 0; q < 3; q++) m.norm[k + q] = (n[q] / l) * sign
    }
  }
}

function flower(m: Model, p: V, r: number, petal: number, heart = 0xffc04a, yaw = 0) {
  const from = m.pos.length
  m.bend = leaf
  for (let i = 0; i < 5; i++) {
    const a = (i * tau) / 5
    m.oval([p[0] + r * 0.56 * Math.sin(a), p[1] + r * 0.56 * Math.cos(a), p[2]], [r * 0.37, r * 0.52, r * 0.17], petal, 8, 5, -a, 0, 0xffdce8)
  }
  m.oval([p[0], p[1], p[2] + r * 0.15], [r * 0.24, r * 0.24, r * 0.17], heart, 7, 5)
  turn(m, from, p, 0, yaw, 0)
}

// A seated rabbit: raised chest, arched back and full haunches.
const lobes: [V, V][] = [
  [[0, 0.4, -0.3], [0.33, 0.37, 0.36]],
  [[0, 0.5, -0.05], [0.285, 0.33, 0.38]],
  [[0, 0.58, 0.17], [0.245, 0.33, 0.215]],
  [[0, 0.8, 0.19], [0.185, 0.22, 0.175]],
]
const thigh: [V, V] = [[0.19, 0.33, -0.28], [0.2, 0.285, 0.29]]
const flank = (y: number, z: number) =>
  Math.max(
    0,
    ...[...lobes, thigh].map(([c, r]) => {
      const k = 1 - ((y - c[1]) / r[1]) ** 2 - ((z - c[2]) / r[2]) ** 2
      return k > 0 ? c[0] + r[0] * Math.sqrt(k) : 0
    }),
  )
function decal(m: Model, s: number, at: [number, number][], widths: number[], c: number) {
  const row: number[] = []
  at.forEach(([y, z], i) => {
    const [a, b] = [at[Math.max(0, i - 1)], at[Math.min(at.length - 1, i + 1)]]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      ny = -(b[1] - a[1]) / l,
      nz = (b[0] - a[0]) / l
    for (const e of [-1, 1]) {
      const py = y + ny * widths[i] * e,
        pz = z + nz * widths[i] * e,
        x = flank(py, pz),
        d = 0.01
      const n = [1, (flank(py - d, pz) - flank(py + d, pz)) / (2 * d), (flank(py, pz - d) - flank(py, pz + d)) / (2 * d)]
      const h = Math.hypot(...n)
      row.push(m.vertex([s * (x + 0.007), py, pz], [(s * n[0]) / h, n[1] / h, n[2] / h], c, glow))
    }
  })
  for (let i = 0; i + 3 < row.length; i += 2) m.indices.push(row[i], row[i + 1], row[i + 2], row[i + 2], row[i + 1], row[i + 3])
}
function swirl(m: Model, s: number, y: number, z: number, r: number, c: number, way: number) {
  const pts: [number, number][] = [],
    w: number[] = []
  for (let i = 0; i <= 30; i++) {
    const t = i / 30,
      a = 0.7 + t * 8.2,
      d = r * (1 - 0.86 * t)
    pts.push([y + d * Math.sin(a), z + way * d * Math.cos(a)])
    w.push(r * 0.17 * Math.min(1, t * 5, (1 - t) * 6) + 0.0015)
  }
  decal(m, s, pts, w, c)
}
function spot(m: Model, s: number, y: number, z: number, r: number, points: number, c: number) {
  for (let i = 0; i < points; i++) {
    const a = (i * tau) / points
    const line = [0.26, 0.5, 0.8, 1].map((t): [number, number] => [y + r * t * Math.cos(a), z + r * t * Math.sin(a)])
    decal(m, s, line, points === 4 ? [0.24, 0.15, 0.07, 0.01].map((v) => v * r) : [0.08, 0.25, 0.3, 0.12].map((v) => v * r), c)
  }
}

// A swept, tapering stem through a few points.
function vine(m: Model, pts: V[], r0: number, r1: number, c: number, top: number) {
  const n = (pts.length - 1) * 6
  const at = (t: number): V => {
    const i = Math.min(pts.length - 2, Math.floor(t)),
      u = t - i
    const [a, b, d, e] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]]
    return [0, 1, 2].map(
      (k) => 0.5 * (2 * b[k] + (d[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * d[k] - e[k]) * u * u + (3 * b[k] - a[k] - 3 * d[k] + e[k]) * u ** 3),
    ) as V
  }
  for (let i = 0; i < n; i++) {
    const p = i / n,
      q = (i + 1) / n
    m.tube(at((i / 6)), at((i + 1) / 6), r0 + (r1 - r0) * p, r0 + (r1 - r0) * q, mix(c, top, p), 9, mix(c, top, q))
  }
}
// A cut stone in a thin setting, facing forward.
function gem(m: Model, p: V, r: number, c: number, frame: number) {
  const plate = (w: number, z: number, d: number, tint: (i: number) => number, region: number) => {
    const ring: V[] = [[0, 1.35, 0], [0.85, 0, 0], [0, -1.35, 0], [-0.85, 0, 0]]
    for (let i = 0; i < 4; i++) {
      const a = ring[i],
        b = ring[(i + 1) % 4],
        nx = (a[0] + b[0]) * 0.75,
        ny = (a[1] + b[1]) * 0.45,
        l = Math.hypot(nx, ny, 1)
      const n: V = [nx / l, ny / l, 1 / l]
      const add = (q: V) => m.vertex([p[0] + q[0] * r * w, p[1] + q[1] * r * w, p[2] + z + q[2]], n, tint(i), region)
      m.indices.push(add(a), add(b), add([0, 0, d]))
    }
  }
  plate(1.38, 0, r * 0.3, () => frame, plain)
  plate(1, r * 0.22, r * 0.55, (i) => mix(c, 0xffffff, [0.55, 0.15, 0, 0.35][i]), glow)
}
// Leaves, feathers or petals laid around the neck and over the shoulders.
function collar(m: Model, v: Style, n: number, rows: number, long: number, wide: number, gap: number, o: Partial<Blade> = {}) {
  for (let row = 0; row < rows; row++)
    for (let i = 0; i < n; i++) {
      const a = gap + ((i + (row % 2) * 0.5 + 0.25) / n) * (tau - 2 * gap),
        from = m.pos.length,
        front = Math.cos(a)
      blade(m, {
        at: [0, 0, 0.2 + 0.025 * row],
        long: long * (1 - 0.13 * (rows - 1 - row)) * (1 + 0.18 * Math.max(0, front)),
        wide,
        pitch: 2.76 - 0.17 * (rows - 1 - row) - 0.42 * Math.max(0, -front),
        back: 0.16,
        cup: -0.3,
        rings: 6,
        small: true,
        from: mix(v.leaf, 0x10201a, 0.3),
        to: v.tip,
        ...o,
      })
      turn(m, from, [0, 0, 0], 0, a, 0)
      const drop = 0.8 - 0.05 * row - 0.05 * front
      for (let k = from; k < m.pos.length; k += 3) {
        m.pos[k + 1] += drop
        m.pos[k + 2] += 0.17
      }
    }
}
// A short cloak, open at the chest, with a gold hem.
function cloak(m: Model, v: Style) {
  const n = 44,
    rows = 9,
    first = m.pos.length,
    base = first / 3
  const at = (i: number, j: number, out = 0): V => {
    const a = 0.42 + (i / n) * (tau - 0.84),
      t = j / rows,
      c = Math.cos(a),
      w = Math.sin(a),
      fold = 0.018 * t * Math.sin(a * 11)
    const fall = 0.12 + 0.3 * Math.min(1, 0.5 + 0.5 * c + 0.75 * Math.abs(w)),
      reach = 0.2 + (0.17 + 0.2 * Math.max(0, -c)) * Math.pow(t, 0.7) + fold + out
    return [w * reach * 1.03, 0.9 - fall * Math.pow(t, 1.25) + out * 0.4, 0.19 + c * reach * (c > 0 ? 0.95 : 1.1)]
  }
  m.bend = plain
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= rows; j++) {
      const p = at(i, j),
        a = at(Math.min(n, i + 1), j),
        b = at(Math.max(0, i - 1), j),
        c = at(i, Math.min(rows, j + 1)),
        d = at(i, Math.max(0, j - 1))
      const e = [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
        f = [d[0] - c[0], d[1] - c[1], d[2] - c[2]]
      const q = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]],
        l = Math.hypot(...q) || 1
      m.vertex(p, [q[0] / l, q[1] / l, q[2] / l], mix(0x1d4fc4, 0x3f86f2, j / rows))
      if (i && j) {
        const k = base + i * (rows + 1) + j
        m.indices.push(k, k - 1, k - rows - 1, k - 1, k - rows - 2, k - rows - 1)
      }
    }
  for (let i = 0; i < n; i++) {
    m.tube(at(i, rows, 0.004), at(i + 1, rows, 0.004), 0.011, 0.011, 0xffd678, 6)
    m.tube(at(i, 0, 0.004), at(i + 1, 0, 0.004), 0.016, 0.016, 0xffd678, 6)
  }
}
function torso(v: Style) {
  const m = new Model(),
    kind = v.shape
  m.bend = plain
  for (const [c, r] of lobes) m.oval(c, r, v.coat, 30, 20)
  for (const s of [-1, 1]) {
    m.oval([s * thigh[0][0], thigh[0][1], thigh[0][2]], thigh[1], v.coat, 30, 20)
    if (kind === 'petal') spot(m, s, 0.37, -0.29, 0.15, 5, v.mark)
    else swirl(m, s, 0.37, -0.29, 0.135, v.mark, 1)
  }
  // Soft chest fur shows through the gap in the collar.
  const bib = (n: number, long: number) => {
    for (let row = 0; row < 3; row++)
      for (let i = 0; i < n - (row % 2); i++) {
        const t = ((i + (row % 2) * 0.5) / (n - 1)) * 2 - 1
        blade(m, { at: [t * 0.15, 0.66 + 0.06 * row - 0.02 * t * t, 0.335 + 0.03 * row - 0.09 * t * t], long: long * (1 - 0.3 * t * t) * (1 - 0.1 * row), wide: 0.085, pitch: 2.8 - 0.06 * row, roll: t * 0.12, yaw: t * 0.7, back: 0.16, cup: -0.3, rings: 6, small: true, from: mix(v.coat, v.rim, 0.12), to: mix(v.coat, 0xffffff, 0.6) })
      }
  }
  if (kind === 'sprout') {
    bib(5, 0.34)
    collar(m, v, 9, 3, 0.29, 0.12, 0.78, { vein: v.vein })
  }
  if (kind === 'silk') collar(m, v, 11, 3, 0.29, 0.11, 0, { from: 0xb3a8d6, vein: 0xe9e2ff, bold: 0.7 })
  if (kind === 'fan') {
    bib(5, 0.34)
    collar(m, v, 10, 3, 0.31, 0.115, 0.6, { vein: v.vein })
    gem(m, [0, 0.62, 0.52], 0.072, 0x7fe0f0, 0xffd45c)
  }
  if (kind === 'thorn') {
    collar(m, v, 11, 3, 0.34, 0.1, 0.1, { vein: v.vein, bold: 0.8, back: -0.02 })
    gem(m, [0, 0.62, 0.53], 0.076, 0xc65cff, 0x6d3aa8)
  }
  if (kind === 'petal') {
    bib(5, 0.34)
    collar(m, v, 9, 2, 0.25, 0.105, 0.8, { from: 0xe0588c, to: 0xffa3c2 })
    for (const [a, r] of [[0.62, 0.115], [1.12, 0.145], [1.68, 0.1]]) for (const s of [-1, 1]) {
      flower(m, [s * 0.35 * Math.sin(a), 0.7 - 0.1 * Math.cos(a), 0.17 + 0.33 * Math.cos(a)], r, 0xff8db4, 0xffb02e, s * a)
    }
  }
  if (kind === 'crescent') {
    bib(5, 0.34)
    cloak(m, v)
    gem(m, [0, 0.68, 0.47], 0.075, 0x5cc8ff, 0xffcf62)
  }
  return m
}
function foreleg(v: Style) {
  const m = new Model()
  m.bend = plain
  const n = 16
  const line: V[] = [[0.1, 0.004, -0.01], [0.07, 0.085, -0.01], [0, 0.122, 0], [-0.1, 0.106, 0], [-0.2, 0.087, 0.004], [-0.28, 0.08, 0.012], [-0.335, 0.088, 0.026], [-0.378, 0.096, 0.036], [-0.408, 0.078, 0.036], [-0.42, 0.004, 0.036]]
  line.forEach(([y, r, z], i) => {
    const p = line[Math.max(0, i - 1)],
      q = line[Math.min(line.length - 1, i + 1)],
      slope = (q[1] - p[1]) / (p[0] - q[0]),
      l = Math.hypot(1, slope),
      foot = i > 5 ? 1.28 : 1
    for (let j = 0; j < n; j++) {
      const a = (tau * j) / n
      m.vertex([Math.cos(a) * r, y, z + Math.sin(a) * r * foot], [Math.cos(a) / l, slope / l, Math.sin(a) / l], v.coat)
    }
    if (i) m.join((i - 1) * n, i * n, n)
  })
  for (const x of [-0.034, 0, 0.034]) m.oval([x * 1.25, -0.392, 0.148 - Math.abs(x) * 0.5], [0.024, 0.024, 0.02], mix(v.coat, v.toe, 0.6), 7, 5)
  return m
}
function hindfoot(v: Style) {
  const m = new Model()
  m.bend = plain
  m.oval([0, -0.07, 0.12], [0.085, 0.07, 0.21], v.coat, 18, 11)
  m.oval([0, -0.062, 0.25], [0.088, 0.072, 0.1], v.coat, 16, 9)
  for (const x of [-0.044, 0, 0.044]) m.oval([x, -0.085, 0.335 - Math.abs(x) * 0.5], [0.024, 0.026, 0.02], mix(v.coat, v.toe, 0.6), 7, 5)
  return m
}
// The head is a few soft volumes melted together: a cranium set well back, a
// sloping brow, low full cheeks, two puffs either side of the nose and a small chin.
const volumes: [V, V][] = [
  [[0, 0.27, -0.045], [0.315, 0.29, 0.295]],
  [[0, 0.235, 0.045], [0.31, 0.235, 0.272]],
  [[0, 0.065, 0.0], [0.345, 0.16, 0.31]],
  [[-0.07, 0.055, 0.27], [0.13, 0.112, 0.13]],
  [[0.07, 0.055, 0.27], [0.13, 0.112, 0.13]],
  [[0, 0.13, 0.235], [0.1, 0.1, 0.115]],
  [[0, -0.012, 0.21], [0.11, 0.062, 0.12]],
]
const solid = (p: V) => {
  let sum = 0
  for (const [c, r] of volumes) {
    const q = [0, 1, 2].map((k) => (p[k] - c[k]) / r[k]),
      a = Math.hypot(...q),
      b = Math.hypot(q[0] / r[0], q[1] / r[1], q[2] / r[2])
    sum += Math.exp(-((a * (a - 1)) / (b || 1)) * 38)
  }
  return -Math.log(sum + 1e-300) / 38
}
const outward = (p: V): V => {
  const d = 0.004,
    n = [0, 1, 2].map((k) => solid(p.map((v, i) => v + (i === k ? d : 0)) as V) - solid(p.map((v, i) => v - (i === k ? d : 0)) as V)),
    l = Math.hypot(...n) || 1
  return n.map((v) => v / l) as V
}
// Walk from outside towards the head until the surface is met.
const meet = (p: V, d: V): V => {
  let t = 0
  for (let i = 0; i < 40 && t < 0.9; i++) {
    const gap = solid([p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t])
    if (gap < 0.0004) break
    t += gap * 0.85
  }
  return [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t]
}
// Lay flat artwork, drawn in x and y, on the head at an angle round and a height.
function lay(m: Model, from: number, round: number, height: number, lift: number) {
  const d: V = [-Math.sin(round), 0, -Math.cos(round)],
    a = meet([-d[0] * 0.7, height, -d[2] * 0.7], d),
    n = outward(a),
    l = Math.hypot(n[0], n[2]),
    side: V = [n[2] / l, 0, -n[0] / l],
    up: V = [n[1] * side[2], n[2] * side[0] - n[0] * side[2], -n[1] * side[0]]
  for (let i = from; i < m.pos.length; i += 3) {
    const [x, y, z] = [m.pos[i], m.pos[i + 1], m.pos[i + 2]]
    const p = meet([0, 1, 2].map((k) => a[k] + side[k] * x + up[k] * y + n[k] * 0.16) as V, n.map((v) => -v) as V),
      q = outward(p)
    for (let k = 0; k < 3; k++) {
      m.pos[i + k] = p[k] + q[k] * (z + lift)
      m.norm[i + k] = q[k]
    }
  }
}
function skull(v: Style) {
  const m = new Model(),
    kind = v.shape
  m.bend = face
  m.oval([0, 0, 0], [1, 1, 1], v.fur, 60, 44)
  for (let i = 0; i < m.pos.length; i += 3) {
    const d: V = [m.pos[i], m.pos[i + 1], m.pos[i + 2]],
      p = meet([d[0] * 0.75, 0.2 + d[1] * 0.75, 0.05 + d[2] * 0.75], d.map((k) => -k) as V),
      n = outward(p)
    for (let k = 0; k < 3; k++) {
      m.pos[i + k] = p[k]
      m.norm[i + k] = n[k]
    }
  }
  m.bend = 0
  const dark = kind === 'thorn',
    nose = dark ? 0x8d55b8 : 0xf0707e
  let from = m.pos.length
  // A small soft triangle resting on top of the two puffs.
  m.oval([0, 0, 0], [0.054, 0.027, 0.015], nose, 20, 12, 0, 0, mix(nose, 0xffffff, 0.3))
  for (let i = from; i < m.pos.length; i += 3) m.pos[i] *= 0.16 + 0.95 * Math.max(0, (m.pos[i + 1] + 0.027) / 0.054) ** 0.7
  lay(m, from, 0, 0.118, 0.002)
  from = m.pos.length
  const mouth = dark ? 0x8d55b8 : 0xa8505a
  // Down the cleft, then round under each puff.
  const smile = [[0, 0.045], [0, 0], [0.02, -0.018], [0.048, -0.028], [0.082, -0.03], [0.118, -0.024], [0.152, -0.008]]
  for (const s of [-1, 1])
    for (let i = s < 0 ? 0 : 1; i < smile.length - 1; i++)
      m.tube([s * smile[i][0], smile[i][1], 0], [s * smile[i + 1][0], smile[i + 1][1], 0], 0.0058 - i * 0.0006, 0.0052 - i * 0.0006, mouth, 5)
  lay(m, from, 0, 0.052, 0.001)
  if (!dark)
    for (const s of [-1, 1]) {
      from = m.pos.length
      m.oval([0, 0, 0], [0.048, 0.03, 0.003], mix(v.blush, v.coat, 0.4), 18, 8, s * 0.2)
      lay(m, from, s * 1.08, 0.085, 0.001)
    }
  // Leaves sweep forward from each ear and meet in one point on the brow.
  from = m.pos.length
  for (const [x, long, wide, lean] of [[-0.135, 0.29, 0.098, 0.2], [0.135, 0.29, 0.098, -0.2], [0, 0.45, 0.095, 0]])
    blade(m, { at: [x, 0.25, 0], long, wide, stem: true, roll: Math.PI + lean, back: 0, cup: 0, rings: 16, small: true, from: kind === 'silk' ? 0xb9c3e8 : mix(v.fur, v.leaf, dark || kind === 'petal' ? 0 : 0.35), to: kind === 'silk' ? 0xd3dcf6 : mix(v.fur, 0xffffff, dark ? 0.12 : 0.2), vein: mix(v.fur, 0xffffff, dark ? 0.2 : 0.55), bold: 0.75 })
  lay(m, from, 0, 0.47, 0.004)
  // Fluffy cheeks sweeping back over the collar.
  for (const s of [-1, 1])
    for (const [y, z, long, p, out] of [[0.13, 0.02, 0.31, -1.62, 0.0], [0.07, 0.03, 0.36, -1.74, 0.02], [0.02, 0.05, 0.3, -1.88, 0.02]])
      blade(m, { at: [s * (0.29 - (0.13 - y) * 0.3), y, z], long, wide: 0.066, stem: true, yaw: s * 1.35, pitch: p, roll: s * out, back: 0.06, cup: 0.25, rings: 9, small: true, skin: true, from: v.coat, to: mix(v.coat, 0xffffff, 0.12) })
  const crown = m.pos.length
  // Crown and wreath where the ears meet.
  const crest = (n: number, long: number, wide: number, fan: number, o: Partial<Blade> = {}) => {
    for (let i = 0; i < n; i++) {
      const t = n > 1 ? (i / (n - 1)) * 2 - 1 : 0
      blade(m, { at: [t * 0.075, 0.44 - 0.03 * t * t, 0.17], long: long * (1 - 0.3 * t * t), wide, roll: -t * fan, pitch: -0.35, back: 0.25, rings: 6, small: true, from: v.leaf, to: v.tip, vein: v.vein, ...o })
    }
  }
  if (kind === 'fan') {
    crest(5, 0.2, 0.045, 1, { pitch: -0.1 })
    for (const s of [-1, 1]) blade(m, { at: [s * 0.03, 0.41, 0.26], long: 0.2, wide: 0.032, roll: -s * 1.35, pitch: -0.5, rings: 6, small: true, from: v.leaf, to: v.tip })
    m.bend = glow
    m.oval([0, 0.4, 0.268], [0.022, 0.034, 0.014], v.vein, 8, 6)
  }
  if (kind === 'sprout') crest(1, 0.13, 0.035, 0)
  if (kind === 'thorn') crest(3, 0.17, 0.035, 0.7)
  if (kind === 'crescent') crest(3, 0.14, 0.038, 0.7)
  if (kind === 'petal') {
    for (const [x, y, z, k] of [[-0.2, 0.41, 0.15, 0.15], [0.2, 0.41, 0.15, 0.16], [0.055, 0.465, 0.17, 0.085], [-0.06, 0.465, 0.17, 0.075]])
      flower(m, [x, y, z], k, 0xff8db4, 0xffa52e, x * 4)
    for (const s of [-1, 1]) for (const a of [0.7, 1.7])
      blade(m, { at: [s * 0.17, 0.41, 0.13], long: 0.21, wide: 0.055, roll: -s * a, pitch: 0.2, rings: 5, small: true, from: 0x4f9a35, to: 0x9ccb52 })
  }
  for (let i = crown; i < m.pos.length; i += 3) {
    m.pos[i + 1] += 0.12
    m.pos[i + 2] -= 0.05
  }
  return m
}
function ear(s: number, v: Style) {
  const m = new Model(),
    kind = v.shape
  // Long rabbit ears swept up and back.
  const add = (long: number, wide: number, out: number, o: Partial<Blade> = {}) =>
    blade(m, { at: [0, -0.04, 0], long, wide, stem: true, roll: -s * out, pitch: -0.72, yaw: s * 0.12, back: 0.2, cup: 0.7, curl: s * 0.07, from: v.leaf, to: v.tip, vein: v.vein, rings: 20, ...o })
  const pearl = (x: number, y: number, z: number, drop: number, k: number, c: number) => {
    m.bend = plain
    m.tube([x, y, z], [x, y - drop, z], 0.004, 0.004, 0xe9def5, 4)
    m.bend = leaf
    m.oval([x, y - drop - k, z], [k, k, k], c, 14, 10, 0, 0, 0xffffff)
  }
  if (kind === 'sprout') add(1.46, 0.235, 0.62, { veins: 6, bold: 0.7, inner: [0x2c7a18, 0x68b92c], from: 0x5aa82a, to: 0xa9de4c, rings: 26 })
  if (kind === 'silk') {
    const edge = add(1.5, 0.235, 0.64, { veins: 5, bold: 0.7, inner: [0xff8fc0, 0xe6c9f6], from: 0xf6effa, to: 0xffffff, rings: 26 })
    pearl(...edge(0.5, s * 0.97), 0.16, 0.05, 0xf3d9ee)
    pearl(...edge(0.78, s * 0.97), 0.26, 0.055, 0xe3dcfa)
  }
  if (kind === 'thorn') {
    add(1.64, 0.225, 0.62, { veins: 5, bold: 1.7, inner: [0x6a22c4, 0x2a1547], rings: 26 })
    add(0.5, 0.075, 0.78, { bold: 1.6, rings: 10, at: [s * 0.03, -0.03, -0.03] })
    add(0.34, 0.06, 1.15, { bold: 1.6, rings: 8, at: [s * 0.04, -0.03, 0] })
  }
  if (kind === 'petal') {
    add(1.46, 0.3, 0.64, { veins: 5, bold: 0.7, inner: [0xffefc8, 0xff9dbd], from: 0xffa6c4, to: 0xff5f9b, rings: 26 })
    add(0.62, 0.17, 0.8, { veins: 2, rings: 10, at: [s * 0.03, -0.03, 0.02] })
  }
  if (kind === 'crescent') {
    add(1.4, 0.25, 0.3, { veins: 5, bold: 0.8, inner: [0x1f63e0, 0x58a8ff], from: 0x6fb8ff, to: 0xc4ecff, rings: 26, yaw: s * 0.3, curl: s * 0.33, back: 0.1, pitch: -0.42 })
    add(0.34, 0.075, 0.95, { rings: 8, at: [s * 0.03, -0.03, 0.02] })
  }
  if (kind === 'fan') {
    // Golden boughs in place of ears, each prong ending in a leaf bud.
    m.bend = leaf
    const p = (x: number, y: number, z: number): V => [s * x, y, z]
    const bud = (at: V, roll: number, long = 0.2) =>
      blade(m, { at, long, wide: long * 0.32, roll: -s * roll, pitch: -0.2, cup: 0.5, rings: 9, small: true, from: 0xffb52a, to: 0xfff0a0, vein: v.vein })
    vine(m, [p(0, -0.05, 0), p(0.12, 0.2, -0.1), p(0.3, 0.42, -0.26), p(0.52, 0.55, -0.46), p(0.62, 0.78, -0.58), p(0.55, 0.98, -0.6)], 0.108, 0.006, v.leaf, v.tip)
    vine(m, [p(0.07, 0.12, -0.06), p(0.07, 0.38, -0.12), p(0.2, 0.62, -0.2), p(0.2, 0.86, -0.3), p(0.08, 1.02, -0.32)], 0.082, 0.006, v.leaf, v.tip)
    vine(m, [p(0.33, 0.44, -0.28), p(0.38, 0.6, -0.3), p(0.35, 0.74, -0.32)], 0.036, 0.013, v.leaf, v.tip)
    vine(m, [p(0.2, 0.3, -0.16), p(0.42, 0.33, -0.2), p(0.62, 0.38, -0.22)], 0.042, 0.013, v.leaf, v.tip)
    vine(m, [p(0.09, 0.4, -0.12), p(0, 0.52, -0.1), p(0, 0.64, -0.1)], 0.032, 0.012, v.leaf, v.tip)
    bud(p(0.352, 0.72, -0.32), 0.05, 0.22)
    bud(p(0.61, 0.375, -0.22), 1.2, 0.24)
    bud(p(0, 0.63, -0.1), -0.15, 0.2)
    m.bend = plain
    m.tube(p(0.45, 0.335, -0.2), p(0.45, 0.2, -0.2), 0.004, 0.004, 0xffe08a, 4)
    gem(m, p(0.45, 0.15, -0.2), 0.036, 0xffe27a, 0xffb52a)
  }
  // Bases are tucked into the crown fur.
  m.bend = plain
  m.oval([0, -0.03, 0], [0.075, 0.075, 0.075], kind === 'fan' ? v.leaf : v.fur, 12, 8)
  return m
}
function eyes(v: Style) {
  const m = new Model(),
    dark = mix(0x25101c, v.iris, 0.1),
    [round, ey] = eyeAt
  for (const s of [-1, 1]) {
    const disc = (dx: number, dy: number, rx: number, ry: number, z: number, c: number, top = c) =>
      m.oval([dx, dy, z], [rx, ry, 0.0035], c, 24, 12, 0, 0, top)
    m.bend = 0
    const from = m.pos.length
    disc(0, 0.002, 0.078, 0.089, 0, dark)
    // A lit iris: bright below, deep above.
    m.bend = v.shape === 'thorn' ? glow : leaf
    disc(0, -0.004, 0.069, 0.079, 0.004, mix(v.iris, 0xffffff, 0.08), mix(v.iris, 0x100610, 0.5))
    m.bend = 0
    disc(0, 0.004, 0.039, 0.046, 0.008, mix(0x12060f, v.iris, 0.08))
    disc(-s * 0.024, 0.037, 0.021, 0.024, 0.012, 0xffffff)
    disc(s * 0.024, -0.04, 0.009, 0.01, 0.012, 0xffffff)
    // Heavy upper lid, thinning to the inner corner, with one small flick.
    const lid = (a: number): V => [s * 0.079 * Math.cos(a), 0.091 * Math.sin(a), 0.006]
    for (let i = 0; i < 26; i++) {
      const thick = (k: number) => 0.003 + 0.0075 * Math.sin(Math.PI * Math.min(1, 0.25 + k * 0.029))
      m.tube(lid(0.1 + i * 0.125), lid(0.1 + (i + 1) * 0.125), thick(i), thick(i + 1), dark, 6)
    }
    const [a, b] = [lid(0.42), lid(0.2)]
    m.tube(a, [a[0] + s * 0.04, a[1] + 0.028, 0.006], 0.009, 0.001, dark, 6)
    m.tube(b, [b[0] + s * 0.026, b[1] + 0.01, 0.006], 0.006, 0.001, dark, 6)
    const inner = lid(3.35)
    m.tube(inner, [inner[0] - s * 0.012, inner[1] - 0.022, 0.006], 0.008, 0.0015, dark, 6)
    for (let i = from; i < m.pos.length; i += 3) {
      m.pos[i] *= 1.12
      m.pos[i + 1] *= 1.12
    }
    lay(m, from, s * round, ey, 0.002)
  }
  for (let i = 1; i < m.pos.length; i += 3) m.pos[i] -= ey
  return m
}
function tail(v: Style) {
  const m = new Model(),
    kind = v.shape,
    at: V = [0, 0.33, -0.58]
  m.bend = plain
  m.oval([0, 0.34, -0.6], [0.1, 0.1, 0.1], v.coat, 12, 8)
  // A flame: one tall leaf, wrapped by two rings of shorter ones.
  const thorn = kind === 'thorn',
    colours = kind === 'silk' ? { from: 0x9f8fe0, to: 0xf3f6ff } : kind === 'petal' ? { from: 0xe2407e, to: 0xffbdd3 } : { from: mix(v.leaf, kind === 'fan' ? 0xa04800 : 0x10201a, 0.36), to: v.tip },
    start = m.pos.length
  const leafAt = (around: number, lean: number, long: number, wide: number, o: Partial<Blade> = {}) => {
    const from = m.pos.length
    blade(m, { at, long, wide, stem: true, pitch: lean, cup: -0.7, back: 0.2, rings: 12, small: true, vein: v.vein, bold: thorn ? 1.5 : 0.9, ...colours, ...o })
    turn(m, from, at, 0, around, 0)
  }
  for (const s of [-1, 1]) leafAt((s * Math.PI) / 2, 0.1, 1, thorn ? 0.2 : 0.31, { curl: s * 0.12, hook: -s * 0.2, back: -0.04 })
  const n = thorn ? 6 : 4
  for (let i = 0; i < n; i++) {
    leafAt((tau * (i + 0.5)) / n, 0.6, thorn ? 0.82 : 0.68, thorn ? 0.17 : 0.27, { hook: i % 2 ? 0.16 : -0.16, back: thorn ? 0.12 : 0.2 })
    leafAt((tau * i) / n, 1.1, thorn ? 0.62 : 0.5, thorn ? 0.14 : 0.2, { hook: i % 2 ? -0.18 : 0.18, back: thorn ? 0.2 : 0.3 })
  }
  turn(m, start, at, -0.62, 0, 0)
  return m
}
// Body, four legs, head, left ear, right ear, eyes and tail.
export function details(v: Style) {
  const fore = foreleg(v),
    hind = hindfoot(v),
    head = skull(v),
    gaze = eyes(v)
  for (let i = 0; i < head.pos.length; i++) head.pos[i] *= headSize
  for (let i = 0; i < gaze.pos.length; i++) gaze.pos[i] *= headSize
  const parts = [torso(v), fore, fore, hind, hind, head, ear(-1, v), ear(1, v), gaze, tail(v)]
  for (const m of new Set(parts)) for (let i = 0; i < m.pos.length; i++) m.pos[i] *= size
  return parts
}
