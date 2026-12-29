import assert from 'node:assert/strict'
export async function checkWelcome({ page, url, out }) {
  page.on('pageerror', (err) => console.log(err.message))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(url + 'dist/lab.html?compare')
  await page.waitForSelector('#rotate-phone[open]')
  await page.setViewportSize({ width: 1440, height: 810 })
  await page.locator('#loading').waitFor({ state: 'detached' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForSelector('#rotate-phone[open]')
  const paused = await page.evaluate(() => greenleaf.game.time)
  await page.keyboard.press('i')
  await page.evaluate(() => testFrames(4))
  assert.equal(await page.evaluate(() => greenleaf.game.time), paused)
  await page.setViewportSize({ width: 1440, height: 810 })
  await page.waitForFunction((t) => greenleaf.game.time > t, paused)
  await page.evaluate(() => greenleaf.graphics('Medium'))
  const variants = ['golden', 'normal', 'albino', 'shadow', 'blossom', 'moonlight']
  for (const [index, look] of variants.entries()) {
    const data = await page.evaluate(
      async ([look, index]) => {
        const { game: g, height } = greenleaf
        const night = look === 'moonlight'
        g.wildlife.simulate({ time: night ? 'night' : 'day' })
        const zone = g.wildlife.slots.find((s) => s.zone.id === (night ? 'hollow' : 'trail')).zone
        let w
        for (let j = 0; j < 120 && !w; j++) {
          const x = zone.center.x + Math.cos(j * 2.4) * Math.sqrt(j) * 1.45,
            z = zone.center.z + Math.sin(j * 2.4) * Math.sqrt(j) * 1.45
          w = g.wildlife.stage(
            zone,
            'C001',
            { x, z },
            {
              appearance: look,
              size: ['Small', 'Normal', 'Tiny', 'Large', 'Normal', 'Giant'][index],
              personality: ['playful', 'curious', 'timid', 'proud', 'affectionate', 'adventurous'][index],
            },
          )
        }
        if (!w) throw Error('No stage for ' + look)
        Object.assign(g.p, { x: 0, z: 4, y: height(0, 4), heading: 0 })
        Object.assign(g.cam, { yaw: Math.PI + 0.83, pitch: 0.25, arm: 6, dist: 6 })
        await testFrames(3)
        Object.assign(w, { x: 0, z: 5.9, y: height(0, 5.9), heading: Math.PI })
        Object.assign(w.mind, { mood: 'comfortable', safety: 95, stress: 0 })
        w.mind.bond('local').trust = 95
        const before = g.state.creatures.length,
          previous = g.active?.uid
        const identity = structuredClone(w.identity)
        const random = g.random
        g.random = () => 0
        // Capture each flourish at the same point even on software WebGL.
        const engine = greenleaf.engine
        const delta = engine.getDeltaTime.bind(engine)
        const start = greenleaf.scene.getFrameId()
        engine.getDeltaTime = () => (greenleaf.scene.getFrameId() - start < 24 ? 45 : 1)
        window.resumeTime = () => (engine.getDeltaTime = delta)
        g.befriend(w)
        g.random = random
        g.join(w)
        if (g.state.creatures.length !== before + 1) throw Error('ownership ' + look)
        return { identity, previous, uid: g.state.creatures.at(-1).uid }
      },
      [look, index],
    )
    await page.waitForSelector('#welcome[open]')
    await page.evaluate(async () => {
      await document.querySelector('.friend img').decode()
      await testFrames(26)
    })
    await page.evaluate(() =>
      document
        .querySelector('#welcome')
        .getAnimations({ subtree: true })
        .forEach((a) => a.finish()),
    )
    const labels = await page.locator('.friend').innerText()
    for (const value of [
      look,
      data.identity.size,
      data.identity.personality,
      data.identity.appearanceRarity,
      ...data.identity.traits,
    ])
      assert.ok(labels.toLowerCase().includes(value.toLowerCase()), value)
    await page.screenshot({ path: out + '/' + look + '.png' })
    if (index === 0) {
      await page.fill('#nickname', 'Honey')
      await page.setViewportSize({ width: 390, height: 844 })
      await page.waitForSelector('#rotate-phone[open]')
      await page.keyboard.press('Escape')
      assert.ok(await page.isVisible('#rotate-phone'))
      await page.screenshot({ path: out + '/rotate.png' })
      await page.setViewportSize({ width: 844, height: 390 })
      await page.waitForSelector('#rotate-phone', { state: 'hidden' })
      assert.equal(await page.inputValue('#nickname'), 'Honey')
      await page.evaluate(() => testFrames(4))
      await page.evaluate(() => document.activeElement.blur())
      await page.screenshot({ path: out + '/mobile.png' })
      for (const width of [844, 640]) {
        await page.setViewportSize({ width, height: width === 844 ? 390 : 360 })
        const reachable = await page.evaluate(() =>
          [...document.querySelectorAll('#welcome .decisions button,#roll-name')].every((el) => {
            const b = el.getBoundingClientRect()
            return (
              b.left >= 0 &&
              b.right <= innerWidth &&
              b.bottom <= innerHeight &&
              el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))
            )
          }),
        )
        assert.ok(reachable)
      }
      await page.setViewportSize({ width: 1440, height: 810 })
    }
    await page.evaluate(() => resumeTime())
    if (index % 2) await page.click('#skip-welcome')
    else await page.keyboard.press('Escape')
    assert.equal(await page.locator('#welcome').isVisible(), true)
    await page.click('#roll-name')
    assert.ok(await page.inputValue('#nickname'))
    const name = index === 2 ? '<Fern & Mint>' : index === 1 ? '' : await page.inputValue('#nickname')
    await page.fill('#nickname', name)
    const choice = ['set', 'send', 'view'][index % 3]
    await page.click('[data-choice="' + choice + '"]')
    const check = await page.evaluate(() => {
      const g = greenleaf.game
      return {
        count: g.state.creatures.length,
        stats: g.state.stats.tamed,
        rec: g.state.creatures.at(-1),
        active: g.active?.uid,
      }
    })
    assert.equal(check.count, index + 1)
    assert.equal(check.stats, index + 1)
    assert.deepEqual(check.rec.identity, data.identity)
    assert.equal(check.rec.nickname, name || undefined)
    assert.equal(check.active, choice === 'set' ? data.uid : data.previous)
    if (choice === 'view') {
      assert.ok((await page.locator('#content').innerText()).includes(name))
      assert.equal(await page.locator('#content .row').count(), 1)
      await page.click('#close')
    }
    console.log(look, choice, 'passed')
  }
}
