import { dist, height, kai, rng, spawn, type XZ } from './layout'
import {
  appearances,
  eligible,
  registry,
  roll,
  weighted,
  type Identity,
  type Species,
  type Context,
  type Rule,
  type Overrides,
} from './species'
import type { Animal, Game } from './play'

export type Zone = {
  id: string
  name: string
  region: string
  center: XZ
  radius: number
  capacity: number
  interval: number
  delay: number
  distance: number
  slope: number
  spacing: number
  weights: Partial<Record<Species, number>>
  when?: Rule
}
const zone = (
  id: string,
  name: string,
  x: number,
  z: number,
  radius: number,
  capacity: number,
  interval: number,
  delay: number,
  weights: Zone['weights'],
): Zone => ({
  id,
  name,
  region: 'forest',
  center: { x, z },
  radius,
  capacity,
  interval,
  delay,
  distance: 12,
  slope: 0.74,
  spacing: 4.2,
  weights,
})
export const zones = [
  zone('trail', 'Forest Trail', 6, 10, 20, 5, 4, 24, { C001: 1.6, C003: 0.7 }),
  zone('grove', 'Western Grove', -30, 16, 22, 6, 6, 33, { C001: 1, C002: 1.4, C003: 0.8 }),
  zone('ridge', 'Pine Ridge', 33, -30, 29, 6, 7, 37, { C001: 0.6, C002: 1.5, C003: 1.35 }),
  zone('hollow', 'Hidden Clearing', -39, -38, 22, 5, 8, 48, { C001: 1.35, C002: 0.7, C003: 0.65 }),
]
export const policy = {
  lifetime: 255,
  stagger: 105,
  watch: 120,
  far: 62,
  away: 105,
  observation: 11,
  grace: 24,
  reservation: 12,
  rareFactor: 2,
}
export function candidates(zone: Zone, c: Context, count: (id: Species) => number = () => 0) {
  if (c.region !== zone.region || c.zone !== zone.id || !eligible(zone.when, c)) return []
  return (Object.keys(zone.weights) as Species[]).flatMap((id) => {
    const s = registry[id],
      weight = s.weight * (zone.weights[id] ?? 0)
    return s.habitats.includes(zone.id) &&
      eligible(s.when, c) &&
      weight > 0 &&
      count(id) < s.max &&
      appearances(id, c).length
      ? [{ value: id, weight }]
      : []
  })
}
export type Event = { type: 'observed' | 'collected'; identity: Identity }
export type Settings = {
  resting?: Species[] // never spawn in this world
  random?: () => number
  now?: () => number
  session?: string
  lab?: boolean
  environment?: (zone: Zone) => Partial<Context>
  canInteract?: (id: Identity, player: string) => boolean
  tasteRandom?: () => number
  finding?: (event: import('./diet').Finding) => void
  discovery?: (event: Event) => void
}
type Slot = { zone: Zone; current?: string; due: number }
const starters: [string, Species, number, number, number, number][] = [
  ['trail', 'C001', -2.7, 8.55, 2.62, 10],
  ['grove', 'C002', -11, 16, 1.8, 9],
  ['trail', 'C003', 9, 10, -2, 9],
]
export class Wildlife {
  readonly slots: Slot[] = []
  readonly seen = new Set<string>()
  private next = new Map<string, number>()
  private serial = 0
  private tickAt = 0
  private readonly session: string
  readonly random: () => number
  readonly now: () => number
  readonly lab: boolean
  private conditions: Partial<Context> = {}
  constructor(
    readonly game: Game,
    private settings: Settings,
  ) {
    this.random = settings.random ?? Math.random
    this.now = settings.now ?? Date.now
    this.lab = !!settings.lab
    this.session =
      settings.session ??
      globalThis.crypto?.randomUUID?.() ??
      this.now().toString(36) + '-' + Math.random().toString(36).slice(2)
    for (const zone of zones)
      for (let i = 0; i < zone.capacity && this.slots.length < game.forest.capacity; i++)
        this.slots.push({ zone, due: 0 })
  }
  context(zone: Zone): Context {
    return {
      time: 'day',
      ...this.settings.environment?.(zone),
      ...this.conditions,
      zone: zone.id,
      region: zone.region,
    }
  }
  options(z: Zone) {
    return candidates(z, this.context(z), (id) => this.game.wild.filter((w) => w.id === id).length).filter(
      (c) => !this.rests(c.value),
    )
  }
  rests(id: Species) {
    return !!this.settings.resting?.includes(id)
  }
  identity(id: Species, point: XZ, z = zones[0], override: Overrides = {}): Identity {
    const origin = { ...this.context(z), x: point.x, z: point.z }
    const values = roll(id, origin, this.random, this.lab ? override : {})
    return {
      ...values,
      alternate:
        id === 'C001' &&
        (this.settings.tasteRandom ?? rng(Math.floor(point.x * 817 + point.z * 371) + this.serial))() < 0.2,
      origin,
      debug: this.lab,
      spawnedAt: this.now(),
      instanceId: (this.lab ? 'lab-' : 'wild-') + this.session + '-' + ++this.serial,
    }
  }
  start() {
    for (const [zone, id, x, z, angle, timer] of starters) {
      const slot = this.slots.find((s) => !s.current && s.zone.id === zone)
      if (slot) this.spawn(slot, true, { id, point: { x, z }, angle, timer })
    }
    for (const s of this.slots) if (!s.current) this.spawn(s, true)
  }
  valid(z: Zone, id: Species, p: XZ, initial = false, staged = false) {
    const g = this.game
    if (
      !Number.isFinite(p.x + p.z) ||
      dist(p, z.center) > z.radius ||
      Math.max(Math.abs(p.x), Math.abs(p.z)) > 85.8 ||
      dist(kai, p) < 3 ||
      dist(spawn, p) < 3
    )
      return false
    const h = height(p.x, p.z)
    if (
      !Number.isFinite(h) ||
      Math.max(
        Math.abs(height(p.x + 1, p.z) - h),
        Math.abs(height(p.x, p.z + 1) - h),
        Math.abs(height(p.x - 1, p.z) - h),
        Math.abs(height(p.x, p.z - 1) - h),
      ) > z.slope
    )
      return false
    const def = registry[id]
    if (
      g.blocked(p, def.radius * def.range[1] + 0.15) ||
      g.plants.some((t) => dist(t, p) < 1.15) ||
      g.wild.some((t) => Math.min(dist(t, p), dist(t.home, p)) < (staged ? 2 : z.spacing))
    )
      return false
    if (g.partner && dist(p, g.partner) < 2) return false
    for (const player of [g.p, ...g.visitors]) {
      const d = dist(player, p)
      if (d < (staged ? 3 : z.distance)) return false
      if (
        !initial &&
        player === g.p &&
        d < 46 &&
        -((p.x - player.x) * Math.sin(g.cam.yaw) + (p.z - player.z) * Math.cos(g.cam.yaw)) > d * 0.51
      )
        return false
    }
    return true
  }
  private spawn(
    slot: Slot,
    initial: boolean,
    preset?: { id: Species; point: XZ; angle: number; timer: number; overrides?: Overrides },
  ) {
    if (slot.current) return
    const g = this.game,
      z = slot.zone,
      options = this.options(z)
    const id = preset?.id ?? weighted(options, this.random)
    if (!id || !options.some((a) => a.value === id)) return
    for (let i = 0; i < (preset ? 1 : 64); i++) {
      let point = preset?.point
      if (!point) {
        const angle = this.random() * Math.PI * 2,
          r = z.radius * Math.sqrt(this.random())
        point = { x: z.center.x + Math.sin(angle) * r, z: z.center.z + Math.cos(angle) * r }
      }
      if (!this.valid(z, id, point, initial, !!preset)) continue
      const identity = this.identity(id, point, z, preset?.overrides)
      const w = g.animal(
        id,
        point,
        preset?.angle ?? this.random() * Math.PI * 2,
        preset?.timer ?? this.random() * 3,
        identity,
      )
      // Stagger the original cohort without consuming another encounter roll.
      w.lifetime += (policy.stagger * this.slots.indexOf(slot)) / this.slots.length
      slot.current = identity.instanceId
      g.wild.push(w)
      return w
    }
  }
  // One slot holds either its current ID or its next eligible game time.
  release(w: Animal) {
    const g = this.game,
      i = g.wild.indexOf(w)
    if (i === -1 || w.ownerId) return false
    const slot = this.slots.find((s) => s.current === w.identity.instanceId)
    if (slot) {
      slot.current = undefined
      slot.due = g.time + slot.zone.delay
    }
    g.wild.splice(i, 1)
    this.seen.delete(w.identity.instanceId)
    return true
  }
  note(w: Animal, type: Event['type']) {
    if (w.identity.debug) return
    this.settings.discovery?.({ type, identity: structuredClone(w.identity) })
  }
  protect(w: Animal) {
    w.protectedUntil = this.game.time + policy.grace
  }
  available(w: Animal, player: string) {
    return (
      this.game.wild.includes(w) &&
      !w.ownerId &&
      (!w.reserved || w.reserved.until <= this.game.time || w.reserved.player === player) &&
      (this.settings.canInteract?.(w.identity, player) ?? true)
    )
  }
  reserve(w: Animal, player: string) {
    const now = this.game.time
    if (!this.available(w, player)) return false
    w.reserved = { player, until: now + policy.reservation }
    this.protect(w)
    return true
  }
  protected(w: Animal) {
    const g = this.game
    if (g.time < w.protectedUntil || (w.reserved && w.reserved.until > g.time)) return true
    return (
      (w.overdueAt === undefined || g.time - w.overdueAt < policy.watch) &&
      [g.p, ...g.visitors].some((p) => dist(p, w) < policy.observation)
    )
  }
  tick() {
    const g = this.game,
      t = g.time
    if (t < this.tickAt) return
    this.tickAt = t + 0.5
    for (const w of [...g.wild]) {
      const i = w.identity
      if (!this.seen.has(i.instanceId) && dist(g.p, w) < 10) {
        this.seen.add(i.instanceId)
        this.note(w, 'observed')
      }
      const rare =
        i.appearanceRarity !== 'Common' ||
        !['Common', 'Uncommon'].includes(i.speciesRarity) ||
        i.sizeRarity === 'Rare' ||
        i.traitRarity === 'Rare'
      const scale = rare ? policy.rareFactor : 1
      if ([g.p, ...g.visitors].some((p) => dist(p, w) < policy.far)) w.lastNear = t
      if (t - w.lastNear <= policy.away * scale && t - w.bornAt <= w.lifetime * scale) continue
      // Looking at an overdue encounter grants extra time. Real interactions
      // refresh their own lease even if the observation window has elapsed.
      w.overdueAt ??= t
      if (!this.protected(w)) this.release(w)
    }
    for (const slot of this.slots) {
      const zone = slot.zone
      if (slot.current || slot.due > t || (this.next.get(zone.id) ?? 0) > t) continue
      this.next.set(zone.id, t + zone.interval)
      this.spawn(slot, false)
    }
  }
  simulate(settings: Partial<Context>) {
    if (!this.lab) throw Error('Simulation requires a lab world')
    this.conditions = { ...settings }
  }
  // Only lab worlds can stage an encounter. A full zone trades an unprotected
  // member of that zone, without changing any live-world allocation.
  stage(zone: Zone, id: Species, point: XZ, overrides: Overrides = {}) {
    if (!this.lab || !zone.weights[id] || !this.valid(zone, id, point, true, true)) return
    const ctx = this.context(zone)
    if (!candidates(zone, ctx).some((c) => c.value === id)) return
    roll(id, ctx, () => 0, overrides)
    const slots = this.slots.filter((s) => s.zone === zone)
    const atLimit = this.game.wild.filter((w) => w.id === id).length >= registry[id].max
    let slot = slots.find((s) => !s.current)
    if (!slot || atLimit) {
      const replacement = this.game.wild.find(
        (w) =>
          (!atLimit || w.id === id) && slots.some((s) => s.current === w.identity.instanceId) && !this.protected(w),
      )
      if (!replacement) return
      slot = slots.find((s) => s.current === replacement.identity.instanceId)
      this.release(replacement)
    }
    if (slot) return this.spawn(slot, true, { id, point, angle: Math.PI, timer: 60, overrides })
  }
}
