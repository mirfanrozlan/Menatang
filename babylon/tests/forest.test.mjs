import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { shared } from '../build.mjs'

const bundle = await build({
  ...shared,
  platform: 'node',
  write: false,
  metafile: true,
  stdin: {
    contents: "export * from './src/layout.ts';export * from './src/play.ts';export * from './src/camera.ts'",
    resolveDir: process.cwd(),
  },
})
const { orbit, Game, layout, spawn, height, paths, dist, bound, need, gain, petting } = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64')
)
const dt = 1 / 60
const idle = new Set()
const seconds = (game, n, keys = idle) => {
  for (let i = 0; i < Math.round(n * 60); i++) game.update(dt, keys, false)
}
test('simulation can run with neither rendering library nor a browser', () => {
  assert.deepEqual(
    Object.keys(bundle.metafile.inputs).filter((f) => /node_modules|world\.js/.test(f)),
    [],
  )
  const f = layout()
  assert.deepEqual([f.oaks.length, f.pines.length, f.rocks.length, f.crops.length, f.capacity], [70, 110, 40, 24, 22])
  assert.deepEqual(layout().crops, f.crops)
  assert.ok(Math.abs(f.crops[12].x + 21.78) < 0.01)
  assert.ok(Math.abs(f.crops[12].z - 28.57) < 0.01)
  assert.equal(height(0, 0), 0.6)
})
test('both paths stay clear with mounted radius', () => {
  const f = layout()
  for (const path of paths.slice(0, 2))
    for (const point of path) {
      for (const tree of f.colliders.slice(0, -1)) assert.ok(dist(point, tree) >= tree.r + 0.8)
    }
})
test('orbit-relative movement, sprint, jump and landing', () => {
  const g = new Game(layout())
  assert.deepEqual([g.p.x, g.p.z], [spawn.x, spawn.z])
  g.update(dt, idle, true)
  assert.ok(!g.p.grounded && g.p.vy > 0)
  seconds(g, 1, new Set(['KeyW']))
  assert.ok(g.p.grounded)
  assert.ok(g.p.z > spawn.z + 4)
  assert.equal(g.p.y, height(g.p.x, g.p.z))
  const x = g.p.x
  seconds(g, 0.5, new Set(['KeyD', 'ShiftLeft']))
  assert.ok(g.p.x < x - 3 && g.p.stamina < 100)
  seconds(g, 1)
  assert.equal(g.p.stamina, 100)
})
test('a trunk and world boundary block forward travel', () => {
  const g = new Game(layout()),
    oak = g.forest.oaks.find((t) => dist(t, { x: 5, z: 14 }) < 1)
  const at = (x, z) => Object.assign(g.p, { x, z, y: height(x, z) })
  at(oak.x, oak.z - 3)
  seconds(g, 1, new Set(['KeyW']))
  assert.ok(Math.abs(dist(oak, g.p) - oak.s * 0.5 - 0.4) < 1e-6)
  at(0, bound - 1)
  seconds(g, 1, new Set(['KeyW']))
  assert.equal(g.p.z, bound)
})
test('food can be harvested only once and independently regrows', () => {
  const g = new Game(layout())
  for (const crop of [g.forest.crops[12], g.forest.crops[16]]) {
    g.p.x = crop.x
    g.p.z = crop.z
    g.wild = []
    const old = g.count(crop.item)
    assert.equal(g.interact().crop, crop)
    g.gather(crop)
    const next = g.count(crop.item)
    assert.ok(next >= old+crop.def.min && next <= old + crop.def.max)
    g.gather(crop)
    assert.equal(g.count(crop.item), next)
    assert.ok(crop.readyAt === g.time + crop.def.seconds)
    g.time = crop.readyAt - 0.01
    assert.equal(g.interact(), undefined)
    g.time = crop.readyAt
    assert.equal(g.interact().crop, crop)
  }
})
test('existing forest progression unlocks the saddle and sprint', () => {
  const g = new Game(layout())
  assert.equal(g.quest.id, 'Q001')
  assert.equal(need('C001'), 30)
  assert.equal(gain('C002', 'F001'), 20)
  assert.equal(gain('C003', 'F002'), 24)
  for (const crop of g.forest.crops.slice(0, 3)) {
    Object.assign(g.p, { x: crop.x, z: crop.z })
    g.gather(crop)
  }
  assert.equal(g.quest.id, 'Q002')
  const w = g.wild.find((a) => a.id === 'C002')
  Object.assign(g.p, { x: w.x, z: w.z })
  g.random = () => 0.8
  for (let i = 0; i < 3; i++) g.tame(w, 'F001')
  assert.equal(g.active.id, 'C002')
  assert.equal(g.quest.id, 'Q003')
  g.mount()
  assert.equal(g.riding, false)
  for (let i = 0; i < 5; i++) g.feed('F001')
  assert.equal(g.quest.id, 'Q004')
  assert.ok(g.state.gear.includes('I006'))
  g.mount()
  assert.equal(g.riding, true)
  g.sprint()
  assert.equal(g.boost, 3)
  seconds(g, 0.3, new Set(['KeyW']))
  assert.ok(g.state.stats.rideDist > 0)
  g.mount()
  assert.equal(g.riding, false)
})
test('a Leafbun partner grants the original gathering bonus', () => {
  const g = new Game(layout())
  const w = g.wild[0]
  g.random = () => 0.58
  g.join(w) // wild Leafbuns are befriended through trust; see feelings.test.mjs
  assert.equal(g.partner.id, 'C001')
  const t = g.forest.crops[0]
  Object.assign(g.p, { x: t.x, z: t.z })
  g.gather(t)
  assert.equal(g.state.stats.foraged, 5)
})
test('orbit follows both main trails in both directions above the ground', (t) => {
  let minimum = Infinity,
    maximum = 0,
    total = 0
  for (const path of paths.slice(0, 2))
    for (const riding of [false, true])
      for (const reverse of [false, true]) {
        const g = new Game(layout())
        g.riding = riding
        const track = reverse ? [...path].reverse() : path
        for (let i = 0; i < track.length; i++) {
          const { x, z } = track[i]
          if (z < -4) continue
          const last = track[Math.max(0, i - 4)],
            next = track[Math.min(track.length - 1, i + 4)]
          g.cam.yaw = Math.atan2(last.x - next.x, last.z - next.z)
          Object.assign(g.p, { x, z, y: height(x, z) })
          const v = orbit(g, 1 / 30)
          assert.ok(v.y >= height(v.x, v.z) + 0.54)
          minimum = Math.min(minimum, g.cam.arm)
          maximum = Math.max(maximum, g.cam.arm)
          total++
        }
      }
  t.diagnostic(JSON.stringify({ minimum, maximum, total }))
  assert.ok(minimum > 3)
})
const tamed = (id) => {
  const g = new Game(layout())
  g.random = () => 0.8
  g.state.inv.F001 = 20
  const w = g.wild.find((a) => a.id === id)
  Object.assign(g.p, { x: w.x, z: w.z - 2, y: height(w.x, w.z - 2) })
  if (w.mind) g.join(w)
  while (!g.partner) g.tame(w, 'F001')
  g.wild = []
  seconds(g, 1)
  return g
}
test('petting brings each species nose to hand and earns bond once a minute', () => {
  for (const id of ['C001', 'C002', 'C003']) {
    const g = tamed(id)
    g.bondClock = -1000 // isolate petting from the travel bonus
    const start = g.active.bondExp
    g.pet()
    seconds(g, petting.time - 0.2)
    const { partner: w, p } = g,
      facing = Math.atan2(p.x - w.x, p.z - w.z)
    assert.ok(g.petTime > 0 && g.petBlend > 0.9)
    assert.ok(dist(w, p) > 0.85 && dist(w, p) < 1.85, id + ' ' + dist(w, p))
    assert.ok(Math.cos(w.heading - facing) > 0.98)
    assert.ok(Math.cos(p.heading - facing) < -0.98)
    assert.equal(g.active.bondExp, start)
    seconds(g, 1)
    assert.equal(g.petTime, 0)
    assert.equal(g.active.bondExp, start + petting.bond)
    g.pet()
    seconds(g, 3)
    assert.equal(g.active.bondExp, start + petting.bond)
    seconds(g, petting.rest)
    g.pet()
    seconds(g, 3)
    assert.equal(g.active.bondExp, start + petting.bond * 2)
    assert.equal(g.petBlend, 0)
  }
})
test('moving, jumping, riding or changing partner stops petting without a reward', () => {
  const g = tamed('C002')
  g.bondClock = -1000
  const start = g.active.bondExp
  g.pet()
  seconds(g, 0.5)
  seconds(g, 0.1, new Set(['KeyW']))
  assert.equal(g.petTime, 0)
  g.pet()
  g.update(dt, idle, true)
  assert.equal(g.petTime, 0)
  g.pet() // airborne
  assert.equal(g.petTime, 0)
  seconds(g, 1.5)
  assert.equal(g.active.bondExp, start)
  g.active.bond = 3
  g.state.gear.push('I006')
  g.pet()
  seconds(g, 0.5)
  g.mount()
  assert.ok(g.riding)
  g.update(dt, idle, false)
  assert.deepEqual([g.petTime, g.petBlend], [0, 0])
  g.pet()
  assert.equal(g.petTime, 0)
  g.mount()
  g.pet()
  g.select(g.active)
  assert.equal(g.petTime, 0)
  assert.equal(g.active.bondExp, start)
  const alone = new Game(layout())
  alone.pet()
  assert.equal(alone.petTime, 0)
})
