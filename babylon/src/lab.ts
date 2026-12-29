// Imported only by the separate local --lab entry. The entire cohort is
// marked as test data before its first roll; it has no persistence adapter.
import { registry, appearances, sizes, roll, type Species, type Overrides } from './species'
import { zones } from './wildlife'
import { height, dist, rng } from './layout'
import { local, type Game } from './play'
export function labPanel(g: Game, signal: AbortSignal) {
  if (!g.wildlife.lab) return
  const host = document.createElement('div')
  host.className = "wildlife-lab"
  const ui = host.attachShadow({ mode: 'open' })
  document.body.append(host)
  ui.innerHTML = `<style>
 :host{position:fixed;z-index:50;right:14px;top:10px;font:13px/1.4 system-ui;color:#fff8d7;max-width:min(370px,94vw)}
 section{background:#142f29f5;padding:15px;border-radius:14px;border:1px solid #e9ce83;max-height:75vh;overflow:auto}
 label{display:grid;grid-template-columns:102px 1fr;align-items:center;margin:6px 0}
 select,button{color:#faf6db;border:1px solid #6b9786;background:#275446;padding:6px;border-radius:7px;font:inherit;min-width:0}
 button{cursor:pointer;margin:4px 2px}button:hover{background:#416d55}
 #toggle{display:block;margin-left:auto;font-weight:bold;color:#ffe5a6}
 pre,p{font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0}
 #feedback{color:#ffdc85}</style>
 <button id="toggle">Wildlife lab · F8</button>
 <section hidden><strong>Test population · saving disabled</strong><pre id="counts"></pre>
 <label>Zone<select id="zone"></select></label>
 <label>Simulate<select id="time"><option>day</option><option>night</option></select></label>
 <label>Species<select id="species"></select></label><label>Coat<select id="look"></select></label>
 <label>Size<select id="size"></select></label><label>Personality<select id="nature"></select></label>
 <button id="visit">Visit zone</button><button id="stage">Stage nearby</button><button id="sample">10k rolls</button>
 <a href="gallery.html?food" target="_blank" rel="noopener" style="color:#ffdc85">Preview food models</a>
 <label>Forage<select id="plant"></select></label><button id="find">Visit resource</button>
 <p id="feedback"></p><label>Inspect<select id="animal"></select></label><pre id="details"></pre></section>`
  const panel = ui.querySelector('section')!
  const get = (id: string) => ui.getElementById(id)!
  const select = (id: string) => get(id) as HTMLSelectElement
  function options(k: string, rows: string[][]) {
    const list = select(k),
      old = list.value
    list.replaceChildren(...rows.map(([value, name]) => new Option(name ?? value, value)))
    if (rows.some((r) => r[0] === old)) list.value = old
  }
  const feedback = (s: string) => (get('feedback').textContent = s)
  const zone = () => zones.find((z) => z.id === select('zone').value)!
  const id = () => select('species').value as Species
  const context = () => g.wildlife.context(zone())
  const refresh = () => {
    g.wildlife.simulate({ time: select('time').value as 'day' | 'night' })
    options(
      'species',
      Object.entries(zone().weights).map(([s, m]) => [
        s,
        registry[s as Species].name + ' × ' + Number((registry[s as Species].weight * m).toFixed(2)),
      ]),
    )
    options(
      'look',
      appearances(id(), context()).map((v) => [v.value, v.name + ' × ' + v.weight]),
    )
    options(
      'nature',
      registry[id()].profiles.map((p) => [p.value]),
    )
    options('plant', [
      ...new Map(g.plants.filter((p) => g.available(p)).map((p) => [p.item, [p.item, p.def.name]])).values(),
    ])
    feedback('')
  }
  options(
    'zone',
    zones.map((z) => [z.id, z.name]),
  )
  options(
    'size',
    sizes.map((s) => [s.value]),
  )
  select('size').value = 'Normal'
  for (const k of ['zone', 'time', 'species']) select(k).onchange = refresh
  refresh()
  const toggle = () => {
    ;(ui.activeElement as HTMLElement | null)?.blur()
    panel.hidden = !panel.hidden
    render()
  }
  get('toggle').onclick = toggle
  addEventListener(
    'keydown',
    (e) => {
      if (document.querySelector('#welcome[open],#rotate-phone[open]')) return
      if (e.code === 'F8') {
        e.preventDefault()
        e.stopImmediatePropagation()
        if (!e.repeat) toggle()
      } else if (!panel.hidden && e.composedPath().includes(host) && ui.activeElement) e.stopImmediatePropagation()
    },
    { capture: true, signal },
  )
  get('visit').onclick = () => {
    const q = zone().center
    for (let i = 0; i < 62; i++) {
      const x = q.x + Math.sin(i) * i * 0.11,
        z = q.z + Math.cos(i) * i * 0.11
      if (g.blocked({ x, z }, 0.75)) continue
      g.cancel()
      g.stopPetting()
      Object.assign(g.p, { x, z, y: height(x, z), vx: 0, vy: 0, vz: 0, grounded: true, heading: 0 })
      Object.assign(g.cam, { yaw: Math.PI, pitch: 0.2, dist: 7 })
      feedback('At ' + zone().name + ' · conditions affect new rolls only')
      break
    }
  }
  get('find').onclick = () => {
    const p = g.plants.find((p) => p.item === select('plant').value && g.available(p))
    if (!p) return feedback('No ripe sites in this phase')
    for (let i = 0; i < 32; i++) {
      const a = p.ry + i * 2.4,
        x = p.x + Math.sin(a) * 2.15,
        z = p.z + Math.cos(a) * 2.15
      if (g.blocked({ x, z }, 0.62)) continue
      g.cancel()
      g.stopPetting()
      Object.assign(g.p, { x, z, y: height(x, z), vx: 0, vz: 0, vy: 0, heading: a + Math.PI, grounded: true })
      Object.assign(g.cam, { yaw: a + 0.87, pitch: 0.31, arm: 4.5, dist: 4.5 })
      g.until = 0
      feedback(p.def.name + ' · ' + p.key + ' · close panel and press E')
      return
    }
  }
  get('sample').onclick = () => {
    const r = rng(2441),
      counts: Record<string, number> = {}
    for (let i = 0; i < 10000; i++) {
      const a = roll(id(), context(), r).appearance
      counts[a] = (counts[a] ?? 0) + 1
    }
    feedback(
      Object.entries(counts)
        .map(([name, count]) => name + ' ' + count)
        .join(' · '),
    )
  }
  get('stage').onclick = () => {
    const forced: Overrides = {
      appearance: select('look').value,
      size: select('size').value as Overrides['size'],
      personality: select('nature').value as Overrides['personality'],
    }
    for (let n = 0; n < 20; n++) {
      const a = g.cam.yaw + (n % 2 ? -1 : 1) * (n === 0 ? 0.4 : Math.ceil(n / 2) * 0.14)
      const point = { x: g.p.x - 4.4 * Math.sin(a), z: g.p.z - 4.4 * Math.cos(a) }
      const w = g.wildlife.stage(zone(), id(), point, forced)
      if (w) {
        w.heading = a
        feedback('Test only · ' + w.identity.instanceId)
        render()
        select('animal').value = w.identity.instanceId
        return
      }
    }
    feedback('No clear position or free allocation. Visit the selected zone or step away from protected creatures.')
  }
  let last = ''
  function render() {
    if (panel.hidden) return
    const all = [...g.wild, ...(g.partner ? [g.partner] : [])]
    const key = all.map((w) => w.identity.instanceId).join(',')
    if (key !== last) {
      options(
        'animal',
        all.map((w) => [
          w.identity.instanceId,
          registry[w.id].name + ' · ' + w.identity.appearance + ' · ' + w.identity.instanceId.split('-').pop(),
        ]),
      )
      last = key
    }
    get('counts').textContent =
      g.wild.length +
      ' / ' +
      g.wildlife.slots.length +
      ' wild · ' +
      g.state.creatures.length +
      ' owned\n' +
      zones
        .map((z) => z.name + ' ' + g.wild.filter((w) => w.identity.origin.zone === z.id).length + '/' + z.capacity)
        .join(' · ')
    const w = all.find((t) => t.identity.instanceId === select('animal').value)
    if (!w) return
    const i = w.identity,
      o = i.origin,
      z = zones.find((t) => t.id === o.zone)!
    const m = w.mind?.snapshot(local)
    get('details').textContent = [
      i.instanceId,
      registry[w.id].name + ' · ' + i.speciesRarity + ' / ' + i.appearance + ' · ' + i.appearanceRarity,
      i.size + ' × ' + i.scale.toFixed(2) + ' · ' + i.personality + ' · ' + (i.traits.join(', ') || 'no traits'),
      o.region + ' / ' + o.zone + ' / ' + o.time + ' at ' + o.x.toFixed(1) + ', ' + o.z.toFixed(1),
      new Date(i.spawnedAt).toISOString(),
      w.ownerId ? 'Owned by ' + w.ownerId : 'Wild · ' + dist(g.p, w).toFixed(1) + ' m',
      m
        ? m.mood +
          ' · safety ' +
          Math.round(m.safety) +
          ' / trust ' +
          Math.round(m.trust) +
          ' / stress ' +
          Math.round(m.stress)
        : 'Trust ' + w.trust,
      'Coat eligible now · ' + appearances(w.id, g.wildlife.context(z)).some((a) => a.value === i.appearance),
      'Available here · ' +
        g.wildlife
          .options(zone())
          .map((o) => o.value + ' × ' + Number(o.weight.toFixed(2)))
          .join(', '),
    ].join('\n')
  }
  const timer = setInterval(render, 300)
  signal.addEventListener(
    'abort',
    () => {
      clearInterval(timer)
      host.remove()
    },
    { once: true },
  )
}
