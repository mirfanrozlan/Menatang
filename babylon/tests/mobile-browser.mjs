import assert from 'node:assert/strict'
import { monitor, measure } from './render-metrics.mjs'

export async function checkMobile(browser, url, out) {
  const chrome = browser.browserType().name() === 'chromium'
  const size = chrome ? { width: 844, height: 390 } : { width: 667, height: 320 }
  const page = await browser.newPage({ viewport: size, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  page.setDefaultTimeout(7000)
  const shot = (name) => out && page.screenshot({ path: out + '/' + name + '.png', scale: 'css' })
  const tap = (selector) => page.locator(selector).tap()
  const act = (code) => '#actions.on [data-key="' + code + '"]'
  const hot = '#hotbar [data-hot="0"]'
  await page.addInitScript(monitor)
  try {
    await page.goto(url + '?compare&title')
    await page.locator('#play:enabled').waitFor({ timeout: 30000 })
    await page.waitForTimeout(900)
    await shot('title')
    await tap('#play')
    await page.locator('#journey').waitFor()
    await page.waitForTimeout(430)
    await shot('loading')
    await page.locator('#start').waitFor({ state: 'detached', timeout: 45000 })
    await page.evaluate(() => {
      window.g = greenleaf.game
    })
    await page.waitForTimeout(600)
    await shot('forest')
    await tap('#creature .look')
    await page.locator('#creature.expanded').waitFor()
    await tap('#creature .look')
    await page.locator('#creature.expanded').waitFor({ state: 'hidden' })
    const { allocations, ...stats } = await measure(page, !out)
    console.log(browser.version(), stats)
    if (chrome) {
      const c = await page.context().newCDPSession(page)
      const touch = (type, ...points) =>
        c.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ id, x, y })) })
      const b = await page.locator('#stick').boundingBox()
      const center = [b.x + b.width / 2, b.y + b.height / 2],
        up = [center[0], center[1] - b.width * 0.34]
      const [x, z, yaw] = await page.evaluate(() => [g.p.x, g.p.z, g.cam.yaw])
      await tap('#run')
      await touch('touchStart', center)
      await touch('touchMove', up)
      await touch('touchStart', up, [530, 161])
      await touch('touchMove', up, [630, 181])
      await page.waitForFunction(
        ([x, z, yaw]) => Math.hypot(g.p.x - x, g.p.z - z) > 0.5 && g.p.sprint && Math.abs(g.cam.yaw - yaw) > 0.3,
        [x, z, yaw],
      )
      await touch('touchCancel')
      await page.waitForFunction(() => !g.p.sprint && g.p.speed < 0.1)
      await touch('touchStart', up)
      await page.waitForFunction(() => g.p.speed > 0)
      await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })))
      await page.waitForFunction(() => !document.querySelector('#stick.moving'))
      await touch('touchEnd')
      await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))
      await page.waitForFunction(() => !g.p.sprint && g.p.speed < 0.1)
    }
    await tap('#jump')
    await page.waitForFunction(() => !g.p.grounded)
    await page.waitForFunction(() => g.p.grounded)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.locator('#rotate-phone[open]').waitFor()
    await shot('portrait')
    await page.setViewportSize(size)
    await page.locator('#rotate-phone[open]').waitFor({ state: 'hidden' })
    await page.waitForFunction(() => !g.p.sprint && g.p.speed < 0.1)
    await tap('[data-key=KeyI]')
    await shot('backpack')
    const second = await page.evaluate(() => g.bag.at(1).id)
    await tap('.grid [data-slot="1"]')
    await tap('.shelf [data-hot="6"]')
    await page.waitForFunction((id) => g.bar.slots[6] === id, second)
    await tap('.shelf [data-hot="1"]')
    await page.waitForFunction((id) => g.bar.slots[1] === id, second)
    await tap('#close')
    await tap(hot)
    await page.waitForFunction(() => g.held?.id === 'F001')
    const count = () => page.evaluate(() => g.count('F001'))
    const n = await count()
    await tap(act('KeyT'))
    assert.equal(await count(), n - 1)
    await tap(act('KeyE'))
    assert.equal(await count(), n)
    await tap(hot)
    await tap('#quiet')
    await page.waitForFunction(() => g.soft)
    // Stage two approaches. The taps must use the normal proximity and interaction checks.
    await page.evaluate(() => {
      window.approach = (target, d) => {
        const { x, z } = target
        Object.assign(g.p, {
          x,
          z: z - d,
          y: greenleaf.height(x, z - d),
          heading: 0,
          grounded: true,
          vx: 0,
          vy: 0,
          vz: 0,
          speed: 0,
        })
        Object.assign(g.cam, { yaw: Math.PI + 0.8, dist: 4.5, arm: 4.5, pitch: 0.27, touched: g.time })
      }
      approach(
        g.plants.find((p) => p.item === 'F001' && g.available(p)),
        1.85,
      )
    })
    await page.waitForTimeout(500)
    await shot('gather')
    await tap(act('KeyE'))
    assert.ok((await count()) > n)
    const before = await count()
    await page.evaluate(() => {
      const w = g.wild.find((w) => w.id === 'C001')
      approach(w, 4.5)
    })
    await tap(hot)
    const waitInForest = async (selector) => {
      for (let i = 0; i < 60; i++) {
        await page.waitForTimeout(145)
        if (await page.locator(selector).first().isVisible()) return
        await page.evaluate(() => {
          for (let j = 0; j < 60; j++) g.update(1 / 60, new Set(), false)
        })
      }
      throw Error('Waiting for ' + selector)
    }
    for (let i = 0; i < 4; i++) {
      await waitInForest(act('KeyE'))
      if (!i) await shot('offer')
      await tap(act('KeyE'))
      await page.waitForFunction(() => !!g.offered)
      if (!i) await shot('feed')
      await page.waitForFunction((n) => g.count('F001') === n - 1, before - i)
      console.log('Trust', await page.evaluate(() => g.focus.trust))
      if (await page.evaluate(() => g.focus.trust >= 40)) break
    }
    await tap(hot)
    await waitInForest(act('KeyF'))
    await tap(act('KeyF'))
    await page.waitForFunction(() => g.petTime > 0)
    await page.waitForTimeout(320)
    await shot('pet')
    await page.waitForFunction(() => !g.petTime)
    await page.waitForTimeout(350)
    for (let i = 0; i < 3 && !(await page.locator(act('KeyB')).isVisible()); i++) {
      await waitInForest(act('KeyF') + ',' + act('KeyB'))
      if (await page.locator(act('KeyB')).isVisible()) break
      await tap(act('KeyF'))
      await page.waitForFunction(() => g.petTime > 0)
      await page.waitForFunction(() => !g.petTime)
      await page.waitForTimeout(200)
    }
    await shot('tame')
    await tap(act('KeyB'))
    await page.locator('#welcome[open]').waitFor()
    await page.waitForTimeout(2100)
    await shot('befriended')
    await tap('#roll-name')
    await tap('[data-choice=set]')
    await page.waitForFunction(() => g.state.creatures.length === 1 && g.active?.nickname && !!g.partner)
    await page.waitForTimeout(400)
    await shot('companion')
    await tap('[data-key=KeyC]')
    await shot('collection')
    await tap('[data-act=recall]')
    await page.waitForFunction(() => !g.partner)
    await tap('.row [data-act="' + (await page.evaluate(() => g.state.creatures[0].uid)) + '"]')
    await page.waitForFunction(() => !!g.partner && g.state.creatures.length === 1)
    // Simulate a landscape cutout and home indicator, then a small phone.
    for (const [width, height, inset] of [
      [844, 390, 47],
      [568, 320, 12],
    ]) {
      await page.setViewportSize({ width, height })
      const style = await page.addStyleTag({
        content: 'body.touch { --l:' + inset + 'px; --r:' + inset + 'px; --b:21px }',
      })
      await page.waitForTimeout(300)
      const blocked = await page.evaluate((margin) => {
        const targets = document.querySelectorAll(
          '#stick, #run, #jump, #quiet, #hotbar button, nav button, #actions.on button',
        )
        return Array.from(targets)
          .filter((el) => {
            const { left, right, top, bottom } = el.getBoundingClientRect()
            return (
              left < margin ||
              right > innerWidth - margin ||
              bottom > innerHeight - 20 ||
              !el.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2))
            )
          })
          .map((el) => el.outerHTML.slice(0, 80))
      }, inset)
      assert.deepEqual(blocked, [])
      await style.evaluate((el) => el.remove())
    }
    assert.deepEqual(errors, [])
    console.log('Touch loop passed')
  } catch (e) {
    await shot('error')
    console.log(
      await page.evaluate(() => ({
        body: document.body.innerText.slice(-550),
        m: window.g?.focus?.mind?.mood,
        trust: window.g?.focus?.trust,
        held: window.g?.held?.name,
      })),
    )
    throw e
  } finally {
    await page.close()
  }
}
