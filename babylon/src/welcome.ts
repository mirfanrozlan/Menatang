import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { accent, coat, portrait } from './encounter'
import { registry } from './species'
import { zones } from './wildlife'
import { clamp, height, tau } from './layout'
import type { Game, RecordData, Animal } from './play'
import type { Hud } from './hud'

const descriptions: Record<string, string> = {
  normal: 'Fresh green leaves frame its ears.',
  golden: 'Sunlight glints off its golden ears and tail.',
  albino: 'Its pale coat shimmers like mother-of-pearl.',
  shadow: 'Violet wisps curl around its dark coat.',
  blossom: 'Soft pink petals drift from its flower-like ears.',
  moonlight: 'Its silver-blue markings shine under the stars.',
}
const ranks: Record<string, string> = {
  Common: '#bddca3',
  Uncommon: '#83e49d',
  Rare: '#e897ff',
  Epic: '#c49cff',
  Legendary: '#ffc15e',
}
const ease = (t: number) => t * t * (3 - 2 * t)
const angle = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k

// Keep the real encounter location. Prefer the side of the pair with a clear
// sightline, testing the camera path against trees and rising ground.
function framing(g: Game, w: Animal) {
  const p = g.p,
    heading = Math.atan2(w.x - p.x, w.z - p.z)
  const gap = (w.id === 'C002' ? 2.38 : 1.86) * (0.55 + 0.45 * w.identity.scale)
  let best = -Infinity,
    chosen = heading
  const trees = [...g.forest.pines, ...g.forest.oaks]
  for (let i = 0; i < 16; i++) {
    const a = heading + (i * tau) / 16,
      s = Math.sin(a),
      c = Math.cos(a)
    const at = { x: p.x + s * gap, z: p.z + c * gap }
    let score = 3 * Math.cos(a - heading) - Math.abs(height(at.x, at.z) - p.y) * 4
    if (g.blocked(at, 0.55)) score -= 20
    for (let d = 1; d <= 5; d++) {
      const x = p.x + 0.86 * s - d * (0.94 * c + 0.34 * s),
        z = p.z + 0.86 * c + d * (0.94 * s - 0.34 * c)
      if (height(x, z) > p.y + 1) score -= 6
      for (const tree of trees) {
        const r = Math.hypot(tree.x - x, tree.z - z) / tree.s
        if (r < 2.6) score -= 3 - r
      }
    }
    if (score > best) {
      best = score
      chosen = a
    }
  }
  return { heading: chosen, gap }
}

export class Welcome {
  private dialog = document.querySelector<HTMLDialogElement>('#welcome')!
  private name = document.querySelector<HTMLInputElement>('#nickname')!
  private skip = document.getElementById('skip-welcome')!
  private record?: RecordData
  private heading = 0
  private gap = 0
  private startEye = Vector3.Zero()
  private startAim = Vector3.Zero()
  private returnFov = 0
  private returning = 0
  private duration = 0
  private reduced = false
  elapsed = 0
  get active() {
    return !!this.record
  }
  get blend() {
    return this.active ? ease(clamp(this.elapsed / 0.84)) : 0
  }
  get intensity() {
    return this.active ? clamp(this.elapsed * 3) * clamp((this.duration - this.elapsed) * 1.9) : 0
  }
  constructor(
    private g: Game,
    private hud: Hud,
    private camera: FreeCamera,
  ) {
    g.chooseCompanionOnJoin = true
    this.dialog.oncancel = (e) => {
      e.preventDefault()
      this.finishAnimation()
    }
    this.skip.onclick = () => this.finishAnimation()
    document.getElementById('roll-name')!.onclick = () => {
      const names = [
        'Clover',
        'Pippin',
        'Juniper',
        'Sunny',
        'Fern',
        'Pebble',
        'Mochi',
        'Maple',
        'Dewdrop',
        'Fig',
        'Bramble',
        'Poppy',
        'Willow',
        'Hazel',
        'Basil',
      ]
      const choices = names.filter((n) => n !== this.name.value)
      this.name.value = choices[Math.floor(Math.random() * choices.length)]
    }
    this.dialog.onclick = (e) => {
      const choice = (e.target as Element).closest<HTMLButtonElement>('[data-choice]')?.dataset.choice
      const rec = this.record
      if (!rec || !choice) return
      this.record = undefined
      this.g.celebration = undefined
      const nickname = this.name.value.trim().slice(0, 24)
      if (nickname) rec.nickname = nickname
      if (choice === 'set') g.select(rec)
      else if (nickname) g.collectionChanged()
      this.startEye.copyFrom(camera.position)
      this.startAim.copyFrom(camera.getTarget())
      this.returnFov = camera.fov
      this.returning = this.reduced ? 0 : 1
      if (this.reduced) camera.fov = Math.PI / 3
      this.dialog.close()
      if (choice === 'view') hud.show('KeyC', rec.uid)
    }
  }
  private finishAnimation() {
    this.elapsed = this.duration
    this.dialog.classList.add('finished')
    this.skip.hidden = true
    this.dialog.focus()
  }
  open(rec: RecordData, w: Animal) {
    this.record = rec
    this.returning = this.elapsed = 0
    const i = rec.identity,
      species = registry[rec.id]
    this.duration = i.appearanceRarity === 'Common' ? 1.75 : i.appearanceRarity === 'Rare' ? 3.4 : 4.2
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    this.startEye.copyFrom(this.camera.position)
    this.startAim.copyFrom(this.camera.getTarget())
    const pose = framing(this.g, w)
    this.heading = pose.heading
    this.gap = pose.gap
    const d = this.dialog
    d.classList.remove('finished')
    d.style.setProperty('--coat', accent(i))
    d.style.setProperty('--rank', ranks[i.appearanceRarity] ?? '#ffbfbc')
    d.querySelector('img')!.src = portrait(i)
    d.querySelector('img')!.alt = coat(i) + ' ' + species.name
    d.querySelector('h3')!.textContent = species.name
    const badges = d.querySelectorAll('.badges span')
    badges[0].textContent = coat(i) + ' Variant'
    badges[1].textContent = i.appearanceRarity
    const fields = d.querySelectorAll('dd')
    fields[0].textContent = i.size
    fields[1].textContent = i.personality[0].toUpperCase() + i.personality.slice(1)
    fields[2].textContent = i.traits.join(', ') || 'None'
    const zone = zones.find((z) => z.id === i.origin.zone)!
    const line = rec.id === 'C001' ? descriptions[i.appearance] : species.description + ' of Greenleaf Forest.'
    d.querySelector('p')!.textContent =
      line + ' First met at ' + zone.name + ' by ' + (i.origin.time === 'night' ? 'moonlight.' : 'daylight.')
    this.name.value = ''
    this.skip.hidden = false
    if (this.reduced) this.finishAnimation()
    if (this.hud.modal.open) this.hud.modal.close()
    d.showModal()
    d.focus({ preventScroll: true })
  }
  tick(dt: number) {
    if (!this.active) return
    this.elapsed += dt
    if (this.elapsed >= this.duration) this.skip.hidden = true
  }
  // These are render poses only. Never move a saved creature or the player.
  pose(w: Animal) {
    const k = this.blend,
      p = this.g.p,
      a = this.heading
    const x = p.x + Math.sin(a) * this.gap,
      z = p.z + Math.cos(a) * this.gap
    return {
      x: w.x + (x - w.x) * k,
      y: w.y + (height(x, z) - w.y) * k,
      z: w.z + (z - w.z) * k,
      heading: angle(w.heading, a + Math.PI + 0.45, k),
      player: angle(p.heading, a + 0.17, k),
    }
  }
  view(eye: Vector3, aim: Vector3, dt: number) {
    if (!this.active && !this.returning) return
    let k = this.blend
    const camera = this.camera
    if (this.active) {
      const p = this.g.p,
        a = this.heading,
        s = Math.sin(a),
        c = Math.cos(a)
      const aspect = innerWidth / innerHeight,
        compact = aspect <= 1.2
      const h = Math.max(2.13, (this.record!.id === 'C002' ? 3.15 : 2.13) * this.record!.identity.scale)
      const span = Math.max(h / (compact ? 0.33 : 0.465), (this.gap + 2.25) / (aspect * (compact ? 0.93 : 0.64)))
      const distance = span / (2 * Math.tan(0.39))
      const side = compact ? 0 : span * aspect * 0.166
      const lift = compact ? span * 0.226 : span * 0.009
      const dx = -c * 0.945 - s * 0.327,
        dz = s * 0.945 - c * 0.327
      aim.set(p.x + s * this.gap * 0.5 + dz * side, p.y + h * 0.46 - lift, p.z + c * this.gap * 0.5 - dx * side)
      eye.set(aim.x + dx * distance, p.y + 1.34 + distance * 0.052, aim.z + dz * distance)
      camera.fov = Math.PI / 3 + (0.78 - Math.PI / 3) * k
    } else {
      this.returning = clamp(this.returning - dt * 2.2)
      k = 1 - ease(this.returning)
      camera.fov = this.returnFov + (Math.PI / 3 - this.returnFov) * k
    }
    Vector3.LerpToRef(this.startEye, eye, k, eye)
    Vector3.LerpToRef(this.startAim, aim, k, aim)
  }
}
