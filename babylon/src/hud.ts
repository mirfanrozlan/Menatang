import { CREATURES, NPCS } from '../../js/data.js'
import { expToNext, objTarget, questProgress } from '../../js/game.js'
import { dist, gate, kai, paths, tau, type XZ } from './layout'
import { Game, local, need, type Animal, type Food, type Moment } from './play'
import { itemOf, items } from './items'
import { Pack, dragging, shortcuts } from './pack'
import { Card } from './card'
import { learned, liking, type Tone } from './encounter'
import { Moments } from './moments'
import { registry, ranks, type Identity } from './species'
import { zones } from './wildlife'
import type { Quality } from './light'

const el = (id: string) => document.getElementById(id)!
const foods = (Object.keys(items) as Food[]).filter((id) => items[id].food)
const objective = ['Gather Sweet Berries', 'Tame a wild creature', 'Reach Bond 3', 'Ride 300 m']
const text = (id: string, val: string) => {
  const node = el(id)
  if (node.textContent !== val) node.textContent = val
}

function minimap(game: Game) {
  const c = (el('mini') as HTMLCanvasElement).getContext('2d')!
  const { p, cam, forest: f } = game
  const rot = cam.yaw
  c.save()
  c.fillStyle = '#abc976'
  c.fillRect(0, 0, 320, 320)
  c.translate(160, 160)
  c.rotate(rot)
  c.scale(4, 4)
  c.translate(-p.x, -p.z)
  function dot({ x, z }: XZ, r: number, fill: string, border?: string) {
    if (Math.abs(p.x - x) > 43 || Math.abs(p.z - z) > 43) return
    c.beginPath()
    c.arc(x, z, r, 0, tau)
    c.fillStyle = fill
    c.fill()
    if (border) {
      c.lineWidth = 0.52
      c.strokeStyle = border
      c.stroke()
    }
  }
  for (const tree of f.pines) dot(tree, 3.63 * tree.s, '#458358')
  for (const tree of f.oaks)
    dot(tree, 3.22 * tree.s, tree.z > 13 && tree.z < 14 && tree.x > 5 ? '#eaa039' : '#6a9f52')
  for (const t of paths) for (const a of t) dot(a, a.w, '#f6db97')
  for (const t of f.rocks) dot(t, 1.06 * t.s, '#899880')
  for (const t of f.crops)
    if (t.readyAt <= game.time) dot(t, 1.42, t.prop === 'root' ? '#ed893e' : '#dd4340', '#fff7c3')
  for (const w of game.wild) dot(w, 1.34, '#fff2ce', '#2e593e')
  dot(gate, 2.33, '#9255bc', '#fff0bf')
  dot(kai, 1.72, '#ffbc27', '#764628')
  c.restore()
  c.save()
  c.translate(160, 160)
  for (let i = 0; i < 48; i++) {
    c.fillStyle = i % 4 ? '#fff5c98c' : '#fff5c9'
    c.fillRect(-1, 145, 2, i % 4 ? 5 : 12)
    c.rotate(tau / 48)
  }
  c.rotate(rot - p.heading)
  c.beginPath()
  c.moveTo(0, 19)
  c.lineTo(-13, -12)
  c.lineTo(0, -6)
  c.lineTo(13, -12)
  c.closePath()
  c.lineWidth = 5
  c.lineJoin = 'round'
  c.strokeStyle = '#284836'
  c.stroke()
  c.fillStyle = 'white'
  c.fill()
  c.restore()
  c.font = 'bold 26px Georgia'
  c.textAlign = 'center'
  c.fillStyle = '#fff6da'
  c.strokeStyle = '#315138'
  c.lineWidth = 6
  const x = 160 + Math.sin(rot) * 128,
    y = 168 - Math.cos(rot) * 128
  c.strokeText('N', x, y)
  c.fillText('N', x, y)
}

type Panel = 'KeyH' | 'KeyI' | 'KeyC' | 'KeyJ' | 'kai' | 'gate' | 'tame'
const row = (label: string, description: string, act = '', button = '') =>
  '<div class="row"><span>' +
  label +
  '<small>' +
  description +
  '</small></span>' +
  (button ? '<button data-act="' + act + '" ' + (!act ? 'disabled' : '') + '>' + button + '</button>' : '') +
  '</div>'

const titleCase = (s: string) => s[0].toUpperCase() + s.slice(1)
function details(i: Identity) {
  const s = registry[i.species],
    coat = s.looks.find((a) => a.value === i.appearance)!
  return (
    '<span class="layers"><b style="color:' +
    ranks[i.speciesRarity] +
    '">Species · ' +
    i.speciesRarity +
    '</b> &nbsp; ' +
    '<b style="color:' +
    ranks[i.appearanceRarity] +
    '">' +
    coat.name +
    ' · ' +
    i.appearanceRarity +
    '</b></span><br>' +
    i.size +
    ' (' +
    i.scale.toFixed(2) +
    '×, ' +
    i.sizeRarity +
    ') · ' +
    titleCase(i.personality) +
    (i.traits.length ? ' · ' + i.traits.join(', ') + ' (' + i.traitRarity + ')' : ' · No extra traits') +
    '<br>Greenleaf Forest · ' +
    zones.find((z) => z.id === i.origin.zone)?.name
  )
}
export class Hud {
  private readonly mobile = document.body.classList.contains('touch')
  order = 'date'
  game: Game
  modal: HTMLDialogElement
  panel?: Panel
  target?: Animal
  quality: () => Quality
  stats = false
  debug = false
  watching = false // the player chose to observe closely
  card = new Card()
  moments: Moments
  tone?: { of: string; is: Tone }
  bar = ''
  pack: Pack
  constructor(
    game: Game,
    quality: () => Quality,
    cycle: () => void,
    signal: AbortSignal,
    project: ConstructorParameters<typeof Moments>[1],
  ) {
    this.game = game
    this.moments = new Moments(el('hud'), project)
    this.quality = quality
    this.modal = document.querySelector('dialog')!
    this.pack = new Pack(game)
    dragging(this.pack, () => (this.modal.open ? this.show('KeyI') : this.update()), signal)
    this.modal.addEventListener(
      'close',
      () => {
        if (!this.modal.open) {
          this.target = undefined
          this.panel = undefined
        }
      },
      { signal },
    )
    document.addEventListener(
      'click',
      (e) => {
        if ((e.target as Element).closest('#welcome')) return
        const node = (e.target as Element).closest('button')
        if (!node) return
        node.blur()
        if (node.id === 'close') return this.modal.close()
        if (node.dataset.key) return this.key(node.dataset.key)
        const { act, slot, hot } = node.dataset
        if (hot !== undefined && !this.modal.open) {
          game.equip(Number(hot))
          return this.update()
        }
        if (this.panel === 'KeyI') {
          if (slot !== undefined) {
            this.pack.chosen = Number(slot)
            this.pack.amount = 1
          } else if (hot !== undefined && this.mobile) {
            this.pack.assign(Number(hot))
          } else if (hot !== undefined) {
            const found = game.bag.stacks.find((s) => s.id === game.bar.slots[Number(hot)])
            if (found) this.pack.chosen = found.slot!
          } else if (act) this.pack.act(act, node.dataset.value)
          return this.show('KeyI')
        }
        if (act === 'all-owned') return this.show('KeyC')
        if (act === 'recall') {
          game.recall()
          return this.show('KeyC')
        }
        if (act === 'order') {
          this.order = this.order === 'date' ? 'species' : this.order === 'species' ? 'appearance' : 'date'
          return this.show('KeyC')
        }
        if (act === 'quality') cycle()
        if (act === 'stats') this.stats = !this.stats
        if (act && this.target && itemOf(act)?.food) {
          game.tame(this.target, act as Food)
          if (!game.wild.includes(this.target)) return this.modal.close()
        }
        const partner = game.state.creatures.find((c) => String(c.uid) === act)
        if (partner) {
          game.select(partner)
          return this.modal.close()
        }
        if (this.panel) this.show(this.panel)
      },
      { signal },
    )
  }
  key(key: string) {
    if (key === 'Escape' && !this.modal.open) this.game.cancel()
    if (key === 'Escape' || (this.modal.open && key === this.panel)) return this.modal.close()
    const digit = /^Digit([1-8])$/.exec(key)
    if (digit && this.panel === 'KeyI') {
      this.pack.assign(Number(digit[1]) - 1)
      return this.show('KeyI')
    }
    if (this.modal.open) return
    const g = this.game
    if (digit) {
      g.equip(Number(digit[1]) - 1)
      return this.update()
    }
    if (key === 'KeyI') this.pack.open()
    if (key === 'KeyH' || key === 'KeyI' || key === 'KeyC' || key === 'KeyJ') this.show(key)
    if (key === 'KeyE') {
      const choice = g.interact()
      if (!choice && !g.focus && g.held?.food) return g.use()
      if (!choice && !g.focus) return
      if (!choice || (choice.wild && registry[choice.wild.id].handFeed)) return g.offer(choice?.wild)
      if (choice.drop) g.pickUp(choice.drop)
      if (choice.crop) g.gather(choice.crop)
      if (choice.place) this.show(choice.place)
      if (choice.wild) {
        const w = choice.wild
        if (w.mind?.afraid) return g.refuse(w, 'frightened')
        if (g.held?.food) return w.trust >= need(w.id) ? g.befriend(w) : g.tame(w, g.held.id)
        this.target = choice.wild
        this.show('tame')
      }
    }
    if (key === 'KeyF') g.pet()
    if (key === 'Use') g.use()
    if (key === 'KeyT') g.setDown()
    if (key === 'KeyB') g.befriend()
    if (key === 'KeyV') this.watching = !this.watching
    if (key === 'KeyZ' && !g.riding) g.soft = !g.soft
    if (key === 'KeyX') g.equip(null)
    if (key === 'Backquote' && g.wildlife.lab) this.debug = !this.debug
    if (key === 'KeyR') g.mount()
    if (key === 'KeyQ') g.sprint()
    if (key === 'KeyP') this.stats = !this.stats
  }
  show(panel: Panel, ownedUid?: number) {
    if (panel !== 'tame') this.target = undefined
    this.panel = panel
    const g = this.game,
      s = g.state
    const titles = {
      KeyJ: 'Trail journal',
      KeyC: 'Creatures',
      KeyI: 'Backpack',
      KeyH: 'Field guide',
      kai: NPCS.N001.name,
      gate: 'Portal Gate',
      tame: 'Tame ' + (this.target ? CREATURES[this.target.id].name : ''),
    }
    text('title', titles[panel])
    let html = ''
    if (panel === 'KeyH') {
      html =
        (this.mobile ?
        row('Move', 'Drag the left stick. Tap Sprint to toggle running or Soft to approach quietly.') +
        row('Look', 'Drag the right side of the forest to turn the camera.') +
        row('Items', 'Tap a slot to hold its item. Tap again for empty hands. Drag items in your bag to arrange shortcuts.') +
        row('Creatures', 'Approach gently. Tap an available action to feed, pet or befriend. Tap the portrait for details.') :
        row('WASD or arrows', 'Move relative to the camera') +
        row('Drag · Scroll', 'Orbit · Zoom') +
        row('Shift · Space', 'Sprint · Jump') +
        row('E', 'Gather, pick up, talk, tame or offer held food') +
        row('1–8 · X', 'Hold a hotbar item · Empty your hands') +
        row('Click', 'Use the held item. Drag still moves the camera') +
        row('I · C · J', 'Bag, creatures and journal') +
        row('Z', 'Walk softly, so shy creatures stay calm') +
        row('F', 'Pet a trusting creature or your partner, with empty hands') +
        row('T', 'Set down one of the held item') +
        row('V · B', 'Observe closely · Befriend') +
        (g.rideable ? row('R · Q', 'Ride Barkhorn · Forest Sprint') : '')) +
        row(this.mobile ? 'Graphics' : 'G · Graphics', this.quality(), 'quality', 'Change') +
        row(this.mobile ? 'Performance' : 'P · Performance', this.stats ? 'Visible' : 'Hidden', 'stats', 'Toggle') +
        '<p>' +
        g.storageStatus +
        '. Other progress lasts until you reload.</p>'
    }
    if (panel === 'kai')
      html = NPCS.N001.lines
        .slice(0, 4)
        .map((l) => '<p>' + l + '</p>')
        .join('')
    if (panel === 'gate')
      html =
        '<p>This gate leads to Neon City in the original game. Only Greenleaf Forest is open in this experiment.</p>'
    if (panel === 'KeyJ' || panel === 'kai') {
      const q = g.quest
      html += q
        ? row(q.name, g.progress) +
          '<p>' +
          [q.desc, q.desc, 'Pet your partner, feed it from the bag or travel together to reach Bond 3.', q.desc][
            s.story.i
          ] +
          '</p>' +
          '<progress value="' +
          questProgress(s, q, s.story.p) +
          '" max="' +
          objTarget(q.obj) +
          '"></progress>'
        : '<p>You have completed Ranger Kai’s forest objectives.</p>'
      if (s.story.i === 0) html += '<p>Follow the berry sign at the golden oak. Look for red dots on the map.</p>'
      if (panel === 'KeyJ')
        html +=
          row(
            'Leafbun',
            'Shy. Walk softly, wait for it to settle, share berries, and pet it only once it trusts you.',
          ) +
          row('Level ' + s.player.level, s.player.exp + ' / ' + expToNext(s.player.level) + ' XP') +
          row('Trail map', 'Red berries · Orange roots · White creatures · Purple gate · Gold ranger')
    }
    if (panel === 'KeyC') {
      const list = [...s.creatures].sort((a, b) =>
        this.order === 'date'
          ? b.acquiredAt - a.acquiredAt
          : this.order === 'species'
            ? registry[a.id].name.localeCompare(registry[b.id].name)
            : a.identity.appearance.localeCompare(b.identity.appearance),
      )
      html = '<p>' + g.storageStatus + '</p>'
      if (ownedUid !== undefined) html += '<button data-act="all-owned">All creatures</button>'
      else if (list.length > 1)
        html += row('Sort by ' + this.order, 'Acquisition date, species or appearance', 'order', 'Change')
      html +=
        list
          .filter(c=>ownedUid===undefined || c.uid===ownedUid)
          .map((c) => {
            const active = g.active === c
            const name = document.createElement('span')
            name.textContent = c.nickname ? c.nickname + ' / ' : ''
            return row(
              name.innerHTML + (c.id==='C001'?'<img alt="" width="66" height="66" style="float:left;margin:0 10px 6px 0;border-radius:50%" src="./portraits/'+c.identity.appearance+'.png">':'')+
              (c.identity.debug ? '[Lab] ' : '') + registry[c.id].name + ' #' + c.uid + (active ? ' · Partner' : ''),
              details(c.identity) +
                '<br>Acquired ' +
                new Date(c.acquiredAt).toLocaleDateString() +
                ' · Bond ' +
                c.bond +
                (c.id === 'C002' ? ' · Ride at Bond 3 with a saddle' : ''),
              active ? 'recall' : String(c.uid),
              active ? 'Recall' : 'Choose',
            )
          })
          .join('') || '<p>Approach a wild creature and offer it food.</p>'
    }
    if (panel === 'KeyI') html = this.pack.html(this.mobile)
    const w = this.target
    if (panel === 'tame' && w) {
      html =
        row(CREATURES[w.id].species, details(w.identity) + '<br>Trust ' + Math.floor(w.trust) + ' / ' + need(w.id)) +
        '<progress value="' +
        w.trust +
        '" max="' +
        need(w.id) +
        '"></progress>'
      if (w.trust >= need(w.id))
        html += '<p>Close the menu and give it time to settle. Try B again when comfortable.</p>'
      else
        for (const f of foods)
          if (g.count(f)) {
            const p = learned(g, w)?.get(f)
            html += row(items[f].name + ' × ' + g.count(f), p ? liking[p].label : 'Not tried yet', f, 'Feed')
          }
      if (g.notice && g.until > g.time) html += '<p>' + g.notice + '</p>'
    }
    this.modal.classList.toggle('wide', panel === 'KeyI')
    this.modal.classList.toggle('aside', panel === 'tame')
    el('content').innerHTML = html
    if (!this.modal.open) this.modal.showModal()
  }
  update() {
    const g = this.game,
      s = g.state,
      p = s.player
    text('level', 'Lv. ' + p.level)
    el('stamina').style.width = (g.riding ? g.energy : g.p.stamina) + '%'
    el('xp').style.width = (p.exp / expToNext(p.level)) * 100 + '%'
    text('questName', g.quest?.name ?? 'Greenleaf Forest')
    text('objective', (g.quest && objective[s.story.i]) ?? 'Forest objectives complete')
    text('progress', g.progress)
    el('symbol').setAttribute('href', s.story.i === 0 ? '#berry' : '#paw')
    if (this.mobile && !g.focus) this.watching = false
    this.card.update(g, this.modal.open, this.watching, this.mobile)
    const bar = shortcuts(g)
    if (bar !== this.bar) el('hotbar').innerHTML = this.bar = bar
    for (const node of el('hotbar').querySelectorAll<HTMLElement>('[data-cool]'))
      node.style.height = g.wait(node.dataset.cool!) * 100 + '%'
    const action = g.interact()
    const prompt = el('prompt')
    // Beside a creature, the action bar carries this as well.
    prompt.hidden = this.mobile || !action || !!action.wild || !!g.focus || this.modal.open
    if (action && prompt.dataset.label !== action.label) {
      prompt.innerHTML = '<kbd>E</kbd>' + action.label
      prompt.dataset.label = action.label
    }
    const toast = el('toast')
    toast.hidden = this.modal.open || !g.notice || g.time >= g.until || / tamed!$/.test(g.notice)
    toast.dataset.tone = this.tone?.of === g.notice ? this.tone.is : 'plain'
    text('toast', g.notice)
    text(
      'partner',
      g.active
        ? (g.active.nickname || CREATURES[g.active.id].name) +
            ' · Bond ' +
            g.active.bond +
            (g.riding ? ' · R Dismount' : g.held ? '' : ' · F Pet')
        : '',
    )
    el('stats').hidden = !this.stats
    el('quiet').setAttribute('aria-pressed', String(g.soft))
    el('quiet').hidden = g.riding
    el('soft').setAttribute('aria-pressed', String(g.soft))
    minimap(g)
    this.inspect()
  }
  // Something happened between the player and a creature.
  moment(m: Moment) {
    const is = this.moments.add(this.game, m)
    // The rules write their message in the same step, just after this.
    queueMicrotask(() => (this.tone = { of: this.game.notice, is }))
  }
  // Developer overlay, off unless toggled with the backquote key or ?debug.
  inspect() {
    const node = el('debug')
    node.hidden = !this.debug
    if (!this.debug || !this.game.wildlife.lab) return
    const g = this.game,
      w = g.focus ?? g.wild.filter((t) => t.mind).sort((a, b) => dist(a, g.p) - dist(b, g.p))[0]
    if (!w?.mind) return void (node.textContent = 'No creature with feelings nearby')
    const s = w.mind.snapshot(local),
      d = dist(w, g.p),
      n = (v: number) => v.toFixed(1)
    const say = (v: { ok: true } | { ok: false; why: string }) => (v.ok ? 'yes' : 'no: ' + v.why)
    node.textContent = [
      s.id + ' · ' + s.species + ' · ' + s.personality,
      'mood      ' + s.mood + ' (' + n(w.mind.since) + ' s)',
      'because   ' + s.reason,
      'doing     ' + w.wits.doing,
      'safety    ' + n(s.safety),
      'trust     ' + n(s.trust) + ' towards ' + local,
      'stress    ' + n(s.stress),
      'hunger    ' + n(s.hunger),
      'distance  ' + n(d) + ' m, personal ' + n(w.mind.personal(local)) + ' m',
      'settled   ' + n(w.mind.bonds.get(local)?.settled ?? 0) + ' s',
      'pet       ' + say(w.mind.mayPet(local, d, g.time)),
      'holding   ' +
        (g.held
          ? g.held.id +
            (g.held.food
              ? ' (' + w.mind.taste(g.held.id) + ', draw ' + w.mind.drawn(g.showing).toFixed(2) + ')'
              : ', threat ' + g.held.threat)
          : 'nothing'),
      'hand feed ' + say(w.mind.mayEat(local, d, g.time, false, g.held?.food ? g.held.id : undefined)),
      'befriend  ' + say(w.mind.mayJoin(local, d)),
    ].join('\n')
  }
}
