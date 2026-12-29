import { Model, mix, plant, polar, type V } from './geometry'
import { rng, tau, type Spot } from './layout'
import { crown, oak, pine, rock, trunk } from './grove'
import { blades, fern, flower, shrub } from './meadow'
import type { Lighting } from './light'

// The clearing on the title screen. The camera looks along -z with +x on the
// right. It reuses the forest's plants, but is only as large as the view.
const ease = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
export function lawn(x: number, z: number) {
  const back = Math.max(0, -z - 9)
  return (
    0.05 * Math.sin(x * 0.9 + 1) * Math.cos(z * 0.7) +
    0.018 * back +
    ease(4, 40, back) * (1.1 * Math.sin(x * 0.11 + 1.7) + 0.7 * Math.sin(x * 0.23 + z * 0.1))
  )
}

function slab(m: Model, corners: V[], color: number, top = color) {
  const [a, b, , d] = corners
  const u = b.map((v, i) => v - a[i]),
    w = d.map((v, i) => v - a[i])
  const n: V = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
  const l = Math.hypot(...n)
  const start = corners.map((p, i) => m.vertex(p, [n[0] / l, n[1] / l, n[2] / l], i < 2 ? color : top))[0]
  m.indices.push(start, start + 1, start + 2, start, start + 2, start + 3)
}
function box(m: Model, [x, y, z]: V, [w, h, d]: V, color: number, top = color) {
  const a = x - w / 2,
    b = x + w / 2,
    c = z - d / 2,
    e = z + d / 2,
    t = y + h
  slab(m, [[a, y, e], [b, y, e], [b, t, e], [a, t, e]], color, top)
  slab(m, [[b, y, c], [a, y, c], [a, t, c], [b, t, c]], color, top)
  slab(m, [[b, y, e], [b, y, c], [b, t, c], [b, t, e]], color, top)
  slab(m, [[a, y, c], [a, y, e], [a, t, e], [a, t, c]], color, top)
  slab(m, [[a, t, e], [b, t, e], [b, t, c], [a, t, c]], top)
}

const beam = 0x7a4a2c,
  plaster = 0xf3dcae
// Timber cottage under a mossy roof. Its gable and door face the camera.
function cottage() {
  const m = new Model(),
    rand = rng(41)
  box(m, [0, -0.5, 0], [3.7, 0.72, 3.1], 0x8c7f76, 0xb7a998)
  box(m, [0, 0.2, 0], [3.4, 1.75, 2.8], 0xdcb983, plaster)
  // Both gables, then the roof that overhangs them.
  for (const s of [1, -1]) {
    const z = 1.4 * s
    const start = m.vertex([-1.7, 1.95, z], [0, 0, s], plaster)
    m.vertex([1.7, 1.95, z], [0, 0, s], plaster)
    m.vertex([0, 3.5, z], [0, 0, s], 0xffecc4)
    m.indices.push(start, start + 1, start + 2)
  }
  for (const x of [-1.66, -0.62, 0.66, 1.66]) box(m, [x, 0.2, 1.42], [0.15, 1.78, 0.12], beam)
  box(m, [0, 1.88, 1.43], [3.6, 0.17, 0.14], beam)
  box(m, [0, 0.2, 1.43], [3.5, 0.13, 0.12], beam)
  for (const s of [-1, 1]) {
    m.tube([s * 2.14, 1.55, 1.62], [0, 3.72, 1.62], 0.1, 0.1, beam, 5, 0x9a6138, true)
    for (let j = 0; j < 7; j++)
      for (let k = 0; k < 6; k++) {
        const t = (j + 0.5) / 7,
          p: V = [s * 2.12 * (1 - t), 1.6 + 2.14 * t, -1.6 + k * 0.62 + (rand() - 0.5) * 0.16]
        m.oval(p, [0.36, 0.19, 0.42], 0x4b7d33, 7, 4, -s * 0.8, 0.12, mix(0x86b63f, 0xb4d455, rand()))
      }
  }
  m.oval([0, 3.76, 0], [0.25, 0.16, 1.8], 0x5e8d38, 8, 5, 0, 0.1, 0xb9d95a)
  // Door under its own little porch, two lit windows, chimney.
  box(m, [0.02, 0.2, 1.44], [0.86, 1.42, 0.08], 0x6b3d24, 0x8d5531)
  m.oval([0.3, 0.88, 1.51], [0.05, 0.05, 0.04], 0xffcf5c, 6, 4)
  for (const s of [-1, 1]) m.tube([0.02 + s * 0.62, 0.05, 2.1], [0.02 + s * 0.62, 1.68, 2.1], 0.06, 0.06, beam, 6)
  for (let j = 0; j < 5; j++)
    m.oval([-0.62 + j * 0.32, 1.8, 1.82], [0.24, 0.13, 0.46], 0x55872f, 7, 4, 0, 0.12, 0xacd04c)
  for (const [x, y] of [[-1.15, 0.86], [1.18, 0.86], [0, 2.42]]) {
    box(m, [x, y, 1.42], [0.6, 0.62, 0.1], beam)
    box(m, [x, y + 0.07, 1.47], [0.46, 0.48, 0.07], 0xffc65e, 0xfff0a8)
    box(m, [x, y + 0.07, 1.51], [0.05, 0.48, 0.05], beam)
    box(m, [x, y + 0.28, 1.51], [0.46, 0.05, 0.05], beam)
  }
  box(m, [1.05, 2.4, -0.5], [0.46, 1.7, 0.46], 0x8d6f63, 0xb99a86)
  for (let j = 0; j < 3; j++) box(m, [0.02, 0.02 - j * 0.13, 2.05 + j * 0.3], [1.5, 0.15, 0.7], 0x9d6a40, 0xc08a55)
  return m
}
function mill() {
  const m = new Model()
  m.tube([0, -0.6, 0], [0, 4.3, 0], 1.35, 0.86, 0xc9b79c, 10, 0xfff0d2)
  m.tube([0, 4.2, 0], [0, 4.5, 0], 1.08, 1.02, beam, 10, beam, true)
  m.tube([0, 4.5, 0], [0, 5.75, 0], 1.04, 0.08, 0xb9472f, 10, 0xe8704a)
  box(m, [0, -0.1, 1.12], [0.62, 1.3, 0.3], 0x6b3d24)
  box(m, [0, 2.5, 0.86], [0.44, 0.55, 0.3], 0x6b4a34)
  m.tube([0, 4.42, 0.6], [0, 4.42, 1.5], 0.13, 0.12, beam, 7, beam, true)
  return m
}
function sails() {
  const m = new Model()
  m.oval([0, 0, 0.05], [0.23, 0.23, 0.18], 0xb9472f)
  for (let i = 0; i < 4; i++) {
    const a = (i * tau) / 4 + 0.6,
      c = Math.cos(a),
      s = Math.sin(a)
    const at = (r: number, w: number, z = 0.02): V => [c * r - s * w, s * r + c * w, z]
    m.tube([0, 0, 0], at(3, 0), 0.07, 0.045, beam, 5)
    slab(m, [at(0.7, 0.05), at(2.95, 0.05), at(2.95, 0.68), at(0.7, 0.6)], 0xe9d9b6, 0xfffbe8)
    for (let j = 0; j < 5; j++) m.tube(at(0.75 + j * 0.54, 0, 0.05), at(0.75 + j * 0.54, 0.66, 0.05), 0.025, 0.025, beam, 4)
    m.tube(at(0.7, 0.62, 0.05), at(2.95, 0.68, 0.05), 0.03, 0.03, beam, 4)
  }
  return m
}
function peak(seed: number, h: number, r: number) {
  const m = new Model(),
    rand = rng(seed),
    n = 26,
    rows = 9
  const jag = Array.from({ length: n }, () => 0.78 + rand() * 0.44)
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i < n; i++) {
      const t = j / rows,
        a = (i * tau) / n,
        w = r * (1 - t) ** 1.25 * (jag[i] * (1 - t * 0.4) + t * 0.4) * (1 + 0.09 * Math.sin(i * 5 + j * 2))
      const snow = t > 0.62 + 0.12 * Math.sin(i * 2.3)
      m.vertex(
        [Math.cos(a) * w, h * t, Math.sin(a) * w],
        [Math.cos(a) * 0.8, 0.45, Math.sin(a) * 0.8],
        snow ? 0xf4fbff : mix(0x3f7f86, 0x6f94b8, Math.min(1, t * 1.7)),
      )
    }
  for (let j = 0; j < rows; j++) m.join(j * n, (j + 1) * n, n)
  return m
}

// The great oak the pair rest against, with one bough reaching over the scene.
function shelter() {
  const m = new Model(),
    rand = rng(64)
  trunk(m, 1, 0.5, rand)
  const bough: V[] = [[0.05, 1.55, 0.1], [0.55, 2.02, 0.22], [1.15, 2.2, 0.2], [1.75, 2.42, 0.1]]
  for (let i = 1; i < bough.length; i++)
    m.tube(bough[i - 1], bough[i], 0.2 - i * 0.04, 0.165 - i * 0.04, 0x8a4c2f, 8, 0x9c5b38)
  const low = 0x6db545,
    high = 0xdcf06a
  for (const [x, y, z, r] of [
    [-0.9, 2.5, 0.35, 0.62],
    [0.05, 2.75, 0.1, 0.7],
    [0.85, 2.72, 0.1, 0.5],
    [1.5, 2.82, 0, 0.5],
    [2.15, 2.78, 0, 0.42],
  ] as const)
    crown(m, [x, y, z], r, low, high, rand, true)
  // Hanging sprays, individually bent by the wind.
  for (let i = 0; i < 46; i++) {
    const t = rand(),
      j = Math.min(2, Math.floor(t * 3)),
      k = t * 3 - j,
      a = bough[j],
      b = bough[j + 1]
    const p: V = [a[0] + (b[0] - a[0]) * k + (rand() - 0.5) * 0.5, a[1] + (b[1] - a[1]) * k + rand() * 0.3, 0.2 + rand() * 0.4]
    m.bend = 0.5
    m.leaf(p, rand() * tau, 0.09 + rand() * 0.06, -0.03 - rand() * 0.08, 0.042, mix(low, high, 0.3 + rand() * 0.5), 0xe2f27a, 0.03)
  }
  for (let i = 0; i < 14; i++) {
    const p: V = [-0.62 + rand() * 0.5, 1.5 + rand() * 0.75, 0.42 + rand() * 0.15]
    m.leaf(p, rand() * tau, 0.17, -0.07 - rand() * 0.1, 0.06, low, high, 0.03)
  }
  m.bend = 0
  return m
}

export function clearing(light: Lighting) {
  const rand = rng(2207)
  const turf = light.paint('Title lawn', 'GROVE'),
    built = light.paint('Title timber'),
    wood = light.paint('Title trees', 'PLANT', 'GROVE'),
    bloom = light.paint('Title flowers', 'PLANT'),
    grass = light.paint('Title grass', 'PLANT', 'GRASS')
  const spot = (x: number, z: number, s: number, ry = rand() * tau, sink = 0.03): Spot => ({ x, z, s, y: lawn(x, z) - sink, ry })

  // One sheet of ground, finer toward the camera.
  const land = new Model(),
    cols = 72,
    rows = 64
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const z = 14 - 104 * (j / rows) ** 1.7,
        x = (i / cols - 0.5) * (50 + (14 - z) * 1.6)
      const e = 0.2,
        nx = lawn(x - e, z) - lawn(x + e, z),
        nz = lawn(x, z - e) - lawn(x, z + e),
        l = Math.hypot(nx, 2 * e, nz)
      const t = 0.5 + 0.28 * Math.sin(x * 0.8 + z * 0.33) + 0.22 * Math.sin(z * 0.9 - x * 0.41)
      land.vertex([x, lawn(x, z), z], [nx / l, (2 * e) / l, nz / l], mix(0x5fa63a, 0xb4da4c, t))
      if (i < cols && j < rows) {
        const k = j * (cols + 1) + i
        land.indices.push(k, k + 1, k + cols + 1, k + 1, k + cols + 2, k + cols + 1)
      }
    }
  land.mesh('Title lawn', turf).freezeWorldMatrix()

  const tree = shelter().mesh('Shelter oak', wood)
  tree.position.set(-3.28, lawn(-3.28, -0.62) - 0.05, -0.62)
  tree.scaling.set(1.45, 1.3, 1.45)

  const house = cottage().mesh('Cottage', built)
  house.position.set(7.5, lawn(7.5, -12.5) + 0.1, -12.5)
  house.rotation.y = -0.42
  const tower = mill().mesh('Windmill', built),
    wheel = sails().mesh('Sails', built)
  tower.position.set(13.1, lawn(13.1, -31) + 2.4, -31)
  tower.rotation.y = wheel.rotation.y = -0.3
  wheel.position.set(13.1 - 0.45, tower.position.y + 4.42, -31 + 1.45)
  for (const [seed, x, z, h, r] of [
    [5, 49, -112, 47, 40],
    [9, 104, -140, 38, 52],
    [12, 12, -150, 27, 50],
    [17, -64, -150, 31, 60],
  ])
    peak(seed, h, r).mesh('Peak', built).position.set(x, -4, z)
  light.add(house)

  const posts = new Model()
  const at = (i: number): V => {
    const x = 2.7 + i * 0.95,
      z = -8.2 + 0.05 * (i - 4) ** 2 * 0.35
    return [x, lawn(x, z), z]
  }
  for (let i = 0; i < 12; i++) {
    const [x, y, z] = at(i)
    posts.tube([x, y - 0.2, z], [x, y + 0.8, z], 0.105, 0.09, 0x8f5a34, 7, 0xc28a55, true)
    if (i < 11)
      for (const h of [0.32, 0.6]) {
        const b = at(i + 1)
        posts.tube([x, y + h, z], [b[0], b[1] + h, b[2]], 0.052, 0.052, 0xa06a3e, 5, 0xb87d4b)
      }
  }
  light.add(posts.mesh('Fence', built))

  // Woodland layers from near to far. Keep the meadow in the middle open.
  const oaks: Spot[] = [],
    firs: Spot[] = [],
    far: Spot[] = []
  for (const [x, z, s] of [
    [-7.5, -9, 1.15],
    [-10.5, -14, 1.35],
    [-5.2, -20, 1.0],
    [15.2, -14.5, 1.3],
    [21, -24, 1.4],
  ])
    oaks.push(spot(x, z, s))
  for (let i = 0; i < 74; i++) {
    const x = rand() * 104 - 48,
      z = -40 - rand() * 26
    ;(i % 4 ? far : firs).push(spot(x, z, 0.85 + rand() * 0.75, undefined, 0.4))
  }
  plant('Title oaks', oak(false, 321), wood, oaks, 200)
  plant('Title far oaks', oak(false, 321, true), wood, far, 200)
  plant('Title firs', pine(34, true), wood, firs, 200)

  // Boulders in the open and a softer one in the foreground.
  light.add(...plant('Title stones', rock(), wood, [spot(2.15, -4.1, 0.55, 0.4, 0.1), spot(2.9, 1.75, 0.42, 2.1, 0.14), spot(-5.6, -4.6, 0.6)], 200))

  const clear = (x: number, z: number) => !(x > -3.2 && x < -0.35 && z > -0.75 && z < 1.15)
  const beds: Spot[][] = [[], [], [], [], []]
  const patch = (kind: number, x: number, z: number, n: number, s: number, wide = 0.42) => {
    for (let i = 0; i < n; i++) {
      const [u, , v] = polar([x, 0, z], i * 2.4, wide * Math.sqrt(i))
      if (clear(u, v)) beds[kind].push(spot(u, v, s * (0.75 + rand() * 0.5)))
    }
  }
  patch(0, -3.1, 1.75, 6, 0.62, 0.3)
  patch(2, -2.55, 2.35, 4, 0.6, 0.27)
  patch(0, -1.6, 2.15, 5, 0.52, 0.3)
  patch(0, 0.55, -0.6, 3, 0.42, 0.3)
  patch(2, 0.3, 0.1, 5, 0.46, 0.26)
  patch(1, 1.05, 1.1, 3, 0.4, 0.25)
  patch(2, 2.75, 0.95, 6, 0.56, 0.3)
  patch(0, 3.2, 0.2, 6, 0.52, 0.34)
  patch(0, 2.1, 2.55, 3, 0.45, 0.25)
  for (let i = 0; i < 80; i++) {
    const x = rand() * 26 - 11,
      z = -1.5 - rand() * 12
    if (clear(x, z)) patch(Math.floor(rand() * 3), x, z, 2 + rand() * 3, 0.42 + rand() * 0.2)
  }
  for (let i = 0; i < 15; i++) beds[3].push(spot(4 + rand() * 10, -9.8 - rand() * 5, 0.6 + rand() * 0.6))
  for (let i = 0; i < 22; i++) beds[3].push(spot(-12 + rand() * 13, -9 - rand() * 9, 0.9 + rand() * 0.9))
  for (const [x, z] of [[-4.2, 0.9], [-3.9, 1.6], [-4.7, 0.1], [4.4, 1.2], [4.9, 0.1], [-2.6, -1.9]]) beds[4].push(spot(x, z, 0.62))
  for (const [i, model] of [flower(0xfffbe8), flower(0xffc02e), flower(0xff7fb0), shrub(true), fern()].entries())
    plant('Title bed ' + i, model, bloom, beds[i], 200)

  const tufts: Spot[] = []
  for (let i = 0; i < 6200; i++) {
    const d = rand() ** 1.5,
      z = 4.4 - d * 25,
      x = (rand() - 0.5) * (11 + d * 34)
    const under = !clear(x, z)
    tufts.push(spot(x, z, (under ? 0.1 : 0.17) + rand() * (under ? 0.06 : 0.17) + d * 0.12))
  }
  // Only tall windows step back far enough to see this strip.
  for (let i = 0; i < 1100; i++) tufts.push(spot(rand() * 9 - 6, 4.2 + rand() * 7, 0.2 + rand() * 0.16))
  plant('Title grass', blades(), grass, tufts, 200)

  return (t: number) => {
    wheel.rotation.z = -t * 0.32
  }
}
