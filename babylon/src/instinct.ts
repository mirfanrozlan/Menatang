import { clamp, dist, height, tau, type Forest, type XZ } from './layout'
import { itemOf } from './items'
import type { Mind, Presence } from './mind'

// Turns a creature's mood into movement. Feelings are updated a few times a
// second at most; only the cheap steering below runs every frame.
// An item lying in the world. `by` is the player who left it, or 'world'.
export type Drop = XZ & { id: number; y: number; item: string; qty: number; by: string }
export type Body = XZ & {
  radius: number
  y: number
  heading: number
  speed: number
  home: XZ
  target: XZ | null
  timer: number
  phase: number
  mind?: Mind
  wits: Wits
}
export type Wits = {
  doing: string
  wait: number
  elapsed: number
  fear: XZ | null // where the threat was last seen
  way: number
  rethink: number
  cover: XZ | null
  running: boolean
  breath: number
  cornered: boolean
  chew: number
}
export const wits = (phase: number): Wits => ({
  doing: 'idle',
  wait: phase * 0.05,
  elapsed: 0,
  fear: null,
  way: 0,
  rethink: 0,
  cover: null,
  running: false,
  breath: 8,
  cornered: false,
  chew: 0,
})
export type World = {
  forest: Forest
  time: number
  random: () => number
  drops: Drop[]
  blocked: (p: XZ, r: number) => boolean
  eaten: (w: Body, meal: Drop) => void
}
const edge = 87
export const turn = (from: number, to: number, rate: number) =>
  from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * clamp(rate)
const toward = (a: XZ, b: XZ) => Math.atan2(b.x - a.x, b.z - a.z)
const ahead = (p: XZ, a: number, d: number) => ({ x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d })
const free = (world: World, p: XZ, r = 0.42) =>
  Math.max(Math.abs(p.x), Math.abs(p.z)) < edge && !world.blocked(p, Math.max(0.4, r))

// Step along a heading, sliding around whatever is in the way.
function step(world: World, w: Body, way: number, speed: number, dt: number, face = true) {
  for (const veer of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) {
    const to = ahead(w, way + veer, speed * dt)
    // Look slightly further than one frame, so corners are rounded early.
    if (!free(world, to, w.radius) || !free(world, ahead(w, way + veer, 0.3), w.radius)) continue
    w.x = to.x
    w.z = to.z
    w.y = height(w.x, w.z)
    w.speed = clamp(speed / 4, 0.2, 1)
    if (face) w.heading = turn(w.heading, way + veer, dt * 9)
    return true
  }
  return false
}
function escape(world: World, w: Body, threat: XZ) {
  const away = toward(threat, w),
    home = toward(w, w.home)
  const strayed = clamp((dist(w, w.home) - w.mind!.nature.move.leash * 0.7) / 8, 0, 1.6)
  let best = away,
    high = -Infinity
  for (let i = 0; i < 16; i++) {
    const a = away + (i * tau) / 16
    let score = Math.cos(a - away) + strayed * Math.cos(a - home)
    if (w.wits.cover) score += 0.8 * Math.cos(a - toward(w, w.wits.cover))
    for (const d of [0.6, 1.6, 3]) if (!free(world, ahead(w, a, d), w.radius)) score -= 1.4 - d * 0.3
    if (score > high) {
      high = score
      best = a
    }
  }
  return best
}
// The far side of a nearby trunk or boulder, away from the threat.
function shelter(world: World, w: Body, threat: XZ) {
  let best: XZ | null = null,
    near = 15
  for (const t of world.forest.colliders) {
    const d = dist(t, w)
    if (d > near || dist(t, threat) < dist(w, threat) + 1.5) continue
    const spot = ahead(t, toward(threat, t), t.r + 0.8)
    if (!free(world, spot, w.radius)) continue
    near = d
    best = spot
  }
  return best
}

export function live(world: World, w: Body, players: Presence[], dt: number, roam?: () => void) {
  const m = w.mind!,
    n = m.nature,
    s = w.wits
  let near = Infinity
  for (const p of players) near = Math.min(near, dist(p, w))
  s.wait -= dt
  s.elapsed += dt
  if (s.wait <= 0) {
    m.think(s.elapsed, w, players, { home: w.home, cornered: s.cornered })
    s.elapsed = 0
    s.wait = near < n.zones.aware + 2 ? n.think.near : near < 35 ? n.think.middle : n.think.far
  }
  w.speed = 0
  const who = m.focus && players.find((p) => p.id === m.focus!.id)
  const d = who ? dist(who, w) : Infinity
  if (who) s.fear = { x: who.x, z: who.z }
  if (m.mood !== 'frightened' && m.mood !== 'panicked') {
    s.running = s.cornered = false
    s.cover = null
    s.breath = Math.min(n.move.breath, s.breath + dt)
  }
  if (m.busy) {
    s.doing = m.busy.kind === 'pet' ? 'being petted' : 'eating from the hand'
    const by = players.find((p) => p.id === m.busy!.player)
    if (by) {
      // Step in close enough to reach the food.
      if (m.busy.kind === 'eat' && dist(by, w) > 0.88 + w.radius) step(world, w, toward(w, by), 1.8, dt)
      w.heading = turn(w.heading, toward(w, by), dt * 7)
    }
    return
  }
  if (m.mood === 'frightened' || m.mood === 'panicked') {
    const panic = m.mood === 'panicked',
      safe = panic ? 17 : 11
    const gap = s.fear ? dist(s.fear, w) : Infinity
    if (gap < safe * 0.7) s.running = true
    if (gap > safe) s.running = false
    if (panic && s.fear && !s.cover && s.running) s.cover = shelter(world, w, s.fear)
    if (s.cover && dist(s.cover, w) < 0.7 && gap > 5) s.running = false
    if (!s.running || !s.fear) {
      s.doing = s.cover ? 'hiding' : 'keeping its distance'
      s.cornered = false
      s.breath = Math.min(n.move.breath, s.breath + dt)
      if (s.fear) w.heading = turn(w.heading, toward(w, s.fear), dt * 3)
      return
    }
    s.doing = panic ? 'fleeing' : 'moving away'
    s.rethink -= dt
    if (s.rethink <= 0) {
      s.rethink = 0.3
      s.way = escape(world, w, s.fear)
    }
    // A winded creature slows down rather than running forever.
    s.breath = Math.max(0, s.breath - dt)
    const pace = (panic ? n.move.panic : n.move.flee) * (s.breath > 0 ? 1 : 0.55)
    s.cornered = !step(world, w, s.way, pace, dt)
    return
  }
  if (m.mood === 'defensive') {
    s.doing = 'standing its ground'
    if (who) w.heading = turn(w.heading, toward(w, who), dt * 7)
    return
  }
  if (m.mood === 'cautious' && who) {
    // Back off while still watching. Stop once there is breathing room.
    const room = Math.max(m.personal(who.id) + 0.9, 3)
    if (d < room) s.running = true
    if (d > room + 0.8) s.running = false
    if (s.running) {
      s.doing = 'backing away'
      step(world, w, escape(world, w, who), n.move.retreat, dt, false)
      w.heading = turn(w.heading, toward(w, who), dt * 5)
      return
    }
  }
  const meal = supper(world, w, players)
  if (meal) {
    const gap = dist(meal, w)
    if (gap > 0.55) {
      s.doing = 'going to the food'
      s.chew = 0
      step(world, w, toward(w, meal), 1.5, dt)
    } else {
      s.doing = 'eating'
      s.chew += dt
      if (s.chew >= n.feed.time) {
        s.chew = 0
        world.eaten(w, meal)
      }
    }
    return
  }
  s.chew = 0
  if (roam) {
    roam()
    s.doing = w.speed ? 'roaming' : 'watching'
    return
  }
  if (who && m.mood !== 'calm') {
    w.heading = turn(w.heading, toward(w, who), dt * 4)
    // Curiosity and affection bring it closer, but only to a player who waits.
    const drawn =
      m.mood === 'curious' || m.mood === 'affectionate' || (m.mood === 'comfortable' && m.drawn(who.held) > 0.4)
    const stop = Math.max(m.personal(who.id) + 0.25, m.mood === 'affectionate' ? 1.5 : 1.75)
    if (drawn && d > stop && d < m.comfort * 1.3 && Math.hypot(who.vx, who.vz) < 0.6) {
      // Approach in short, hesitant bursts.
      const brave = m.mood === 'affectionate' || Math.sin(world.time * 1.7 + w.phase) > -0.25
      s.doing = brave ? 'coming closer' : 'sniffing the air'
      if (brave) step(world, w, toward(w, who), n.move.approach, dt)
      return
    }
    s.doing = m.mood === 'comfortable' || m.mood === 'affectionate' ? 'resting nearby' : 'watching'
    return
  }
  stroll(world, w, dt)
}
function supper(world: World, w: Body, players: Presence[]) {
  const m = w.mind!
  let best: Drop | undefined,
    near = 13
  for (const meal of world.drops) {
    if (meal.by === 'world' || !itemOf(meal.item)?.food) continue
    const d = dist(meal, w)
    if (
      d > near ||
      d > (itemOf(meal.item)?.food?.radius ?? 13) ||
      !m.mayEat(meal.by, d, world.time, true, meal.item).ok
    )
      continue
    // It waits for people it does not trust yet to step back from the food.
    if (players.some((p) => dist(p, meal) < 3 * (1 - clamp(m.trust(p.id) / 60)))) continue
    near = d
    best = meal
  }
  return best
}
function stroll(world: World, w: Body, dt: number) {
  w.timer -= dt
  w.wits.doing = w.target ? 'exploring' : 'idling'
  if (!w.target && w.timer <= 0) {
    const a = world.random() * tau,
      r = 3 + world.random() * 10
    w.target = ahead(w.home, a, r)
    w.timer = 3 + world.random() * 7
  }
  if (!w.target) return
  if (dist(w, w.target) < 0.4 || !step(world, w, toward(w, w.target), w.mind!.nature.move.stroll, dt)) w.target = null
}
