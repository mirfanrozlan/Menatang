import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { shared } from '../build.mjs'
import { mkdir, writeFile } from 'node:fs/promises'
const bundle = await build({
  ...shared,
  platform: 'node',
  write: false,
  metafile: true,
  stdin: {
    contents: ['layout', 'species', 'wildlife', 'play', 'collection']
      .map((k) => "export * from './src/" + k + ".ts'")
      .join(';'),
    resolveDir: process.cwd(),
  },
})
const {
  Game,
  dist,
  rng,
  layout,
  height,
  zones,
  registry,
  resting,
  roll,
  appearances,
  candidates,
  weighted,
  sizes,
  traits,
  eligible,
  local,
  policy,
  connectCollection,
  collectionKey,
} = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
const advance = (g, t) => {
  const idle = new Set()
  for (let i = 0; i < t * 60; i++) g.update(1 / 60, idle, false)
}
function rare(size = 0.99, person = 0.44) {
  const choices = [0.951, size, person, 0.956],
    next = rng(502)
  return new Game(layout(), { random: () => choices.shift() ?? next() })
}
const memory = () => {
  const data = new Map()
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) }
}
function check(g) {
  const { wild } = g
  assert.equal(new Set(wild.map((w) => w.identity.instanceId)).size, wild.length)
  assert.ok(wild.length <= g.forest.capacity)
  for (const z of zones) assert.ok(wild.filter((w) => w.identity.origin.zone === z.id).length <= z.capacity)
  for (const def of Object.values(registry)) assert.ok(wild.filter((w) => w.id === def.id).length <= def.max)
  for (const w of wild) {
    const o = w.identity.origin,
      z = zones.find((z) => z.id === o.zone)
    assert.ok(dist(o, z.center) <= z.radius && dist(o, { x: 0, z: 4 }) >= 3)
    assert.ok(!g.blocked(o, w.radius))
    assert.ok(wild.every((a) => a === w || dist(o, a.identity.origin) >= 2))
    assert.ok(appearances(w.id, o).some((l) => l.value === w.identity.appearance))
  }
}
test('A/B — initial encounters and zone, spacing, terrain and species limits across seeds', () => {
  assert.ok(!Object.keys(bundle.metafile.inputs).some((f) => f.includes('node_modules')))
  for (let i = 0; i < 60; i++) {
    const g = new Game(layout(), { random: rng(i) })
    assert.equal(g.wild.length, 22)
    assert.equal(g.wild[0].id, 'C001')
    check(g)
  }
})
test('C/E — permanent size and coat drive reach, terrain contact and collision', () => {
  for (const [sample, size, scale] of [
    [0, 'Tiny', 0.75],
    [0.46, 'Normal', 1],
    [0.999, 'Giant', 1.3],
  ]) {
    const g = rare(sample),
      w = g.wild[0],
      i = w.identity
    assert.equal(i.speciesRarity, 'Common')
    assert.equal(i.appearance, 'golden')
    assert.equal(i.appearanceRarity, 'Rare')
    assert.equal(i.size, size)
    assert.equal(i.scale, scale)
    assert.equal(w.radius, 0.42 * scale)
    assert.equal(w.mind.nature.zones.hand, 2.9 + (scale - 1) * 0.54)
    Object.assign(g.p, { x: w.x, z: w.z - 1, y: w.y, vz: 0 })
    w.mind.mood = 'frightened'
    w.mind.stress = 78
    const start = { ...w }
    advance(g, 1)
    assert.ok(dist(start, w) > 0.1)
    assert.equal(w.y, height(w.x, w.z))
    assert.equal(g.blocked(w, w.radius), false)
    assert.equal(i, w.identity)
  }
})
test('F — personality and traits change emotional response independently of fur', () => {
  const a = rare(0.5, 0.1).wild[0],
    b = rare(0.5, 0.42).wild[0]
  assert.equal(a.identity.personality, 'timid')
  assert.equal(b.identity.personality, 'curious')
  assert.ok(a.mind.personal(local) > b.mind.personal(local))
  a.mind.fed(local, 0, 'F001')
  b.mind.fed(local, 0, 'F001')
  assert.ok(b.mind.trust(local) > a.mind.trust(local))
  assert.equal(a.identity.traits[0], 'Observant')
  assert.equal(a.mind.nature.zones.aware, 14)
})
test('G — Moonlight requires the hidden clearing AND night; current residents never reroll', () => {
  const g = new Game(layout(), { lab: true }),
    w = g.wild[0],
    snap = structuredClone(w.identity)
  const hidden = zones[3],
    ctx = () => g.wildlife.context(hidden)
  const moon = (c) => appearances('C001', c).find((l) => l.value === 'moonlight')
  assert.ok(!moon(ctx()))
  g.wildlife.simulate({ time: 'night' })
  assert.ok(moon(ctx()))
  assert.ok(!moon(g.wildlife.context(zones[0])))
  assert.ok(!moon({ ...ctx(), region: 'elsewhere' }))
  assert.equal(roll('C001', ctx(), () => 0.999).appearance, 'moonlight')
  assert.equal(eligible({ weather: 'rain', event: 'dew' }, ctx()), false)
  advance(g, 3)
  assert.deepEqual(w.identity, snap)
})
test('H/I/K/L/N — offer, pet, befriend once, recall and reload the same rare individual', () => {
  const store = memory(),
    g = rare(),
    w = g.wild[0],
    i = structuredClone(w.identity)
  connectCollection(g, store)
  const start = policy.lifetime * policy.rareFactor + 1
  g.time = start
  Object.assign(g.p, { x: w.x, z: w.z - 2, y: height(w.x, w.z - 2) })
  Object.assign(w.mind, { mood: 'comfortable', stress: 1, hunger: 60, safety: 86 })
  Object.assign(w.mind.bond(local), { trust: 47, settled: 16 })
  g.hold('F001')
  g.offer(w)
  assert.equal(g.offered.w, w)
  assert.equal(g.wildlife.reserve(w, 'visitor'), false)
  advance(g, 2)
  assert.ok(w.mind.trust(local) > 50)
  g.equip(null)
  g.pet()
  assert.equal(g.petted, w)
  assert.ok(g.petTime > 0)
  advance(g, 3)
  assert.ok(g.wild.includes(w))
  assert.ok(w.mind.bond(local).petAt >= start)
  assert.deepEqual(i, w.identity)
  g.befriend(w)
  g.join(w)
  g.befriend(w)
  assert.equal(g.state.creatures.length, 1)
  assert.ok(!g.wild.includes(w))
  assert.deepEqual(g.active.identity, i)
  assert.deepEqual(g.partner.identity, i)
  assert.equal(g.active.emotions.trust, w.mind.trust(local))
  assert.equal(g.active.ownerId, local)
  const rec = structuredClone(g.active)
  g.recall()
  const other = new Game(layout())
  connectCollection(other, store)
  assert.equal(other.partner, undefined)
  other.select(other.state.creatures[0])
  const reload = new Game(layout())
  connectCollection(reload, store)
  assert.deepEqual(reload.active, rec)
  assert.deepEqual(reload.partner.identity, i)
  assert.equal(reload.state.nextUid, 2)
})
test('L/M — one slot, one delay, protected observation and bounded timeouts', () => {
  const g = new Game(layout()),
    m = g.wildlife,
    w = g.wild[0]
  const z = zones[0]
  assert.equal(m.release(w), true)
  assert.equal(m.release(w), false)
  assert.equal(g.wild.length, 21)
  g.time = z.delay - 0.51
  m.tick()
  assert.equal(g.wild.length, 21)
  g.time = z.delay + 0.02
  m.tick()
  assert.equal(g.wild.length, 22)
  const replacement = g.wild.at(-1)
  assert.notEqual(replacement.identity.instanceId, w.identity.instanceId)
  assert.equal(replacement.identity.origin.zone, z.id)
  assert.ok(dist(g.p, replacement) >= z.distance)
  const a = g.wild.find((t) => t.id === 'C001')
  g.time = 800
  Object.assign(g.p, { x: a.x, z: a.z - 3 })
  m.tick()
  assert.ok(g.wild.includes(a))
  m.reserve(a, local)
  g.p.z = -80
  g.p.x = -80
  g.time += 5
  m.tick()
  assert.ok(g.wild.includes(a))
  g.time += policy.grace
  m.tick()
  assert.ok(!g.wild.includes(a))
  for (let j = 0; j < 100; j++) {
    g.time += 5
    m.tick()
    check(g)
  }
})
test('P — lab-only rolls and ownership never reach a real save', () => {
  const store = memory(),
    lab = new Game(layout(), { lab: true }),
    g = new Game(layout())
  connectCollection(g, store)
  connectCollection(lab, store)
  assert.throws(() => g.wildlife.simulate({ time: 'night' }))
  const w = lab.wildlife.stage(zones[0], 'C001', { x: 1.5, z: 8 }, { appearance: 'golden' })
  assert.ok(w?.identity.debug)
  lab.join(w)
  assert.ok(lab.active)
  assert.equal(store.getItem(collectionKey), null)
  g.wild.push(w)
  g.join(w)
  assert.equal(g.state.creatures.length, 0)
  const dirty = JSON.stringify({ version: 1, creatures: [lab.active] })
  store.setItem(collectionKey, dirty)
  const other = new Game(layout())
  connectCollection(other, store)
  assert.equal(other.state.creatures.length, 0)
  assert.equal(store.getItem(collectionKey), dirty)
})
test('O — seeded 100,000 rolls per population, ineligible results never sampled', async (t) => {
  const random = rng(51331),
    n = 100000,
    day = { region: 'forest', zone: 'trail', time: 'day' },
    night = { ...day, zone: 'hollow', time: 'night' }
  const observe = (list, draw) => {
    const counts = Object.fromEntries(list.map((a) => [a.value, 0]))
    for (let j = 0; j < n; j++) {
      const v = draw()
      assert.ok(Object.hasOwn(counts, v))
      counts[v]++
    }
    const total = list.reduce((s, r) => s + r.weight, 0)
    return list.map(({ value, weight }) => {
      const p = weight / total
      assert.ok(Math.abs(counts[value] - p * n) < 6 * Math.sqrt(n * p * (1 - p)) + 2)
      return { value, expected: +(p * 100).toFixed(4), observed: counts[value] / 1000 }
    })
  }
  const sp = candidates(zones[0], day)
  assert.equal(weighted([], random), undefined)
  assert.deepEqual(
    candidates(zones[0], day, () => 99),
    [],
  )
  const summary = {
    seed: 51331,
    n,
    trail: observe(sp, () => weighted(sp, random)),
    day: observe(appearances('C001', day), () => roll('C001', day, random).appearance),
    night: observe(appearances('C001', night), () => roll('C001', night, random).appearance),
    sizes: observe(sizes, () => roll('C001', day, random).size),
    traits: observe(traits, () => roll('C001', day, random).traits[0] ?? 'none'),
    personality: observe(registry.C001.profiles, () => roll('C001', day, random).personality),
  }
  t.diagnostic(JSON.stringify(summary))
  if (process.env.REPORT_WILDLIFE) {
    await mkdir('../docs/wildlife', { recursive: true })
    await writeFile('../docs/wildlife/distribution.json', JSON.stringify(summary, null, 2) + '\n')
  }
})

test('H — a newly spawned Golden Leafbun can build trust from scratch through normal actions', (t) => {
  const g = rare(),
    w = g.wild[0]
  const identity = structuredClone(w.identity)
  assert.equal(w.mind.trust(local), 10)
  g.store('F001', 8)
  g.soft = true
  const start = g.count('F001')
  g.cam.yaw = Math.atan2(g.p.x - w.x, g.p.z - w.z)
  for (let i = 0; i < 60 && dist(g.p, w) > 4.5; i++) g.update(1 / 60, new Set(['KeyW']), false)
  let pets = 0
  for (let j = 0; j < 100 && !g.active; j++) {
    if (w.mind.mayJoin(local, dist(g.p, w)).ok && pets) {
      g.befriend(w)
      break
    }
    if (w.mind.mayPet(local, dist(g.p, w), g.time).ok) {
      g.equip(null)
      g.pet()
      pets += Number(g.petted === w && g.petTime > 0)
    } else if (w.mind.mayEat(local, dist(g.p, w), g.time, false, 'F001').ok) {
      g.hold('F001')
      g.offer(w)
    }
    advance(g, 3)
  }
  assert.ok(pets && g.count('F001') < start && g.active, JSON.stringify([w.mind.snapshot(local), pets, dist(w, g.p)]))
  assert.deepEqual(g.active.identity, identity)
  t.diagnostic(
    'Golden Leafbun befriended in ' +
      Math.round(g.time) +
      ' seconds using ' +
      (start - g.count('F001')) +
      ' berries and ' +
      pets +
      ' pets',
  )
})
test('All species share perception, consent and recovery, preserving snack menus and discovery payloads', () => {
  const events = []
  const g = new Game(layout(), { discovery: (e) => events.push(e) })
  const w = g.wild[1]
  assert.equal(g.wild.filter((t) => t.mind && t.mind.nature.species === t.id).length, 22)
  assert.equal(w.id, 'C002')
  g.random = () => 0.8
  Object.assign(g.p, { x: w.x, z: w.z - 2, y: height(w.x, w.z - 2) })
  advance(g, 1)
  assert.ok(events.some((e) => e.type === 'observed' && e.identity.instanceId === w.identity.instanceId))
  assert.equal(g.interact().wild, w)
  const hunger = w.mind.hunger
  g.tame(w, 'F001')
  assert.ok(w.mind.hunger < hunger && w.trust === 20)
  g.tame(w, 'F001')
  g.tame(w, 'F001')
  assert.equal(g.active.emotions.trust, 60)
  assert.equal(events.filter((e) => e.type === 'collected').length, 1)
  assert.deepEqual(events.at(-1).identity, g.active.identity)
  assert.notEqual(events.at(-1).identity, g.active.identity)
})
test('Zone filtering, visitor distance, camera direction and stale saves', () => {
  const g = new Game(layout()),
    z = zones[0],
    m = g.wildlife
  assert.deepEqual(candidates(z, m.context(zones[1])), [])
  assert.deepEqual(candidates(z, { ...m.context(z), region: 'desert' }), [])
  const w = g.wild[0]
  m.release(w)
  Object.assign(g.p, { x: w.x, z: w.z - 14 })
  assert.ok(m.valid(z, 'C001', w, true))
  assert.equal(m.valid(z, 'C001', w), false)
  g.visitors = [{ id: 'friend', x: w.x, z: w.z, vx: 0, vz: 0 }]
  assert.equal(m.valid(z, 'C001', w, true), false)
  const store = memory()
  connectCollection(g, store)
  store.setItem(collectionKey, 'other tab')
  g.join(g.wild[0])
  assert.equal(store.getItem(collectionKey), 'other tab')
  assert.match(g.storageStatus, /session only/)
})
test('Visibility policy and bounded observation do not override interaction reservations', () => {
  const g = new Game(layout(), { canInteract: (_, player) => player === 'guest' })
  const w = g.wild[0],
    m = g.wildlife
  assert.equal(m.reserve(w, local), false)
  g.join(w)
  assert.ok(g.wild.includes(w))
  g.time = 900
  m.tick()
  assert.ok(g.wild.includes(w))
  g.time += policy.watch - 1
  assert.equal(m.reserve(w, 'guest'), true)
  g.time += 2
  m.tick()
  assert.ok(g.wild.includes(w))
  g.time += policy.grace
  m.tick()
  assert.ok(!g.wild.includes(w))
})

test('Celebration saves ownership before a choice, keeps the previous partner and persists a nickname', () => {
  const store = memory()
  const g = rare()
  connectCollection(g, store)
  g.chooseCompanionOnJoin = true
  const [first, next] = g.wild
  g.join(first)
  assert.equal(g.active, undefined)
  const firstSave = new Game(layout())
  connectCollection(firstSave, store)
  assert.deepEqual(firstSave.state.creatures[0].identity, first.identity)
  g.select(g.state.creatures[0])
  const original = structuredClone(next.identity)
  g.join(next)
  g.join(next)
  const rec = g.state.creatures[1]
  rec.nickname = 'Little Fern'
  g.collectionChanged()
  const reload = new Game(layout())
  connectCollection(reload, store)
  assert.equal(reload.state.creatures.length, 2)
  assert.equal(reload.state.stats.tamed, 2)
  assert.equal(reload.active.uid, g.state.creatures[0].uid)
  assert.equal(reload.state.creatures[1].nickname, 'Little Fern')
  assert.deepEqual(reload.state.creatures[1].identity, original)
  reload.select(reload.state.creatures[1])
  assert.deepEqual(reload.partner.identity, original)
  assert.equal(reload.state.creatures.length, 2)
})

test('Resting species never appear, and the quests end without them', () => {
  assert.deepEqual(resting, ['C002', 'C003'])
  const g = new Game(layout(), { random: rng(9), resting })
  const only = () => assert.deepEqual([...new Set(g.wild.map((w) => w.id))], ['C001'])
  only()
  assert.equal(g.wild.length, registry.C001.max)
  const first = new Set(g.wild)
  for (let i = 0; i < 700 * 20; i++) g.update(1 / 20, new Set(), false)
  only()
  assert.ok(g.wild.some((w) => !first.has(w)), 'Leafbuns are still replaced over time')
  g.state.story.i = 2
  assert.equal(g.quest.id, 'Q003')
  g.state.story.i = 3
  assert.equal(g.quest, null)
  assert.equal(g.progress, '')
  g.state.creatures.push({ id: 'C002' }) // someone who already has a Barkhorn can still ride
  assert.equal(g.quest.id, 'Q004')
})
