import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'

const ids = ['F001', 'golden', 'F002', 'shadowberry', 'spirit', 'moonberry']
const icons = ['berry', 'golden', 'carrot', 'shadowberry', 'spirit', 'moonberry']
export async function checkFoods({ page, url, out }) {
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(-500))
  })
  page.on('pageerror', (e) => console.log(e.message))
  const frames = (n = 3) => page.evaluate((n) => testFrames(n), n)
  const shot = async (name) => {
    await frames()
    await page.screenshot({ path: out + '/' + name + '.png' })
  }
  await page.setViewportSize({ width: 1560, height: 690 })
  await page.goto(url + 'gallery.html?food&capture')
  await page.waitForSelector('body[data-ready=true]')
  await shot('day')
  await page.click('#night')
  await shot('night')
  await page.click('#night')
  await page.click('nav button:nth-child(3)')
  await shot('golden')
  await page.evaluate(() => {
    const canvas = document.querySelector('canvas')
    canvas.style.cssText = 'width:192px;height:192px;flex:none'
  })
  await frames()
  await mkdir('food', { recursive: true })
  for (const [i, key] of icons.entries()) {
    const png = await page.evaluate((i) => foodIcon(i), i)
    const data = Buffer.from(png.split(',')[1], 'base64')
    assert.equal(data.readUInt32BE(16), 192)
    assert.ok(data.length > 3000)
    await writeFile('food/' + key + '.png', data)
  }
  console.log('Food previews and icons rendered')

  await page.setViewportSize({ width: 1100, height: 670 })
  await page.goto(url + 'dist/lab.html?compare')
  await page.locator('#loading').waitFor({ state: 'detached' })
  await page.evaluate(() => greenleaf.graphics('Low'))
  for (const [i, id] of ids.entries()) {
    const key = await page.evaluate(async (id) => {
      const { game: g, scene, height } = greenleaf
      g.equip(null)
      g.until = 0
      g.wildlife.simulate({ time: id === 'moonberry' ? 'night' : 'day' })
      // Pick a real approach with a clear sightline between the trees.
      const trees = [...g.forest.oaks, ...g.forest.pines]
      let best = -Infinity,
        p,
        pose
      for (const site of g.plants.filter((p) => p.item === id && g.available(p))) {
        for (let i = 0; i < 24; i++) {
          const heading = (i * Math.PI) / 12,
            yaw = heading + Math.PI + 1.08
          const x = site.x - 1.85 * Math.sin(heading),
            z = site.z - 1.85 * Math.cos(heading)
          if (g.blocked({ x, z }, 0.6)) continue
          let clear = Infinity
          for (let d = 0; d <= 5; d += 0.75) {
            for (const t of trees)
              clear = Math.min(clear, Math.hypot(x + d * Math.sin(yaw) - t.x, z + d * Math.cos(yaw) - t.z) - 2.8 * t.s)
          }
          if (clear > best) {
            best = clear
            p = site
            pose = { x, z, y: height(x, z), heading, grounded: true }
          }
        }
      }
      Object.assign(g.p, pose)
      Object.assign(g.cam, { yaw: pose.heading + Math.PI + 1.08, dist: 5.2, arm: 5.2, pitch: 0.32, touched: g.time })
      await testFrames(3)
      const resource = scene.getMeshByName(p.key)
      if (!resource.isEnabled()) throw Error('resource ' + id)
      return p.key
    }, id)
    await shot('gather-' + id)
    const result = await page.evaluate(
      async ([id, i, key]) => {
        const { game: g, scene } = greenleaf
        const p = g.plants.find((p) => p.key === key)
        const resource = scene.getMeshByName(key)
        const n = g.count(id)
        g.gather(p)
        if (g.count(id) <= n) throw Error('gather ' + id)
        g.store(id, 3)
        g.bar.assign(id, i)
        // Compare palm and drop scale in the same clearing for all six.
        Object.assign(g.p, { x: 0, z: 4, y: greenleaf.height(0, 4), heading: 0, grounded: true })
        g.hold(id)
        Object.assign(g.cam, { yaw: Math.PI + 1.83, dist: 4.6, arm: 4.6, pitch: 0.42, touched: g.time })
        await testFrames(3)
        const held = scene.getMeshByName('Held item')
        if (
          g.held?.id !== id ||
          held?.parent?.name !== 'tamer palm' ||
          held.geometry !== resource.geometry ||
          resource.isEnabled()
        )
          throw Error('equip ' + id)
        const count = g.count(id)
        g.setDown()
        await testFrames(3)
        const drop = scene.meshes.find((m) => m.name === 'Dropped item' && m.geometry === held.geometry)
        if (!drop || g.count(id) !== count - 1) throw Error('drop ' + id)
        return held.getTotalVertices()
      },
      [id, i, key],
    )
    await shot('held-' + id)
    const before = await page.evaluate((id) => {
      const { game: g } = greenleaf
      g.pickUp(g.drops.at(-1))
      g.until = 0
      const w = g.wild.find(
        (w) => w.id === 'C001' && !w.mind.busy && w.mind.bond('local').fedAt < 0 && g.wildlife.available(w, 'local'),
      )
      window.visitor = { w, x: w.x, y: w.y, z: w.z }
      Object.assign(w, { x: g.p.x, z: g.p.z + 1.6, y: g.p.y })
      Object.assign(w.mind, { mood: 'comfortable', hunger: 85, safety: 95, stress: 0 })
      const before = g.count(id)
      Object.assign(w.mind.bond('local'), { trust: 40, fedAt: -100 })
      g.offer(w)
      if (g.offered?.food !== id)
        throw Error('offer ' + id + JSON.stringify(w.mind.mayEat('local', 1.6, g.time, false, id)))
      Object.assign(g.cam, { yaw: Math.PI + 1.46, dist: 4.6, arm: 4.6, pitch: 0.25, touched: g.time })
      g.feedWild(0.55)
      return before
    }, id)
    await shot('feeding-' + id)
    const remaining = await page.evaluate((id) => {
      const g = greenleaf.game
      g.feedWild(2)
      const { w, x, y, z } = window.visitor
      Object.assign(w, { x, y, z })
      return g.count(id)
    }, id)
    assert.equal(before - remaining, 1)
    console.log(id, result, 'vertices, gathered, equipped, dropped and fed')
  }
  await frames(5)
  await page.keyboard.press('i')
  await shot('inventory')
  for (const icon of icons) {
    assert.ok(await page.locator('#content svg use[href="#' + icon + '"]').count(), icon)
  }
}
