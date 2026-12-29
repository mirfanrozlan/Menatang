// Creature Rancher — main loop, player controller, interactions.
import * as THREE from 'three';
import * as D from './data.js';
import * as S from './game.js';
import { buildMap } from './world.js';
import { createAtmosphere } from './lighting.js';
import { Wild, Companion, lerpAngle } from './creatures.js';
import { makeHumanoid, animateHumanoid, animatePetting, makeShadow, disposeObject, U, blobOpacity } from './models.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as UI from './ui.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const dist2D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// ---------------------------------------------------------------- renderer
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 1200);

// ---- graphics quality presets (G cycles, remembered per browser)
const QUALITY = {
  high: { label: 'High', dpr: 2, shadows: true, shadowSize: 2048, bloom: true, grass: 1, seg: 160 },
  medium: { label: 'Medium', dpr: 1.25, shadows: true, shadowSize: 1024, bloom: true, grass: 0.45, seg: 128 },
  low: { label: 'Low', dpr: 1, shadows: false, shadowSize: 512, bloom: false, grass: 0, seg: 96 },
};
let gfx = 'high';
try { gfx = localStorage.getItem('creature-rancher-gfx') || (innerWidth < 900 ? 'medium' : 'high'); } catch (e) { /* storage blocked */ }
if (!QUALITY[gfx]) gfx = 'high';

// HDR path: scene -> bloom -> ACES / sRGB. On Low or without renderable
// half-floats, let the renderer do the same output conversion directly.
const hdr = renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float');
let composer = null, bloom = null;
function setBloom(enabled) {
  if (enabled && hdr && !composer) {
    const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, {
      type: THREE.HalfFloatType, samples: Math.min(4, renderer.capabilities.maxSamples),
    });
    composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight));
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  } else if (!enabled && composer) {
    // r160's UnrealBloomPass.dispose omits the bright-pass material.
    bloom.materialHighPassFilter.dispose();
    for (const pass of composer.passes) pass.dispose();
    composer.dispose();
    composer = bloom = null;
  }
}

function resize() {
  const q = QUALITY[gfx];
  const ratio = Math.min(window.devicePixelRatio, q.dpr);
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight);
  composer?.setPixelRatio(ratio);
  composer?.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

const atmosphere = createAtmosphere(scene, U.time);

const G = {
  scene, camera, renderer, state: null, map: null, wilds: [], respawns: [], companion: null,
  panelOpen: false, running: false, time: 0, cam: { yaw: Math.PI, pitch: 0.38, dist: 9 },
  effects: [], trackerActive: false, gfx: () => gfx, rideAcc: 0, saveTimer: 0, hudTimer: 0, noSave: false, interaction: null,
};
window.rancher = G;

const P = G.player = {
  pos: new THREE.Vector3(), vel: new THREE.Vector3(), heading: 0, onGround: true,
  hp: 100, stamina: 100, oxygen: 100, sprinting: false, gliding: false, swimming: false, mounted: false,
  moveFrac: 0, buffs: { speed: null, potion: 0, burrow: 0 }, lastHurt: -99, timers: { follow: 0, ride: 0, finder: 0, ore: 0, gust: 6 }, gust: null,
};
P.model = makeHumanoid();
P.shadow = makeShadow(0.45);
scene.add(P.model, P.shadow);
const lamp = new THREE.PointLight(0xd8c8ff, 0, 26, 1.2);
scene.add(lamp);

// ---------------------------------------------------------------- input
const K = {};
const pressed = new Set();
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (!e.repeat) pressed.add(e.code);
  K[e.code] = true;
});
addEventListener('keyup', (e) => { K[e.code] = false; });
addEventListener('blur', () => { for (const k in K) K[k] = false; });
let drag = null;
canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  G.cam.yaw -= (e.clientX - drag.x) * 0.006;
  G.cam.pitch = clamp(G.cam.pitch + (e.clientY - drag.y) * 0.005, -0.15, 1.3);
  drag = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener('pointerup', () => { drag = null; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => { G.cam.dist = clamp(G.cam.dist + Math.sign(e.deltaY) * 0.8, 4, 20); e.preventDefault(); }, { passive: false });

// ---------------------------------------------------------------- effects
// soft round sprite so particles aren't hard squares
const dotTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
function burst(pos, color, n = 24, speed = 4, life = 0.9, up = 2.5) {
  const geo = new THREE.BufferGeometry();
  const arr = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) {
    arr[i * 3] = pos.x; arr[i * 3 + 1] = pos.y; arr[i * 3 + 2] = pos.z;
    const a = Math.random() * Math.PI * 2, s = Math.random() * speed;
    vel.push(Math.cos(a) * s, Math.random() * up + 0.5, Math.sin(a) * s);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const mat = new THREE.PointsMaterial({ color: new THREE.Color(color).multiplyScalar(1.6), size: 0.5, map: dotTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const pts = new THREE.Points(geo, mat);
  scene.add(pts);
  G.effects.push({ pts, vel, t: 0, life });
}
const heartTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.beginPath(); x.moveTo(32, 56);
  x.bezierCurveTo(-6, 30, 8, 4, 32, 20); x.bezierCurveTo(56, 4, 70, 30, 32, 56); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
function hearts(pos, n) {
  const arr = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) {
    arr.set([pos.x + rand(-0.4, 0.4), pos.y + rand(0, 0.3), pos.z + rand(-0.4, 0.4)], i * 3);
    vel.push(rand(-0.3, 0.3), rand(0.8, 1.5), rand(-0.3, 0.3));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xff4f86, size: 0.42, map: heartTex, transparent: true, depthWrite: false }));
  scene.add(pts);
  G.effects.push({ pts, vel, t: 0, life: 1.4, gravity: 0.2 });
}
function updateEffects(dt) {
  for (let i = G.effects.length - 1; i >= 0; i--) {
    const e = G.effects[i];
    e.t += dt;
    const a = e.pts.geometry.attributes.position;
    for (let k = 0; k < a.count; k++) {
      e.vel[k * 3 + 1] -= (e.gravity ?? 3) * dt;
      a.array[k * 3] += e.vel[k * 3] * dt; a.array[k * 3 + 1] += e.vel[k * 3 + 1] * dt; a.array[k * 3 + 2] += e.vel[k * 3 + 2] * dt;
    }
    a.needsUpdate = true;
    e.pts.material.opacity = 1 - e.t / e.life;
    if (e.t >= e.life) { scene.remove(e.pts); e.pts.geometry.dispose(); e.pts.material.dispose(); G.effects.splice(i, 1); }
  }
}

// weather particles
const WEATHER = {
  rain: { color: 0xa8c8ff, size: 0.12, vy: -24, vx: 1, n: 1200, sway: 0 },
  snow: { color: 0xffffff, size: 0.3, vy: -3, vx: 1.5, n: 1200, sway: 1 },
  ash: { color: 0xff8a50, size: 0.2, vy: -1.2, vx: 0.8, n: 700, sway: 0.6 },
  sand: { color: 0xe0b878, size: 0.16, vy: -0.6, vx: 9, n: 900, sway: 0.3 },
  spores: { color: 0x84ffff, size: 0.16, vy: 0.3, vx: 0.2, n: 400, sway: 0.5 },
  neon: { color: 0xff80ff, size: 0.14, vy: 0.4, vx: 0, n: 250, sway: 0.5 },
};
let weather = null;
function setWeather(type) {
  if (weather) { scene.remove(weather.pts); weather.pts.geometry.dispose(); weather.pts.material.dispose(); weather = null; }
  if (type === 'rain?') type = Math.random() < 0.4 ? 'rain' : null;
  const w = WEATHER[type];
  if (!w) return;
  const geo = new THREE.BufferGeometry(), arr = new Float32Array(w.n * 3);
  for (let i = 0; i < w.n; i++) { arr[i * 3] = P.pos.x + rand(-40, 40); arr[i * 3 + 1] = P.pos.y + rand(-5, 25); arr[i * 3 + 2] = P.pos.z + rand(-40, 40); }
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: w.color, size: w.size * 1.6, map: dotTex, transparent: true, opacity: 0.85, depthWrite: false }));
  pts.frustumCulled = false;
  scene.add(pts);
  weather = { pts, w };
}
function updateWeather(dt) {
  if (!weather) return;
  const { pts, w } = weather, a = pts.geometry.attributes.position.array;
  for (let i = 0; i < a.length; i += 3) {
    a[i] += (w.vx + Math.sin(G.time + i) * w.sway) * dt;
    a[i + 1] += w.vy * dt;
    if (a[i + 1] < P.pos.y - 5) a[i + 1] += 30;
    if (a[i + 1] > P.pos.y + 25) a[i + 1] -= 30;
    if (a[i] - P.pos.x > 40) a[i] -= 80; else if (a[i] - P.pos.x < -40) a[i] += 80;
    if (a[i + 2] - P.pos.z > 40) a[i + 2] -= 80; else if (a[i + 2] - P.pos.z < -40) a[i + 2] += 80;
  }
  pts.geometry.attributes.position.needsUpdate = true;
}

// ---------------------------------------------------------------- notifications
function onLevels(n) {
  if (!n) return;
  const s = G.state, lv = s.player.level;
  P.hp = S.maxHp(s);
  UI.banner(`Level ${lv}!`, D.tierFor(lv).name, '#ffe082');
  burst(P.pos.clone().setY(P.pos.y + 1), 0xffe082, 40, 5, 1.2, 4);
  for (const b of Object.values(D.BIOMES)) if (b.minLevel > lv - n && b.minLevel <= lv && b.minLevel > 1) UI.toast(`🔓 ${b.icon} <b>${b.name}</b> unlocked! Travel there through a Portal Gate.`, 'good');
  const prevTier = D.tierFor(lv - n), tier = D.tierFor(lv);
  if (tier.id !== prevTier.id) UI.toast(`🏅 New rank: <b>${tier.name}</b> — ${tier.unlocks}`, 'good');
  S.log(s, `Reached level ${lv}`);
  handleQuests(S.checkQuests(s));
}
function handleQuests(done) {
  const s = G.state;
  for (const q of done) {
    const { text, levels } = S.grantReward(s, q.reward);
    UI.toast(`✅ Quest complete: <b>${q.name}</b><br><small>${text}</small>`, 'good');
    S.log(s, `Quest complete: ${q.name}`);
    if (!q.daily) {
      const next = S.currentStory(s);
      if (next) setTimeout(() => UI.toast(`📜 New quest: <b>${next.name}</b>`, ''), 1200);
    }
    onLevels(levels);
  }
  for (const a of S.checkAchievements(s)) {
    UI.toast(`🏆 Achievement: <b>${a.name}</b> (+${a.gems} 💎)`, 'rare');
    S.log(s, `Achievement: ${a.name}`);
  }
}
const questEvent = (type, data) => handleQuests(S.questEvent(G.state, type, data));

G.save = () => { if (G.state && !G.noSave) { G.state.player.hp = Math.ceil(P.hp); S.saveState(G.state); } };

// ---------------------------------------------------------------- companion
G.setActiveCompanion = (uid) => {
  if (G.companion) {
    if (P.mounted) dismount(true);
    G.companion.dispose();
    G.companion = null;
  }
  const rec = G.state.creatures.find((c) => c.uid === uid);
  G.state.activeUid = rec ? rec.uid : null;
  if (!rec) return;
  G.companion = new Companion(rec, scene);
  if (G.map) G.companion.place(P);
};
G.giveBond = (rec, amt, why = '') => {
  const ups = S.addBond(rec, amt);
  const name = rec.nickname || D.CREATURES[rec.id].name;
  if (ups) {
    UI.toast(`💞 ${name} reached <b>Bond Lv ${rec.bond}</b>!`, 'good');
    const m = D.MOUNTS[rec.id], ab = D.ABILITIES[rec.id];
    if (m && rec.bond >= m.bond && rec.bond - ups < m.bond) UI.toast(`🐎 ${name} can now be ridden! ${G.state.gear.includes('I006') ? 'Press [R].' : 'Get a Mount Saddle first.'}`, 'good');
    if (ab && rec.bond >= ab.bond && rec.bond - ups < ab.bond && ab.bond > 1) UI.toast(`✦ ${name} learned <b>${ab.name}</b>!`, 'good');
    if (G.companion?.rec === rec) burst(G.companion.pos.clone().setY(G.companion.pos.y + 1), 0xff80ab, 30, 3, 1, 3);
    handleQuests(S.checkQuests(G.state));
  } else if (why) UI.toast(`${name} +${amt} bond`);
  if (ups || why) G.save();
};

// ---------------------------------------------------------------- petting
const PET_TIME = 2.4, PET_BOND = 5, PET_COOLDOWN = 60;
const petReady = new WeakMap(); // creature record -> game time when petting gives bond again
let petting = null; // { c, t, heart }
let petPose = 0;
function startPetting() {
  const c = G.companion;
  if (petting) return;
  if (!c) return UI.toast('No partner to pet. Tame a creature, then choose it in [C].', 'warn');
  if (P.mounted) return UI.toast(`Get off ${c.name} first. Press [R].`, 'warn');
  if (P.swimming || !P.onGround) return UI.toast('Stand on solid ground to pet your partner.', 'warn');
  if (dist2D(c.pos, P.pos) > 7) return UI.toast(`${c.name} is too far away.`, 'warn');
  petting = { c, t: 0, heart: 0.5 };
  c.petting = true;
}
function stopPetting() {
  if (!petting) return;
  petting.c.petting = false;
  petting = null;
}
function updatePetting(dt) {
  if (!petting) return;
  const { c } = petting;
  const walking = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].some((k) => K[k]);
  if (walking || G.panelOpen || P.mounted || P.swimming || !P.onGround || G.companion !== c || dist2D(c.pos, P.pos) > 8) return stopPetting();
  P.heading = lerpAngle(P.heading, Math.atan2(c.pos.x - P.pos.x, c.pos.z - P.pos.z), dt * 8);
  petting.t += dt;
  petting.heart -= dt;
  if (petting.heart <= 0) { petting.heart = 0.35; hearts(c.pos.clone().setY(c.pos.y + c.model.userData.height), 2); }
  if (petting.t < PET_TIME) return;
  stopPetting();
  G.state.stats.petted++;
  if (c.rec.bond < S.MAX_BOND && G.time >= (petReady.get(c.rec) ?? 0)) {
    petReady.set(c.rec, G.time + PET_COOLDOWN);
    G.giveBond(c.rec, PET_BOND, 'petting');
  }
  handleQuests([]); // achievements
}

function toggleMount() {
  if (P.mounted) return dismount();
  const c = G.companion, s = G.state;
  if (!c) return UI.toast('No partner creature. Tame one, then choose it in [C].', 'warn');
  if (!c.mount) return UI.toast(`${c.name} can't be ridden.`, 'warn');
  if (c.rec.bond < c.mount.bond) return UI.toast(`${c.name} needs Bond Lv ${c.mount.bond} to be ridden (now ${c.rec.bond}).`, 'warn');
  if (!s.gear.includes('I006')) return UI.toast('You need a 🐴 Mount Saddle. Buy one from Trader Luma in Neon City.', 'warn');
  if (dist2D(c.pos, P.pos) > 7) return UI.toast(`${c.name} is too far away.`, 'warn');
  if (isFinite(c.mount.stamina) && c.stamina < 10) return UI.toast(`${c.name} is too tired. Let it rest a moment.`, 'warn');
  P.mounted = true;
  c.mounted = true;
  s.stats.ridden++;
  if (!s.mountsRidden.includes(c.rec.id)) { s.mountsRidden.push(c.rec.id); S.log(s, `First ride on ${c.def.name}`); }
  burst(P.pos.clone().setY(P.pos.y + 1), 0xa5ffb5, 20, 3);
}
function dismount(silent = false) {
  if (!P.mounted) return;
  P.mounted = false;
  P.gliding = false;
  const c = G.companion;
  if (c) {
    c.mounted = false;
    c.pos.set(P.pos.x + Math.cos(P.heading) * 1.6, P.pos.y, P.pos.z - Math.sin(P.heading) * 1.6);
  }
  P.buffs.burrow = 0;
  if (!silent) P.vel.y = Math.max(P.vel.y, 3);
}

function useAbility() {
  const c = G.companion;
  if (!c || !c.ability) return UI.toast('Your partner has no ability.', 'warn');
  const ab = c.ability;
  if (c.rec.bond < ab.bond) return UI.toast(`${ab.name} unlocks at Bond Lv ${ab.bond}.`, 'warn');
  if (ab.type === 'Passive') return UI.toast(`${ab.name} is passive: ${ab.effect}.`);
  if (ab.type === 'Mount' && !P.mounted) return UI.toast(`Ride ${c.name} to use ${ab.name}.`, 'warn');
  if (c.cd > 0) return UI.toast(`${ab.name} ready in ${Math.ceil(c.cd)}s.`);
  c.cd = ab.cd;
  const fx = Math.sin(P.heading), fz = Math.cos(P.heading);
  const at = P.pos.clone().setY(P.pos.y + 1);
  switch (ab.key) {
    case 'sprint': P.buffs.speed = { mul: 1.6, t: 3 }; burst(at, 0x9ccc65, 20, 3); break;
    case 'sprint2': P.buffs.speed = { mul: 1.8, t: 4 }; burst(at, 0x81d4fa, 24, 3); break;
    case 'dash': P.buffs.speed = { mul: 3, t: 0.45 }; burst(at, 0xe8d3a8, 30, 4); break;
    case 'burrow': P.buffs.speed = { mul: 1.4, t: 4 }; P.buffs.burrow = 4; burst(P.pos, 0xd4a056, 40, 4, 1, 2); break;
    case 'stormdash': P.vel.y = Math.max(P.vel.y, 11); P.onGround = false; P.buffs.speed = { mul: 3, t: 0.6 }; burst(at, 0xfff176, 40, 6, 0.8, 4); break;
    case 'blink': {
      for (let d = 12; d > 2; d -= 2) {
        const x = P.pos.x + fx * d, z = P.pos.z + fz * d, h = G.map.heightAt(x, z);
        if (h < -100 || Math.abs(x) > G.map.bound || Math.abs(z) > G.map.bound) continue;
        if (G.map.lava != null && h < G.map.lava) continue;
        burst(at, 0xe1bee7, 30, 3);
        P.pos.set(x, Math.max(h, P.pos.y), z);
        burst(P.pos.clone().setY(P.pos.y + 1), 0xb39ddb, 30, 3);
        break;
      }
      break;
    }
    case 'firebreath': {
      const n = 60, geoPos = at.clone().add(new THREE.Vector3(fx * 2, 0.5, fz * 2));
      for (let i = 0; i < 3; i++) setTimeout(() => burst(geoPos.clone().add(new THREE.Vector3(fx * i * 2, 0, fz * i * 2)), i % 2 ? 0xffb300 : 0xff5722, n / 3, 3, 0.7, 1.5), i * 90);
      let calmed = 0;
      for (const w of G.wilds) {
        const dx = w.pos.x - P.pos.x, dz = w.pos.z - P.pos.z, d = Math.hypot(dx, dz);
        if (d < 14 && (dx * fx + dz * fz) / (d || 1) > 0.2) { w.stun = 10; w.target = null; w.fleeing = 0; calmed++; }
      }
      UI.toast(calmed ? `🔥 ${calmed} wild creature${calmed > 1 ? 's are' : ' is'} calmed and won't flee for 10 s.` : '🔥 Fire Breath!');
      break;
    }
  }
}

// ---------------------------------------------------------------- items
G.useItem = (id) => {
  const s = G.state, it = D.ITEMS[id], c = G.companion;
  if (it.cat === 'Food') {
    if (!c) return UI.toast('No partner to feed.', 'warn');
    if (!S.removeFrom(s.inv, id, 1)) return;
    const liked = it.prefers === 'Any' || c.def.types.includes(it.prefers);
    burst(c.pos.clone().setY(c.pos.y + 1), 0xff80ab, 14, 2);
    G.giveBond(c.rec, it.bond * (liked ? 2 : 1), 'food');
    return;
  }
  switch (id) {
    case 'I004':
      if (!c) return UI.toast('No partner creature active.', 'warn');
      S.removeFrom(s.inv, id, 1); G.giveBond(c.rec, 20, 'booster'); break;
    case 'I005':
      S.removeFrom(s.inv, id, 1); P.buffs.potion = 300; UI.toast('🧪 +20% speed for 5 minutes!', 'good'); break;
    case 'I009':
      if (!c) return UI.toast('No partner creature active.', 'warn');
      S.removeFrom(s.inv, id, 1); c.rec.skin = !c.rec.skin; c.build(); UI.toast(`🎨 ${c.name} has a new look!`, 'good'); break;
    case 'I010':
      S.removeFrom(s.inv, id, 1); UI.closePanel(); travel('city'); break;
  }
  G.save();
};

// ---------------------------------------------------------------- taming
G.feed = (w, foodId) => {
  const s = G.state, food = D.ITEMS[foodId], def = w.def;
  if (!G.wilds.includes(w) || !S.removeFrom(s.inv, foodId, 1)) return;
  const liked = food.prefers === 'Any' || def.types.includes(food.prefers);
  burst(w.pos.clone().setY(w.pos.y + 1), 0xff80ab, 12, 2);
  if (foodId !== 'F008' && Math.random() < D.TAMING.refuse[def.rarity] * (liked ? 0.5 : 1)) {
    S.log(s, `${def.name} refused ${food.name}`);
    UI.toast(`${def.name} sniffed the ${food.name}... and refused it.`, 'warn');
    return;
  }
  const gain = food.bond * (liked ? 2 : 1);
  w.trust += gain;
  if (foodId === 'F008' || w.trust >= D.TAMING.threshold[def.rarity]) tameSuccess(w);
  else UI.toast(liked ? `${def.name} loves the ${food.name}! Trust +${gain}` : `${def.name} ate the ${food.name}. Trust +${gain}`);
};

function tameSuccess(w) {
  const s = G.state, def = w.def;
  const rec = { uid: s.nextUid++, id: def.id, nickname: '', bond: 1, bondExp: 0, favorite: false, skin: false, acquired: Date.now(), biome: G.map.key };
  s.creatures.push(rec);
  s.stats.tamed++;
  UI.closePanel();
  removeWild(w);
  burst(w.pos.clone().setY(w.pos.y + 1), new THREE.Color(D.RARITY_COLOR[def.rarity]).getHex(), 60, 5, 1.4, 5);
  UI.banner(`${def.name} tamed!`, `${def.rarity} ${def.species}`, D.RARITY_COLOR[def.rarity]);
  S.log(s, `Tamed a ${def.rarity} ${def.name} in ${G.map.def.name}`);
  s.player.gold += D.TAMING.gold[def.rarity];
  const levels = S.addExp(s, D.TAMING.exp[def.rarity]);
  UI.toast(`+${D.TAMING.exp[def.rarity]} EXP · +${D.TAMING.gold[def.rarity]} 🪙`, 'good');
  if (!s.activeUid) { G.setActiveCompanion(rec.uid); UI.toast(`${def.name} is now your partner and will follow you.`, 'good'); }
  else UI.toast(`${def.name} was sent to your stable. Switch partners with [C].`);
  onLevels(levels);
  questEvent('tame', { def });
  G.save();
}

function removeWild(w) {
  const i = G.wilds.indexOf(w);
  if (i >= 0) G.wilds.splice(i, 1);
  w.dispose(G.map);
  G.respawns.push(G.time + rand(20, 45));
  G.respawns.sort((a, b) => a - b);
}

function pickWeighted(arr, wf) {
  const tot = arr.reduce((a, x) => a + wf(x), 0);
  let r = Math.random() * tot;
  for (const x of arr) { r -= wf(x); if (r <= 0) return x; }
  return arr[arr.length - 1];
}
function spawnWild(initial) {
  const map = G.map;
  const pool = D.CREATURE_LIST.filter((c) => c.biome === map.key);
  if (!pool.length || !map.def.zones.length) return;
  const zone = pickWeighted(map.def.zones, (z) => z.max);
  const def = pickWeighted(pool, (c) => D.SPAWN_WEIGHT[c.rarity] * (c.rarity === 'Common' ? 1 : zone.rare));
  for (let tries = 0; tries < 60; tries++) {
    const p = map.randomPoint();
    if (Math.hypot(p.x - map.spawn.x, p.z - map.spawn.z) < 12) continue;
    if (!initial && Math.hypot(p.x - P.pos.x, p.z - P.pos.z) < 25) continue;
    if (!map.canStand(def, p.x, p.z)) continue;
    const w = new Wild(def, map, p.x, p.z);
    G.wilds.push(w);
    if (!initial && D.rarityRank(def.rarity) >= 2) UI.toast(`✨ A ${def.rarity} <b style="color:${D.RARITY_COLOR[def.rarity]}">${def.name}</b> has appeared in ${map.def.name}!`, 'rare');
    return;
  }
}

// ---------------------------------------------------------------- travel
function applyLook(map) {
  const look = D.LOOK[map.key];
  renderer.toneMappingExposure = look.exposure;
  atmosphere.apply(map, look);
  if (bloom) [bloom.strength, bloom.radius, bloom.threshold] = look.bloom;
}

function loadMap(key, keepPos = null) {
  for (const w of G.wilds) w.dispose(G.map);
  G.wilds = [];
  G.respawns = [];
  if (G.map) { scene.remove(G.map.group); disposeObject(G.map.group); }
  const map = G.map = buildMap(key, QUALITY[gfx]);
  applyLook(map);
  scene.add(map.group);
  P.vel.set(0, 0, 0);
  if (keepPos) P.pos.copy(keepPos);
  else { P.pos.copy(map.spawn); P.heading = 0; P.oxygen = 100; G.cam.yaw = Math.PI; }
  if (G.companion) { G.companion.mounted = false; P.mounted = false; G.companion.place(P); }
  for (let i = 0; i < map.maxWild; i++) spawnWild(true);
  setWeather(map.def.weather);
  lamp.intensity = map.dark ? 22 : 0;
  const s = G.state;
  s.player.map = key;
  if (keepPos) return;
  UI.banner(map.def.name, map.def.hazard ? `⚠ ${map.def.hazardText}` : map.def.feature, '#ffffff');
  if (!s.visited[key]) {
    s.visited[key] = true;
    if (Object.keys(s.visited).length > 1) {
      const levels = S.addExp(s, 100);
      setTimeout(() => UI.toast(`🗺️ Discovered ${map.def.name}! +100 EXP`, 'good'), 900);
      onLevels(levels);
    }
    handleQuests([]);
  }
  G.save();
}
function travel(key) {
  const b = D.BIOMES[key];
  if (G.state.player.level < b.minLevel) return UI.toast(`${b.name} unlocks at level ${b.minLevel}.`, 'warn');
  $('fade').classList.add('on');
  setTimeout(() => { loadMap(key); $('fade').classList.remove('on'); }, 450);
}
G.travel = travel;

function setQuality(q) {
  if (!QUALITY[q]) return;
  gfx = q;
  try { localStorage.setItem('creature-rancher-gfx', q); } catch (e) { /* storage blocked */ }
  const Q = QUALITY[q];
  renderer.shadowMap.enabled = Q.shadows;
  setBloom(Q.bloom);
  blobOpacity.value = Q.shadows ? 0.34 : 0.42;
  resize();
  scene.traverse((o) => {
    if (o.isMesh && o.userData.noShadow && o.material) o.material.opacity = blobOpacity.value;
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.needsUpdate = true; });
  });
  if (G.map) { const wasMounted = P.mounted; loadMap(G.map.key, P.pos.clone()); if (wasMounted && G.companion) { P.mounted = true; G.companion.mounted = true; } }
}
G.setQuality = setQuality;
G.cycleQuality = () => {
  const order = ['high', 'medium', 'low'];
  setQuality(order[(order.indexOf(gfx) + 1) % order.length]);
  UI.toast(`🖥️ Graphics: <b>${QUALITY[gfx].label}</b>`);
};
setQuality(gfx);

// ---------------------------------------------------------------- health
function hurt(amount, cause) {
  if (amount <= 0) return;
  P.hp -= amount;
  P.lastHurt = G.time;
  if (amount >= 4 || Math.random() < 0.05) {
    const el = $('hurt');
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  }
  if (P.hp <= 0) faint(cause);
}
function faint(cause) {
  const s = G.state;
  const lost = Math.floor(s.player.gold * 0.1);
  s.player.gold -= lost;
  s.stats.fainted++;
  P.hp = S.maxHp(s);
  P.stamina = 100;
  dismount(true);
  const why = { fall: 'took a bad fall', burn: 'got burned', drown: 'ran out of air', heat: 'collapsed from the heat' }[cause] || 'fainted';
  UI.toast(`💫 You ${why} and woke up in Neon City. Lost ${lost} 🪙.`, 'warn');
  S.log(s, `Fainted (${why})`);
  UI.closePanel();
  travel('city');
}

// ---------------------------------------------------------------- player
function updatePlayer(dt) {
  const map = G.map, s = G.state, c = G.companion;
  const blocked = G.panelOpen;
  let ix = 0, iz = 0;
  if (!blocked) {
    if (K.KeyW || K.ArrowUp) iz += 1;
    if (K.KeyS || K.ArrowDown) iz -= 1;
    if (K.KeyA || K.ArrowLeft) ix -= 1;
    if (K.KeyD || K.ArrowRight) ix += 1;
  }
  const yaw = G.cam.yaw;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  let mx = fx * iz + rx * ix, mz = fz * iz + rz * ix;
  const ml = Math.hypot(mx, mz), moving = ml > 0.01;
  if (moving) { mx /= ml; mz /= ml; }

  const mount = P.mounted ? c.mount : null;
  const groundH = map.heightAt(P.pos.x, P.pos.z);
  const deep = map.water != null && groundH < map.water - 0.9;
  const inWater = deep && P.pos.y <= map.water - 0.2;
  P.swimming = inWater;
  const waterMount = mount && mount.type === 'Water';
  const fins = s.gear.includes('I008');

  let speed;
  if (mount) {
    speed = 7.5 * mount.speed;
    if (inWater && !waterMount) speed = 3;
    if (!inWater && waterMount) speed = 6;
  } else speed = inWater ? (fins ? 5.5 : 3.4) : 6;

  const heat = map.def.hazard === 'heat' && !P.mounted;
  P.sprinting = false;
  if (!blocked && (K.ShiftLeft || K.ShiftRight) && moving) {
    if (mount) {
      if (!isFinite(mount.stamina) || c.stamina > 0) { P.sprinting = true; speed *= c.def.id === 'C004' ? 1.7 : 1.45; }
    } else if (P.stamina > 1 && (!inWater || fins)) { P.sprinting = true; speed *= 1.6; }
  }
  if (P.buffs.speed) { speed *= P.buffs.speed.mul; P.buffs.speed.t -= dt; if (P.buffs.speed.t <= 0) P.buffs.speed = null; }
  if (P.buffs.potion > 0) { speed *= 1.2; P.buffs.potion -= dt; }
  if (P.buffs.burrow > 0) P.buffs.burrow -= dt;

  // stamina
  if (P.sprinting && !mount) P.stamina -= (heat ? 27 : 18) * dt;
  else {
    let regen = 16;
    if (c && c.def.id === 'C002') regen *= 2; // Barkhorn: fast stamina regen
    if (heat) regen *= 0.4;
    P.stamina += regen * dt;
  }
  P.stamina = clamp(P.stamina, 0, 100);
  if (mount && isFinite(mount.stamina) && moving) {
    c.stamina -= (P.sprinting ? 5 : 1) * dt;
    if (c.stamina <= 0) { c.stamina = 0; dismount(); UI.toast(`${c.name} is tired and needs a rest.`, 'warn'); }
  }

  // movement
  const iceProof = P.mounted && (c.def.id === 'C006' || c.def.id === 'C007');
  const slippery = map.ice.length && P.onGround && !iceProof && map.isIce(P.pos.x, P.pos.z);
  const accel = slippery ? 1.2 : (P.onGround || inWater ? 14 : 4);
  let tvx = moving ? mx * speed : 0, tvz = moving ? mz * speed : 0;
  P.gliding = false;
  const canGlide = P.mounted && (mount.type === 'Air' || c.def.id === 'C009');
  if (!P.onGround && !inWater && K.Space && canGlide && P.vel.y < 0 && !blocked) {
    if (s.gear.includes('I007')) {
      P.gliding = true;
      P.vel.y = Math.max(P.vel.y, -2.2);
      if (!moving) { tvx = Math.sin(P.heading) * speed; tvz = Math.cos(P.heading) * speed; }
      tvx *= 1.35; tvz *= 1.35;
    } else if (!G.warnedHarness) {
      G.warnedHarness = true;
      UI.toast('🪂 Buy a Glide Harness from Trader Luma to glide on flying mounts.', 'warn');
    }
  }
  const k = Math.min(1, accel * dt);
  P.vel.x += (tvx - P.vel.x) * k;
  P.vel.z += (tvz - P.vel.z) * k;

  // wind gusts (Skyreach Isles)
  if (map.def.hazard === 'fall') {
    P.timers.gust -= dt;
    if (P.timers.gust <= 0) {
      const a = Math.random() * Math.PI * 2;
      P.gust = { x: Math.cos(a) * 4, z: Math.sin(a) * 4, t: 1.6 };
      P.timers.gust = rand(9, 16);
      UI.toast('💨 A gust of wind!', 'warn');
    }
    if (P.gust && P.gust.t > 0) { P.gust.t -= dt; P.pos.x += P.gust.x * dt; P.pos.z += P.gust.z * dt; }
  }

  if (pressed.has('Space') && !blocked && (P.onGround || inWater)) { P.vel.y = P.mounted ? 10 : 9; P.onGround = false; }
  P.vel.y -= 25 * dt;
  const wasGround = P.onGround;
  P.pos.x += P.vel.x * dt;
  P.pos.z += P.vel.z * dt;
  P.pos.y += P.vel.y * dt;

  // collisions
  const pr = P.mounted ? 0.8 : 0.4;
  for (const col of map.colliders) {
    const dx = P.pos.x - col.x, dz = P.pos.z - col.z, min = col.r + pr;
    if (dx > min || dx < -min || dz > min || dz < -min || P.pos.y > col.top) continue;
    const d = Math.hypot(dx, dz);
    if (d < min) { const kk = (min - d) / (d || 1); P.pos.x += dx * kk; P.pos.z += dz * kk; }
  }
  P.pos.x = clamp(P.pos.x, -map.bound, map.bound);
  P.pos.z = clamp(P.pos.z, -map.bound, map.bound);

  // ground / water / lava
  let g = map.heightAt(P.pos.x, P.pos.z);
  const onLava = map.lava != null && g < map.lava && g > -100;
  if (onLava) g = map.lava - 0.35;
  const water = map.water != null && g < map.water - 0.9;
  if (water) {
    const surf = map.water - (P.mounted ? 0.3 : 0.55);
    if (P.pos.y < surf) { P.pos.y = surf; if (P.vel.y < 0) P.vel.y = 0; }
    P.onGround = false;
  }
  if (P.pos.y <= g) {
    if (P.vel.y < -19 && !P.gliding) hurt((-P.vel.y - 19) * 4, 'fall');
    P.pos.y = g; P.vel.y = 0; P.onGround = true;
  } else if (!water) {
    if (wasGround && P.vel.y <= 0 && P.pos.y - g < 0.6) { P.pos.y = g; P.vel.y = 0; P.onGround = true; }
    else P.onGround = false;
  }
  if (P.pos.y < -45) {
    hurt(20, 'fall');
    if (P.hp > 0) {
      P.pos.copy(map.spawn); P.vel.set(0, 0, 0);
      if (G.companion) G.companion.place(P);
      UI.toast('You fell from the isles! A friendly breeze carried you back.', 'warn');
    }
  }

  // hazards
  const burrowed = P.buffs.burrow > 0;
  if (onLava && P.pos.y <= map.lava + 0.1 && !burrowed && !(P.mounted && c.ability?.key === 'lavawalk')) {
    hurt(22 * dt, 'burn');
    if (Math.random() < dt * 8) burst(P.pos.clone(), 0xff6d00, 6, 1.5, 0.5, 2);
  }
  if (map.def.hazard === 'oxygen') {
    if (inWater && !waterMount) { P.oxygen -= 7 * dt; if (P.oxygen <= 0) { P.oxygen = 0; hurt(10 * dt, 'drown'); } }
    else P.oxygen = Math.min(100, P.oxygen + 30 * dt);
  }
  if (heat && !burrowed && P.stamina <= 0.5) hurt(1.5 * dt, 'heat');
  if (G.time - P.lastHurt > 4) P.hp = Math.min(S.maxHp(s), P.hp + 2 * dt);

  // heading & visuals
  if (moving) P.heading = lerpAngle(P.heading, Math.atan2(mx, mz), dt * 12);
  const hs = Math.hypot(P.vel.x, P.vel.z);
  P.moveFrac = Math.min(1, hs / 6);
  if (P.mounted) {
    const d = hs * dt;
    s.stats.rideDist += d;
    G.rideAcc += d;
    if (G.rideAcc > 5) { questEvent('ride', { distance: G.rideAcc }); G.rideAcc = 0; }
    P.timers.ride += hs > 1 ? dt : 0;
    if (P.timers.ride > 3) { P.timers.ride = 0; G.giveBond(c.rec, 1); }
    const seat = c.model.userData.seat + (c.def.flyer ? c.model.userData.root.position.y : 0) - (burrowed ? 0.5 : 0);
    P.model.position.set(P.pos.x, P.pos.y + seat - 0.7, P.pos.z);
  } else P.model.position.copy(P.pos);
  P.model.rotation.y = P.heading;
  animateHumanoid(P.model, G.time, P.moveFrac, P.mounted, inWater && !P.mounted);
  petPose += ((petting ? 1 : 0) - petPose) * Math.min(1, dt * 8);
  if (petPose < 0.01 || P.mounted) petPose = 0;
  animatePetting(P.model, G.time, petPose, c ? c.model.userData.height : 1);
  const sg = Math.max(map.heightAt(P.pos.x, P.pos.z), map.water ?? -999, map.lava ?? -999);
  P.shadow.visible = sg > -100 && P.pos.y - sg < 30;
  P.shadow.position.set(P.pos.x, sg + 0.06, P.pos.z);
}

// passive companion abilities and bond over time
function updatePassives(dt) {
  const c = G.companion, s = G.state;
  G.trackerActive = false;
  if (!c) return;
  const ab = c.ability;
  const active = ab && c.rec.bond >= ab.bond;
  if (!P.mounted) {
    P.timers.follow += dt;
    if (P.timers.follow > 8) { P.timers.follow = 0; G.giveBond(c.rec, 1); }
  }
  if (!active) return;
  if (ab.key === 'tracker') G.trackerActive = true;
  if (ab.key === 'finder') {
    P.timers.finder += dt;
    if (P.timers.finder > 60) {
      P.timers.finder = 0;
      const id = Math.random() < 0.15 ? 'I004' : ['F001', 'F002', 'F003', 'F004'][Math.floor(Math.random() * 4)];
      if (S.addItem(s, id, 1) === 0) { UI.toast(`🐸 ${c.name} found ${D.ITEMS[id].icon} ${D.ITEMS[id].name}!`, 'good'); burst(c.pos.clone().setY(c.pos.y + 0.8), 0xffeb3b, 14, 2); }
    }
  }
  if (ab.key === 'ore') {
    P.timers.ore += dt;
    if (P.timers.ore > 90) {
      P.timers.ore = 0;
      if (Math.random() < 0.35) { s.player.gems += 1; UI.toast(`💎 ${c.name} dug up a gem!`, 'good'); }
      else { const g = Math.floor(rand(20, 50)); s.player.gold += g; UI.toast(`🪙 ${c.name} dug up ${g} gold!`, 'good'); }
      burst(c.pos.clone().setY(c.pos.y + 0.6), 0x80deea, 16, 2);
    }
  }
}

// ---------------------------------------------------------------- interaction
function findInteraction() {
  let best = null, bd = Infinity;
  const consider = (d, obj) => { if (d < bd) { bd = d; best = obj; } };
  for (const w of G.wilds) {
    const d = dist2D(w.pos, P.pos);
    if (d < 3 + w.def.size * 1.2) consider(d - 1, { kind: 'wild', w, label: `Tame <b style="color:${D.RARITY_COLOR[w.def.rarity]}">${w.def.name}</b> <small>(${w.def.rarity})</small>` });
  }
  for (const n of G.map.forage) {
    if (!n.ready) continue;
    const d = dist2D(n.pos, P.pos);
    if (d < 2.6) consider(d, { kind: 'forage', n, label: n.item ? `Gather ${D.ITEMS[n.item].icon} ${D.ITEMS[n.item].name}` : 'Search the urn' });
  }
  for (const it of G.map.interactables) {
    const d = dist2D(it.pos, P.pos);
    if (d < it.r) consider(d + 0.5, { kind: it.type, it, label: it.label });
  }
  return best;
}
function interact(o) {
  if (!o) return;
  switch (o.kind) {
    case 'wild': UI.openTame(o.w); break;
    case 'forage': forage(o.n); break;
    case 'warehouse': UI.openWarehouse(); break;
    case 'stable': UI.openCreatures(true); break;
    case 'shop': UI.openShop(); break;
    case 'lab': UI.openLab(); break;
    case 'portal': UI.openTravel(); break;
    case 'npc': UI.openDialog(o.it.id); break;
  }
}
function forage(n) {
  const s = G.state;
  n.ready = false;
  n.mesh.visible = false;
  n.respawnAt = G.time + rand(45, 80);
  burst(n.pos.clone().setY(n.pos.y + 0.6), n.gold ? 0xffd54f : 0x9ccc65, 16, 2);
  if (n.gold) {
    const g = Math.floor(rand(n.gold[0], n.gold[1]));
    s.player.gold += g;
    UI.toast(`🏺 Found ${g} 🪙 in the urn!`, 'good');
    return G.save();
  }
  let qty = Math.floor(rand(n.qty[0], n.qty[1] + 1));
  const c = G.companion;
  if (c && c.ability?.key === 'forage' && c.rec.bond >= c.ability.bond) qty += 1;
  const left = S.addItem(s, n.item, qty);
  const got = qty - left;
  const it = D.ITEMS[n.item];
  if (!got) { UI.toast('Your bag is full! Store items at the Warehouse or buy a bigger bag.', 'warn'); n.ready = true; n.mesh.visible = true; return; }
  UI.toast(`+${got} ${it.icon} ${it.name}`);
  s.stats.foraged += got;
  S.addExp(s, 3) && onLevels(1);
  questEvent('forage', { item: n.item, qty: got });
  G.save();
}

// ---------------------------------------------------------------- camera
const camTarget = new THREE.Vector3();
function updateCamera() {
  const c = G.cam;
  const ty = P.pos.y + (P.mounted ? G.companion.model.userData.seat + 1.3 : 1.6);
  camTarget.set(P.pos.x, ty, P.pos.z);
  const d = c.dist * (P.mounted ? 1.2 : 1);
  const cx = camTarget.x + Math.sin(c.yaw) * Math.cos(c.pitch) * d;
  const cz = camTarget.z + Math.cos(c.yaw) * Math.cos(c.pitch) * d;
  let cy = camTarget.y + Math.sin(c.pitch) * d;
  const gh = G.map.heightAt(cx, cz);
  if (gh > -100) cy = Math.max(cy, gh + 0.6);
  if (G.map.water != null) cy = Math.max(cy, G.map.water + 0.4);
  if (G.map.ceiling) cy = Math.min(cy, G.map.ceiling - 1.5);
  camera.position.set(cx, cy, cz);
  camera.lookAt(camTarget);
}

// ---------------------------------------------------------------- main update
function handleKeys() {
  const has = (k) => pressed.has(k);
  if (has('Escape') && G.panelOpen) UI.closePanel();
  const toggle = (id, fn) => { if (UI.panelId() === id) UI.closePanel(); else fn(); };
  if (has('KeyI')) toggle('inv', UI.openInventory);
  if (has('KeyC')) toggle('creatures', () => UI.openCreatures(false));
  if (has('KeyJ')) toggle('quests', UI.openQuests);
  if (has('KeyH')) toggle('help', UI.openHelp);
  if (has('KeyG')) G.cycleQuality();
  if (G.panelOpen) return;
  if (has('KeyE')) interact(G.interaction);
  if (has('KeyF') && !G.panelOpen) startPetting();
  if (has('KeyR')) toggleMount();
  if (has('KeyQ')) useAbility();
}

function update(dt) {
  G.time += dt;
  U.time.value = G.time;
  const s = G.state;
  s.stats.playTime += dt;
  handleKeys();
  updatePetting(dt);
  updatePlayer(dt);
  if (G.companion) G.companion.update(dt, P, G.map);
  for (const w of G.wilds) w.update(dt, P, G.map, G.trackerActive);
  while (G.respawns.length && G.respawns[0] <= G.time) { G.respawns.shift(); if (G.wilds.length < G.map.maxWild) spawnWild(false); }
  G.map.update(dt, G.time);
  for (const n of G.map.npcs) {
    const dx = P.pos.x - n.model.position.x, dz = P.pos.z - n.model.position.z;
    if (dx * dx + dz * dz < 100) n.model.rotation.y = lerpAngle(n.model.rotation.y, Math.atan2(dx, dz), dt * 4);
  }
  updatePassives(dt);
  G.interaction = G.panelOpen ? null : findInteraction();
  UI.setPrompt(G.interaction ? `<kbd>E</kbd> ${G.interaction.label}` : '');
  if (UI.panelId() === 'tame') {
    const w = G.wilds.find((x) => x.taming);
    if (!w || dist2D(w.pos, P.pos) > 8) UI.closePanel();
  }
  updateCamera();
  atmosphere.update(camera, P.pos, G.map.sun);
  updateWeather(dt);
  updateEffects(dt);
  if (G.map.dark) {
    lamp.position.set(P.pos.x, P.pos.y + 6, P.pos.z);
    const mole = G.companion && G.companion.def.id === 'C014';
    lamp.distance = mole ? 40 : 24;
    scene.fog.far = mole ? 70 : G.map.def.fogFar;
  }
  G.hudTimer -= dt;
  if (G.hudTimer <= 0) { G.hudTimer = 0.1; UI.updateHUD(); UI.drawMinimap(); }
  G.saveTimer += dt;
  if (G.saveTimer > 20) { G.saveTimer = 0; G.save(); }
}

let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (G.running) {
    update(dt);
    if (composer) composer.render(dt);
    else renderer.render(scene, camera);
  }
  pressed.clear();
}

// ---------------------------------------------------------------- start
function start(fresh) {
  if (fresh) S.deleteSave();
  G.state = (!fresh && S.loadState()) || S.newState();
  const s = G.state;
  S.ensureDaily(s);
  P.hp = Math.min(s.player.hp || S.maxHp(s), S.maxHp(s));
  $('title').classList.add('hidden');
  $('hud').classList.remove('hidden');
  UI.initUI(G);
  G.running = true;
  G.setActiveCompanion(s.activeUid);
  loadMap(D.BIOMES[s.player.map] ? s.player.map : 'forest');
  if (fresh) setTimeout(() => UI.openDialog('N001'), 900);
}
addEventListener('beforeunload', () => G.save());
document.addEventListener('visibilitychange', () => { if (document.hidden) G.save(); });

// dev helpers (browser console): rancher.dev.level(20), rancher.dev.gold(5000)
G.dev = {
  level(n) { const s = G.state; const before = s.player.level; s.player.level = clamp(n, 1, S.MAX_LEVEL); s.player.exp = 0; onLevels(Math.max(0, s.player.level - before)); },
  gold(n) { G.state.player.gold += n; },
  gems(n) { G.state.player.gems += n; },
  give(id, n = 1) { S.addItem(G.state, id, n); },
  gear() { for (const id of ['I006', 'I007', 'I008', 'I003']) if (!G.state.gear.includes(id)) G.state.gear.push(id); },
  bond(n = 10) { if (G.companion) { G.companion.rec.bond = n; G.companion.rec.bondExp = 0; } },
  tame(id) { const def = D.CREATURES[id]; if (def) tameSuccess(new Wild(def, G.map, P.pos.x + 2, P.pos.z)); },
};

// title screen
const cont = $('btn-continue');
if (S.hasSave()) cont.classList.remove('hidden');
cont.onclick = () => start(false);
$('btn-new').onclick = () => {
  if (!S.hasSave()) return start(true);
  UI.ask('Start a new game? Your current save will be deleted.', { ok: 'Start new game', danger: true }).then((yes) => { if (yes) start(true); });
};
$('loading').classList.add('hidden');
$('title-buttons').classList.remove('hidden');
requestAnimationFrame(loop);
