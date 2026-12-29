// DOM UI: HUD, minimap, toasts and panels.
import {
  ITEMS, CREATURES, BIOMES, BIOME_ORDER, MOUNTS, ABILITIES, RARITY_COLOR, SHOP_STOCK, STORY_QUESTS,
  ACHIEVEMENTS, TAMING, NPCS, tierFor, rarityRank, sellPrice,
} from './data.js';
import * as S from './game.js';

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rc = (r) => RARITY_COLOR[r];
let G;
let current = null;

export function initUI(game) {
  G = game;
  $('panel-close').onclick = () => closePanel();
  $('panel-body').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || !current) return;
    const cur = current;
    cur.handle(b.dataset.act, b.dataset);
    if (current === cur) refresh();
  });
}

// In-game confirm / text prompt (browser dialogs are blocked in some embeds).
// Resolves true/false, or the entered string / null when `input` is given.
export function ask(msg, { input = null, ok = 'OK', danger = false } = {}) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'modal';
    wrap.innerHTML = `<div class="modal-box" role="dialog" aria-modal="true"><p>${msg}</p>
      ${input !== null ? '<input id="modal-input" type="text" maxlength="16" autocomplete="off">' : ''}
      <div class="btns"><button class="btn ${danger ? 'danger' : 'primary'}" data-v="1">${ok}</button><button class="btn" data-v="0">Cancel</button></div></div>`;
    document.body.appendChild(wrap);
    const field = wrap.querySelector('input');
    if (field) { field.value = input; field.focus(); field.select(); } else wrap.querySelector('[data-v="1"]').focus();
    const done = (yes) => { wrap.remove(); resolve(input !== null ? (yes ? field.value : null) : yes); };
    wrap.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) done(b.dataset.v === '1'); });
    wrap.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') done(true);
      if (e.key === 'Escape') done(false);
    });
  });
}

// ---------------------------------------------------------------- panel plumbing
export function openPanel(id, title, render, handle = () => {}, onClose = null) {
  if (current?.onClose) current.onClose();
  current = { id, title, render, handle, onClose };
  G.panelOpen = true;
  $('panel').classList.remove('hidden');
  refresh();
}
export function refresh() {
  if (!current) return;
  $('panel-title').innerHTML = current.title;
  const body = $('panel-body');
  const scroll = body.scrollTop;
  body.innerHTML = current.render();
  body.scrollTop = scroll;
}
export function closePanel() {
  if (!current) return;
  const cb = current.onClose;
  current = null;
  G.panelOpen = false;
  $('panel').classList.add('hidden');
  if (cb) cb();
}
export const panelId = () => current?.id || null;

export function toast(msg, kind = '') {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.innerHTML = msg;
  $('toasts').prepend(el);
  while ($('toasts').children.length > 6) $('toasts').lastChild.remove();
  setTimeout(() => el.classList.add('out'), 3800);
  setTimeout(() => el.remove(), 4400);
}
let bannerTimer = 0;
export function banner(title, sub = '', color = '#fff') {
  const b = $('banner');
  b.querySelector('h1').textContent = title;
  b.querySelector('h1').style.color = color;
  b.querySelector('p').textContent = sub;
  b.classList.remove('hidden', 'out');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => b.classList.add('out'), 2600);
}

const bar = (v, max, cls = '') => `<div class="mini-bar ${cls}"><i style="width:${Math.max(0, Math.min(100, (v / max) * 100))}%"></i></div>`;
const tag = (r) => `<span class="tag" style="color:${rc(r)};border-color:${rc(r)}">${r}</span>`;

// ---------------------------------------------------------------- HUD
export function updateHUD() {
  const s = G.state, P = G.player, p = s.player;
  $('hud-level').textContent = p.level;
  $('hud-gold').textContent = p.gold.toLocaleString();
  $('hud-gems').textContent = p.gems;
  $('hud-tier').textContent = tierFor(p.level).name;
  const need = S.expToNext(p.level);
  $('bar-exp').style.width = `${p.level >= S.MAX_LEVEL ? 100 : (p.exp / need) * 100}%`;
  $('txt-exp').textContent = p.level >= S.MAX_LEVEL ? 'MAX' : `${p.exp} / ${need} EXP`;
  const mh = S.maxHp(s);
  $('bar-hp').style.width = `${(P.hp / mh) * 100}%`;
  $('txt-hp').textContent = `${Math.ceil(P.hp)} / ${mh} HP`;
  $('bar-st').style.width = `${P.stamina}%`;
  const showOx = G.map.def.hazard === 'oxygen';
  $('wrap-ox').classList.toggle('hidden', !showOx);
  if (showOx) $('bar-ox').style.width = `${P.oxygen}%`;
  $('area-name').textContent = `${G.map.def.icon} ${G.map.def.name}`;
  $('area-hazard').textContent = G.map.def.hazard ? `⚠ ${G.map.def.hazardText}` : `Lv ${G.map.def.levelRange}`;

  // companion card
  const c = G.companion, card = $('hud-companion');
  if (!c) card.classList.add('hidden');
  else {
    card.classList.remove('hidden');
    const r = c.rec, ab = c.ability, m = c.mount;
    const maxB = r.bond >= S.MAX_BOND;
    let mountLine = '<span class="dim">Not rideable</span>';
    if (m) {
      if (P.mounted) mountLine = `<b class="ok">Riding</b> · [R] dismount${isFinite(m.stamina) ? ` · stamina ${Math.ceil(c.stamina)}/${m.stamina}` : ''}`;
      else if (r.bond < m.bond) mountLine = `<span class="dim">Rideable at Bond ${m.bond}</span>`;
      else if (!s.gear.includes('I006')) mountLine = '<span class="warn">Needs a Mount Saddle</span>';
      else mountLine = '<b class="ok">[R] Ride</b>';
    }
    let abLine = '';
    if (ab) {
      if (r.bond < ab.bond) abLine = `<span class="dim">${ab.name} unlocks at Bond ${ab.bond}</span>`;
      else if (ab.type === 'Passive') abLine = `✦ ${ab.name} <span class="dim">(passive)</span>`;
      else abLine = c.cd > 0 ? `[Q] ${ab.name} <span class="dim">${Math.ceil(c.cd)}s</span>` : `<b class="ok">[Q] ${ab.name}</b>${ab.type === 'Mount' && !P.mounted ? ' <span class="dim">(ride)</span>' : ''}`;
    }
    card.innerHTML = `<div class="cmp-head"><span class="cmp-icon">${c.def.icon}</span><div><b>${esc(c.name)}</b> ${tag(c.def.rarity)}<br><small>Bond Lv ${r.bond}${maxB ? ' (max)' : ''}</small></div></div>
      ${bar(maxB ? 1 : r.bondExp, maxB ? 1 : S.bondToNext(r.bond), 'bond')}
      <div class="cmp-line">${mountLine}${P.mounted ? '' : ' · <b class="ok">[F] Pet</b>'}</div>${abLine ? `<div class="cmp-line">${abLine}</div>` : ''}`;
  }

  // quest tracker
  const q = S.currentStory(s);
  const dailyDone = s.daily.list.filter((d) => d.done).length;
  $('hud-quest').innerHTML = q
    ? `<div class="q-title">📜 ${esc(q.name)}</div><div class="q-desc">${esc(q.desc)}</div>
       ${bar(S.questProgress(s, q, s.story.p), S.objTarget(q.obj), 'quest')}
       <div class="q-foot"><span>${fmtProgress(q, S.questProgress(s, q, s.story.p))}</span><span>Daily ${dailyDone}/${s.daily.list.length} · [J]</span></div>`
    : `<div class="q-title">📜 All story quests complete!</div><div class="q-foot"><span>Daily ${dailyDone}/${s.daily.list.length} · [J]</span></div>`;
}
const fmtProgress = (q, p) => q.obj.type === 'ride' ? `${Math.floor(p)} / ${q.obj.distance} m` : `${Math.floor(p)} / ${S.objTarget(q.obj)}`;

export function setPrompt(text) {
  const el = $('prompt');
  if (!text) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  el.innerHTML = text;
}

export function drawMinimap() {
  const cv = $('minimap'), ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height, cx = W / 2, cy = H / 2, R = W / 2 - 4, range = 70;
  const P = G.player, yaw = G.cam.yaw;
  const rx = Math.cos(yaw), rz = -Math.sin(yaw), fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const toScreen = (x, z, clamp = false) => {
    const dx = x - P.pos.x, dz = z - P.pos.z;
    let sx = (dx * rx + dz * rz) / range * R, sy = -(dx * fx + dz * fz) / range * R;
    const d = Math.hypot(sx, sy);
    if (d > R) { if (!clamp) return null; sx *= (R - 3) / d; sy *= (R - 3) / d; }
    return [cx + sx, cy + sy];
  };
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = 'rgba(12,16,34,0.78)'; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  for (let r = R / 3; r < R; r += R / 3) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); }
  // sky islands
  if (G.map.islands) {
    ctx.fillStyle = 'rgba(124,195,90,0.35)';
    for (const i of G.map.islands) { const s = toScreen(i.x, i.z, false); if (s) { ctx.beginPath(); ctx.arc(s[0], s[1], (i.r / range) * R, 0, Math.PI * 2); ctx.fill(); } }
  }
  const dot = (p, col, r) => { if (!p) return; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, Math.PI * 2); ctx.fill(); };
  for (const n of G.map.forage) if (n.ready) dot(toScreen(n.pos.x, n.pos.z), n.gold ? '#ffd54f' : '#8bc34a', 2);
  for (const it of G.map.interactables) {
    const p = toScreen(it.pos.x, it.pos.z, it.type === 'portal');
    if (!p) continue;
    ctx.fillStyle = it.type === 'portal' ? '#b388ff' : it.type === 'npc' ? '#ffe082' : '#80deea';
    ctx.fillRect(p[0] - 4, p[1] - 4, 8, 8);
  }
  const tracker = G.trackerActive;
  for (const w of G.wilds) {
    const rare = rarityRank(w.def.rarity) >= 2;
    const p = toScreen(w.pos.x, w.pos.z, tracker && rare);
    if (!p) continue;
    dot(p, rc(w.def.rarity), rare ? 4 : 3);
    if (tracker && rare) { ctx.strokeStyle = rc(w.def.rarity); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p[0], p[1], 7 + Math.sin(G.time * 5) * 1.5, 0, Math.PI * 2); ctx.stroke(); }
  }
  if (G.companion && !G.player.mounted) dot(toScreen(G.companion.pos.x, G.companion.pos.z), '#a5ffb5', 3);
  // player arrow
  const hx = Math.sin(P.heading), hz = Math.cos(P.heading);
  const ax = hx * rx + hz * rz, ay = -(hx * fx + hz * fz);
  const ang = Math.atan2(ay, ax);
  ctx.translate(cx, cy); ctx.rotate(ang);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-5, 5); ctx.lineTo(-2, 0); ctx.lineTo(-5, -5); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(128,222,234,0.6)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
}

// ---------------------------------------------------------------- inventory
export function openInventory() {
  let sel = null;
  openPanel('inv', '🎒 Bag', () => {
    const s = G.state, cap = S.capacity(s);
    let html = `<div class="sub">${s.inv.length} / ${cap} slots · 🪙 ${s.player.gold.toLocaleString()} · 💎 ${s.player.gems}</div><div class="grid">`;
    for (let i = 0; i < cap; i++) {
      const sl = s.inv[i];
      if (!sl) { html += '<div class="slot empty"></div>'; continue; }
      const it = ITEMS[sl.id];
      html += `<button class="slot ${sel === i ? 'sel' : ''}" data-act="sel" data-i="${i}" title="${esc(it.name)}" style="border-color:${rc(it.rarity)}55"><span class="ic">${it.icon}</span><span class="qty">${sl.qty}</span></button>`;
    }
    html += '</div>';
    const sl = s.inv[sel];
    if (sl) {
      const it = ITEMS[sl.id];
      const useLabel = it.cat === 'Food' ? (G.companion ? `Feed ${esc(G.companion.name)}` : null) : it.usable ? 'Use' : null;
      html += `<div class="detail"><div class="big-ic">${it.icon}</div><div><b>${it.name}</b> ${tag(it.rarity)}<br><span class="dim">${it.cat}${it.bond ? ` · +${it.bond} bond · likes: ${it.prefers}` : ''}</span><p>${it.effect}</p>
        ${useLabel ? `<button class="btn" data-act="use" data-id="${it.id}">${useLabel}</button>` : ''}
        ${it.cat === 'Food' && !G.companion ? '<span class="dim">Tame a creature to feed it, or use food to tame wild creatures [E].</span>' : ''}</div></div>`;
    }
    html += '<h3>Gear</h3><div class="gear">';
    const gear = ['I006', 'I007', 'I008', 'I001', 'I002', 'I003'];
    for (const id of gear) {
      const it = ITEMS[id], own = s.gear.includes(id);
      html += `<div class="gear-item ${own ? 'own' : ''}" title="${esc(it.effect)}"><span class="ic">${it.icon}</span><span>${it.name}</span><small>${own ? 'Owned' : 'Not owned'}</small></div>`;
    }
    return html + '</div>';
  }, (act, d) => {
    if (act === 'sel') sel = +d.i;
    if (act === 'use') { G.useItem(d.id); if (!G.state.inv[sel]) sel = null; }
  });
}

// ---------------------------------------------------------------- creatures / stable
export function openCreatures(inStable = false) {
  let selUid = G.state.activeUid ?? G.state.creatures[0]?.uid;
  let sort = 'recent';
  openPanel('creatures', inStable ? '🐴 Creature Stable' : '🐾 My Creatures', () => {
    const s = G.state;
    if (!s.creatures.length) return '<p class="empty-msg">You have no creatures yet.<br>Find a wild creature, press <b>[E]</b> and feed it until it trusts you.</p>';
    let list = [...s.creatures];
    if (sort === 'rarity') list.sort((a, b) => rarityRank(CREATURES[b.id].rarity) - rarityRank(CREATURES[a.id].rarity));
    else if (sort === 'bond') list.sort((a, b) => b.bond - a.bond || b.bondExp - a.bondExp);
    else list.reverse();
    list.sort((a, b) => (b.favorite ? 1 : 0) - (a.favorite ? 1 : 0));
    const species = new Set(s.creatures.map((c) => c.id)).size;
    let html = `<div class="sub">${s.creatures.length} creatures · ${species}/15 species ·
      sort: ${['recent', 'rarity', 'bond'].map((k) => `<button class="chip ${sort === k ? 'on' : ''}" data-act="sort" data-k="${k}">${k}</button>`).join('')}</div><div class="two-col"><div class="clist">`;
    for (const c of list) {
      const d = CREATURES[c.id];
      html += `<button class="crow ${selUid === c.uid ? 'sel' : ''}" data-act="sel" data-uid="${c.uid}">
        <span class="ic">${d.icon}</span><span class="cname">${c.favorite ? '⭐ ' : ''}${esc(c.nickname || d.name)}${s.activeUid === c.uid ? ' <span class="ok">●</span>' : ''}<br><small style="color:${rc(d.rarity)}">${d.rarity} · Bond ${c.bond}</small></span></button>`;
    }
    html += '</div>';
    const c = s.creatures.find((x) => x.uid === selUid);
    if (c) {
      const d = CREATURES[c.id], m = MOUNTS[c.id], ab = ABILITIES[c.id];
      const maxB = c.bond >= S.MAX_BOND;
      html += `<div class="cdetail"><div class="big-ic">${d.icon}</div>
        <h3>${esc(c.nickname || d.name)} ${tag(d.rarity)}</h3>
        <div class="dim">${d.species}${c.nickname ? ` · ${d.name}` : ''} · ${BIOMES[d.biome].name}</div>
        <p><b>Role:</b> ${d.role}<br><b>Trait:</b> ${d.trait}</p>
        <p><b>Bond Lv ${c.bond}</b>${maxB ? ' (max)' : ` — ${c.bondExp}/${S.bondToNext(c.bond)}`}</p>${bar(maxB ? 1 : c.bondExp, maxB ? 1 : S.bondToNext(c.bond), 'bond')}
        ${m ? `<p><b>Mount:</b> ${m.type} · ${m.speed}× speed · stamina ${isFinite(m.stamina) ? m.stamina : '∞'} · rideable at Bond ${m.bond}</p>` : '<p class="dim">Not rideable</p>'}
        ${ab ? `<p><b>${ab.name}</b> <span class="dim">(${ab.type}${ab.cd ? `, ${ab.cd}s cooldown` : ''}, Bond ${ab.bond})</span><br>${ab.effect}</p>` : ''}
        <div class="btns">
          ${s.activeUid === c.uid ? '<button class="btn" data-act="stow">Send to stable</button>' : '<button class="btn primary" data-act="active">Set as partner</button>'}
          <button class="btn" data-act="rename">Rename</button>
          <button class="btn" data-act="fav">${c.favorite ? 'Unfavorite' : 'Favorite'}</button>
          ${inStable ? `<button class="btn danger" data-act="release">Release</button>` : ''}
        </div>
        <div class="dim small">Tamed ${new Date(c.acquired).toLocaleDateString()}${inStable ? '' : ' · Release creatures at the Creature Stable in Neon City'}</div></div>`;
    }
    return html + '</div>';
  }, (act, d) => {
    const s = G.state;
    const c = s.creatures.find((x) => x.uid === selUid);
    if (act === 'sort') sort = d.k;
    if (act === 'sel') selUid = +d.uid;
    if (!c) return;
    if (act === 'active') G.setActiveCompanion(c.uid);
    if (act === 'stow') G.setActiveCompanion(null);
    if (act === 'fav') c.favorite = !c.favorite;
    if (act === 'rename') {
      ask(`Nickname for ${CREATURES[c.id].name} (leave blank to reset)`, { input: c.nickname || '', ok: 'Save name' }).then((n) => {
        if (n === null) return;
        c.nickname = n.trim().slice(0, 16);
        if (G.companion?.rec === c) G.companion.build();
        G.save(); refresh();
      });
    }
    if (act === 'release') {
      if (c.favorite) { toast('Unfavorite this creature before releasing it.', 'warn'); return; }
      ask(`Release ${esc(c.nickname || CREATURES[c.id].name)} back into the wild? This cannot be undone.`, { ok: 'Release', danger: true }).then((yes) => {
        if (!yes) return;
        if (s.activeUid === c.uid) G.setActiveCompanion(null);
        s.creatures = s.creatures.filter((x) => x !== c);
        S.log(s, `Released ${CREATURES[c.id].name}`);
        selUid = s.creatures[0]?.uid;
        G.save(); refresh();
      });
    }
    G.save();
  });
}

// ---------------------------------------------------------------- shop
export function openShop() {
  let tab = 'buy';
  openPanel('shop', '🛒 Trader Luma — Market Stall', () => {
    const s = G.state;
    let html = `<div class="tabs">${['buy', 'sell'].map((t) => `<button class="tab ${tab === t ? 'on' : ''}" data-act="tab" data-t="${t}">${t === 'buy' ? 'Buy' : 'Sell'}</button>`).join('')}
      <span class="wallet">🪙 ${s.player.gold.toLocaleString()} · 💎 ${s.player.gems}</span></div>`;
    if (tab === 'buy') {
      html += '<div class="rows">';
      for (const id of SHOP_STOCK) {
        const it = ITEMS[id];
        const owned = it.gear && s.gear.includes(id);
        const price = it.gems ? `💎 ${it.gems}` : `🪙 ${it.price}`;
        const afford = it.gems ? s.player.gems >= it.gems : s.player.gold >= it.price;
        html += `<div class="row-item"><span class="ic">${it.icon}</span><div class="grow"><b>${it.name}</b> ${tag(it.rarity)}<br><small class="dim">${it.effect}${it.bond ? ` · +${it.bond} bond · likes ${it.prefers}` : ''}</small></div>
          <span class="price">${price}</span>
          ${owned ? '<span class="dim">Owned</span>' : `<button class="btn" data-act="buy" data-id="${id}" data-n="1" ${afford ? '' : 'disabled'}>Buy</button>
          ${it.cat === 'Food' && !it.gems ? `<button class="btn" data-act="buy" data-id="${id}" data-n="5" ${s.player.gold >= it.price * 5 ? '' : 'disabled'}>×5</button>` : ''}`}</div>`;
      }
      html += '</div>';
    } else {
      const items = [...new Set(s.inv.map((x) => x.id))].filter((id) => sellPrice(id) > 0);
      if (!items.length) html += '<p class="empty-msg">Nothing to sell.</p>';
      html += '<div class="rows">';
      for (const id of items) {
        const it = ITEMS[id], n = S.count(s.inv, id);
        html += `<div class="row-item"><span class="ic">${it.icon}</span><div class="grow"><b>${it.name}</b> ×${n}</div><span class="price">🪙 ${sellPrice(id)} ea</span>
          <button class="btn" data-act="sell" data-id="${id}" data-n="1">Sell 1</button><button class="btn" data-act="sell" data-id="${id}" data-n="${n}">Sell all</button></div>`;
      }
      html += '</div>';
    }
    return html;
  }, (act, d) => {
    const s = G.state;
    if (act === 'tab') tab = d.t;
    if (act === 'buy') {
      const it = ITEMS[d.id], n = +d.n;
      if (it.gear) {
        if (s.gear.includes(it.id)) return;
        if (s.player.gold < it.price) return toast('Not enough gold.', 'warn');
        s.player.gold -= it.price; s.gear.push(it.id);
        toast(`Bought ${it.icon} ${it.name}!`, 'good');
      } else {
        const cost = it.gems ? it.gems * n : it.price * n;
        const have = it.gems ? s.player.gems : s.player.gold;
        if (have < cost) return toast(`Not enough ${it.gems ? 'gems' : 'gold'}.`, 'warn');
        const left = S.addItem(s, it.id, n);
        const bought = n - left;
        if (!bought) return toast('Your bag is full.', 'warn');
        const paid = it.gems ? it.gems * bought : it.price * bought;
        if (it.gems) s.player.gems -= paid; else s.player.gold -= paid;
        toast(`Bought ${it.icon} ${it.name} ×${bought}`, 'good');
      }
      G.save();
    }
    if (act === 'sell') {
      const n = +d.n;
      if (S.removeFrom(s.inv, d.id, n)) { s.player.gold += sellPrice(d.id) * n; toast(`Sold ${ITEMS[d.id].name} ×${n} for 🪙 ${sellPrice(d.id) * n}`); G.save(); }
    }
  });
}

// ---------------------------------------------------------------- warehouse
export function openWarehouse() {
  openPanel('wh', '📦 Warehouse', () => {
    const s = G.state;
    const col = (list, cap, act, title) => {
      let h = `<div class="whcol"><h3>${title} <small>${list.length}/${cap}</small></h3><div class="grid">`;
      list.forEach((sl, i) => { const it = ITEMS[sl.id]; h += `<button class="slot" data-act="${act}" data-i="${i}" title="${esc(it.name)} — click to move"><span class="ic">${it.icon}</span><span class="qty">${sl.qty}</span></button>`; });
      for (let i = list.length; i < Math.min(cap, list.length + 6); i++) h += '<div class="slot empty"></div>';
      return h + '</div></div>';
    };
    return `<div class="sub">Click a stack to move it between your bag and city storage.</div><div class="two-col even">
      ${col(s.inv, S.capacity(s), 'dep', '🎒 Bag')}${col(s.wh, S.WAREHOUSE_SLOTS, 'wd', '📦 Storage')}</div>`;
  }, (act, d) => {
    const s = G.state;
    const [from, to, cap] = act === 'dep' ? [s.inv, s.wh, S.WAREHOUSE_SLOTS] : [s.wh, s.inv, S.capacity(s)];
    const sl = from[+d.i];
    if (!sl) return;
    const left = S.addTo(to, cap, sl.id, sl.qty);
    const moved = sl.qty - left;
    if (!moved) return toast('No room.', 'warn');
    S.removeFrom(from, sl.id, moved);
    G.save();
  });
}

// ---------------------------------------------------------------- research lab
export const trainCost = (c) => 60 + c.bond * 60;
export function openLab() {
  openPanel('lab', '🔬 Professor Moss — Research Lab', () => {
    const s = G.state;
    let html = `<div class="npc-say">"Fascinating specimens! For a small research fee I can run bonding sessions with your creatures — each one is worth <b>+40 bond</b>."</div>
      <div class="sub">🪙 ${s.player.gold.toLocaleString()}</div><div class="rows">`;
    if (!s.creatures.length) html += '<p class="empty-msg">Bring me a creature first!</p>';
    for (const c of s.creatures) {
      const d = CREATURES[c.id], maxB = c.bond >= S.MAX_BOND, cost = trainCost(c);
      html += `<div class="row-item"><span class="ic">${d.icon}</span><div class="grow"><b>${esc(c.nickname || d.name)}</b> ${tag(d.rarity)}<br><small>Bond Lv ${c.bond}</small>${bar(maxB ? 1 : c.bondExp, maxB ? 1 : S.bondToNext(c.bond), 'bond')}</div>
        ${maxB ? '<span class="ok">Max bond</span>' : `<button class="btn" data-act="train" data-uid="${c.uid}" ${s.player.gold >= cost ? '' : 'disabled'}>Train 🪙 ${cost}</button>`}</div>`;
    }
    return html + '</div>';
  }, (act, d) => {
    if (act === 'train') {
      const s = G.state, c = s.creatures.find((x) => x.uid === +d.uid);
      if (!c || s.player.gold < trainCost(c)) return;
      s.player.gold -= trainCost(c);
      G.giveBond(c, 40, 'training');
    }
  });
}

// ---------------------------------------------------------------- travel
export function openTravel(via = 'Portal Gate') {
  openPanel('travel', `🌀 ${via}`, () => {
    const s = G.state;
    let html = '<div class="sub">Choose a destination.</div><div class="rows">';
    for (const k of BIOME_ORDER) {
      const b = BIOMES[k], locked = s.player.level < b.minLevel, here = G.map.key === k;
      const species = Object.values(CREATURES).filter((c) => c.biome === k);
      html += `<div class="row-item ${locked ? 'locked' : ''}"><span class="ic">${b.icon}</span><div class="grow"><b>${b.name}</b> <small class="dim">Lv ${b.levelRange}</small><br>
        <small class="dim">${b.terrain} · ${b.weatherText} · ${b.hazard ? `⚠ ${b.hazardText}` : 'Safe'} · ${b.feature}</small>
        ${species.length ? `<br><small>${species.map((c) => `<span style="color:${rc(c.rarity)}" title="${c.rarity}">${c.icon} ${c.name}</span>`).join(' · ')}</small>` : ''}</div>
        ${here ? '<span class="ok">You are here</span>' : locked ? `<span class="warn">🔒 Lv ${b.minLevel}</span>` : `<button class="btn primary" data-act="go" data-k="${k}">Travel</button>`}</div>`;
    }
    return html + '</div>';
  }, (act, d) => {
    if (act === 'go') { closePanel(); G.travel(d.k); }
  });
}

// ---------------------------------------------------------------- quests
export function openQuests() {
  let tab = 'story';
  openPanel('quests', '📜 Journal', () => {
    const s = G.state;
    let html = `<div class="tabs">${[['story', 'Story'], ['daily', 'Daily'], ['ach', 'Achievements'], ['stats', 'Stats'], ['log', 'Log']].map(([k, l]) => `<button class="tab ${tab === k ? 'on' : ''}" data-act="tab" data-t="${k}">${l}</button>`).join('')}</div>`;
    const rw = (r) => [r.exp && `${r.exp} EXP`, r.gold && `🪙 ${r.gold}`, r.gems && `💎 ${r.gems}`, r.gear && `${ITEMS[r.gear].icon} ${ITEMS[r.gear].name}`, ...(r.items ? Object.entries(r.items).map(([id, q]) => `${ITEMS[id].icon}×${q}`) : [])].filter(Boolean).join(' · ');
    if (tab === 'story') {
      html += '<div class="rows">';
      STORY_QUESTS.forEach((q, i) => {
        const done = i < s.story.i, cur = i === s.story.i;
        if (i > s.story.i + 1) return;
        const p = cur ? S.questProgress(s, q, s.story.p) : done ? S.objTarget(q.obj) : 0;
        html += `<div class="row-item quest ${done ? 'done' : ''} ${cur ? 'cur' : ''}"><span class="ic">${done ? '✅' : cur ? '📜' : '🔒'}</span><div class="grow"><b>${q.name}</b> <small class="dim">— ${q.npc}</small><br><small>${cur || done ? esc(q.desc) : '???'}</small>
          ${cur ? `${bar(p, S.objTarget(q.obj), 'quest')}<small>${fmtProgress(q, p)}</small>` : ''}<br><small class="dim">Reward: ${rw(q.reward)}</small></div></div>`;
      });
      if (s.story.i >= STORY_QUESTS.length) html += '<p class="empty-msg">You finished the story. You are a true Creature Rancher!</p>';
      html += '</div>';
    } else if (tab === 'daily') {
      html += `<div class="sub">Resets daily · ${s.daily.date}</div><div class="rows">`;
      for (const d of s.daily.list) {
        const p = S.questProgress(s, d, d.p);
        html += `<div class="row-item quest ${d.done ? 'done' : 'cur'}"><span class="ic">${d.done ? '✅' : '🗓️'}</span><div class="grow"><b>${esc(d.name)}</b><br><small>${esc(d.desc)}</small>
          ${d.done ? '' : `${bar(p, S.objTarget(d.obj), 'quest')}<small>${fmtProgress(d, p)}</small>`}<br><small class="dim">Reward: ${rw(d.reward)}</small></div></div>`;
      }
      html += '</div>';
    } else if (tab === 'ach') {
      html += '<div class="rows">';
      for (const a of ACHIEVEMENTS) {
        const got = !!s.ach[a.id];
        html += `<div class="row-item ${got ? 'done' : 'locked'}"><span class="ic">${got ? '🏆' : '🔒'}</span><div class="grow"><b>${a.name}</b><br><small class="dim">${a.desc}</small></div><span class="price">💎 ${a.gems}</span></div>`;
      }
      html += '</div>';
    } else if (tab === 'stats') {
      const st = s.stats;
      const rows = [
        ['Level', `${s.player.level} — ${tierFor(s.player.level).name}`], ['Creatures tamed', st.tamed], ['Creatures owned', s.creatures.length],
        ['Rare+ owned', S.rareOwned(s)], ['Species discovered', `${new Set(s.creatures.map((c) => c.id)).size} / 15`], ['Times ridden', st.ridden],
        ['Mounts unlocked', s.mountsRidden.length], ['Distance ridden', `${Math.floor(st.rideDist)} m`], ['Items foraged', st.foraged],
        ['Quests completed', st.quests], ['Biomes visited', `${Object.keys(s.visited).length} / 8`], ['Play time', fmtTime(st.playTime)],
      ];
      html += `<table class="stats">${rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}</table>
        <div class="btns"><button class="btn danger" data-act="reset">Delete save &amp; restart</button></div>`;
    } else {
      html += s.log.length ? `<ul class="log">${s.log.map((l) => `<li><small class="dim">${new Date(l.t).toLocaleTimeString()}</small> ${esc(l.msg)}</li>`).join('')}</ul>` : '<p class="empty-msg">Nothing yet.</p>';
    }
    return html;
  }, (act, d) => {
    if (act === 'tab') tab = d.t;
    if (act === 'reset') {
      ask('Delete your save and start over? This cannot be undone.', { ok: 'Delete save', danger: true })
        .then((yes) => { if (yes) { S.deleteSave(); G.noSave = true; location.reload(); } });
    }
  });
}
const fmtTime = (sec) => { const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60); return h ? `${h}h ${m}m` : `${m}m`; };

// ---------------------------------------------------------------- taming
export function openTame(w) {
  w.taming = true;
  const def = w.def;
  openPanel('tame', `${def.icon} Taming: <span style="color:${rc(def.rarity)}">${def.name}</span>`, () => {
    if (!G.wilds.includes(w)) return '<p>The creature is gone.</p>';
    const s = G.state, need = TAMING.threshold[def.rarity];
    const foods = [...new Set(s.inv.map((x) => x.id))].filter((id) => ITEMS[id].cat === 'Food');
    let html = `<div class="tame-head"><div class="big-ic">${def.icon}</div><div><b>${def.name}</b> ${tag(def.rarity)}<br><span class="dim">${def.species} · ${def.role}</span><br>
      <small>Likes: ${def.types.join(', ')} food · Trait: ${def.trait}</small></div></div>
      <div class="trust"><span>Trust</span>${bar(w.trust, need, 'trust')}<span>${Math.min(w.trust, need)} / ${need}</span></div>
      <div class="sub">Pick a food. Foods it likes (♥) give double trust and are refused less often.</div><div class="rows">`;
    if (!foods.length) html += '<p class="empty-msg">You have no food! Gather from bushes and roots, or buy some from Trader Luma in Neon City.</p>';
    for (const id of foods) {
      const it = ITEMS[id], liked = it.prefers === 'Any' || def.types.includes(it.prefers);
      const gain = it.bond * (liked ? 2 : 1);
      html += `<div class="row-item"><span class="ic">${it.icon}</span><div class="grow"><b>${it.name}</b> ×${S.count(s.inv, id)} ${liked ? '<span class="liked">♥ likes</span>' : ''}<br><small class="dim">${id === 'F008' ? 'Guaranteed tame' : `+${gain} trust`}</small></div>
        <button class="btn primary" data-act="feed" data-id="${id}">Feed</button></div>`;
    }
    return html + '</div>';
  }, (act, d) => {
    if (act === 'feed') G.feed(w, d.id);
  }, () => { w.taming = false; });
}

// ---------------------------------------------------------------- dialog
export function openDialog(npcId) {
  const npc = NPCS[npcId];
  let i = 0;
  openPanel('dialog', `💬 ${npc.name} <small class="dim">— ${npc.role}</small>`, () => {
    const lines = npc.lines || ['...'];
    const q = S.currentStory(G.state);
    let html = `<div class="npc-say">"${esc(lines[i])}"</div>`;
    if (q && q.npc === npc.name && i === lines.length - 1) html += `<div class="sub">Current quest: <b>${esc(q.name)}</b> — ${esc(q.desc)}</div>`;
    html += '<div class="btns">';
    if (i < lines.length - 1) html += '<button class="btn primary" data-act="next">Next ▸</button>';
    else html += '<button class="btn primary" data-act="close">Thanks!</button>';
    if (npc.id === 'N004') html += '<button class="btn" data-act="boat">⛵ Boat travel</button>';
    return html + '</div>';
  }, (act) => {
    if (act === 'next') i++;
    if (act === 'close') closePanel();
    if (act === 'boat') openTravel("Captain Tide's Boat");
  });
}

// ---------------------------------------------------------------- help
export function openHelp() {
  openPanel('help', '❓ How to play', () => `
    <div class="help">
      <h3>Graphics</h3>
      <div class="sub">Lower the quality if the game feels slow. Shortcut: <kbd>G</kbd></div>
      <div class="btns">${[['high', 'High — shadows, bloom, dense grass'], ['medium', 'Medium'], ['low', 'Low — fastest']].map(([k, l]) => `<button class="btn ${G.gfx() === k ? 'primary' : ''}" data-act="gfx" data-q="${k}">${l}</button>`).join('')}</div>
      <h3>Controls</h3>
      <table class="stats">
        <tr><td>W A S D / arrows</td><td>Move</td></tr><tr><td>Shift</td><td>Sprint (uses stamina; scares rare creatures)</td></tr>
        <tr><td>Space</td><td>Jump · hold while falling on a flying mount to glide</td></tr><tr><td>Mouse drag</td><td>Rotate camera · wheel to zoom</td></tr>
        <tr><td>E</td><td>Interact: tame, gather, talk, open buildings, use portals</td></tr><tr><td>R</td><td>Ride / dismount your partner</td></tr><tr><td>F</td><td>Pet your partner</td></tr>
        <tr><td>Q</td><td>Partner ability</td></tr><tr><td>I · C · J</td><td>Bag · Creatures · Journal</td></tr><tr><td>G</td><td>Change graphics quality</td></tr><tr><td>Esc</td><td>Close window</td></tr>
      </table>
      <h3>Taming</h3><p>Walk up to a wild creature and press <b>E</b>. Feed it until its trust meter fills. Foods it likes (♥) count double. Rare and rarer creatures run if you sprint or ride close to them, so walk up slowly.</p>
      <h3>Bonding &amp; riding</h3><p>Your partner gains bond while it follows you, when you pet it (<b>F</b>, once a minute counts), when you feed it, and when Professor Moss trains it. Rideable creatures can be mounted once their bond is high enough and you own a <b>Mount Saddle</b>. Higher bond unlocks abilities.</p>
      <h3>Biomes</h3><p>Use Portal Gates to travel. New biomes unlock as you level up. Each one has its own hazard: heat, ice, oxygen, lava, falls or darkness. Some creatures protect you from them.</p>
      <p class="dim small">Progress auto-saves in this browser.</p>
    </div>`, (act, d) => { if (act === 'gfx') G.setQuality(d.q); });
}
