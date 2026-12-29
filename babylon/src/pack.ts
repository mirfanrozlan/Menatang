import { categories, itemOf, items, type Category, type ItemId } from './items'
import { gain, type Game } from './play'
import { CREATURES } from '../../js/data.js'

const picture = (icon: string) => '<svg><use href="#' + icon + '" /></svg>'
const badge = (n: number) => (n > 1 ? '<b>' + n + '</b>' : '')

// The eight shortcuts. The same markup serves the screen and the backpack.
export function shortcuts(g: Game) {
  return g.bar.slots
    .map((id, i) => {
      const def = id ? itemOf(id) : undefined,
        on = g.bar.selected === i
      return (
        '<button class="cell' +
        (on ? ' on' : '') +
        '" data-hot="' +
        i +
        '" aria-pressed="' +
        on +
        '" aria-label="' +
        (i + 1) +
        ': ' +
        (def ? def.name : 'Empty') +
        '" title="' +
        (def?.name ?? 'Empty') +
        '"><kbd>' +
        (i + 1) +
        '</kbd>' +
        (def
          ? picture(def.icon) + badge(g.bag.count(def.id)) + '<i class="cool" data-cool="' + def.id + '"></i>'
          : '') +
        '</button>'
      )
    })
    .join('')
}

// Contents and actions of the backpack window. Rules stay in Game.
export class Pack {
  game: Game
  chosen = 0
  filter: Category | null = null
  amount = 1
  said = ''
  constructor(game: Game) {
    this.game = game
  }
  open() {
    this.said = ''
    this.amount = 1
    if (!this.game.bag.at(this.chosen)) this.chosen = this.game.bag.stacks[0]?.slot ?? 0
  }
  html(mobile = false) {
    const g = this.game,
      bag = g.bag
    const chips = [null, ...categories]
      .map(
        (c) =>
          '<button data-act="filter" data-value="' +
          (c ?? '') +
          '" aria-pressed="' +
          (this.filter === c) +
          '">' +
          (c ?? 'All') +
          '</button>',
      )
      .join('')
    let grid = ''
    for (let i = 0; i < bag.capacity; i++) {
      const s = bag.at(i),
        def = s && itemOf(s.id)
      const dim = def && this.filter && def.category !== this.filter
      grid +=
        '<button class="cell' +
        (i === this.chosen ? ' on' : '') +
        (dim ? ' dim' : '') +
        '" data-slot="' +
        i +
        '" aria-label="' +
        (def ? def.name + ', ' + s!.qty : 'Empty slot') +
        '" title="' +
        (def?.name ?? '') +
        '">' +
        (def ? picture(def.icon) + badge(s!.qty) : s ? '?' + badge(s.qty) : '') +
        '</button>'
    }
    return (
      '<div class="pack"><div class="chips">' +
      chips +
      '<span>' +
      bag.used +
      ' / ' +
      bag.capacity +
      ' slots</span></div>' +
      '<div class="grid">' +
      grid +
      '</div><div class="detail">' +
      this.detail() +
      '</div>' +
      '<div class="shelf"><span>Hotbar<small>' +
      (mobile ? 'Tap a slot to assign the selected item' : 'Drag items here, or choose one and press 1–8') +
      '. Drag out to remove.</small></span>' +
      '<div class="bar">' +
      shortcuts(g) +
      '</div></div><p class="said" role="status">' +
      this.said +
      '</p></div>'
    )
  }
  detail() {
    const g = this.game,
      s = g.bag.at(this.chosen),
      def = s && itemOf(s.id)
    if (!s || !def) return '<p>Choose an item to look at it.</p>'
    const n = (this.amount = Math.min(Math.max(1, this.amount), s.qty))
    const button = (act: string, label: string, ready = true) =>
      '<button data-act="' + act + '"' + (ready ? '' : ' disabled') + '>' + label + '</button>'
    const total = g.bag.count(def.id)
    return (
      picture(def.icon) +
      '<strong>' +
      def.name +
      '</strong><small>' +
      def.category +
      ' · ' +
      def.rarity +
      ' · ' +
      (total > s.qty ? s.qty + ' here, ' + total + ' in all' : s.qty + ' of ' + def.stack) +
      '</small><p>' +
      def.about +
      (def.food ? ' · ' + def.food.kind : '') +
      (g.known.has(def.id) ? '<br>' + g.known.get(def.id) : '') +
      '</p>' +
      '<div class="acts">' +
      (def.equip ? (g.bar.held?.id === def.id ? button('stow', 'Put away') : button('hold', 'Hold')) : '') +
      (def.food && g.active
        ? button('feed', 'Feed ' + CREATURES[g.active.id].name + ' · +' + gain(g.active.id, def.id))
        : '') +
      '</div>' +
      (s.qty > 1
        ? '<div class="acts amount">' +
          button('less', '−', n > 1) +
          '<output>' +
          n +
          '</output>' +
          button('more', '+', n < s.qty) +
          button('all', 'All', n < s.qty) +
          button('split', 'Split', n < s.qty) +
          '</div>'
        : '') +
      (def.keep
        ? '<p class="keep">' + def.keep + '</p>'
        : '<div class="acts">' + button('drop', 'Drop' + (s.qty > 1 ? ' ' + n : '')) + '</div>')
    )
  }
  // Returns false when the action belongs to something else.
  act(act: string, value = '') {
    const g = this.game,
      s = g.bag.at(this.chosen)
    g.notice = this.said = ''
    if (act === 'filter') this.filter = (value || null) as Category | null
    else if (!s) return false
    else if (act === 'less') this.amount--
    else if (act === 'more') this.amount++
    else if (act === 'all') this.amount = s.qty
    else if (act === 'hold') g.hold(s.id)
    else if (act === 'stow') g.equip(null)
    else if (act === 'feed') g.feed(s.id as ItemId)
    else if (act === 'split') {
      if (!g.bag.split(this.chosen, this.amount)) this.said = 'There is no free slot to split into'
      this.amount = 1
    } else if (act === 'drop') {
      const name = items[s.id as ItemId].name,
        n = this.amount
      if (g.drop(this.chosen, n)) this.said = 'Dropped ' + n + ' ' + name
      this.amount = 1
    } else return false
    this.said ||= g.notice
    return true
  }
  assign(slot: number) {
    const s = this.game.bag.at(this.chosen)
    if (s) this.put({ slot: this.chosen }, { hot: slot })
  }
  // Finish a drag. Neither end is trusted: the rules validate both.
  put(from: { slot?: number; hot?: number }, to: { slot?: number; hot?: number }) {
    const { bag, bar } = this.game,
      held = bar.held?.id
    this.said = ''
    if (from.slot !== undefined && to.slot !== undefined) {
      if (bag.move(from.slot, to.slot)) this.chosen = to.slot
    } else if (from.slot !== undefined && to.hot !== undefined) {
      const s = bag.at(from.slot)
      if (s && bar.assign(s.id, to.hot)) this.said = items[s.id as ItemId].name + ' is on ' + (to.hot + 1)
    } else if (from.hot !== undefined && to.hot !== undefined) bar.swap(from.hot, to.hot)
    else if (from.hot !== undefined) bar.clear(from.hot)
    if (bar.held?.id !== held) this.game.cancel()
  }
}

// Pointer based dragging, so that it works with a mouse, pen or finger.
export function dragging(pack: Pack, changed: () => void, signal: AbortSignal) {
  let pointer: number | undefined
  let from: HTMLElement | null = null,
    ghost: HTMLElement | null = null,
    x = 0,
    y = 0
  const cell = (n: Element | null) => n?.closest<HTMLElement>('[data-slot],[data-hot]') ?? null
  const place = (n: HTMLElement) =>
    n.dataset.slot !== undefined ? { slot: Number(n.dataset.slot) } : { hot: Number(n.dataset.hot) }
  const stop = () => {
    pointer = undefined
    ghost?.remove()
    from = ghost = null
  }
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (pointer !== undefined) return
      const node = e.button ? null : cell(e.target as Element)
      if (!node?.querySelector('svg')) return
      if (e.pointerType === 'touch' && node.closest('#hotbar')) return
      pointer = e.pointerId
      from = node
      x = e.clientX
      y = e.clientY
      if (node.hasPointerCapture(e.pointerId)) node.releasePointerCapture(e.pointerId)
    },
    { signal },
  )
  document.addEventListener(
    'pointermove',
    (e) => {
      if (!from || pointer !== e.pointerId) return
      if (!ghost) {
        if (Math.hypot(e.clientX - x, e.clientY - y) < 6) return
        ghost = document.createElement('div')
        ghost.className = 'ghost'
        ghost.append(from.querySelector('svg')!.cloneNode(true))
        ;(from.closest('dialog') ?? document.body).append(ghost)
      }
      ghost.style.left = e.clientX + 'px'
      ghost.style.top = e.clientY + 'px'
    },
    { signal },
  )
  document.addEventListener(
    'pointerup',
    (e) => {
      if (pointer !== e.pointerId) return
      if (from && ghost) {
        const start = place(from)
        ghost.remove()
        const to = cell(document.elementFromPoint(e.clientX, e.clientY))
        pack.put(start, to ? place(to) : {})
        changed()
      }
      stop()
    },
    { signal },
  )
  document.addEventListener(
    'pointercancel',
    (e) => {
      if (e.pointerId === pointer) stop()
    },
    { signal },
  )
  for (const event of ['blur', 'pagehide', 'resize']) window.addEventListener(event, stop, { signal })
  document.addEventListener('visibilitychange', stop, { signal })
}
