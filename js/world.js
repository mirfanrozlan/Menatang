// Builds each biome map: terrain, props, forage nodes, structures, hazards.
import * as THREE from 'three';
import { BIOMES, STRUCTURES, NPCS } from './data.js';
import { addMapLights, lightPlaza } from './lighting.js';
import { dressGreenleaf, forageTemplate, plantGrass } from './greenleaf.js';
import { M, GL, add, makeLabel, makeHumanoid, makeShadow, sway, U } from './models.js';

export const HALF = 110;

export function rng(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeNoise(seed) {
  const r = rng(seed);
  const p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  const perm = new Uint8Array(512);
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const val = (x, y) => perm[perm[x & 255] + (y & 255)] / 255;
  const sm = (t) => t * t * (3 - 2 * t);
  const n = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), u = sm(x - xi), v = sm(y - yi);
    const a = val(xi, yi), b = val(xi + 1, yi), c = val(xi, yi + 1), d = val(xi + 1, yi + 1);
    const top = a + (b - a) * u, bot = c + (d - c) * u;
    return top + (bot - top) * v;
  };
  const fbm = (x, y, o = 4) => {
    let s = 0, a = 0.5, f = 1, norm = 0;
    for (let i = 0; i < o; i++) { s += a * n(x * f, y * f); norm += a; a *= 0.5; f *= 2.03; }
    return s / norm;
  };
  return { n, fbm };
}

const smooth = (t) => t * t * (3 - 2 * t);
function edgeWall(x, z, k = 28) {
  const d = Math.max(Math.abs(x), Math.abs(z)) / HALF;
  return d > 0.82 ? Math.pow((d - 0.82) / 0.18, 2) * k : 0;
}
function flatten(x, z, h, target, r) {
  const d = Math.hypot(x, z);
  if (d >= r) return h;
  return target + (h - target) * smooth(d / r);
}

function palette(stops) {
  const cols = stops.map(([h, c]) => [h, new THREE.Color(c)]);
  return (h, out) => {
    if (h <= cols[0][0]) return out.copy(cols[0][1]);
    for (let i = 1; i < cols.length; i++) {
      if (h <= cols[i][0]) return out.copy(cols[i - 1][1]).lerp(cols[i][1], (h - cols[i - 1][0]) / (cols[i][0] - cols[i - 1][0]));
    }
    return out.copy(cols[cols.length - 1][1]);
  };
}
const PAL = {
  // Tint the meadow texture from cool valley shade to sunny uplands.
  forest: palette([[-5, '#91b4be'], [0, '#f1f5f0'], [4, '#fffbe0'], [9, '#dad2b5'], [16, '#babcc6']]),
  desert: palette([[-6, '#c99a52'], [0, '#e3bd74'], [6, '#efcf8c'], [16, '#c49a62'], [30, '#a77a52']]),
  snow: palette([[-6, '#b8cfe0'], [0, '#e6f0f7'], [10, '#f7fbff'], [18, '#c4d2dc'], [30, '#8e9ca8']]),
  sea: palette([[-12, '#1d4d6b'], [-4, '#2f7d8f'], [-0.6, '#d9c98f'], [1.2, '#e8d9a6'], [2.5, '#6fb04f'], [10, '#4f8d3d']]),
  volcano: palette([[-4, '#5a1a0a'], [0.4, '#7a2a10'], [1.6, '#3a2a26'], [8, '#2a201e'], [20, '#3d2d28'], [34, '#5a3a30']]),
  caves: palette([[-4, '#2c2640'], [0, '#3b3355'], [4, '#4a3f6a'], [12, '#2a2438'], [30, '#1e1a2a']]),
};

// ---------------------------------------------------------------- height functions
function terrainFor(key, N, extra) {
  switch (key) {
    case 'forest': return (x, z) => {
      let h = (N.fbm(x * 0.018, z * 0.018) - 0.5) * 16 + (N.n(x * 0.09, z * 0.09) - 0.5) * 1.2;
      return flatten(x, z, h, 0.6, 18) + edgeWall(x, z);
    };
    case 'desert': return (x, z) => {
      let h = Math.sin(x * 0.06 + N.fbm(x * 0.01, z * 0.01) * 6) * 2.5 + (N.fbm(x * 0.015, z * 0.015) - 0.5) * 18;
      return flatten(x, z, h, 0.6, 16) + edgeWall(x, z);
    };
    case 'snow': return (x, z) => {
      let h = (N.fbm(x * 0.02, z * 0.02) - 0.5) * 22 + Math.pow(Math.hypot(x, z) / HALF, 2) * 14;
      return flatten(x, z, h, 1, 16) + edgeWall(x, z, 36);
    };
    case 'sea': return (x, z) => {
      const d = Math.hypot(x, z);
      const h = (N.fbm(x * 0.02, z * 0.02) - 0.5) * 30 - 4 + 10 * Math.exp(-(d * d) / 500);
      return Math.max(-14, h);
    };
    case 'volcano': return (x, z) => {
      const dv = Math.hypot(x, z + 62);
      const cone = Math.max(0, 1 - dv / 50);
      let h = (N.fbm(x * 0.02, z * 0.02) - 0.5) * 13 + 34 * Math.pow(cone, 1.6) - (dv < 8 ? (8 - dv) * 1.6 : 0);
      return flatten(x, z, h, 3, 14) + edgeWall(x, z);
    };
    case 'caves': return (x, z) => {
      const h = (N.fbm(x * 0.03, z * 0.03) - 0.5) * 8;
      return flatten(x, z, h, 0.5, 14) + edgeWall(x, z, 30);
    };
    case 'sky': {
      const isl = extra.islands;
      return (x, z) => {
        let best = -999;
        for (const i of isl) {
          const dx = x - i.x, dz = z - i.z;
          if (dx * dx + dz * dz < i.r * i.r && i.y > best) best = i.y;
        }
        return best;
      };
    }
    default: return () => 0;
  }
}

function buildTerrain(heightAt, colorAt, size, seg) {
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    colorAt(x, z, h, c);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  mesh.receiveShadow = true;
  return mesh;
}

// Instanced multi-part props. parts: [{geo, mat, y, x?, z?, sx?, sy?, sz?, rx?, rz?}]
function placeProp(group, parts, list, cast = true) {
  if (!list.length) return;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  for (const p of parts) {
    const im = new THREE.InstancedMesh(p.geo, p.mat, list.length);
    list.forEach((t, i) => {
      const s = t.s || 1, ry = t.ry || 0;
      e.set(p.rx || 0, ry + (p.ry || 0), p.rz || 0);
      q.setFromEuler(e);
      sc.set(s * (p.sx || 1), s * (p.sy || 1), s * (p.sz || 1));
      const ox = (p.x || 0) * s, oz = (p.z || 0) * s, c = Math.cos(ry), sn = Math.sin(ry);
      v.set(t.x + ox * c + oz * sn, t.y + (p.y || 0) * s, t.z - ox * sn + oz * c);
      m.compose(v, q, sc);
      im.setMatrixAt(i, m);
    });
    im.instanceMatrix.needsUpdate = true;
    im.frustumCulled = false;
    im.castShadow = cast;
    im.receiveShadow = true;
    group.add(im);
  }
}

function scatter(R, count, heightAt, valid, minR = 0, range = HALF * 0.8) {
  const out = [];
  let tries = 0;
  while (out.length < count && tries < count * 25) {
    tries++;
    const x = (R() * 2 - 1) * range, z = (R() * 2 - 1) * range;
    if (Math.hypot(x, z) < minR) continue;
    const h = heightAt(x, z);
    if (!valid(h, x, z)) continue;
    out.push({ x, y: h, z, s: 0.7 + R() * 0.7, ry: R() * Math.PI * 2 });
  }
  return out;
}

// ---------------------------------------------------------------- prop parts
const P = {
  pine: (leaf = 0x2e6b3a, tip = 0x37804a) => [
    { geo: new THREE.CylinderGeometry(0.2, 0.3, 1.6, 6), mat: M(0x6d4c41), y: 0.8 },
    { geo: new THREE.ConeGeometry(1.4, 3.2, 7), mat: sway(M(leaf), 0.06), y: 3 },
    { geo: new THREE.ConeGeometry(1, 2.2, 7), mat: sway(M(tip), 0.1), y: 4.4 },
  ],
  oak: (leaf = 0x4f9a3c) => [
    { geo: new THREE.CylinderGeometry(0.25, 0.35, 2.2, 6), mat: M(0x6d4c41), y: 1.1 },
    { geo: new THREE.IcosahedronGeometry(1.7, 0), mat: sway(M(leaf), 0.09), y: 3.3 },
  ],
  rock: (col = 0x8a8f94) => [{ geo: new THREE.DodecahedronGeometry(1, 0), mat: M(col), y: 0.35, sy: 0.7 }],
};

// ---------------------------------------------------------------- forage props
function forageMesh(kind) {
  const g = new THREE.Group();
  switch (kind) {
    case 'root':
      for (let i = 0; i < 4; i++) add(g, new THREE.ConeGeometry(0.12, 0.6, 4), M(0x66bb6a), Math.sin(i * 1.6) * 0.12, 0.3, Math.cos(i * 1.6) * 0.12, Math.sin(i) * 0.3, 0, Math.cos(i) * 0.3);
      add(g, new THREE.ConeGeometry(0.16, 0.35, 5), M(0xff8f00), 0, 0.05, 0, Math.PI, 0, 0);
      break;
    case 'urn':
      add(g, new THREE.CylinderGeometry(0.35, 0.45, 0.9, 8), M(0xb5653a), 0, 0.45, 0);
      add(g, new THREE.CylinderGeometry(0.22, 0.35, 0.25, 8), M(0xa0522d), 0, 1.0, 0);
      add(g, new THREE.TorusGeometry(0.42, 0.04, 4, 12), GL(0xffd54f, 0.5), 0, 0.55, 0, Math.PI / 2, 0, 0);
      break;
    case 'icehole':
      add(g, new THREE.CircleGeometry(0.9, 12), M(0x1e3a5f), 0, 0.06, 0, -Math.PI / 2, 0, 0);
      add(g, new THREE.TorusGeometry(0.9, 0.12, 4, 12), M(0xbfe6ff), 0, 0.06, 0, Math.PI / 2, 0, 0);
      add(g, new THREE.ConeGeometry(0.15, 0.4, 4), M(0x4fc3f7), 0, 0.3, 0, 0, 0, Math.PI / 2);
      break;
    case 'fishspot':
      add(g, new THREE.TorusGeometry(0.8, 0.06, 4, 16), M(0xffffff, { transparent: true, opacity: 0.7 }), 0, 0.05, 0, Math.PI / 2, 0, 0);
      add(g, new THREE.SphereGeometry(0.15, 6, 4), M(0xff5252), 0, 0.1, 0);
      add(g, new THREE.ConeGeometry(0.15, 0.4, 4), M(0x4fc3f7), 0.3, 0.2, 0.2, 0, 0, Math.PI / 2);
      break;
    case 'nuttree':
      add(g, new THREE.CylinderGeometry(0.15, 0.25, 1.6, 5), M(0x3e2723), 0, 0.8, 0);
      add(g, new THREE.DodecahedronGeometry(0.8, 0), M(0x5d4037), 0, 1.9, 0);
      for (let i = 0; i < 6; i++) add(g, new THREE.SphereGeometry(0.14, 5, 4), GL(0xff7043, 0.8), Math.sin(i * 1.05) * 0.7, 1.7 + (i % 2) * 0.3, Math.cos(i * 1.05) * 0.7);
      break;
    case 'flower':
      add(g, new THREE.CylinderGeometry(0.04, 0.04, 0.8, 4), M(0x66bb6a), 0, 0.4, 0);
      for (let i = 0; i < 6; i++) add(g, new THREE.SphereGeometry(0.16, 5, 3), M(0xf48fb1), Math.sin(i * 1.05) * 0.2, 0.85, Math.cos(i * 1.05) * 0.2).scale.set(1, 0.4, 1);
      add(g, new THREE.SphereGeometry(0.1, 5, 4), GL(0xffeb3b, 0.6), 0, 0.88, 0);
      break;
    case 'crystal':
      for (let i = 0; i < 5; i++) add(g, new THREE.OctahedronGeometry(0.25 + (i % 3) * 0.1), GL(0xe040fb, 0.9), Math.sin(i * 1.3) * 0.3, 0.35 + (i % 2) * 0.2, Math.cos(i * 1.3) * 0.3).scale.set(0.6, 1.6, 0.6);
      break;
  }
  return g;
}

// ---------------------------------------------------------------- textures
function windowTexture(R) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#121427';
  ctx.fillRect(0, 0, 64, 128);
  const cols = ['#ffe082', '#80deea', '#f48fb1', '#b39ddb'];
  for (let y = 4; y < 128; y += 10) for (let x = 4; x < 64; x += 10) {
    if (R() < 0.45) { ctx.fillStyle = cols[Math.floor(R() * cols.length)]; ctx.fillRect(x, y, 6, 6); }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  return t;
}
function gridTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1b1e33';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#2e3570';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(40, 40);
  return t;
}

function makePortal(group, x, y, z, ry = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  add(g, new THREE.CylinderGeometry(3.4, 3.8, 0.4, 16), M(0x37474f), 0, 0.2, 0);
  add(g, new THREE.TorusGeometry(2.6, 0.3, 8, 24), GL(0xb388ff, 1.0), 0, 3.0, 0);
  const disc = add(g, new THREE.CircleGeometry(2.35, 24), new THREE.MeshBasicMaterial({ color: 0x7c4dff, transparent: true, opacity: 0.55, side: THREE.DoubleSide }), 0, 3.0, 0);
  const swirl = add(g, new THREE.TorusGeometry(1.4, 0.08, 4, 16, Math.PI * 1.5), GL(0xe1bee7, 1.0), 0, 3.0, 0.02);
  const swirl2 = add(g, new THREE.TorusGeometry(0.8, 0.06, 4, 16, Math.PI * 1.5), GL(0xe1bee7, 1.0), 0, 3.0, -0.02);
  const light = new THREE.PointLight(0xb388ff, 12, 14, 1.5);
  light.position.set(0, 3, 0.5);
  g.add(light);
  const label = makeLabel('Portal Gate', '#d1b3ff');
  label.position.set(0, 6.3, 0);
  g.add(label);
  group.add(g);
  return { animate: (t) => { swirl.rotation.z = t * 2; swirl2.rotation.z = -t * 3; disc.material.opacity = 0.45 + Math.sin(t * 3) * 0.1; } };
}

function placeNPC(map, id, x, z, ry = 0) {
  const npc = NPCS[id];
  const h = makeHumanoid({ top: npc.color, hat: 0x4e342e, pack: null });
  const y = map.heightAt(x, z);
  h.position.set(x, y, z);
  h.rotation.y = ry;
  const label = makeLabel(npc.name, '#ffe082');
  label.position.y = 2.5;
  h.add(label);
  const sh = makeShadow(0.45); sh.position.y = 0.04; h.add(sh);
  h.traverse((o) => { if (o.isMesh && !o.userData.noShadow) o.castShadow = true; });
  map.group.add(h);
  map.npcs.push({ model: h, id });
  return h;
}

// ---------------------------------------------------------------- city
function buildCity(map, R) {
  const g = map.group;
  const ground = add(g, new THREE.PlaneGeometry(300, 300), new THREE.MeshLambertMaterial({ map: gridTexture() }), 0, 0, 0, -Math.PI / 2, 0, 0);
  const plaza = add(g, new THREE.CircleGeometry(16, 32), M(0x2a2f55), 0, 0.02, 0, -Math.PI / 2, 0, 0);
  add(g, new THREE.RingGeometry(15.6, 16, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x00e5ff).multiplyScalar(1.4) }), 0, 0.03, 0, -Math.PI / 2, 0, 0);
  // fountain
  const fountain = add(g, new THREE.CylinderGeometry(3, 3.3, 0.8, 16), M(0x455a64), 0, 0.4, 6);
  fountain.castShadow = true;
  add(g, new THREE.CylinderGeometry(2.6, 2.6, 0.1, 16), new THREE.MeshLambertMaterial({ color: 0x4fc3f7, emissive: 0x0277bd, emissiveIntensity: 0.6 }), 0, 0.78, 6);
  add(g, new THREE.OctahedronGeometry(0.8), GL(0x00e5ff, 0.5), 0, 2.2, 6);
  map.colliders.push({ x: 0, z: 6, r: 3.3, top: 2 });
  // skyline
  const tex = windowTexture(R);
  const neon = [0xff4081, 0x00e5ff, 0xb388ff, 0x69f0ae, 0xffd740];
  for (let i = 0; i < 70; i++) {
    const a = R() * Math.PI * 2, d = 50 + R() * 55;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const w = 6 + R() * 8, h = 10 + R() * 40, dd = 6 + R() * 8;
    const mat = new THREE.MeshLambertMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.9 });
    const b = add(g, new THREE.BoxGeometry(w, h, dd), mat, x, h / 2, z, 0, R() * Math.PI, 0);
    b.castShadow = true; b.receiveShadow = true;
    b.material.map.repeat.set(Math.max(1, Math.round(w / 6)), Math.max(1, Math.round(h / 12)));
    const ncol = neon[Math.floor(R() * neon.length)];
    add(b, new THREE.BoxGeometry(w + 0.2, 0.3, dd + 0.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(ncol).multiplyScalar(2.6) }), 0, h / 2 - 0.5, 0);
    map.colliders.push({ x, z, r: Math.max(w, dd) * 0.6, top: h });
  }
  // street lamps
  const lamps = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, x = Math.cos(a) * 19, z = Math.sin(a) * 19;
    add(g, new THREE.CylinderGeometry(0.1, 0.12, 4, 6), M(0x546e7a), x, 2, z);
    lamps.push(add(g, new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(neon[i % neon.length]).multiplyScalar(3) }), x, 4.1, z));
  }
  lightPlaza(ground, plaza, lamps, fountain);
  // structures
  for (const s of STRUCTURES) {
    const [x, z] = s.pos;
    const ry = Math.atan2(-x, -z); // face plaza
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    grp.rotation.y = ry;
    g.add(grp);
    let r = 6, labelY = 8, color = '#80deea';
    if (s.type === 'warehouse') {
      add(grp, new THREE.BoxGeometry(10, 6, 8), M(0x546e7a), 0, 3, 0);
      add(grp, new THREE.BoxGeometry(10.4, 0.6, 8.4), M(0x37474f), 0, 6.3, 0);
      add(grp, new THREE.BoxGeometry(4, 4, 0.2), M(0xffb300), 0, 2, 4.05);
      for (let i = 0; i < 3; i++) add(grp, new THREE.BoxGeometry(1.2, 1.2, 1.2), M(0x8d6e63), -3.5 + i * 0.4, 0.6 + (i === 2 ? 1.2 : 0), 5, 0, i, 0);
      map.colliders.push({ x, z, r: 5.5, top: 7 }); labelY = 8.2; color = '#ffd54f';
    } else if (s.type === 'stable') {
      add(grp, new THREE.BoxGeometry(10, 4.5, 8), M(0xa1503a), 0, 2.25, 0);
      add(grp, new THREE.ConeGeometry(7.6, 3.5, 4), M(0x5d4037), 0, 6.2, 0, 0, Math.PI / 4, 0).scale.set(1, 1, 0.8);
      add(grp, new THREE.BoxGeometry(3.6, 3.4, 0.2), M(0xf5f5f5), 0, 1.7, 4.05);
      add(grp, new THREE.BoxGeometry(3.2, 3.0, 0.22), M(0x6d4c41), 0, 1.6, 4.06);
      for (let i = -2; i <= 2; i++) add(grp, new THREE.BoxGeometry(0.15, 1.2, 0.15), M(0xd7ccc8), i * 1.6, 0.6, 6.5);
      add(grp, new THREE.BoxGeometry(6.6, 0.12, 0.12), M(0xd7ccc8), 0, 1.0, 6.5);
      map.colliders.push({ x, z, r: 5.5, top: 8 }); labelY = 9; color = '#a5d6a7';
    } else if (s.type === 'shop') {
      add(grp, new THREE.BoxGeometry(6, 1.2, 2), M(0x8d6e63), 0, 0.6, 0);
      for (let i = 0; i < 6; i++) add(grp, new THREE.BoxGeometry(1, 0.2, 3.2), M(i % 2 ? 0xff4081 : 0xffffff), -2.5 + i, 3.6, 0, 0.25, 0, 0);
      for (const sx of [-2.9, 2.9]) add(grp, new THREE.CylinderGeometry(0.1, 0.1, 3.4, 5), M(0x5d4037), sx, 1.7, -0.9);
      const goods = [0xe53935, 0xff8f00, 0x4fc3f7, 0xffd54f, 0xab47bc];
      for (let i = 0; i < 5; i++) add(grp, new THREE.SphereGeometry(0.25, 6, 5), M(goods[i]), -2 + i, 1.45, 0.2);
      map.colliders.push({ x, z, r: 3.2, top: 4 }); labelY = 5.5; color = '#f48fb1';
    } else if (s.type === 'lab') {
      add(grp, new THREE.BoxGeometry(8, 4, 7), M(0xeceff1), 0, 2, 0);
      add(grp, new THREE.SphereGeometry(3.2, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x80deea, transparent: true, opacity: 0.75, emissive: 0x006064, emissiveIntensity: 0.5 }), 0, 4, 0);
      add(grp, new THREE.BoxGeometry(2.4, 3, 0.2), M(0x26c6da), 0, 1.5, 3.55);
      add(grp, new THREE.OctahedronGeometry(0.7), GL(0x69f0ae, 1), 0, 5.2, 0);
      map.colliders.push({ x, z, r: 5, top: 7 }); labelY = 8.5; color = '#80deea';
    } else if (s.type === 'portal') {
      map.animators.push(makePortal(g, x, 0, z, ry).animate);
      map.colliders.push({ x, z, r: 1.2, top: 6 });
      map.portal = new THREE.Vector3(x, 0, z);
      r = 5;
    }
    grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    if (s.type !== 'portal') {
      const label = makeLabel(s.name, color, 1.3);
      label.position.set(x, labelY, z);
      g.add(label);
    }
    // interaction point in front of the building (toward plaza)
    const fx = s.type === 'portal' ? x : x + Math.sin(ry) * 6, fz = s.type === 'portal' ? z : z + Math.cos(ry) * 6;
    map.interactables.push({ type: s.type, id: s.id, label: s.type === 'portal' ? 'Use Portal Gate' : `Enter ${s.name}`, pos: new THREE.Vector3(fx, 0, fz), r });
    if (s.npc) {
      const off = s.type === 'shop' ? -1.3 : 4.6; // Luma stands behind her counter, Moss outside the lab door
      placeNPC(map, s.npc, x + Math.sin(ry) * off, z + Math.cos(ry) * off, ry);
    }
  }
}

// ---------------------------------------------------------------- sky islands
function makeIslands(R) {
  const isl = [{ x: 0, z: 0, r: 20, y: 0 }];
  let guard = 0;
  while (isl.length < 18 && guard++ < 2000) {
    const base = isl[Math.floor(R() * isl.length)];
    const r = 7 + R() * 9, ang = R() * Math.PI * 2, gap = 2 + R() * 3;
    const d = base.r + r + gap;
    const x = base.x + Math.cos(ang) * d, z = base.z + Math.sin(ang) * d;
    if (Math.abs(x) > HALF * 0.85 || Math.abs(z) > HALF * 0.85) continue;
    if (isl.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r + 1.5)) continue;
    isl.push({ x, z, r, y: base.y + (R() - 0.5) * 2.4 });
  }
  return isl;
}

// ---------------------------------------------------------------- main builder
export function buildMap(key, Q = { shadows: true, grass: 1, seg: 160 }) {
  const def = BIOMES[key];
  const seed = { city: 1, forest: 11, desert: 22, snow: 33, sea: 44, volcano: 55, sky: 66, caves: 77 }[key];
  const R = rng(seed * 7919);
  const N = makeNoise(seed);
  const group = new THREE.Group();
  const extra = {};
  if (key === 'sky') extra.islands = makeIslands(R);
  const heightAt = terrainFor(key, N, extra);

  const map = {
    key, def, group, heightAt,
    water: key === 'sea' ? 0 : null,
    lava: key === 'volcano' ? 0.4 : null,
    ceiling: key === 'caves' ? 18 : null,
    dark: key === 'caves',
    bound: key === 'city' ? 95 : HALF * 0.95,
    spawn: new THREE.Vector3(0, 0, 4),
    portal: null,
    interactables: [], forage: [], colliders: [], ice: [], npcs: [], animators: [],
    islands: extra.islands || null,
    maxWild: 0,
  };

  addMapLights(map, Q);

  if (key === 'city') {
    buildCity(map, R);
  } else {
    // terrain
    if (key !== 'sky') {
      const colorFn = PAL[key];
      const terrain = buildTerrain(heightAt, (x, z, h, c) => {
        colorFn(h, c);
        if (key === 'forest') {
          const patch = N.fbm(x * 0.12 + 8, z * 0.12, 3);
          c.r *= 0.45 + 1.1 * patch;
          c.g *= 0.72 + 0.56 * patch;
          c.b *= 1.26 - 0.52 * patch;
        } else c.offsetHSL(0, 0, (N.n(x * 0.35, z * 0.35) - 0.5) * 0.07);
      }, HALF * 2.4, Q.seg);
      map.terrain = terrain;
      group.add(terrain);
    }
    const grove = decorate(map, R, N);
    addAtmosphere(map, R, Q);

    // portal back to the city
    const pz = key === 'sky' ? -10 : -9;
    const py = Math.max(heightAt(0, pz), map.water ?? -99);
    map.animators.push(makePortal(group, 0, py - 0.1, pz, 0).animate);
    map.portal = new THREE.Vector3(0, py, pz);
    map.colliders.push({ x: 0, z: pz, r: 1.2, top: py + 6 });
    map.interactables.push({ type: 'portal', label: 'Use Portal Gate', pos: new THREE.Vector3(0, py, pz + 1.5), r: 4.5 });

    // forage nodes
    for (const f of def.forage) {
      const spots = key === 'sky'
        ? islandSpots(R, map.islands, f.count, heightAt)
        : scatter(R, f.count, heightAt, (h) => validForage(map, f.prop, h), 12);
      const template = key === 'forest' ? forageTemplate(f.prop) : null;
      for (const s of spots) {
        const mesh = template ? template.clone() : forageMesh(f.prop);
        const y = f.prop === 'fishspot' ? 0.02 : s.y;
        mesh.position.set(s.x, y, s.z);
        mesh.rotation.y = s.ry;
        group.add(mesh);
        map.forage.push({ ...f, mesh, pos: new THREE.Vector3(s.x, y, s.z), ready: true, respawnAt: 0 });
      }
    }
    if (grove) dressGreenleaf(map, grove, Q, rng);
    // zones → max wild creatures (capped for performance)
    const total = def.zones.reduce((a, z) => a + z.max, 0);
    map.maxWild = Math.min(total, 22);
  }

  // NPCs in biomes
  for (const npc of Object.values(NPCS)) {
    if (npc.biome !== key || key === 'city') continue;
    const x = 4.5, z = -6;
    placeNPC(map, npc.id, x, z, -0.6);
    map.interactables.push({ type: 'npc', id: npc.id, label: `Talk to ${npc.name}`, pos: new THREE.Vector3(x, 0, z), r: 3.5 });
  }

  // helpers
  map.isIce = (x, z) => map.ice.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < p.r * p.r);
  map.randomPoint = () => {
    if (map.islands) {
      const i = map.islands[Math.floor(Math.random() * map.islands.length)];
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * (i.r - 2);
      return { x: i.x + Math.cos(a) * d, z: i.z + Math.sin(a) * d };
    }
    const r = HALF * 0.78;
    return { x: (Math.random() * 2 - 1) * r, z: (Math.random() * 2 - 1) * r };
  };
  map.canStand = (cdef, x, z) => {
    const lim = map.islands ? HALF : HALF * 0.8;
    if (Math.abs(x) > lim || Math.abs(z) > lim) return false;
    const h = heightAt(x, z);
    if (h < -100) return false;
    if (map.islands) {
      // stay away from island edges
      const ok = map.islands.some((i) => Math.hypot(x - i.x, z - i.z) < i.r - 1.2);
      if (!ok) return false;
    }
    if (map.water != null) {
      const hab = cdef.habitat || 'land';
      if (hab === 'water') return h < map.water - 1.5;
      if (hab === 'land' && h < map.water + 0.2) return false;
    }
    if (map.lava != null && h < map.lava + 0.3 && !cdef.lavaProof) return false;
    if (h > 14 && key !== 'volcano') return false;
    return true;
  };
  map.update = (dt, t) => {
    for (const a of map.animators) a(t);
    for (const n of map.forage) {
      if (!n.ready && t >= n.respawnAt) { n.ready = true; n.mesh.visible = true; }
      if (n.prop === 'fishspot' && n.ready) n.mesh.position.y = 0.02 + Math.sin(t * 2 + n.pos.x) * 0.06;
    }
    if (map.lavaMesh) map.lavaMesh.material.emissiveIntensity = 1.5 + Math.sin(t * 1.5) * 0.35;
    if (map.waterMesh) map.waterMesh.position.y = map.water - 0.05 + Math.sin(t * 0.8) * 0.05;
  };

  // spawn point
  const sh = heightAt(map.spawn.x, map.spawn.z);
  map.spawn.y = Math.max(sh, map.water ?? -99);
  return map;
}

function validForage(map, prop, h) {
  if (prop === 'fishspot') return h < -2.5 && h > -10;
  if (map.water != null && h < 0.5) return false;
  if (map.lava != null && h < map.lava + 0.6) return false;
  return h < 12;
}

function islandSpots(R, islands, count, heightAt) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const isl = islands[1 + Math.floor(R() * (islands.length - 1))] || islands[0];
    const a = R() * Math.PI * 2, d = Math.sqrt(R()) * (isl.r - 2);
    const x = isl.x + Math.cos(a) * d, z = isl.z + Math.sin(a) * d;
    out.push({ x, z, y: heightAt(x, z), ry: R() * 6, s: 1 });
  }
  return out;
}

// ---------------------------------------------------------------- per-biome decoration
function decorate(map, R, N) {
  const { group: g, heightAt, colliders } = map;
  const addCol = (list, r, top = 10) => list.forEach((t) => colliders.push({ x: t.x, z: t.z, r: r * t.s, top: t.y + top * t.s }));
  const dry = (h) => h > 0.4 && h < 11;
  switch (map.key) {
    case 'forest': {
      const pines = scatter(R, 110, heightAt, (h, x, z) => dry(h) && N.fbm(x * 0.03, z * 0.03) > 0.48, 14);
      const oaks = scatter(R, 70, heightAt, dry, 14);
      addCol(pines, 0.45); addCol(oaks, 0.5);
      const rocks = scatter(R, 40, heightAt, dry, 10);
      addCol(rocks, 0.8, 1);
      // Plant after forage positions are known so the understory can avoid them.
      const flowers = scatter(R, 160, heightAt, dry, 4);
      return { pines, oaks, rocks, flowers };
    }
    case 'desert': {
      const cacti = scatter(R, 70, heightAt, dry, 10);
      placeProp(g, [
        { geo: new THREE.CylinderGeometry(0.35, 0.4, 3, 7), mat: M(0x4caf50), y: 1.5 },
        { geo: new THREE.CylinderGeometry(0.2, 0.2, 1.2, 6), mat: M(0x43a047), y: 1.8, x: 0.6, rz: 0 },
        { geo: new THREE.CylinderGeometry(0.2, 0.2, 0.6, 6), mat: M(0x43a047), y: 1.5, x: 0.35, rz: Math.PI / 2 },
      ], cacti);
      addCol(cacti, 0.5);
      const pillars = scatter(R, 30, heightAt, dry, 20);
      placeProp(g, [
        { geo: new THREE.BoxGeometry(1.2, 5, 1.2), mat: M(0xd7b98e), y: 2.5 },
        { geo: new THREE.BoxGeometry(1.6, 0.5, 1.6), mat: M(0xc8a878), y: 5.2 },
      ], pillars.map((p) => ({ ...p, s: 0.6 + (p.s - 0.7) })));
      addCol(pillars, 0.9);
      const rocks = scatter(R, 30, heightAt, dry, 10);
      placeProp(g, P.rock(0xc49a62), rocks); addCol(rocks, 0.8, 1);
      break;
    }
    case 'snow': {
      const pines = scatter(R, 90, heightAt, (h) => h > 0 && h < 13, 14);
      placeProp(g, P.pine(0x2f5d4a, 0xf2f7fb), pines); addCol(pines, 0.45);
      const spikes = scatter(R, 50, heightAt, (h) => h > 0 && h < 14, 12);
      placeProp(g, [{ geo: new THREE.ConeGeometry(0.6, 3.5, 5), mat: new THREE.MeshLambertMaterial({ color: 0x9fdcff, transparent: true, opacity: 0.85, flatShading: true }), y: 1.6 }], spikes);
      addCol(spikes, 0.45);
      // ice patches (slippery)
      const patches = scatter(R, 26, heightAt, (h, x, z) => {
        const d = Math.abs(heightAt(x + 3, z) - h) + Math.abs(heightAt(x, z + 3) - h);
        return h > -2 && h < 8 && d < 1.2;
      }, 10);
      for (const p of patches) {
        const r = 4 + R() * 5;
        add(g, new THREE.CircleGeometry(r, 18), new THREE.MeshLambertMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0.8, emissive: 0x335577, emissiveIntensity: 0.3 }), p.x, p.y + 0.08, p.z, -Math.PI / 2, 0, 0);
        map.ice.push({ x: p.x, z: p.z, r });
      }
      break;
    }
    case 'sea': {
      const water = add(g, new THREE.PlaneGeometry(320, 320, 120, 120), waveMaterial(new THREE.MeshPhongMaterial({ color: 0x1f8fe0, specular: 0xd8f0ff, shininess: 90, transparent: true, opacity: 0.72, flatShading: true, emissive: 0x06306a, emissiveIntensity: 0.5 }), 0.32, 1), 0, -0.05, 0, -Math.PI / 2, 0, 0);
      add(g, new THREE.PlaneGeometry(1600, 1600), new THREE.MeshPhongMaterial({ color: 0x1f8fe0, specular: 0x88aacc, shininess: 40, transparent: true, opacity: 0.8 }), 0, -0.12, 0, -Math.PI / 2, 0, 0).renderOrder = 1;
      water.renderOrder = 2;
      map.waterMesh = water;
      const palms = scatter(R, 60, heightAt, (h) => h > 1.4 && h < 9, 8);
      placeProp(g, [
        { geo: new THREE.CylinderGeometry(0.18, 0.28, 4, 6), mat: M(0x8d6e63), y: 2, rz: 0.15 },
        { geo: new THREE.ConeGeometry(2.2, 0.8, 6), mat: sway(M(0x43a047), 0.12), y: 4.1, x: -0.3 },
      ], palms);
      addCol(palms, 0.35);
      const corals = scatter(R, 180, heightAt, (h) => h < -1.2 && h > -12, 0);
      const ccol = [0xff7043, 0xec407a, 0xffca28, 0xab47bc, 0x26c6da];
      for (let k = 0; k < ccol.length; k++) {
        const sub = corals.filter((_, i) => i % ccol.length === k);
        placeProp(g, k % 2
          ? [{ geo: new THREE.ConeGeometry(0.3, 1.6, 5), mat: M(ccol[k]), y: 0.8 }]
          : [{ geo: new THREE.IcosahedronGeometry(0.6, 0), mat: M(ccol[k]), y: 0.4, sy: 0.7 }], sub);
      }
      const rocks = scatter(R, 30, heightAt, (h) => h > -6 && h < 6, 10);
      placeProp(g, P.rock(0x78909c), rocks); addCol(rocks, 0.8, 1);
      break;
    }
    case 'volcano': {
      const lava = add(g, new THREE.PlaneGeometry(HALF * 2.4, HALF * 2.4, 110, 110), waveMaterial(new THREE.MeshLambertMaterial({ color: 0xff5722, emissive: 0xff3d00, emissiveIntensity: 1.6, flatShading: true }), 0.25, 0.35), 0, map.lava, 0, -Math.PI / 2, 0, 0);
      map.lavaMesh = lava;
      const top = heightAt(0, -62);
      add(g, new THREE.CircleGeometry(7, 16), GL(0xff6d00, 1), 0, top + 0.5, -62, -Math.PI / 2, 0, 0);
      const glow = new THREE.PointLight(0xff5722, 400, 90, 1.2);
      glow.position.set(0, top + 6, -62);
      g.add(glow);
      const dead = scatter(R, 50, heightAt, (h) => h > 1.2 && h < 12, 12);
      placeProp(g, [
        { geo: new THREE.CylinderGeometry(0.15, 0.3, 3, 5), mat: M(0x212121), y: 1.5 },
        { geo: new THREE.CylinderGeometry(0.08, 0.1, 1.2, 4), mat: M(0x212121), y: 2.4, x: 0.35, rz: -0.8 },
      ], dead);
      addCol(dead, 0.35);
      const rocks = scatter(R, 60, heightAt, (h) => h > 0.8 && h < 20, 10);
      placeProp(g, P.rock(0x2b2b2b), rocks); addCol(rocks, 0.8, 1);
      const vents = scatter(R, 18, heightAt, (h) => h > 1.2 && h < 10, 14);
      placeProp(g, [{ geo: new THREE.ConeGeometry(0.8, 1.2, 6), mat: M(0x3e2723), y: 0.5 }, { geo: new THREE.SphereGeometry(0.3, 6, 4), mat: GL(0xff9100, 1), y: 1.1 }], vents);
      break;
    }
    case 'sky': {
      const grass = [0x7cc35a, 0x8bd16a, 0x6fb54d];
      for (const [i, isl] of map.islands.entries()) {
        add(g, new THREE.CylinderGeometry(isl.r, isl.r * 0.92, 1.6, 28), M(grass[i % 3]), isl.x, isl.y - 0.8, isl.z).receiveShadow = true;
        const rock = add(g, new THREE.ConeGeometry(isl.r * 0.92, isl.r * 1.3, 10), M(0x8d7b68), isl.x, isl.y - 1.6 - isl.r * 0.65, isl.z, Math.PI, 0, 0);
        rock.castShadow = true;
        const n = Math.floor(isl.r / 5);
        const trees = [];
        for (let k = 0; k < n; k++) {
          const a = R() * Math.PI * 2, d = 3 + R() * (isl.r - 5);
          if (i === 0 && d < 9) continue;
          trees.push({ x: isl.x + Math.cos(a) * d, y: isl.y, z: isl.z + Math.sin(a) * d, s: 0.6 + R() * 0.5, ry: R() * 6 });
        }
        placeProp(g, P.oak(0x9ccc65), trees);
        addCol(trees, 0.5);
      }
      const clouds = [];
      for (let k = 0; k < 70; k++) clouds.push({ x: (R() * 2 - 1) * 180, y: -30 + R() * 50, z: (R() * 2 - 1) * 180, s: 2 + R() * 4, ry: 0 });
      placeProp(g, [
        { geo: new THREE.IcosahedronGeometry(1, 1), mat: M(0xffffff, { transparent: true, opacity: 0.9 }), y: 0, sx: 2, sy: 0.8, sz: 1.3 },
        { geo: new THREE.IcosahedronGeometry(0.8, 1), mat: M(0xffffff, { transparent: true, opacity: 0.9 }), y: 0.4, x: 1, sx: 1.4 },
      ], clouds, false);
      break;
    }
    case 'caves': {
      add(g, new THREE.PlaneGeometry(HALF * 2.4, HALF * 2.4), M(0x1a1626, { side: THREE.DoubleSide }), 0, map.ceiling, 0, Math.PI / 2, 0, 0);
      const stalac = [];
      for (let k = 0; k < 160; k++) stalac.push({ x: (R() * 2 - 1) * HALF, y: map.ceiling, z: (R() * 2 - 1) * HALF, s: 0.6 + R() * 1.4, ry: R() * 6 });
      placeProp(g, [{ geo: new THREE.ConeGeometry(0.6, 4, 5), mat: M(0x2e2840), y: -2, rx: Math.PI }], stalac);
      const mites = scatter(R, 70, heightAt, (h) => h < 8, 10);
      placeProp(g, [{ geo: new THREE.ConeGeometry(0.7, 3.5, 5), mat: M(0x3a3352), y: 1.6 }], mites);
      addCol(mites, 0.55);
      const cols = [0xe040fb, 0x40c4ff, 0x69f0ae, 0xffd740];
      for (let k = 0; k < cols.length; k++) {
        const cr = scatter(R, 30, heightAt, (h) => h < 8, 8);
        placeProp(g, [{ geo: new THREE.OctahedronGeometry(0.6), mat: GL(cols[k], 0.9), y: 0.8, sx: 0.6, sy: 2, sz: 0.6, rz: 0.2 }], cr);
        addCol(cr, 0.4);
      }
      const shrooms = scatter(R, 60, heightAt, (h) => h < 8, 6);
      placeProp(g, [
        { geo: new THREE.CylinderGeometry(0.08, 0.1, 0.6, 5), mat: M(0xd7ccc8), y: 0.3 },
        { geo: new THREE.SphereGeometry(0.3, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), mat: GL(0x18ffff, 0.8), y: 0.55 },
      ], shrooms);
      // a few coloured lights for atmosphere
      for (let k = 0; k < 6; k++) {
        const l = new THREE.PointLight(cols[k % 4], 80, 40, 1.4);
        const x = (R() * 2 - 1) * 80, z = (R() * 2 - 1) * 80;
        l.position.set(x, heightAt(x, z) + 4, z);
        g.add(l);
      }
      break;
    }
  }
}

// ---------------------------------------------------------------- graphics extras
// Vertex waves for water / lava planes (plane is XY before rotation, so Z is "up").
function waveMaterial(mat, amp, speed) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.time;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float t = uTime * ${speed.toFixed(2)};
      transformed.z += sin(position.x * 0.16 + t * 1.7) * ${amp.toFixed(2)}
                     + cos(position.y * 0.13 + t * 1.3) * ${(amp * 0.8).toFixed(2)}
                     + sin((position.x + position.y) * 0.31 + t * 2.3) * ${(amp * 0.35).toFixed(2)};`);
  };
  mat.customProgramCacheKey = () => `wave-${amp}-${speed}`;
  return mat;
}

const GRASS = {
  forest: { n: 11000, cols: [0x86c253, 0x9fce55, 0x58a453, 0xb9de61], h: [0.25, 0.54] },
  sea: { n: 2500, cols: [0x6fb04f, 0x8bc34a, 0x5c9e3f], h: [0.3, 0.6], min: 2.4 },
  desert: { n: 1400, cols: [0xc8b06a, 0xb59a52, 0xd4c084], h: [0.25, 0.5] },
  sky: { n: 3500, cols: [0x7cc35a, 0x9ccc65, 0x8bd16a], h: [0.3, 0.6] },
};

function addAtmosphere(map, R, Q) {
  const { group: g, heightAt, key } = map;
  // grass fields
  const gdef = GRASS[key];
  if (gdef && Q.grass > 0) {
    const n = Math.floor(gdef.n * Q.grass);
    const meadow = key === 'forest';
    const tufts = [];
    const im = meadow ? null : new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.055, 1, 3).translate(0, 0.5, 0),
      sway(new THREE.MeshLambertMaterial({ emissive: 0x1b3010, emissiveIntensity: 0.6 }), 0.18, 'grass'), n);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
    let i = 0, tries = 0;
    while (i < n && tries++ < n * 6) {
      let x, z;
      if (map.islands) {
        const isl = map.islands[Math.floor(R() * map.islands.length)];
        const a = R() * Math.PI * 2, d = Math.sqrt(R()) * (isl.r - 0.8);
        x = isl.x + Math.cos(a) * d; z = isl.z + Math.sin(a) * d;
      } else { x = (R() * 2 - 1) * HALF * 0.82; z = (R() * 2 - 1) * HALF * 0.82; }
      const h = heightAt(x, z);
      if (h < -100 || h > 10 || (gdef.min && h < gdef.min) || (map.lava != null && h < map.lava + 0.5)) continue;
      const ht = gdef.h[0] + R() * (gdef.h[1] - gdef.h[0]);
      e.set((R() - 0.5) * 0.4, R() * Math.PI, (R() - 0.5) * 0.4);
      c.set(gdef.cols[Math.floor(R() * gdef.cols.length)]).offsetHSL(0, 0, (R() - 0.5) * 0.08);
      // Preserve the complete sample stream. Later forage depends on it.
      if (meadow) {
        tufts.push({ x, z, s: ht, ry: e.y, tint: c.clone() });
      } else {
        q.setFromEuler(e);
        v.set(x, h - 0.05, z);
        sc.set(1, ht, 1);
        m4.compose(v, q, sc);
        im.setMatrixAt(i, m4);
        im.setColorAt(i, c);
      }
      i++;
    }
    if (meadow) plantGrass(map, tufts, rng(279), Q);
    else {
      im.count = i;
      im.receiveShadow = true;
      im.frustumCulled = false;
      g.add(im);
    }
  }
  // high drifting clouds for open-sky biomes
  if (['forest', 'desert', 'sea', 'snow'].includes(key)) {
    const cloudGroup = new THREE.Group();
    const cmat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.25, flatShading: true, transparent: true, opacity: key === 'desert' ? 0.6 : 0.92, fog: false });
    const geo = new THREE.IcosahedronGeometry(1, 1);
    for (let k = 0; k < 26; k++) {
      const cl = new THREE.Group();
      const s = 6 + R() * 10;
      for (let j = 0; j < 4; j++) {
        const m = new THREE.Mesh(geo, cmat);
        m.position.set((j - 1.5) * s * 0.7, R() * s * 0.3, (R() - 0.5) * s * 0.6);
        m.scale.set(s * (0.8 + R() * 0.5), s * 0.45, s * 0.7);
        cl.add(m);
      }
      cl.position.set((R() * 2 - 1) * 260, 70 + R() * 40, (R() * 2 - 1) * 260);
      cloudGroup.add(cl);
    }
    g.add(cloudGroup);
    map.animators.push((t) => {
      for (const cl of cloudGroup.children) {
        cl.position.x += 0.02;
        if (cl.position.x > 280) cl.position.x = -280;
      }
    });
  }
}
