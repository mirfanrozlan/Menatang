import assert from 'node:assert/strict'
export async function checkForage({ page, press, lab, shot, summary, measure }) {
  const visit = async (id, time) => {
    await lab()
    await page.selectOption('#time', time)
    await page.selectOption('#plant', id)
    await page.click('#find')
    await lab()
    await page.evaluate(() => testFrames(20))
  }
  await visit('apple', 'day')
  await shot('apple')
  const key = await page.evaluate(() => greenleaf.game.interact()?.crop?.key)
  assert.match(key ?? '', /^plant-apple/)
  await press('e')
  await page.evaluate(() => testFrames(10))
  assert.ok(
    await page.evaluate((k) => {
      const fruit = greenleaf.scene.meshes.filter((m) => m.name === k)
      return (
        fruit.length === 3 &&
        fruit.every((m) => !m.isEnabled()) &&
        greenleaf.scene.getMeshByName('Foliage ' + k).isEnabled()
      )
    }, key),
  )
  await shot('harvested')
  await visit('moonberry', 'night')
  await shot('night')
  await press('e')
  assert.ok(await page.evaluate(() => greenleaf.game.count('moonberry') > 0))
  const ids = await page.evaluate(() => [...new Set(greenleaf.game.plants.map((p) => p.item))])
  for (const id of ids) {
    const slot = await page.evaluate((id) => {
      const g = greenleaf.game
      g.equip(null)
      g.store(id, 1)
      g.bar.assign(id, 0)
      return g.bar.slots[0]
    }, id)
    assert.equal(slot, id)
    await press('1')
    await page.evaluate(() => testFrames(4))
    const hand = await page.evaluate(() => {
      const { game: g, scene: s } = greenleaf
      const held = s.meshes.filter((m) => m.name === 'Held item' && m.isEnabled())
      return [g.held?.id, held.length, held[0]?.parent?.name, held[0]?.getTotalVertices()]
    })
    assert.deepEqual(hand.slice(0, 3), [id, 1, 'tamer palm'])
    assert.ok(hand[3] > 0)
  }
  console.log('Handheld models checked', ids)
  await page.keyboard.down('w')
  const motion = await page.evaluate(async () => {
    const hand = greenleaf.scene.getMeshByName('Held item'),
      pos = hand.getAbsolutePosition().clone()
    await testFrames(15)
    return hand.getAbsolutePosition().subtract(pos).length()
  })
  await page.keyboard.up('w')
  assert.ok(motion > 0.05)
  await visit('glowshroom', 'night')
  await shot('glow')
  await visit('golden', 'day')
  await shot('golden')
  await page.evaluate(() => {
    const g = greenleaf.game
    Object.assign(g.p, { x: 0, z: 4, y: greenleaf.height(0, 4) })
    Object.assign(g.cam, { dist: 8, yaw: Math.PI, pitch: 0.25 })
  })
  for (const time of ['day', 'night']) {
    await lab()
    await page.selectOption('#time', time)
    await lab()
    const { allocations, ...sample } = await measure(page, false)
    summary[time] = {
      ...sample,
      ...(await page.evaluate(() => {
        const { scene: s, game: g } = greenleaf
        return {
          eligible: g.plants.filter((p) => g.available(p)).length,
          wild: g.wild.length,
          visibleResourceMeshes: s
            .getActiveMeshes()
            .data.slice(0, s.getActiveMeshes().length)
            .filter((m) => m.name.startsWith('plant-')).length,
        }
      })),
    }
    console.log(time, summary[time])
  }
}
