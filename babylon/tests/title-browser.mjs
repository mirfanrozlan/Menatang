// Welcome screen to gameplay, including failures. Run after npm run build.
// CAPTURE_DIR=<folder> also saves screenshots and, with Playwright's ffmpeg, a video.
import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile, mkdir } from 'node:fs/promises'
import { once } from 'node:events'

const out = process.env.CAPTURE_DIR
if (out) await mkdir(out, { recursive: true })
// Serve from a subfolder, as GitHub Pages does.
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png' }
const server = createServer(async (req, res) => {
  let path = new URL(req.url, 'http://localhost').pathname
  if (path === '/favicon.ico') return res.writeHead(204).end()
  if (path.endsWith('/')) path += 'index.html'
  try {
    if (!/^\/Menatang\/(?:index\.html|babylon\/(?:index\.html|style\.css|dist\/game\.js|manifest\.webmanifest|(?:portraits|food|icons)\/\w+\.png))$/.test(path)) throw Error()
    const body = await readFile('..' + path.replace('/Menatang', ''))
    res.writeHead(200, { 'Content-Type': types[path.split('.').pop()] }).end(body)
  } catch {
    res.writeHead(404).end()
  }
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const url = `http://127.0.0.1:${server.address().port}/Menatang/`
const browser = process.argv.includes('--webkit') ? await webkit.launch() : await chromium.launch({
  channel: process.platform === 'win32' && !process.env.CHROMIUM_PATH ? 'chrome' : undefined,
  executablePath: process.env.CHROMIUM_PATH,
})
const size = { width: 1280, height: 720 }
async function open(options = {}, prepare) {
  const context = await browser.newContext({ viewport: size, ...options })
  const page = await context.newPage(),
    errors = []
  page.setDefaultTimeout(20000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' || /GL_INVALID|GL_OUT_OF_MEMORY/.test(m.text())) errors.push(m.text().slice(0, 300))
  })
  await prepare?.(page)
  await page.goto(url, { waitUntil: 'commit' }) // some tests hold back files the page itself lists
  return { context, page, errors }
}
const shot = (page, name) => (out ? page.screenshot({ path: `${out}/${name}.png` }) : undefined)
const play = (page) => page.locator('#play:enabled')
// Different pixels between two moments mean the 3D scene is moving.
const moving = async (page) => {
  const a = await page.screenshot({ clip: { x: 0, y: 380, width: 380, height: 330 } })
  await page.waitForTimeout(400)
  return !a.equals(await page.screenshot({ clip: { x: 0, y: 380, width: 380, height: 330 } }))
}

async function checkTitle() {
  {
    // The full journey.
    const { context, page, errors } = await open(out ? { recordVideo: { dir: out, size } } : {})
    await play(page).waitFor()
    assert.equal(await page.title(), 'Menatang')
    assert.ok(page.url().endsWith('/Menatang/babylon/'))
    assert.equal(await page.locator('#start button:visible').count(), 1, 'Play Game is the only button')
    assert.equal(await page.locator('#hud').isVisible(), false)
    assert.ok(await moving(page))
    await page.waitForTimeout(out ? 6000 : 300)
    await shot(page, 'welcome')
    await page.evaluate(() => {
      const bar = document.getElementById('journey')
      window.seen = []
      window.words = new Set()
      new MutationObserver(() => {
        window.seen.push(+bar.getAttribute('aria-valuenow'))
        window.words.add(document.getElementById('journey-label').textContent)
      }).observe(bar, { attributes: true, childList: true, subtree: true, characterData: true })
    })
    await play(page).click()
    assert.equal(await page.evaluate(() => !!document.fullscreenElement), false, 'desktops stay in the window')
    await page.waitForFunction(() => +document.getElementById('journey').getAttribute('aria-valuenow') >= 40)
    await shot(page, 'loading')
    await page.locator('#start').waitFor({ state: 'detached' })
    const { seen, words } = await page.evaluate(() => ({ seen: window.seen, words: [...window.words] }))
    assert.deepEqual(seen, [...seen].sort((a, b) => a - b), 'progress never goes back')
    assert.equal(seen.at(-1), 100)
    assert.ok(new Set(seen).size > 8, 'progress moves in many steps')
    assert.deepEqual(words.filter(Boolean), ['Preparing your adventure...', 'Entering Greenleaf Forest...'])
    assert.equal(await page.locator('#hud').isVisible(), true)
    await page.keyboard.down('w')
    await page.waitForTimeout(out ? 2500 : 500)
    await page.keyboard.up('w')
    await page.keyboard.press('i')
    assert.equal(await page.locator('dialog[open]').count(), 1, 'the game takes input')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
    await shot(page, 'gameplay')
    assert.deepEqual(errors, [])
    await context.close()
    console.log('Welcome to gameplay passed', seen.join(' '))
  }
  {
    // Progress waits for real files: hold one picture back and it cannot finish.
    let release
    const held = new Promise((r) => (release = r))
    const { context, page, errors } = await open({}, (p) =>
      p.route('**/food/spirit.png', async (r) => {
        await held
        await r.continue()
      }),
    )
    await play(page).click()
    await page.waitForFunction(() => +document.getElementById('journey').getAttribute('aria-valuenow') >= 95)
    await page.waitForTimeout(1200)
    assert.ok(+(await page.locator('#journey').getAttribute('aria-valuenow')) < 100)
    assert.ok(await moving(page), 'the scene keeps moving while loading')
    release()
    await page.locator('#start').waitFor({ state: 'detached' })
    assert.deepEqual(errors, [])
    await context.close()
    console.log('Progress follows real loading')
  }
  {
    // A missing picture is not worth stopping for.
    const { context, page } = await open({}, (p) => p.route('**/portraits/C003.png', (r) => r.abort()))
    await play(page).click()
    await page.locator('#start').waitFor({ state: 'detached' })
    assert.equal(await page.locator('#hud').isVisible(), true)
    await context.close()
    console.log('Missing picture tolerated')
  }
  {
    // A failed build returns to a working button.
    const { context, page } = await open({}, (p) =>
      p.addInitScript(() => {
        if (sessionStorage.failed) return
        const real = HTMLCanvasElement.prototype.getContext
        HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
          if (kind === '2d' && window.breakWorld) {
            sessionStorage.failed = 1
            throw Error('Simulated failure')
          }
          return real.call(this, kind, ...rest)
        }
      }),
    )
    await play(page).waitFor()
    await page.evaluate(() => (window.breakWorld = true))
    await play(page).click()
    await page.locator('#start-note', { hasText: 'try again' }).waitFor()
    await play(page).waitFor()
    assert.ok(await moving(page), 'the title survives the failure')
    await shot(page, 'failure')
    await play(page).click()
    await page.locator('#start.booting').waitFor({ state: 'attached' }).catch(() => {})
    await page.locator('#start:not(.booting)').waitFor()
    await play(page).click()
    await page.locator('#start').waitFor({ state: 'detached' })
    await context.close()
    console.log('Build failure and retry passed')
  }
  {
    // The game script or WebGL may be unavailable.
    const a = await open({}, (p) => p.route('**/dist/game.js*', (r) => r.abort()))
    await a.page.locator('#start-note', { hasText: 'could not be downloaded' }).waitFor()
    await a.context.close()
    const b = await open({}, (p) =>
      p.addInitScript(() => {
        HTMLCanvasElement.prototype.getContext = () => null
      }),
    )
    await b.page.locator('#start-note', { hasText: 'WebGL 2 is required' }).waitFor()
    await b.context.close()
    console.log('Script and WebGL failures explained')
  }
  // Layout: everything on screen, and the logo clear of the button.
  await Promise.all(
    [[1920, 1080], [1024, 768], [844, 390], [390, 844], [320, 568]].map(async ([width, height]) => {
      const { context, page, errors } = await open({ viewport: { width, height } })
      await play(page).waitFor()
      const [logo, button] = await Promise.all([page.locator('#start .logo').boundingBox(), page.locator('#play').boundingBox()])
      for (const b of [logo, button])
        assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= width && b.y + b.height <= height, `${width}x${height}`)
      assert.ok(logo.y + logo.height <= button.y + 8, `overlap at ${width}x${height}`)
      assert.ok(Math.abs(button.x + button.width / 2 - width / 2) < 2)
      assert.ok(button.height >= 30)
      await page.waitForTimeout(500)
      await shot(page, `welcome-${width}x${height}`)
      assert.deepEqual(errors, [])
      await context.close()
    }),
  )
  console.log('Layouts passed')
  {
    // A phone that reports itself as a desktop still gets the touch buttons.
    const { context, page, errors } = await open({ viewport: { width: 844, height: 390 }, hasTouch: true }, (p) =>
      p.addInitScript(() => {
        const real = window.matchMedia.bind(window)
        window.matchMedia = (q) => real(/coarse|hover/.test(q) ? 'not all' : q)
      }),
    )
    await play(page).waitFor()
    assert.equal(await page.evaluate(() => document.body.classList.contains('touch')), false)
    await play(page).tap()
    await page.locator('#start').waitFor({ state: 'detached' })
    for (const id of ['stick', 'run', 'jump']) assert.ok(await page.locator('#' + id).isVisible(), id)
    assert.deepEqual(errors, [])
    await context.close()
    console.log('Undetected phone passed')
  }
  {
    // Landscape only: phones held upright get the rotate prompt on every screen.
    const { context, page, errors } = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
    const prompt = page.locator('#rotate-phone[open]')
    const upright = { width: 390, height: 844 },
      sideways = { width: 844, height: 390 }
    await prompt.waitFor()
    await shot(page, 'rotate')
    await page.setViewportSize(sideways)
    await prompt.waitFor({ state: 'detached' })
    await page.evaluate(() => {
      window.locked = []
      screen.orientation.lock = async (to) => void window.locked.push(to)
    })
    await play(page).tap()
    await page.waitForFunction(() => window.locked.includes('landscape'))
    assert.ok(await page.evaluate(() => !!document.fullscreenElement), 'Play Game goes full screen on phones')
    await page.setViewportSize(upright) // turned back while loading
    await prompt.waitFor()
    await page.locator('#start').waitFor({ state: 'detached' })
    assert.equal(await prompt.count(), 1)
    await page.setViewportSize(sideways)
    await prompt.waitFor({ state: 'detached' })
    await page.locator('#hud').waitFor()
    assert.equal(await page.locator('#rotate-phone').count(), 1)
    await shot(page, 'phone-gameplay')
    assert.deepEqual(errors, [])
    await context.close()
    console.log('Phone rotation passed')
  }
}
try {
  if (process.argv.includes('--mobile')) {
    const { checkMobile } = await import('./mobile-browser.mjs')
    await checkMobile(browser, url, out)
  } else await checkTitle()
} finally {
  await browser.close()
  server.close()
}
