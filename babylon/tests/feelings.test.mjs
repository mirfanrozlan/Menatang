// The eight required scenarios, played through the real game rules without a
// renderer. Player actions are key presses; only starting positions are staged.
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
    contents:
      "export * from './src/layout.ts';export * from './src/play.ts';export * from './src/mind.ts';export * from './src/temperament.ts'",
    resolveDir: process.cwd(),
  },
})
const { Game, Mind, layout, height, dist, leafbun, personalities, rules, local } = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64')
)
const dt = 1 / 60,
  forward = new Set(['KeyW']),
  sprint = new Set(['KeyW', 'ShiftLeft']),
  idle = new Set()
const forest = layout()
// One Leafbun, `gap` metres in front of the player on open ground.
function meet(gap = 14, { trust, safety, stress, hunger } = {}) {
  const g = new Game(forest)
  const w = g.wild.find((a) => a.mind)
  g.wild = [w]
  const x = 0,
    z = 6
  Object.assign(w, { x, z: z + gap, y: height(x, z + gap), home: { x, z: z + gap }, timer: 999, target: null })
  Object.assign(g.p, { x, z, y: height(x, z), heading: 0 })
  g.state.inv = []
  if (trust !== undefined) w.mind.bond(local).trust = trust
  Object.assign(w.mind, Object.fromEntries(Object.entries({ safety, stress, hunger }).filter(([, v]) => v !== undefined)))
  const log = [w.mind.mood]
  const run = (seconds, keys = idle, until = () => false) => {
    for (let i = 0; i < seconds * 60 && !until(); i++) {
      // Aim the camera so that W always walks at the creature.
      if (keys.size) g.cam.yaw = Math.atan2(g.p.x - w.x, g.p.z - w.z)
      g.update(dt, keys, false)
      if (w.mind.mood !== log.at(-1)) log.push(w.mind.mood)
    }
  }
  return { g, w, m: w.mind, run, log, gap: () => dist(g.p, w), trust: (id = local) => w.mind.trust(id) }
}
const food = (g, n = 9) => {
  g.state.inv.push({ id: 'F001', qty: n })
  g.hold('F001')
}
const left = (g) => g.drops.filter((d) => d.by === local)
const friend = { trust: 48, safety: 78, stress: 5 }
// A trusting Leafbun that has settled near the player.
function friends(options = {}) {
  const s = meet(2.1, { ...friend, ...options })
  s.m.bond(local).presence = leafbun.trust.presenceCap // isolate rewards from calm company
  s.run(12)
  assert.equal(s.m.mood, 'comfortable')
  return s
}

test('A: a soft approach and patience make Leafbun comfortable and open interactions', (t) => {
  const s = meet()
  food(s.g)
  s.g.soft = true
  s.run(20, forward, () => s.gap() < 5)
  assert.ok(s.log.includes('alert'))
  assert.ok(!s.log.includes('frightened') && !s.log.includes('cautious'), s.log.join())
  assert.equal(s.m.mayEat(local, 1, s.g.time).ok, s.m.mood === 'curious')
  s.run(40, idle, () => s.m.mood === 'comfortable')
  assert.deepEqual(s.log, ['calm', 'alert', 'curious', 'comfortable'])
  s.run(12)
  assert.ok(s.gap() < leafbun.zones.hand, 'it came over by itself: ' + s.gap())
  assert.equal(s.m.mayEat(local, s.gap(), s.g.time).ok, true)
  assert.equal(s.m.mayPet(local, 1, s.g.time).why, 'trust') // petting still has to be earned
  t.diagnostic('comfortable after ' + s.g.time.toFixed(1) + ' s, trust ' + s.trust().toFixed(1))
})
test('B: running at Leafbun frightens it, raises stress and drives it away', () => {
  for (const keys of [forward, sprint]) {
    const s = meet()
    const before = { stress: s.m.stress, safety: s.m.safety }
    let top = 0,
      far = 0
    s.run(6, keys, () => {
      top = Math.max(top, s.m.stress)
      return false
    })
    assert.ok(s.log.includes('alert') && s.log.includes('frightened'), s.log.join())
    assert.ok(top > before.stress + 30 && s.m.safety < before.safety)
    assert.equal(s.m.mayPet(local, 1, s.g.time).ok, false)
    assert.ok(dist(s.w, s.w.home) > 5, 'it moved away')
    s.run(6)
    far = s.gap()
    assert.ok(far > 7, 'it keeps its distance: ' + far)
  }
})
test('C: unwanted petting is refused; one mistake is forgiven and harassment is not', () => {
  const s = meet(2.2, { trust: 20, safety: 60, stress: 20 })
  s.m.enter('cautious', 'test')
  const start = s.trust()
  s.g.pet()
  assert.equal(s.g.petTime, 0)
  assert.match(s.g.notice, /Leafbun (does not|watches|needs)/)
  assert.equal(s.trust(), start) // no reward and no penalty
  const mild = s.m.stress
  assert.ok(mild < 28)
  for (let i = 0; i < 5; i++) s.g.pet()
  assert.ok(s.m.stress > mild + 20)
  assert.ok(s.trust() < start && s.trust() > start - 12)
  s.run(1)
  assert.ok(s.m.afraid)
})
test('D: a frightened Leafbun recovers once left alone, without permanent harm', (t) => {
  const s = meet()
  s.run(5, sprint)
  assert.ok(s.m.afraid)
  const { stress, safety } = s.m,
    lost = s.trust()
  Object.assign(s.g.p, { x: -40, z: -40, y: height(-40, -40), vx: 0, vz: 0 })
  const from = s.g.time
  s.run(10)
  assert.ok(s.m.stress < stress && s.m.safety > safety)
  s.run(60, idle, () => s.m.mood === 'calm')
  assert.equal(s.m.mood, 'calm')
  assert.ok(s.log.indexOf('cautious', s.log.indexOf('frightened')) > 0, s.log.join())
  assert.ok(lost > 0 && lost <= 20 && s.trust() === lost)
  t.diagnostic(s.log.join(' > ') + ', recovered in ' + (s.g.time - from).toFixed(1) + ' s')
})
test('E: accepted petting rewards trust once, at completion, then cools down', () => {
  const s = friends()
  const start = s.trust()
  s.g.pet()
  assert.ok(s.g.petTime > 0)
  s.run(2)
  assert.equal(s.trust(), start)
  assert.equal(s.m.mood === 'comfortable' || s.m.mood === 'affectionate', true)
  s.run(1)
  assert.equal(s.g.petTime, 0)
  assert.equal(s.m.busy, null)
  const after = s.trust()
  assert.ok(Math.abs(after - start - leafbun.pet.reward * personalities.timid.trustRate) < 1e-6)
  s.run(8) // resting side by side is not an intrusion
  assert.ok(s.gap() < 1.6 && s.m.stress < 1, s.m.stress)
  for (let i = 0; i < 5; i++) {
    s.g.pet()
    s.run(1)
  }
  assert.equal(s.trust(), after)
  assert.match(s.g.notice, /enough for now/)
  assert.ok(!s.m.afraid)
})
test('F: hunger, fear and distance decide whether food is taken, and it is spent once', () => {
  const s = meet(2.3, { trust: 24, safety: 76, stress: 5, hunger: 60 })
  s.m.bond(local).presence = leafbun.trust.presenceCap
  s.run(14)
  food(s.g, 5)
  const start = s.trust()
  s.g.offer()
  s.g.offer()
  s.run(1)
  assert.equal(s.g.count('F001'), 5) // still in the bag until eaten
  s.run(1)
  assert.equal(s.g.count('F001'), 4)
  assert.ok(s.trust() > start + 5)
  const after = s.trust()
  s.g.offer()
  s.run(3)
  assert.deepEqual([s.g.count('F001'), s.trust()], [4, after]) // too soon
  s.run(5)
  s.m.hunger = 5
  s.g.offer()
  s.run(2)
  assert.equal(s.g.count('F001'), 4)
  assert.match(s.g.notice, /not hungry/)
  s.m.hunger = 90
  s.m.enter('frightened', 'test')
  s.g.offer()
  assert.equal(s.g.offered, undefined)
  assert.match(s.g.notice, /frightened/)
  assert.equal(s.g.count('F001'), 4)
})
test('F: a cautious Leafbun refuses the hand but takes food left at a distance', () => {
  const s = meet(5, { trust: 10, safety: 60, stress: 27, hunger: 70 })
  s.m.enter('cautious', 'test')
  food(s.g, 2)
  assert.equal(s.m.mayEat(local, 1, 0).why, 'cautious')
  s.g.setDown()
  assert.equal(s.g.count('F001'), 1)
  assert.equal(left(s.g).length, 1)
  s.run(3)
  assert.equal(left(s.g).length, 1) // the player is still standing over it
  const start = s.trust()
  s.g.p.z -= 5
  s.run(20, idle, () => !left(s.g).length)
  assert.equal(left(s.g).length, 0)
  assert.ok(s.trust() > start + 3 && s.trust() < start + 12)
  assert.equal(s.g.count('F001'), 1)
})
test('G: interrupted petting and feeding restore control and grant nothing', () => {
  const causes = {
    walk: (s) => s.run(0.2, forward),
    cancel: (s) => s.g.stopPetting(),
    threat: (s) => s.m.alarm(60, 'falling branch'),
    distance: (s) => (s.g.p.z -= 6),
  }
  for (const [name, cause] of Object.entries(causes)) {
    const s = friends()
    s.g.pet()
    s.run(1)
    const start = s.trust()
    assert.ok(s.g.petTime > 0)
    cause(s)
    s.run(0.1)
    assert.equal(s.g.petTime, 0, name)
    assert.equal(s.m.busy, null, name)
    s.run(1.5)
    assert.ok(s.trust() <= start + 0.01, name)
    assert.equal(s.g.petBlend, 0, name)
    const { x, z } = s.g.p
    for (let i = 0; i < 30; i++) s.g.update(dt, forward, false) // straight ahead
    assert.ok(dist({ x, z }, s.g.p) > 2, name + ': the player can walk again')
  }
  const s = friends({ hunger: 80 })
  food(s.g, 3)
  s.g.offer()
  s.run(0.5)
  s.m.alarm(60)
  s.run(1.5)
  assert.equal(s.g.count('F001'), 3)
  assert.deepEqual([s.g.offered, s.m.busy], [undefined, null])
})
test('H: trust belongs to one player while safety and stress are shared', () => {
  const s = friends({ trust: 60 })
  assert.ok(s.m.mayPet(local, 1, s.g.time).ok)
  assert.equal(s.m.trust('guest'), leafbun.start.trust)
  // The guest is simulated and runs straight at the Leafbun.
  const guest = { id: 'guest', x: s.w.x, z: s.w.z + 12, vx: 0, vz: -8 }
  s.g.visitors = [guest]
  const { stress, safety } = s.m,
    mine = s.trust()
  s.run(1.4, idle, () => {
    guest.z -= 8 * dt
    return false
  })
  assert.ok(s.m.stress > stress && s.m.safety < safety)
  assert.equal(s.m.focus.id, 'guest')
  assert.equal(s.trust(), mine)
  assert.ok(s.trust('guest') <= leafbun.start.trust + 0.5)
  assert.equal(s.m.mayPet('guest', 1, s.g.time).ok, false)
})
test('trust cannot be farmed by walking in and out or by repeating rewards', () => {
  const s = meet(9)
  for (let i = 0; i < 40; i++) {
    s.g.p.z = s.w.z - 5
    s.run(6)
    s.g.p.z = s.w.z - 25
    s.run(3)
  }
  assert.ok(s.trust() <= leafbun.start.trust + leafbun.trust.presenceCap + 1e-6)
  const m = new Mind('x', leafbun)
  const gains = [1, 2, 3, 4].map((n) => m.petted('a', n * 20))
  assert.ok(gains.every((g, i) => !i || g < gains[i - 1]))
})
test('patience, food and petting lead to a new partner through play', (t) => {
  const s = meet()
  food(s.g, 12)
  s.g.soft = true
  s.run(20, forward, () => s.gap() < 5)
  assert.equal(s.m.mayJoin(local, 1).ok, false)
  for (let i = 0; i < 400 && !s.g.partner; i++) {
    s.g.befriend()
    s.g.hold('F001')
    s.g.offer()
    if (!s.g.offered) {
      s.g.equip(null)
      s.g.pet()
    }
    s.run(3)
  }
  assert.equal(s.g.active?.id, 'C001')
  assert.equal(s.g.partner.mind, undefined)
  assert.equal(s.g.state.stats.tamed, 1)
  t.diagnostic('befriended after ' + s.g.time.toFixed(0) + ' s using ' + (12 - s.g.count('F001')) + ' berries')
})
test('chases stay on the map, out of trunks, and near home', () => {
  const g = new Game(forest)
  const minds = g.wild.filter((w) => w.mind)
  assert.ok(minds.length > 4)
  for (const w of minds) {
    for (let i = 0; i < 60 * 25; i++) {
      // A relentless pursuer that always runs straight at the creature.
      const d = dist(w, g.p) || 1
      if (d > 12) Object.assign(g.p, { x: w.x + 6, z: w.z })
      g.cam.yaw = Math.atan2(g.p.x - w.x, g.p.z - w.z)
      g.update(dt, forward, false)
      assert.ok(Math.abs(w.x) <= 88 && Math.abs(w.z) <= 88)
      assert.ok(forest.colliders.every((t) => dist(t, w) >= t.r + 0.4))
      assert.ok(Math.abs(w.y - height(w.x, w.z)) < 1e-6 && Number.isFinite(w.heading))
      assert.ok(dist(w, w.home) < leafbun.move.leash + 14)
    }
  }
})
test('moods do not flicker, and personalities differ through data alone', () => {
  const s = meet(leafbun.zones.comfort)
  for (let i = 0; i < 60; i++) {
    s.g.p.z += i % 2 ? 0.4 : -0.4 // hover on a zone boundary
    s.run(1)
  }
  assert.ok(s.log.length < 12, s.log.join())
  const react = (personality) => {
    const m = new Mind('x', { ...leafbun, personality })
    for (let i = 0; i < 12; i++) m.think(0.1, { x: 0, z: 0 }, [{ id: 'a', x: 0, z: -5.5 + i * 0.25, vx: 0, vz: 5 }], { home: { x: 0, z: 0 } })
    return m.stress
  }
  assert.ok(react('timid') > react('curious') && react('curious') > react('proud'))
  const bold = new Mind('x', { ...leafbun, response: 'defend' })
  bold.alarm(60)
  assert.equal(bold.mood, 'defensive')
  assert.ok(rules.every((r) => r.why && r.from.length))
})
test('updates are time based, quiet at a distance, and cheap', (t) => {
  const moods = [30, 60, 144].map((hz) => {
    const m = new Mind('x', leafbun)
    for (let i = 0; i < hz * 8; i++) m.think(1 / hz, { x: 0, z: 0 }, [{ id: 'a', x: 0, z: 5, vx: 0, vz: 0 }], { home: { x: 0, z: 0 } })
    return [m.mood, Math.round(m.trust('a'))].join()
  })
  assert.equal(new Set(moods).size, 1, moods.join(' '))
  const g = new Game(forest)
  let thoughts = 0
  for (const w of g.wild.filter((a) => a.mind)) {
    const think = w.mind.think.bind(w.mind)
    w.mind.think = (...a) => (thoughts++, think(...a))
  }
  const start = performance.now()
  for (let i = 0; i < 6000; i++) g.update(dt, idle, false)
  const ms = (performance.now() - start) / 6000
  const count = g.wild.filter((a) => a.mind).length
  t.diagnostic(count + ' minds, ' + (thoughts / 100 / count).toFixed(1) + ' thoughts per second each, whole update ' + ms.toFixed(4) + ' ms')
  assert.ok(thoughts / 6000 / count < 0.1)
  assert.ok(ms < 0.5)
})
