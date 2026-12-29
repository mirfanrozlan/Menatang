// Greenleaf's painted trails and planting share the same footprints. The third
// coordinate below is the half-width. None of these shapes affect navigation.
import * as THREE from 'three';
import { M, sway } from './models.js';

function trail(knots) {
  const curve = new THREE.CatmullRomCurve3(knots.map(([x, z, w]) => new THREE.Vector3(x, w, z)));
  return curve.getSpacedPoints(Math.ceil(curve.getLength() * 3));
}
const paths = [
  trail([[0, -9, 3.8], [0, -5, 1.6], [1, 0, 1.35], [0, 4, 1.55], [-2, 9, 1.45],
    [-8, 14, 1.23], [-12, 21, 1.04], [-16, 25.3, 1], [-19.8, 26.6, .92], [-30, 23, .25]]),
  trail([[-1, 6, 1.32], [4, 8, 1.12], [10, 10, 1.05], [15, 12, 1],
    [22, 15, .87], [26, 18, .83], [30, 22, .25]]),
  trail([[0, -5, 1.3], [2.4, -4.7, 1], [4.5, -6, 1.15]]),
];
const footprints = paths.flat();

function onTrail(x, z, margin = 0) {
  if (Math.abs(x) > 34 + margin || z < -14 - margin || z > 31 + margin) return false;
  return footprints.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < (p.y + margin) ** 2);
}

const tau = Math.PI * 2;

function paintMeadow(terrain, R, quality, plants) {
  const canvas = document.createElement('canvas');
  // Spend texture space on the clearing. Outside it, the neutral green edge
  // extends under the same height and noise tints as the rest of the meadow.
  const size = 80;
  canvas.width = canvas.height = quality.shadows ? 1536 : 1024;
  const ctx = canvas.getContext('2d');
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(canvas.width / size, canvas.height / size);
  ctx.fillStyle = '#72af59';
  ctx.fillRect(-size / 2, -size / 2, size, size);
  function dab(x, z, rx, rz, color, angle = 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, z, rx, rz, angle, 0, tau);
    ctx.fill();
  }

  // Groups of short brush marks break up the long slopes between the trees.
  for (let i = 0; i < 420; i++) {
    const x = R() * 70 - 35, z = R() * 70 - 35;
    const color = R() > .5 ? '#bed65d35' : '#25826230';
    for (let j = 0; j < 5; j++)
      dab(x + R() * 3, z + R() * 2, .3 + R() * 1.7, .1 + R() * .65, color, R() - .5);
  }

  // Paint into the ground's UVs so the path follows every terrain triangle.
  for (const [scale, color] of [[1.36, '#aab750'], [1.16, '#c6b25e'], [.99, '#dbaf72'], [.75, '#e7bd82']]) {
    for (const p of footprints) {
      const w = p.y * scale * (.92 + R() * .17);
      dab(p.x, p.z, w, w, color);
    }
  }
  for (const p of footprints) {
    for (let j = 0; j < 8; j++) {
      const a = tau * R(), r = (j < 4 ? R() : 1 + R() * .6) * p.y;
      const x = p.x + r * Math.cos(a), z = p.z + r * Math.sin(a);
      const dirt = onTrail(x, z);
      dab(x, z, .06 + R() * .27, .05 + R() * .15,
        dirt ? (R() < .5 ? '#ac734937' : '#ffe3a959') : '#85b95b99', R() - .5);
    }
  }
  for (let i = 0; i < 9500; i++) {
    const x = R() * 78 - 39, z = R() * 78 - 39;
    dab(x, z, .04 + R() * .23, .02 + R() * .055, R() > .5 ? '#ffef8935' : '#245e4835', R() * 2 - 1);
  }
  // Soft contact below the small plants that don't cast shadow maps.
  for (const { x, z, s } of plants) {
    if (Math.max(Math.abs(x), Math.abs(z)) > 38) continue;
    dab(x, z, s * .46, s * .41, '#26553917');
    dab(x, z, s * .28, s * .26, '#153c381c');
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const span = terrain.geometry.parameters.width / size;
  texture.repeat.setScalar(span);
  texture.offset.setScalar((1 - span) / 2);
  texture.anisotropy = 4;
  terrain.material.map = texture;
  terrain.material.flatShading = false;
}

// Combine facets of one plant into a single vertex-colored template. Trunks,
// branches and petals can then share a draw without a material per color.
class Shape {
  positions = [];
  colors = [];

  triangle(a, b, c, base, tip = base) {
    this.positions.push(...a, ...b, ...c);
    this.colors.push(base.r, base.g, base.b, base.r, base.g, base.b, tip.r, tip.g, tip.b);
  }

  // Joined, tapered sections. End caps sit inside the next section or crown.
  branch(start, end, r0, r1, color, sides = 5) {
    const ring = ([x, y, z], radius, i) => {
      const a = tau * i / sides;
      return [x + radius * Math.cos(a), y, z + radius * Math.sin(a)];
    };
    const shade = new THREE.Color(color);
    for (let i = 0; i < sides; i++) {
      const a = ring(start, r0, i), b = ring(start, r0, i + 1);
      const c = ring(end, r1, i), d = ring(end, r1, i + 1);
      this.triangle(a, c, b, shade);
      this.triangle(c, d, b, shade);
    }
  }

  lobe(x, y, z, width, height, depth, color, twist = 0) {
    const base = new THREE.Color(color);
    const co = Math.cos(twist), si = Math.sin(twist);
    for (let i = 0; i < ico.count; i++) {
      const u = ico.getX(i) * width, v = ico.getY(i), w = ico.getZ(i) * depth;
      this.positions.push(x + u * co - w * si, y + v * height, z + w * co + u * si);
      const light = .84 + v * .36;
      this.colors.push(base.r * light, base.g * light, base.b * light);
    }
  }

  geometry() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geo.computeVertexNormals();
    return geo;
  }
}
const ico = new THREE.IcosahedronGeometry(1, 0).attributes.position;

function plant(group, geometry, list, material, cast, split = false) {
  if (!list.length) return;
  // The camera and the shadow projection can reject whole tree stands.
  const model = new THREE.Object3D();
  const cells = new Map();
  for (const t of list) {
    const cell = split ? Math.floor(t.x / 46) + 8 * Math.floor(t.z / 46) : 0;
    if (!cells.has(cell)) cells.set(cell, []);
    cells.get(cell).push(t);
  }
  for (const spots of cells.values()) {
    const batch = new THREE.InstancedMesh(geometry, material, spots.length);
    spots.forEach(({ x, y, z, s, ry, tint, width = s }, i) => {
      model.position.set(x, y, z);
      model.scale.set(width, s, width);
      model.rotation.y = ry;
      model.updateMatrix();
      batch.setMatrixAt(i, model.matrix);
      if (tint) batch.setColorAt(i, tint);
    });
    batch.castShadow = cast;
    batch.receiveShadow = true;
    group.add(batch);
  }
}

function treeShape(pine, gold, detailed) {
  const tree = new Shape();
  const wood = pine ? 0x754438 : 0x88513a;
  tree.branch([0, -.38, 0], [0, .65, 0], .51, .32, wood, 7);
  tree.branch([0, .65, 0], [.10, 2.6, -.04], .32, .23, wood, 7);
  tree.branch([.10, 2.6, -.04], [-.24, 4.6, .21], .23, .13, wood);
  if (detailed) {
    for (let i = 0; i < 4; i++) {
      const a = i * 1.65;
      tree.branch([.54 * Math.cos(a), -.12, .54 * Math.sin(a)], [0, .98, 0], .25, .16, 0x754332, 4);
    }
  }
  if (pine) {
    // Uneven hanging tips and lighter new growth on each whorl.
    const shades = [0x196052, 0x237858, 0x439556, 0x70ad5b];
    const n = detailed ? 16 : 10;
    for (let layer = 0; layer < 4; layer++) {
      const y = 2.15 + layer * 1.27, r = 2.2 - layer * .38;
      const edge = i => {
        const a = tau * i / n + layer * .46;
        const droop = i % 2 === 0 ? .2 + .23 * Math.sin(a * 3) : -.28;
        const radius = r * (1 + droop * .46);
        return [radius * Math.cos(a), y - droop, radius * Math.sin(a)];
      };
      const shade = new THREE.Color(shades[layer]);
      const light = shade.clone().multiplyScalar(1.3), shadow = shade.clone().multiplyScalar(.65);
      for (let i = 0; i < n; i++) {
        const a = edge(i), b = edge(i + 1);
        tree.triangle(b, a, [.16, y + 3.25 - layer * .34, -.08], shade, light);
        tree.triangle(a, b, [0, y - .25, 0], shadow);
      }
    }
  } else {
    const [under, mid, top] = gold ? [0xcb6b27, 0xf6972d, 0xffc345] : [0x378448, 0x64a83f, 0x9dcc44];
    for (let i = 0; i < 4; i++) {
      const a = i * 1.63, x = Math.cos(a), z = Math.sin(a), h = 3.8 + i * .27;
      tree.branch([.07, 1.65 + .34 * i, 0], [1.6 * x, h, 1.6 * z], .22, .12, wood);
      tree.lobe(1.48 * x, h + .46, 1.48 * z, 1.84, 1.38, 1.72, i % 2 ? mid : under, a);
      // The oak at the fork carries drooping sprays of honey-colored flowers.
      if (gold) {
        for (let j = 0; j < 4; j++) {
          const u = x * 2.08 - z * (j * .45 - .82), v = z * 2.08 + x * (j * .45 - .82);
          const base = h - 1.12 - .43 * Math.sin(i + j * 1.9);
          tree.branch([u, base, v], [u, h + .55, v], .022, .032, wood, 3);
          tree.lobe(u, base, v, .115, .25, .115, 0xffdf67);
          tree.lobe(u + .07, base + .25, v - .06, .15, .21, .14, 0xffab26);
          tree.lobe(u - .09, base + .48, v + .02, .17, .23, .19, 0xffc138);
        }
      }
      if (detailed || gold) {
        tree.lobe(2.38 * x - .72 * z, h + .12, 2.38 * z + .72 * x, 1.1, .83, 1.1, mid, a);
        tree.lobe(1.65 * x, h + 1.36, 1.65 * z, 1.22, .82, 1.18, top, a);
      }
    }
    tree.lobe(-.32, 5.4, .07, 2.47, 1.84, 2.34, mid);
    tree.lobe(-.45, 6.33, .24, 1.67, 1.03, 1.65, top, .8);
  }
  return tree;
}

function growGrove(map, { pines, oaks, rocks }, R, quality) {
  const { group } = map;
  // Use the existing oak nearest the fork, retaining its position and collider.
  const landmark = oaks.find(t => Math.hypot(t.x - 5, t.z - 14) < 1);
  function trees(list, pine, gold = false) {
    const tree = treeShape(pine, gold, quality.grass === 1);
    const crowns = list.map(t => ({ ...t, tint: new THREE.Color().setRGB(.72 + R() * .5, .8 + R() * .37, .74 + R() * .57) }));
    plant(group, tree.geometry(), crowns, sway(M(0xffffff, { vertexColors: true }), pine ? .055 : .09, 'crown'), true, true);
  }
  trees(pines, true);
  trees(oaks.filter(t => t !== landmark), false);
  if (landmark) trees([landmark], false, true);

  const stone = new Shape();
  stone.lobe(0, .25, 0, 1.06, .79, .92, 0x89808a, .6);
  stone.lobe(-.1, .75, 0, .81, .34, .76, 0x81a550, .4);
  stone.lobe(.61, .12, .51, .53, .48, .42, 0xab9d91);
  plant(group, stone.geometry(), rocks, M(0xffffff, { vertexColors: true }), true);
}

// Ground small details on the visible triangles, including the coarser Low
// mesh. The continuous height function remains authoritative for gameplay.
function surface(terrain, x, z) {
  const { width, widthSegments: n } = terrain.geometry.parameters;
  const u = (x / width + .5) * n, v = (z / width + .5) * n;
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
  const pos = terrain.geometry.attributes.position;
  const k = i + j * (n + 1);
  if (a + b <= 1) return pos.getY(k) * (1 - a - b) + pos.getY(k + 1) * a + pos.getY(k + n + 1) * b;
  return pos.getY(k + n + 2) * (a + b - 1) + pos.getY(k + 1) * (1 - b) + pos.getY(k + n + 1) * (1 - a);
}

function tuftGeometry() {
  const tuft = new Shape();
  const low = new THREE.Color(0x97b497), high = new THREE.Color(0xffffce);
  for (let i = 0; i < 6; i++) {
    const a = i * tau / 6, x = Math.cos(a), z = Math.sin(a);
    const l = .22 + .10 * Math.sin(i * 2);
    tuft.triangle([.09 * x + .064 * z, 0, .09 * z - .064 * x],
      [.09 * x - .064 * z, 0, .09 * z + .064 * x],
      [l * x, .86 + .24 * Math.cos(i * 2.3), l * z], low, high);
  }
  const geo = tuft.geometry();
  // Light the clump as a whole instead of alternating black and white blades.
  const normal = geo.attributes.normal;
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, 0, 1, 0);
  return geo;
}

function berryBush() {
  const bush = new Shape();
  bush.lobe(0, .58, 0, .8, .78, .8, 0x368047);
  for (let i = 0; i < 6; i++) {
    const a = i * tau / 6, x = Math.cos(a), z = Math.sin(a), y = .48 + .21 * (i % 2);
    bush.lobe(.52 * x, y, .52 * z, .52, .56, .49, i % 2 ? 0x74bc42 : 0x509b3e, a);
    bush.lobe(.92 * x, y + .2, .92 * z, .17, .18, .17, 0xff2932);
    bush.lobe(.81 * x - .19 * z, y + .37, .81 * z + .19 * x, .14, .15, .14, 0xff5539);
  }
  bush.lobe(.18, 1.29, 0, .16, .18, .16, 0xff3432);
  bush.lobe(-.11, 1.23, .14, .14, .15, .14, 0xfe4835);
  return bush;
}

function crunchRoot() {
  const root = new Shape();
  root.lobe(0, .085, 0, .29, .38, .29, 0xff7b20);
  root.lobe(0, .29, 0, .25, .16, .25, 0xffa21a);
  const green = new THREE.Color(0x218356), tip = new THREE.Color(0xaeeb3e);
  for (let i = 0; i < 7; i++) {
    const a = 2.4 * i, x = Math.cos(a), z = Math.sin(a);
    const w = .45 - i * .064, h = .7 + .056 * i;
    const left = [w * x * .68 - z * .13, h * .8, w * z * .68 + x * .13];
    const right = [w * x * .68 + z * .13, h * .8, w * z * .68 - x * .13];
    root.triangle(left, right, [0, .34, 0], green);
    root.triangle(right, left, [w * x, h, w * z], green, tip);
  }
  return root;
}

// Independent visibility for harvesting, shared geometry and material per crop.
export function forageTemplate(kind) {
  const fruit = kind === 'bush' ? berryBush() : kind === 'root' ? crunchRoot() : null;
  if (!fruit) return null;
  const mesh = new THREE.Mesh(fruit.geometry(), M(0xffffff, {
    vertexColors: true, side: kind === 'root' ? THREE.DoubleSide : THREE.FrontSide,
  }));
  mesh.receiveShadow = true;
  return mesh;
}

// Two folded triangles per leaf. Short stems and the flower face are one mesh.
function rosette() {
  const shape = new Shape();
  const dark = new THREE.Color(0x205744), middle = new THREE.Color(0x58a847);
  const pale = new THREE.Color(0xb3d852);
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4, x = Math.cos(a), z = Math.sin(a), r = .69 - i * .044;
    const h = .34 + i * .038;
    const left = [.59 * r * x - .14 * z, h * .68, .59 * r * z + .14 * x];
    const right = [.54 * r * x + .14 * z, h * .86, .54 * r * z - .14 * x];
    shape.triangle(left, right, [0, -.06, 0], middle, dark);
    shape.triangle(right, left, [x * r, h, z * r], middle, pale);
  }
  return shape;
}

function bloom(petals) {
  const shape = new Shape();
  const stem = [0, .4, 0];
  shape.branch([0, -.04, 0], stem, .015, .011, 0x4e8b3d, 3);
  const green = new THREE.Color(0x6ba73a);
  shape.triangle([0, .064, 0], [.135, .18, .02], [0, .15, .036], green);
  shape.triangle([0, .074, 0], [-.113, .24, -.07], [-.05, .2, .045], green);
  const petal = new THREE.Color(petals), center = new THREE.Color(0xffac21);
  for (let i = 0; i < 5; i++) {
    const a = tau * i / 5, x = Math.cos(a), z = Math.sin(a);
    const left = [x * .105 - z * .064, .433, z * .105 + x * .064];
    const right = [x * .105 + z * .064, .433, z * .105 - x * .064];
    shape.triangle(left, right, stem, petal);
    shape.triangle(right, left, [.163 * x, .47, .163 * z], petal);
    shape.triangle([.061 * x, .426, .061 * z], [0, .477, 0],
      [.061 * Math.cos(a + tau / 5), .426, .061 * Math.sin(a + tau / 5)], center);
  }
  return shape;
}

export function dressGreenleaf(map, grove, quality, rng) {
  // Independent decoration streams keep the map generator's seed untouched.
  growGrove(map, grove, rng(431), quality);
  const R = rng(715);
  const { terrain, group } = map;
  const leaves = [], petals = [[], [], []], pebbles = [];
  const density = .2 + .8 * quality.grass;
  function spot(x, z, s) {
    return { x, y: surface(terrain, x, z), z, ry: R() * tau, s };
  }
  function clear(x, z) {
    return !onTrail(x, z, .15) && !map.forage.some(n => (n.pos.x - x) ** 2 + (n.pos.z - z) ** 2 < 1.3);
  }
  function cluster(x, z, scale, count, color) {
    if (!clear(x, z)) return;
    leaves.push(spot(x, z, scale * .75));
    for (let i = 0; i < count; i++) {
      const a = i * 2.4, r = Math.sqrt(i) * .24 * scale;
      const u = x + r * Math.cos(a), v = z + r * Math.sin(a);
      if (clear(u, v)) petals[color].push(spot(u, v, scale * (.8 + R() * .43)));
    }
  }
  // In the clearing plant in drifts, with stretches of quiet verge in between.
  for (const [x, z, s, color] of [
    [-2.8, 2.1, 1.25, 0], [3.7, 2.7, 1, 1], [-3.1, 5.4, .84, 2], [2.1, 5.6, .88, 0],
    [.37, 9.6, 1, 1], [3.5, 11.7, 1.18, 0], [-6.1, -4, 1, 2], [5.6, -4.1, 1, 0],
  ]) cluster(x, z, s, 9, color);
  for (const f of grove.flowers) {
    if (R() < density) cluster(f.x, f.z, f.s, 3, Math.floor(R() * 3));
  }
  for (const p of map.colliders) {
    if (p.r > 1.15) continue;
    for (let j = 0; j < 4 * density; j++) {
      const a = R() * tau, r = p.r + .3 + R() * 1.18;
      const x = p.x + r * Math.cos(a), z = p.z + r * Math.sin(a);
      if (clear(x, z)) leaves.push(spot(x, z, .62 + R() * .84));
    }
  }
  for (const p of footprints) {
    const a = tau * R(), r = p.y + .22 + R() * 1.76;
    const x = p.x + r * Math.cos(a), z = p.z + r * Math.sin(a);
    if (R() < density * .24) cluster(x, z, .66 + R() * .62, 5, Math.floor(R() * 3));
    if (R() < density * .6 && clear(x, z)) leaves.push(spot(x, z, .42 + R() * .85));
    if (R() < density * .52) {
      const d = p.y * (.46 + R() * .74);
      pebbles.push(spot(p.x + d * Math.cos(a), p.z + d * Math.sin(a), .05 + R() * .13));
    }
  }

  paintMeadow(terrain, rng(782), quality, [...leaves, ...petals.flat()]);
  const foliage = () => M(0xffffff, { vertexColors: true, side: THREE.DoubleSide });
  plant(group, rosette().geometry(), leaves, sway(foliage(), .045, 'grass'), false, true);
  const colors = [0xfff6cb, 0xffbc37, 0xff89bd];
  const flowerMaterial = sway(foliage(), .056, 'grass');
  petals.forEach((list, i) => plant(group, bloom(colors[i]).geometry(), list, flowerMaterial, false));
  const chip = new Shape();
  chip.lobe(0, 0, 0, 1, .37, .68, 0xc49371);
  plant(group, chip.geometry(), pebbles, M(0xffffff, { vertexColors: true }), false);
}

export function plantGrass(map, tufts, R, quality) {
  // Denser pockets around the clearing, with a short fringe along the trail.
  const count = Math.floor(255 * quality.grass);
  for (let i = 0; i < count; i++) {
    const x = R() * 39 - 20, z = R() * 35 - 11;
    const tint = new THREE.Color(R() < .5 ? 0x8cc34b : 0xaad452);
    for (let j = 0; j < 6; j++) {
      tufts.push({ x: x + R() * 1.8, z: z + R() * 1.5, s: .19 + R() * .32, ry: R() * tau, tint });
    }
  }
  const grass = tufts.filter(t => !onTrail(t.x, t.z, .08));
  for (const t of grass) {
    t.y = surface(map.terrain, t.x, t.z) - .032;
    t.width = .42 + 1.4 * t.s;
  }
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x17290c, emissiveIntensity: .55 });
  plant(map.group, tuftGeometry(), grass, sway(mat, .052, 'grass'), false, true);
}
