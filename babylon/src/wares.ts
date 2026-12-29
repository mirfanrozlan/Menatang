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
function cluster(moon = false) {
  return (m: Model, glow: Model) => {
    for (let i = 0; i < 5; i++)
      (moon ? glow : m).oval(
        [0.08 * Math.sin(i * 2.4), 0.08 + i * 0.029, 0.08 * Math.cos(i * 2.4)],
        [0.087, 0.093, 0.087],
        moon ? 0x3358be : 0x301244,
        10,
        7,
        0,
        0,
        moon ? 0xb3faff : 0xb578fc,
      )
    for (let i = 0; i < 4; i++)
      m.leaf([0, 0.24, 0], i * 1.57, 0.14, 0.04, 0.055, 0x174051, moon ? 0x58c6c2 : 0x78508a)
  }
}
const shapes: Record<ItemId, (m: Model, glow: Model) => void> = {
  mushroom: cap(),
  glowshroom: cap(true),
  spirit: bloom(),
  moonflower: bloom(true),
  shadowberry: cluster(),
  moonberry: cluster(true),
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
  golden(m, glow) {
    m.oval([0, 0.154, 0], [0.154, 0.173, 0.15], 0xe57107, 16, 10, 0, 0.035, 0xffeb55)
    for (let i = 0; i < 4; i++) m.leaf([0, 0.31, 0], i * 1.57, 0.16, 0.045, 0.055, 0x2d6549, 0xbadb49)
    glow.oval([0.045, 0.22, 0.127], [0.036, 0.048, 0.022], 0xffed80)
  },
  F001(m) {
    for (const [x, y, z] of [
      [-0.075, 0.08, 0],
      [0.075, 0.08, 0.01],
      [0, 0.08, 0.1],
      [0, 0.17, 0.03],
    ]) {
      m.oval([x, y, z], [0.08, 0.085, 0.08], 0xc7163e, 9, 6, 0, 0, 0xff5443)
      m.oval([x + 0.02, y + 0.05, z + 0.05], [0.017, 0.02, 0.014], 0xffc59f, 5, 3)
    }
    for (let i = 0; i < 3; i++) m.leaf([0, 0.22, 0.02], i * 2.1, 0.15, 0.05, 0.055, 0x388338, 0xb5e64b)
  },
  F002(m) {
    m.tube([0, 0.07, -0.2], [0, 0.08, 0.14], 0.022, 0.085, 0xe4581a, 9, 0xffa034, true)
    m.oval([0, 0.08, 0.14], [0.086, 0.086, 0.05], 0xff9a2e, 9, 5)
    for (let i = 0; i < 6; i++)
      m.leaf([0, 0.09, 0.17], 1.57 + (i - 2.5) * 0.36, 0.24, 0.1, 0.045, 0x297642, 0xabeb47, 0.05)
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
export function wares(light: Lighting) {
  const matte = light.paint('Wares', 'ACTOR'),
    magic = light.paint('Lantern light', 'MAGIC')
  const templates = new Map<ItemId, { solid: Mesh; glow: Mesh | null }>()
  const template = (id: ItemId) => {
    let t = templates.get(id)
    if (!t) {
      const solid = new Model(),
        glow = new Model()
      shapes[id](solid, glow)
      t = { solid: solid.mesh('Ware ' + id, matte), glow: glow.pos.length ? glow.mesh('Glow ' + id, magic) : null }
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
    } else if (p.def.depleted === 'leaves' || p.item === 'golden') {
      base.tube([0,0,0],[0,.63,0],.06,.028,0x416539,7)
      for(let j=0;j<3;j++){
        const a=j*tau/3+p.ry
        base.tube([0,.18,0],[.32*Math.cos(a),.62,.32*Math.sin(a)],.035,.018,0x416539,6)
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
    const count = ['apple', 'mushroom', 'glowshroom', 'moonberry', 'shadowberry'].includes(p.item) ? 3 : 1
    const parts = Array.from({ length: count }, (_, i) => {
      const m = make(p.def.model, p.key).parts[0],
        a = (i * tau) / 3 + p.ry
      const radius = count === 1 ? 0 : 0.32
      m.position.set(
        p.x + radius * Math.cos(a),
        p.y + y + (stem && !hanging ? 0.52 : 0) + (i === 1 ? 0.08 : 0),
        p.z + radius * Math.sin(a),
      )
      m.scaling.setAll(hanging ? 1.58 : count === 1 ? 2 : 1.46)
      m.rotation.y = a
      return m
    })
    const mote = new Model()
    if (p.item === 'golden')
      for (let j = 0; j < 4; j++)
        mote.oval(
          [Math.sin(j * 1.57) * 0.5, 0.1 * j, Math.cos(j * 1.57) * 0.5],
          [0.022, 0.049, 0.022],
          0xffdf58,
          5,
          4,
        )
    const sparks = mote.pos.length ? mote.mesh('Pollen', magic) : null
    return (g: Game) => {
      const d = dist(p, g.p),
        on = d < 48 && g.available(p)
      stem?.setEnabled(d < 48)
      for (const m of parts) m.setEnabled(on)
      if (sparks) {
        sparks.setEnabled(on && d < 14)
        if (on && d < 14) {
          sparks.position.set(p.x, p.y + 0.95 + 0.23 * Math.sin(g.time * 2), p.z)
          sparks.rotation.y = g.time
          sparks.scaling.setAll(Math.max(0.01, Math.sin(g.time * 3)))
        }
      }
    }
  }
  return (game: Game, palm: TransformNode) => {
    plots ??= game.plants.filter((p) => p.item !== 'F001' && p.item !== 'F002').map(plot)
    for (const update of plots) update(game)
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
      if (dist(d, game.p) > 42) continue
      here.add(d.id)
      if (lying.has(d.id)) continue
      const w = make(d.item as ItemId, 'Dropped item')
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
