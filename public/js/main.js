/** Point d'entrée : assemble scène, réseau, entités et boucle de jeu. */
import * as THREE from 'three';
import { createScene, gridToWorld } from './engine/scene.js';
import { clay, mesh, cylinder, sphere, PALETTE } from './engine/clay.js';
import { buildRoom, animateProps } from './world/roomBuilder.js';
import { createCharacter } from './entities/character.js';
import { createMonster } from './entities/monster.js';
import { buildWeapon } from './entities/weapons3d.js';
import { Effects } from './game/effects.js';
import { createNameplate } from './game/nameplate.js';
import { createInput } from './game/input.js';
import { createNet } from './game/net.js';
import { createHud } from './game/hud.js';
import { findPath } from './game/pathfind.js';
import {
  getRoom, resolveCollision, tileElevation, tileAt, isWalkable,
  TILES_W, TILES_H,
} from '/shared/world.js';
import { WEAPONS, PLAYER_SPEED, PLAYER_RADIUS, weaponOf } from '/shared/rules.js';

const canvas = document.querySelector('#view');
const labelLayer = document.querySelector('#labels');
const { renderer, labels, scene, camera, keyLight } = createScene(canvas, labelLayer);
const input = createInput(canvas, camera);
const effects = new Effects(scene);
const hud = createHud(document.querySelector('#hud'));

const clock = new THREE.Clock();
const nowSec = () => performance.now() / 1000;

/* ------------------------------------------------------------- état local */
const me = {
  id: null, name: '', room: null, x: 8.5, y: 8.5, facing: 0,
  hp: 100, maxHp: 100, level: 1, xp: 0, gold: 0,
  weapons: ['sword'], weapon: 'sword', dead: false,
  path: null, snap: null, speed: 0,
};
const cooldowns = {};                               // `${weapon}:${i}` → fin (s)
const remotes = new Map();
const monsters = new Map();
const lootEntities = new Map();

let roomGroup = null;
let roomAnimated = [];
let avatar = null;
let avatarPlate = null;
let previewSkill = -1;

/* ----------------------------------------------------------------- salle */
function loadRoom(key) {
  if (roomGroup) { scene.remove(roomGroup); roomGroup = null; }
  effects.clear();
  for (const r of remotes.values()) { scene.remove(r.char.group); r.plate.dispose(); }
  remotes.clear();
  for (const m of monsters.values()) { scene.remove(m.mon.group); m.plate.dispose(); }
  monsters.clear();
  for (const l of lootEntities.values()) scene.remove(l.obj);
  lootEntities.clear();

  const def = getRoom(key);
  if (!def) return;
  const built = buildRoom(def);
  roomGroup = built.group;
  roomAnimated = built.animated;
  scene.add(roomGroup);
  keyLight.target.position.set(0, 0, 0);
  hud.setRoom(key, def.name);
  me.room = key;
  me.path = null;
  document.body.dataset.biome = def.biome;
}

/* --------------------------------------------------------------- avatar */
function ensureAvatar() {
  if (avatar) return;
  avatar = createCharacter({ weapon: me.weapon, capeColor: 0x3b6bf0 });
  scene.add(avatar.group);
  avatarPlate = createNameplate({ name: me.name, level: me.level });
  avatar.group.add(avatarPlate.object);
  avatarPlate.setHp(me.hp, me.maxHp);
}

/* ---------------------------------------------------------------- réseau */
const net = createNet({
  init(msg) {
    Object.assign(me, msg.you);
    me.dead = false;
    ensureAvatar();
    avatar.setWeapon(me.weapon);
    avatarPlate.setName(me.name, me.level);
    loadRoom(me.room);
    hud.setVitals(me);
    hud.setWeapon(me.weapon, me.weapons);
    hud.setCooldownTotals(me.weapon);
    hud.toast(`Bienvenue, ${me.name} !`);
  },

  room(msg) {
    me.x = msg.x; me.y = msg.y;
    loadRoom(msg.key);
    hud.toast(`${getRoom(msg.key).name}`);
  },

  state(msg) {
    syncPlayers(msg.players);
    syncMonsters(msg.monsters);
    effects.syncProjectiles(msg.proj);
    syncLoot(msg.loot);
    hud.setPlayerCount(msg.players.length);
  },

  events(msg) { for (const e of msg.list) handleEvent(e); },

  snap(msg) { me.snap = { x: msg.x, y: msg.y, t: nowSec(), dur: msg.dur || 0.15, fx: me.x, fy: me.y }; me.path = null; },

  xp(msg) { me.xp += msg.amount; hud.setVitals(me); },

  level(msg) {
    me.level = msg.level; me.maxHp = msg.maxHp; me.hp = msg.maxHp; me.xp = msg.xp ?? 0;
    avatarPlate?.setName(me.name, me.level);
    hud.setVitals(me);
    hud.toast(`Niveau ${msg.level} !`, 'good');
  },

  loot(msg) {
    if (msg.kind === 'gold') { me.gold = msg.gold; hud.toast(`+${msg.amount} pièces`, 'good'); }
    else {
      me.weapons = msg.weapons;
      hud.setWeapon(me.weapon, me.weapons);
      hud.toast(`Arme trouvée : ${WEAPONS[msg.weapon].name} !`, 'good');
    }
    hud.setVitals(me);
  },

  blocked(msg) {
    hud.toast(`${msg.name} — niveau ${msg.minLevel} requis`, 'warn');
  },

  dead() {
    me.dead = true;
    document.querySelector('#death').classList.add('show');
  },

  respawn(msg) {
    me.dead = false; me.hp = msg.hp;
    document.querySelector('#death').classList.remove('show');
    hud.setVitals(me);
  },

  onStatus: (s) => {
    hud.setStatus(s);
    if (s === 'online' && me.name) net.send({ t: 'hello', name: me.name });
  },
});

function handleEvent(e) {
  switch (e.t) {
    case 'fx': return handleFx(e);
    case 'dmg': {
      effects.damageNumber(e.x, e.y, e.amount, e.foe);
      if (e.foe) monsters.get(e.target)?.mon.flashHurt();
      if (e.target === me.id) { me.hp = Math.max(0, me.hp - e.amount); hud.setVitals(me); flashScreen(); }
      return;
    }
    case 'die': {
      effects.puff(e.x, e.y, e.kind === 'player' ? 0xff6b6b : 0xffffff);
      return;
    }
    case 'spawn': return effects.puff(e.x, e.y, 0xaad6ff);
  }
}

function handleFx(e) {
  switch (e.kind) {
    case 'swing': {
      effects.swing(e.x, e.y, e.dir, e.range);
      (e.by === me.id ? avatar : remotes.get(e.by)?.char)?.playAttack();
      break;
    }
    case 'nova':
      effects.nova(e.x, e.y, e.radius, e.weapon === 'staff' ? 0xb8a6ff : 0xffd27f);
      (e.by === me.id ? avatar : remotes.get(e.by)?.char)?.playAttack();
      break;
    case 'zone': effects.zoneTelegraph(e.x, e.y, e.radius, e.delay); break;
    case 'zoneBoom': effects.boom(e.x, e.y, e.radius); break;
    case 'dash':
      effects.trail(e.x, e.y, e.tx, e.ty, 0xffffff);
      (e.by === me.id ? avatar : remotes.get(e.by)?.char)?.playAttack();
      break;
    case 'blink': effects.puff(e.x, e.y); effects.puff(e.tx, e.ty); break;
    case 'impact': effects.impact(e.x, e.y); break;
    case 'levelup': effects.levelUp(e.x, e.y); break;
    case 'mobWindup': {
      const m = monsters.get(e.by);
      m?.mon.windup(e.windup);
      effects.swing(e.x, e.y, e.dir, 1.4);
      break;
    }
    case 'mobSwing': monsters.get(e.by)?.mon.playAttack?.(); break;
  }
}

function flashScreen() {
  const el = document.querySelector('#hurt');
  el.classList.remove('on');
  void el.offsetWidth;
  el.classList.add('on');
}

/* ------------------------------------------------------- synchronisation */
function syncPlayers(list) {
  const seen = new Set();
  for (const p of list) {
    if (p.id === me.id) {
      // le serveur fait autorité sur la vie et le niveau
      if (Math.abs(p.hp - me.hp) > 1.5) { me.hp = p.hp; hud.setVitals(me); }
      avatarPlate?.setHp(me.hp, me.maxHp);
      continue;
    }
    seen.add(p.id);
    let r = remotes.get(p.id);
    if (!r) {
      const char = createCharacter({ weapon: p.w, capeColor: pickColor(p.id) });
      scene.add(char.group);
      const plate = createNameplate({ name: p.n, level: p.lv });
      char.group.add(plate.object);
      r = { char, plate, cur: { x: p.x, y: p.y, f: p.f }, target: { x: p.x, y: p.y, f: p.f }, speed: 0 };
      remotes.set(p.id, r);
    }
    r.target.x = p.x; r.target.y = p.y; r.target.f = p.f;
    r.anim = p.a;
    r.char.setWeapon(p.w);
    r.plate.setHp(p.hp, p.mh);
    r.char.group.visible = !p.d;
  }
  for (const [id, r] of remotes) {
    if (seen.has(id)) continue;
    scene.remove(r.char.group); r.plate.dispose(); remotes.delete(id);
  }
}

function syncMonsters(list) {
  const seen = new Set();
  for (const m of list) {
    seen.add(m.id);
    let e = monsters.get(m.id);
    if (!e) {
      const mon = createMonster(m.k);
      scene.add(mon.group);
      const plate = createNameplate({ name: m.k === 'piaf' ? 'Piaf Vif' : 'Laineux', foe: true, height: 1.25 });
      mon.group.add(plate.object);
      e = { mon, plate, cur: { x: m.x, y: m.y, f: m.f }, target: { x: m.x, y: m.y, f: m.f }, speed: 0 };
      monsters.set(m.id, e);
    }
    e.target.x = m.x; e.target.y = m.y; e.target.f = m.f;
    e.mode = m.s;
    e.plate.setHp(m.hp, m.mh);
  }
  for (const [id, e] of monsters) {
    if (seen.has(id)) continue;
    scene.remove(e.mon.group); e.plate.dispose(); monsters.delete(id);
  }
}

function syncLoot(list) {
  const seen = new Set();
  for (const l of list) {
    seen.add(l.id);
    if (lootEntities.has(l.id)) continue;
    const obj = new THREE.Group();
    if (l.kind === 'gold') {
      for (let i = 0; i < 3; i++) {
        obj.add(mesh(cylinder(0.14, 0.14, 0.05, 14), clay(PALETTE.gold, { emissive: 0xa86a00, emissiveIntensity: 0.4, metalness: 0.2, roughness: 0.4 }),
          { pos: [(i - 1) * 0.1, 0.03 + i * 0.05, (i % 2) * 0.08] }));
      }
    } else {
      const w = buildWeapon(l.w);
      w.scale.setScalar(0.8);
      w.rotation.z = 0.5;
      obj.add(w);
      obj.add(mesh(sphere(0.3, 12), clay(0xffe9a8, { emissive: 0xffc24b, emissiveIntensity: 0.6, transparent: true, opacity: 0.25 }), { cast: false, receive: false, pos: [0, 0.3, 0] }));
    }
    const { x, z } = gridToWorld(l.x, l.y);
    obj.position.set(x, 0.1, z);
    obj.userData.base = 0.1 + (l.kind === 'weapon' ? 0.4 : 0);
    scene.add(obj);
    lootEntities.set(l.id, { obj, kind: l.kind, gx: l.x, gy: l.y });
  }
  for (const [id, l] of lootEntities) {
    if (seen.has(id)) continue;
    effects.puff(l.gx, l.gy, l.kind === 'gold' ? 0xffc24b : 0xb8a6ff);
    scene.remove(l.obj); lootEntities.delete(id);
  }
}

function pickColor(id) {
  const colors = [0x3b6bf0, 0xe0603f, 0x4cc38a, 0xd9a13b, 0x9b5de5, 0x2ec4d3];
  let h = 0;
  for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) | 0;
  return colors[Math.abs(h) % colors.length];
}

/* ----------------------------------------------------------- sorts & HUD */
function cdKey(i) { return `${me.weapon}:${i}`; }

function cast(index) {
  if (me.dead) return;
  const skill = weaponOf(me.weapon).skills[index];
  if (!skill) return;
  if ((cooldowns[cdKey(index)] || 0) > nowSec()) { hud.toast('Sort en recharge', 'warn'); return; }
  cooldowns[cdKey(index)] = nowSec() + skill.cd;
  const aim = input.state.cursor;
  me.facing = Math.atan2(aim.x - me.x, aim.y - me.y);
  avatar?.playAttack();
  net.send({ t: 'cast', skill: index, ax: aim.x, ay: aim.y });
}

function cycleWeapon() {
  if (me.weapons.length < 2) return;
  const i = me.weapons.indexOf(me.weapon);
  equip(me.weapons[(i + 1) % me.weapons.length]);
}

function equip(id) {
  if (!me.weapons.includes(id) || id === me.weapon) return;
  me.weapon = id;
  avatar?.setWeapon(id);
  net.send({ t: 'equip', weapon: id });
  hud.setWeapon(id, me.weapons);
  hud.setCooldownTotals(id);
}

document.querySelector('#hud').addEventListener('click', (e) => {
  const chip = e.target.closest('.weapon-chip');
  if (chip) return equip(chip.dataset.weapon);
  const skill = e.target.closest('.skill');
  if (skill) cast(Number(skill.dataset.index));
});
document.querySelector('#hud').addEventListener('pointerover', (e) => {
  const skill = e.target.closest('.skill');
  previewSkill = skill ? Number(skill.dataset.index) : -1;
});
document.querySelector('#hud').addEventListener('pointerout', () => { previewSkill = -1; });

/* --------------------------------------------------- indicateur de visée */
const cursorRing = new THREE.Mesh(
  new THREE.RingGeometry(0.34, 0.44, 24),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthWrite: false }),
);
cursorRing.rotation.x = -Math.PI / 2;
cursorRing.renderOrder = 3;
scene.add(cursorRing);

const previewGroup = new THREE.Group();
scene.add(previewGroup);
let previewMesh = null;

function updatePreview(cursor) {
  if (previewMesh) { previewGroup.remove(previewMesh); previewMesh.geometry.dispose(); previewMesh = null; }
  if (previewSkill < 0) return;
  const skill = weaponOf(me.weapon).skills[previewSkill];
  if (!skill) return;
  const mat = new THREE.MeshBasicMaterial({ color: 0x4f8cff, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false });
  let geo = null;
  const here = gridToWorld(me.x, me.y);
  const dir = Math.atan2(cursor.x - me.x, cursor.y - me.y);
  if (skill.kind === 'cone') {
    geo = new THREE.CircleGeometry(skill.range, 24, -skill.angle / 2, skill.angle);
  } else if (skill.kind === 'nova') {
    geo = new THREE.CircleGeometry(skill.radius, 32);
  } else if (skill.kind === 'zone') {
    geo = new THREE.CircleGeometry(skill.radius, 32);
  } else {
    geo = new THREE.PlaneGeometry(skill.range ?? 5, skill.width ?? 0.8);
  }
  previewMesh = new THREE.Mesh(geo, mat);
  previewMesh.rotation.x = -Math.PI / 2;
  previewMesh.renderOrder = 2;
  if (skill.kind === 'zone') {
    const d = Math.min(Math.hypot(cursor.x - me.x, cursor.y - me.y), skill.range);
    const p = gridToWorld(me.x + Math.sin(dir) * d, me.y + Math.cos(dir) * d);
    previewMesh.position.set(p.x, 0.07, p.z);
  } else if (skill.kind === 'cone') {
    previewMesh.position.set(here.x, 0.07, here.z);
    previewMesh.rotation.z = -dir + Math.PI / 2;
  } else if (skill.kind === 'nova') {
    previewMesh.position.set(here.x, 0.07, here.z);
  } else {
    const range = skill.range ?? 5;
    const p = gridToWorld(me.x + Math.sin(dir) * range / 2, me.y + Math.cos(dir) * range / 2);
    previewMesh.position.set(p.x, 0.07, p.z);
    previewMesh.rotation.z = -Math.atan2(Math.cos(dir), Math.sin(dir));
  }
  previewGroup.add(previewMesh);
}

/* -------------------------------------------------- déplacement du joueur */
let sendAccum = 0;

function updateLocalPlayer(dt, frame) {
  const def = getRoom(me.room);
  if (!def || me.dead) { me.speed = 0; return; }

  // téléportation douce (dash / clignement)
  if (me.snap) {
    const k = Math.min(1, (nowSec() - me.snap.t) / me.snap.dur);
    const e = 1 - Math.pow(1 - k, 3);
    me.x = me.snap.fx + (me.snap.x - me.snap.fx) * e;
    me.y = me.snap.fy + (me.snap.y - me.snap.fy) * e;
    if (k >= 1) me.snap = null;
    me.speed = PLAYER_SPEED;
    return;
  }

  let dx = frame.move.x, dy = frame.move.y;
  if (dx || dy) me.path = null;

  if (!dx && !dy && me.path?.length) {
    const wp = me.path[0];
    const vx = wp.x - me.x, vy = wp.y - me.y;
    const d = Math.hypot(vx, vy);
    if (d < 0.18) { me.path.shift(); if (!me.path.length) me.path = null; }
    else { dx = vx / d; dy = vy / d; }
  }

  const len = Math.hypot(dx, dy);
  if (len > 0.01) {
    const step = PLAYER_SPEED * dt;
    const nx = me.x + (dx / len) * step;
    const ny = me.y + (dy / len) * step;
    const fixed = resolveCollision(def, Math.max(0.2, Math.min(TILES_W - 0.2, nx)), Math.max(0.2, Math.min(TILES_H - 0.2, ny)), PLAYER_RADIUS);
    const moved = Math.hypot(fixed.x - me.x, fixed.y - me.y);
    me.x = fixed.x; me.y = fixed.y;
    me.speed = moved / dt;
    me.facing = Math.atan2(dx, dy);
  } else {
    me.speed = 0;
  }
}

/* ------------------------------------------------------------- placement */
function placeEntity(group, gx, gy, floorOffset = 0) {
  const { x, z } = gridToWorld(gx, gy);
  const e = tileElevation(tileAt(getRoom(me.room), Math.floor(gx), Math.floor(gy)));
  group.position.set(x, e + floorOffset, z);
}

/* ----------------------------------------------------------- boucle de jeu */
let lastSent = { x: 0, y: 0, f: 0 };

function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, clock.getDelta());   // borne anti-tunneling (0.42 tuile max par image)
  const t = nowSec();
  const frame = input.poll();

  for (const ev of frame.events) {
    if (ev.type === 'cast') cast(ev.skill);
    else if (ev.type === 'cycleWeapon') cycleWeapon();
    else if (ev.type === 'moveTo') {
      const def = getRoom(me.room);
      if (def && isWalkable(def, Math.floor(ev.x), Math.floor(ev.y))) {
        me.path = findPath(def, me.x, me.y, ev.x, ev.y);
      }
    }
  }
  // maintien du clic : on recalcule la cible
  if (frame.pointerDown && !frame.move.x && !frame.move.y) {
    const def = getRoom(me.room);
    const c = frame.cursor;
    if (def && isWalkable(def, Math.floor(c.x), Math.floor(c.y))) {
      const d = Math.hypot(c.x - me.x, c.y - me.y);
      if (d > 0.6) me.path = findPath(def, me.x, me.y, c.x, c.y);
    }
  }

  updateLocalPlayer(dt, frame);

  if (avatar) {
    placeEntity(avatar.group, me.x, me.y);
    avatar.update(dt, { speed: me.speed, facing: me.facing });
    avatar.group.visible = !me.dead;
    avatarPlate.setHp(me.hp, me.maxHp);
  }

  // interpolation des autres joueurs
  const k = 1 - Math.exp(-dt * 13);
  for (const r of remotes.values()) {
    const px = r.cur.x, py = r.cur.y;
    r.cur.x += (r.target.x - r.cur.x) * k;
    r.cur.y += (r.target.y - r.cur.y) * k;
    r.cur.f = lerpAngle(r.cur.f, r.target.f, k);
    r.speed = Math.hypot(r.cur.x - px, r.cur.y - py) / dt;
    placeEntity(r.char.group, r.cur.x, r.cur.y);
    r.char.update(dt, { speed: r.speed, facing: r.cur.f, anim: r.anim === 'attack' ? 'attack' : null });
  }

  for (const m of monsters.values()) {
    const px = m.cur.x, py = m.cur.y;
    m.cur.x += (m.target.x - m.cur.x) * k;
    m.cur.y += (m.target.y - m.cur.y) * k;
    m.cur.f = lerpAngle(m.cur.f, m.target.f, k);
    m.speed = Math.hypot(m.cur.x - px, m.cur.y - py) / dt;
    placeEntity(m.mon.group, m.cur.x, m.cur.y);
    m.mon.update(dt, { speed: m.speed, facing: m.cur.f, mode: m.mode });
  }

  for (const l of lootEntities.values()) {
    l.obj.rotation.y += dt * 1.6;
    l.obj.position.y = l.obj.userData.base + Math.sin(t * 2.5 + l.obj.id) * 0.06;
  }

  // curseur + aperçu de sort
  const cur = frame.cursor;
  const cw = gridToWorld(cur.x, cur.y);
  cursorRing.position.set(cw.x, 0.08, cw.z);
  const def = getRoom(me.room);
  const walkable = def && isWalkable(def, Math.floor(cur.x), Math.floor(cur.y));
  cursorRing.material.color.setHex(walkable ? 0xffffff : 0xff7a7a);
  updatePreview(cur);

  animateProps(roomAnimated, t);
  effects.update(dt);

  // envoi réseau ~15 Hz
  sendAccum += dt;
  if (sendAccum > 1 / 15 && me.id) {
    sendAccum = 0;
    if (Math.abs(me.x - lastSent.x) > 0.004 || Math.abs(me.y - lastSent.y) > 0.004 || Math.abs(me.facing - lastSent.f) > 0.05) {
      lastSent = { x: me.x, y: me.y, f: me.facing };
      net.send({ t: 'move', x: me.x, y: me.y, f: me.facing, a: me.speed > 0.3 ? 'run' : 'idle' });
    }
  }

  hud.setCooldowns([0, 1, 2].map((i) => cooldowns[cdKey(i)] || 0), t);

  renderer.render(scene, camera);
  labels.render(scene, camera);
}

function lerpAngle(a, b, k) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

/* ------------------------------------------------------------ écran titre */
const startScreen = document.querySelector('#start');
const nameInput = document.querySelector('#name-input');
nameInput.value = localStorage.getItem('swordy.name') || '';

document.querySelector('#start-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = nameInput.value.trim() || `Aventurier${Math.floor(Math.random() * 900 + 100)}`;
  localStorage.setItem('swordy.name', name);
  me.name = name;
  net.send({ t: 'hello', name });
  startScreen.classList.add('hidden');
  nameInput.blur();            // sinon le champ garde le focus et avale les touches
  canvas.focus();
});

// Sonde d'inspection (console du navigateur).
window.__swordy = me;
window.__debug = {
  get monsters() { return [...monsters.values()].map((m) => ({ x: +m.cur.x.toFixed(2), y: +m.cur.y.toFixed(2), mode: m.mode })); },
  get players() { return remotes.size + 1; },
  get cooldowns() { return cooldowns; },
};

loadRoom('0,0');
loop();
