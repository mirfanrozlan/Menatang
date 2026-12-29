import { Model, mix, polar, type V } from './geometry'
import { tau } from './layout'

export const signatureFoods = ['F001', 'golden', 'F002', 'shadowberry', 'spirit', 'moonberry'] as const
export type SignatureFood = (typeof signatureFoods)[number]

// Centred over the palm. Vertex alpha selects the surface in the FOOD shader.
const green = [0x286125, 0xb7eb39] as const
function blade(m: Model, start: V, end: V, width: number, base: number, tip: number, lobed = false) {
  const [x, y, z] = start,
    dx = end[0] - x,
    dy = end[1] - y,
    dz = end[2] - z
  const len = Math.hypot(dx, dy),
    steps = lobed ? 16 : 8
  const first = m.pos.length / 3
  for (let j = 0; j <= steps; j++) {
    const t = j / steps,
      arch = Math.sin(Math.PI * t)
    const w = width * Math.pow(arch, lobed ? 0.45 : 0.78) * (lobed ? 0.8 + 0.2 * Math.cos((j * Math.PI) / 2) : 1)
    for (const k of [-1, 0, 1]) {
      const c = mix(base, tip, t * 0.73 + (k === 0 ? 0.27 : 0))
      m.vertex(
        [
          x + dx * t - (dy / len) * w * k,
          y + dy * t + (dx / len) * w * k + 0.019 * arch,
          z + dz * t + width * arch * (k === 0 ? 0.64 : 0.18),
        ],
        [(-dy / len) * k * 0.45, 0.26 + (dx / len) * k * 0.45, 0.85],
        c,
      )
      const i = first + j * 3 + k + 1
      if (j && k < 1) m.indices.push(i - 3, i, i + 1, i - 3, i + 1, i - 2)
    }
  }
  // Follow the high point of the fold so the vein stays on the blade.
  const mid = (j: number): V => {
    const i = 3 * (first + j * 3 + 1)
    return [m.pos[i], m.pos[i + 1], m.pos[i + 2] + 0.0006]
  }
  for (let j = 1; j < steps; j++) {
    const vein = mix(base, tip, 0.4 + (0.6 * j) / steps)
    m.tube(mid(j - 1), mid(j), 0.0024 - (0.0018 * j) / steps, 0.0024 - (0.0018 * (j + 1)) / steps, vein, 4)
  }
}

// Revolve a hand-drawn profile with smooth normals and shallow fluting.
function fruit(m: Model, rings: number[][], gold: boolean) {
  const n = gold ? 24 : 16
  for (const [i, [h, r, c]] of rings.entries()) {
    const [y0, r0] = rings[Math.max(0, i - 1)],
      [y1, r1] = rings[Math.min(i + 1, rings.length - 1)]
    const first = m.pos.length / 3
    for (let k = 0; k < n; k++) {
      const a = (tau * k) / n,
        u = Math.cos(a),
        v = Math.sin(a)
      const d = r * (1 + 0.026 * Math.cos(5 * a))
      const nx = (y1 - y0) * u,
        ny = r0 - r1
      const co = gold ? 1 : 0.86,
        si = gold ? 0 : 0.51
      const rotate = (x: number, y: number, z: number): V => [co * x + si * y, co * y - si * x, z]
      const p = rotate(d * u, h, d * v)
      if (!gold) {
        p[0] -= 0.12
        p[1] += 0.006
      }
      m.vertex(p, rotate(nx, ny, (y1 - y0) * v), c)
    }
    if (i) m.join(first - n, first, n)
  }
}
function apple(m: Model) {
  m.bend = 0.2
  fruit(
    m,
    [
      [0.022, 0, 0xb74e04],
      [0.005, 0.05, 0xe58609],
      [0.015, 0.084, 0xfaa60c],
      [0.055, 0.124, 0xffb219],
      [0.116, 0.151, 0xffbd13],
      [0.177, 0.16, 0xffb00b],
      [0.22, 0.152, 0xffbf16],
      [0.255, 0.131, 0xffcc26],
      [0.276, 0.101, 0xffde48],
      [0.282, 0.073, 0xffd139],
      [0.273, 0.043, 0xfaa515],
      [0.249, 0.019, 0xc86806],
      [0.24, 0, 0x914307],
    ],
    true,
  )
  m.bend = 0
  m.tube([0, 0.238, 0], [-0.015, 0.312, 0], 0.014, 0.012, 0x63311b, 8, 0x965324)
  m.tube([-0.015, 0.308, 0], [-0.059, 0.346, 0], 0.013, 0.011, 0x965324, 8, 0xd2863d, true)
  blade(m, [-0.012, 0.296, 0], [0.188, 0.418, -0.024], 0.057, ...green)
}
function carrot(m: Model) {
  m.bend = 0.8
  const rings = [
    [0, 0.002, 0xe96211],
    [0.038, 0.024, 0xff7b17],
    [0.123, 0.055, 0xff6b08],
    [0.215, 0.08, 0xff770d],
    [0.276, 0.088, 0xff8720],
    [0.31, 0.08, 0xff9826],
    [0.335, 0.056, 0xffa02a],
    [0.344, 0, 0xffae36],
  ]
  fruit(m, rings, false)
  for (const [h, r, angle] of [
    [0.123, 0.055, 1.9],
    [0.215, 0.08, 1],
    [0.276, 0.088, 2.3],
    [0.215, 0.08, 4.3],
  ]) {
    const point = (a: number): V => [
      -0.12 + 0.51 * h + 0.86 * r * Math.cos(a),
      0.006 + 0.86 * h - 0.51 * r * Math.cos(a),
      r * Math.sin(a),
    ]
    for (let j = -3; j < 3; j++)
      m.tube(
        point(angle + j * 0.16),
        point(angle + (j + 1) * 0.16),
        0.0035 - 0.001 * Math.abs(j),
        0.0035 - 0.001 * Math.abs(j + 1),
        0xd85711,
        4,
      )
  }
  m.bend = 0
  for (const [x, y, z] of [
    [0.008, 0.486, -0.035],
    [0.148, 0.516, -0.05],
    [0.24, 0.402, 0.012],
    [0.11, 0.437, 0.059],
    [0.19, 0.337, -0.06],
  ])
    blade(m, [0.044, 0.28, 0], [x, y, z], 0.037, 0x32782b, 0xbce937, true)
}
function berries(m: Model, id: SignatureFood) {
  const moon = id === 'moonberry',
    dark = id === 'shadowberry'
  const points = moon
    ? [
        [-0.084, 0.174, -0.01, 0.09],
        [0.036, 0.103, 0.055, 0.103],
      ]
    : [
        [-0.076, 0.224, -0.024, 0.065],
        [-0.145, 0.134, 0.014, 0.07],
        [-0.056, 0.071, 0.065, 0.071],
        [0.052, 0.092, 0.004, 0.071],
        [-0.042, 0.186, 0.086, 0.072],
      ]
  for (const [x, y, z, r] of points) {
    m.bend = moon ? 0.5 : dark ? 0.3 : 0.1
    m.oval(
      [x, y, z],
      [r, r, r],
      moon ? 0x2341e4 : dark ? 0x220c37 : 0xbb0721,
      14,
      9,
      0,
      0,
      moon ? 0x51ceff : dark ? 0x753584 : 0xff3929,
    )
    m.bend = 0
    const c = moon ? 0x273cac : dark ? 0x321136 : 0xb51717
    const dx = x < -0.07 ? -0.72 : 0.25,
      dy = y > 0.16 ? 0.72 : -0.61
    const cap: V = [x + r * dx * 0.78, y + r * dy * 0.76, z + r * 0.72]
    m.oval(cap, [r * 0.21, r * 0.17, r * 0.11], c, 8, 4, 0, 0.15, mix(c, 0xffffff, 0.08))
    for (let k = 0; k < 5; k++) {
      const u = Math.cos((tau * k) / 5),
        v = Math.sin((tau * k) / 5)
      m.oval(
        [cap[0] + u * r * 0.16, cap[1] + v * r * 0.15, cap[2] + r * (0.1 - 0.12 * (u * dx + v * dy))],
        [r * 0.085, r * 0.085, r * 0.067],
        mix(c, 0xffffff, 0.15),
        5,
        3,
      )
    }
    if (moon) {
      m.bend = 0.6
      // Broken, branching arcs on the sphere, visible from either side.
      for (let j = 0; j < 5; j++) {
        const at = (i: number, off = 0): V => {
          const a = (j * tau) / 5 + 0.17 * Math.sin(i * 1.36 + j) + off,
            b = (i - 5) * 0.25
          return [x + r * Math.cos(b) * Math.cos(a), y + r * Math.sin(b), z + r * Math.cos(b) * Math.sin(a)]
        }
        for (let i = 0; i < 10; i++) m.tube(at(i), at(i + 1), 0.0025, 0.0022, 0x9fffff, 4)
        m.tube(at(4), at(5, 0.24), 0.0025, 0.0017, 0xccffff, 4)
        m.tube(at(5, 0.24), at(6, 0.38), 0.0017, 0.0006, 0xccffff, 4)
      }
    }
  }
  m.bend = moon ? 0.7 : 0
  const ends: V[] = [
    [0.045, 0.371, -0.042],
    [0.206, 0.197, -0.042],
    [0.155, 0.035, -0.07],
  ]
  if (dark || moon) ends.push([0.181, 0.367, -0.093], [-0.058, 0.342, -0.111])
  for (const [i, end] of ends.entries())
    blade(
      m,
      [0.006, 0.156, -0.038],
      end,
      dark ? 0.045 : 0.058,
      dark ? 0x192032 : moon ? 0x285964 : green[0],
      dark ? (i % 2 ? 0xb157bd : 0x58784c) : moon ? (i % 2 ? 0xe3f7ff : 0xa8da91) : green[1],
    )
}
function blossom(m: Model) {
  for (let i = 0; i < 9; i++) m.leaf([0, 0.058, 0], (i * tau) / 9, 0.156, -0.041, 0.057, 0x245d28, 0xa2d135, 0.071)
  m.bend = 0.4
  for (let i = 0; i < 15; i++) {
    const outer = i < 9,
      a = outer ? (i * tau) / 9 : (i * tau) / 6 + 0.24
    const start = m.pos.length / 3
    for (let j = 0; j <= 8; j++) {
      const t = j / 8,
        w = Math.sin(t * Math.PI) ** 0.63 * (outer ? 0.083 : 0.059)
      for (let k = -2; k <= 2; k++) {
        const s = k / 2,
          r = 0.014 + t * (outer ? 0.194 : 0.111) - s * s * w * 0.26
        const p = polar([0, 0.064, 0], a, r, t * (outer ? 0.062 : 0.128) + t * t * 0.106 + w * s * s * 0.24)
        p[0] -= Math.sin(a) * w * s
        p[2] += Math.cos(a) * w * s
        const c = mix(0xd92067, 0xff649a, t)
        m.vertex(p, [-Math.cos(a) * t, 0.78, -Math.sin(a) * t], mix(c, 0xffdeea, 0.35 * s * s + 0.32 * t * t))
        const b = start + j * 5 + k + 2
        if (j && k < 2) m.indices.push(b - 5, b, b + 1, b - 5, b + 1, b - 4)
      }
    }
  }
  m.bend = 0.9
  m.oval([0, 0.162, 0], [0.073, 0.08, 0.073], 0xe35815, 12, 7, 0, 0, 0xffcf31)
  for (let i = 0; i < 10; i++) {
    const p = polar([0, 0.24, 0], i * 2.4, 0.068 - i * 0.004, 0.028 * Math.sin(i * 4))
    m.tube([0, 0.125, 0], p, 0.005, 0.004, 0xff9a29, 5, 0xffdf68)
    m.oval(p, [0.012, 0.019, 0.012], 0xffb02a, 7, 4, 0, 0, 0xfff693)
  }
}
export function foodModel(id: SignatureFood) {
  const m = new Model()
  if (id === 'golden') apple(m)
  else if (id === 'F002') carrot(m)
  else if (id === 'spirit') blossom(m)
  else berries(m, id)
  return m
}

// One small mesh per magical item. Phase is constant across each particle.
export function foodEffects(id: SignatureFood) {
  const m = new Model()
  if (id === 'F001' || id === 'F002') return m
  const pink = id === 'spirit',
    gold = id === 'golden'
  const color = pink ? 0xff9cc8 : gold ? 0xffdc57 : id === 'moonberry' ? 0x83faff : 0xd878ff
  for (let i = 0; i < (pink ? 3 : 7); i++) {
    m.bend = (i + 0.5) / (pink ? 3 : 7)
    const p = polar([0, 0.17, 0], i * 2.4, pink ? 0.223 : 0.198, 0.115 * Math.sin(i * 4))
    if (pink) m.oval(p, [0.014, 0.027, 0.007], color, 7, 4, i, 0, 0xffedf2)
    else {
      const r = gold ? 0.018 : 0.009
      m.oval(p, [0.004, r, 0.004], color, 4, 2)
      m.oval(p, [r * 0.81, 0.003, 0.004], color, 4, 2)
    }
  }
  return m
}
