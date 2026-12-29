// Procedural low-poly models: creatures, humanoids, labels, shadows.
import * as THREE from 'three';

export const M = (color, o = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...o });
// Emissive values go above 1 so the bloom pass picks them up.
export const GL = (color, k = 0.9) => new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: k * 2.2, flatShading: true });

// Shared animation clock for shader effects (wind, waves).
export const U = { time: { value: 0 } };

// Bend grass by height. Whole trees keep their roots still, isolated crowns sway as a unit.
export function sway(mat, amp = 0.1, mode = 'tree') {
  const bend = mode === 'grass' ? 'max(position.y, 0.0) * 2.0'
    : mode === 'crown' ? 'smoothstep(1.4, 5.0, position.y)' : '1.0';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.time;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      #else
        vec3 ip = vec3(0.0);
      #endif
      float ph = uTime * ${mode === 'grass' ? '2.2' : '1.3'} + ip.x * 0.21 + ip.z * 0.17;
      float k = ${bend};
      transformed.x += sin(ph) * ${amp.toFixed(3)} * k;
      transformed.z += cos(ph * 0.8) * ${(amp * 0.6).toFixed(3)} * k;`);
  };
  mat.customProgramCacheKey = () => `sway-${mode}-${amp}`;
  return mat;
}

export function castAll(obj, cast = true) {
  obj.traverse((o) => {
    if (!o.isMesh || o.userData.noShadow) return;
    o.castShadow = cast;
    o.receiveShadow = cast;
  });
  return obj;
}

export function add(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const sph = (r, ws = 8, hs = 6) => new THREE.SphereGeometry(r, ws, hs);
const cyl = (rt, rb, h, s = 6) => new THREE.CylinderGeometry(rt, rb, h, s);
const cone = (r, h, s = 5) => new THREE.ConeGeometry(r, h, s);

function limb(parent, mat, x, y, z, len, th, phase) {
  const p = new THREE.Group();
  p.position.set(x, y, z);
  parent.add(p);
  add(p, box(th, len, th), mat, 0, -len / 2, 0);
  p.userData.phase = phase;
  return p;
}
function wing(parent, mat, x, y, z, w, d, side) {
  const p = new THREE.Group();
  p.position.set(x, y, z);
  parent.add(p);
  add(p, box(w, 0.05, d), mat, side * w / 2, 0, 0);
  add(p, box(w * 0.6, 0.04, d * 0.6), mat, side * w * 0.95, 0, -d * 0.2);
  p.userData.side = side;
  return p;
}
function eyes(parent, x, y, z, r = 0.045) {
  const white = M(0xffffff), dark = M(0x15151f), shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const sx of [x, -x]) {
    add(parent, sph(r * 1.15, 8, 6), white, sx, y, z);
    add(parent, sph(r * 0.7, 8, 6), dark, sx, y + r * 0.05, z + r * 0.6);
    add(parent, sph(r * 0.25, 5, 4), shine, sx + r * 0.2, y + r * 0.35, z + r * 1.1);
  }
}

export function buildCreature(def, skin = false) {
  const g = new THREE.Group();
  const root = new THREE.Group();
  g.add(root);
  let c1 = new THREE.Color(def.colors[0]);
  let c2 = new THREE.Color(def.colors[1]);
  if (skin) { c1.offsetHSL(0.45, 0.15, 0); c2.offsetHSL(0.45, 0.15, 0.05); }
  const m1 = M(c1);
  const m2 = def.glow ? GL(c2, 0.7) : M(c2);
  const P = { legs: [], wings: [], segs: [], head: null };
  let seat = 1.1, height = 1.5;

  const shape = def.shape;
  if (['deer', 'ram', 'wolf', 'stag', 'dragon', 'griffin'].includes(shape)) {
    const wolf = shape === 'wolf';
    add(root, box(0.55, 0.5, 1.1), m1, 0, 0.88, 0);
    if (shape === 'dragon' || shape === 'griffin') add(root, box(0.45, 0.2, 0.9), m2, 0, 0.66, 0.05);
    [[0.18, 0.38, 0], [-0.18, 0.38, Math.PI], [0.18, -0.38, Math.PI], [-0.18, -0.38, 0]]
      .forEach(([x, z, ph]) => P.legs.push(limb(root, m1, x, 0.68, z, 0.68, 0.14, ph)));
    add(root, box(0.26, 0.5, 0.26), wolf ? m2 : m1, 0, wolf ? 1.08 : 1.2, 0.55, -0.5, 0, 0);
    const head = new THREE.Group();
    head.position.set(0, wolf ? 1.2 : 1.45, wolf ? 0.8 : 0.76);
    root.add(head);
    P.head = head;
    add(head, box(0.32, 0.3, 0.42), m1);
    eyes(head, 0.12, 0.06, 0.14);
    if (shape === 'griffin') {
      add(head, cone(0.09, 0.28, 4), m2, 0, -0.02, 0.32, Math.PI / 2, 0, 0);
    } else {
      add(head, box(0.2, 0.16, 0.22), m2, 0, -0.06, 0.28);
    }
    for (const side of [1, -1]) {
      if (shape === 'deer') {
        add(head, cyl(0.03, 0.035, 0.5), m2, side * 0.1, 0.36, -0.05, 0, 0, side * -0.35);
        add(head, cyl(0.025, 0.03, 0.28), m2, side * 0.22, 0.5, -0.05, 0, 0, side * -1.0);
        add(head, sph(0.08, 5, 4), m2, side * 0.2, 0.62, -0.05);
        add(head, box(0.08, 0.16, 0.04), m1, side * 0.2, 0.12, -0.1, 0, 0, side * -0.7);
      } else if (shape === 'stag') {
        add(head, new THREE.OctahedronGeometry(0.13), m2, side * 0.15, 0.36, -0.05);
        add(head, new THREE.OctahedronGeometry(0.1), m2, side * 0.27, 0.56, -0.05);
        add(head, new THREE.OctahedronGeometry(0.07), m2, side * 0.18, 0.72, -0.05);
      } else if (shape === 'ram') {
        add(head, new THREE.TorusGeometry(0.13, 0.055, 5, 10, Math.PI * 1.6), m2, side * 0.2, 0.06, -0.04, 0, Math.PI / 2, 0);
      } else if (wolf) {
        add(head, cone(0.07, 0.2, 4), m1, side * 0.11, 0.24, -0.08);
      } else if (shape === 'dragon') {
        add(head, cone(0.05, 0.3, 4), m2, side * 0.1, 0.28, -0.12, -0.5, 0, 0);
      } else if (shape === 'griffin') {
        add(head, cone(0.05, 0.22, 4), m2, side * 0.1, 0.24, -0.12, -0.4, 0, 0);
      }
    }
    if (shape === 'ram') add(root, sph(0.42, 7, 5), M(new THREE.Color(c1).offsetHSL(0, 0, 0.08)), 0, 0.98, 0).scale.set(0.8, 0.7, 1.4);
    if (shape === 'stag') for (let i = 0; i < 3; i++) add(root, new THREE.OctahedronGeometry(0.1), m2, 0, 1.18, -0.3 + i * 0.25);
    if (shape === 'dragon' || shape === 'griffin') {
      P.wings.push(wing(root, m2, 0.27, 1.1, 0.1, shape === 'dragon' ? 1.3 : 1.1, 0.75, 1));
      P.wings.push(wing(root, m2, -0.27, 1.1, 0.1, shape === 'dragon' ? 1.3 : 1.1, 0.75, -1));
    }
    if (shape === 'dragon') {
      for (let i = 0; i < 4; i++) add(root, cone(0.07, 0.2, 4), m2, 0, 1.2, -0.4 + i * 0.25);
      add(root, box(0.2, 0.2, 0.6), m1, 0, 0.92, -0.8, 0.2, 0, 0);
      add(root, box(0.12, 0.12, 0.6), m1, 0, 0.8, -1.3, 0.3, 0, 0);
      add(root, cone(0.1, 0.25, 4), m2, 0, 0.72, -1.65, -Math.PI / 2, 0, 0);
    } else if (wolf) {
      add(root, box(0.15, 0.15, 0.55), m1, 0, 0.98, -0.78, 0.7, 0, 0);
      add(root, box(0.12, 0.12, 0.15), m2, 0, 0.8, -1.0, 0.7, 0, 0);
    } else {
      add(root, box(0.1, 0.1, 0.3), m1, 0, 1.0, -0.62, 0.6, 0, 0);
    }
    seat = 1.15; height = shape === 'deer' || shape === 'stag' ? 2.2 : 1.7;
  } else if (shape === 'bunny') {
    add(root, sph(0.35, 10, 8), m1, 0, 0.4, 0).scale.set(1, 0.9, 1.2);
    const head = new THREE.Group(); head.position.set(0, 0.76, 0.32); root.add(head); P.head = head;
    add(head, sph(0.24, 10, 8), m1);
    eyes(head, 0.1, 0.05, 0.18);
    add(head, sph(0.04, 5, 4), M(0xf48fb1), 0, -0.02, 0.24);
    for (const side of [1, -1]) add(head, box(0.09, 0.38, 0.05), m2, side * 0.09, 0.3, -0.03, 0, 0, side * -0.15);
    add(head, cone(0.08, 0.16, 4), M(0x43a047), 0, 0.26, 0.05);
    add(root, sph(0.1, 6, 4), m2, 0, 0.45, -0.42);
    [[0.15, 0.18, 0], [-0.15, 0.18, Math.PI], [0.15, -0.18, Math.PI], [-0.15, -0.18, 0]]
      .forEach(([x, z, ph]) => P.legs.push(limb(root, m1, x, 0.2, z, 0.2, 0.1, ph)));
    seat = 0.8; height = 1.2;
  } else if (shape === 'frog') {
    add(root, sph(0.4, 9, 7), m1, 0, 0.32, 0).scale.set(1.2, 0.7, 1.1);
    for (let i = 0; i < 4; i++) add(root, sph(0.08, 5, 4), m2, (i % 2 ? 1 : -1) * 0.15, 0.55, -0.15 + i * 0.07);
    for (const side of [1, -1]) {
      add(root, sph(0.11, 7, 5), M(0xffffff), side * 0.18, 0.56, 0.22);
      add(root, sph(0.055, 5, 4), M(0x111111), side * 0.18, 0.57, 0.31);
    }
    P.legs.push(limb(root, m1, 0.32, 0.25, -0.2, 0.25, 0.16, 0));
    P.legs.push(limb(root, m1, -0.32, 0.25, -0.2, 0.25, 0.16, Math.PI));
    P.legs.push(limb(root, m1, 0.22, 0.2, 0.25, 0.2, 0.1, Math.PI));
    P.legs.push(limb(root, m1, -0.22, 0.2, 0.25, 0.2, 0.1, 0));
    seat = 0.6; height = 0.9;
  } else if (shape === 'mole') {
    add(root, sph(0.4, 9, 7), m1, 0, 0.36, 0).scale.set(1, 0.8, 1.5);
    add(root, cone(0.12, 0.26, 6), m2, 0, 0.34, 0.68, Math.PI / 2, 0, 0);
    eyes(root, 0.13, 0.48, 0.5, 0.035);
    for (let i = 0; i < 3; i++) add(root, new THREE.OctahedronGeometry(0.09), m2, (i - 1) * 0.15, 0.66, -0.1 - i * 0.1);
    [[0.2, 0.3, 0], [-0.2, 0.3, Math.PI], [0.2, -0.3, Math.PI], [-0.2, -0.3, 0]]
      .forEach(([x, z, ph]) => P.legs.push(limb(root, z > 0 ? m2 : m1, x, 0.18, z, 0.18, 0.11, ph)));
    seat = 0.7; height = 0.9;
  } else if (shape === 'serpent') {
    const head = new THREE.Group(); head.position.set(0, 0.36, 0.42); root.add(head); P.head = head;
    add(head, box(0.38, 0.28, 0.52), m1);
    add(head, box(0.3, 0.06, 0.3), m2, 0, -0.12, 0.08);
    eyes(head, 0.14, 0.08, 0.14);
    for (let i = 0; i < 8; i++) {
      const s = new THREE.Group();
      s.position.set(0, 0.3, -i * 0.42);
      root.add(s);
      const r = 0.3 * (1 - i * 0.075);
      add(s, sph(r, 8, 6), i % 3 === 1 ? m2 : m1);
      P.segs.push(s);
    }
    seat = 0.7; height = 0.9;
  } else if (shape === 'raptor') {
    add(root, box(0.45, 0.5, 1.0), m1, 0, 1.15, 0, -0.15, 0, 0);
    add(root, box(0.47, 0.08, 0.7), m2, 0, 1.42, -0.05, -0.15, 0, 0);
    P.legs.push(limb(root, m1, 0.18, 0.95, -0.05, 0.95, 0.17, 0));
    P.legs.push(limb(root, m1, -0.18, 0.95, -0.05, 0.95, 0.17, Math.PI));
    add(root, box(0.18, 0.18, 1.0), m1, 0, 1.2, -0.9, 0.1, 0, 0);
    add(root, box(0.22, 0.45, 0.22), m1, 0, 1.45, 0.5, -0.6, 0, 0);
    const head = new THREE.Group(); head.position.set(0, 1.72, 0.72); root.add(head); P.head = head;
    add(head, box(0.3, 0.3, 0.6), m1);
    add(head, box(0.26, 0.08, 0.45), m2, 0, -0.15, 0.06);
    eyes(head, 0.13, 0.07, 0.12);
    for (let i = 0; i < 3; i++) add(head, cone(0.05, 0.18, 4), m2, 0, 0.18, -0.15 + i * 0.12);
    add(root, box(0.08, 0.25, 0.08), m1, 0.18, 1.1, 0.45, 0.6, 0, 0);
    add(root, box(0.08, 0.25, 0.08), m1, -0.18, 1.1, 0.45, 0.6, 0, 0);
    seat = 1.45; height = 2.1;
  } else if (shape === 'turtle') {
    add(root, sph(0.6, 10, 6), m2, 0, 0.55, 0).scale.set(1, 0.6, 1.2);
    add(root, box(0.9, 0.15, 1.1), m1, 0, 0.35, 0);
    const head = new THREE.Group(); head.position.set(0, 0.5, 0.82); root.add(head); P.head = head;
    add(head, sph(0.2, 8, 6), m1);
    eyes(head, 0.09, 0.05, 0.15);
    [[0.38, 0.4, 0], [-0.38, 0.4, Math.PI], [0.38, -0.4, Math.PI], [-0.38, -0.4, 0]]
      .forEach(([x, z, ph]) => P.legs.push(limb(root, m1, x, 0.38, z, 0.3, 0.2, ph)));
    if (def.id === 'C008') {
      const cols = [0xff7043, 0xffca28, 0xec407a, 0xab47bc];
      for (let i = 0; i < 5; i++) add(root, cone(0.06, 0.22, 4), M(cols[i % 4]), Math.sin(i * 1.3) * 0.3, 0.9, Math.cos(i * 1.3) * 0.35);
    } else {
      for (let i = 0; i < 6; i++) add(root, cone(0.08, 0.25, 4), m2, Math.sin(i) * 0.3, 0.9, Math.cos(i) * 0.4);
    }
    seat = 0.95; height = 1.2;
  } else if (shape === 'ray') {
    add(root, sph(0.5, 8, 4), m1, 0, 0.3, 0).scale.set(1, 0.28, 1.2);
    P.wings.push(wing(root, m1, 0.35, 0.3, 0, 0.9, 0.9, 1));
    P.wings.push(wing(root, m1, -0.35, 0.3, 0, 0.9, 0.9, -1));
    for (let i = 0; i < 4; i++) add(root, sph(0.07, 5, 3), m2, (i % 2 ? 1 : -1) * 0.25, 0.42, -0.2 + Math.floor(i / 2) * 0.3);
    add(root, box(0.06, 0.06, 1.4), m1, 0, 0.3, -1.2);
    eyes(root, 0.18, 0.42, 0.42);
    seat = 0.5; height = 0.7;
  } else if (shape === 'bird') {
    add(root, sph(0.35, 9, 7), m1, 0, 0.9, 0).scale.set(1, 1, 1.4);
    add(root, sph(0.26, 8, 6), m2, 0, 0.82, 0.2).scale.set(1, 1, 1.1);
    const head = new THREE.Group(); head.position.set(0, 1.2, 0.38); root.add(head); P.head = head;
    add(head, sph(0.22, 8, 6), m1);
    add(head, cone(0.07, 0.24, 4), M(0xffb300), 0, -0.03, 0.26, Math.PI / 2, 0, 0);
    eyes(head, 0.11, 0.06, 0.15);
    P.wings.push(wing(root, m1, 0.25, 1.0, 0, 0.95, 0.5, 1));
    P.wings.push(wing(root, m1, -0.25, 1.0, 0, 0.95, 0.5, -1));
    add(root, box(0.28, 0.05, 0.42), m1, 0, 0.92, -0.58, -0.3, 0, 0);
    P.legs.push(limb(root, M(0xffb300), 0.1, 0.6, 0, 0.3, 0.05, 0));
    P.legs.push(limb(root, M(0xffb300), -0.1, 0.6, 0, 0.3, 0.05, Math.PI));
    seat = 1.15; height = 1.5;
  }

  root.scale.setScalar(def.size);
  castAll(root);
  g.userData = { root, parts: P, seat: seat * def.size, height: height * def.size, flyer: !!def.flyer, size: def.size };
  return g;
}

export function animateCreature(g, t, move) {
  const u = g.userData, P = u.parts;
  const f = 9 + (1.2 - Math.min(1.2, u.size)) * 6;
  for (const l of P.legs) l.rotation.x = Math.sin(t * f + l.userData.phase) * 0.7 * move;
  const flap = u.flyer || move > 0.1;
  for (const w of P.wings) w.rotation.z = w.userData.side * Math.sin(t * (flap ? 7 : 2)) * (flap ? 0.55 : 0.12);
  P.segs.forEach((s, i) => { s.position.x = Math.sin(t * 6 - i * 0.8) * 0.16 * (0.3 + move); });
  if (P.head) P.head.rotation.y = move < 0.05 ? Math.sin(t * 0.7) * 0.35 : 0;
  u.root.position.y = u.flyer ? Math.sin(t * 2) * 0.15 : Math.abs(Math.sin(t * f)) * 0.06 * move;
}

// Happy wiggle while being petted; call after animateCreature. k fades it in and out (0 = normal pose).
export function animatePetted(g, t, k) {
  const { root, parts: P, flyer } = g.userData;
  root.rotation.z = Math.sin(t * 9) * 0.07 * k;
  if (!k) return;
  if (P.head) P.head.rotation.y *= 1 - k;
  P.segs.forEach((s, i) => { s.position.x += Math.sin(t * 14 - i * 0.8) * 0.06 * k; });
  if (!flyer) root.position.y += Math.abs(Math.sin(t * 7)) * 0.09 * k;
}

// Humanoid used for the player and NPCs.
export function makeHumanoid(o = {}) {
  const c = { skin: 0xf1c27d, top: 0x2e7d32, legs: 0x5d4037, hat: 0xa1887f, pack: 0x795548, ...o };
  const g = new THREE.Group();
  const root = new THREE.Group();
  g.add(root);
  const top = M(c.top);
  add(root, box(0.5, 0.6, 0.3), top, 0, 1.05, 0);
  add(root, box(0.52, 0.08, 0.32), M(0x3e2723), 0, 0.78, 0);
  add(root, sph(0.22, 10, 8), M(c.skin), 0, 1.58, 0);
  eyes(root, 0.08, 1.6, 0.19, 0.03);
  const hat = M(c.hat);
  add(root, cyl(0.38, 0.38, 0.04, 12), hat, 0, 1.74, 0);
  add(root, cyl(0.2, 0.23, 0.22, 10), hat, 0, 1.86, 0);
  if (c.pack) add(root, box(0.36, 0.4, 0.18), M(c.pack), 0, 1.1, -0.22);
  const legs = [limb(root, M(c.legs), 0.13, 0.76, 0, 0.74, 0.18, 0), limb(root, M(c.legs), -0.13, 0.76, 0, 0.74, 0.18, Math.PI)];
  const arms = [limb(root, top, 0.33, 1.32, 0, 0.6, 0.14, Math.PI), limb(root, top, -0.33, 1.32, 0, 0.6, 0.14, 0)];
  castAll(root);
  g.userData = { root, legs, arms };
  return g;
}

export function animateHumanoid(g, t, move, mounted, swimming) {
  const { legs, arms, root } = g.userData;
  if (mounted) {
    legs.forEach((l, i) => { l.rotation.x = -1.3; l.rotation.z = (i ? -1 : 1) * 0.35; });
    arms.forEach((a) => { a.rotation.x = -0.6; a.rotation.z = 0; });
    root.position.y = 0;
    return;
  }
  legs.forEach((l) => { l.rotation.z = 0; l.rotation.x = Math.sin(t * 10 + l.userData.phase) * 0.8 * move; });
  arms.forEach((a, i) => {
    if (swimming) { a.rotation.x = -2.6 + Math.sin(t * 5 + i * Math.PI) * 0.6; a.rotation.z = 0; }
    else { a.rotation.x = Math.sin(t * 10 + a.userData.phase) * 0.7 * move; a.rotation.z = 0; }
  });
  root.position.y = swimming ? 0 : Math.abs(Math.sin(t * 10)) * 0.05 * move;
}

// Stroking pose; call after animateHumanoid. petHeight sets how far the player bends and reaches.
export function animatePetting(g, t, k, petHeight) {
  const { arms, legs, root } = g.userData;
  const lean = Math.max(0, Math.min(0.55, (1.5 - petHeight) * 0.6));
  // bend at the hips (0.76 up), so the feet stay planted
  const bend = lean * k;
  root.rotation.x = bend;
  root.position.z = -Math.sin(bend) * 0.76;
  if (!k) return;
  root.position.y += (1 - Math.cos(bend)) * 0.76;
  legs.forEach((l) => { l.rotation.x -= bend; });
  const down = Math.max(-0.6, Math.min(0.75, (1.32 - petHeight * 0.85) / 0.6));
  arms[0].rotation.x += (-Math.acos(down) - lean * 0.4 + Math.sin(t * 7) * 0.22 - arms[0].rotation.x) * k;
  arms[0].rotation.z = Math.sin(t * 3.5) * 0.15 * k;
}

// All actors reuse one linear falloff mask, including on the direct-render path.
let contactMask;
function makeContactMask() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, '#fff');
  gradient.addColorStop(0.35, '#bbb');
  gradient.addColorStop(1, '#000');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
export const blobOpacity = { value: 0.42 };
export function makeShadow(r) {
  contactMask ??= makeContactMask();
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(r * 1.25, 16),
    new THREE.MeshBasicMaterial({ color: 0x070e21, alphaMap: contactMask, transparent: true, opacity: blobOpacity.value, depthWrite: false }),
  );
  m.userData.noShadow = true;
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 1;
  return m;
}

export function makeLabel(text, color = '#ffffff', scale = 1) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.font = 'bold 28px system-ui, sans-serif';
  const w = Math.min(248, ctx.measureText(text).width + 28);
  ctx.fillStyle = 'rgba(10,12,24,0.6)';
  const x = (256 - w) / 2;
  ctx.beginPath();
  ctx.roundRect(x, 10, w, 44, 22);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 33);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
  sp.scale.set(2.4 * scale, 0.6 * scale, 1);
  sp.renderOrder = 10;
  return sp;
}

export function disposeObject(obj) {
  obj.traverse((o) => {
    if (o.isLight) o.shadow?.dispose();
    if (o.isInstancedMesh) o.dispose();
    // Three shares the sprite quad across all labels. The contact and terrain
    // masks are also reused across map changes, unlike per-label textures.
    if (o.geometry && !o.isSprite) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) { if (m.map) m.map.dispose(); if (m.emissiveMap && m.emissiveMap !== m.map) m.emissiveMap.dispose(); m.dispose(); }
    }
  });
}
