import { dist, height, rng, tau, spawn, kai, type Forest, type Spot } from './layout'
import { eligible, weighted, type Rule, type Context } from './species'
import { items, type ItemId } from './items'
const spec = (
  item: ItemId,
  zone: string,
  min: number,
  max: number,
  seconds: number,
  cap: number,
  night = false,
  weight = 1,
) => {
  const food = items[item]
  return {
    id: 'plant-' + item,
    name: food.name,
    description: food.about,
    rarity: food.rarity,
    category: 'Forage',
    policy: 'shared' as 'shared' | 'player',
    item,
    zone,
    model: item,
    depleted: ['F001', 'shadowberry', 'moonberry'].includes(item) ? 'leaves' : 'empty',
    min,
    max,
    seconds,
    cap,
    weight,
    reach: 2.6,
    when: { region: 'forest', zone, ...(night ? { time: 'night' } : {}) } as Rule,
  }
}
export const resources = [
  spec('F001', 'trail', 2, 5, 120, 16),
  spec('F002', 'trail', 1, 3, 180, 8),
  spec('apple', 'oak', 1, 4, 180, 7, false, 3),
  spec('mushroom', 'shade', 1, 3, 180, 9, false, 4),
  spec('honey', 'oak', 1, 2, 300, 4, false, 2),
  spec('glowshroom', 'shade', 1, 3, 300, 6, true, 2),
  spec('shadowberry', 'shade', 1, 2, 480, 4),
  spec('moonberry', 'clearing', 1, 2, 480, 4, true),
  spec('golden', 'hidden', 1, 1, 600, 2),
  spec('spirit', 'glade', 1, 2, 600, 3),
  spec('moonflower', 'hidden', 1, 1, 600, 2, true),
]
export type Plant = Spot & {
  key: string
  item: ItemId
  def: (typeof resources)[number]
  readyAt: number
  deadlines?: Map<string,number>
  anchor?: Spot
}
export function harvestAt(p:Plant,now:number,player:string){
 const due=now+p.def.seconds
 if(p.def.policy==='shared')p.readyAt=due
 else (p.deadlines??=new Map()).set(player,due)
}
export const ripe = (p: Plant, time: number, ctx: Context, player='local') =>
  time >= (p.def.policy==='shared'?p.readyAt:p.deadlines?.get(player)??0) && eligible(p.def.when, { ...ctx, zone: p.def.zone })
// Stable site plan. The same seed recreates the same nodes even across phase changes.
export function plantForest(f: Forest) {
  const r = rng(977),
    out: Plant[] = []
  function add(def: (typeof resources)[number], point: Spot, anchor?: Spot) {
    const key = def.id + '-' + out.filter((p) => p.item === def.item).length
    out.push(Object.assign(point, { def, key, item: def.item, readyAt: 0, anchor }))
  }
  for (const c of f.crops) {
    for (let i = 0; i < 128; i++) {
      const x = c.x + Math.sin(2.4 * i) * i * 0.055,
        z = c.z + Math.cos(2.4 * i) * i * 0.055
      if (f.colliders.some((t) => dist(t, { x, z }) < t.r + 0.75) || out.some((t) => dist(t, { x, z }) < 2)) continue
      if (i) Object.assign(c, { original: { x: c.x, z: c.z }, x, z, y: height(x, z) })
      break
    }
    add(
      resources.find((d) => d.item === c.item)!,
      c,
    )
  }
  const woodland = [...f.pines, ...f.oaks]
  const queue = resources.slice(2).map((value) => ({ value, weight: value.weight, left: value.cap }))
  while (queue.length) {
    const def = weighted(queue, r)!,
      entry = queue.find((t) => t.value === def)!
    if (!--entry.left) queue.splice(queue.indexOf(entry), 1)
    for (let n = 0; n < 500; n++) {
      const trees = def.zone === 'oak' ? f.oaks : woodland
      const tree = trees[Math.floor(r() * trees.length)]
      const anchor = ['oak', 'shade'].includes(def.zone) ? tree : undefined
      const center =
        anchor ??
        (def.zone === 'hidden' ? { x: -39, z: -38 } : def.zone === 'glade' ? { x: 33, z: -30 } : { x: -30, z: 16 })
      const a = r() * tau,
        d = anchor ? 1.42 * tree.s + 0.25 : Math.sqrt(r()) * 17
      const x = center.x + Math.sin(a) * d,
        z = center.z + Math.cos(a) * d,
        y = height(x, z)
      const p = { x, y, z, s: 1, ry: a }
      if (
        Math.max(Math.abs(x), Math.abs(z)) > 84 ||
        dist(p, spawn) < (def.rarity === 'Rare' ? 30 : 10) ||
        dist(p, kai) < 5 ||
        f.colliders.some((c) => dist(p, c) < c.r + 0.78) ||
        out.some((t) => dist(p, t) < 4 || (anchor && anchor === t.anchor)) ||
        [0, 1, 2, 3].some(
          (i) => Math.abs(height(x + Math.sin((i * Math.PI) / 2), z + Math.cos((i * Math.PI) / 2)) - y) > 0.68,
        )
      )
        continue
      add(def, p, anchor)
      break
    }
  }
  return out
}
