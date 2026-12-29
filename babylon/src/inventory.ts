import { itemOf, type Item } from './items'

// A set of slots over one list of stacks. The list is the only record of what
// is owned; quests and other shared rules read the same list. Nothing here
// knows about rendering or the player, so chests or a server can reuse it.
export type Stack = { id: string; qty: number; slot?: number }

const whole = (n: number) => Number.isInteger(n) && n > 0
export class Inventory {
  private list: () => Stack[]
  capacity: number
  constructor(list: () => Stack[], capacity: number) {
    this.list = list
    this.capacity = capacity
  }
  // Shared rules may append stacks without a position. Give those a slot.
  get stacks() {
    const list = this.list(),
      taken = new Set<number>()
    for (const s of list) {
      if (s.slot === undefined || s.slot >= this.capacity || taken.has(s.slot)) s.slot = undefined
      else taken.add(s.slot)
    }
    for (const s of list)
      if (s.slot === undefined) {
        let i = 0
        while (taken.has(i)) i++
        s.slot = i
        taken.add(i)
      }
    return list
  }
  at(slot: number) {
    return this.stacks.find((s) => s.slot === slot)
  }
  get used() {
    return this.stacks.length
  }
  count(id: string) {
    return this.list().reduce((n, s) => n + (s.id === id ? s.qty : 0), 0)
  }
  private free() {
    const taken = new Set(this.stacks.map((s) => s.slot))
    for (let i = 0; i < this.capacity; i++) if (!taken.has(i)) return i
    return -1
  }
  // Tops up existing stacks, then opens new ones. Returns what did not fit.
  add(id: string, qty: number) {
    const def = itemOf(id)
    if (!def || !whole(qty)) return qty
    for (const s of [...this.stacks].sort((a, b) => a.slot! - b.slot!)) {
      if (s.id !== id || !qty) continue
      const n = Math.min(qty, Math.max(0, def.stack - s.qty))
      s.qty += n
      qty -= n
    }
    for (let slot = this.free(); qty > 0 && slot >= 0; slot = this.free()) {
      const n = Math.min(qty, def.stack)
      this.list().push({ id, qty: n, slot })
      qty -= n
    }
    return qty
  }
  // All or nothing, taking from the last slots first.
  remove(id: string, qty: number) {
    if (!whole(qty) || this.count(id) < qty) return false
    for (const s of [...this.stacks].sort((a, b) => b.slot! - a.slot!)) {
      if (s.id !== id || !qty) continue
      const n = Math.min(qty, s.qty)
      this.take(s.slot!, n)
      qty -= n
    }
    return true
  }
  // Remove part of the stack in one slot.
  take(slot: number, qty: number) {
    const s = this.at(slot)
    if (!s || !whole(qty) || s.qty < qty) return false
    s.qty -= qty
    if (!s.qty) this.list().splice(this.list().indexOf(s), 1)
    return true
  }
  // Move, merge or swap, depending on what is in the way.
  move(from: number, to: number) {
    const a = this.at(from),
      b = this.at(to)
    if (!a || from === to || !Number.isInteger(to) || to < 0 || to >= this.capacity) return false
    const max = itemOf(a.id)?.stack ?? 1
    if (b && b.id === a.id && b.qty < max) {
      const n = Math.min(a.qty, max - b.qty)
      b.qty += n
      this.take(from, n)
    } else {
      a.slot = to
      if (b) b.slot = from
    }
    return true
  }
  split(slot: number, qty: number) {
    const s = this.at(slot),
      to = this.free()
    if (!s || !whole(qty) || qty >= s.qty || to < 0) return false
    s.qty -= qty
    this.list().push({ id: s.id, qty, slot: to })
    return true
  }
}

// Eight shortcuts to items by id. Amounts are always read from the inventory.
export class Hotbar {
  slots: (string | null)[]
  selected: number | null = null
  private inventory: Inventory
  constructor(inventory: Inventory, size: number) {
    this.inventory = inventory
    this.slots = Array(size).fill(null)
  }
  // The equipped item, or undefined for empty hands.
  get held(): Item | undefined {
    const id = this.selected === null ? null : this.slots[this.selected]
    const def = id ? itemOf(id) : undefined
    return def?.equip && this.inventory.count(def.id) ? def : undefined
  }
  // Forget items that are no longer owned.
  tidy() {
    this.slots.forEach((id, i) => {
      if (id && !this.inventory.count(id)) this.slots[i] = null
    })
  }
  // An item has at most one shortcut, so assigning it again moves it.
  assign(id: string, slot: number) {
    if (!itemOf(id)?.equip || !this.inventory.count(id) || !(slot in this.slots)) return false
    const old = this.slots.indexOf(id)
    if (old >= 0) this.slots[old] = null
    this.slots[slot] = id
    return true
  }
  swap(a: number, b: number) {
    if (!(a in this.slots) || !(b in this.slots) || a === b) return false
    ;[this.slots[a], this.slots[b]] = [this.slots[b], this.slots[a]]
    if (this.selected === a) this.selected = b
    else if (this.selected === b) this.selected = a
    return true
  }
  clear(slot: number) {
    if (slot in this.slots) this.slots[slot] = null
  }
  // Newly found items take the first empty shortcut.
  welcome(id: string) {
    const free = this.slots.indexOf(null)
    if (!this.slots.includes(id) && free >= 0) this.assign(id, free)
  }
}
