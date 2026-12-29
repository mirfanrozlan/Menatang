import { brief, liking, learned, moods, type Tone } from './encounter'
import { itemOf } from './items'
import { dist } from './layout'
import type { Animal, Game, Moment } from './play'
import type { Mood } from './temperament'

type Project = (x: number, y: number, z: number) => { x: number; y: number } | null
const crest = { C001: 1.75, C002: 2.6, C003: 1.2 }
const life = 1.7
const step = 0.7 // seconds between two floaters

// Short notes above a creature's head, each caused by something that happened.
// A fixed handful of elements is reused.
export class Moments {
  private pool: { node: HTMLElement; w?: Animal; left: number }[]
  private queue: { w: Animal; html: string; tone: Tone }[] = []
  private delay = 0
  private last?: { w: Animal; mood: Mood }
  private quiet = 0
  constructor(
    root: HTMLElement,
    private project: Project,
  ) {
    this.pool = Array.from({ length: 4 }, () => {
      const node = document.createElement('div')
      node.className = 'floater'
      node.hidden = true
      root.append(node)
      return { node, left: 0 }
    })
  }
  private say(w: Animal, icon: string, text: string, tone: Tone, crossed = false) {
    if (this.queue.length > 2) this.queue.shift()
    const svg = '<svg aria-hidden="true"><use href="#' + icon + '" /></svg>'
    this.queue.push({ w, tone, html: '<span class="' + (crossed ? 'crossed' : '') + '">' + svg + '</span>' + text })
  }
  // `tone` colours the message at the top of the screen to match.
  add(g: Game, m: Moment): Tone {
    this.quiet = 1.2
    const gain = m.trust ?? 0,
      trust = gain > 0.05 ? '+' + (gain < 10 ? Number(gain.toFixed(1)) : Math.round(gain)) + ' trust' : '',
      icon = itemOf(m.food ?? '')?.icon ?? 'berry'
    if (m.kind === 'fed') {
      const p = learned(g, m.w)?.get(m.food!)
      this.say(m.w, icon, p ? liking[p].label : 'Yum', 'good')
      if (trust) this.say(m.w, 'i-heart', trust, 'good')
      return 'good'
    }
    if (m.kind === 'petted') {
      this.say(m.w, 'i-heart', trust || 'Content', 'warm')
      return 'warm'
    }
    if (m.kind === 'refused') {
      const scared = m.why === 'frightened' || m.why === 'panicked'
      this.say(m.w, scared ? 'm-fear' : icon, m.why ? brief[m.why] : 'Not this time', scared ? 'bad' : 'warn', !scared)
      return scared ? 'bad' : 'warn'
    }
    if (m.kind === 'declined') {
      const scared = m.why === 'frightened' || m.why === 'panicked'
      this.say(m.w, scared ? 'm-fear' : 'm-wary', brief[m.why!], scared ? 'bad' : 'warn')
      return scared ? 'bad' : 'warn'
    }
    if (m.kind === 'failed') {
      this.say(m.w, 'i-broken', 'Not ready yet', 'warn')
      return 'warn'
    }
    this.queue.length = 0
    return 'warm'
  }
  // Notice real changes of feeling in the creature the player is with.
  private feelings(g: Game) {
    const w = g.focus,
      mood = w?.mind?.mood
    if (!w || !mood || g.riding || dist(w, g.p) > 9) return void (this.last = undefined)
    const before = this.last?.w === w ? this.last.mood : undefined
    this.last = { w, mood }
    if (!before || before === mood) return
    const { label, icon, tone } = moods[mood]
    if (w.mind!.afraid) {
      if (moods[before].tone !== 'bad') this.say(w, icon, label + '!', 'bad')
    } else if (!this.quiet && (mood === 'curious' || mood === 'comfortable' || mood === 'affectionate' || mood === 'cautious'))
      this.say(w, icon, label, tone)
  }
  draw(g: Game, dt: number) {
    this.quiet = Math.max(0, this.quiet - dt)
    if (dt) this.feelings(g)
    this.delay -= dt
    if (this.queue.length && this.delay <= 0) {
      const slot = this.pool.find((f) => f.left <= 0)
      if (slot) {
        const { w, html, tone } = this.queue.shift()!
        slot.w = w
        slot.left = life
        slot.node.innerHTML = '<div>' + html + '</div>'
        slot.node.dataset.tone = tone
        slot.node.hidden = false
        this.delay = step
      }
    }
    for (const f of this.pool) {
      if (f.left <= 0) continue
      f.left -= dt
      const w = f.w!,
        at = f.left > 0 ? this.project(w.x, w.y + crest[w.id] * w.identity.scale, w.z) : null
      f.node.hidden = !at
      if (at) f.node.style.transform = 'translate(' + at.x.toFixed(1) + 'px,' + at.y.toFixed(1) + 'px)'
    }
  }
}
