// Save state, inventory, progression and quests (no rendering code here).
import { ITEMS, STORY_QUESTS, ACHIEVEMENTS, CREATURES, BIOMES, rarityRank } from './data.js';
import { rng } from '../babylon/src/layout.ts';

export const SAVE_KEY = 'creature-rancher-save-v1';
export const BASE_SLOTS = 20, WAREHOUSE_SLOTS = 60, STACK = 99, MAX_BOND = 10, MAX_LEVEL = 60;

export function newState() {
  return {
    v: 1,
    created: Date.now(),
    player: { name: 'Tamer', level: 1, exp: 0, gold: 100, gems: 5, hp: 100, map: 'forest' },
    stats: { tamed: 0, ridden: 0, quests: 0, playTime: 0, foraged: 0, rideDist: 0, fainted: 0, petted: 0 },
    inv: [{ id: 'F001', qty: 5 }, { id: 'F002', qty: 3 }],
    wh: [],
    gear: [],
    creatures: [],
    activeUid: null,
    mountsRidden: [],
    story: { i: 0, p: 0 },
    daily: { date: '', list: [] },
    ach: {},
    visited: {},
    log: [],
    nextUid: 1,
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    const base = newState();
    // shallow-merge so saves from older versions pick up new fields
    for (const k of Object.keys(base)) if (s[k] === undefined) s[k] = base[k];
    s.stats = { ...base.stats, ...s.stats };
    s.player = { ...base.player, ...s.player };
    return s;
  } catch (e) { return null; }
}
export function saveState(s) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); return true; } catch (e) { return false; }
}
export function hasSave() {
  try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; }
}
export function deleteSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
}

// ---------------------------------------------------------------- progression
export const expToNext = (l) => 60 + l * 20;
export const bondToNext = (b) => 30 * b;
export const maxHp = (s) => 100 + (s.player.level - 1) * 4;

export function addExp(s, amt) {
  let ups = 0;
  s.player.exp += Math.round(amt);
  while (s.player.level < MAX_LEVEL && s.player.exp >= expToNext(s.player.level)) {
    s.player.exp -= expToNext(s.player.level);
    s.player.level++;
    ups++;
  }
  return ups;
}
export function addBond(c, amt) {
  if (c.bond >= MAX_BOND) return 0;
  let ups = 0;
  c.bondExp += amt;
  while (c.bond < MAX_BOND && c.bondExp >= bondToNext(c.bond)) {
    c.bondExp -= bondToNext(c.bond);
    c.bond++;
    ups++;
  }
  if (c.bond >= MAX_BOND) c.bondExp = 0;
  return ups;
}

// ---------------------------------------------------------------- inventory
export const capacity = (s) => BASE_SLOTS + s.gear.reduce((a, id) => a + (ITEMS[id].slots || 0), 0);
export const count = (list, id) => list.reduce((a, sl) => a + (sl.id === id ? sl.qty : 0), 0);
export function addTo(list, cap, id, qty) {
  for (const sl of list) {
    if (qty <= 0) break;
    if (sl.id === id && sl.qty < STACK) { const n = Math.min(qty, STACK - sl.qty); sl.qty += n; qty -= n; }
  }
  while (qty > 0 && list.length < cap) { const n = Math.min(qty, STACK); list.push({ id, qty: n }); qty -= n; }
  return qty; // leftover that did not fit
}
export function removeFrom(list, id, qty) {
  if (count(list, id) < qty) return false;
  for (let i = list.length - 1; i >= 0 && qty > 0; i--) {
    const sl = list[i];
    if (sl.id !== id) continue;
    const n = Math.min(qty, sl.qty);
    sl.qty -= n; qty -= n;
    if (sl.qty <= 0) list.splice(i, 1);
  }
  return true;
}
export const addItem = (s, id, qty) => addTo(s.inv, capacity(s), id, qty);

export function log(s, msg) {
  s.log.unshift({ t: Date.now(), msg });
  if (s.log.length > 60) s.log.length = 60;
}

// ---------------------------------------------------------------- quests
export const objTarget = (obj) => obj.count ?? obj.distance ?? obj.level ?? 1;

function objMatches(obj, type, data) {
  if (obj.type !== type) return false;
  if (type === 'forage') return !obj.item || obj.item === data.item;
  if (type === 'tame') {
    const c = data.def;
    if (obj.biome && c.biome !== obj.biome) return false;
    if (obj.minRarity && rarityRank(c.rarity) < rarityRank(obj.minRarity)) return false;
    if (obj.creature && c.id !== obj.creature) return false;
  }
  return true;
}
function stateProgress(s, obj) {
  switch (obj.type) {
    case 'level': return s.player.level;
    case 'bond': return Math.max(0, ...s.creatures.map((c) => c.bond));
    case 'species': return new Set(s.creatures.map((c) => c.id)).size;
    default: return null;
  }
}
export function questProgress(s, q, p) {
  const sp = stateProgress(s, q.obj);
  return Math.min(objTarget(q.obj), sp != null ? sp : p);
}
export const currentStory = (s) => STORY_QUESTS[s.story.i] || null;

export function questEvent(s, type, data = {}) {
  const amt = type === 'forage' ? data.qty : type === 'ride' ? data.distance : 1;
  const story = currentStory(s);
  if (story && objMatches(story.obj, type, data)) s.story.p += amt;
  for (const d of s.daily.list) if (!d.done && objMatches(d.obj, type, data)) d.p += amt;
  return checkQuests(s);
}
export function checkQuests(s) {
  const done = [];
  for (let guard = 0; guard < 20; guard++) {
    const q = currentStory(s);
    if (!q || questProgress(s, q, s.story.p) < objTarget(q.obj)) break;
    done.push(q);
    s.story.i++;
    s.story.p = 0;
    s.stats.quests++;
  }
  for (const d of s.daily.list) {
    if (!d.done && questProgress(s, d, d.p) >= objTarget(d.obj)) { d.done = true; done.push(d); s.stats.quests++; }
  }
  return done;
}

export function grantReward(s, r) {
  const parts = [];
  let levels = 0;
  if (r.exp) { levels += addExp(s, r.exp); parts.push(`+${r.exp} EXP`); }
  if (r.gold) { s.player.gold += r.gold; parts.push(`+${r.gold} 🪙`); }
  if (r.gems) { s.player.gems += r.gems; parts.push(`+${r.gems} 💎`); }
  if (r.items) for (const [id, q] of Object.entries(r.items)) {
    const left = addItem(s, id, q);
    if (left > 0) addTo(s.wh, WAREHOUSE_SLOTS, id, left);
    parts.push(`${ITEMS[id].icon} ${ITEMS[id].name} ×${q}`);
  }
  if (r.gear && !s.gear.includes(r.gear)) { s.gear.push(r.gear); parts.push(`${ITEMS[r.gear].icon} ${ITEMS[r.gear].name}`); }
  return { text: parts.join(' · '), levels };
}

// Three daily quests, seeded by date so they stay the same all day.
export function ensureDaily(s) {
  const today = new Date().toISOString().slice(0, 10);
  if (s.daily.date === today) return false;
  let seed = 0;
  for (const ch of today) seed = (seed * 31 + ch.charCodeAt(0)) | 0;
  const R = rng(seed);
  const pick = (arr) => arr[Math.floor(R() * arr.length)];
  const lvl = s.player.level;
  const unlocked = Object.values(BIOMES).filter((b) => b.key !== 'city' && b.minLevel <= lvl);
  const scale = 1 + Math.floor(lvl / 10) * 0.5;
  const templates = [
    () => { const n = 2 + Math.floor(R() * 3); return { name: 'Daily Taming', desc: `Tame ${n} creatures anywhere.`, obj: { type: 'tame', count: n }, reward: { exp: Math.round(120 * scale), gold: Math.round(150 * scale) } }; },
    () => { const n = 8 + Math.floor(R() * 8); return { name: 'Daily Forage', desc: `Gather ${n} items from forage spots.`, obj: { type: 'forage', count: n }, reward: { exp: Math.round(80 * scale), gold: Math.round(100 * scale) } }; },
    () => { const d = 400 + Math.floor(R() * 5) * 100; return { name: 'Daily Ride', desc: `Ride a mount for ${d} m.`, obj: { type: 'ride', distance: d }, reward: { exp: Math.round(100 * scale), gold: Math.round(120 * scale) } }; },
    () => { const b = pick(unlocked); return { name: `${b.name} Survey`, desc: `Tame a creature in ${b.name}.`, obj: { type: 'tame', count: 1, biome: b.key }, reward: { exp: Math.round(150 * scale), gold: Math.round(150 * scale), gems: 2 } }; },
    () => ({ name: 'Uncommon Bond', desc: 'Tame an Uncommon (or rarer) creature.', obj: { type: 'tame', count: 1, minRarity: 'Uncommon' }, reward: { exp: Math.round(150 * scale), gold: Math.round(180 * scale), gems: 1 } }),
  ];
  const idx = [0, 1, 2, 3, 4].sort(() => R() - 0.5).slice(0, 3);
  s.daily = { date: today, list: idx.map((i, k) => ({ id: `D${k + 1}`, daily: true, p: 0, done: false, ...templates[i]() })) };
  return true;
}

export function checkAchievements(s) {
  const out = [];
  for (const a of ACHIEVEMENTS) {
    if (!s.ach[a.id] && a.check(s)) { s.ach[a.id] = Date.now(); s.player.gems += a.gems; out.push(a); }
  }
  return out;
}

export const rareOwned = (s) => s.creatures.filter((c) => rarityRank(CREATURES[c.id].rarity) >= 2).length;
