import { CREATURES, MOUNTS, ABILITIES } from '../../js/data.js'
import * as game from '../../js/game.js'
import { bound, clamp, dist, height, kai, rng, spawn, tau, type Forest, type XZ } from './layout'
import { live, turn, wits, type Body, type Drop } from './instinct'
import { Hotbar, Inventory, type Stack } from './inventory'
import { itemOf, items, kit, pack, type ItemId } from './items'
import { Mind, type Presence, type Why } from './mind'
import { refusal } from './notes'
import { personalities } from './temperament'
import { registry, natureFor, type Identity, type Species } from './species'
import { Wildlife, policy, zones, type Settings } from './wildlife'

import { preference, accepts, effects, type Preference } from './diet'
import { harvestAt, plantForest, ripe, type Plant as Crop } from './resources'
export type Food = ItemId
export type RecordData = {
  nickname?: string
  uid: number
  id: Species
  bond: number
  bondExp: number
  identity: Identity
  ownerId: string
  acquiredAt: number
  emotions: ReturnType<Mind['snapshot']> | { trust: number }
}
type State = Omit<ReturnType<typeof game.newState>, 'creatures' | 'activeUid' | 'gear' | 'inv'> & {
  inv: Stack[]
  creatures: RecordData[]
  activeUid: number | null
  gear: string[]
}
type Motion = XZ & { y: number; heading: number; speed: number }
export type Animal = Body & {
  id: Species
  identity: Identity
  ownerId?: string
  lifetime: number
  overdueAt?: number
  bornAt: number
  lastNear: number
  protectedUntil: number
  reserved?: { player: string; until: number }
  flee: number
  trust: number
}
export const local = 'local' // stable id of the player at this keyboard
type Action = { label: string; wild?: Animal; crop?: Crop; drop?: Drop; place?: 'kai' | 'gate' }
// Something that really happened, for the interface to react to.
export type Moment = {
  kind: 'fed' | 'refused' | 'petted' | 'declined' | 'failed' | 'tamed'
  w: Animal
  trust?: number // change in trust
  food?: Food
  why?: Why
  record?: RecordData
}
export const petting = { time: 2.4, bond: 5, rest: 60 }
// Distance between the tamer and a creature standing nose first beside them.
const reach: Record<Species, number> = { C001: 1.14, C002: 1.72, C003: 1.08 }
const motion = (p: XZ): Motion => ({ ...p, y: height(p.x, p.z), heading: 0, speed: 0 })

export function need(id: Species) {
  return registry[id].foodThreshold
}
export function gain(id: Species, food: Food) {
  const { value, prefers } = items[food].food ?? { value: 0, prefers: '' }
  return value * (CREATURES[id].types.includes(prefers) ? 2 : 1)
}

export class Game {
  forest: Forest
  state = game.newState() as State
  p = { ...motion(spawn), vx: 0, vz: 0, vy: 0, grounded: true, stamina: 100, sprint: false }
  // `touched` is when the player last steered the camera; `near` eases it in.
  // `wide` is 1 on a broad screen and less on a narrow one.
  cam = { yaw: Math.PI, pitch: 0.218, dist: 8, arm: 8, near: 1, touched: -9, wide: 1 }
  time = 0
  wild: Animal[] = []
  partner?: Animal
  riding = false
  energy = 100
  boost = 0
  cooldown = 0
  bondClock = 0
  petTime = 0 // seconds of petting left
  petBlend = 0 // eases the petting poses in and out
  petReady = new Map<number, number>() // partner uid to the time petting earns bond again
  brushing = false
  onAffection?: (animal:Animal,tamed:boolean)=>void
  onMoment?: (m: Moment) => void
  // A newly tamed creature stays beside the player for a moment.
  chooseCompanionOnJoin = false
  celebration?: { w: Animal; from: number; until: number }
  petted?: Animal // the partner or wild creature being petted
  soft = false // walking softly
  visitors: Presence[] = [] // other players; simulated until multiplayer exists
  players: Presence[] = []
  bag = new Inventory(() => this.state.inv, pack.slots)
  bar = new Hotbar(this.bag, pack.hotbar)
  waits = new Map<string, { until: number; total: number }>() // cooldowns by item
  useAt = 0
  lit = true // the lantern's flame
  drops: Drop[] = [] // items lying in the world
  offerBlend = 0
  offered?: { w: Animal; food: Food; left: number }
  born = 0
  known = new Map<string, string>()
  tastes = new Map<string, Map<string, Preference>>() // learned, per individual
  discovered = new Set<string>()
  finding?: Settings['finding']
  foodEvent(w: Animal, food: string, type: 'offered' | 'accepted' | 'refused', reveal = false) {
    const i = w.identity,
      rating = reveal ? preference(i, food) : undefined
    if (rating) {
      const learned = this.tastes.get(i.instanceId) ?? new Map<string, Preference>()
      this.tastes.set(i.instanceId, learned.set(food, rating))
      this.known.set(food, registry[w.id].name + ' · ' + i.appearance + ' · ' + rating + ' for this individual')
    }
    this.finding?.({
      type,
      instance: i.instanceId,
      species: w.id,
      appearance: i.appearance,
      food,
      preference: rating,
    })
  }
  plants: Crop[]
  get conditions() {
    return this.wildlife.context(zones[0])
  }
  available(c: Crop) {
    return ripe(c, this.time, this.conditions)
  }
  wildlife: Wildlife
  collectionChanged = () => {}
  storageStatus = 'Session only'
  random = rng(187)
  notice = ''
  until = 0
  constructor(f: Forest, settings: Settings = {}) {
    this.forest = f
    this.finding = settings.lab ? undefined : settings.finding
    this.plants = plantForest(f)
    this.wildlife = new Wildlife(this, { ...settings, random: settings.random ?? rng(4) })
    this.wildlife.start()
    for (const [id, qty] of kit) this.bag.add(id, qty)
    for (const s of this.bag.stacks) this.bar.welcome(s.id)
    this.scatter()
  }
  get active() {
    return this.state.creatures.find((c) => c.uid === this.state.activeUid)
  }
  get quest() {
    return this.state.story.i < (this.rideable ? 4 : 3) ? game.currentStory(this.state) : null
  }
  // Riding needs a Barkhorn, either in the forest or already befriended.
  get rideable() {
    return !this.wildlife.rests('C002') || this.state.creatures.some((c) => c.id === 'C002')
  }
  get progress() {
    const q = this.quest
    return q ? Math.floor(game.questProgress(this.state, q, this.state.story.p)) + ' / ' + game.objTarget(q.obj) : ''
  }
  count(food: Food) {
    return this.bag.count(food)
  }
  toast(message: string) {
    this.notice = message
    this.until = this.time + 3
  }
  award(done: ReturnType<typeof game.checkQuests>) {
    for (const q of done) {
      const { items: gifts, ...reward } = q.reward as unknown as { items?: Record<string, number> } & Record<
        string,
        unknown
      >
      game.grantReward(this.state, reward)
      for (const [id, qty] of Object.entries(gifts ?? {})) this.spill(id, this.store(id, qty), this.p)
      this.toast(q.name + ' complete' + (q.reward.gear && this.rideable ? ' · Saddle unlocked' : ''))
    }
  }
  animal(id: Species, home: XZ, heading: number, timer: number, identity = this.wildlife.identity(id, home)): Animal {
    const phase = this.random() * tau,
      nature = natureFor(identity)
    const mind = nature && new Mind(identity.instanceId, nature, identity)
    return {
      ...motion(home),
      home: { ...home },
      id,
      heading,
      timer,
      phase,
      get trust() {
        return this.mind?.trust(local) ?? 0
      },
      target: null,
      flee: 0,
      mind,
      wits: wits(phase),
      identity,
      radius: registry[id].radius * identity.scale,
      lifetime: policy.lifetime,
      bornAt: this.time,
      lastNear: this.time,
      protectedUntil: 0,
    }
  }
  blocked(p: XZ, r: number) {
    return this.forest.colliders.some((t) => Math.abs(t.x - p.x) < r + t.r && dist(p, t) < r + t.r)
  }
  interact() {
    let best: Action | undefined,
      near = Infinity
    const check = (t: XZ, r: number, weight: number, action: Action) => {
      const d = dist(this.p, t)
      if (d < r && d + weight < near) {
        best = action
        near = d + weight
      }
    }
    const food = this.held?.food ? this.held : undefined
    for (const t of this.wild) {
      const def = CREATURES[t.id]
      if (registry[t.id].handFeed && t.mind && food)
        check(t, t.mind.nature.zones.hand, -1, { label: 'Offer ' + food.name + ' to ' + def.name, wild: t })
      if (!registry[t.id].handFeed)
        check(t, 3 + def.size * t.identity.scale * 1.2, -1, { label: 'Tame ' + def.name, wild: t })
    }
    const conditions = this.conditions
    for (const c of this.plants)
      if (Math.abs(this.p.x - c.x) < c.def.reach && ripe(c, this.time, conditions))
        check(c, c.def.reach, 0, { label: 'Gather ' + items[c.item as Food].name, crop: c })
    for (const d of this.drops)
      check(d, 1.8, 0, {
        label: 'Pick up ' + items[d.item as ItemId].name + (d.qty > 1 ? ' × ' + d.qty : ''),
        drop: d,
      })
    check(kai, 3.5, 0.5, { label: 'Talk to Ranger Kai', place: 'kai' })
    check({ x: 0, z: -7.5 }, 4.5, 0.5, { label: 'Portal Gate', place: 'gate' })
    return best as Action | undefined
  }
  gather(c: Crop) {
    if (!this.plants.includes(c) || dist(this.p, c) >= c.def.reach) return
    if (!this.available(c))
      return this.toast(
        c.readyAt > this.time ? 'This resource has already been harvested' : 'This resource is unavailable',
      )
    if (!this.discovered.has(c.key)) {
      this.discovered.add(c.key)
      this.finding?.({ type: 'resource', key: c.key, item: c.item, x: c.x, z: c.z, when: { ...c.def.when } })
    }
    const { min, max } = c.def
    const n =
      min +
      Math.floor(this.random() * (max - min + 1)) +
      (this.active?.id === 'C001' && ['F001', 'F002'].includes(c.item) ? 1 : 0)
    const left = this.store(c.item, n),
      got = n - left
    if (!got) return this.toast('Your backpack is full')
    this.spill(c.item, left, c) // never lose what did not fit
    harvestAt(c,this.time,local)
    this.state.stats.foraged += got
    game.addExp(this.state, 3)
    this.toast(
      '+' + got + ' ' + items[c.item as Food].name + (left ? ' · Backpack full, ' + left + ' left here' : ''),
    )
    this.award(game.questEvent(this.state, 'forage', { item: c.item, qty: got }))
  }
  spill(item: string, qty: number, at: XZ) {
    if (qty > 0) this.drops.push({ x: at.x, z: at.z, y: height(at.x, at.z), id: ++this.born, item, qty, by: 'world' })
  }
  // Take items out of the bag for good, and refresh the shortcuts.
  spend(id: string, qty = 1) {
    if (!this.bag.remove(id, qty)) return false
    this.bar.tidy()
    return true
  }
  tame(w: Animal, food: Food) {
    if (
      registry[w.id].handFeed ||
      !w.mind ||
      w.mind.busy ||
      w.mind.afraid ||
      !this.wild.includes(w) ||
      !items[food]?.food ||
      dist(this.p, w) > 3 + CREATURES[w.id].size * w.identity.scale * 1.2 ||
      !this.count(food) ||
      !this.wildlife.available(w, local)
    )
      return
    if (
      w.trust >= need(w.id) &&
      w.mind.safety >= w.mind.nature.feed.safety &&
      w.mind.stress < w.mind.nature.feed.stress
    )
      return this.attempt(w)
    const spec = registry[w.id]
    this.foodEvent(w, food, 'offered')
    const rating = preference(w.identity, food)
    const m = w.mind
    if (
      !accepts(w.identity, food) ||
      m.hunger < m.nature.hunger.full ||
      m.stress >= m.nature.feed.stress ||
      m.safety < m.nature.feed.safety
    ) {
      this.foodEvent(w, food, 'refused', !accepts(w.identity, food))
      return this.refuse(
        w,
        !accepts(w.identity, food) ? 'dislike' : m.hunger < m.nature.hunger.full ? 'full' : 'unsafe',
        food,
      )
    }
    const value = rating === 'favourite' ? gain(w.id, food) : effects[rating].trust
    if (this.random() < spec.refusal * (value > items[food].food!.value ? 0.5 : 1)) {
      this.foodEvent(w, food, 'refused')
      this.onMoment?.({ kind: 'refused', w, food })
      return this.toast(CREATURES[w.id].name + ' refused that snack')
    }
    if (!this.wildlife.reserve(w, local) || !this.spend(food)) return
    const before = w.trust
    w.mind.fed(local, this.time, food, false, value)
    this.foodEvent(w, food, 'accepted', true)
    this.onMoment?.({ kind: 'fed', w, food, trust: w.trust - before })
    if (w.trust < need(w.id)) return
    this.attempt(w)
  }
  private attempt(w: Animal) {
    if (!w.mind || !this.wildlife.reserve(w, local)) return
    const waiting = w.mind.prospect(local, this.time).wait > 0
    if (w.mind.attempt(local, this.time, this.random) === 'joined') this.join(w)
    else {
      if (!waiting) this.onMoment?.({ kind: 'failed', w })
      this.toast((waiting ? '' : CREATURES[w.id].name + ' is not ready to join you yet. ') + 'Give it a moment, then try B again')
    }
  }
  join(w: Animal) {
    const s = this.state
    if (
      w.ownerId ||
      s.creatures.some((c) => c.identity.instanceId === w.identity.instanceId) ||
      !this.wildlife.available(w, local) ||
      w.identity.debug !== this.wildlife.lab ||
      !this.wildlife.release(w)
    )
      return
    w.ownerId = local
    const rec: RecordData = {
      uid: s.nextUid++,
      id: w.id,
      bond: 1,
      bondExp: 0,
      identity: w.identity,
      ownerId: local,
      acquiredAt: this.wildlife.now(),
      emotions: w.mind?.snapshot(local) ?? { trust: w.trust },
    }
    s.creatures.push(rec)
    s.stats.tamed++
    game.addExp(s, registry[w.id].xp)
    this.wildlife.note(w, 'collected')
    this.onAffection?.(w,true)
    if (!this.partner && !this.chooseCompanionOnJoin) {
      const { x, y, z, heading } = w
      this.select(rec)
      Object.assign(this.partner!, { x, y, z, heading }) // it joins from where it stood
    } else this.collectionChanged()
    this.celebration = { w: this.active === rec ? this.partner! : w, from: this.time, until: this.time + 2.8 }
    this.onMoment?.({ kind: 'tamed', w, record: rec })
    this.toast(CREATURES[w.id].name + ' tamed!')
    this.award(game.questEvent(s, 'tame', { def: CREATURES[w.id] }))
  }
  recall() {
    this.stopPetting()
    this.celebration = undefined
    this.petBlend = 0
    this.riding = false
    this.boost = 0
    this.partner = undefined
    this.state.activeUid = null
    this.collectionChanged()
  }
  select(rec: RecordData) {
    if (!this.state.creatures.includes(rec)) return
    this.riding = false
    this.stopPetting()
    this.petBlend = 0
    this.state.activeUid = rec.uid
    this.partner = this.animal(rec.id, this.companionSpot(rec.identity), this.p.heading, 0, rec.identity)
    this.partner.ownerId = rec.ownerId
    this.partner.mind = undefined // a tamed partner already trusts its tamer
    this.bondClock = 0
    this.boost = 0
    this.collectionChanged()
  }
  private companionSpot(identity: Identity) {
    const radius = registry[identity.species].radius * identity.scale
    for (let i = 0; i < 32; i++) {
      const angle = Math.atan2(1.6, -1.2) + (i * tau) / 16
      const r = i < 16 ? 2 : 3.5
      const point = { x: this.p.x + r * Math.sin(angle), z: this.p.z + r * Math.cos(angle) }
      if (Math.max(Math.abs(point.x), Math.abs(point.z)) < bound && !this.blocked(point, radius)) return point
    }
    return { x: this.p.x, z: this.p.z }
  }
  bond(amount: number) {
    const rec = this.active
    if (!rec) return
    if (game.addBond(rec, amount)) this.toast(CREATURES[rec.id].name + ' · Bond ' + rec.bond)
    this.award(game.checkQuests(this.state))
    this.collectionChanged()
  }
  feed(food: Food) {
    const rec = this.active
    if (rec && !accepts(rec.identity, food)) return this.toast('Your partner declined that food')
    if (rec && items[food]?.food && this.spend(food)) this.bond(gain(rec.id, food))
  }
  // The wild creature the player is paying attention to.
  get focus() {
    let best: Animal | undefined,
      near = 10
    for (const w of this.wild) {
      const d = w.mind ? dist(w, this.p) : Infinity
      if (d < near) {
        near = d
        best = w
      }
    }
    return best
  }
  // What creatures can see in the player's hands.
  get showing() {
    const h = this.held
    return h && { id: h.id, food: !!h.food, lure: h.lure, threat: h.threat }
  }
  refuse(w: Animal, why: Why, food?: Food) {
    this.onMoment?.({ kind: food ? 'refused' : 'declined', w, why, food })
    this.toast(refusal(CREATURES[w.id].name, why))
  }
  petWild(w: Animal, brush = false) {
    const m = w.mind!,
      d = dist(w, this.p),
      verdict = m.mayPet(local, d, this.time)
    if (!verdict.ok) {
      this.refuse(w, verdict.why)
      // Reaching out to an unwilling creature is unwelcome. Bad timing is not.
      const rude = !['far', 'busy', 'cooldown'].includes(verdict.why)
      if (rude && d < m.nature.zones.pet + 0.5) m.pestered(local)
      return
    }
    if (!this.wildlife.reserve(w, local)) return
    m.busy = { kind: 'pet', player: local }
    this.petted = w
    this.brushing = brush
    this.petTime = m.nature.pet.time
  }
  stopPetting() {
    const m = this.petted?.mind
    if (this.petTime && m?.busy?.kind === 'pet') m.busy = null
    this.petTime = 0
  }
  // Offer the held food by hand. Nothing leaves the bag until it is eaten.
  offer(w = this.focus) {
    if (!w?.mind || !registry[w.id].handFeed || this.offered || this.riding || this.petTime) return
    const food = this.held
    if (!food?.food) return this.toast('Hold some food to offer it')
    this.foodEvent(w, food.id, 'offered')
    const verdict = w.mind.mayEat(local, dist(w, this.p), this.time, false, food.id)
    if (!verdict.ok) {
      this.foodEvent(w, food.id, 'refused', verdict.why === 'dislike')
      return this.refuse(w, verdict.why, food.id)
    }
    if (!this.wildlife.reserve(w, local)) return
    w.mind.busy = { kind: 'eat', player: local }
    this.offered = { w, food: food.id, left: w.mind.nature.feed.time }
    this.offerBlend = 0
  }
  // Leave one of the held item on the ground.
  setDown() {
    const def = this.held
    if (!def || this.riding || this.petTime || this.offered) return
    const stack = this.bag.stacks.find((s) => s.id === def.id)
    if (!stack || !this.drop(stack.slot!, 1)) return
    this.toast('You set down the ' + def.name + (def.food && this.focus ? '. Give it some space' : ''))
  }
  // ---- held items
  get held() {
    return this.riding ? undefined : this.bar.held
  }
  // Choose a hotbar slot. Choosing the held one again empties the hands.
  equip(slot: number | null) {
    if (slot !== null && !(slot in this.bar.slots)) return
    const before = this.bar.held?.id
    this.bar.selected = slot === this.bar.selected ? null : slot
    if (this.bar.held?.id === before) return
    this.cancel()
    this.useAt = 0
  }
  // Hold an item from the bag, giving it a shortcut if it has none.
  hold(id: string) {
    let slot = this.bar.slots.indexOf(id)
    if (slot < 0) {
      slot = this.bar.slots.indexOf(null)
      if (slot < 0) slot = this.bar.selected ?? 0
      if (!this.bar.assign(id, slot)) return false
    }
    if (this.bar.selected !== slot) this.equip(slot)
    return true
  }
  // Stop whatever the hands are doing. Rewards and items are untouched.
  cancel() {
    this.stopPetting()
    if (this.offered) {
      this.offered.w.mind!.busy = null
      this.offered = undefined
    }
  }
  wait(id: string) {
    const c = this.waits.get(id)
    return c && c.until > this.time ? (c.until - this.time) / c.total : 0
  }
  // Use the held item. Each behaviour decides whether anything is consumed.
  use() {
    const def = this.held
    if (!def || this.petTime || this.offered || this.time < this.useAt) return
    this.useAt = this.time + 0.3
    if (!this.bag.count(def.id)) return
    if (this.wait(def.id))
      return this.toast('Ready in ' + Math.ceil(this.waits.get(def.id)!.until - this.time) + ' s')
    if (def.use === 'feed') return this.serve(def.id)
    if (def.use === 'groom') return this.pet(true)
    if (def.use === 'light') {
      this.lit = !this.lit
      return this.toast(this.lit ? 'The lantern glows' : 'You snuff the lantern')
    }
    if (def.use === 'drink') {
      if (this.p.stamina > 95) return this.toast('You are not thirsty')
      this.p.stamina = 100
      this.toast('Refreshing! Stamina restored')
    } else return this.toast('Nothing to use the ' + def.name + ' on yet')
    if (def.cooldown) this.waits.set(def.id, { until: this.time + def.cooldown, total: def.cooldown })
  }
  // Give held food to whoever is closest: a wild creature or the partner.
  nearbyDiner() {
    const range = (w: Animal) =>
      registry[w.id].handFeed && w.mind
        ? w.mind.nature.zones.hand + 0.6
        : 3 + CREATURES[w.id].size * w.identity.scale * 1.2
    return this.wild.filter((w) => dist(w, this.p) < range(w)).sort((a, b) => dist(a, this.p) - dist(b, this.p))[0]
  }
  serve(food: Food) {
    const near = this.nearbyDiner()
    if (near && registry[near.id].handFeed) return this.offer(near)
    if (near) {
      const before = near.trust
      this.tame(near, food)
      if (near.trust > before && this.wild.includes(near))
        this.toast(CREATURES[near.id].name + ' ate it · Trust ' + near.trust + ' / ' + need(near.id))
      return
    }
    if (this.partner && dist(this.partner, this.p) < 5) {
      const name = CREATURES[this.partner.id].name
      this.toast(name + ' ate the ' + items[food].name + ' · +' + gain(this.partner.id, food) + ' bond')
      return this.feed(food)
    }
    this.toast('No creature is close enough to feed')
  }
  // ---- items in the world
  // Put part of a stack on the ground nearby. Fails without losing anything.
  placement() {
    if (!this.riding && this.p.grounded && this.drops.filter((d) => d.by !== 'world').length < 40)
      return this.clearing()
  }
  drop(slot: number, qty: number) {
    const stack = this.bag.at(slot),
      def = stack && itemOf(stack.id)
    if (!stack || !def || !Number.isInteger(qty) || qty < 1 || qty > stack.qty) return false
    if (def.keep) {
      this.toast(def.keep)
      return false
    }
    const at = this.placement()
    if (!at) {
      this.toast(this.riding ? 'Dismount to drop items' : 'There is no room to drop that here')
      return false
    }
    const id = stack.id
    if (!this.bag.take(slot, qty)) return false
    this.drops.push({ ...at, y: height(at.x, at.z), id: ++this.born, item: id, qty, by: local })
    this.bar.tidy()
    return true
  }
  clearing() {
    for (const r of [0.95, 1.4])
      for (const veer of [0, 0.6, -0.6, 1.2, -1.2, 2, -2, 3.1]) {
        const a = this.p.heading + veer,
          at = { x: this.p.x + Math.sin(a) * r, z: this.p.z + Math.cos(a) * r }
        const inside = Math.max(Math.abs(at.x), Math.abs(at.z)) < bound - 1
        if (inside && !this.blocked(at, 0.35) && !this.drops.some((d) => dist(d, at) < 0.45)) return at
      }
  }
  pickUp(d: Drop) {
    const i = this.drops.indexOf(d)
    if (i < 0 || dist(d, this.p) > 2.2) return
    const left = this.store(d.item, d.qty),
      got = d.qty - left
    if (!got) return this.toast('Your backpack is full')
    d.qty = left
    if (!left) this.drops.splice(i, 1)
    this.toast('+' + got + ' ' + items[d.item as ItemId].name + (left ? ' · Backpack full' : ''))
  }
  // Add to the bag, giving new kinds of item a shortcut. Returns the leftover.
  store(id: string, qty: number) {
    const fresh = !this.bag.count(id),
      left = this.bag.add(id, qty)
    if (fresh && left < qty) this.bar.welcome(id)
    return left
  }
  // A few windfalls to find: apples by oaks, wood by pines, stones by rocks.
  scatter() {
    const roll = rng(5150),
      f = this.forest
    const put = (item: ItemId, spots: XZ[], n: number, r: number, qty: number) => {
      const near = [...spots].sort((a, b) => dist(a, spawn) - dist(b, spawn))
      for (const t of near) {
        if (!n) return
        const a = roll() * tau,
          at = { x: t.x + Math.sin(a) * r, z: t.z + Math.cos(a) * r }
        if (
          this.blocked(at, 0.35) ||
          this.plants.some((c) => dist(c, at) < 3) ||
          Math.abs(at.x) > 85 ||
          Math.abs(at.z) > 85
        )
          continue
        this.drops.push({ ...at, y: height(at.x, at.z), id: ++this.born, item, qty, by: 'world' })
        n--
      }
    }
    put('apple', f.oaks, 12, 1.7, 2)
    put('wood', f.pines, 14, 1.5, 3)
    put('stone', f.rocks, 10, 2, 2)
  }
  eaten(w: Body, meal: Drop) {
    const i = this.drops.indexOf(meal)
    if (
      i < 0 ||
      meal.by === 'world' ||
      !itemOf(meal.item)?.food ||
      dist(w, meal) > 0.56 ||
      !w.mind?.mayEat(meal.by, dist(w, meal), this.time, true, meal.item).ok ||
      !this.wildlife.available(w as Animal, meal.by)
    )
      return
    if (!--meal.qty) this.drops.splice(i, 1)
    this.wildlife.protect(w as Animal)
    const before = w.mind!.trust(meal.by)
    w.mind!.fed(meal.by, this.time, meal.item, true)
    if (meal.by === local) {
      this.foodEvent(w as Animal, meal.item, 'accepted', true)
      this.onMoment?.({ kind: 'fed', w: w as Animal, food: meal.item as Food, trust: w.mind!.trust(local) - before })
    }
    if (meal.by === local)
      this.toast(CREATURES[(w as Animal).id].name + ' ate the ' + items[meal.item as ItemId].name)
  }
  feedWild(dt: number) {
    const o = this.offered
    if (!o) return
    const m = o.w.mind!,
      busy = m.busy?.kind === 'eat' && m.busy.player === local
    if (
      !busy ||
      this.held?.id !== o.food ||
      !this.wild.includes(o.w) ||
      this.riding ||
      dist(o.w, this.p) > m.nature.zones.hand + 0.6
    ) {
      if (busy) m.busy = null
      this.offered = undefined
      this.toast(CREATURES[o.w.id].name + ' left the food')
      return
    }
    o.left -= dt
    this.offerBlend += (1 - this.offerBlend) * clamp(dt * 8)
    if (this.p.speed < 0.05)
      this.p.heading = turn(this.p.heading, Math.atan2(o.w.x - this.p.x, o.w.z - this.p.z), dt * 8)
    if (o.left > 0) return
    this.offered = undefined
    if (
      !this.wildlife.available(o.w, local) ||
      !m.mayEat(local, dist(o.w, this.p), this.time, false, o.food).ok ||
      !this.spend(o.food)
    ) {
      m.busy = null
      return
    }
    const before = m.trust(local)
    m.fed(local, this.time, o.food)
    this.foodEvent(o.w, o.food, 'accepted', true)
    this.onMoment?.({ kind: 'fed', w: o.w, food: o.food, trust: m.trust(local) - before })
    this.toast(CREATURES[o.w.id].name + ' enjoyed the ' + items[o.food].name)
  }
  befriend(w = this.focus) {
    if (!w?.mind || this.riding || this.petTime || this.offered) return
    const verdict = w.mind.mayJoin(local, dist(w, this.p))
    if (verdict.ok) {
      this.attempt(w)
    } else this.refuse(w, verdict.why)
  }
  // Petting needs empty hands. Brushing follows the same consent rules.
  pet(brush = false) {
    if (this.petTime || this.offered) return
    if (this.held && !brush) return this.toast('Put away the ' + this.held.name + ' first · X')
    const wild = this.focus
    if (wild && !this.riding && this.p.grounded && (!this.partner || dist(wild, this.p) < 3.2))
      return this.petWild(wild, brush)
    if (!this.partner) return this.toast('Tame a creature first, then pet it')
    if (this.riding) return this.toast('Dismount to pet Barkhorn')
    if (!this.p.grounded) return
    if (dist(this.partner, this.p) > 7)
      return this.toast('Wait for ' + CREATURES[this.partner.id].name + ' to catch up')
    this.petted = this.partner
    this.brushing = brush
    this.petTime = petting.time
  }
  stroke(dt: number, interrupted: boolean) {
    const w = this.petted,
      m = w?.mind,
      rec = this.active
    if (this.petTime && w) {
      const willing = m
        ? m.busy?.kind === 'pet' && m.busy.player === local && this.wild.includes(w)
        : w === this.partner
      if (interrupted || this.riding || !willing || dist(w, this.p) > (m ? 3.5 : 8)) {
        if (!willing) this.toast(CREATURES[w.id].name + ' pulled away')
        this.stopPetting()
      } else {
        this.p.heading = turn(this.p.heading, Math.atan2(w.x - this.p.x, w.z - this.p.z), dt * 8)
        this.petTime = Math.max(0, this.petTime - dt)
        if (!this.petTime && m) {
          const before = m.trust(local)
          m.petted(local, this.time)
          this.onAffection?.(w,false)
          this.onMoment?.({ kind: 'petted', w, trust: m.trust(local) - before })
          this.toast(CREATURES[w.id].name + (this.brushing ? ' enjoys the brushing' : ' leans into your hand'))
        } else if (!this.petTime && rec) {
          this.onAffection?.(w,false)
          const earns = rec.bond < game.MAX_BOND && this.time >= (this.petReady.get(rec.uid) ?? 0)
          this.toast(CREATURES[rec.id].name + ' loved that' + (earns ? ' · +' + petting.bond + ' bond' : ''))
          if (earns) {
            this.petReady.set(rec.uid, this.time + petting.rest)
            this.bond(petting.bond)
          }
        }
      }
    }
    this.petBlend = this.riding ? 0 : this.petBlend + (Number(this.petTime > 0) - this.petBlend) * clamp(dt * 8)
    if (this.petBlend < 0.01) this.petBlend = 0
  }
  private mountIssue() {
    if (!this.partner || this.active?.id !== 'C002') return 'Choose Barkhorn as your partner first'
    if (this.active.bond < MOUNTS.C002.bond) return 'Feed Barkhorn to reach Bond 3'
    if (!this.state.gear.includes('I006')) return 'Finish Growing Bond for a saddle'
    if (dist(this.partner, this.p) > 7 || this.energy < 10) return 'Wait for Barkhorn to catch up and rest'
  }
  canMount() {
    return !this.mountIssue()
  }
  mount() {
    if (this.riding) {
      this.riding = false
      this.boost = 0
      return
    }
    const issue = this.mountIssue()
    if (issue) return this.toast(issue)
    this.riding = true
    this.state.stats.ridden++
  }
  sprint() {
    if (!this.riding) return this.toast('Ride Barkhorn to use Forest Sprint')
    if (this.cooldown > 0) return this.toast('Ready in ' + Math.ceil(this.cooldown) + ' s')
    this.boost = 3
    this.cooldown = ABILITIES.C002.cd
  }
  update(dt: number, keys: Set<string>, jump: boolean, stick?: { side: number; front: number; sprint: boolean }) {
    this.time += dt
    this.boost = Math.max(0, this.boost - dt)
    this.cooldown = Math.max(0, this.cooldown - dt)
    const p = this.p,
      yaw = this.cam.yaw
    const side =
      (stick?.side ?? 0) +
      Number(keys.has('KeyD') || keys.has('ArrowRight')) -
      Number(keys.has('KeyA') || keys.has('ArrowLeft'))
    const front =
      (stick?.front ?? 0) +
      Number(keys.has('KeyW') || keys.has('ArrowUp')) -
      Number(keys.has('KeyS') || keys.has('ArrowDown'))
    const len = Math.hypot(side, front)
    const x = (Math.cos(yaw) * side - Math.sin(yaw) * front) / Math.max(1, len)
    const z = (-Math.sin(yaw) * side - Math.cos(yaw) * front) / Math.max(1, len)
    this.stroke(dt, !!len || jump)
    p.sprint =
      !!len &&
      (stick?.sprint || keys.has('ShiftLeft') || keys.has('ShiftRight')) &&
      (this.riding ? this.energy > 0 : p.stamina > 1)
    const speed =
      (this.riding ? 7.5 * MOUNTS.C002.speed : this.soft && !p.sprint ? 2 : 6) *
      (p.sprint ? (this.riding ? 1.45 : 1.6) : 1) *
      (this.boost ? 1.6 : 1)
    p.stamina = clamp(
      p.stamina + dt * (p.sprint && !this.riding ? -18 : this.partner?.id === 'C002' ? 32 : 16),
      0,
      100,
    )
    this.energy = clamp(this.energy + dt * (this.riding ? (len ? (p.sprint ? -5 : -1) : 0) : 6), 0, 100)
    if (!this.energy && this.riding) this.mount()
    const acc = clamp(dt * (p.grounded ? 14 : 4))
    p.vx += (x * speed - p.vx) * acc
    p.vz += (z * speed - p.vz) * acc
    if (len) p.heading = turn(p.heading, Math.atan2(x, z), dt * 12)
    if (jump && p.grounded) {
      p.vy = this.riding ? 10 : 9
      p.grounded = false
    }
    p.vy -= 25 * dt
    const oldX = p.x,
      oldZ = p.z
    p.x += p.vx * dt
    p.z += p.vz * dt
    p.y += p.vy * dt
    for (const t of this.forest.colliders) {
      const r = t.r + (this.riding && this.partner ? 0.8 * this.partner.identity.scale : 0.4)
      if (Math.abs(t.x - p.x) > r || p.y > t.top) continue
      const d = dist(p, t)
      if (d < r) {
        p.x = t.x + (d ? ((p.x - t.x) * r) / d : r)
        p.z = t.z + (d ? ((p.z - t.z) * r) / d : 0)
      }
    }
    p.x = clamp(p.x, -bound, bound)
    p.z = clamp(p.z, -bound, bound)
    const floor = height(p.x, p.z)
    p.grounded = p.y <= floor || (p.grounded && p.vy <= 0 && p.y - floor < 0.6)
    if (p.grounded) {
      p.y = floor
      p.vy = 0
    }
    const moved = Math.hypot(p.x - oldX, p.z - oldZ)
    p.speed = clamp(moved / dt / 6)
    if (this.riding) {
      this.state.stats.rideDist += moved
      this.award(game.questEvent(this.state, 'ride', { distance: moved }))
    }
    if (p.sprint || this.riding) this.soft = false
    this.players = [
      { id: local, x: p.x, z: p.z, vx: p.vx, vz: p.vz, soft: this.soft, held: this.showing },
      ...this.visitors,
    ]
    this.feedWild(dt)
    if (this.celebration && (this.time >= this.celebration.until || dist(p, this.celebration.w) > 6))
      this.celebration = undefined
    for (const w of this.wild)
      if (w === this.petted && this.petTime) this.nestle(w, dt)
      else live(this, w, this.players, dt, registry[w.id].handFeed ? undefined : () => this.wander(w, dt))
    if (this.partner) this.follow(this.partner, dt)
    this.wildlife.tick()
  }
  wander(w: Animal, dt: number) {
    const d = dist(w, this.p)
    w.timer -= dt
    w.flee -= dt
    w.speed = 0
    const profile = personalities[w.identity.personality]
    const awareness = w.identity.traits.includes('Observant') ? 1.2 : 1
    if (w.id === 'C002' && d < 8 * profile.sensitivity * awareness && (this.p.sprint || this.riding) && w.flee <= 0) {
      const a = Math.atan2(w.x - this.p.x, w.z - this.p.z)
      w.target = { x: w.x + Math.sin(a) * 12, z: w.z + Math.cos(a) * 12 }
      w.flee = w.identity.traits.includes('Calm') ? 1.48 : 1.8
    } else if (w.flee <= 0 && d < 5 * awareness * profile.space) {
      w.heading = turn(w.heading, Math.atan2(this.p.x - w.x, this.p.z - w.z), dt * 5)
      return
    }
    if (!w.target && w.timer <= 0) {
      const a = this.random() * tau,
        r = 3 + this.random() * 10
      w.target = { x: w.home.x + Math.cos(a) * r, z: w.home.z + Math.sin(a) * r }
      w.timer = (3 + this.random() * 7) / profile.curiosity
    }
    if (!w.target) return
    const a = Math.atan2(w.target.x - w.x, w.target.z - w.z)
    const speed = CREATURES[w.id].spd * (w.identity.traits.includes('Energetic') ? 1.12 : 1) * (w.flee > 0 ? 2.3 : 1)
    const dest = { x: w.x + Math.sin(a) * speed * dt, z: w.z + Math.cos(a) * speed * dt }
    if (
      dist(w, w.target) < 0.35 ||
      this.blocked(dest, w.radius) ||
      Math.max(Math.abs(dest.x), Math.abs(dest.z)) > 88
    ) {
      w.target = null
      return
    }
    w.speed = clamp(speed / 3)
    w.heading = turn(w.heading, a, dt * 6)
    w.x = dest.x
    w.z = dest.z
    w.y = height(w.x, w.z)
  }
  // Follow and petting use the same scaled clearance as free movement.
  private approach(w: Animal, x: number, z: number, d: number, speed: number, dt: number) {
    w.speed = 0
    if (!speed) return
    const step = Math.min(1, (speed * dt) / (d || 1))
    const dx = x * step,
      dz = z * step
    const tryStep = (x: number, z: number) => {
      if (Math.max(Math.abs(x), Math.abs(z)) > bound || this.blocked({ x, z }, w.radius)) return false
      w.x = x
      w.z = z
      w.y = height(x, z)
      w.speed = clamp(speed / 4)
      return true
    }
    if (!tryStep(w.x + dx, w.z + dz) && !(dx && tryStep(w.x + dx, w.z))) tryStep(w.x, w.z + dz)
  }
  // Come up to the player, nose first, for petting.
  nestle(w: Animal, dt: number) {
    if (w.mind) {
      live(this, w, this.players, dt) // it keeps noticing other threats
      if (!w.mind.busy) return
    }
    const p = this.p,
      a = Math.atan2(p.x - w.x, p.z - w.z)
    const gap = reach[w.id] + (w.identity.scale - 1) * (w.id === 'C001' ? 0.25 : 0.56)
    const x = p.x - Math.sin(a) * gap - w.x,
      z = p.z - Math.cos(a) * gap - w.z
    const d = Math.hypot(x, z)
    const speed = d > 0.06 ? Math.min(d * 5, w.mind ? 2 : 8) : 0
    this.approach(w, x, z, d, speed, dt)
    w.heading = turn(w.heading, a, dt * 8)
  }
  follow(w: Animal, dt: number) {
    const p = this.p
    if (this.riding) {
      w.x = p.x
      w.y = p.y
      w.z = p.z
      w.heading = p.heading
      w.speed = p.speed
    } else if (this.petTime && this.petted === w) {
      this.nestle(w, dt)
    } else if (this.celebration?.w === w) {
      w.speed = 0
      w.heading = turn(w.heading, Math.atan2(p.x - w.x, p.z - w.z), dt * 8)
    } else {
      const s = Math.sin(p.heading),
        c = Math.cos(p.heading)
      const gap = 2.4 + (w.identity.scale - 1) * 0.75
      let x = p.x - s * gap + c * 1.3 - w.x,
        z = p.z - c * gap - s * 1.3 - w.z
      // While the player keeps a wild creature company, wait on the other side
      // of the view, not between them and the camera.
      const met = p.speed < 0.08 && !this.petTime ? (this.celebration?.w ?? this.focus) : undefined
      if (met && dist(met, p) < 6) {
        const a = Math.cos(this.cam.yaw),
          b = -Math.sin(this.cam.yaw),
          side = (met.x - p.x) * a + (met.z - p.z) * b > 0 ? -gap : gap
        x = p.x + a * side - w.x
        z = p.z + b * side - w.z
      }
      const d = Math.hypot(x, z)
      const speed = d > 0.56 ? Math.min(d * 2.5, 13) : 0
      this.approach(w, x, z, d, speed, dt)
      if (dist(p, w) > 15) {
        const spot = this.companionSpot(w.identity)
        Object.assign(w, spot, { y: height(spot.x, spot.z) })
      }
      if (speed) w.heading = turn(w.heading, Math.atan2(x, z), dt * 8)
    }
    if (!this.riding || p.speed > 0.2) this.bondClock += dt
    if (this.bondClock > (this.riding ? 3 : 8)) {
      this.bondClock = 0
      this.bond(1)
    }
  }
}
