import { local, type Game, type RecordData } from './play'
import { registry, traits, sizeScale, sizes, appearances } from './species'
import { zones } from './wildlife'
export const collectionKey = 'greenleaf.babylon.companions.v1'
type Store = Pick<Storage, 'getItem' | 'setItem'>
function valid(c: RecordData) {
  const i = c?.identity,
    s = c && registry[c.id]
  if (
    !i ||
    (c.nickname !== undefined && (typeof c.nickname !== 'string' || c.nickname.length > 24)) ||
    !s ||
    i.species !== c.id ||
    i.debug !== false ||
    (i.alternate !== undefined && typeof i.alternate !== 'boolean') ||
    c.ownerId !== local ||
    typeof i.instanceId !== 'string' ||
    !/^wild-[a-zA-Z0-9-]+$/.test(i.instanceId)
  )
    return false
  const zone = zones.find((z) => z.id === i.origin?.zone)
  if (
    !zone ||
    zone.region !== i.origin.region ||
    !s.habitats.includes(zone.id) ||
    !['day', 'night'].includes(i.origin.time) ||
    !Number.isFinite(i.origin.x + i.origin.z)
  )
    return false
  const look = appearances(c.id, i.origin).find((a) => a.value === i.appearance)
  return (
    look &&
    look.rarity === i.appearanceRarity &&
    s.rarity === i.speciesRarity &&
    Number.isSafeInteger(c.uid) &&
    c.uid > 0 &&
    Number.isInteger(c.bond) &&
    c.bond >= 1 &&
    c.bond <= 10 &&
    Number.isFinite(c.bondExp) &&
    c.bondExp >= 0 &&
    Number.isFinite(i.spawnedAt) &&
    Number.isFinite(c.acquiredAt) &&
    Math.abs(c.acquiredAt) < 8.64e15 &&
    sizes.some((a) => a.value === i.size && a.rarity === i.sizeRarity) &&
    i.scale === sizeScale(c.id, i.size) &&
    s.profiles.some((a) => a.value === i.personality) &&
    Array.isArray(i.traits) &&
    i.traits.length <= 1 &&
    traits.some((a) => (i.traits[0] ?? 'none') === a.value && i.traitRarity === a.rarity) &&
    Number.isFinite(c.emotions?.trust)
  )
}
export function connectCollection(game: Game, store: Store) {
  if (game.wildlife.lab) return
  const state = game.state
  const unique = (list: RecordData[]) =>
    Array.isArray(list) &&
    list.every(valid) &&
    new Set(list.map((c) => c.uid)).size === list.length &&
    new Set(list.map((c) => c.identity.instanceId)).size === list.length
  let previous: string | null
  try {
    previous = store.getItem(collectionKey)
    if (previous !== null) {
      const { version, creatures, activeUid } = JSON.parse(previous)
      if (version !== 1 || !unique(creatures)) throw Error()
      state.creatures = creatures
      state.nextUid = state.creatures.reduce((n, c) => Math.max(n, c.uid + 1), 1)
      state.stats.tamed = creatures.length
      const active = state.creatures.find((c) => c.uid === activeUid)
      if (active) game.select(active)
    }
  } catch {
    game.storageStatus = 'Collection unavailable · original data preserved'
    return
  }
  game.storageStatus = 'Collection saved in this browser'
  game.collectionChanged = () => {
    try {
      if (!unique(state.creatures) || store.getItem(collectionKey) !== previous) throw Error()
      const json = JSON.stringify({ version: 1, creatures: state.creatures, activeUid: state.activeUid })
      if (json !== previous) store.setItem(collectionKey, json)
      previous = json
    } catch {
      game.storageStatus = 'Collection changed elsewhere or unavailable · session only'
      game.collectionChanged = () => {}
    }
  }
}
