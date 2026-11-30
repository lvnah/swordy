/** Effets : indicateurs au sol, impacts, projectiles, nombres de dégâts. */
import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { sphere, roundedBox, clay, mesh, PALETTE } from '../engine/clay.js';
import { gridToWorld } from '../engine/scene.js';

const GROUND = 0.06;

function flat(geo, color, opacity = 0.5) {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide,
  }));
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 2;
  return m;
}

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.items = [];
    this.projectiles = new Map();
  }

  add(obj, ttl, updater) {
    this.root.add(obj);
    this.items.push({ obj, ttl, life: 0, updater });
    return obj;
  }

  clear() {
    for (const it of this.items) this.root.remove(it.obj);
    this.items.length = 0;
    for (const p of this.projectiles.values()) this.root.remove(p.obj);
    this.projectiles.clear();
  }

  /* --------------------------------------------------------- attaques */
  swing(gx, gy, dir, range) {
    const geo = new THREE.CircleGeometry(range, 24, -0.75, 1.5);
    geo.userData.oneShot = true;
    const m = flat(geo, 0xffffff, 0.45);
    const { x, z } = gridToWorld(gx, gy);
    m.position.set(x, GROUND, z);
    m.rotation.z = -dir + Math.PI / 2;
    this.add(m, 0.26, (o, k) => { o.material.opacity = 0.45 * (1 - k); o.scale.setScalar(1 + k * 0.18); });
  }

  nova(gx, gy, radius, color = 0xffd27f) {
    const geo = new THREE.RingGeometry(radius * 0.25, radius, 32);
    geo.userData.oneShot = true;
    const m = flat(geo, color, 0.6);
    const { x, z } = gridToWorld(gx, gy);
    m.position.set(x, GROUND, z);
    this.add(m, 0.45, (o, k) => { o.material.opacity = 0.6 * (1 - k); o.scale.setScalar(0.5 + k * 0.6); });
  }

  zoneTelegraph(gx, gy, radius, delay) {
    const { x, z } = gridToWorld(gx, gy);
    const ring = new THREE.RingGeometry(radius * 0.96, radius, 36);
    ring.userData.oneShot = true;
    const outline = flat(ring, 0xff8a3d, 0.9);
    outline.position.set(x, GROUND, z);
    this.add(outline, delay, () => {});
    const fillGeo = new THREE.CircleGeometry(radius, 36);
    fillGeo.userData.oneShot = true;
    const fill = flat(fillGeo, 0xff8a3d, 0.25);
    fill.position.set(x, GROUND - 0.005, z);
    this.add(fill, delay, (o, k) => { o.scale.setScalar(Math.max(0.02, k)); });
  }

  boom(gx, gy, radius) {
    this.nova(gx, gy, radius, 0xffa64d);
    const { x, z } = gridToWorld(gx, gy);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const p = mesh(sphere(0.08, 8), clay(0xffb86b, { emissive: 0xff7a1a, emissiveIntensity: 1 }), { cast: false, receive: false });
      p.position.set(x, 0.3, z);
      this.add(p, 0.4, (o, k) => {
        o.position.set(x + Math.cos(a) * radius * k, 0.3 + Math.sin(k * Math.PI) * 0.6, z + Math.sin(a) * radius * k);
        o.scale.setScalar(1 - k);
      });
    }
  }

  trail(x1, y1, x2, y2, color = 0xffffff) {
    const a = gridToWorld(x1, y1), b = gridToWorld(x2, y2);
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 0.01;
    const geo = new THREE.PlaneGeometry(len, 0.7);
    geo.userData.oneShot = true;
    const m = flat(geo, color, 0.5);
    m.position.set((a.x + b.x) / 2, GROUND, (a.z + b.z) / 2);
    m.rotation.z = -Math.atan2(b.z - a.z, b.x - a.x);
    this.add(m, 0.3, (o, k) => { o.material.opacity = 0.5 * (1 - k); });
  }

  puff(gx, gy, color = 0xb8a6ff) {
    const { x, z } = gridToWorld(gx, gy);
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      const p = mesh(sphere(0.1, 8), clay(color, { emissive: color, emissiveIntensity: 0.8 }), { cast: false, receive: false });
      p.position.set(x, 0.4, z);
      this.add(p, 0.35, (o, k) => {
        o.position.set(x + Math.cos(a) * k * 0.7, 0.4 + k * 0.7, z + Math.sin(a) * k * 0.7);
        o.scale.setScalar(Math.max(0.01, 1 - k));
      });
    }
  }

  impact(gx, gy) {
    const { x, z } = gridToWorld(gx, gy);
    const p = mesh(sphere(0.16, 10), clay(0xffffff, { emissive: 0xffe6b0, emissiveIntensity: 1 }), { cast: false, receive: false });
    p.position.set(x, 0.5, z);
    this.add(p, 0.18, (o, k) => { o.scale.setScalar(1 + k * 1.5); o.material.opacity = 1 - k; });
  }

  levelUp(gx, gy) {
    const { x, z } = gridToWorld(gx, gy);
    const geo = new THREE.RingGeometry(0.3, 0.75, 32);
    geo.userData.oneShot = true;
    const m = flat(geo, PALETTE.gold, 0.9);
    m.position.set(x, GROUND, z);
    this.add(m, 0.9, (o, k) => { o.scale.setScalar(0.6 + k * 2.2); o.material.opacity = 0.9 * (1 - k); });
  }

  /* ------------------------------------------------------ projectiles */
  syncProjectiles(list) {
    const seen = new Set();
    for (const j of list) {
      seen.add(j.id);
      let p = this.projectiles.get(j.id);
      if (!p) {
        const obj = new THREE.Group();
        if (j.k === 'bow') {
          obj.add(mesh(roundedBox(0.05, 0.05, 0.42, 0.02), clay(0x8b6a4a), { cast: false, receive: false }));
          obj.add(mesh(roundedBox(0.1, 0.02, 0.12, 0.01), clay(0xf0ece2), { pos: [0, 0, -0.2], cast: false, receive: false }));
        } else if (j.h) {
          obj.add(mesh(sphere(0.14, 10), clay(0xff6b6b, { emissive: 0xd93b3b, emissiveIntensity: 1 }), { cast: false, receive: false }));
        } else {
          obj.add(mesh(sphere(0.14, 10), clay(0xb8a6ff, { emissive: 0x7f6bd8, emissiveIntensity: 1.2 }), { cast: false, receive: false }));
        }
        p = { obj };
        this.projectiles.set(j.id, p);
        this.root.add(obj);
      }
      const { x, z } = gridToWorld(j.x, j.y);
      p.obj.position.set(x, 0.62, z);
      p.obj.rotation.y = j.f;
    }
    for (const [id, p] of this.projectiles) {
      if (!seen.has(id)) { this.root.remove(p.obj); this.projectiles.delete(id); }
    }
  }

  /* -------------------------------------------------- nombres de dégâts */
  damageNumber(gx, gy, amount, foe) {
    const el = document.createElement('div');
    el.className = `dmg ${foe ? 'foe' : 'self'}`;
    el.textContent = foe ? `-${amount}` : `-${amount}`;
    const label = new CSS2DObject(el);
    const { x, z } = gridToWorld(gx, gy);
    const ox = (Math.random() - 0.5) * 0.5;
    label.position.set(x + ox, 1.1, z);
    this.add(label, 0.95, (o, k) => {
      o.position.y = 1.1 + k * 0.9;
      el.style.opacity = String(1 - k * k);
    });
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.life += dt;
      const k = Math.min(1, it.life / it.ttl);
      it.updater?.(it.obj, k);
      if (it.life >= it.ttl) {
        this.root.remove(it.obj);
        if (it.obj.element) it.obj.element.remove();
        this.items.splice(i, 1);
      }
    }
  }
}
