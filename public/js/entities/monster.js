/** Monstres : Laineux (mêlée) et Piaf Vif (distance). */
import * as THREE from 'three';
import { roundedBox, sphere, cone, clay, mesh, PALETTE } from '../engine/clay.js';

function eyes(parent, y, z, spread = 0.11, r = 0.038) {
  const mat = clay(0x1d2230, { roughness: 0.6 });
  for (const sx of [-1, 1]) parent.add(mesh(sphere(r, 10), mat, { pos: [sx * spread, y, z], cast: false }));
}

function buildLaineux() {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);

  const wool = clay(0xf6f1e6, { roughness: 0.95 });
  const core = mesh(sphere(0.38, 18), wool, { pos: [0, 0.42, 0] });
  core.scale.set(1.15, 0.95, 1.05);
  body.add(core);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const puff = mesh(sphere(0.17, 10), wool, {
      pos: [Math.cos(a) * 0.33, 0.45 + Math.sin(i * 1.7) * 0.12, Math.sin(a) * 0.3], cast: true,
    });
    body.add(puff);
  }
  const face = mesh(sphere(0.21, 14), clay(0x4b4254), { pos: [0, 0.38, 0.33] });
  face.scale.set(1, 0.9, 0.8);
  body.add(face);
  eyes(body, 0.44, 0.48, 0.09, 0.042);
  for (const sx of [-1, 1]) {
    body.add(mesh(cone(0.07, 0.2, 8), clay(0xcfa65d), { pos: [sx * 0.2, 0.68, 0.22], rot: [-0.5, 0, sx * 0.5] }));
  }
  const legs = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = mesh(roundedBox(0.1, 0.18, 0.1, 0.04), clay(0x4b4254), { pos: [sx * 0.2, 0.09, sz * 0.18] });
    legs.push(leg); body.add(leg);
  }
  return { group: g, body, legs, bobScale: 1 };
}

function buildPiaf() {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);

  const feather = clay(0x66c6f2, { roughness: 0.9 });
  const core = mesh(sphere(0.3, 18), feather, { pos: [0, 0.48, 0] });
  core.scale.set(1, 1.05, 0.95);
  body.add(core);
  body.add(mesh(sphere(0.2, 14), feather, { pos: [0, 0.76, 0.04] }));
  eyes(body, 0.79, 0.19, 0.08, 0.035);
  body.add(mesh(cone(0.07, 0.18, 8), clay(0xffb43b), { pos: [0, 0.74, 0.23], rot: [Math.PI / 2, 0, 0] }));
  const wings = [];
  for (const sx of [-1, 1]) {
    const w = mesh(roundedBox(0.1, 0.26, 0.34, 0.06), clay(0x3fa9db), { pos: [sx * 0.3, 0.5, -0.02], rot: [0, 0, sx * 0.3] });
    wings.push(w); body.add(w);
  }
  const tail = mesh(roundedBox(0.22, 0.08, 0.3, 0.05), clay(0x3fa9db), { pos: [0, 0.4, -0.3], rot: [0.5, 0, 0] });
  body.add(tail);
  for (const sx of [-1, 1]) {
    body.add(mesh(roundedBox(0.06, 0.16, 0.06, 0.03), clay(0xffb43b), { pos: [sx * 0.1, 0.16, 0.02] }));
  }
  return { group: g, body, wings };
}

export function createMonster(kind) {
  const built = kind === 'piaf' ? buildPiaf() : buildLaineux();
  const t0 = Math.random() * 10;
  const state = { t: t0, hurt: 0, windup: 0 };

  function update(dt, { speed = 0, facing = 0, mode = 'idle' } = {}) {
    state.t += dt;
    built.group.rotation.y = facing;
    const moving = speed > 0.2;

    if (kind === 'piaf') {
      built.body.position.y = Math.sin(state.t * 5) * 0.07 + (moving ? 0.1 : 0.04);
      const flap = Math.sin(state.t * (moving ? 16 : 7));
      built.wings[0].rotation.z = 0.3 + flap * 0.5;
      built.wings[1].rotation.z = -0.3 - flap * 0.5;
    } else {
      const walk = state.t * 8;
      built.body.position.y = moving ? Math.abs(Math.sin(walk)) * 0.06 : Math.sin(state.t * 2) * 0.015;
      built.legs?.forEach((leg, i) => {
        leg.rotation.x = moving ? Math.sin(walk + i * 1.6) * 0.5 : leg.rotation.x * 0.8;
      });
    }

    if (state.windup > 0) {
      state.windup -= dt;
      const k = Math.max(0, state.windup);
      built.body.scale.setScalar(1 + Math.sin(k * 12) * 0.06);
    } else if (state.hurt > 0) {
      state.hurt -= dt;
      built.body.scale.setScalar(1 - state.hurt * 0.5);
    } else {
      built.body.scale.setScalar(1 + (mode === 'windup' ? 0.06 : 0));
    }
  }

  function flashHurt() { state.hurt = 0.18; }
  function windup(d = 0.4) { state.windup = d; }
  function playAttack() { state.windup = 0.14; }

  return { group: built.group, update, flashHurt, windup, playAttack, kind };
}
