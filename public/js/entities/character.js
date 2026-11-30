/** Personnage chibi : tête sphérique sans visage, cape, jambes courtes, arme en main. */
import * as THREE from 'three';
import { roundedBox, sphere, clay, mesh, PALETTE } from '../engine/clay.js';
import { buildWeapon } from './weapons3d.js';

export function createCharacter({ capeColor = PALETTE.cloth, bodyColor = 0xffffff, weapon = 'sword' } = {}) {
  const group = new THREE.Group();
  const pivot = new THREE.Group();          // reçoit l'orientation
  group.add(pivot);

  const body = new THREE.Group();
  pivot.add(body);

  const torso = mesh(roundedBox(0.4, 0.38, 0.3, 0.12), clay(bodyColor), { pos: [0, 0.5, 0] });
  body.add(torso);
  const sash = mesh(roundedBox(0.42, 0.1, 0.32, 0.04), clay(capeColor), { pos: [0, 0.4, 0.01] });
  body.add(sash);

  const head = mesh(sphere(0.27, 22), clay(bodyColor, { roughness: 0.8 }), { pos: [0, 0.92, 0] });
  head.scale.set(1, 0.98, 0.96);
  body.add(head);

  // bras
  const armL = mesh(roundedBox(0.12, 0.3, 0.13, 0.05), clay(bodyColor), { pos: [-0.26, 0.52, 0] });
  const armR = new THREE.Group();
  armR.position.set(0.26, 0.64, 0);
  const armRMesh = mesh(roundedBox(0.12, 0.3, 0.13, 0.05), clay(bodyColor), { pos: [0, -0.14, 0] });
  armR.add(armRMesh);
  body.add(armL, armR);

  // jambes
  const legL = mesh(roundedBox(0.14, 0.24, 0.16, 0.06), clay(0x2f3444), { pos: [-0.1, 0.14, 0] });
  const legR = mesh(roundedBox(0.14, 0.24, 0.16, 0.06), clay(0x2f3444), { pos: [0.1, 0.14, 0] });
  body.add(legL, legR);

  // cape
  const capeGeo = new THREE.PlaneGeometry(0.52, 0.72, 3, 6);
  capeGeo.userData.oneShot = true;
  const cpos = capeGeo.attributes.position;
  for (let i = 0; i < cpos.count; i++) {
    const x = cpos.getX(i), y = cpos.getY(i);
    cpos.setZ(i, -Math.abs(x) * 0.35 - (0.36 - y) * 0.05);
  }
  capeGeo.computeVertexNormals();
  const cape = new THREE.Mesh(capeGeo, clay(capeColor, { roughness: 0.95, side: THREE.DoubleSide }));
  cape.castShadow = true;
  cape.position.set(0, 0.62, -0.18);
  body.add(cape);

  // arme
  const hand = new THREE.Group();
  hand.position.set(0, -0.26, 0.02);
  armR.add(hand);
  let weaponMesh = buildWeapon(weapon);
  hand.add(weaponMesh);
  let weaponId = weapon;

  const state = { anim: 'idle', animT: 0, t: Math.random() * 10, speed: 0, facing: 0 };

  function setWeapon(id) {
    if (id === weaponId) return;
    weaponId = id;
    hand.remove(weaponMesh);
    weaponMesh = buildWeapon(id);
    hand.add(weaponMesh);
  }

  function playAttack() { state.anim = 'attack'; state.animT = 0; }

  function update(dt, { speed = 0, facing = 0, anim = null } = {}) {
    state.t += dt;
    state.speed = speed;
    if (anim === 'attack' && state.anim !== 'attack') playAttack();
    pivot.rotation.y = facing;

    const moving = speed > 0.3;
    const walk = state.t * 9;
    if (moving) {
      const sw = Math.sin(walk) * 0.42 * Math.min(1, speed / 4);
      legL.rotation.x = sw;
      legR.rotation.x = -sw;
      legL.position.z = Math.sin(walk) * 0.07;
      legR.position.z = -Math.sin(walk) * 0.07;
      body.position.y = Math.abs(Math.sin(walk)) * 0.045;
      armL.rotation.x = -sw * 0.7;
      cape.rotation.x = -0.25 - Math.min(0.35, speed * 0.07) + Math.sin(state.t * 6) * 0.05;
    } else {
      legL.rotation.x *= 0.8; legR.rotation.x *= 0.8;
      legL.position.z *= 0.8; legR.position.z *= 0.8;
      body.position.y = Math.sin(state.t * 2.2) * 0.018;
      armL.rotation.x *= 0.85;
      cape.rotation.x = -0.1 + Math.sin(state.t * 1.6) * 0.05;
    }
    cape.rotation.z = Math.sin(state.t * 1.9) * 0.06;

    if (state.anim === 'attack') {
      state.animT += dt;
      const k = Math.min(1, state.animT / 0.34);
      const swing = Math.sin(k * Math.PI);
      armR.rotation.x = -2.2 * swing;
      armR.rotation.z = -0.5 * swing;
      body.rotation.y = 0.5 * swing;
      if (k >= 1) { state.anim = 'idle'; }
    } else {
      const restX = moving ? Math.sin(walk) * 0.45 : 0;
      armR.rotation.x += (restX - armR.rotation.x) * 0.25;
      armR.rotation.z *= 0.85;
      body.rotation.y *= 0.85;
    }
  }

  return { group, pivot, body, head, update, setWeapon, playAttack, get weapon() { return weaponId; } };
}
