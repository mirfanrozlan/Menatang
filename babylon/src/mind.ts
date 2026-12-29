import { preference, tuning, chance, effects, type Palate } from './diet'
import { itemOf } from './items'
import { clamp, dist, type XZ } from './layout'
import { personalities, rules, type Mood, type Nature, type Rule, type When } from './temperament'

// Emotional state of one creature. This has no rendering, input or inventory
// knowledge, so a server could own it and send clients its snapshot.
export type Held = { id: string; food: boolean; lure: number; threat: number }
export type Presence = XZ & { id: string; vx: number; vz: number; soft?: boolean; held?: Held }
export type Taste = 'favourite' | 'familiar' | 'unfamiliar' | 'disliked'
export type Bond = {
  trust: number
  settled: number // seconds of respectful behaviour
  presence: number // trust earned by calm company alone, capped for life
  fatigue: number // diminishing returns on rewards
  chased: number
  warned: number
  speed: number
  petAt: number
  fedAt: number
}
export type Around = { home: XZ; cornered?: boolean }
export type Verdict = { ok: true } | { ok: false; why: Why }
export type Why =
  | 'far'
  | 'busy'
  | 'panicked'
  | 'frightened'
  | 'unsafe'
  | 'stressed'
  | 'trust'
  | 'cautious'
  | 'cooldown'
  | 'full'
  | 'dislike'
  | 'unsure'
const cap = (n: number) => clamp(n, 0, 100)
const yes: Verdict = { ok: true }
const no = (why: Why): Verdict => ({ ok: false, why })

export class Mind {
  id: string
  nature: Nature
  mood: Mood = 'calm'
  since = 0
  reason = 'spawned'
  safety: number
  stress: number
  hunger: number
  bonds = new Map<string, Bond>()
  busy: { kind: 'pet' | 'eat'; player: string } | null = null
  // The player this creature is currently reacting to.
  focus: { id: string; d: number; approach: number } | null = null
  private meals = new Map<string, { until: number; bonus: number }>()
  private attempts = new Map<string, { until: number; failures: number }>()
  bonus(player: string, now: number) {
    const meal = this.meals.get(player)
    return meal && meal.until > now ? meal.bonus : 0
  }
  // The odds an attempt would have right now, and any wait before the next one.
  // attempt() rolls against this same number, so the interface cannot drift.
  prospect(player: string, now: number) {
    const prior = this.attempts.get(player),
      failures = prior?.failures ?? 0
    const odds = chance(
      this.palate!.species,
      this.trust(player) - this.nature.tame.trust,
      this.safety,
      this.stress,
      this.bonus(player, now),
      failures,
    )
    return { odds, failures, wait: Math.max(0, (prior?.until ?? 0) - now) }
  }
  attempt(player: string, now: number, roll: () => number) {
    const { odds, failures, wait } = this.prospect(player, now)
    if (wait > 0) return 'wait'
    this.meals.delete(player)
    if (odds >= 1 || roll() < odds) return 'joined'
    this.attempts.set(player, { until: now + tuning.retry, failures: failures + 1 })
    return 'wait'
  }
  tried = new Set<string>() // unfamiliar foods it has learned about
  private held = new Map<Rule, number>()
  constructor(
    id: string,
    nature: Nature,
    readonly palate?: Palate,
  ) {
    this.id = id
    this.nature = nature
    this.safety = nature.start.safety
    this.stress = nature.start.stress
    this.hunger = nature.start.hunger
  }
  get personality() {
    return personalities[this.nature.personality]
  }
  get afraid() {
    return this.mood === 'frightened' || this.mood === 'panicked' || this.mood === 'defensive'
  }
  bond(player: string) {
    let b = this.bonds.get(player)
    if (!b) {
      const trust = this.nature.start.trust
      b = { trust, settled: 0, presence: 0, fatigue: 0, chased: 0, warned: 0, speed: 0, petAt: -999, fedAt: -999 }
      this.bonds.set(player, b)
    }
    return b
  }
  trust(player: string) {
    return this.bonds.get(player)?.trust ?? this.nature.start.trust
  }
  // Trusted players may stand closer.
  personal(player: string) {
    return this.nature.zones.personal * this.personality.space * (1 - 0.5 * clamp(this.trust(player) / 60))
  }
  taste(food: string): Taste {
    const { favourite, familiar, disliked } = this.nature.tastes
    if (this.palate) {
      const rating = preference(this.palate, food)
      if (rating === 'refused' || rating === 'disliked') return 'disliked'
      if (rating === 'favourite') return 'favourite'
      if (rating !== 'neutral') return 'familiar'
      return this.tried.has(food) ? 'familiar' : 'unfamiliar'
    }
    if (disliked.includes(food)) return 'disliked'
    if (favourite.includes(food)) return 'favourite'
    return familiar.includes(food) || this.tried.has(food) ? 'familiar' : 'unfamiliar'
  }
  // 0 to 1: how much a held item draws this creature. Fear and stress win.
  drawn(held?: Held) {
    if (!held?.food || this.afraid || this.stress > this.nature.feed.stress) return 0
    const appeal = { favourite: 1, familiar: 0.5, unfamiliar: 0.25, disliked: 0 }[this.taste(held.id)]
    return this.hunger < this.nature.hunger.full ? 0 : held.lure * appeal * (0.5 + this.hunger / 200)
  }
  get comfort() {
    return this.nature.zones.comfort * this.personality.space
  }

  // Advance feelings by dt seconds. Several players may be present at once.
  think(dt: number, at: XZ, players: Presence[], around: Around) {
    const n = this.nature,
      p = this.personality
    this.since += dt
    this.hunger = cap(this.hunger + n.hunger.rise * dt)
    for (const b of this.bonds.values()) {
      b.fatigue = Math.max(0, b.fatigue - dt / n.trust.fatigueFades)
      b.warned = Math.max(0, b.warned - dt / n.refusal.memory)
      b.chased = Math.max(0, b.chased - dt * 0.1)
    }
    let pressure = 0,
      unease = 0,
      rushed = false,
      crowded = false,
      lead = -1
    this.focus = null
    for (const who of players) {
      const d = dist(who, at)
      const known = this.bonds.get(who.id)
      if (d > n.zones.aware) {
        if (known) known.settled = known.speed = 0
        continue
      }
      const b = this.bond(who.id)
      const speed = Math.hypot(who.vx, who.vz)
      const approach = d > 0.01 ? (who.vx * (at.x - who.x) + who.vz * (at.z - who.z)) / d : 0
      const wary = 1 - b.trust / 140,
        room = this.personal(who.id)
      const near = clamp(1 - (d - room) / (n.zones.aware - room))
      const mine = this.busy?.player === who.id
      const haste = mine ? 0 : clamp((approach - n.approach.gentle) / 6, 0, 1.3) * near * wary
      // A friend who sits quietly beside a relaxed creature is welcome there.
      const relaxed = this.mood === 'comfortable' || this.mood === 'affectionate'
      const welcome = relaxed && speed < 0.5 && b.trust >= n.pet.trust
      const inside = !mine && !welcome && d < room
      const force = haste * n.stress.rush + (inside ? (speed > 0.5 ? n.stress.intrude : n.stress.linger) * wary : 0)
      pressure += force
      this.safety = cap(this.safety - (haste * n.safety.rush + (inside ? 4 * wary : 0)) * p.sensitivity * dt)
      if (d < this.comfort) unease += n.safety.crowd * near * wary * (speed < 0.5 ? 0.3 : who.soft ? 0.5 : 1)
      // Strange tools worry creatures that do not know the player well.
      if (who.held && b.trust < n.held.known) unease += who.held.threat * n.held.threat * near * p.sensitivity
      // Bursting into motion nearby is startling in any direction.
      if (!mine && d < this.comfort && speed - b.speed > n.approach.startle) {
        this.stress = cap(this.stress + n.stress.startle * wary * p.sensitivity)
        b.settled = 0
      }
      b.speed = speed
      if (haste > 0.04) {
        rushed = true
        b.settled = 0
        if (this.afraid && b.chased < n.trust.chaseCap) {
          const lost = n.trust.chase * dt
          b.chased += lost
          b.trust = cap(b.trust - lost)
        }
      } else if (inside) b.settled = 0
      else
        b.settled +=
          dt *
          p.curiosity *
          (1 + n.held.lure * this.drawn(d <= (itemOf(who.held?.id ?? '')?.food?.radius ?? 13) ? who.held : undefined))
      if (inside) crowded = true
      // Calm company builds a little familiarity. The lifetime cap means that
      // walking in and out of range earns nothing more.
      const willing = this.mood === 'alert' || this.mood === 'curious' || this.mood === 'comfortable'
      if (willing && b.settled > 2 && d < this.comfort * 1.2 && b.presence < n.trust.presenceCap) {
        const gain = Math.min(n.trust.presence * p.trustRate * dt, n.trust.presenceCap - b.presence)
        b.presence += gain
        b.trust = cap(b.trust + gain)
      }
      const weight = force + near
      if (weight > lead) {
        lead = weight
        this.focus = { id: who.id, d, approach }
      }
    }
    if (around.cornered && this.afraid) pressure += n.stress.cornered
    if (pressure > 0) this.stress = cap(this.stress + pressure * p.sensitivity * dt)
    else
      this.stress = cap(this.stress - n.stress.recover * (this.focus && this.focus.d < this.comfort ? 0.6 : 1) * dt)
    const familiar = dist(at, around.home) < n.safety.familiar ? 0 : 10
    const goal = n.safety.base - familiar - unease - (around.cornered ? 15 : 0)
    const step = (goal > this.safety ? n.safety.rise : n.safety.fall) * dt
    if (!rushed) this.safety = cap(this.safety + clamp(goal - this.safety, -step, step))
    this.decide(dt, rushed, crowded)
  }
  private decide(dt: number, rushed: boolean, crowded: boolean) {
    const f = this.focus,
      b = f ? this.bond(f.id) : null
    const met = (w: When) =>
      (w.stressAbove === undefined || this.stress >= w.stressAbove) &&
      (w.stressBelow === undefined || this.stress <= w.stressBelow) &&
      (w.safetyAbove === undefined || this.safety >= w.safetyAbove) &&
      (w.safetyBelow === undefined || this.safety <= w.safetyBelow) &&
      (w.trustAbove === undefined || (!!b && b.trust >= w.trustAbove)) &&
      (w.trustBelow === undefined || (!!b && b.trust < w.trustBelow)) &&
      (w.settled === undefined || (!!b && b.settled >= w.settled)) &&
      (w.rushed === undefined || w.rushed === rushed) &&
      (w.crowded === undefined || w.crowded === crowded) &&
      (w.noticed === undefined || w.noticed === !!f) &&
      (w.near === undefined || w.near === (!!f && f.d < this.comfort))
    let next: Rule | undefined
    for (const rule of rules) {
      if (!rule.from.includes(this.mood) || !met(rule.when)) {
        this.held.delete(rule)
        continue
      }
      const time = (this.held.get(rule) ?? 0) + dt
      this.held.set(rule, time)
      if (!next && time >= (rule.hold ?? 0) && this.since >= (rule.stay ?? 0)) next = rule
    }
    if (next) this.enter(next.to, next.why)
  }
  enter(mood: Mood, why: string) {
    if (mood === 'frightened' && this.nature.response === 'defend') mood = 'defensive'
    if (mood === this.mood) return
    this.mood = mood
    this.reason = why
    this.since = 0
    this.held.clear()
    if (this.afraid) this.busy = null
  }
  // Something in the world, rather than a player, frightened the creature.
  alarm(amount: number, why = 'environmental threat') {
    this.stress = cap(this.stress + amount * this.personality.sensitivity)
    this.safety = cap(this.safety - amount)
    if (this.stress >= 52 && !this.afraid) this.enter('frightened', why)
  }

  private upset(): Why | null {
    if (this.mood === 'panicked') return 'panicked'
    return this.afraid ? 'frightened' : null
  }
  mayPet(player: string, d: number, now: number): Verdict {
    const need = this.nature.pet,
      b = this.bond(player),
      upset = this.upset()
    if (upset) return no(upset)
    if (this.busy && !(this.busy.kind === 'pet' && this.busy.player === player)) return no('busy')
    if (this.stress >= need.stress) return no('stressed')
    if (this.safety < need.safety) return no('unsafe')
    if (this.mood === 'cautious') return no('cautious')
    if (b.trust < need.trust) return no('trust')
    if (now - b.petAt < need.cooldown / this.personality.social) return no('cooldown')
    if (d > this.nature.zones.pet) return no('far')
    return yes
  }
  // `placed` food needs no contact, so a cautious creature may take it.
  mayEat(player: string, d: number, now: number, placed = false, food?: string): Verdict {
    const need = this.nature.feed,
      b = this.bond(player),
      upset = this.upset()
    if (upset) return no(upset)
    if (this.busy && !(this.busy.kind === 'eat' && this.busy.player === player)) return no('busy')
    if (this.stress >= need.stress) return no('stressed')
    if (this.hunger < this.nature.hunger.full) return no('full')
    const taste = food ? this.taste(food) : 'familiar'
    if (taste === 'disliked') return no('dislike')
    if (now - b.fedAt < need.cooldown) return no('cooldown')
    if (placed) return yes
    if (this.safety < need.safety) return no('unsafe')
    if (this.mood === 'cautious' || this.mood === 'alert' || this.mood === 'calm') return no('cautious')
    // A stranger's strange food is only taken from the ground.
    if (taste === 'unfamiliar' && b.trust < this.nature.held.newFood) return no('unsure')
    if (d > this.nature.zones.hand) return no('far')
    return yes
  }
  mayJoin(player: string, d: number): Verdict {
    if (this.busy) return no('busy')
    const upset = this.upset()
    if (upset) return no(upset)
    if (this.stress >= this.nature.feed.stress) return no('stressed')
    if (this.safety < this.nature.feed.safety) return no('unsafe')
    if (this.trust(player) < this.nature.tame.trust) return no('trust')
    if (this.mood !== 'comfortable' && this.mood !== 'affectionate') return no('cautious')
    if (d > this.nature.zones.hand) return no('far')
    return yes
  }
  private reward(player: string, amount: number) {
    const b = this.bond(player)
    const gain = amount * this.personality.trustRate * this.nature.trust.fatigue ** b.fatigue
    b.trust = cap(b.trust + gain)
    b.fatigue++
    return gain
  }
  // Call these once, when the interaction reaches its completion point.
  petted(player: string, now: number) {
    this.busy = null
    this.bond(player).petAt = now
    this.stress = cap(this.stress - this.nature.pet.calms)
    return this.reward(player, this.nature.pet.reward)
  }
  fed(player: string, now: number, food: string, placed = false, snackTrust?: number) {
    const { feed, hunger } = this.nature
    const favourite = this.taste(food) === 'favourite'
    const effect = this.palate ? effects[preference(this.palate, food)] : undefined
    if (effect && !effect.trust) return 0
    if (effect) this.meals.set(player, { until: now + tuning.window, bonus: effect.bonus })
    this.tried.add(food)
    this.busy = null
    this.bond(player).fedAt = now
    this.hunger = cap(this.hunger - (effect?.hunger ?? hunger.meal))
    this.stress = cap(this.stress - feed.calms)
    if (snackTrust !== undefined) {
      const b = this.bond(player)
      b.trust = cap(b.trust + snackTrust)
      return snackTrust
    }
    return this.reward(
      player,
      (effect?.trust ?? feed.reward * (favourite ? feed.favourite : 1)) * (placed ? feed.placed : 1),
    )
  }
  // The player reached out although the creature did not want contact.
  // One polite refusal is nearly free. Ignoring warnings is not.
  pestered(player: string) {
    const { refusal } = this.nature,
      b = this.bond(player)
    b.warned++
    b.settled = 0
    this.stress = cap(this.stress + refusal.stress * b.warned * this.personality.sensitivity)
    if (b.warned > refusal.patience - 0.5) b.trust = cap(b.trust - refusal.trust)
  }
  snapshot(player: string) {
    const { id, mood, reason, safety, stress, hunger, nature } = this
    return {
      id,
      species: nature.species,
      personality: nature.personality,
      mood,
      reason,
      safety,
      stress,
      hunger,
      trust: this.trust(player),
    }
  }
}
