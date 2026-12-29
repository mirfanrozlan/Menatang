// What the taming interface shows, checked against the real game rules.
import test from 'node:test'
import assert from 'node:assert/strict'
import { access } from 'node:fs/promises'
import { build } from 'esbuild'
import { shared } from '../build.mjs'

const bundle = await build({
  ...shared,
  platform: 'node',
  write: false,
  stdin: {
    contents:
      "export * from './src/layout.ts';export * from './src/play.ts';export * from './src/encounter.ts';export * from './src/diet.ts';export {registry} from './src/species.ts'",
    resolveDir: process.cwd(),
  },
})
const { Game, layout, height, actions, stage, odds, offering, response, learned, portrait, effects, preference, registry, local } =
  await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
const forest = layout(),
  idle = new Set()
const run = (g, s) => {
  for (let i = 0; i < s * 60; i++) g.update(1 / 60, idle, false)
}
function meet(id, { trust = 40, d = 2.4, mood = 'curious', coat, ...mind } = {}) {
  const g = new Game(forest)
  const w = g.wild.find((t) => t.id === id)
  const others = g.wild.filter((t) => t !== w)
  g.wild = [w]
  g.drops = []
  g.plants = []
  Object.assign(w, { x: 0, z: 7, y: height(0, 7), home: { x: 0, z: 7 }, heading: Math.PI, timer: 300, target: null })
  Object.assign(w.identity, { personality: 'curious' }, coat && { appearance: coat, alternate: false })
  Object.assign(w.mind, { mood, stress: 2, safety: 80, hunger: 70, ...mind })
  Object.assign(w.mind.bond(local), { trust, settled: 20 })
  Object.assign(g.p, { x: 0, z: 7 - d, y: height(0, 7 - d), vx: 0, vz: 0 })
  g.moments = []
  g.onMoment = (m) => g.moments.push(m)
  g.store('mushroom', 3)
  return { g, w, m: w.mind, others }
}
const keys = (g) => actions(g).map((a) => a.key).join('')

test('Progress follows how the creature feels, and can fall back', () => {
  const { m } = meet('C001', { trust: 60, mood: 'comfortable' })
  assert.equal(stage(m), 3)
  m.bond(local).trust = 45
  assert.equal(stage(m), 2)
  m.enter('curious', 'test')
  assert.equal(stage(m), 1)
  m.bond(local).trust = 60
  m.alarm(70)
  assert.equal(stage(m), 0)
})
test('The shown chance is the one the attempt rolls against', () => {
  for (const [roll, joins] of [[-0.001, true], [0.001, false]]) {
    const { g, w, m } = meet('C001', { trust: 52, mood: 'comfortable' })
    const { odds: exact } = m.prospect(local, g.time)
    assert.ok(exact > 0 && exact < 1)
    assert.equal(odds(g, m).percent, Math.floor(exact * 100 + 1e-6))
    g.random = () => exact + roll
    g.befriend(w)
    assert.equal(!!g.active, joins)
    assert.equal(g.moments.at(-1).kind, joins ? 'tamed' : 'failed')
    if (joins) continue
    // While it thinks, the button is gone and trying again changes nothing.
    assert.ok(odds(g, m).wait > 0)
    assert.ok(!keys(g).includes('B'))
    g.befriend(w)
    assert.equal(g.moments.length, 1)
  }
  assert.equal(odds(meet('C001', { trust: 49, mood: 'comfortable' }).g, meet('C001', { trust: 49, mood: 'comfortable' }).m), undefined)
})
test('Untried food gives nothing away until it is offered', () => {
  const { g, w } = meet('C001', { coat: 'normal' })
  const seen = []
  for (const food of ['F001', 'mushroom']) {
    g.hold(food)
    seen.push([response(g, w).text, response(g, w).tone, keys(g)])
  }
  assert.deepEqual(seen[0], seen[1])
  assert.ok(seen[0][2].startsWith('E'))
  g.offer(w)
  assert.equal(g.moments.at(-1).kind, 'refused')
  assert.equal(learned(g, w).get('mushroom'), preference(w.identity, 'mushroom'))
  assert.equal(effects[learned(g, w).get('mushroom')].trust, 0)
  assert.equal(offering(g, w), 'known')
  assert.ok(!keys(g).includes('E'))
  assert.equal(learned(g, w).has('F001'), false)
})
test('Every offered action works when pressed', () => {
  const { g, w, m } = meet('C001', { trust: 44, mood: 'comfortable' })
  g.hold('F001')
  assert.ok(keys(g).includes('E'))
  g.offer()
  assert.ok(g.offered)
  assert.equal(keys(g), '')
  let before = 0
  while (g.offered) {
    before = m.trust(local)
    run(g, 1 / 60)
  }
  const fed = g.moments.at(-1)
  assert.equal(fed.kind, 'fed')
  assert.ok(Math.abs(fed.trust - (m.trust(local) - before)) < 0.05 && fed.trust > 0)
  g.equip(null)
  assert.ok(keys(g).includes('F'))
  g.pet()
  assert.ok(g.petTime > 0)
  run(g, 4)
  assert.equal(g.moments.at(-1).kind, 'petted')
  m.alarm(80)
  assert.ok(!/[EFB]/.test(keys(g)))
  g.hold('F001')
  assert.ok(!/[EFB]/.test(keys(g)))
})
test('A new partner joins where it stood; a second one stays to say goodbye', () => {
  const { g, w, others } = meet('C001', { trust: 65, mood: 'comfortable' })
  g.befriend(w)
  assert.ok(Math.hypot(g.partner.x - w.x, g.partner.z - w.z) < 0.01)
  assert.equal(g.celebration.w, g.partner)
  assert.equal(keys(g), '')
  run(g, 4)
  assert.equal(g.celebration, undefined)
  const next = others.find((t) => t.id === 'C003'),
    partner = g.partner
  Object.assign(next, { x: g.p.x, z: g.p.z + 2 })
  g.wild = [next]
  g.join(next)
  assert.equal(g.state.creatures.length, 2)
  assert.equal(g.celebration.w, next)
  assert.equal(g.partner, partner)
})
test('Every coat and species has a portrait', async () => {
  for (const s of Object.values(registry))
    for (const look of s.looks) await access(portrait({ species: s.id, appearance: look.value }))
})
