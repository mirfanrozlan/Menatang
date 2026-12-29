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
    contents: ['diet', 'items', 'resources', 'layout', 'species', 'wildlife', 'play', 'collection']
      .map((k) => "export * from './src/" + k + ".ts'")
      .join(';'),
    resolveDir: process.cwd(),
  },
})
const { Game, layout, resources, preference, chance, ripe, harvestAt } = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64')
)
test('A — site caps, clearance, stable keys, yields, one harvest and exact regeneration', () => {
  const g = new Game(layout()),
    sites = g.plants
  assert.equal(new Set(sites.map((p) => p.key)).size, sites.length)
  assert.deepEqual(
    sites.map((p) => p.key),
    new Game(layout()).plants.map((p) => p.key),
  )
  for (const d of resources) assert.equal(sites.filter((p) => p.def === d).length, d.cap, d.item)
  for (const p of sites) {
    assert.ok(!g.blocked(p, 0.4), p.key)
    if (!g.available(p)) continue
    Object.assign(g.p, { x: p.x, z: p.z })
    const n = g.count(p.item)
    g.gather(p)
    g.gather(p)
    const delta = g.count(p.item) - n
    assert.ok(delta >= p.def.min && delta <= p.def.max, p.key)
    assert.equal(p.readyAt, g.time + p.def.seconds)
    g.time = p.readyAt - 0.01
    assert.ok(!g.available(p))
    g.time = p.readyAt
    assert.ok(g.available(p))
  }
})
test('B — each food equips, drops, and clears the last stack', () => {
  const g = new Game(layout())
  for (const p of resources) {
    const id = p.item
    g.store(id, 1)
    g.hold(id)
    assert.equal(g.held.id, id)
    g.setDown()
    assert.equal(g.drops.at(-1).item, id)
    if (!g.count(id)) assert.ok(!g.held)
  }
})
test('C — night eligibility cannot reset harvest time', () => {
  const g = new Game(layout(), { lab: true })
  for (const p of g.plants.filter((p) => p.def.when.time)) {
    Object.assign(g.p, { x: p.x, z: p.z })
    const before = g.count(p.item)
    g.gather(p)
    assert.equal(g.count(p.item), before)
    g.wildlife.simulate({ time: 'night' })
    assert.ok(g.available(p))
    g.gather(p)
    assert.ok(g.count(p.item) > before)
    g.wildlife.simulate({ time: 'day' })
    g.time += 1
    g.wildlife.simulate({ time: 'night' })
    assert.ok(!g.available(p))
    g.wildlife.simulate({ time: 'day' })
    g.time = p.readyAt
    assert.ok(!g.available(p))
  }
})
test('D — variant, individual, fear, fullness, rejected food and ownership', () => {
  const g = new Game(layout()),
    w = g.wild[0],
    m = w.mind
  for (const [appearance, id, alt] of [
    ['normal', 'F001', 'F002'],
    ['golden', 'golden', 'honey'],
    ['albino', 'F002', 'apple'],
    ['shadow', 'shadowberry', 'glowshroom'],
    ['moonlight', 'moonberry', 'F001'],
    ['blossom', 'spirit', 'apple'],
  ]) {
    const p = { species: 'C001', appearance }
    assert.equal(preference(p, id), 'favourite')
    assert.equal(preference({ ...p, alternate: true }, alt), 'favourite')
  }
  Object.assign(g.p, { x: w.x, z: w.z - 2 })
  Object.assign(m, { mood: 'comfortable', hunger: 80, safety: 90, stress: 0 })
  for (const id of ['mushroom', 'glowshroom']) {
    g.store(id, 1)
    g.hold(id)
    g.offer(w)
    assert.equal(g.count(id), 1)
    assert.ok(!g.offered)
  }
  const id = w.identity.alternate ? 'F002' : 'F001',
    n = g.count(id)
  g.hold(id)
  m.mood = 'frightened'
  g.offer(w)
  assert.ok(!g.offered)
  m.mood = 'comfortable'
  m.hunger = 20
  g.offer(w)
  assert.ok(!g.offered)
  m.hunger = 80
  g.offer(w)
  g.feedWild(2)
  assert.equal(g.count(id), n - 1)
  assert.equal(m.hunger, 50)
  const copy = structuredClone(w.identity)
  g.join(w)
  g.recall()
  g.select(g.state.creatures[0])
  assert.deepEqual(g.partner.identity, copy)
})
test('E — no bonus from equipment or cancellation, one expiring bonus per player, retries never spend food', () => {
  const g = new Game(layout()),
    w = g.wild[0],
    m = w.mind,
    id = w.identity.alternate ? 'F002' : 'F001'
  Object.assign(g.p, { x: w.x, z: w.z - 2 })
  Object.assign(m, { mood: 'comfortable', safety: 75, hunger: 100, stress: 1 })
  g.hold(id)
  g.offer(w)
  g.cancel()
  assert.equal(m.bonus('local', 0), 0)
  for (const t of [2, 12]) {
    g.time = t
    g.hold(id)
    g.offer(w)
    g.feedWild(2)
    assert.equal(m.bonus('local', t), 15)
    assert.equal(m.bonus('other', t), 0)
  }
  assert.equal(m.bonus('local', 58), 0)
  assert.equal(chance('C001', 0, 50, 0, 15, 0), 0.88)
  const left = g.count(id)
  m.bond('local').trust = 50
  m.safety = 50
  g.random = () => 0.999
  g.befriend(w)
  assert.equal(m.bonus('local', 12), 0)
  assert.ok(!g.active)
  g.befriend(w)
  g.time += 7
  g.befriend(w)
  assert.ok(!g.active)
  g.time += 7
  g.befriend(w)
  assert.equal(g.active.identity, w.identity)
  assert.equal(g.count(id), left)
})
test('D/E — menu refusal and failed conditions preserve quantity, ground rewards only the depositor', () => {
  const events = [],
    g = new Game(layout(), { finding: (e) => events.push(e) })
  const w = g.wild[1],
    m = w.mind
  Object.assign(g.p, { x: w.x, z: w.z - 2 })
  const n = g.count('F001')
  g.random = () => 0
  g.tame(w, 'F001')
  assert.equal(g.count('F001'), n)
  assert.equal(m.bonus('local', 0), 0)
  assert.equal(events.at(-1).type, 'refused')
  const meal = { id: 700, by: 'guest', x: w.x, z: w.z, y: w.y, qty: 1, item: 'F001' }
  g.drops.push(meal)
  g.eaten(w, meal)
  g.eaten(w, meal)
  assert.ok(m.trust('guest') > 0)
  assert.equal(m.trust('local'), 0)
  assert.equal(m.bonus('guest', 1), 15)
  assert.equal(m.bonus('local', 1), 0)
  assert.equal(meal.qty, 0)
})
test('A — player-specific deadlines are isolated',()=>{
 const g=new Game(layout()),site=g.plants[0],p={...site,def:{...site.def,policy:'player'}}
 harvestAt(p,0,'guest')
 assert.ok(ripe(p,1,g.conditions,'local'))
 assert.ok(!ripe(p,1,g.conditions,'guest'))
 assert.ok(ripe(p,120,g.conditions,'guest'))
})
