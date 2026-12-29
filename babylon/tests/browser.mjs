import { monitor,measure as sample } from "./render-metrics.mjs"
// Run after npm run build. Only loopback HTTP is used. Staged starting poses
// and fresh contexts leave the normal game, CDN, and user saves untouched.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createServer } from 'node:http'
import { once } from 'node:events'

const dir = process.env.CAPTURE_DIR ?? '../docs/babylon'
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://localhost').pathname
    if (
      !/^\/docs\/(?:compare\.(?:css|js)|babylon\/(?:index\.html|[a-z-]+\.png))$/.test(path) &&
      !/^\/(?:index\.html|js\/\w+\.js|css\/style\.css|babylon\/(?:dist\/game\.js|portraits\/\w+\.png|style\.css|index\.html))$/.test(path)
    )
      throw Error()
    const file = await readFile('..' + path)
    res.writeHead(200, {
      'Content-Type': path.endsWith('.png')
        ? 'image/png'
        : path.endsWith('.js')
          ? 'text/javascript'
          : path.endsWith('.css')
            ? 'text/css'
            : 'text/html',
    })
    res.end(file)
  } catch {
    res.writeHead(404)
    res.end()
  }
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const url = 'http://127.0.0.1:' + server.address().port
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: process.platform === 'darwin' ? ['--use-angle=metal'] : [],
})
const quick = process.argv.includes('--quick'),
  errors = [],
  results = {}
const measure = page=>sample(page,quick)
const views = [
  ['forest', 0, 4, Math.PI, 0.218, 8],
  ['gate', 0, 2, 0, 0.163, 8],
  ['berry', -20.2, 26.78, Math.PI * 0.96, 0.415, 4.7],
  ['ridge', -9, 10, Math.PI * 0.62, 0.19, 9],
  ['overhead', 0, 6, Math.PI, 1.15, 20],
]
async function pose(page, [, x, z, yaw, pitch, dist]) {
  await page.evaluate(
    ([x, z, yaw, pitch, dist]) => {
      const b = window.greenleaf,
        t = window.rancher
      if (b) {
        Object.assign(b.game.p, {
          x,
          y: b.height(x, z),
          z,
          vx: 0,
          vy: 0,
          vz: 0,
          heading: yaw - Math.PI,
          grounded: true,
        })
        Object.assign(b.game.cam, { yaw, pitch, dist, arm: dist })
      } else {
        t.player.pos.set(x, t.map.heightAt(x, z), z)
        t.player.heading = yaw - Math.PI
        Object.assign(t.cam, { yaw, pitch, dist })
      }
      return window.testFrames(11)
    },
    [x, z, yaw, pitch, dist],
  )
}
async function interact(page) {
  const inspect = (fn) => page.evaluate(fn)
  const press = (k) => page.keyboard.press(k)
  const g = () => inspect(() => ({ p: greenleaf.game.p, cam: greenleaf.game.cam, progress: greenleaf.game.progress }))
  await page.keyboard.down('w')
  await page.waitForFunction(() => greenleaf.game.p.z > 4.55)
  await page.keyboard.up('w')
  await press('Space')
  await page.waitForFunction(() => !greenleaf.game.p.grounded)
  await page.waitForFunction(() => greenleaf.game.p.grounded)
  assert.ok((await g()).p.z > 4.55)
  await page.mouse.move(630, 350)
  await page.mouse.down()
  await page.mouse.move(701, 370)
  await page.mouse.up()
  await page.mouse.wheel(0, -80)
  await page.waitForFunction(() => greenleaf.game.cam.dist < 8)
  assert.ok((await g()).cam.yaw < Math.PI)
  await pose(page, ['', 4.6, -4, 0, 0.25, 6])
  await press('e')
  assert.match(await page.locator('dialog[open]').innerText(), /Ranger Kai/)
  await press('Escape')
  await pose(page, ['', 0, -5, 0, 0.25, 6])
  await press('e')
  assert.match(await page.locator('dialog[open]').innerText(), /Portal Gate/)
  await press('Escape')
  for (const index of [12, 1, 0, 16]) {
    const t = await page.evaluate((i) => greenleaf.game.forest.crops[i], index)
    await pose(page, ['', t.x, t.z - 1, Math.PI, 0.27, 6])
    await press('e')
    assert.equal(await page.evaluate((i) => greenleaf.game.forest.crops[i].readyAt > greenleaf.game.time, index), true)
  }
  const before = await inspect(() => greenleaf.game.state.stats.foraged)
  assert.ok(before >= 4)
  const resources = () =>
    inspect(() => [greenleaf.scene.meshes.length, greenleaf.scene.materials.length, greenleaf.scene.textures.length])
  const initial = await resources()
  for (let pass = 0; pass < 2; pass++)
    for (let k = 0; k < 3; k++) {
      await press('g')
      await inspect(() => testFrames(8))
    }
  assert.deepEqual(await resources(), initial)
  assert.equal(await inspect(() => greenleaf.game.state.stats.foraged), before)
  assert.equal(await inspect(() => greenleaf.game.forest.crops[12].readyAt > greenleaf.game.time), true)
  await inspect(() => {
    const w = greenleaf.game.wild[1]
    Object.assign(w, { x: -11, z: 16, target: null, timer: 70 })
  })
  await pose(page, ['', -11, 14, Math.PI, 0.24, 7])
  await press('e')
  assert.match(await page.locator('dialog[open]').innerText(), /Barkhorn/)
  for (let i = 0; i < 6 && (await page.locator('dialog').isVisible()); i++)
    await page.locator('[data-act="F001"]').click()
  assert.equal(await inspect(() => greenleaf.game.active?.id), 'C002')
  await press('i')
  for (let i = 0; i < 5; i++) await page.locator('[data-act="feed"]').click()
  await press('Escape')
  await press('r')
  assert.equal(await inspect(() => greenleaf.game.riding), true)
  await inspect(() => testFrames(9))
  await page.screenshot({ path: dir + '/ride.png' })
  await press('q')
  assert.ok(await inspect(() => greenleaf.game.boost > 0))
  await press('r')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForFunction(() => document.querySelector('#game').width === 390)
  await press('h')
  assert.equal(await page.locator('dialog').isVisible(), true)
  await press('Escape')
  assert.equal(await inspect(() => localStorage.length), 0)
  await inspect(() => greenleaf.dispose())
  assert.equal(await inspect(() => greenleaf.scene.isDisposed), true)
  console.log('Interaction and resource checks passed', initial)
}

let baseline
try {
  console.log('Chromium', browser.version())
  for (const name of ['three', 'babylon']) {
    const babylon = name === 'babylon'
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
    page.setDefaultTimeout(7000)
    page.on('pageerror', (err) => {
      errors.push(err.message)
      if (errors.length < 4) console.error(err)
    })
    page.on('console', (msg) => {
      if (msg.type() === 'error' || /GL_INVALID|GL_OUT_OF_MEMORY|GL_FRAMEBUFFER/.test(msg.text())) {
        errors.push(msg.text())
        if (errors.length < 6) console.error(msg.text().slice(0, 500))
      }
    })
    let vendorBytes = 0
    await page.route('https://cdn.jsdelivr.net/npm/three@0.160.0/**', async (route) => {
      const path = new URL(route.request().url()).pathname.split('three@0.160.0/')[1]
      const body = await readFile(resolve('node_modules/three', path))
      vendorBytes += body.length
      return route.fulfill({ body, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } })
    })
    await page.addInitScript(monitor)
    await page.goto(url + (babylon ? '/babylon/index.html?compare' : '/index.html'))
    if (babylon) await page.locator('#loading').waitFor({ state: 'detached' })
    else {
      await page.locator('#btn-new').click()
      await page.waitForFunction(() => window.rancher?.running)
      await page.addStyleTag({ content: '#panel,#banner,#toasts{display:none!important}' })
    }
    await page.evaluate(() => testFrames(5))
    results[name + 'Load'] = await page.evaluate(() => {
      const files = performance.getEntriesByType('resource').filter((e) => e.name.endsWith('.js'))
      return {
        jsFiles: files.length,
        localScriptBytes: files
          .filter((f) => f.name.startsWith(location.origin))
          .reduce((a, e) => a + e.decodedBodySize, 0),
        firstDrawMs: Math.round(window.firstDraw),
        lastScriptMs: Math.round(Math.max(...files.map((f) => f.responseEnd))),
      }
    })
    results[name + 'Load'].vendorBytes = vendorBytes
    console.log(results[name + 'Load'])
    const shape = await page.evaluate(() => {
      const b = window.greenleaf,
        t = window.rancher
      const f = b ? b.game.forest : t.map
      const h = b ? b.height : f.heightAt,
        heights = []
      for (let i = -104; i <= 104; i += 4) for (let j = -104; j <= 104; j += 4) heights.push(h(i, j))
      return {
        heights,
        colliders: f.colliders,
        crops: (b ? f.crops : f.forage).map((n) => [n.item, (n.original || n.pos || n).x, (n.original || n.pos || n).z, n.qty]),
        spawn: b ? [b.game.p.x, b.game.p.z] : [t.map.spawn.x, t.map.spawn.z],
        capacity: b ? b.game.wild.length : t.wilds.length,
      }
    })
    if (babylon) {
      assert.deepEqual(shape, baseline)
      console.log('Map parity passed', shape.heights.length, shape.colliders.length, shape.crops.length, shape.capacity)
    } else baseline = shape
    await page.evaluate(() => {
      for (const w of window.greenleaf?.game.wild ?? rancher.wilds) {
        w.target = null
        w.timer = 200
      }
    })
    for (const view of views) {
      await pose(page, view)
      await page.screenshot({ path: dir + '/' + view[0] + '-' + (babylon ? 'after' : 'before') + '.png' })
    }
    await pose(page, views[0])
    if (!babylon) await page.keyboard.press('Escape')
    for (const preset of ['High', 'Medium', 'Low']) {
      if (preset !== 'High') await page.keyboard.press('g')
      if (!babylon) {
        await page.evaluate(() => window.testFrames(4))
        const wet = await page.evaluate(() =>
          rancher.scene.children.some((m) => m.isPoints && m.geometry.attributes.position.count === 1200),
        )
        assert.equal(wet, false, 'rain should be off')
      }
      await page.evaluate(() => {
        for (const w of window.greenleaf?.game.wild ?? rancher.wilds) {
          w.target = null
          w.timer = 200
        }
      })
      const result = await measure(page)
      console.log(name, preset, JSON.stringify(result))
      results[name + preset] = result
      if (preset === 'High' && !quick) {
        // Rotate once around spawn at the same angular increment on both clients.
        results[name + 'Orbit'] = await page.evaluate(async () => {
          const cam = window.greenleaf?.game.cam ?? rancher.cam
          const calls = [],
            triangles = [],
            intervals = []
          let prev = 0
          await new Promise((done) => {
            function step(t) {
              const { draws, tri } = window.take()
              if (prev) {
                intervals.push(t - prev)
                calls.push(draws)
                triangles.push(tri)
              }
              prev = t
              cam.yaw += Math.PI / 90
              if (intervals.length < 180) requestAnimationFrame(step)
              else done()
            }
            requestAnimationFrame(step)
          })
          cam.yaw = Math.PI
          const percentile = (a, k) => +a.sort((a, b) => a - b)[Math.floor(a.length * k)].toFixed(2)
          return {
            medianMs: percentile(intervals, 0.5),
            p95Ms: percentile(intervals, 0.95),
            medianDraws: percentile(calls, 0.5),
            medianTriangles: percentile(triangles, 0.5),
            fps: +(180000 / intervals.reduce((a, b) => a + b)).toFixed(1),
          }
        })
        console.log('High orbit', results[name + 'Orbit'])
      }
    }
    if (babylon) {
      await page.screenshot({ path: dir + '/low.png' })
      await page.keyboard.press('g')
      await page.evaluate(() => testFrames(16))
      await interact(page)
    }
    await page.close()
  }
  const gallery = await browser.newPage({ viewport: { width: 360, height: 760 } })
  await gallery.goto(url + '/docs/babylon/index.html')
  for (let i = 0; i < views.length; i++) {
    await gallery.waitForFunction(() =>
      [...document.images].every((image) => image.complete && image.naturalWidth === 1280),
    )
    assert.equal(await gallery.locator('#view').inputValue(), views[i][0])
    await gallery.locator('#next').click()
  }
  assert.equal(await gallery.evaluate(() => document.documentElement.scrollWidth), 360)
  await gallery.close()
  console.log('All five comparison pairs loaded at 360px')
  assert.deepEqual(errors.slice(0, 4), [])
  if (!quick)
    await writeFile(
      dir + '/measurements.json',
      JSON.stringify({ chromium: browser.version(), results }, null, 2) + '\n',
    )
} finally {
  await browser.close()
  server.close()
}
