import { CREATURES } from '../../js/data.js'
import { accent, actions, coat, learned, liking, moods, odds, portrait, response, stage, stages, tip, type Act } from './encounter'
import { itemOf } from './items'
import { posture } from './notes'
import { local, type Animal, type Game, type Moment } from './play'
import type { Identity } from './species'

const use = (icon: string) => '<svg aria-hidden="true"><use href="#' + icon + '" /></svg>'
const cased = (s: string) => s[0].toUpperCase() + s.slice(1)
const meter = (id: string, label: string, icon: string) =>
  '<div class="meter ' + id + '" role="meter" aria-label="' + label + '" aria-valuemin="0" aria-valuemax="100">' +
  use(icon) + '<span>' + label + '</span><i><b></b></i></div>'

const about = (i: Identity) =>
  i.speciesRarity + ' species · ' + i.appearanceRarity + ' coat · ' + i.size + ' size' + (i.traits.length ? ' · ' + i.traits.join(', ') : '')

// The compact panel about one creature, and the actions it allows. Elements
// persist and only values change, so CSS can animate everything.
export class Card {
  private root: HTMLElement
  private bar: HTMLElement
  private hint: HTMLElement
  private banner: HTMLElement
  private shown?: Animal
  private buttons = new Map<string, HTMLButtonElement>()
  private bannerUntil = 0
  private cache = new Map<string, string>()
  constructor() {
    const get = (id: string) => document.getElementById(id)!
    this.root = get('creature')
    this.bar = get('actions')
    this.hint = get('tip')
    this.banner = get('joined')
    this.root.innerHTML =
      '<header class="who"><span class="face"><img alt="" width="64" height="64" /></span><span class="id"><strong></strong><small></small>' +
      '<em class="mood">' + use('m-calm') + '<span></span></em></span>' +
      '<button class="look" data-key="KeyV" aria-label="Details" title="Details"><kbd>V</kbd></button></header>' +
      '<ol class="steps">' + stages.map((s) => '<li><i></i>' + s + '</li>').join('') + '</ol>' +
      '<div class="trust" role="meter" aria-label="Trust" aria-valuemin="0" aria-valuemax="100">' + use('i-heart') +
      '<span>Trust</span><output></output><i><b></b><u></u></i></div>' +
      '<div class="meters">' + meter('safety', 'Safety', 'i-shield') + meter('stress', 'Stress', 'i-bolt') +
      meter('hunger', 'Hunger', 'i-bowl') + '</div>' +
      '<div class="fold chance"><div><span class="ring"><b></b></span><span>Taming chance<small></small></span></div></div>' +
      '<div class="foods"><span>Tastes</span><div></div></div>' +
      '<div class="fold held"><div></div></div><div class="fold more"><div></div></div>'
  }
  private q<T extends HTMLElement = HTMLElement>(s: string) {
    return this.root.querySelector<T>(s)!
  }
  private set(key: string, value: string, apply: (v: string) => void) {
    if (this.cache.get(key) === value) return
    this.cache.set(key, value)
    apply(value)
  }
  private level(name: string, value: number) {
    const v = String(Math.round(value))
    this.set(name, v, () => {
      const node = this.q('.' + name)
      node.setAttribute('aria-valuenow', v)
      node.querySelector<HTMLElement>('b')!.style.transform = 'scaleX(' + Number(v) / 100 + ')'
    })
  }
  private fold(name: string, html: string) {
    this.q('.fold.' + name).classList.toggle('open', !!html)
    // Keep the old words while the row folds away.
    if (html) this.set(name, html, () => (this.q('.fold.' + name + ' > div').innerHTML = html))
  }
  update(g: Game, open: boolean, details: boolean) {
    const joined = g.time < this.bannerUntil && !open
    this.banner.classList.toggle('on', joined)
    const quiet = open || g.riding || joined
    const w = quiet ? undefined : g.focus
    this.root.classList.toggle('on', !!w?.mind)
    this.act(quiet ? [] : actions(g))
    const line = w?.mind ? tip(g, w) : ''
    this.hint.classList.toggle('on', !!line)
    if (line && this.hint.textContent !== line) this.hint.textContent = line
    if (w?.mind) this.fill(g, w, details)
  }
  private fill(g: Game, w: Animal, details: boolean) {
    const m = w.mind!,
      i = w.identity,
      trust = m.trust(local),
      need = m.nature.tame.trust
    if (this.shown !== w) {
      // A different creature: replace the content at once, then fade it in.
      this.shown = w
      this.root.style.setProperty('--coat', accent(i))
      this.q<HTMLImageElement>('.face img').src = portrait(i)
      this.q('.id strong').textContent = CREATURES[w.id].name
      this.q('.id small').textContent = (w.id === 'C001' ? coat(i) : CREATURES[w.id].species) + ' · ' + cased(i.personality)
      this.q('.trust u').style.left = need + '%'
      this.root.getAnimations().forEach((a) => a instanceof CSSAnimation && a.cancel())
      this.root.classList.remove('swap')
      void this.root.offsetWidth
      this.root.classList.add('swap')
    }
    this.set('mood', m.mood, () => {
      const { label, icon, tone } = moods[m.mood],
        node = this.q('.mood')
      node.dataset.tone = tone
      node.querySelector('use')!.setAttribute('href', '#' + icon)
      node.querySelector('span')!.textContent = label
    })
    this.set('stage', String(stage(m)), (at) =>
      this.root.querySelectorAll('.steps li').forEach((li, k) => {
        li.className = k < Number(at) ? 'done' : k === Number(at) ? 'now' : ''
        if (k === Number(at)) li.setAttribute('aria-current', 'step')
        else li.removeAttribute('aria-current')
      }),
    )
    this.level('trust', trust)
    this.set('trustText', Math.floor(trust) + ' / ' + need, (v) => (this.q('.trust output').textContent = v))
    this.level('safety', m.safety)
    this.level('stress', m.stress)
    this.level('hunger', m.hunger)
    const chance = odds(g, m),
      row = this.q('.chance')
    row.classList.toggle('open', !!chance)
    if (chance)
      this.set('chance', chance.percent + '|' + chance.wait, () => {
        row.classList.toggle('wait', chance.wait > 0)
        this.q('.ring').style.setProperty('--p', String(chance.percent))
        this.q('.ring b').textContent = chance.percent + '%'
        this.q('.chance small').textContent = chance.wait ? 'Ready in ' + chance.wait + ' s' : 'If you try now'
      })
    const known = [...(learned(g, w) ?? [])]
    this.set(
      'foods',
      known
        .map(([id, p]) => {
          const name = itemOf(id)?.name ?? id
          return '<span class="taste" data-tone="' + liking[p].tone + '" title="' + name + ' · ' + liking[p].label + '" role="img" aria-label="' +
            name + ': ' + liking[p].label + '">' + use(itemOf(id)?.icon ?? 'berry') + '</span>'
        })
        .join('') || '<small>None discovered</small>',
      (v) => (this.q('.foods > div').innerHTML = v),
    )
    const seen = response(g, w)
    this.fold('held', seen ? use(seen.icon) + '<span>' + seen.name + '<small data-tone="' + seen.tone + '">' + seen.text + '</small></span>' : '')
    this.fold('more', details ? '<p>' + posture(m) + '</p><p>' + about(i) + '</p>' : '')
    this.q('.look').setAttribute('aria-pressed', String(details))
  }
  private act(list: Act[]) {
    this.bar.classList.toggle('on', list.length > 0)
    const wanted = new Set(list.map((a) => a.code))
    // While the bar fades out, leave its buttons in place but unusable.
    this.bar.inert = !list.length
    if (!list.length) return
    for (const [code, node] of this.buttons)
      if (!wanted.has(code)) {
        node.remove()
        this.buttons.delete(code)
      }
    list.forEach((a, k) => {
      let node = this.buttons.get(a.code)
      if (!node) {
        node = document.createElement('button')
        node.dataset.key = a.code
        this.buttons.set(a.code, node)
      }
      if (this.bar.children[k] !== node) this.bar.insertBefore(node, this.bar.children[k] ?? null)
      const look = a.icon + '|' + a.label
      if (node.dataset.look !== look) {
        node.dataset.look = look
        node.innerHTML = use(a.icon) + '<span>' + a.label + '</span><kbd>' + a.key + '</kbd>'
      }
      node.classList.toggle('main', !!a.main)
      if (a.on === undefined) node.removeAttribute('aria-pressed')
      else node.setAttribute('aria-pressed', String(a.on))
    })
  }
  // Ownership confirmation after a successful taming.
  welcome(g: Game, moment: Moment) {
    const i = moment.w.identity
    this.bannerUntil = g.time + 4.6
    this.banner.style.setProperty('--coat', accent(i))
    this.banner.innerHTML =
      '<span class="face"><img alt="" width="84" height="84" src="' + portrait(i) + '" /></span><span><em>A new friend</em><strong>' +
      (moment.w.id === 'C001' ? coat(i) + ' ' : '') + CREATURES[moment.w.id].name + '</strong><small>' + i.size + ' size · ' + cased(i.personality) +
      '</small><b>' + use('a-heart') + (g.active === moment.record ? 'Now your partner' : 'Safe in your Creatures · C') + '</b></span>'
  }
}
