import { chromium } from 'playwright'
import { monitor, measure } from './render-metrics.mjs'
import { build } from 'esbuild'
import { shared } from '../build.mjs'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

const welcome=process.argv.includes('--welcome')
const foods=process.argv.includes('--signature-foods')
const quick = process.argv.includes('--quick')
const gallery=process.argv.includes('--gallery')
const forage = process.argv.includes('--food')
const out = welcome?'../docs/befriended':foods?'../docs/signature-foods':gallery?'../docs/leafbun':forage ? '../docs/forage' : quick ? '/private/tmp/greenleaf-smoke' : '../docs/wildlife'
await mkdir(out, { recursive: true })
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://localhost').pathname
    if(path==="/favicon.ico"){res.writeHead(204);res.end();return}
    if (!/^\/babylon\/(?:index\.html|gallery\.html|style\.css|(?:portraits|food|icons)\/[A-Za-z0-9]+\.png|dist\/(?:gallery\.js|game\.js|lab\.html|lab\.js))$/.test(path)) throw Error()
    const data = await readFile('..' + path)
    res.writeHead(200, {
      'Content-Type': path.endsWith('.png')?'image/png':path.endsWith('.js') ? 'text/javascript' : path.endsWith('.css') ? 'text/css' : 'text/html',
    })
    res.end(data)
  } catch {
    res.writeHead(404)
    res.end()
  }
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const url = 'http://127.0.0.1:' + server.address().port + '/babylon/'
const browser = await chromium.launch({
  channel: process.platform==='win32'&&!process.env.CHROMIUM_PATH?'chrome':undefined,
  executablePath: process.env.CHROMIUM_PATH,
  args: process.platform === 'darwin' ? ['--use-angle=metal'] : [],
})
const page = await browser.newPage({ hasTouch: welcome, viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (e) => {
  if (e.type() === 'error' || /GL_INVALID|GL_OUT_OF_MEMORY/.test(e.text())) errors.push(e.text().slice(0, 320))
})
page.setDefaultTimeout(welcome||foods?60000:7000)
await page.addInitScript(monitor)
const go = async (path) => {
  await page.goto(url + path)
  // The normal page opens on the title. Test pages go straight to the forest.
  if (path.startsWith('index.html') && !path.includes('compare')) await page.locator('#play:enabled').click()
  await page.locator('#loading').waitFor({ state: 'detached' })
  await page.evaluate(() => testFrames(12))
}
const shot = async (name) => {
  await page.evaluate(() => testFrames(12))
  await page.screenshot({ path: out + '/' + name + '.png' })
}
const press = (k) => page.keyboard.press(k)
const lab = () => press('F8')
const summary = { browser: browser.version() }
try {
  if(welcome){
    const {checkWelcome}=await import('./welcome-browser.mjs')
    await checkWelcome({page,url,out})
    assert.deepEqual(errors,[])
  }else if(foods){
    const {checkFoods}=await import('./signature-foods.mjs')
    await checkFoods({page,url,out})
    assert.deepEqual(errors,[])
  }else if(gallery){
    const {checkGallery}=await import('./gallery-browser.mjs')
    await checkGallery({page,browser,summary,url,measure,shot,out})
    assert.deepEqual(errors,[])
  }else if (forage) {
    await go('dist/lab.html?compare')
    const { checkForage } = await import('./forage-browser.mjs')
    await checkForage({ page, press, lab, shot, summary, measure })
    assert.deepEqual(errors, [])
  } else {
    await go('index.html?compare')
    await shot('ordinary')
    for (const q of ['High', 'Medium', 'Low']) {
      await page.evaluate((q) => greenleaf.graphics(q), q)
      const { allocations, ...result } = await measure(page, quick)
      summary[q] = result
      console.log(q, result)
    }
    await go('dist/lab.html?compare')
    await lab()
    await page.selectOption('#look', 'golden')
    await page.selectOption('#size', 'Giant')
    await page.selectOption('#nature', 'curious')
    await page.click('#stage')
    assert.match(await page.locator('#feedback').innerText(), /Test only/)
    await lab()
    const pair = await page.evaluate(async () => {
      const { game: g, scene: s, height } = greenleaf
      const a = g.wild[0],
        b = g.wild.find((w) => w.identity.appearance === 'golden' && w.identity.size === 'Giant')
      window.pair = [a, b]
      for (const [w, x] of [
        [a, -1.92],
        [b, 1.98],
      ])
        Object.assign(w, { x, y: height(x, 8.3), z: 8.3, heading: Math.PI, timer: 300, target: null })
      Object.assign(g.cam, { yaw: Math.PI, dist: 4.2, arm: 4.2, pitch: 0.096 })
      await testFrames(24)
      const mesh = (w) =>
        s.transformNodes.find((n) => n.metadata?.instanceId === w.identity.instanceId).getChildMeshes()[0]
      return [
        a.identity.appearance,
        b.identity.appearance,
        mesh(a).material.name,
        mesh(b).material.name,
        mesh(a).geometry !== mesh(b).geometry,
        mesh(b).parent.scaling.x,
        g.wild.length,
      ]
    })
    console.log('Material check', pair)
    assert.equal(pair[0], 'normal')
    assert.equal(pair[1], 'golden')
    assert.notEqual(pair[2], pair[3])
    assert.ok(pair[4])
    assert.equal(pair[5], 1.3)
    assert.equal(pair[6], 22)
    await shot('golden')
    await lab()
    await page.selectOption('#zone', 'hollow')
    assert.equal(await page.locator('#look option[value=moonlight]').count(), 0)
    await page.selectOption('#time', 'night')
    await page.selectOption('#look', 'moonlight')
    await page.selectOption('#size', 'Tiny')
    await page.click('#visit')
    await page.click('#stage')
    assert.match(await page.locator('#feedback').innerText(), /Test only/)
    await page.click('#sample')
    assert.match(await page.locator('#feedback').innerText(), /moonlight/)
    await page.evaluate(() => {
      const { game: g } = greenleaf
      const w = g.wild.find((w) => w.identity.appearance === 'moonlight')
      const angle = Math.atan2(g.p.x - w.x, g.p.z - w.z)
      Object.assign(g.cam, { yaw: angle - 0.62, dist: 4.5, arm: 4.5, pitch: 0.17 })
    })
    await shot('lab')
    await lab()
    await press('v')
    assert.equal(
      await page.evaluate(() => {
        const { game: g, scene: s } = greenleaf
        const w = g.wild.find((w) => w.identity.appearance === 'moonlight')
        const actor = s.transformNodes.find((n) => n.metadata?.instanceId === w.identity.instanceId)
        return actor.getChildMeshes()[0].material.name
      }),
      'Leafbun · Moonlight',
    )
    await shot('moonlight')
    await press('v')
    await page.evaluate(() => {
      const { game: g, height } = greenleaf,
        w = window.pair[1]
      Object.assign(g.p, { x: w.x, y: height(w.x, w.z - 2.13), z: w.z - 2.13, vx: 0, vz: 0, heading: 0 })
      Object.assign(w.mind, { mood: 'comfortable', stress: 2, safety: 90, hunger: 63 })
      Object.assign(w.mind.bond('local'), { trust: 49, settled: 15 })
      g.hold('F001')
    })
    await press('e')
    assert.ok(await page.evaluate(() => greenleaf.game.offered?.w === window.pair[1]))
    await page.waitForFunction(() => !!greenleaf.game.offered)
    await page.waitForFunction(() => window.pair[1].mind.trust('local') > 50)
    await press('x')
    await press('f')
    await page.waitForFunction(() => greenleaf.game.petTime > 0)
    await page.waitForFunction(() => greenleaf.game.petTime === 0)
    await press('b')
    await page.waitForFunction(() => !!greenleaf.game.active)
    await press('c')
    const text = await page.locator('#content').innerText()
    for (const name of ['Golden', 'Giant', 'Curious', 'Common', 'Rare', 'Forest Trail', 'Partner'])
      assert.ok(text.includes(name), name)
    await shot('collection')
    await page.click('[data-act=recall]')
    assert.equal(await page.evaluate(() => !!greenleaf.game.partner), false)
    await page.click('#content [data-act="1"]')
    assert.ok(await page.evaluate(() => greenleaf.game.partner.identity === window.pair[1].identity))
    assert.equal(await page.evaluate(() => localStorage.length), 0)
    console.log('Lab, interaction and collection checks passed')
    const churn = await page.evaluate(async () => {
      const { game: g, scene: s } = greenleaf
      const stats = () => [s.meshes.length, s.transformNodes.length, s.materials.length, s.textures.length]
      const selected = g.active
      await testFrames(6)
      const before = stats()
      for (let i = 0; i < 10; i++) {
        g.recall()
        await testFrames(2)
        g.select(selected)
        await testFrames(2)
      }
      const after = stats()
      // Exercise all five daytime materials at one position.
      const m = g.wildlife
      const first = window.pair[0]
      const z = m.slots.find((s) => s.current === first.identity.instanceId).zone
      const pt = first.home
      m.release(first)
      const seen = new Set()
      const results = []
      const near = { ...g.p }
      Object.assign(g.p, { x: 0, z: 4, y: greenleaf.height(0, 4) })
      for (const appearance of ['normal', 'albino', 'shadow', 'blossom', 'golden', 'normal']) {
        const w = m.stage(z, 'C001', pt, { appearance, size: 'Normal' })
        if (!w) throw Error('Cannot stage ' + appearance)
        await testFrames(3)
        const actor = s.transformNodes.find((n) => n.metadata?.instanceId === w.identity.instanceId)
        seen.add(actor.getChildMeshes()[0].material.name)
        results.push(stats())
        m.release(w)
      }
      Object.assign(g.p, near)
      return { before, after, results, seen: [...seen] }
    })
    assert.deepEqual(churn.before, churn.after)
    for (const counts of churn.results) assert.deepEqual(counts, churn.results[0])
    assert.equal(churn.seen.length, 5)
    console.log('Recall and replacement resources', churn)
    summary.resources = churn
    // Create a save using the real, non-lab simulation and its storage adapter.
    const code = await build({
      ...shared,
      platform: 'node',
      write: false,
      stdin: {
        resolveDir: process.cwd(),
        contents: "export * from './src/play';export * from './src/layout';export * from './src/collection'",
      },
    })
    const { Game, layout, rng, connectCollection } = await import(
      'data:text/javascript;base64,' + Buffer.from(code.outputFiles[0].contents).toString('base64')
    )
    const series = [0.955, 0.99, 0.44, 0.65],
      next = rng(92)
    const g = new Game(layout(), { random: () => series.shift() ?? next() })
    const entries = new Map()
    connectCollection(g, { getItem: (k) => entries.get(k) ?? null, setItem: (k, v) => entries.set(k, v) })
    const first = g.wild[0]
    first.mind.bond('local').trust = 76
    Object.assign(first.mind, { mood: 'comfortable', safety: 80, stress: 1 })
    Object.assign(g.p, { x: first.x, z: first.z - 2 })
    g.befriend(first)
    assert.ok(g.active)
    await page.evaluate(
      (records) => {
        for (const [k, v] of records) localStorage.setItem(k, v)
      },
      [...entries],
    )
    await go('index.html?debug')
    assert.ok(await page.evaluate(() => !window.greenleaf))
    await lab()
    assert.equal(await page.locator('#stage').count(), 0)
    await press('c')
    assert.match(await page.locator('#content').innerText(), /Golden/)
    await page.click('[data-act=recall]')
    await go('index.html')
    await press('c')
    await page.click('#content [data-act="1"]')
    await go('index.html')
    await press('c')
    assert.match(await page.locator('#content').innerText(), /Partner/)
    assert.deepEqual(
      await page.evaluate(
        () => JSON.parse(localStorage.getItem('greenleaf.babylon.companions.v1')).creatures[0].identity,
      ),
      first.identity,
    )
    assert.deepEqual(errors, [])
    console.log('Normal build save, reload, recall and lab isolation passed')
  }
  if(!foods&&!welcome)await writeFile(out + '/performance.json', JSON.stringify(summary, null, 2) + '\n')
} finally {
  if (errors.length) console.log(errors.slice(0, 3))
  await browser.close()
  server.close()
}
