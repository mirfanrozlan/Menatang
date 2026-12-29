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
    contents: `export * from './src/leafbun';export * from './src/signatures';export {registry,sizes} from './src/species'
export {NullEngine} from '@babylonjs/core/Engines/nullEngine';export {Scene} from '@babylonjs/core/scene'`,
    resolveDir: process.cwd(),
  },
})
const { styles, details, Signatures, registry, sizes, NullEngine, Scene } = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64')
)
const coats = registry.C001.looks.map((l) => l.value)
const make = () => new Signatures(new Scene(new NullEngine()))
const live = (s) => s.particles.filter((p) => p.age < p.life)
const at = { x: 0, y: 0, z: 0 }
// Count what one coat emits over `seconds` without letting anything expire.
function emitted(name, { mood = 'calm', speed = 0, quality = 'High', distance = 0, seconds = 12 } = {}) {
  const s = make()
  s.quality = quality
  let n = 0
  const key = {}
  for (let i = 0; i < seconds * 60; i++) {
    s.follow(key, name, at, 1, speed, mood, 1 / 60, distance)
    n += live(s).length
    s.clear()
  }
  return n
}

test('Every spawnable coat has one visual style and a collection portrait', async () => {
  assert.deepEqual(Object.keys(styles).sort(), [...coats].sort())
  for (const name of coats) await access('portraits/' + name + '.png')
})

test('Coats differ in shape, not only in colour, and stay near the shared body', () => {
  const shapes = coats.map((name) => {
    const parts = details(styles[name])
    assert.equal(parts.length, 10)
    for (const m of parts) {
      assert.ok(m.pos.every(Number.isFinite) && m.norm.every(Number.isFinite))
      assert.ok(Math.max(...m.indices) < m.pos.length / 3)
      assert.ok(Math.max(...m.pos.map(Math.abs)) < 1.5)
    }
    return parts.map((m) => m.pos.map((v) => v.toFixed(3)).join()).join('|')
  })
  assert.equal(new Set(shapes).size, coats.length)
})

test('Albino never emits particles; the other coats idle, trail and celebrate', () => {
  for (const name of coats) {
    const magical = styles[name].effect !== 'none'
    assert.equal(magical, name !== 'albino')
    for (const tame of [false, true]) {
      const s = make()
      s.burst(name, at, 1, tame)
      assert.equal(live(s).length > 0, magical, name)
    }
    assert.equal(emitted(name) > 0, magical, name)
    if (magical) assert.ok(emitted(name, { speed: 1 }) > emitted(name) * 1.5, name)
  }
})

test('Fear, distance and lower graphics settings reduce effects', () => {
  const long = { seconds: 90 }
  const calm = emitted('golden', long)
  assert.ok(emitted('golden', { ...long, mood: 'frightened' }) < calm * 0.5)
  assert.ok(emitted('golden', { ...long, mood: 'curious' }) > calm)
  assert.ok(emitted('golden', { ...long, quality: 'Low' }) < calm * 0.6)
  assert.equal(emitted('golden', { distance: 24 }), 0)
})

test('Effects scale with the creature, brighten Moonlight at night and switch off', () => {
  const small = make(),
    big = make()
  small.burst('moonlight', at, sizes[0].scale, true)
  big.burst('moonlight', at, sizes.at(-1).scale, true)
  assert.ok(live(big)[0].size > live(small)[0].size)
  const night = make()
  night.night = true
  night.burst('moonlight', at, 1, true)
  assert.ok(live(night)[0].gain > live(small)[0].gain * 2)
  night.enabled = false
  night.draw(0)
  assert.equal(live(night).length, 0)
})

test('The particle pool is bounded, one mesh, and drains completely', () => {
  const s = make()
  for (let i = 0; i < 60; i++) s.burst('blossom', at, 1, true)
  assert.equal(live(s).length, s.particles.length)
  assert.equal(s.mesh.getScene().meshes.length, 1)
  for (let i = 0; i < 180; i++) s.draw(1 / 60)
  assert.equal(live(s).length, 0)
  assert.equal(s.mesh.isEnabled(), false)
  // Standing auras are rebuilt every frame and never pile up.
  for (let i = 0; i < 400; i++) s.follow({}, 'moonlight', at, 1, 0, 'calm', 0, 0)
  assert.ok(s.auras.length > 0 && s.auras.length <= 160)
  s.draw(1 / 60)
  assert.equal(s.auras.length, 0)
})
