import { touchControls, touchDevice } from './touch'
import { keepFullscreen } from './fullscreen'
import { landscapeGate } from '../../js/landscape.js'
import { Welcome } from './welcome'
import { orbit } from './camera'
import { Engine } from '@babylonjs/core/Engines/engine'
import { Scene } from '@babylonjs/core/scene'
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { SceneInstrumentation } from '@babylonjs/core/Instrumentation/sceneInstrumentation'
import { clamp, dist, height, kai, layout, rng } from './layout'
import { Lighting, type Quality } from './light'
import { terrain } from './terrain'
import { grove } from './grove'
import { meadow } from './meadow'
import { Cast } from './actors'
import {Signatures} from './signatures'
import { hearts } from './hearts'
import { wares } from './wares'
import { landmarks } from './landmarks'
import { Game, type Animal } from './play'
import { Hud } from './hud'
import { registry, resting } from './species'
import { StartScreen } from './startScreen'
import { titleScene } from './title'

import { connectCollection } from './collection'
// Only the lab bundle injects a panel implementation.
declare const __WILDLIFE_LAB__: boolean
declare const labPanel: typeof import('./lab').labPanel
type Mode = { lab: boolean; compare: boolean }
type Step = (stage?: string) => Promise<void>
const coats = registry.C001.looks.map((l) => l.value)
// Each is one awaited step below, so the title screen can draw between them.
const stages = 6 + coats.length

let mobile = touchDevice()
document.body.classList.toggle('touch', mobile)
// Some phones describe themselves as desktops. A finger on the title screen
// settles it, before the world and its HUD are built.
document.getElementById('play')?.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch') return
  mobile = true
  document.body.classList.add('touch')
})
keepFullscreen(() => mobile)
const startingQuality = (): Quality => (mobile ? 'Low' : innerWidth < 900 ? 'Medium' : 'High')
function fit(engine: Engine, quality: Quality, scale = 1) {
  const dpr = Math.min(
    devicePixelRatio,
    quality === 'High' ? 1.6 : quality === 'Medium' ? 1.16 : 1,
    Math.sqrt((quality === 'High' ? 3000000 : quality === 'Medium' ? 1800000 : 950000) / (innerWidth * innerHeight)),
  )
  engine.setHardwareScalingLevel(1 / (dpr * scale))
  engine.resize()
}

async function world(engine: Engine, canvas: HTMLCanvasElement, mode: Mode, step: Step) {
  const scene = new Scene(engine)
  scene.useRightHandedSystem = true
  const controller = new AbortController()
  try {
    return await build(engine, canvas, scene, controller, mode, step)
  } catch (error) {
    controller.abort()
    scene.dispose()
    throw error
  }
}

async function build(
  engine: Engine,
  canvas: HTMLCanvasElement,
  scene: Scene,
  controller: AbortController,
  { lab, compare }: Mode,
  step: Step,
) {
  const signal = controller.signal
  const counters = new SceneInstrumentation(scene)
  const f = layout(),
    game = new Game(f, {
      lab,
      resting: lab || compare ? [] : resting,
      random: lab || compare ? rng(4) : rng(crypto.getRandomValues(new Uint32Array(1))[0]),
      tasteRandom: lab || compare ? undefined : rng(crypto.getRandomValues(new Uint32Array(1))[0]),
      finding: (event) => window.dispatchEvent(new CustomEvent('greenleaf-forage', { detail: event })),
      discovery: (event) => window.dispatchEvent(new CustomEvent('greenleaf-discovery', { detail: event })),
    }),
    p = game.p,
    cam = game.cam
  if (!lab && !compare) {
    try {
      connectCollection(game, localStorage)
    } catch {
      game.storageStatus = 'Browser storage unavailable · session only'
    }
  }
  const camera = new FreeCamera('Trail camera', Vector3.Zero(), scene)
  camera.minZ = 0.075
  camera.maxZ = 300
  camera.fov = Math.PI / 3
  const light = new Lighting(scene)
  await step()
  const contacts = terrain(light, f)
  await step()
  const trees = grove(light, f)
  await step()
  const plants = meadow(light, f, contacts, game.plants)
  await step('Entering Greenleaf Forest...')
  const updateLandmarks = landmarks(light)
  const cast = new Cast(light, [])
  await step()
  for (const name of coats) {
    cast.dress(name)
    await step()
  }
  const player = cast.make('tamer'),
    guide = cast.make('ranger')
  guide.root.position.set(kai.x, height(kai.x, kai.z), kai.z)
  guide.root.rotation.y = -0.6
  const updateWares = wares(light)
  const updateHearts = hearts(light)
  await step()
  const signatures=new Signatures(scene)
  game.onAffection=(w,tamed)=>{
    if(!tamed && w.id==='C001')signatures.burst(w.identity.appearance,w,w.identity.scale,false)
  }
  const animals = new Map<Animal, ReturnType<Cast['make']>>()

  let quality = startingQuality()
  let scale = 1,
    frames = 0,
    sample = 0,
    automatic = mobile
  function resize() {
    cam.wide = clamp(innerWidth / innerHeight / 1.5, 0.3, 1)
    fit(engine, quality, scale)
  }
  function graphics(q: Quality) {
    quality = q
    light.quality(q)
    resize()
  }
  function cycle() {
    automatic = false
    scale = 1
    graphics(quality === 'High' ? 'Medium' : quality === 'Medium' ? 'Low' : 'High')
    game.toast('Graphics · ' + quality)
  }
  graphics(quality)
  addEventListener('resize', resize, { signal })
  const spot = new Vector3(),
    seen = new Vector3(),
    still = Matrix.Identity()
  // World position to CSS pixels, or null when behind the camera.
  function project(x: number, y: number, z: number) {
    const view = camera.viewport.toGlobal(innerWidth, innerHeight)
    Vector3.ProjectToRef(spot.set(x, y, z), still, scene.getTransformMatrix(), view, seen)
    return seen.z > 0 && seen.z < 1 ? { x: seen.x, y: seen.y } : null
  }
  const hud = new Hud(game, () => quality, cycle, signal, project)
  const welcome=new Welcome(game,hud,camera)
  game.onMoment = (m) => {
    hud.moment(m)
    if (m.kind === 'fed') updateHearts.burst(m.w, 2)
    if (m.kind === 'tamed' && m.record) {
      welcome.open(m.record,m.w)
      reset()
    }
  }
  if (typeof __WILDLIFE_LAB__ !== 'undefined' && __WILDLIFE_LAB__) {
    game.storageStatus = 'Development wildlife · no saving'
    hud.debug = new URLSearchParams(location.search).has('debug')
    labPanel(game, signal)
  }
  const keys = new Set<string>()
  let ready = false
  let jump = false,
    drag: number | null = null,
    lastX = 0,
    lastY = 0,
    travel = 0,
    pressed = 0
  let rotation: HTMLDialogElement | undefined
  function look(dx: number, dy: number) {
    cam.touched = game.time
    cam.yaw -= dx * 0.006
    cam.pitch = clamp(cam.pitch + dy * 0.005, -0.15, 1.3)
  }
  const allowed = () => ready && !document.hidden && !rotation?.open && !welcome.active && !hud.modal.open
  const pad = mobile
    ? touchControls(
        canvas,
        signal,
        allowed,
        look,
        () => {
          jump = true
        },
        () => game.soft,
      )
    : undefined
  function reset() {
    keys.clear()
    jump = false
    drag = null
    pad?.reset()
    frames = sample = 0
  }
  for (const event of ['blur', 'pagehide', 'pageshow', 'resize', 'orientationchange'])
    addEventListener(event, reset, { signal })
  document.addEventListener('visibilitychange', reset, { signal })
  window.visualViewport?.addEventListener('resize', resize, { signal })
  if (mobile) {
    for (const name of ['gesturestart', 'gesturechange'])
      document.addEventListener(name, (e) => e.preventDefault(), { signal, passive: false })
  }
  addEventListener(
    'keydown',
    (e) => {
      if (!ready || rotation?.open || welcome.active) return
      if (e.metaKey || e.altKey || e.ctrlKey) return
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
      if (e.repeat) return
      if (e.code === 'KeyG' && !hud.modal.open) cycle()
      else hud.key(e.code)
      if (hud.modal.open || welcome.active) {
        keys.clear()
        jump = false
        return
      }
      if (e.code === 'Space') jump = true
      keys.add(e.code)
    },
    { signal },
  )
  addEventListener('keyup', (e) => keys.delete(e.code), { signal })
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if(e.pointerType==='touch'||!allowed())return
      drag = e.pointerId
      lastX = e.clientX
      lastY = e.clientY
      travel = e.button ? Infinity : 0
      pressed = e.timeStamp
      canvas.setPointerCapture(drag)
    },
    { signal },
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerId !== drag) return
      travel += Math.abs(e.clientX - lastX) + Math.abs(e.clientY - lastY)
      look(e.clientX-lastX,e.clientY-lastY)
      lastX = e.clientX
      lastY = e.clientY
    },
    { signal },
  )
  // A quick, still click uses the held item. Anything longer moves the camera.
  canvas.addEventListener(
    'pointerup',
    (e) => {
      if (e.pointerId === drag && travel < 6 && e.timeStamp - pressed < 350 && !hud.modal.open) game.use()
    },
    { signal },
  )
  canvas.addEventListener(
    'lostpointercapture',
    (e) => {
      if(e.pointerId===drag)drag = null
    },
    { signal },
  )
  canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal })
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      cam.dist = clamp(cam.dist + Math.sign(e.deltaY) * 0.8, 4, 20)
    },
    { signal, passive: false },
  )

  function drawActors(dt: number) {
    const t = game.time + (welcome.active?welcome.elapsed:0)
    const star = game.celebration?.w
    const pose = star && welcome.active ? welcome.pose(star) : undefined
    player.palm.setEnabled(!welcome.active)
    player.root.position.set(p.x, p.y, p.z)
    player.root.rotation.y = pose?.player ?? p.heading
    player.pose(t, pose?0:p.speed, game.riding, !p.grounded)
    if (game.riding && game.partner) player.root.position.y += 1.42 * (game.partner.identity.scale - 1)
    player.carry(dt, t, pose?undefined:game.held?.hold.pose, p.speed)
    if (pose && star) {
      player.stroke(t,welcome.blend,star.id,undefined,star.identity.scale)
      player.crouch(welcome.blend,star.identity.scale)
    }
    else if (game.offered)
      player.stroke(0, game.offerBlend, game.offered.w.id, dist(game.offered.w, p) - (game.offered.w.id === 'C001' ? 0.24 : 0), game.offered.w.identity.scale)
    else if (game.petted) player.stroke(t, game.petBlend, game.petted.id, undefined, game.petted.identity.scale)
    if (dist(p, kai) < 10) guide.root.rotation.y = Math.atan2(p.x - kai.x, p.z - kai.z)
    guide.pose(t, 0)
    for (const [w, a] of animals)
      if (!game.wild.includes(w) && w !== game.partner && w !== star) {
        a.dispose()
        animals.delete(w)
      }
    const present = game.partner ? [...game.wild, game.partner] : game.wild
    for (const w of star && !present.includes(star) ? [...present, star] : present) {
      const visible = (!pose || w===star || dist(w,p)>14) && dist(w, p) < (quality === 'Low' ? 37 : 62)
      let actor = animals.get(w)
      if (!visible && !actor) continue
      if (!actor) {
        actor = cast.make(w.id, w.identity)
        actor.root.metadata = { instanceId: w.identity.instanceId }
        animals.set(w, actor)
      }
      actor.root.setEnabled(visible)
      if (!visible) continue
      const at = w===star && pose ? pose : w
      actor.root.position.set(at.x, at.y, at.z)
      actor.root.rotation.y = at.heading
      actor.pose(t + w.phase, pose?0:w.speed)
      const near = dist(w, p) < 12,
        yaw = Math.atan2(p.x - w.x, p.z - w.z) - w.heading
      const mood = w === star ? 'affectionate' : w.mind?.mood ?? (w === game.petted && game.petTime ? 'affectionate' : 'comfortable')
      actor.feel(
        dt,
        t + w.phase,
        mood,
        w!==star && near && mood !== 'calm' ? Math.atan2(Math.sin(yaw), Math.cos(yaw)) : 0,
        w.speed,
      )
      if(w===star && pose)signatures.welcome(w.identity.appearance,at,w.identity.scale,welcome.elapsed,welcome.intensity)
      if(w.id==='C001')signatures.follow(w,w.identity.appearance,at,w.identity.scale,w.speed,mood,dt,dist(w,p),actor.root.rotation.y)
      if (w === star && w !== game.petted)
        actor.delight(t, pose?welcome.intensity:clamp((game.time - game.celebration!.from) * 5) * clamp((game.celebration!.until - game.time) * 3))
      if (w === game.petted) actor.delight(t, game.petBlend * (w.mind ? 0.45 : 1))
    }
  }
  let hudDelay = 0
  // `present` is false while the title screen still owns the canvas.
  function frame(present = true) {
    if (document.hidden || rotation?.open) return
    const dt = clamp(engine.getDeltaTime() * 0.001, 0.001, 0.05)
    welcome.tick(dt)
    if (allowed()) {
      game.update(dt, keys, jump, pad?.motion)
      if (automatic) {
        sample += engine.getDeltaTime()
        if (++frames >= 90) {
          const ms = sample / frames
          const next = ms > 37 ? Math.max(0.72, scale - 0.1) : ms < 21 ? Math.min(1, scale + 0.05) : scale
          if (next !== scale) {
            scale = next
            resize()
          }
          frames = sample = 0
        }
      }
    } else reset()
    jump = false
    signatures.night = game.conditions.time === 'night'
    signatures.quality = quality
    drawActors(hud.modal.open ? 0 : dt)
    signatures.draw(hud.modal.open ? 0 : dt)
    updateWares(game, player.palm, mobile && quality === 'Low' ? 30 : 48)
    updateHearts.draw(game, hud.modal.open ? 0 : dt)
    const view = orbit(game, dt)
    const eye=new Vector3(view.x,view.y,view.z), aim=new Vector3(p.x,view.aim,p.z)
    welcome.view(eye,aim,dt)
    camera.position.copyFrom(eye)
    camera.setTarget(aim)
    trees(p.x, p.z, quality, mobile && quality === 'Low' ? 80 : 126)
    plants(game.time, p, quality)
    updateLandmarks(game.time)
    const glow=cast.coats.get('golden')
    glow?.setFloat('welcomeGlow',welcome.active && game.celebration?.w.identity.appearance==='golden'?welcome.intensity:0)
    light.update(game.time+(welcome.active?welcome.elapsed:0), camera.position, p, Number(game.conditions.time === 'night'))
    if (!present) return
    scene.render()
    if (ready) hud.moments.draw(game, hud.modal.open ? 0 : dt)
    if (!ready && scene.isReady()) {
      document.getElementById('loading')?.remove()
      document.getElementById('hud')!.hidden = false
      ready = true
    }
    hudDelay -= dt
    if (hudDelay <= 0) {
      hudDelay = 0.09
      hud.update()
      if (hud.stats)
        document.getElementById('stats')!.textContent =
          quality +
          ' · ' +
          engine.getFps().toFixed(0) +
          ' fps · ' +
          counters.drawCallsCounter.current +
          ' draws · ' +
          Math.round(scene.getActiveIndices() / 3000) +
          'k tris'
    }
  }
  function dispose() {
    controller.abort()
    engine.stopRenderLoop(loop)
    counters.dispose()
    scene.dispose()
    engine.dispose()
  }
  addEventListener(
    'pagehide',
    (e) => {
      if (!e.persisted) dispose()
    },
    { signal },
  )
  // Only the comparison runner needs direct access to poses and scene state.
  if (compare) {
    Object.assign(window, { greenleaf: { game, scene, engine, graphics, dispose, height } })
  }
  const loop = () => frame()
  // Share of the world whose shaders are compiled and bound to their meshes.
  function prepared() {
    frame(false)
    if (scene.isReady()) return 1
    const ready = scene.meshes.filter((m) => m.isReady(true)).length
    return Math.min(0.99, ready / scene.meshes.length)
  }
  function enter() {
    rotation = landscapeGate(reset, signal) as HTMLDialogElement
    engine.runRenderLoop(loop)
  }
  return { enter, prepared, dispose, opening: () => (cam.arm = 4.4) }
}

function explain(error: unknown) {
  console.error(error)
  return error instanceof Error && error.message.startsWith('WebGL')
    ? error.message
    : 'Something went wrong while loading. Press Play Game to try again.'
}

async function start() {
  const query = new URLSearchParams(location.search)
  const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)
  const lab = typeof __WILDLIFE_LAB__ !== 'undefined' && __WILDLIFE_LAB__
  const compare = loopback && query.has('compare')
  const direct = lab || (compare && !query.has('title')) // test builds skip the title
  const loading = document.getElementById('loading')!
  const screen = new StartScreen()
  if (direct) {
    screen.root.remove()
    loading.hidden = false
  }
  try {
    if (lab && !loopback) throw Error('Local development build only')
    const canvas = document.querySelector<HTMLCanvasElement>('#game')!
    if (!canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance', alpha: false }))
      throw new Error('WebGL 2 is required. Enable hardware acceleration and reload.')
    const engine = new Engine(canvas, true, { powerPreference: 'high-performance', alpha: false })
    const mode = { lab, compare }
    if (direct) {
      ;(await world(engine, canvas, mode, async () => {})).enter()
      return
    }

    // Landscape only, from the first screen. The world brings its own prompt.
    const waiting = new AbortController()
    const rotation = landscapeGate(() => {}, waiting.signal) as HTMLDialogElement
    const title = titleScene(engine)
    const resize = () => fit(engine, startingQuality())
    title.quality(mobile?'Low':'Medium') // its shadow map covers a small area, so 1024 is ample
    resize()
    addEventListener('resize', resize)
    while (!title.ready()) await screen.frame()
    const loop = () => {
      if (!document.hidden && !rotation.open) title.frame(clamp(engine.getDeltaTime() * 0.001, 0.001, 0.05))
    }
    engine.runRenderLoop(loop)
    await screen.frame()
    screen.open()
    await screen.pressed()

    const shaders = 8 // weight of shader compilation in the progress bar
    const images = screen.begin(stages + shaders)
    const game = await world(engine, canvas, mode, screen.step)
    let last = 0,
      moved = performance.now()
    while (last < 1) {
      const now = game.prepared()
      if (now > last) {
        screen.advance((now - last) * shaders)
        last = now
        moved = performance.now()
      } else if (performance.now() - moved > 60000 && !document.hidden) throw Error('Shaders did not finish compiling')
      await screen.frame()
    }
    await images
    await screen.cover()
    removeEventListener('resize', resize)
    engine.stopRenderLoop(loop)
    title.dispose()
    game.opening()
    waiting.abort()
    game.enter()
    for (let i = 0; i < 4; i++) await screen.frame()
    await screen.reveal()
  } catch (error) {
    if (direct) loading.textContent = error instanceof Error ? error.message : 'Unable to start WebGL 2'
    else screen.fail(explain(error))
    if (direct) console.error(error)
  }
}
void start()
