import { ITEMS } from '../../js/data.js'

// Every item, as plain data. Rendering, UI and rules look things up here.
export type Harvest =
  'mushroom' | 'honey' | 'glowshroom' | 'shadowberry' | 'moonberry' | 'golden' | 'spirit' | 'moonflower'
export type ItemId = Harvest | 'F001' | 'F002' | 'apple' | 'flask' | 'brush' | 'lantern' | 'wood' | 'stone'
export type Category = 'Creature food' | 'Creature care' | 'Tool' | 'Resource'
export type Hold = {
  pose: 'cup' | 'grip' | 'hang' // how the arm carries it
  at: [number, number, number] // offset from the palm, which always stays upright
  turn: [number, number, number]
  scale: number
}
export type Item = {
  id: ItemId
  name: string
  about: string
  category: Category
  rarity: string
  stack: number
  icon: string // symbol in index.html
  model: ItemId // shape in wares.ts
  equip: boolean
  consumable: boolean
  keep?: string // why it cannot be dropped, if it cannot
  hold: Hold
  use: 'feed' | 'drink' | 'groom' | 'light' | 'none'
  cooldown?: number
  lure: number // 0 to 1, how interesting it is to creatures
  threat: number // 0 to 1, how alarming it is to creatures that do not know the player
  food?: { value: number; prefers: string; kind?: string; radius?: number }
}
const food = (id: 'F001' | 'F002') => {
  const { name, rarity, bond, prefers } = ITEMS[id]
  return {
    id,
    name,
    rarity,
    model: id,
    category: 'Creature food' as const,
    stack: 99,
    equip: true,
    consumable: true,
    use: 'feed' as const,
    threat: 0,
    food: { value: bond, prefers },
  }
}
function harvest(id: Harvest, name: string, rarity: string, about: string, lure: number): Item {
  return {
    ...food('F001'),
    id,
    name,
    rarity,
    about,
    lure,
    icon: id,
    model: id,
    stack: rarity === 'Rare' ? 20 : 50,
    hold: { pose: 'cup', at: [0, 0.02, 0.07], turn: [0, 0.4, 0], scale: 1.16 },
    food: { value: 10, prefers: '' },
  }
}
export const items: Record<ItemId, Item> = {
  mushroom: harvest('mushroom', 'Forest Mushroom', 'Common', 'A nutty brown cap from the woodland floor.', 0.55),
  honey: harvest('honey', 'Wild Honey', 'Uncommon', 'Sweet honeycomb found on low oak branches.', 0.95),
  glowshroom: harvest('glowshroom', 'Glowshroom', 'Uncommon', 'A cool luminous cap found after dark.', 0.72),
  shadowberry: harvest('shadowberry', 'Shadowberry', 'Rare', 'Tart purple berries growing in deep shade.', 0.82),
  moonberry: harvest('moonberry', 'Moonberry', 'Rare', 'Silver-blue berries from moonlit clearings.', 0.88),
  golden: harvest('golden', 'Golden Fruit', 'Rare', 'A sun-warm fruit hidden in the western hollow.', 1),
  spirit: harvest('spirit', 'Spirit Blossom', 'Rare', 'Pink petals with a delicate scent from Pine Ridge.', 0.8),
  moonflower: harvest('moonflower', 'Moonblossom', 'Rare', 'A silver bloom that opens at night in the hollow.', 0.9),
  F001: {
    ...food('F001'),
    about: 'Ripe wild berries. Leafbuns can smell them from across a meadow.',
    icon: 'berry',
    hold: { pose: 'cup', at: [0, 0.02, 0.07], turn: [0, 0.4, 0], scale: 1.25 },
    lure: 1,
  },
  F002: {
    ...food('F002'),
    about: 'A crisp carrot-like root, still smelling of earth.',
    icon: 'carrot',
    hold: { pose: 'grip', at: [0.02, -0.16, 0.04], turn: [0, -0.25, 0.08], scale: 1.25 },
    lure: 0.7,
  },
  apple: {
    id: 'apple',
    name: 'Apple',
    about: 'A windfall from under the oaks. Shy creatures may not know what it is.',
    category: 'Creature food',
    rarity: 'Common',
    stack: 99,
    icon: 'apple',
    model: 'apple',
    equip: true,
    consumable: true,
    hold: { pose: 'cup', at: [0, 0.03, 0.08], turn: [0, 0.5, 0], scale: 1.05 },
    use: 'feed',
    lure: 0.7,
    threat: 0,
    food: { value: 11, prefers: '' },
  },
  flask: {
    id: 'flask',
    name: 'Water Flask',
    about: 'Cool spring water. A sip restores your stamina.',
    category: 'Tool',
    rarity: 'Common',
    stack: 1,
    icon: 'flask',
    model: 'flask',
    equip: true,
    consumable: false,
    hold: { pose: 'grip', at: [0, -0.06, 0.09], turn: [0.12, 0, 0], scale: 1 },
    use: 'drink',
    cooldown: 20,
    lure: 0,
    threat: 0,
  },
  brush: {
    id: 'brush',
    name: 'Grooming Brush',
    about: 'Soft bristles for a creature that trusts you. Strangers find it odd.',
    category: 'Creature care',
    rarity: 'Common',
    stack: 1,
    icon: 'brush',
    model: 'brush',
    equip: true,
    consumable: false,
    keep: 'Ranger Kai lent you this brush. Keep it safe.',
    hold: { pose: 'grip', at: [0, 0.02, 0.12], turn: [0.1, 0, 0], scale: 1 },
    use: 'groom',
    lure: 0,
    threat: 0.35,
  },
  lantern: {
    id: 'lantern',
    name: 'Lantern',
    about: 'A brass trail lantern. Use it to light or snuff the flame.',
    category: 'Tool',
    rarity: 'Common',
    stack: 1,
    icon: 'lantern',
    model: 'lantern',
    equip: true,
    consumable: false,
    hold: { pose: 'hang', at: [0, -0.46, 0.05], turn: [0, 0, 0], scale: 1 },
    use: 'light',
    lure: 0,
    threat: 0.1,
  },
  wood: {
    id: 'wood',
    name: 'Wood',
    about: 'Dry fallen branches. Useful for building one day.',
    category: 'Resource',
    rarity: 'Common',
    stack: 99,
    icon: 'wood',
    model: 'wood',
    equip: true,
    consumable: false,
    hold: { pose: 'grip', at: [0, 0, 0.1], turn: [0, 0.5, 0], scale: 0.85 },
    use: 'none',
    lure: 0,
    threat: 0.15,
  },
  stone: {
    id: 'stone',
    name: 'Stone',
    about: 'A smooth, heavy stone. Useful for building one day.',
    category: 'Resource',
    rarity: 'Common',
    stack: 99,
    icon: 'stone',
    model: 'stone',
    equip: true,
    consumable: false,
    hold: { pose: 'cup', at: [0, 0.03, 0.08], turn: [0, 0, 0], scale: 0.85 },
    use: 'none',
    lure: 0,
    threat: 0.25,
  },
}
for (const def of Object.values(items))
  if (def.food) {
    def.food.kind =
      def.id === 'honey'
        ? 'Honey'
        : def.id.includes('shroom')
          ? 'Fungus'
          : ['spirit', 'moonflower'].includes(def.id)
            ? 'Flower'
            : def.id === 'F002'
              ? 'Root'
              : 'Fruit'
    def.food.radius = 6 + 7 * def.lure
  }
export const itemOf = (id: string): Item | undefined => (Object.hasOwn(items, id) ? items[id as ItemId] : undefined)
export const categories: Category[] = ['Creature food', 'Creature care', 'Tool', 'Resource']
export const pack = { slots: 24, hotbar: 8 }
// What a new tamer carries besides the food in the shared starting state.
export const kit: [ItemId, number][] = [
  ['apple', 3],
  ['flask', 1],
  ['brush', 1],
  ['lantern', 1],
]
