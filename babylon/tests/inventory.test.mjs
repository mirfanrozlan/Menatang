// Backpack, hotbar, held items, dropping and feeding, on the real game rules.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { build } from 'esbuild'
import { shared } from '../build.mjs'

const bundle = await build({
  ...shared,
  platform: 'node',
  write: false,
  metafile: true,
  stdin: {
    contents:
      "export * from './src/layout.ts';export * from './src/play.ts';export * from './src/mind.ts';export * from './src/temperament.ts';export * from './src/items.ts';export * from './src/inventory.ts'",
    resolveDir: process.cwd(),
  },
})
const { Game, Mind, Inventory, Hotbar, layout, height, dist, leafbun, items, pack, local } = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64')
)
const dt = 1 / 60,
  idle = new Set(),
  forest = layout()
const run = (g, n) => {
  for (let i = 0; i < n * 60; i++) g.update(dt, idle, false)
}
const at = (g, x, z) => Object.assign(g.p, { x, z, y: height(x, z), vx: 0, vz: 0, grounded: true })
function empty(...stacks) {
  const g = new Game(forest)
  g.wild = []
  g.drops = []
  g.state.inv = stacks.map(([id, qty]) => ({ id, qty }))
  g.bar.slots.fill(null)
  return g
}
// Everything of one kind, wherever it is. Must only change by eating.
const owned = (g, id) => g.bag.count(id) + g.drops.reduce((n, d) => n + (d.item === id ? d.qty : 0), 0)
function withLeafbun(stacks, mind = {}, trust = 48) {
  const g = empty(...stacks)
  const w = g.animal('C001', { x: 0, z: 8.1 }, Math.PI, 999)
  g.wild = [w]
  at(g, 0, 6)
  Object.assign(w.mind, { safety: 78, stress: 4, hunger: 60, ...mind })
  Object.assign(w.mind.bond(local), { trust, presence: leafbun.trust.presenceCap })
  return { g, w, m: w.mind }
}

test('the registry is complete and every icon exists', () => {
  assert.equal(Object.keys(items).length, 16)
  assert.deepEqual([pack.slots, pack.hotbar], [24, 8])
  const page = readFileSync('index.html', 'utf8')
  for (const [id, def] of Object.entries(items)) {
    assert.equal(def.id, id)
    assert.ok(page.includes('<symbol id="' + def.icon + '"'), def.icon)
    assert.ok(def.name && def.about && def.stack > 0 && def.hold.scale > 0)
    assert.equal(def.use === 'feed', !!def.food)
  }
  assert.deepEqual(['flask', 'brush', 'lantern'].map((id) => items[id].stack), [1, 1, 1])
})
test('A, B: gathering fills the backpack, merges stacks and updates the hotbar', () => {
  const g = empty()
  const crops = g.forest.crops.filter((c) => c.item === 'F001').slice(0, 3)
  let total = 0
  for (const c of crops) {
    c.readyAt = 0
    at(g, c.x, c.z)
    g.drops = []
    assert.equal(g.interact().crop, c)
    g.gather(c)
    assert.ok(g.count('F001') > total)
    total = g.count('F001')
    assert.equal(g.bag.used, 1)
    assert.equal(g.state.stats.foraged, total)
    c.readyAt = 0
  }
  assert.equal(g.bar.slots[0], 'F001') // a new kind of item gets a shortcut
})
test('B: stacks merge, split, move and swap without changing totals', () => {
  const g = empty(['F001', 90], ['F002', 4]),
    b = g.bag
  assert.equal(b.add('F001', 20), 0)
  assert.deepEqual([b.at(0).qty, b.at(2).qty], [99, 11])
  assert.ok(b.split(0, 40))
  assert.deepEqual([b.at(0).qty, b.at(3).qty, b.count('F001')], [59, 40, 110])
  assert.ok(b.move(3, 2)) // merge
  assert.deepEqual([b.at(2).qty, b.at(3)], [51, undefined])
  assert.ok(b.move(2, 0)) // partial merge keeps the rest
  assert.deepEqual([b.at(0).qty, b.at(2).qty], [99, 11])
  assert.ok(b.move(0, 1)) // swap
  assert.deepEqual([b.at(0).id, b.at(1).id], ['F002', 'F001'])
  assert.ok(b.move(1, 23)) // empty slot
  assert.equal(b.at(23).qty, 99)
  for (const bad of [() => b.move(23, 24), () => b.move(5, 6), () => b.move(23, -1), () => b.move(23, 1.5)]) assert.equal(bad(), false)
  for (const n of [0, -3, 1.5, NaN, 99, 1000]) assert.equal(b.split(23, n), false)
  assert.equal(b.count('F001'), 110)
  assert.equal(b.add('flask', 2), 0)
  assert.equal(b.stacks.filter((s) => s.id === 'flask').length, 2) // tools do not stack
})
test('random operations never lose, invent or go below zero', () => {
  const g = empty(['F001', 60], ['apple', 30], ['wood', 99], ['lantern', 1])
  at(g, 0, 6)
  const ids = ['F001', 'apple', 'wood', 'lantern'],
    before = ids.map((id) => owned(g, id))
  const n = (k) => Math.floor(g.random() * k) - 1
  for (let i = 0; i < 6000; i++) {
    const op = n(7)
    if (op === 0) g.bag.move(n(26), n(26))
    if (op === 1) g.bag.split(n(26), n(60))
    if (op === 2) g.drop(n(26), n(40))
    if (op === 3 && g.drops.length) g.pickUp(g.drops[Math.floor(g.random() * g.drops.length)])
    if (op === 4) g.equip(n(10))
    if (op === 5) g.bar.assign(ids[n(5)], n(10))
    g.useAt = 0
    const slots = g.bag.stacks.map((s) => s.slot)
    assert.equal(new Set(slots).size, slots.length)
    assert.ok(slots.length <= 24 && slots.every((s) => s >= 0 && s < 24))
    assert.ok(g.bag.stacks.every((s) => Number.isInteger(s.qty) && s.qty > 0 && s.qty <= items[s.id].stack))
    assert.deepEqual(ids.map((id) => owned(g, id)), before)
  }
})
test('C: hotbar shortcuts reference the backpack and never hold amounts', () => {
  const g = empty(['F001', 24], ['F002', 2])
  assert.ok(g.bar.assign('F001', 4))
  assert.equal(g.count('F001'), 24)
  assert.ok(g.bar.slots.every((s) => s === null || typeof s === 'string'))
  assert.ok(g.bar.assign('F001', 0)) // moves rather than copies
  assert.deepEqual(g.bar.slots.filter(Boolean), ['F001'])
  g.bar.assign('F002', 1)
  g.equip(0)
  g.bar.swap(0, 1)
  assert.deepEqual([g.bar.slots.slice(0, 2), g.held.id], [['F002', 'F001'], 'F001'])
  assert.equal(g.bar.assign('stone', 3), false) // not owned
  assert.equal(g.bar.assign('nonsense', 3), false)
  assert.equal(g.bar.assign('F001', 8), false)
  assert.equal(g.count('F001'), 24)
})
test('D, E: selecting equips, switching replaces, and hands can be emptied', () => {
  const g = new Game(forest)
  assert.equal(g.held, undefined)
  g.equip(0)
  assert.equal(g.held.id, 'F001')
  g.equip(1)
  assert.equal(g.held.id, 'F002')
  assert.deepEqual(g.showing, { id: 'F002', food: true, lure: 0.7, threat: 0 })
  g.equip(7) // an empty slot
  assert.deepEqual([g.bar.selected, g.held], [7, undefined])
  g.equip(1)
  g.equip(1) // the same slot again
  assert.equal(g.held, undefined)
  g.equip(0)
  g.equip(null)
  assert.equal(g.held, undefined)
  g.equip(0)
  g.riding = true
  assert.equal(g.held, undefined) // both hands on the mount
  g.riding = false
  assert.equal(g.held.id, 'F001')
})
test('F, J: feeding eats exactly one, and the last one clears bag, hotbar and hand', () => {
  const { g, m } = withLeafbun([['F001', 2]])
  run(g, 12)
  g.hold('F001')
  const { hunger } = m,
    trust = m.trust(local)
  g.use()
  g.use()
  run(g, 1)
  assert.equal(g.count('F001'), 2)
  run(g, 1)
  assert.equal(g.count('F001'), 1)
  assert.ok(m.trust(local) > trust && m.hunger < hunger - 10)
  run(g, 7)
  g.use()
  run(g, 2)
  assert.deepEqual([g.count('F001'), g.bag.used, g.held], [0, 0, undefined])
  assert.ok(!g.bar.slots.includes('F001'))
  const after = m.trust(local)
  g.use()
  g.offer()
  run(g, 8)
  assert.deepEqual([g.count('F001'), m.trust(local)], [0, after])
})
test('G: frightened or stressed creatures refuse, whatever is in the hand', () => {
  for (const [mood, stress] of [['frightened', 60], ['panicked', 95], ['cautious', 30]]) {
    const { g, m } = withLeafbun([['F001', 3]], { stress })
    m.enter(mood, 'test')
    g.hold('F001')
    const trust = m.trust(local)
    g.use()
    assert.equal(g.offered, undefined)
    run(g, 2)
    assert.equal(g.count('F001'), 3)
    assert.ok(m.trust(local) <= trust)
    assert.ok(g.notice.includes('Leafbun'))
  }
  // Holding a favourite food does not calm it down any faster.
  const calm = [undefined, { id: 'F001', food: true, lure: 1, threat: 0 }].map((held) => {
    const m = new Mind('x', leafbun)
    Object.assign(m, { stress: 70, safety: 20, mood: 'frightened' })
    for (let i = 0; i < 40; i++) m.think(0.1, { x: 0, z: 0 }, [{ id: 'a', x: 0, z: 6, vx: 0, vz: 0, held }], { home: { x: 0, z: 0 } })
    return [m.stress, m.safety, m.mood].join()
  })
  assert.equal(calm[0], calm[1])
})
test('interrupting an offer keeps the food', () => {
  for (const stop of [(g) => g.equip(null), (g) => g.equip(1), (g) => g.cancel(), (g) => (g.p.z -= 6)]) {
    const { g, m } = withLeafbun([['F001', 2], ['F002', 2]])
    run(g, 12)
    g.hold('F001')
    g.hold('F002')
    g.hold('F001')
    const trust = m.trust(local)
    g.use()
    assert.ok(g.offered)
    run(g, 0.5)
    stop(g)
    run(g, 2)
    assert.deepEqual([g.count('F001'), g.offered, m.busy], [2, undefined, null])
    assert.ok(m.trust(local) <= trust + 0.01)
  }
})
test('H: petting needs empty hands and a willing creature', () => {
  const { g, m } = withLeafbun([['F001', 2], ['brush', 1]])
  run(g, 12)
  g.hold('F001')
  g.pet()
  assert.equal(g.petTime, 0)
  assert.match(g.notice, /Put away the Sweet Berry/)
  assert.equal(m.stress, 0) // not held against the player
  g.equip(null)
  g.pet()
  assert.ok(g.petTime > 0)
  g.hold('F001') // picking something up ends it
  assert.deepEqual([g.petTime, m.busy], [0, null])
  run(g, 1)
  const trust = m.trust(local)
  g.hold('brush')
  g.use() // brushing obeys the same consent and shares its cooldown
  run(g, 3)
  assert.ok(m.trust(local) > trust)
  g.equip(null)
  g.pet()
  assert.match(g.notice, /enough for now/)
  const shy = withLeafbun([], {}, 20)
  run(shy.g, 8)
  shy.g.pet()
  assert.equal(shy.g.petTime, 0)
})
test('I: dropping and picking up conserves items and finds valid ground', () => {
  const g = empty(['wood', 10], ['brush', 1])
  at(g, 0, 6)
  assert.ok(g.drop(0, 1))
  assert.ok(g.drop(0, 4))
  assert.ok(g.drop(0, 5))
  assert.deepEqual([g.count('wood'), g.drops.map((d) => d.qty)], [0, [1, 4, 5]])
  for (const d of g.drops) {
    assert.ok(!g.blocked(d, 0.3) && dist(d, g.p) < 1.6)
    assert.equal(d.y, height(d.x, d.z))
  }
  for (const d of [...g.drops]) {
    g.pickUp(d)
    g.pickUp(d) // a second request for the same item does nothing
  }
  assert.deepEqual([g.count('wood'), g.drops.length, g.bag.at(0)?.id === 'wood' || g.bag.used === 2], [10, 0, true])
  assert.equal(g.drop(g.bag.stacks.find((s) => s.id === 'brush').slot, 1), false)
  assert.match(g.notice, /Kai lent you/)
  const slot = g.bag.stacks.find((s) => s.id === 'wood').slot
  for (const n of [0, -1, 11, 2.5]) assert.equal(g.drop(slot, n), false)
  g.p.grounded = false
  assert.equal(g.drop(slot, 1), false)
  assert.equal(g.count('wood'), 10)
  assert.equal(g.state.stats.foraged, 0) // picking up never counts as gathering
})
test('K: a full backpack refuses politely and loses nothing', () => {
  const g = empty(...Array.from({ length: 24 }, () => ['flask', 1]))
  const c = g.forest.crops.find((t) => t.item === 'F001')
  c.readyAt = 0
  at(g, c.x, c.z)
  g.gather(c)
  assert.match(g.notice, /full/)
  assert.deepEqual([c.readyAt, g.count('F001'), g.state.stats.foraged], [0, 0, 0]) // still on the bush
  // Room for just one more berry: the rest is left on the ground.
  g.state.inv[0] = { id: 'F001', qty: 98 }
  g.random = () => 0.9
  g.gather(c)
  assert.deepEqual([g.count('F001'), g.drops[0].qty, g.state.stats.foraged], [99, 4, 1])
  assert.match(g.notice, /4 left here/)
  g.pickUp(g.drops[0])
  assert.deepEqual([g.drops[0].qty, g.count('F001')], [4, 99])
  c.readyAt = 0
})
test('tools: the flask restores stamina and cools down; the lantern toggles; wood does nothing', () => {
  const g = empty(['flask', 1], ['lantern', 1], ['wood', 2])
  g.hold('flask')
  g.p.stamina = 20
  g.use()
  assert.equal(g.p.stamina, 100)
  g.p.stamina = 20
  run(g, 0.5)
  const tired = g.p.stamina
  g.use()
  assert.ok(g.p.stamina === tired && g.wait('flask') > 0.9)
  assert.equal(g.count('flask'), 1)
  g.hold('lantern')
  const lit = g.lit
  g.use()
  assert.equal(g.lit, !lit)
  run(g, 0.5)
  g.hold('wood')
  g.use()
  assert.equal(g.count('wood'), 2)
})
test('creatures notice what is held, within the limits of their feelings', () => {
  const settle = (held, trust = 10) => {
    const m = new Mind('x', leafbun)
    m.bond('a').trust = trust
    m.hunger = 60
    let time = 0
    while (m.mood !== 'comfortable' && time < 60) {
      m.think(0.1, { x: 0, z: 0 }, [{ id: 'a', x: 0, z: 4, vx: 0, vz: 0, held }], { home: { x: 0, z: 0 } })
      time += 0.1
    }
    return { time, safety: m.safety }
  }
  const see = (id) => ({ id, food: !!items[id].food, lure: items[id].lure, threat: items[id].threat })
  const none = settle(),
    berry = settle(see('F001')),
    apple = settle(see('apple')),
    brush = settle(see('brush'))
  assert.ok(berry.time < apple.time && apple.time <= none.time, [berry.time, apple.time, none.time].join())
  assert.ok(brush.time > none.time && brush.safety < none.safety)
  assert.equal(settle(see('brush'), 40).time, settle(undefined, 40).time) // friends do not mind
  const m = new Mind('x', leafbun)
  Object.assign(m, { mood: 'comfortable', safety: 78, stress: 0, hunger: 60 })
  assert.equal(m.mayEat('a', 1, 0, false, 'apple').why, 'unsure')
  assert.ok(m.mayEat('a', 1, 0, true, 'apple').ok) // from the ground
  m.fed('a', 0, 'apple', true)
  assert.equal(m.taste('apple'), 'familiar')
  const picky = new Mind('x', { ...leafbun, tastes: { ...leafbun.tastes, disliked: ['F002'] } })
  Object.assign(picky, { mood: 'comfortable', safety: 78, stress: 0, hunger: 90 })
  assert.equal(picky.mayEat('a', 1, 0, false, 'F002').why, 'dislike')
  assert.equal(picky.drawn(see('F002')), 0)
})
test('held food also feeds a partner or tames the other species', () => {
  const g = empty(['F001', 9])
  at(g, 0, 6)
  const toad=g.animal('C003', { x: 0, z: 7 }, 0, 1)
  g.wild.push(toad)
  g.join(toad)
  g.wild = []
  g.hold('F001')
  const bond = g.active.bondExp
  g.use()
  assert.deepEqual([g.count('F001'), g.active.bondExp], [8, bond + 20])
  const w = g.animal('C002', { x: 0, z: 8 }, 0, 999)
  g.wild = [w]
  g.random = () => 0.8
  run(g, 0.5)
  g.use()
  assert.deepEqual([g.count('F001'), w.trust], [7, 20])
})
test('inventories are independent and expandable', () => {
  const list = [],
    chest = new Inventory(() => list, 2)
  assert.equal(chest.add('wood', 250), 52)
  chest.capacity = 4
  assert.equal(chest.add('wood', 52), 0)
  assert.equal(chest.count('wood'), 250)
  assert.equal(chest.remove('wood', 251), false)
  assert.ok(chest.remove('wood', 250))
  assert.equal(list.length, 0)
  assert.equal(new Hotbar(chest, 8).held, undefined)
})
