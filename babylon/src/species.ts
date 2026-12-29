// Shared simulation data, with no renderer or browser dependency.
import { CREATURES, TAMING } from '../../js/data.js'
import { natures, type PersonalityId } from './temperament'
export type Species = 'C001' | 'C002' | 'C003'
export const ranks = {
  Common: '#626762',
  Uncommon: '#307340',
  Rare: '#275c9e',
  Epic: '#77409a',
  Legendary: '#8d5700',
  Mythical: '#ac2353',
}
export type Rank = keyof typeof ranks
export type Context = {
  region: string
  zone: string
  time: 'day' | 'night'
  weather?: string
  season?: string
  event?: string
  feature?: string
  lure?: string
  milestone?: string
}
export type Rule = Partial<Context>
export const eligible = (when: Rule | undefined, c: Context) =>
  !when || Object.entries(when).every(([key, value]) => c[key as keyof Context] === value)
export type Weighted<T> = { value: T; weight: number }
export function weighted<T>(choices: readonly Weighted<T>[], random: () => number): T | undefined {
  const valid = choices.filter((c) => c.weight > 0 && Number.isFinite(c.weight))
  const total = valid.reduce((n, c) => n + c.weight, 0)
  if (!total) return
  let r = random() * total
  for (const row of valid) if ((r -= row.weight) < 0) return row.value
  return valid[valid.length - 1].value
}
export const sizes = [
  { value: 'Tiny', weight: 2, scale: 0.75, rarity: 'Rare' },
  { value: 'Small', weight: 18, scale: 0.9, rarity: 'Uncommon' },
  { value: 'Normal', weight: 60, scale: 1, rarity: 'Common' },
  { value: 'Large', weight: 18, scale: 1.12, rarity: 'Uncommon' },
  { value: 'Giant', weight: 2, scale: 1.3, rarity: 'Rare' },
] as const
export type Size = (typeof sizes)[number]['value']
export const traits = [
  { value: 'none', weight: 70, rarity: 'Common' },
  { value: 'Energetic', weight: 14, rarity: 'Uncommon' },
  { value: 'Calm', weight: 11, rarity: 'Uncommon' },
  { value: 'Observant', weight: 5, rarity: 'Rare' },
] as const
export type Trait = Exclude<(typeof traits)[number]['value'], 'none'>
export type Look = {
  value: string
  name: string
  species: Species
  rarity: Rank
  weight: number
  available: boolean
  when?: Rule
  palette?: [number, number, number]
  texture?: string
  effect?: string
}
function normal(species: Species, weight = 100): Look {
  return { value: 'normal', name: 'Normal', species, rarity: 'Common', weight, available: true }
}
const coat = (name: string, rarity: Rank, weight: number, palette: Look['palette'], when?: Rule): Look => ({
  value: name.toLowerCase(),
  name,
  species: 'C001',
  rarity,
  weight,
  palette,
  when,
  available: true,
})
const leafCoats = [
  normal('C001', 95),
  coat('Golden', 'Rare', 2, [0xe9a228, 0xffdf76, 0xb25a18]),
  coat('Albino', 'Rare', 1.5, [0xfbeeea, 0xfffcfc, 0xd86c83]),
  coat('Shadow', 'Epic', 1, [0x393855, 0x847da4, 0x242539]),
  coat('Blossom', 'Epic', 0.5, [0xee869f, 0xffc9cf, 0xb14474]),
  coat('Moonlight', 'Legendary', 3, [0x669bdc, 0xb5f3ff, 0x5357aa], {
    region: 'forest',
    zone: 'hollow',
    time: 'night',
  }),
]
function definition(
  id: Species,
  max: number,
  weight: number,
  range: [number, number],
  habitats: string[],
  profiles: Partial<Record<PersonalityId, number>>,
  looks: Look[],
  rarity: Rank = CREATURES[id].rarity as Rank,
) {
  const nature = natures[id],
    handFeed = id === 'C001'
  const base = CREATURES[id]
  // The legacy balance sheet has five rows. A future Mythical species
  // inherits the top row until it receives its own snack tuning.
  const tuning = rarity === 'Mythical' ? 'Legendary' : rarity
  return {
    id,
    name: base.name,
    description: base.species,
    rarity,
    model: id,
    materials: base.colors,
    handFeed,
    animations: handFeed ? ['pose', 'feel', 'delight'] : ['pose', 'delight'],
    max,
    weight,
    range,
    habitats,
    profiles: Object.entries(profiles).map(([value, weight]) => ({ value: value as PersonalityId, weight })),
    looks,
    nature,
    when: { region: base.biome } as Rule,
    preferred: nature.tastes.favourite,
    threshold: nature.tame.trust,
    foodThreshold: TAMING.threshold[tuning],
    refusal: TAMING.refuse[tuning],
    xp: TAMING.exp[tuning],
    radius: id === 'C002' ? 0.62 : 0.42,
  }
}
export const registry = {
  C001: definition(
    'C001',
    14,
    45,
    [0.75, 1.3],
    ['trail', 'grove', 'ridge', 'hollow'],
    { timid: 36, curious: 28, playful: 12, affectionate: 10, independent: 7, proud: 2, adventurous: 5 },
    leafCoats,
  ),
  C002: definition(
    'C002',
    6,
    20,
    [0.92, 1.08],
    ['grove', 'ridge', 'hollow'],
    { proud: 26, independent: 24, adventurous: 20, timid: 15, curious: 15 },
    [normal('C002')],
  ),
  C003: definition(
    'C003',
    12,
    35,
    [0.8, 1.24],
    ['trail', 'grove', 'ridge', 'hollow'],
    { curious: 26, playful: 24, affectionate: 20, independent: 20, timid: 10 },
    [normal('C003')],
  ),
}
// Left out of the live game for now. Their models, rules and any already
// befriended ones remain. Remove an entry to bring that creature back.
export const resting: Species[] = ['C002', 'C003']
export function appearances(id: Species, c: Context) {
  return registry[id].looks.filter((a) => a.available && eligible(a.when, c) && a.weight > 0)
}
export function sizeScale(id: Species, size: Size) {
  const s = sizes.find((t) => t.value === size)!.scale,
    [min, max] = registry[id].range
  // Preserve all five distinct categories even on the rideable skeleton.
  return s < 1 ? 1 - ((1 - s) * (1 - min)) / 0.25 : 1 + ((s - 1) * (max - 1)) / 0.3
}
export type Identity = {
  alternate?: boolean
  instanceId: string
  species: Species
  speciesRarity: Rank
  appearance: string
  appearanceRarity: Rank
  size: Size
  scale: number
  sizeRarity: Rank
  personality: PersonalityId
  traits: Trait[]
  traitRarity: Rank
  origin: Context & { x: number; z: number }
  spawnedAt: number
  debug: boolean
}
export type Overrides = Partial<Pick<Identity, 'appearance' | 'personality' | 'size'>>
export function roll(id: Species, c: Context, random: () => number, forced: Overrides = {}) {
  const spec = registry[id],
    options = appearances(id, c)
  const appearance = forced.appearance ?? weighted(options, random)
  const look = options.find((a) => a.value === appearance)
  // Pick once, even when there are many candidates.
  const size = forced.size ?? weighted(sizes, random)!
  const personality = forced.personality ?? weighted(spec.profiles, random)!
  const trait = weighted(traits, random)!
  const type = sizes.find((t) => t.value === size)
  if (!look || !type || !spec.profiles.some((t) => t.value === personality)) throw Error('Ineligible encounter')
  return {
    species: id,
    speciesRarity: spec.rarity,
    appearance: look.value,
    appearanceRarity: look.rarity,
    size,
    scale: sizeScale(id, size),
    sizeRarity: type.rarity,
    personality,
    traits: trait === 'none' ? [] : ([trait] as Trait[]),
    traitRarity: traits.find((t) => t.value === trait)!.rarity,
  }
}
export function natureFor(i: Identity) {
  const n = registry[i.species].nature
  if (!n) return
  const reach = (i.scale - 1) * 0.54
  return {
    ...n,
    personality: i.personality,
    zones: {
      ...n.zones,
      pet: n.zones.pet + reach,
      hand: n.zones.hand + reach,
      personal: n.zones.personal + reach,
      aware: n.zones.aware + (i.traits.includes('Observant') ? 2 : 0),
    },
    stress: { ...n.stress, recover: n.stress.recover * (i.traits.includes('Calm') ? 1.18 : 1) },
    move: { ...n.move, stroll: n.move.stroll * (i.traits.includes('Energetic') ? 1.12 : 1) },
  }
}
