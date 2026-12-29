import { Model, polar, plant, mix, type V } from './geometry'
import { dist, onPath, paths, rng, tau, type Forest, type Spot } from './layout'
import { surface } from './terrain'
import type { Lighting, Quality } from './light'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'

function blades() {
  const m = new Model()
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4,
      p = polar([0, -0.13, 0], a, i * 0.067)
    const h = 0.58 + 0.46 * Math.sin(a * 5) ** 2
    const l = m.vertex(polar(p, a + 1.57, 0.11), [0, 1, 0], 0x50864b)
    m.vertex(polar(p, a - 1.57, 0.11), [0, 1, 0], 0x619950)
    m.vertex(polar(p, a, 0.28, h), [0, 1, 0], i % 2 ? 0xcce86a : 0x99d357, 0.79)
    m.indices.push(l, l + 1, l + 2)
  }
  return m
}
function fern() {
  const m = new Model()
  m.bend = 0.44
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4,
      p: V = [0, -0.06, 0],
      r = 1.06 - i * 0.105
    const frond = (t: number) => polar(p, a, t * r, t * (1.64 - r * 0.48) - 0.88 * t * t * r)
    m.leaf(p, a, r, 1.64 - r * 1.36, 0.07, 0x317249, 0xa6cb45, 0.14 * r)
    for (let j = 1; j <= 5; j++)
      for (const side of [-1, 1]) {
        const t = j * 0.17
        m.leaf(
          frond(t),
          a + side * (1.04 - t * 0.4),
          0.27 - 0.14 * t,
          0.13 - 0.15 * t,
          0.081 - t * 0.04,
          mix(0x22594b, 0x65ae48, t),
          mix(0x61ad4c, 0xbce651, t),
        )
      }
  }
  return m
}
function flower(c: number) {
  const m = new Model()
  for (let j = 0; j < 3; j++) {
    const p = polar([0, 0, 0], j * 2.4, 0.15 + j * 0.065),
      q = polar(p, j * 2.4, 0.07, 0.35 + j * 0.095)
    m.bend = 0.12
    m.leaf(p, j, 0.25, 0.25, 0.072, 0x317840, 0x9bcc36, 0.045)
    m.tube(p, q, 0.018, 0.009, 0x458542, 3)
    m.bend = 0.56
    for (let i = 0; i < 6; i++)
      m.leaf(q, (i * tau) / 6 + j, 0.134, 0.071 + 0.04 * Math.sin(i), 0.069, c, mix(c, 0xffeedc, 0.25), -0.012)
    m.oval(polar(q, 0, 0, 0.037), [0.052, 0.048, 0.052], 0xf9901e, 5, 2, 0, 0, 0xffdb43)
  }
  return m
}
function shrub(full = false) {
  const m = new Model()
  for (let j = 0; j < (full ? 6 : 4); j++) {
    const a = j * 2.4,
      q = polar([0, 0, 0], a, 0.56 - j * 0.085, 0.27 + j * 0.1)
    m.bend = 0.44
    m.oval(q, [0.51, 0.44, 0.45], 0x205449, 6, 4, 0.31, 0.2, j % 2 ? 0x8bc644 : 0x49b964)
    for (let i = 0; i < 5; i++) {
      const b = i * 2.4
      m.leaf(polar(q, b, 0.29, 0.19), b, 0.29, 0.21, 0.13, 0x418e47, 0xaad747, 0.08)
    }
  }
  return m
}
function mushroom() {
  const m = new Model()
  for (let j = 0; j < 3; j++) {
    const p = polar([0, 0, 0], j * 2.4, j * 0.163),
      h = 0.43 - 0.1 * j
    const q = polar(p, j, 0.043, h)
    m.tube(p, q, h * 0.29, h * 0.145, 0xf0b878, 7, 0xfff5c2)
    m.oval(q, [h * 0.68, h * 0.51, h * 0.68], 0xdc432d, 9, 5, 0.1, 0.11, 0xff9a3e)
    for (let i = 0; i < 6; i++) m.oval(polar(q, i * 2.4, h * 0.35, h * 0.41), [0.04, 0.017, 0.04], 0xffeca5, 5, 3)
  }
  return m
}
function bush() {
  const m = new Model()
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4
    const p = polar([0, 0, 0], a, 0.82 - i * 0.048, 0.44 + i * 0.12)
    for (let j = 0; j < 3; j++) {
      const q = polar(p, a + j * 2.1, 0.127, j * 0.094)
      m.oval(q, [0.139, 0.154, 0.135], 0xc7163e, 8, 5, 0, 0, 0xff5443)
      m.oval(polar(q, a, 0.096, 0.089), [0.03, 0.034, 0.03], 0xffc59f, 5, 3)
    }
    m.leaf(polar(p, a, 0.02, 0.285), a, 0.28, 0.16, 0.125, 0x388338, 0xb5e64b)
  }
  return m
}
function root() {
  const m = new Model()
  m.oval([0, 0.16, 0], [0.32, 0.43, 0.32], 0xe4581a, 10, 6, 0.19, 0.08, 0xffb834)
  m.bend = 0.65
  for (let j = 0; j < 12; j++)
    m.leaf([-0.03, 0.44, 0], j * 2.4, 0.68 - j * 0.05, 0.43 + j * 0.053, 0.15, 0x297642, 0xabeb47, 0.21)
  return m
}

export function meadow(light: Lighting, f: Forest, contacts: (plots: Spot[][]) => void, sites: Spot[] = f.crops) {
  const rand = rng(667)
  const ground = light.paint('Wild gardens', 'PLANT')
  const grassMat = light.paint('Breeze', 'PLANT', 'GRASS')
  const plots: Spot[][] = Array.from({ length: 8 }, () => [])
  const grass: Spot[] = []
  const spot = (x: number, z: number, s: number) => ({ x, z, s, y: surface(x, z) - 0.025, ry: rand() * tau })
  const free = (x: number, z: number, r: number) =>
    !onPath(x, z, r) && !sites.some((t) => (x - t.x) ** 2 + (z - t.z) ** 2 < 1.3)
  function drift(x: number, z: number, kind: number, n: number, s = 1) {
    for (let i = 0; i < n; i++) {
      const a = rand() * tau,
        r = 0.37 * Math.sqrt(i) * s
      const u = x + Math.cos(a) * r,
        v = z + Math.sin(a) * r
      if (free(u, v, 0.15)) plots[kind].push(spot(u, v, s * (0.61 + rand() * 0.6)))
    }
  }
  for (const p of f.flowers) drift(p.x, p.z, Math.floor(rand() * 3), 3, p.s)
  for (const t of [...f.oaks, ...f.rocks, ...f.pines]) {
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4 + rand(),
        r = (1 + rand() * 2) * t.s
      const x = t.x + r * Math.cos(a),
        z = t.z + r * Math.sin(a)
      if (free(x, z, 0.82)) plots[i < 3 ? 3 : i === 3 ? 4 : 5].push(spot(x, z, 0.65 + rand() * 0.87))
    }
  }
  for (const p of paths.flat()) {
    const a = rand() * tau,
      r = p.w + 0.39 + rand() * 1.85
    const x = p.x + r * Math.cos(a),
      z = p.z + r * Math.sin(a)
    if (rand() < 0.21) drift(x, z, Math.floor(rand() * 3), 3 + rand() * 4, 0.71 + rand() * 0.48)
    if (rand() < 0.47 && free(x, z, 0.23)) plots[rand() < 0.19 ? 3 : 5].push(spot(x, z, 0.45 + rand() * 0.55))
    if (rand() < 0.47) {
      const b = p.w * (0.46 + rand() * 0.68)
      plots[6].push(spot(p.x + b * Math.cos(a), p.z + b * Math.sin(a), 0.044 + rand() * 0.12))
    }
  }
  for (const [x, z, c, n, s] of [
    [3.3, 2.9, 0, 11, 1.13],
    [-2.9, 3.5, 2, 10, 1.14],
    [2.4, 5.8, 2, 8, 0.92],
    [-3.65, 6, 0, 9, 1.12],
    [0.1, 9.7, 1, 10, 1.2],
    [4, 12, 0, 9, 1],
    [6.3, 12, 4, 4, 1.35],
    [-3, 1.5, 5, 3, 1],
  ])
    drift(x, z, c, n, s)
  // Small low islands break up the open valley while leaving both roads clear.
  for (let i = 0; i < 220; i++) {
    const x = rand() * 164 - 82,
      z = rand() * 164 - 82
    if (Math.hypot(x, z) > 15 && free(x, z, 2)) drift(x, z, 3, 2, 1.28)
  }
  for (const t of f.grass) {
    for (let j = 0; j < 3; j++) {
      const x = t.x + rand() * 1.4,
        z = t.z + rand() * 1.4
      if (!onPath(x, z, 0.09)) grass.push(spot(x, z, t.s * (0.57 + rand() * 0.66)))
    }
  }
  for (let i = 0; i < 7600; i++) {
    const x = rand() * 57 - 28,
      z = rand() * 51 - 16
    if (!onPath(x, z, 0.07)) grass.push(spot(x, z, 0.16 + rand() * 0.28))
  }
  const pebble = new Model()
  pebble.oval([0, 0, 0], [1.1, 0.43, 0.81], 0x966550, 6, 3, 0.08, 0.19, 0xe9b588)
  contacts(plots)
  const detail: { m: Mesh; range: number; count: number }[] = []
  for (const [i, model] of [
    flower(0xfff7cc),
    flower(0xffae26),
    flower(0xff5094),
    shrub(),
    mushroom(),
    fern(),
    pebble,
    blades(),
  ].entries()) {
    const list = i === 7 ? grass : plots[i]
    for (const m of plant(
      ['Daisies', 'Buttercups', 'Cosmos', 'Shrubs', 'Toadstools', 'Bracken', 'Pebbles', 'Meadow'][i],
      model,
      i === 7 ? grassMat : ground,
      list,
      i === 7 ? 19 : 26,
    )) {
      detail.push({ m, range: [24, 24, 24, 42, 21, 22, 23, 38][i], count: m.thinInstanceCount })
    }
  }
  const berry = bush().mesh('Sweet Berry', ground),
    carrot = root().mesh('Crunch Root', ground)
  const foliage = shrub(true).mesh('Berry leaves', ground)
  const crops = f.crops.map((t) => {
    if (t.prop === 'bush') {
      const leaves = foliage.clone('Berry leaves')
      leaves.position.set(t.x, t.y, t.z)
      leaves.rotation.y = t.ry
      leaves.freezeWorldMatrix()
    }
    const src = t.prop === 'bush' ? berry : carrot
    const m = src.clone(src.name)
    m.position.set(t.x, t.y, t.z)
    m.rotation.y = t.ry
    m.freezeWorldMatrix()
    light.add(m)
    return m
  })
  foliage.setEnabled(false)
  berry.setEnabled(false)
  carrot.setEnabled(false)
  return (time: number, player: { x: number; z: number }, quality: Quality) => {
    const scale = quality === 'Low' ? 0.51 : quality === 'Medium' ? 0.79 : 1
    for (const { m, range, count } of detail) {
      const b = m.getBoundingInfo().boundingSphere
      const active = dist(player, b.centerWorld) < range * scale + b.radiusWorld
      m.setEnabled(active)
      if (active && m.name === 'Meadow') m.thinInstanceCount = Math.max(1, Math.floor(count * scale * scale))
    }
    crops.forEach((m, i) => m.setEnabled(time >= f.crops[i].readyAt))
  }
}
