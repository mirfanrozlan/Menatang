import { dist, clamp } from './layout'
import type { Game } from './play'
import type { Act } from './encounter'

export const touchDevice = () =>
  matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && matchMedia('(hover: none)').matches)

// Touch uses the same camera deltas and player update as keyboard/mouse.
// Keep each thumb bound to its original surface until its own pointer ends.
export function touchControls(
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
  enabled: () => boolean,
  look: (dx: number, dy: number) => void,
  jump: () => void,
  soft: () => boolean,
) {
  const stick = document.getElementById('stick')!
  const knob = stick.querySelector('i')!
  const sprint = document.getElementById('run')!
  const motion = { side: 0, front: 0, sprint: false }
  let move: number | undefined, camera: number | undefined
  let x = 0,
    y = 0,
    cx = 0,
    cy = 0,
    radius = 1
  function center() {
    move = undefined
    motion.side = motion.front = 0
    knob.style.transform = ''
    stick.classList.remove('moving')
  }
  function run(on: boolean) {
    if (motion.sprint === on) return
    motion.sprint = on
    sprint.setAttribute('aria-pressed', String(on))
  }
  function reset() {
    if (move !== undefined) center()
    camera = undefined
    run(false)
  }
  function steer(e: PointerEvent) {
    if (e.pointerId !== move) return
    const dx = e.clientX - cx,
      dy = e.clientY - cy,
      d = Math.hypot(dx, dy) || 1
    const strength = clamp((d / radius - 0.13) / 0.87)
    const offset = Math.min(radius, d) / d
    motion.side = (strength * dx) / d
    motion.front = (-strength * dy) / d
    knob.style.transform = 'translate(' + dx * offset + 'px,' + dy * offset + 'px)'
    stick.classList.toggle('moving', strength > 0)
  }
  stick.addEventListener(
    'pointerdown',
    (e) => {
      if (move !== undefined || !enabled()) return
      const bounds = stick.getBoundingClientRect()
      cx = bounds.left + bounds.width / 2
      cy = bounds.top + bounds.height / 2
      radius = bounds.width * 0.34
      move = e.pointerId
      stick.setPointerCapture(move)
      steer(e)
    },
    { signal },
  )
  stick.addEventListener('pointermove', steer, { signal })
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType !== 'touch' || !enabled() || camera !== undefined || e.clientX < innerWidth * 0.42) return
      camera = e.pointerId
      x = e.clientX
      y = e.clientY
      canvas.setPointerCapture(camera)
    },
    { signal },
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerId !== camera || !enabled()) return
      look(e.clientX - x, e.clientY - y)
      x = e.clientX
      y = e.clientY
    },
    { signal },
  )
  const end = (e: PointerEvent) => {
    if (e.pointerId === move) center()
    if (e.pointerId === camera) camera = undefined
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    document.addEventListener(type, end, { signal })
  // Only the primary touch gets a compatibility click. Use pointerdown
  // on the two movement buttons so they work while the joystick is held.
  const press = (el: HTMLElement, fn: () => void) => {
    el.addEventListener(
      'pointerdown',
      (e) => {
        if (enabled() && !e.button) fn()
      },
      { signal },
    )
    el.addEventListener(
      'click',
      (e) => {
        if (enabled() && !e.detail) fn()
      },
      { signal },
    )
  }
  const quiet = document.getElementById('quiet')!
  quiet.addEventListener('click', () => run(false), { signal })
  press(sprint, () => {
    if (soft() && !quiet.hidden) quiet.click()
    run(!motion.sprint)
  })
  press(document.getElementById('jump')!, jump)
  const hud = document.getElementById('hud')!
  hud.addEventListener(
    'pointerup',
    (e) => {
      if (e.pointerType !== 'touch' || e.isPrimary || !enabled()) return
      const button = (e.target as Element).closest('button')
      if (
        button &&
        button !== sprint &&
        button.id !== 'jump' &&
        button.contains(document.elementFromPoint(e.clientX, e.clientY))
      )
        button.click()
    },
    { signal },
  )
  hud.addEventListener('contextmenu', (e) => e.preventDefault(), { signal })
  return { motion, reset }
}

// Extend the existing encounter bar for actions otherwise mapped only to keys.
export function touchActions(g: Game, list: Act[]) {
  if (g.celebration) return []
  if (g.petTime || g.offered) return [{ code: 'Escape', label: 'Cancel', icon: 'a-empty', key: '' }]
  const add = (code: string, label: string, icon: string, main = false) =>
    list.push({ code, label, icon, key: '', main })
  if (g.riding) {
    add('KeyR', 'Dismount', 'a-down')
    if (!g.cooldown) add('KeyQ', 'Forest sprint', 'i-bolt')
    return list
  }
  const h = g.held,
    p = g.partner,
    w = g.focus
  if (!w) {
    const near = g.interact()
    if (near) add('KeyE', near.label, 'a-reach', true)
  }
  // Toggle the selected hotbar slot to stow it. Keep the action row compact.
  list = list.filter((a) => a.code !== 'KeyX' && a.code !== 'KeyZ' && a.code !== 'KeyT')
  if (p && g.canMount()) add('KeyR', 'Ride', 'paw')
  if (p && g.p.grounded && dist(g.p, p) <= 7 && (!w || dist(w, g.p) >= 3.2)) {
    if (!h) add('KeyF', 'Pet partner', 'a-pet')
    if (h?.use === 'groom') add('Use', 'Brush', 'brush')
  }
  if (h?.food && g.placement()) add('KeyT', 'Set down', 'a-down')
  if (h?.food && p && dist(p, g.p) < 5 && !g.nearbyDiner()) add('Use', 'Feed partner', h.icon)
  if (h?.use === 'light') add('Use', g.lit ? 'Snuff' : 'Light', h.icon)
  if (h?.use === 'drink' && !g.wait(h.id) && g.p.stamina <= 95) add('Use', 'Drink', h.icon)
  return list
}
