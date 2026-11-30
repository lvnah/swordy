/** Simulation autoritative : monstres, projectiles, dégâts, loot, progression. */
import {
  ROOMS, SPAWN_ROOM, SPAWN_POS, TILES_W, TILES_H,
  getRoom, isWalkable, resolveCollision, checkGate,
} from '../shared/world.js';
import {
  TICK_MS, PLAYER_SPEED, PLAYER_RADIUS, MAX_SPEED_FACTOR,
  WEAPONS, MONSTERS, STARTING_WEAPONS, weaponOf, skillOf,
  xpToNext, statsForLevel, roomTier, monsterScaling, PICKUP_RADIUS,
} from '../shared/rules.js';
import * as store from './store.js';

let nextId = 1;
const uid = (p) => `${p}${nextId++}`;
const now = () => Date.now() / 1000;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Game {
  constructor() {
    this.players = new Map();
    this.rooms = new Map();
    for (const key of Object.keys(ROOMS)) this.rooms.set(key, this.makeRoom(key));
    this.last = now();
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  makeRoom(key) {
    const def = ROOMS[key];
    const state = { key, def, monsters: new Map(), projectiles: new Map(), loot: new Map(), events: [] };
    for (const spawn of def.spawns || []) this.spawnMonster(state, spawn);
    return state;
  }

  spawnMonster(room, spawn) {
    const def = MONSTERS[spawn.type];
    if (!def) return;
    const scale = monsterScaling(roomTier(room.key));
    const maxHp = Math.round(def.hp * scale.hp);
    const m = {
      id: uid('m'), kind: def.id, home: { x: spawn.x, y: spawn.y },
      x: spawn.x, y: spawn.y, facing: 0,
      hp: maxHp, maxHp, state: 'idle', target: null,
      nextAttack: 0, windupUntil: 0, dead: false, respawnAt: 0,
      scale, spawn, hitBy: new Map(),
    };
    room.monsters.set(m.id, m);
  }

  /* ------------------------------------------------------------- joueurs */
  addPlayer(socket, name) {
    const clean = String(name || '').trim().slice(0, 16) || `Aventurier${Math.floor(rand(10, 99))}`;
    const saved = store.load(clean);
    const level = saved?.level || 1;
    const stats = statsForLevel(level);
    const p = {
      id: uid('p'), socket, name: clean,
      room: saved?.room && ROOMS[saved.room] ? saved.room : SPAWN_ROOM,
      x: SPAWN_POS.x, y: SPAWN_POS.y, facing: 0, vx: 0, vy: 0,
      level, xp: saved?.xp || 0, gold: saved?.gold || 0,
      weapons: saved?.weapons?.length ? saved.weapons : [...STARTING_WEAPONS],
      weapon: saved?.weapon || STARTING_WEAPONS[0],
      hp: stats.maxHp, maxHp: stats.maxHp, power: stats.power,
      cooldowns: {}, dead: false, respawnAt: 0, anim: 'idle', animUntil: 0,
      lastPos: now(), alive: true,
    };
    if (saved?.x != null && getRoom(p.room)) { p.x = saved.x; p.y = saved.y; }
    this.players.set(p.id, p);
    return p;
  }

  removePlayer(id) {
    const p = this.players.get(id);
    if (!p) return;
    this.persist(p);
    this.players.delete(id);
  }

  persist(p) {
    store.save(p.name, {
      level: p.level, xp: p.xp, gold: p.gold, weapons: p.weapons,
      weapon: p.weapon, room: p.room, x: p.x, y: p.y,
    });
  }

  playersIn(key) {
    const out = [];
    for (const p of this.players.values()) if (p.room === key) out.push(p);
    return out;
  }

  /* --------------------------------------------------------- entrées client */
  onMove(p, msg) {
    if (p.dead) return;
    const t = now();
    const dt = clamp(t - p.lastPos, 0.001, 0.2);
    p.lastPos = t;
    const maxStep = PLAYER_SPEED * MAX_SPEED_FACTOR * dt + 0.25;
    let nx = Number(msg.x), ny = Number(msg.y);
    if (!Number.isFinite(nx) || !Number.isFinite(ny)) return;
    let dx = nx - p.x, dy = ny - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxStep) {               // anti-triche : vitesse bornée
      nx = p.x + (dx / dist) * maxStep;
      ny = p.y + (dy / dist) * maxStep;
      dx = nx - p.x; dy = ny - p.y;
    }
    const room = getRoom(p.room);
    // ...et trajet refusé s'il traverse un obstacle (pas de passe-muraille)
    const reach = this.sweep(p.room, p.x, p.y, dx / (Math.hypot(dx, dy) || 1), dy / (Math.hypot(dx, dy) || 1),
      Math.hypot(dx, dy), PLAYER_RADIUS);
    const fixed = resolveCollision(room, clamp(reach.x, 0.2, TILES_W - 0.2), clamp(reach.y, 0.2, TILES_H - 0.2), PLAYER_RADIUS);
    p.x = fixed.x; p.y = fixed.y;
    if (Number.isFinite(msg.f)) p.facing = msg.f;
    p.anim = msg.a === 'run' ? 'run' : (p.animUntil > t ? p.anim : 'idle');

    const gate = checkGate(p.room, p.x, p.y);
    if (!gate) return;

    const dest = getRoom(gate.to);
    if (dest?.minLevel && p.level < dest.minLevel) {
      // on repousse le joueur devant le passage et on le prévient (au plus une fois / 2 s)
      const nudge = this.gateNudge(gate);
      const back = resolveCollision(room, p.x + nudge.x, p.y + nudge.y, PLAYER_RADIUS);
      p.x = back.x; p.y = back.y; p.lastPos = t;
      this.send(p, { t: 'snap', x: p.x, y: p.y, dur: 0.12 });
      if ((p.nextGateWarn || 0) <= t) {
        p.nextGateWarn = t + 2;
        this.send(p, { t: 'blocked', room: gate.to, name: dest.name, minLevel: dest.minLevel });
      }
      return;
    }
    this.movePlayerToRoom(p, gate.to, gate.x, gate.y);
  }

  /** Décalage appliqué pour écarter un joueur refusé à l'entrée d'un passage. */
  gateNudge(gate) {
    if (gate.x === 1.0) return { x: -0.9, y: 0 };            // on venait de l'est
    if (gate.x === TILES_W - 1.0) return { x: 0.9, y: 0 };   // on venait de l'ouest
    if (gate.y === 1.0) return { x: 0, y: -0.9 };
    return { x: 0, y: 0.9 };
  }

  movePlayerToRoom(p, key, x, y) {
    if (!getRoom(key)) return;
    const from = p.room;
    p.room = key;
    p.x = clamp(x, 0.6, TILES_W - 0.6);
    p.y = clamp(y, 0.6, TILES_H - 0.6);
    const fixed = resolveCollision(getRoom(key), p.x, p.y, PLAYER_RADIUS);
    p.x = fixed.x; p.y = fixed.y;
    this.send(p, { t: 'room', key, x: p.x, y: p.y, from });
    this.persist(p);
  }

  onEquip(p, msg) {
    if (p.weapons.includes(msg.weapon)) { p.weapon = msg.weapon; this.persist(p); }
  }

  onCast(p, msg) {
    if (p.dead) return;
    const t = now();
    const index = clamp(msg.skill | 0, 0, 2);
    const weapon = weaponOf(p.weapon);
    const skill = skillOf(p.weapon, index);
    const cdKey = `${weapon.id}:${index}`;
    if ((p.cooldowns[cdKey] || 0) > t) return;
    p.cooldowns[cdKey] = t + skill.cd;

    const room = this.rooms.get(p.room);
    if (!room) return;

    let ax = Number(msg.ax), ay = Number(msg.ay);
    if (!Number.isFinite(ax) || !Number.isFinite(ay)) { ax = p.x + 1; ay = p.y; }
    let dx = ax - p.x, dy = ay - p.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len; dy /= len;
    p.facing = Math.atan2(dx, dy);
    p.anim = 'attack'; p.animUntil = t + 0.35;

    const dmg = Math.round(skill.dmg * p.power * weapon.dmgMul);

    switch (skill.kind) {
      case 'cone': {
        const hits = this.hitCone(room, p, dx, dy, skill.range, skill.angle, dmg);
        room.events.push({ t: 'fx', kind: 'swing', by: p.id, x: p.x, y: p.y, dir: p.facing, range: skill.range, hits: hits.length });
        break;
      }
      case 'nova': {
        const hits = this.hitCircle(room, p, p.x, p.y, skill.radius, dmg);
        room.events.push({ t: 'fx', kind: 'nova', by: p.id, x: p.x, y: p.y, radius: skill.radius, weapon: weapon.id, hits: hits.length });
        break;
      }
      case 'projectile':
        this.spawnProjectile(room, p, dx, dy, skill, dmg, weapon.id);
        break;
      case 'volley': {
        const half = (skill.count - 1) / 2;
        for (let i = 0; i < skill.count; i++) {
          const a = (i - half) * skill.spread;
          const cos = Math.cos(a), sin = Math.sin(a);
          this.spawnProjectile(room, p, dx * cos - dy * sin, dx * sin + dy * cos, skill, dmg, weapon.id);
        }
        break;
      }
      case 'zone': {
        const d = Math.min(len, skill.range);
        const zx = p.x + dx * d, zy = p.y + dy * d;
        room.events.push({ t: 'fx', kind: 'zone', by: p.id, x: zx, y: zy, radius: skill.radius, delay: skill.delay, weapon: weapon.id });
        setTimeout(() => {
          if (!this.rooms.has(room.key)) return;
          const hits = this.hitCircle(room, p, zx, zy, skill.radius, dmg);
          room.events.push({ t: 'fx', kind: 'zoneBoom', x: zx, y: zy, radius: skill.radius, hits: hits.length });
        }, skill.delay * 1000);
        break;
      }
      case 'dash': {
        const end = this.sweep(p.room, p.x, p.y, dx, dy, skill.range, PLAYER_RADIUS);
        const hits = this.hitSegment(room, p, p.x, p.y, end.x, end.y, skill.width, dmg);
        room.events.push({ t: 'fx', kind: 'dash', by: p.id, x: p.x, y: p.y, tx: end.x, ty: end.y, hits: hits.length });
        p.x = end.x; p.y = end.y; p.lastPos = now();
        this.send(p, { t: 'snap', x: p.x, y: p.y, dur: 0.18 });
        break;
      }
      case 'blink': {
        const d = Math.min(len, skill.range);
        const end = this.sweep(p.room, p.x, p.y, dx, dy, d, PLAYER_RADIUS);
        room.events.push({ t: 'fx', kind: 'blink', by: p.id, x: p.x, y: p.y, tx: end.x, ty: end.y });
        p.x = end.x; p.y = end.y; p.lastPos = now();
        this.send(p, { t: 'snap', x: p.x, y: p.y, dur: 0.08 });
        break;
      }
    }
  }

  /** Avance pas à pas jusqu'au mur le plus proche. */
  sweep(roomKey, x, y, dx, dy, dist, radius) {
    const room = getRoom(roomKey);
    const steps = Math.max(1, Math.ceil(dist / 0.2));
    let cx = x, cy = y;
    for (let i = 0; i < steps; i++) {
      const nx = cx + dx * (dist / steps), ny = cy + dy * (dist / steps);
      if (!isWalkable(room, Math.floor(nx), Math.floor(ny))) break;
      cx = nx; cy = ny;
    }
    const fixed = resolveCollision(room, clamp(cx, 0.4, TILES_W - 0.4), clamp(cy, 0.4, TILES_H - 0.4), radius);
    return fixed;
  }

  /* ---------------------------------------------------------- résolutions */
  hitCone(room, p, dx, dy, range, angle, dmg) {
    const hits = [];
    for (const m of room.monsters.values()) {
      if (m.dead) continue;
      const vx = m.x - p.x, vy = m.y - p.y;
      const d = Math.hypot(vx, vy);
      if (d > range + MONSTERS[m.kind].radius) continue;
      const dot = (vx / (d || 1)) * dx + (vy / (d || 1)) * dy;
      if (dot < Math.cos(angle)) continue;
      this.damageMonster(room, m, dmg, p); hits.push(m.id);
    }
    return hits;
  }

  hitCircle(room, p, x, y, radius, dmg) {
    const hits = [];
    for (const m of room.monsters.values()) {
      if (m.dead) continue;
      if (Math.hypot(m.x - x, m.y - y) > radius + MONSTERS[m.kind].radius) continue;
      this.damageMonster(room, m, dmg, p); hits.push(m.id);
    }
    return hits;
  }

  hitSegment(room, p, x1, y1, x2, y2, width, dmg) {
    const hits = [];
    const ex = x2 - x1, ey = y2 - y1;
    const len2 = ex * ex + ey * ey || 1;
    for (const m of room.monsters.values()) {
      if (m.dead) continue;
      const t = clamp(((m.x - x1) * ex + (m.y - y1) * ey) / len2, 0, 1);
      const px = x1 + ex * t, py = y1 + ey * t;
      if (Math.hypot(m.x - px, m.y - py) > width + MONSTERS[m.kind].radius) continue;
      this.damageMonster(room, m, dmg, p); hits.push(m.id);
    }
    return hits;
  }

  spawnProjectile(room, owner, dx, dy, skill, dmg, weaponId) {
    const id = uid('j');
    room.projectiles.set(id, {
      id, owner: owner.id, hostile: false, kind: weaponId,
      x: owner.x + dx * 0.5, y: owner.y + dy * 0.5,
      dx, dy, speed: skill.speed, dmg, life: skill.range / skill.speed,
    });
  }

  damageMonster(room, m, dmg, by) {
    if (m.dead) return;
    m.hp -= dmg;
    m.hitBy.set(by.id, (m.hitBy.get(by.id) || 0) + dmg);
    if (m.state === 'idle') { m.state = 'chase'; m.target = by.id; }
    room.events.push({ t: 'dmg', target: m.id, amount: dmg, x: m.x, y: m.y, foe: true });
    if (m.hp <= 0) this.killMonster(room, m);
  }

  killMonster(room, m) {
    const def = MONSTERS[m.kind];
    m.dead = true; m.hp = 0; m.state = 'dead';
    m.respawnAt = now() + def.respawn;
    room.events.push({ t: 'die', id: m.id, x: m.x, y: m.y, kind: m.kind });

    const xp = Math.round(def.xp * m.scale.xp);
    for (const pid of m.hitBy.keys()) {
      const p = this.players.get(pid);
      if (p && p.room === room.key) this.grantXp(p, xp);
    }
    m.hitBy.clear();

    const gold = Math.round(rand(def.gold[0], def.gold[1]) * (1 + roomTier(room.key) * 0.25));
    this.spawnLoot(room, 'gold', m.x + rand(-0.3, 0.3), m.y + rand(-0.3, 0.3), { amount: gold });
    if (Math.random() < def.dropChance) {
      const weapon = def.dropTable[Math.floor(Math.random() * def.dropTable.length)];
      this.spawnLoot(room, 'weapon', m.x + rand(-0.5, 0.5), m.y + rand(-0.5, 0.5), { weapon });
    }
  }

  spawnLoot(room, kind, x, y, data) {
    const id = uid('l');
    room.loot.set(id, { id, kind, x, y, ...data, expires: now() + 60 });
  }

  grantXp(p, amount) {
    p.xp += amount;
    this.send(p, { t: 'xp', amount });
    let leveled = false;
    while (p.xp >= xpToNext(p.level)) {
      p.xp -= xpToNext(p.level);
      p.level++;
      leveled = true;
    }
    if (leveled) {
      const stats = statsForLevel(p.level);
      p.maxHp = stats.maxHp; p.power = stats.power; p.hp = stats.maxHp;
      this.send(p, { t: 'level', level: p.level, maxHp: p.maxHp, xp: p.xp });
      const room = this.rooms.get(p.room);
      if (room) room.events.push({ t: 'fx', kind: 'levelup', by: p.id, x: p.x, y: p.y });
    }
    this.persist(p);
  }

  damagePlayer(room, p, dmg) {
    if (p.dead) return;
    p.hp = Math.max(0, p.hp - dmg);
    room.events.push({ t: 'dmg', target: p.id, amount: dmg, x: p.x, y: p.y, foe: false });
    if (p.hp <= 0) {
      p.dead = true;
      p.respawnAt = now() + 4;
      room.events.push({ t: 'die', id: p.id, x: p.x, y: p.y, kind: 'player' });
      this.send(p, { t: 'dead', respawn: 4 });
    }
  }

  /* ------------------------------------------------------------------ tick */
  tick() {
    const t = now();
    const dt = clamp(t - this.last, 0.001, 0.25);
    this.last = t;

    for (const room of this.rooms.values()) {
      const players = this.playersIn(room.key).filter((p) => !p.dead);
      this.updateMonsters(room, players, dt, t);
      this.updateProjectiles(room, dt, t);
      this.updateLoot(room, t);
    }

    for (const p of this.players.values()) {
      if (p.dead && t >= p.respawnAt) {
        p.dead = false; p.hp = p.maxHp;
        this.movePlayerToRoom(p, SPAWN_ROOM, SPAWN_POS.x, SPAWN_POS.y);
        this.send(p, { t: 'respawn', hp: p.hp });
      } else if (!p.dead && p.hp < p.maxHp) {
        p.hp = Math.min(p.maxHp, p.hp + dt * 1.6); // régénération douce
      }
    }

    this.broadcastState(t);
  }

  updateMonsters(room, players, dt, t) {
    for (const m of room.monsters.values()) {
      if (m.dead) {
        if (t >= m.respawnAt) {
          const scale = m.scale;
          const maxHp = Math.round(MONSTERS[m.kind].hp * scale.hp);
          m.dead = false; m.hp = maxHp; m.maxHp = maxHp; m.state = 'idle';
          m.x = m.home.x; m.y = m.home.y; m.target = null;
          room.events.push({ t: 'spawn', id: m.id, x: m.x, y: m.y, kind: m.kind });
        }
        continue;
      }
      const def = MONSTERS[m.kind];
      // cible : joueur vivant le plus proche dans le rayon d'aggro
      let target = this.players.get(m.target);
      if (!target || target.room !== room.key || target.dead) target = null;
      let best = target ? Math.hypot(target.x - m.x, target.y - m.y) : Infinity;
      if (!target || best > def.aggro) {
        target = null; best = Infinity;
        for (const p of players) {
          const d = Math.hypot(p.x - m.x, p.y - m.y);
          if (d < best && d <= def.aggro) { best = d; target = p; }
        }
      }
      m.target = target?.id || null;

      if (!target) {
        m.state = 'idle';
        const dh = Math.hypot(m.home.x - m.x, m.home.y - m.y);
        if (dh > 0.25) this.stepMonster(room, m, (m.home.x - m.x) / dh, (m.home.y - m.y) / dh, def.speed * 0.6, dt);
        continue;
      }

      if (Math.hypot(m.home.x - m.x, m.home.y - m.y) > def.leash) {
        m.state = 'idle'; m.target = null; continue;
      }

      const dx = (target.x - m.x) / (best || 1), dy = (target.y - m.y) / (best || 1);
      m.facing = Math.atan2(dx, dy);

      if (m.windupUntil > 0) {
        if (t >= m.windupUntil) {
          m.windupUntil = 0;
          m.state = 'chase';
          const dmg = Math.round(def.attack.dmg * m.scale.dmg);
          if (def.attack.kind === 'melee') {
            if (Math.hypot(target.x - m.x, target.y - m.y) <= def.attack.range + 0.5) this.damagePlayer(room, target, dmg);
            room.events.push({ t: 'fx', kind: 'mobSwing', by: m.id, x: m.x, y: m.y, dir: m.facing });
          } else {
            const id = uid('j');
            room.projectiles.set(id, {
              id, owner: m.id, hostile: true, kind: 'mob',
              x: m.x, y: m.y, dx, dy, speed: def.attack.speed, dmg,
              life: def.attack.range / def.attack.speed,
            });
          }
        }
        continue;
      }

      const atk = def.attack;
      const wantDist = atk.kind === 'ranged' ? atk.keepDist : atk.range * 0.75;
      if (atk.kind === 'ranged' && best < wantDist - 0.8) {
        this.stepMonster(room, m, -dx, -dy, def.speed, dt);         // recule
      } else if (best > wantDist) {
        this.stepMonster(room, m, dx, dy, def.speed, dt);
        m.state = 'chase';
      } else {
        m.state = 'ready';
      }

      if (best <= atk.range && t >= m.nextAttack) {
        m.nextAttack = t + atk.cd;
        m.windupUntil = t + atk.windup;
        m.state = 'windup';
        room.events.push({ t: 'fx', kind: 'mobWindup', by: m.id, x: m.x, y: m.y, dir: m.facing, windup: atk.windup });
      }
    }
  }

  stepMonster(room, m, dx, dy, speed, dt) {
    const def = MONSTERS[m.kind];
    let nx = m.x + dx * speed * dt, ny = m.y + dy * speed * dt;
    // séparation simple entre monstres
    for (const o of room.monsters.values()) {
      if (o === m || o.dead) continue;
      const vx = nx - o.x, vy = ny - o.y;
      const d = Math.hypot(vx, vy);
      const min = def.radius + MONSTERS[o.kind].radius;
      if (d > 0.001 && d < min) { nx += (vx / d) * (min - d) * 0.5; ny += (vy / d) * (min - d) * 0.5; }
    }
    const fixed = resolveCollision(room.def, clamp(nx, 0.3, TILES_W - 0.3), clamp(ny, 0.3, TILES_H - 0.3), def.radius);
    m.x = fixed.x; m.y = fixed.y;
  }

  updateProjectiles(room, dt, t) {
    for (const j of room.projectiles.values()) {
      j.life -= dt;
      j.x += j.dx * j.speed * dt;
      j.y += j.dy * j.speed * dt;
      let gone = j.life <= 0;
      if (!gone && !isWalkable(room.def, Math.floor(j.x), Math.floor(j.y))) {
        gone = true;
        room.events.push({ t: 'fx', kind: 'impact', x: j.x, y: j.y });
      }
      if (!gone) {
        if (j.hostile) {
          for (const p of this.playersIn(room.key)) {
            if (p.dead) continue;
            if (Math.hypot(p.x - j.x, p.y - j.y) <= PLAYER_RADIUS + 0.2) {
              this.damagePlayer(room, p, j.dmg);
              room.events.push({ t: 'fx', kind: 'impact', x: j.x, y: j.y });
              gone = true; break;
            }
          }
        } else {
          for (const m of room.monsters.values()) {
            if (m.dead) continue;
            if (Math.hypot(m.x - j.x, m.y - j.y) <= MONSTERS[m.kind].radius + 0.2) {
              const owner = this.players.get(j.owner);
              if (owner) this.damageMonster(room, m, j.dmg, owner);
              room.events.push({ t: 'fx', kind: 'impact', x: j.x, y: j.y });
              gone = true; break;
            }
          }
        }
      }
      if (gone) room.projectiles.delete(j.id);
    }
  }

  updateLoot(room, t) {
    for (const l of room.loot.values()) {
      if (t > l.expires) { room.loot.delete(l.id); continue; }
      for (const p of this.playersIn(room.key)) {
        if (p.dead) continue;
        if (Math.hypot(p.x - l.x, p.y - l.y) > PICKUP_RADIUS) continue;
        if (l.kind === 'gold') {
          p.gold += l.amount;
          this.send(p, { t: 'loot', kind: 'gold', amount: l.amount, gold: p.gold });
        } else if (l.kind === 'weapon') {
          if (!p.weapons.includes(l.weapon)) p.weapons.push(l.weapon);
          this.send(p, { t: 'loot', kind: 'weapon', weapon: l.weapon, weapons: p.weapons });
        }
        this.persist(p);
        room.loot.delete(l.id);
        break;
      }
    }
  }

  /* ------------------------------------------------------------ diffusion */
  send(p, msg) {
    if (p.socket && p.socket.readyState === 1) p.socket.send(JSON.stringify(msg));
  }

  broadcastState(t) {
    for (const room of this.rooms.values()) {
      const players = this.playersIn(room.key);
      if (!players.length) { room.events.length = 0; continue; }

      const snapshot = {
        t: 'state', time: Math.round(t * 1000),
        players: players.map((p) => ({
          id: p.id, n: p.name, x: +p.x.toFixed(3), y: +p.y.toFixed(3), f: +p.facing.toFixed(2),
          hp: Math.round(p.hp), mh: p.maxHp, lv: p.level, w: p.weapon,
          a: p.animUntil > t ? p.anim : (p.anim === 'attack' ? 'idle' : p.anim),
          d: p.dead ? 1 : 0,
        })),
        monsters: [...room.monsters.values()].filter((m) => !m.dead).map((m) => ({
          id: m.id, k: m.kind, x: +m.x.toFixed(3), y: +m.y.toFixed(3),
          f: +m.facing.toFixed(2), hp: Math.round(m.hp), mh: m.maxHp, s: m.state,
        })),
        proj: [...room.projectiles.values()].map((j) => ({
          id: j.id, k: j.kind, x: +j.x.toFixed(2), y: +j.y.toFixed(2),
          f: +Math.atan2(j.dx, j.dy).toFixed(2), h: j.hostile ? 1 : 0,
        })),
        loot: [...room.loot.values()].map((l) => ({
          id: l.id, k: l.kind, x: +l.x.toFixed(2), y: +l.y.toFixed(2),
          w: l.weapon, amount: l.amount,
        })),
      };
      const payload = JSON.stringify(snapshot);
      const events = room.events.length ? JSON.stringify({ t: 'events', list: room.events }) : null;
      for (const p of players) {
        if (p.socket && p.socket.readyState === 1) {
          p.socket.send(payload);
          if (events) p.socket.send(events);
        }
      }
      room.events.length = 0;
    }
  }
}
