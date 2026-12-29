import { foodModel, foodEffects, signatureFoods, type SignatureFood } from './foodModels'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { Model } from './geometry'
import { items, type ItemId } from './items'
import { dist, tau } from './layout'
import type { Lighting } from './light'
import type { Game } from './play'

const oak = 0x8a5230,
  pale = 0xe9b979,
  brass = 0xffb63d,
  dark = 0x5b3323,
  teal = 0x11736c
// Item shapes, about 30 cm across, resting on y = 0 with their grip near it.
function cap(luminous = false) {
  return (m: Model, glow: Model) => {
    m.tube([0, 0, 0], [0.01, 0.21, 0], 0.057, 0.039, 0xf0cf9a, 9, 0xfff7dc, true)
    const top = luminous ? glow : m
    top.oval(
      [0.01, 0.21, 0],
      [0.161, 0.112, 0.16],
      luminous ? 0x1487be : 0x934125,
      13,
      7,
      0.12,
      0,
      luminous ? 0x99ffe4 : 0xef9341,
    )
    for (let j = 0; j < 6; j++)
      top.oval(
        [0.01 + 0.095 * Math.sin(j * 1.05), 0.303, 0.095 * Math.cos(j * 1.05)],
        [0.019, 0.009, 0.019],
        0xfff5cd,
        6,
        4,
      )
  }
}
function bloom(moon = false) {
  return (m: Model, glow: Model) => {
    m.tube([0, 0, 0], [0, 0.23, 0], 0.017, 0.012, 0x488844, 6)
    for (let i = 0; i < 4; i++) m.leaf([0, 0.05, 0], i * 1.57, 0.16, 0.11, 0.045, 0x286656, 0x83c45b)
    for (let i = 0; i < 10; i++)
      (moon ? glow : m).leaf(
        [0, 0.225, 0],
        i * 2.4,
        i < 5 ? 0.19 : 0.13,
        i < 5 ? 0.09 : 0.145,
        0.071,
        moon ? 0x5e9bff : 0xec5095,
        moon ? 0xeeffff : 0xffedcb,
        0.01,
      )
    glow.oval([0, 0.28, 0], [0.06, 0.052, 0.06], moon ? 0x92fffc : 0xffbc54)
  }
}
const shapes: Record<Exclude<ItemId, SignatureFood>, (m: Model, glow: Model) => void> = {
  mushroom: cap(),
  glowshroom: cap(true),
  moonflower: bloom(true),
  honey(m) {
    for (const [x, y] of [
      [0, 0.09],
      [-0.078, 0.22],
      [0.078, 0.22],
      [0, 0.35],
    ]) {
      m.tube([x, y, -0.045], [x, y, 0.045], 0.092, 0.092, 0xd87715, 6, 0xffcf51, true)
      m.tube([x, y, 0.045], [x, y, 0.052], 0.059, 0.059, 0xf69619, 6, 0xffae21, true)
    }
    m.oval([0.07, 0.105, 0.03], [0.036, 0.072, 0.032], 0xffbc25)
  },
  apple(m) {
    m.oval([0, 0.12, 0], [0.135, 0.12, 0.135], 0xb51f2a, 14, 9, 0, 0, 0xff7046)
    m.oval([0.05, 0.17, 0.09], [0.022, 0.028, 0.012], 0xffd9b0, 6, 4)
    m.tube([0, 0.21, 0], [0.025, 0.3, 0], 0.014, 0.011, dark, 6, dark, true)
    m.leaf([0.015, 0.27, 0], 0.4, 0.16, 0.03, 0.05, 0x388338, 0xb5e64b)
  },
  flask(m) {
    m.oval([0, 0.17, 0], [0.13, 0.17, 0.085], teal, 14, 9, 0, 0, 0x3ba596)
    m.tube([0, 0.3, 0], [0, 0.39, 0], 0.045, 0.04, brass, 10, brass, true)
    m.tube([0, 0.38, 0], [0, 0.43, 0], 0.052, 0.046, dark, 10, dark, true)
    m.tube([0, 0.14, 0], [0, 0.19, 0], 0.133, 0.133, dark, 14)
    m.oval([0, 0.165, 0.125], [0.03, 0.03, 0.014], brass, 8, 5)
  },
  brush(m) {
    m.tube([0, 0.09, -0.2], [0, 0.1, 0.02], 0.032, 0.04, oak, 9, 0xb8733c, true)
    m.oval([0, 0.11, 0.13], [0.085, 0.036, 0.15], oak, 14, 6, 0, 0, 0xc98246)
    for (let i = 0; i < 15; i++) {
      const x = ((i % 3) - 1) * 0.044,
        z = 0.035 + Math.floor(i / 3) * 0.047
      m.tube([x, 0.1, z], [x * 1.15, 0.01, z], 0.02, 0.016, 0xffe5a9, 5, 0xfff6d9, true)
    }
  },
  lantern(m, glow) {
    m.tube([0, 0, 0], [0, 0.05, 0], 0.125, 0.11, dark, 12, brass, true)
    m.tube([0, 0.27, 0], [0, 0.36, 0], 0.135, 0.04, brass, 12, 0xffdb87, true)
    for (let i = 0; i < 4; i++) {
      const a = (i * tau) / 4 + 0.785
      const x = Math.cos(a) * 0.1,
        z = Math.sin(a) * 0.1
      m.tube([x, 0.04, z], [x, 0.29, z], 0.014, 0.014, dark, 5)
    }
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 8,
        b = a + Math.PI / 8
      m.tube(
        [Math.cos(a) * 0.075, 0.36 + Math.sin(a) * 0.1, 0],
        [Math.cos(b) * 0.075, 0.36 + Math.sin(b) * 0.1, 0],
        0.013,
        0.013,
        brass,
        5,
      )
    }
    glow.oval([0, 0.15, 0], [0.06, 0.09, 0.06], 0xffb13d, 8, 6, 0, 0, 0xfff2a8)
  },
  wood(m) {
    for (const [x, y, turn] of [
      [-0.07, 0.065, 0.06],
      [0.075, 0.062, -0.08],
      [0, 0.17, 0.02],
    ]) {
      m.tube([x - turn, y, -0.23], [x + turn, y, 0.23], 0.065, 0.06, oak, 8, 0x9d6238)
      for (const s of [-1, 1]) {
        m.oval([x + turn * s, y, 0.23 * s], [0.058, 0.058, 0.012], pale, 9, 4)
        m.oval([x + turn * s, y, 0.238 * s], [0.026, 0.026, 0.009], 0xc48a4d, 7, 4)
      }
    }
  },
  stone(m) {
    m.oval([0, 0.11, 0], [0.17, 0.12, 0.145], 0x6d7a80, 8, 5, 0.1, 0.14, 0xb4bdb8)
    m.oval([0.12, 0.05, 0.1], [0.07, 0.055, 0.065], 0x66737a, 7, 4, 0.2, 0.12, 0xa3aeaa)
  },
}
type Ware = { parts: Mesh[]; flame: Mesh | null }

// Draws the held item and everything lying in the grass. Meshes are cloned
// from one template per item and disposed as soon as they are not needed.
const signatureIds = new Set<ItemId>(signatureFoods)
const isSignature = (id: ItemId): id is SignatureFood => signatureIds.has(id)
export function wareFactory(light: Lighting) {
  const matte = light.paint('Wares', 'ACTOR'),
    magic = light.paint('Lantern light', 'MAGIC')
  const food = light.paint('Food', 'ACTOR', 'FOOD').setFloat('signature', 1)
  const stars = light.paint('Food glints', 'ACTOR', 'MAGIC', 'FOOD_FX')
  const petals = light.paint('Loose petals', 'ACTOR', 'MAGIC', 'FOOD_FX', 'PETALS')
  const templates = new Map<ItemId, { solid: Mesh; glow: Mesh | null }>()
  const template = (id: ItemId) => {
    let t = templates.get(id)
    if (!t) {
      const special = isSignature(id)
      const solid = special ? foodModel(id) : new Model()
      const glow = special ? foodEffects(id) : new Model()
      if (!special) shapes[id](solid, glow)
      const effect = special ? (id === 'spirit' ? petals : stars) : magic
      t = {
        solid: solid.mesh('Ware ' + id, special ? food : matte),
        glow: glow.pos.length ? glow.mesh('Glow ' + id, effect) : null,
      }
      t.solid.setEnabled(false)
      t.glow?.setEnabled(false)
      templates.set(id, t)
    }
    return t
  }
  function make(id: ItemId, name: string): Ware {
    const { solid, glow } = template(items[id].model)
    const body = solid.clone(name)
    body.setEnabled(true)
    light.add(body)
    const flame = glow && glow.clone(name + ' flame', body)
    flame?.setEnabled(true)
    return { parts: flame ? [body, flame] : [body], flame }
  }
  function remove(w: Ware) {
    light.remove(w.parts[0])
    for (const m of [...w.parts].reverse()) m.dispose()
  }
  return { make, remove, food, matte }
}

export function wares(light: Lighting) {
  const { make, remove, matte } = wareFactory(light)
  let held: (Ware & { id: ItemId }) | null = null
  const lying = new Map<number, Ware>()
  let plots: ReturnType<typeof plot>[] | undefined
  function plot(p: Game['plants'][number]) {
    const base = new Model()
    const hanging = p.item === 'apple' || p.item === 'honey'
    const y = hanging ? 1.46 : 0
    if (hanging && p.anchor) {
      const t = p.anchor
      base.tube([t.x - p.x, t.y - p.y + 2.4, t.z - p.z], [0, y + 0.56, 0], 0.12, 0.046, oak, 9)
      for (let i = 0; i < 8; i++) base.leaf([0, y + 0.55, 0], i * 2.4, 0.49, 0.04, 0.14, 0x25593a, 0x98cd44)
    } else if ((p.def.depleted === 'leaves' && p.item !== 'F001') || p.item === 'golden') {
      base.tube([0, 0, 0], [0, 0.63, 0], 0.06, 0.028, 0x416539, 7)
      for (let j = 0; j < 3; j++) {
        const a = (j * tau) / 3 + p.ry
        base.tube([0, 0.18, 0], [0.32 * Math.cos(a), 0.62, 0.32 * Math.sin(a)], 0.035, 0.018, 0x416539, 6)
      }
      for (let i = 0; i < 25; i++)
        base.leaf(
          [0, 0.04, 0],
          i * 2.4,
          0.69 - i * 0.021,
          0.21 + i * 0.021,
          0.17,
          p.item === 'shadowberry' ? 0x211b41 : 0x155446,
          p.item === 'shadowberry' ? 0x714995 : 0x71b654,
          0.15,
        )
    }
    const stem = base.pos.length ? base.mesh('Foliage ' + p.key, matte) : null
    stem?.position.set(p.x, p.y, p.z)
    const count = ['F001', 'apple', 'mushroom', 'glowshroom', 'moonberry', 'shadowberry'].includes(p.item) ? 3 : 1
    const parts = Array.from({ length: count }, (_, i) => {
      const {
          parts: [m],
          flame,
        } = make(p.def.model, p.key),
        a = (i * tau) / 3 + p.ry
      const radius = count === 1 ? 0 : p.item === 'F001' ? 0.74 : 0.32
      m.position.set(
        p.x + radius * Math.cos(a),
        p.y +
          y +
          (p.item === 'F001' ? 0.66 : p.item === 'F002' ? -0.19 : 0) +
          (stem && !hanging ? 0.52 : 0) +
          (i === 1 ? 0.08 : 0),
        p.z + radius * Math.sin(a),
      )
      m.scaling.setAll(p.item === 'F002' ? 2.85 : p.item === 'F001' ? 1.86 : hanging ? 1.58 : count === 1 ? 2 : 1.46)
      m.rotation.y = isSignature(p.item) ? Math.PI / 2 - a : a
      return { m, flame }
    })
    return (g: Game, range: number) => {
      const d = dist(p, g.p),
        on = d < range && g.available(p)
      stem?.setEnabled(d < range)
      for (const { m, flame } of parts) {
        m.setEnabled(on)
        if (isSignature(p.item)) flame?.setEnabled(on && d < 14)
      }
    }
  }
  return (game: Game, palm: TransformNode, range = 48) => {
    plots ??= game.plants.map(plot)
    for (const update of plots) update(game, range)
    const want = game.held?.id
    if (held && held.id !== want) {
      remove(held)
      held = null
    }
    if (want && !held) {
      held = { id: want, ...make(want, 'Held item') }
      const { at, turn, scale } = items[want].hold,
        body = held.parts[0]
      body.parent = palm
      body.position.set(...at)
      body.rotation.set(...turn)
      body.scaling.setAll(scale)
    }
    if (held?.id === 'lantern') held.flame?.setEnabled(game.lit)
    const here = new Set<number>()
    for (const d of game.drops) {
      if (dist(d, game.p) > Math.min(range, 42)) continue
      here.add(d.id)
      const existing = lying.get(d.id)
      if (existing) {
        if (isSignature(d.item as ItemId)) existing.flame?.setEnabled(dist(d, game.p) < 14)
        existing.parts[0].scaling.setAll(d.qty > 1 ? 1.7 : 1.45)
        continue
      }
      const w = make(d.item as ItemId, 'Dropped item')
      if (isSignature(d.item as ItemId)) w.flame?.setEnabled(dist(d, game.p) < 14)
      w.parts[0].position.set(d.x, d.y, d.z)
      w.parts[0].rotation.y = d.id * 2.4
      w.parts[0].scaling.setAll(d.qty > 1 ? 1.7 : 1.45)
      lying.set(d.id, w)
    }
    for (const [id, w] of lying)
      if (!here.has(id)) {
        remove(w)
        lying.delete(id)
      }
  }
}
