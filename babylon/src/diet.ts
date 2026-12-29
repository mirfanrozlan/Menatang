import type { Identity, Species } from './species'
import { itemOf, type ItemId } from './items'
export const effects = {
  favourite: { trust: 15, hunger: 30, bonus: 15 },
  loved: { trust: 10, hunger: 25, bonus: 10 },
  liked: { trust: 6, hunger: 20, bonus: 5 },
  neutral: { trust: 2, hunger: 15, bonus: 0 },
  disliked: { trust: 0, hunger: 5, bonus: 0 },
  refused: { trust: 0, hunger: 0, bonus: 0 },
}
export type Preference = keyof typeof effects
type Profile = Partial<Record<ItemId, Preference>>
export const diets: Record<Species, Profile> = {
  C001: { F001: 'liked', F002: 'liked', mushroom: 'disliked', glowshroom: 'refused', moonflower: 'liked' },
  C002: { F001: 'favourite', apple: 'loved', F002: 'liked', shadowberry: 'refused', spirit: 'liked' },
  C003: { F001: 'favourite', F002: 'favourite', mushroom: 'loved', glowshroom: 'liked', spirit: 'disliked' },
}
export const pairs: Record<string, [ItemId, ItemId]> = {
  normal: ['F001', 'F002'],
  golden: ['golden', 'honey'],
  albino: ['F002', 'apple'],
  shadow: ['shadowberry', 'glowshroom'],
  moonlight: ['moonberry', 'F001'],
  blossom: ['spirit', 'apple'],
}
export type Palate = Pick<Identity, 'species' | 'appearance' | 'alternate'>
export function preference(p: Palate, id: string): Preference {
  const food = itemOf(id)
  if (!food?.food) return 'refused'
  const pair = p.species === 'C001' ? pairs[p.appearance] : undefined
  if (pair?.includes(food.id)) return pair[p.alternate ? 1 : 0] === id ? 'favourite' : 'loved'
  return diets[p.species][food.id] ?? 'neutral'
}
export function accepts(p: Palate, id: string) {
  return effects[preference(p, id)].trust > 0
}
export type Finding =
  | { type: 'resource'; key: string; item: ItemId; x: number; z: number; when: object }
  | {
      type: 'offered' | 'accepted' | 'refused'
      instance: string
      species: Species
      appearance: string
      food: string
      preference?: Preference
    }

export const tuning = {
  base: { C001: 73, C002: 69, C003: 75 },
  perTrust: 1.2,
  safety: 0.35,
  stress: 0.45,
  guarantee: 10,
  retry: 6,
  maxFailures: 2,
  window: 45,
}
export function chance(
  id: Species,
  trustAbove: number,
  safety: number,
  stress: number,
  bonus: number,
  failures: number,
) {
  if (trustAbove < 0) return 0
  if (trustAbove >= tuning.guarantee || failures >= tuning.maxFailures) return 1
  const score =
    tuning.base[id] + trustAbove * tuning.perTrust + (safety - 50) * tuning.safety - stress * tuning.stress + bonus
  return Math.max(0, Math.min(1, score / 100))
}
