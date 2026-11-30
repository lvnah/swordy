/**
 * Données du monde — partagées entre le serveur (Node ESM) et le client (module navigateur).
 *
 * Le monde est une grille de salles indexées par [X, Y] (style Dofus).
 * Y croît vers le SUD. Chaque salle est un diorama de TILES_W x TILES_H dalles.
 *
 * Légende des tuiles :
 *   '.'  sol                      (marchable)
 *   ','  sol variante foncée      (marchable)
 *   '='  marche / estrade basse   (marchable, +0.22)
 *   '_'  plateforme haute         (marchable, +0.44)
 *   'g'  dalle de passage         (marchable, téléporte vers la salle voisine)
 *   '#'  mur                      (bloquant)
 *   'o'  colonne                  (bloquant)
 *   'n'  arche / porte sombre     (bloquant, décor haut)
 *   'x'  vide                     (hors plateau)
 */

export const TILES_W = 17;
export const TILES_H = 13;

export const WALKABLE = new Set(['.', ',', '=', '_', 'g']);
export const BLOCKING = new Set(['#', 'o', 'n', 'x']);

/** Hauteur du sol (en unités monde) pour une tuile donnée. */
export function tileElevation(ch) {
  if (ch === '=') return 0.22;
  if (ch === '_') return 0.44;
  return 0;
}

export const ROOMS = {
  '0,0': {
    name: 'Cour du Sanctuaire',
    biome: 'sanctuaire',
    safe: true,
    tiles: [
      '####n##nnn##n####',
      '#...............#',
      '#...._______....#',
      '#....=======....#',
      '#...............#',
      'o...............g',
      '#...............g',
      'o...............g',
      '#...............#',
      '#...............#',
      '#...............#',
      '#...............#',
      '#######ggg#######',
    ],
    gates: [
      { dir: 'E', to: '1,0' },
      { dir: 'S', to: '0,1' },
    ],
    props: [
      { type: 'lantern', x: 5.5, y: 0.9 },
      { type: 'lantern', x: 11.5, y: 0.9 },
      { type: 'banner', x: 2.5, y: 0.6, color: 0x3b6bf0 },
      { type: 'banner', x: 14.5, y: 0.6, color: 0x3b6bf0 },
      { type: 'planter', x: 5.5, y: 4.5 },
      { type: 'planter', x: 11.5, y: 4.5 },
      { type: 'plant', x: 1.5, y: 9.5 },
      { type: 'plant', x: 15.5, y: 9.5 },
      { type: 'plant', x: 8.5, y: 11.4 },
      { type: 'crystal', x: 8.5, y: 2.5 },
    ],
    spawns: [],
  },

  '1,0': {
    name: 'Galerie des Arches',
    biome: 'sanctuaire',
    tiles: [
      '#################',
      '#...............#',
      '#..o...o...o...o#',
      '#...............#',
      '#...............#',
      'g...............#',
      'g......___......#',
      'g......___......#',
      '#...............#',
      '#..o...o...o...o#',
      '#...............#',
      '#...............#',
      '#######ggg#######',
    ],
    gates: [
      { dir: 'W', to: '0,0' },
      { dir: 'S', to: '1,1' },
    ],
    props: [
      { type: 'lantern', x: 3.5, y: 1.4 },
      { type: 'lantern', x: 11.5, y: 1.4 },
      { type: 'lantern', x: 7.5, y: 10.4 },
      { type: 'banner', x: 8.5, y: 0.6, color: 0xf0a23b },
      { type: 'plant', x: 1.5, y: 4.5 },
      { type: 'plant', x: 15.5, y: 11.5 },
      { type: 'planter', x: 15.5, y: 6.5 },
    ],
    spawns: [
      { type: 'laineux', x: 5.5, y: 4.5 },
      { type: 'laineux', x: 11.5, y: 5.5 },
      { type: 'laineux', x: 8.5, y: 10.5 },
    ],
  },

  '0,1': {
    name: 'Jardin Suspendu',
    biome: 'jardin',
    tiles: [
      '#######ggg#######',
      '#...............#',
      '#..,,,.....,,,..#',
      '#..,,,.....,,,..#',
      '#...............#',
      '#...............g',
      '#......===......g',
      '#......===......g',
      '#...............#',
      '#..,,,.....,,,..#',
      '#..,,,.....,,,..#',
      '#...............#',
      '#################',
    ],
    gates: [
      { dir: 'N', to: '0,0' },
      { dir: 'E', to: '1,1' },
    ],
    props: [
      { type: 'plant', x: 4.5, y: 2.5 },
      { type: 'plant', x: 3.5, y: 3.5 },
      { type: 'plant', x: 12.5, y: 2.5 },
      { type: 'plant', x: 13.5, y: 3.5 },
      { type: 'plant', x: 4.5, y: 10.5 },
      { type: 'plant', x: 12.5, y: 9.5 },
      { type: 'planter', x: 8.5, y: 6.5 },
      { type: 'lantern', x: 1.5, y: 6.4 },
      { type: 'lantern', x: 15.5, y: 10.4 },
      { type: 'banner', x: 8.5, y: 0.6, color: 0x4cc38a },
    ],
    spawns: [
      { type: 'piaf', x: 5.5, y: 3.5 },
      { type: 'piaf', x: 11.5, y: 3.5 },
      { type: 'laineux', x: 8.5, y: 9.5 },
      { type: 'piaf', x: 4.5, y: 9.5 },
    ],
  },

  '1,1': {
    name: 'Autel Oublié',
    biome: 'autel',
    minLevel: 3,
    tiles: [
      '#######ggg#######',
      '#...............#',
      '#...#.......#...#',
      '#...............#',
      '#.....=====.....#',
      'g....._____.....#',
      'g....._____.....#',
      'g....._____.....#',
      '#.....=====.....#',
      '#...............#',
      '#...#.......#...#',
      '#...............#',
      '#################',
    ],
    gates: [
      { dir: 'N', to: '1,0' },
      { dir: 'W', to: '0,1' },
    ],
    props: [
      { type: 'crystal', x: 8.5, y: 6.5 },
      { type: 'lantern', x: 4.5, y: 2.4 },
      { type: 'lantern', x: 12.5, y: 2.4 },
      { type: 'lantern', x: 4.5, y: 10.4 },
      { type: 'lantern', x: 12.5, y: 10.4 },
      { type: 'banner', x: 8.5, y: 0.6, color: 0xd9534f },
      { type: 'plant', x: 1.5, y: 1.5 },
      { type: 'plant', x: 15.5, y: 11.5 },
    ],
    spawns: [
      { type: 'laineux', x: 4.5, y: 4.5 },
      { type: 'laineux', x: 12.5, y: 8.5 },
      { type: 'piaf', x: 4.5, y: 8.5 },
      { type: 'piaf', x: 12.5, y: 4.5 },
      { type: 'laineux', x: 8.5, y: 10.5 },
    ],
  },
};

export const SPAWN_ROOM = '0,0';
export const SPAWN_POS = { x: 8.5, y: 8.5 };

/** Les 3 rangées centrales d'un bord servent de passage. */
export const GATE_SPAN = { min: 5, max: 7 };     // pour les portes E / W (index Y)
export const GATE_SPAN_H = { min: 7, max: 9 };   // pour les portes N / S (index X)

export function roomKey(x, y) { return `${x},${y}`; }
export function parseKey(k) { const [x, y] = k.split(',').map(Number); return { x, y }; }

export function getRoom(key) { return ROOMS[key] || null; }

export function tileAt(room, gx, gy) {
  if (!room) return 'x';
  if (gy < 0 || gy >= TILES_H || gx < 0 || gx >= TILES_W) return 'x';
  return room.tiles[gy][gx];
}

export function isWalkable(room, gx, gy) {
  return WALKABLE.has(tileAt(room, gx, gy));
}

/** Décors volumineux qui bloquent le passage (rayon en tuiles). */
export const PROP_COLLIDERS = { planter: 0.48, crystal: 0.42 };

/** Collision cercle/grille (+ décors) : renvoie une position corrigée {x,y}. */
export function resolveCollision(room, x, y, radius = 0.32) {
  let nx = x, ny = y;
  for (let i = 0; i < 2; i++) {
    const gx = Math.floor(nx), gy = Math.floor(ny);
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const tx = gx + ox, ty = gy + oy;
        if (isWalkable(room, tx, ty)) continue;
        // AABB de la tuile [tx, tx+1] x [ty, ty+1]
        const cx = Math.max(tx, Math.min(nx, tx + 1));
        const cy = Math.max(ty, Math.min(ny, ty + 1));
        const dx = nx - cx, dy = ny - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 >= radius * radius) continue;
        const d = Math.sqrt(d2);
        if (d < 1e-5) {
          // Centre à l'intérieur de la tuile : on ressort par le côté le moins profond,
          // en ne retenant que les côtés qui débouchent sur une case praticable.
          const sides = [
            { depth: nx - tx, ok: isWalkable(room, tx - 1, ty), apply: () => { nx = tx - radius; } },
            { depth: tx + 1 - nx, ok: isWalkable(room, tx + 1, ty), apply: () => { nx = tx + 1 + radius; } },
            { depth: ny - ty, ok: isWalkable(room, tx, ty - 1), apply: () => { ny = ty - radius; } },
            { depth: ty + 1 - ny, ok: isWalkable(room, tx, ty + 1), apply: () => { ny = ty + 1 + radius; } },
          ];
          const open = sides.filter((s2) => s2.ok);
          (open.length ? open : sides).sort((p1, p2) => p1.depth - p2.depth)[0].apply();
        } else {
          const push = (radius - d) / d;
          nx += dx * push;
          ny += dy * push;
        }
      }
    }
  }
  for (const prop of room?.props || []) {
    const pr = PROP_COLLIDERS[prop.type];
    if (!pr) continue;
    const dx = nx - prop.x, dy = ny - prop.y;
    const d = Math.hypot(dx, dy);
    const min = pr + radius;
    if (d >= min) continue;
    if (d < 1e-5) { nx += min; continue; }
    nx += (dx / d) * (min - d);
    ny += (dy / d) * (min - d);
  }
  return { x: nx, y: ny };
}

/** Détecte le franchissement d'un passage. Renvoie {to, x, y} ou null. */
export function checkGate(roomKeyStr, x, y) {
  const room = getRoom(roomKeyStr);
  if (!room) return null;
  const gx = Math.floor(x), gy = Math.floor(y);
  if (tileAt(room, gx, gy) !== 'g') return null;
  for (const gate of room.gates) {
    if (gate.dir === 'E' && gx >= TILES_W - 1 && x > TILES_W - 0.75)
      return { to: gate.to, x: 1.0, y };
    if (gate.dir === 'W' && gx <= 0 && x < 0.75)
      return { to: gate.to, x: TILES_W - 1.0, y };
    if (gate.dir === 'S' && gy >= TILES_H - 1 && y > TILES_H - 0.75)
      return { to: gate.to, x, y: 1.0 };
    if (gate.dir === 'N' && gy <= 0 && y < 0.75)
      return { to: gate.to, x, y: TILES_H - 1.0 };
  }
  return null;
}
