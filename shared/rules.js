/** Règles de jeu partagées : armes, compétences, monstres, progression. */

export const TICK_RATE = 20;                 // Hz serveur
export const TICK_MS = 1000 / TICK_RATE;
export const PLAYER_SPEED = 4.2;             // tuiles/seconde
export const PLAYER_RADIUS = 0.32;
export const MAX_SPEED_FACTOR = 2.6;         // tolérance anti-triche (dash inclus)

/* ------------------------------------------------------------------ armes */
/**
 * kind : 'cone' | 'nova' | 'projectile' | 'volley' | 'zone' | 'dash' | 'blink'
 * Les indicateurs au sol du client se basent sur range / radius / angle.
 */
export const WEAPONS = {
  sword: {
    id: 'sword', name: 'Épée courte', icon: '🗡️', color: 0x9fb4d8, dmgMul: 1,
    skills: [
      { id: 'slash', name: 'Taillade', kind: 'cone', dmg: 14, range: 2.3, angle: 1.5, cd: 0.45, desc: 'Coup rapide en arc devant vous.' },
      { id: 'whirl', name: 'Tourbillon', kind: 'nova', dmg: 22, radius: 2.9, cd: 3.5, desc: 'Frappe tout autour de vous.' },
      { id: 'charge', name: 'Charge', kind: 'dash', dmg: 24, range: 4.6, width: 0.9, cd: 6, desc: 'Bondit en avant et transperce.' },
    ],
  },
  bow: {
    id: 'bow', name: 'Arc de chasse', icon: '🏹', color: 0xc99a5b, dmgMul: 1,
    skills: [
      { id: 'shot', name: 'Tir rapide', kind: 'projectile', dmg: 11, speed: 13, range: 11, cd: 0.5, desc: 'Flèche filante.' },
      { id: 'rain', name: 'Pluie de flèches', kind: 'zone', dmg: 26, radius: 2.5, delay: 0.7, range: 8, cd: 5, desc: 'Pilonne une zone ciblée.' },
      { id: 'volley', name: 'Volée', kind: 'volley', dmg: 9, speed: 12, range: 9, count: 3, spread: 0.42, cd: 4, desc: 'Trois flèches en éventail.' },
    ],
  },
  staff: {
    id: 'staff', name: 'Bâton runique', icon: '🪄', color: 0x7f6bd8, dmgMul: 1,
    skills: [
      { id: 'bolt', name: 'Éclat runique', kind: 'projectile', dmg: 13, speed: 10, range: 10, cd: 0.6, desc: 'Projectile magique guidé.' },
      { id: 'nova', name: 'Nova', kind: 'nova', dmg: 28, radius: 3.4, cd: 5, desc: 'Explosion arcanique autour de vous.' },
      { id: 'blink', name: 'Clignement', kind: 'blink', dmg: 0, range: 5.5, cd: 7, desc: 'Téléportation courte vers le curseur.' },
    ],
  },
};

export const STARTING_WEAPONS = ['sword', 'bow'];

export function weaponOf(id) { return WEAPONS[id] || WEAPONS.sword; }
export function skillOf(weaponId, index) {
  const w = weaponOf(weaponId);
  return w.skills[Math.max(0, Math.min(2, index | 0))];
}

/* --------------------------------------------------------------- monstres */
export const MONSTERS = {
  laineux: {
    id: 'laineux', name: 'Laineux', hp: 64, speed: 2.5, radius: 0.42,
    attack: { kind: 'melee', dmg: 9, range: 1.25, cd: 1.3, windup: 0.35 },
    aggro: 7.5, leash: 11, xp: 20, gold: [3, 9], respawn: 18,
    dropChance: 0.08, dropTable: ['staff'],
  },
  piaf: {
    id: 'piaf', name: 'Piaf Vif', hp: 42, speed: 2.1, radius: 0.36,
    attack: { kind: 'ranged', dmg: 7, range: 7, cd: 2.0, windup: 0.5, speed: 7.5, keepDist: 4.2 },
    aggro: 9, leash: 12, xp: 26, gold: [5, 12], respawn: 22,
    dropChance: 0.12, dropTable: ['staff'],
  },
};

/* ------------------------------------------------------------ progression */
export function xpToNext(level) { return Math.round(60 * Math.pow(1.38, level - 1)); }

export function statsForLevel(level) {
  return {
    maxHp: 100 + (level - 1) * 18,
    power: 1 + (level - 1) * 0.12,   // multiplicateur de dégâts
  };
}

/** Difficulté : les salles éloignées du spawn renforcent les monstres. */
export function roomTier(key) {
  const [x, y] = key.split(',').map(Number);
  return Math.abs(x) + Math.abs(y);
}
export function monsterScaling(tier) {
  return { hp: 1 + tier * 0.35, dmg: 1 + tier * 0.22, xp: 1 + tier * 0.3 };
}

export const PICKUP_RADIUS = 0.95;
