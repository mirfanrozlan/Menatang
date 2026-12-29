import { CREATURES } from '../../js/data.js'
import { effects, type Preference } from './diet'
import { itemOf } from './items'
import { dist } from './layout'
import type { Mind, Why } from './mind'
import { local, type Animal, type Game } from './play'
import { registry, type Identity } from './species'
import type { Mood } from './temperament'

// What the taming interface may say about the nearest wild creature. Pure
// rules over real game state: no drawing, and nothing the player has not learned.
export const stages = ['Approach', 'Befriend', 'Build trust', 'Tame'] as const
export type Tone = 'good' | 'warm' | 'warn' | 'bad' | 'plain'
export const moods: Record<Mood, { label: string; icon: string; tone: Tone }> = {
  calm: { label: 'Calm', icon: 'm-calm', tone: 'plain' },
  alert: { label: 'Alert', icon: 'm-alert', tone: 'warn' },
  cautious: { label: 'Wary', icon: 'm-wary', tone: 'warn' },
  curious: { label: 'Curious', icon: 'm-curious', tone: 'good' },
  comfortable: { label: 'At ease', icon: 'm-ease', tone: 'good' },
  affectionate: { label: 'Affectionate', icon: 'm-love', tone: 'warm' },
  frightened: { label: 'Frightened', icon: 'm-fear', tone: 'bad' },
  panicked: { label: 'Panicked', icon: 'm-fear', tone: 'bad' },
  defensive: { label: 'Defensive', icon: 'm-alert', tone: 'bad' },
}
export const liking: Record<Preference, { label: string; tone: Tone }> = {
  favourite: { label: 'Favourite', tone: 'warm' },
  loved: { label: 'Loves it', tone: 'warm' },
  liked: { label: 'Likes it', tone: 'good' },
  neutral: { label: 'Will eat it', tone: 'plain' },
  disliked: { label: 'Dislikes it', tone: 'bad' },
  refused: { label: 'Won’t eat it', tone: 'bad' },
}
// Short words for the space above a creature's head.
export const brief: Record<Why, string> = {
  far: 'Too far',
  busy: 'Busy',
  panicked: 'Too scared',
  frightened: 'Too scared',
  unsafe: 'Feels unsafe',
  stressed: 'Needs space',
  trust: 'Not yet',
  cautious: 'Keeps its distance',
  cooldown: 'Enough for now',
  full: 'Not hungry',
  dislike: 'Not for me',
  unsure: 'What is that?',
}
const accents: Record<string, string> = {
  normal: '#a4dc4c',
  golden: '#ffc93c',
  albino: '#f1e6ff',
  shadow: '#b07cff',
  moonlight: '#6cc0ff',
  blossom: '#ff9dbb',
  C002: '#e0a566',
  C003: '#9ccf86',
}
const own = (i: Identity) => (i.species === 'C001' ? i.appearance : i.species)
export const accent = (i: Identity) => accents[own(i)] ?? accents.normal
export const portrait = (i: Identity) => './portraits/' + own(i) + '.png'
export const coat = (i: Identity) => registry[i.species].looks.find((l) => l.value === i.appearance)?.name ?? 'Normal'

// Everything an attempt needs except being close enough and free.
export function eligible(m: Mind, player = local) {
  const { feed, tame } = m.nature
  return (
    (m.mood === 'comfortable' || m.mood === 'affectionate') &&
    m.stress < feed.stress &&
    m.safety >= feed.safety &&
    m.trust(player) >= tame.trust
  )
}
// Follows how the creature feels now, so fright sends it back to the start.
export function stage(m: Mind, player = local) {
  if (eligible(m, player)) return 3
  if (m.mood === 'comfortable' || m.mood === 'affectionate') return 2
  return m.mood === 'curious' ? 1 : 0
}
export function odds(g: Game, m: Mind) {
  if (!eligible(m)) return undefined
  const { odds, wait } = m.prospect(local, g.time)
  return { percent: Math.floor(odds * 100 + 1e-6), wait: Math.ceil(wait) }
}
export const learned = (g: Game, w: Animal) => g.tastes.get(w.identity.instanceId)
const unwanted = (p?: Preference) => !!p && !effects[p].trust

// Would offering the held food reach the point where the creature decides?
// An untried food it will turn down still counts, so the button gives nothing away.
export function offering(g: Game, w: Animal): Why | 'known' | null {
  const m = w.mind!,
    food = g.held?.food ? g.held.id : undefined
  if (!food) return 'busy'
  if (unwanted(learned(g, w)?.get(food))) return 'known'
  if (registry[w.id].handFeed) {
    const v = m.mayEat(local, dist(w, g.p), g.time)
    return v.ok ? null : v.why
  }
  const { feed, hunger } = m.nature
  if (m.afraid) return 'frightened'
  if (m.busy) return 'busy'
  if (m.stress >= feed.stress) return 'stressed'
  if (m.safety < feed.safety) return 'unsafe'
  if (m.hunger < hunger.full) return 'full'
  return g.interact()?.wild === w ? null : 'far'
}

export type Act = { key: string; code: string; label: string; icon: string; main?: boolean; on?: boolean }
// Only what would work if pressed right now.
export function actions(g: Game): Act[] {
  const w = g.riding ? undefined : g.focus,
    m = w?.mind
  if (!w || !m || g.offered || g.petTime || g.celebration) return []
  const list: Act[] = [],
    held = g.held,
    d = dist(w, g.p),
    near = g.interact()
  const join = m.mayJoin(local, d).ok
  if (near && !near.wild) list.push({ key: 'E', code: 'KeyE', label: near.label, icon: 'a-reach' })
  else if (held?.food) {
    const trusted = !registry[w.id].handFeed && m.trust(local) >= m.nature.tame.trust
    if (!trusted && !offering(g, w)) list.push({ key: 'E', code: 'KeyE', label: 'Offer ' + held.name, icon: held.icon, main: !join })
  } else if (near?.wild === w && !registry[w.id].handFeed && !m.afraid && !join && m.trust(local) < m.nature.tame.trust && g.bag.stacks.some((s) => itemOf(s.id)?.food))
    list.push({ key: 'E', code: 'KeyE', label: 'Share a snack', icon: 'berry', main: true })
  const touch = m.mayPet(local, d, g.time).ok && g.p.grounded && (!g.partner || d < 3.2)
  if (touch && !held) list.push({ key: 'F', code: 'KeyF', label: 'Pet', icon: 'a-pet', main: !join })
  if (touch && held?.use === 'groom') list.push({ key: 'Click', code: 'Use', label: 'Brush', icon: held.icon, main: !join })
  if (join && !m.prospect(local, g.time).wait)
    list.push({ key: 'B', code: 'KeyB', label: 'Befriend', icon: 'a-heart', main: true })
  if (held?.food) list.push({ key: 'T', code: 'KeyT', label: 'Set down', icon: 'a-down' })
  if (held && (touch || held.threat > 0.2)) list.push({ key: 'X', code: 'KeyX', label: 'Empty hands', icon: 'a-empty' })
  if (stage(m) === 0 && !m.afraid) list.push({ key: 'Z', code: 'KeyZ', label: 'Walk softly', icon: 'a-soft', on: g.soft })
  return list
}
// One short line of guidance. Empty when the buttons say it all.
export function tip(g: Game, w: Animal): string {
  const m = w.mind!,
    d = dist(w, g.p)
  if (g.offered?.w === w) return 'Eating from your hand…'
  if (g.petTime && g.petted === w) return g.brushing ? 'Brushing gently…' : 'Hold still…'
  if (m.afraid) return 'Step well back and let it recover'
  if (m.mood === 'cautious') return 'Stand still or give it space'
  if (m.mood === 'alert' && d < m.comfort) return 'Keep still for a moment'
  if (m.mood === 'alert' || m.mood === 'calm') return 'Come closer, slowly'
  const chance = odds(g, m)
  if (chance) return !chance.wait && d > m.nature.zones.hand ? 'Move a little closer' : ''
  if (g.held?.food) {
    const why = offering(g, w)
    if (why === 'known') return 'It won’t eat that. Try another food'
    if (why === 'far') return 'Move a little closer'
    if (why === 'full') return 'It is not hungry right now'
    if (why === 'cooldown') return 'Let it finish its snack'
    if (why === 'cautious') return 'Wait for it to relax'
    if (why) return CREATURES[w.id].name + ' needs a moment'
    return ''
  }
  if (g.held) return ''
  if (m.mayPet(local, d, g.time).ok || actions(g).some((a) => a.code === 'KeyE')) return ''
  if (m.hunger >= m.nature.hunger.full) return 'Hold some food to offer it · 1–8'
  return m.mayPet(local, 0, g.time).ok ? 'Move a little closer' : 'Keep it company for a while'
}
// How it takes to whatever the player is holding.
export function response(g: Game, w: Animal): { icon: string; name: string; text: string; tone: Tone } | null {
  const held = g.held,
    m = w.mind!
  if (!held) return null
  const say = (text: string, tone: Tone) => ({ icon: held.icon, name: held.name, text, tone })
  if (!held.food) return held.threat > 0.2 && m.trust(local) < m.nature.held.known ? say('Makes it uneasy', 'warn') : null
  if (m.afraid) return say('Too scared to eat', 'bad')
  if (m.hunger < m.nature.hunger.full) return say('Too full', 'plain')
  const known = learned(g, w)?.get(held.id)
  return known ? say(liking[known].label, liking[known].tone) : say('Not tried yet', 'plain')
}
