import { Model, type V } from './geometry'
import { height, rng, tau } from './layout'
import type { Lighting } from './light'

// Stacked waystones and filigree around the original violet gateway.
export function landmarks(light: Lighting) {
  const carving = light.paint('Carved cedar & stone')
  const glow = light.paint('Firelight', 'MAGIC')
  const arch = new Model(),
    seal = new Model(),
    sparks = new Model()
  const point = (a: number, r = 2.62, z = 0): V => [Math.sin(a) * r, 3 + Math.cos(a) * r, z]
  arch.tube([0, -0.65, 0], [0, 0.11, 0], 3.64, 3.34, 0x514758, 28, 0x878893, true)
  arch.oval([0, 0.09, 0], [3.33, 0.11, 3.34], 0x657383, 28, 4)
  for (let i = 0; i < 32; i++) {
    const t = (i * tau) / 32
    arch.tube(point(t), point(t + tau / 32), 0.345, 0.345, i % 4 === 0 ? 0xb5915b : 0x484263, 9)
    for (const s of [-1, 1]) {
      seal.tube(point(t, 2.43, 0.217 * s), point(t + tau / 32, 2.43, 0.217 * s), 0.076, 0.076, 0xedb8ff, 6)
      arch.tube(point(t, 2.91, 0.173 * s), point(t + tau / 32, 2.91, 0.173 * s), 0.055, 0.055, 0xe2b56c, 5)
      if (i % 2 === 0) seal.oval(point(t, 2.67, 0.347 * s), [0.072, 0.112, 0.062], 0x94f7f2, 5, 4, -t)
    }
  }
  for (const s of [-1, 1]) {
    arch.oval([s * 2.31, 0.428, 0.13], [0.81, 1.12, 0.81], 0x454457, 7, 5, -s * 0.29, 0.14, 0xa8a09e)
    for (let j = 0; j < 16; j++) {
      arch.leaf([s * 2.64, 0.63, 0.48], j * 2.4, 0.95 - j * 0.05, 0.5 + j * 0.076, 0.167, 0x25765f, 0xa3cd4b, 0.12)
    }
    arch.oval([s * 0.43, 5.89, 0], [0.189, 0.653, 0.133], 0xcc9651, 9, 6, -s * 0.86)
  }
  seal.oval([0, 5.96, 0], [0.245, 0.606, 0.262], 0x89fff7, 6, 4)
  for (let j = 0; j < 5; j++) {
    const r = 2.37 - j * 0.47
    seal.oval([0, 3, 0], [r, r, 0.03 + j * 0.013], [0x6644bb, 0x7554cb, 0x8868d8, 0x9473de, 0xab92ff][j], 36, 8)
  }
  for (let j = 0; j < 3; j++)
    for (let k = 0; k < 55; k++) {
      const at = (i: number): V => {
        const a = (j * tau) / 3 + i * 0.087
        return [Math.sin(a) * (0.34 + i * 0.036), Math.cos(a) * (0.34 + i * 0.036), 0.143]
      }
      for (const s of [-1, 1]) {
        const a = at(k),
          b = at(k + 1)
        a[2] *= s
        b[2] *= s
        sparks.tube(a, b, 0.028, 0.028, 0xffdefb, 4)
      }
    }
  const stone = arch.mesh('Portal gate', carving),
    runes = seal.mesh('Seal', glow),
    wheel = sparks.mesh('Spiral', glow)
  stone.position.set(0, height(0, -9) - 0.1, -9)
  runes.position.copyFrom(stone.position)
  wheel.position.copyFrom(stone.position)
  wheel.position.y += 3
  light.add(stone)

  // A little berry marker sits in the wedge between the forks.
  const sign = new Model(),
    lantern = new Model()
  const wood = 0x784029
  sign.tube([0, -0.24, 0], [0, 1.84, 0], 0.108, 0.084, wood, 8, 0xad6a36, true)
  for (const y of [1.08, 1.47]) {
    sign.tube([0, y, 0], [-0.67, y + 0.046, 0], 0.073, 0.064, 0xefd08b, 6)
  }
  sign.tube([0.14, 1.81, 0], [-0.77, 1.81, 0], 0.066, 0.053, wood, 6, wood, true)
  sign.tube([-0.62, 1.79, 0], [-0.62, 1.58, 0], 0.026, 0.023, wood)
  sign.oval([-0.62, 1.54, 0], [0.211, 0.104, 0.197], 0x285456, 8, 5)
  lantern.oval([-0.62, 1.38, 0], [0.149, 0.201, 0.155], 0xffbc3c, 8, 5, 0, 0, 0xfff692)
  sign.oval([-0.62, 1.232, 0], [0.168, 0.071, 0.167], 0x285456)
  sign.tube([0.59, 0.951, -0.067], [-0.46, 0.952, -0.067], 0.176, 0.181, 0xa96029, 6, 0xc8762b, true)
  sign.tube([-0.358, 0.952, -0.067], [-0.761, 0.952, -0.067], 0.295, 0.013, 0xd08738, 4)
  for (const s of [-1, 1]) {
    for (const j of [-1, 0, 1])
      sign.oval([0.103 + j * 0.094, 0.9 + Math.abs(j) * 0.091, s * 0.188 - 0.067], [0.077, 0.079, 0.063], 0xff4036)
    sign.oval([0.088, 1.086, s * 0.191 - 0.067], [0.084, 0.041, 0.027], 0x9fd435, 7, 4, 0.45)
  }
  sign.oval([0, 1.864, 0], [0.14, 0.112, 0.14], 0x336c59)
  for (let i = 0; i < 9; i++) sign.leaf([0, 0.04, 0], i * 2.4, 0.42, 0.47, 0.114, 0x247648, 0xb7dd44, 0.12)
  for (const m of [sign.mesh('Berry marker', carving), lantern.mesh('Lantern', glow)]) {
    m.position.set(2.18, height(2.18, 9.29), 9.29)
    light.add(m)
  }
  const rand = rng(771)
  const pollen = new Model()
  for (let i = 0; i < 185; i++) {
    const x = rand() * 38 - 19,
      z = rand() * 38 - 19,
      s = 0.012 + rand() * 0.025
    pollen.oval([x, rand() * 6 + 0.4, z], [s, s * 1.31, s], i % 2 ? 0xfff3ad : 0xffffed, 4, 3)
  }
  const motes = pollen.mesh('Pollen', light.paint('Fireflies', 'MAGIC', 'POLLEN'))
  return (time: number) => {
    wheel.rotation.z = time * 0.39
    motes.position.set(Math.sin(time * 0.27) * 1.1, Math.sin(time * 0.62) * 0.37, Math.cos(time * 0.32))
  }
}
