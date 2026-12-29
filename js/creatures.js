// Wild creature AI and the player's companion.
import * as THREE from 'three';
import { RARITY_COLOR, rarityRank, MOUNTS, ABILITIES, CREATURES } from './data.js';
import { buildCreature, animateCreature, animatePetted, makeLabel, makeShadow, disposeObject } from './models.js';

export function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * Math.min(1, t);
}

export function groundY(map, def, x, z) {
  let h = map.heightAt(x, z);
  if (h < -100) return h;
  if (map.water != null) {
    if (def.habitat === 'water') h = map.water - 0.35;
    else if (h < map.water - 0.3) h = map.water - 0.35;
  }
  if (map.lava != null && h < map.lava) h = map.lava - 0.1;
  if (def.flyer) h += 1.4;
  return h;
}

function decorate(model, def) {
  const flyOff = def.flyer ? 1.4 : 0;
  const sh = makeShadow(0.6 * def.size);
  sh.position.y = -flyOff + 0.05;
  model.add(sh);
  if (rarityRank(def.rarity) >= 2) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.85 * def.size, 1.05 * def.size, 28),
      new THREE.MeshBasicMaterial({ color: RARITY_COLOR[def.rarity], transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -flyOff + 0.07;
    model.add(ring);
    return ring;
  }
  return null;
}

export class Wild {
  constructor(def, map, x, z) {
    this.def = def;
    this.model = buildCreature(def);
    this.pos = new THREE.Vector3(x, groundY(map, def, x, z), z);
    this.home = this.pos.clone();
    this.heading = Math.random() * Math.PI * 2;
    this.target = null;
    this.timer = Math.random() * 3;
    this.trust = 0;
    this.stun = 0;
    this.fleeing = 0;
    this.taming = false;
    this.t = Math.random() * 10;
    this.label = makeLabel(def.name, RARITY_COLOR[def.rarity]);
    this.label.position.y = this.model.userData.height + 0.6;
    this.model.add(this.label);
    this.ring = decorate(this.model, def);
    map.group.add(this.model);
    this.sync();
  }
  sync() {
    this.model.position.copy(this.pos);
    this.model.rotation.y = this.heading;
  }
  update(dt, P, map, tracker) {
    this.t += dt;
    const def = this.def;
    if (this.stun > 0) this.stun -= dt;
    const dx = this.pos.x - P.pos.x, dz = this.pos.z - P.pos.z, dist = Math.hypot(dx, dz);
    const rank = rarityRank(def.rarity);
    this.label.visible = dist < 28 || (tracker && rank >= 2 && dist < 90);
    if (this.ring) this.ring.rotation.z += dt;
    let moveSpeed = 0;
    if (this.taming) {
      this.heading = lerpAngle(this.heading, Math.atan2(-dx, -dz), dt * 5);
      this.target = null;
    } else {
      const loud = P.sprinting || P.mounted;
      const scare = this.stun > 0 ? 0 : rank >= 2 ? (loud ? 15 : 6) : rank === 1 ? (loud ? 8 : 0) : 0;
      if (dist < scare && this.fleeing <= 0) {
        const ang = Math.atan2(dx, dz) + (Math.random() - 0.5) * 0.8;
        this.target = { x: this.pos.x + Math.sin(ang) * 12, z: this.pos.z + Math.cos(ang) * 12 };
        this.fleeing = 1.8;
      }
      if (this.fleeing > 0) this.fleeing -= dt;
      this.timer -= dt;
      if (!this.target && this.timer <= 0) {
        if (Math.random() < 0.6) {
          const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 12;
          this.target = { x: this.home.x + Math.cos(a) * r, z: this.home.z + Math.sin(a) * r };
        }
        this.timer = 2 + Math.random() * 5;
      }
      if (this.target) {
        const tx = this.target.x - this.pos.x, tz = this.target.z - this.pos.z, td = Math.hypot(tx, tz);
        if (td < 0.5) this.target = null;
        else {
          moveSpeed = def.spd * (this.fleeing > 0 ? 2.3 : 1);
          const nx = this.pos.x + (tx / td) * moveSpeed * dt, nz = this.pos.z + (tz / td) * moveSpeed * dt;
          if (map.canStand(def, nx, nz)) {
            this.pos.x = nx; this.pos.z = nz;
            this.heading = lerpAngle(this.heading, Math.atan2(tx, tz), dt * 6);
          } else {
            this.target = null; this.fleeing = 0; moveSpeed = 0;
          }
        }
      }
    }
    const gy = groundY(map, def, this.pos.x, this.pos.z);
    if (gy > -100) this.pos.y += (gy - this.pos.y) * Math.min(1, dt * 10);
    this.sync();
    animateCreature(this.model, this.t, moveSpeed > 0 ? Math.min(1, moveSpeed / 3) : 0);
  }
  dispose(map) {
    map.group.remove(this.model);
    disposeObject(this.model);
  }
}

export class Companion {
  constructor(rec, scene) {
    this.rec = rec;
    this.def = CREATURES[rec.id];
    this.mount = MOUNTS[rec.id] || null;
    this.ability = ABILITIES[rec.id] || null;
    this.scene = scene;
    this.pos = new THREE.Vector3();
    this.heading = 0;
    this.t = 0;
    this.mounted = false;
    this.petting = false; // set by main.js while the player pets it
    this.petK = 0;
    this.cd = 0;
    this.stamina = this.mount ? this.mount.stamina : 0;
    this.build();
  }
  build() {
    if (this.model) { this.scene.remove(this.model); disposeObject(this.model); }
    this.model = buildCreature(this.def, this.rec.skin);
    // models face +z, so this is how far the nose sticks out
    this.reach = new THREE.Box3().setFromObject(this.model).max.z + 0.4;
    this.label = makeLabel(`♥ ${this.rec.nickname || this.def.name}`, '#a5ffb5');
    this.label.position.y = this.model.userData.height + 0.6;
    this.model.add(this.label);
    decorate(this.model, this.def);
    this.scene.add(this.model);
    this.model.position.copy(this.pos);
  }
  get name() { return this.rec.nickname || this.def.name; }
  place(P) {
    this.pos.set(P.pos.x + 1.8, P.pos.y, P.pos.z - 1.2);
    this.model.position.copy(this.pos);
  }
  update(dt, P, map) {
    this.t += dt;
    if (this.cd > 0) this.cd = Math.max(0, this.cd - dt);
    this.petK += ((this.petting ? 1 : 0) - this.petK) * Math.min(1, dt * 8);
    if (this.petK < 0.01) this.petK = 0;
    let move = 0;
    if (this.mounted) {
      this.petK = 0;
      this.pos.copy(P.pos);
      this.heading = P.heading;
      move = P.moveFrac;
      this.label.visible = false;
      if (P.buffs.burrow > 0) this.pos.y -= 0.5;
    } else {
      this.label.visible = true;
      let bx = P.pos.x - Math.sin(P.heading) * 2.4 + Math.cos(P.heading) * 1.3;
      let bz = P.pos.z - Math.cos(P.heading) * 2.4 - Math.sin(P.heading) * 1.3;
      const toP = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z);
      if (this.petting) { // come up to the player, nose first
        bx = P.pos.x - Math.sin(toP) * this.reach;
        bz = P.pos.z - Math.cos(toP) * this.reach;
      }
      const dx = bx - this.pos.x, dz = bz - this.pos.z, d = Math.hypot(dx, dz);
      if (d > 30) {
        this.pos.set(bx, P.pos.y, bz);
      } else if (d > (this.petting ? 0.08 : 0.7)) {
        const sp = Math.min(d * 2.5, 13);
        this.pos.x += (dx / d) * sp * dt;
        this.pos.z += (dz / d) * sp * dt;
        if (!this.petting) this.heading = lerpAngle(this.heading, Math.atan2(dx, dz), dt * 8);
        move = Math.min(1, sp / 4);
      }
      if (this.petting) this.heading = lerpAngle(this.heading, toP, dt * 8);
      let gy = groundY(map, this.def, this.pos.x, this.pos.z);
      if (gy < -100) gy = P.pos.y + (this.def.flyer ? 1.4 : 0);
      if (this.petting && this.def.flyer) gy -= 1.2; // flyers come down to be petted
      this.pos.y += (gy - this.pos.y) * Math.min(1, dt * 10);
      if (this.mount && isFinite(this.mount.stamina)) this.stamina = Math.min(this.mount.stamina, this.stamina + 6 * dt);
    }
    this.model.position.copy(this.pos);
    this.model.rotation.y = this.heading;
    animateCreature(this.model, this.t, move);
    animatePetted(this.model, this.t, this.petK);
  }
  dispose() {
    this.scene.remove(this.model);
    disposeObject(this.model);
  }
}
