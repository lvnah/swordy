/** A* sur la grille de la salle, avec lissage du chemin. */
import { TILES_W, TILES_H, isWalkable } from '/shared/world.js';

const DIRS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414],
];

export function findPath(room, sx, sy, tx, ty) {
  const start = { x: Math.floor(sx), y: Math.floor(sy) };
  const goal = { x: Math.floor(tx), y: Math.floor(ty) };
  if (!isWalkable(room, goal.x, goal.y)) return null;
  if (start.x === goal.x && start.y === goal.y) return [{ x: tx, y: ty }];

  const idx = (x, y) => y * TILES_W + x;
  const open = [{ x: start.x, y: start.y, g: 0, f: 0 }];
  const came = new Map();
  const gScore = new Map([[idx(start.x, start.y), 0]]);
  const closed = new Set();
  const h = (x, y) => Math.hypot(x - goal.x, y - goal.y);

  while (open.length) {
    open.sort((a, b) => a.f - b.f);
    const cur = open.shift();
    const ci = idx(cur.x, cur.y);
    if (closed.has(ci)) continue;
    closed.add(ci);

    if (cur.x === goal.x && cur.y === goal.y) {
      const cells = [];
      let node = cur;
      while (node) { cells.unshift({ x: node.x, y: node.y }); node = came.get(idx(node.x, node.y)); }
      return smooth(room, sx, sy, cells, tx, ty);
    }

    for (const [dx, dy, cost] of DIRS) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= TILES_W || ny >= TILES_H) continue;
      if (!isWalkable(room, nx, ny)) continue;
      if (dx && dy && (!isWalkable(room, cur.x + dx, cur.y) || !isWalkable(room, cur.x, cur.y + dy))) continue;
      const ni = idx(nx, ny);
      if (closed.has(ni)) continue;
      const g = cur.g + cost;
      if (g >= (gScore.get(ni) ?? Infinity)) continue;
      gScore.set(ni, g);
      came.set(ni, cur);
      open.push({ x: nx, y: ny, g, f: g + h(nx, ny) });
    }
    if (closed.size > 1200) break;
  }
  return null;
}

/** Supprime les points intermédiaires quand la ligne directe est libre. */
function smooth(room, sx, sy, cells, tx, ty) {
  const pts = cells.map((c) => ({ x: c.x + 0.5, y: c.y + 0.5 }));
  pts[0] = { x: sx, y: sy };
  pts[pts.length - 1] = { x: tx, y: ty };
  const out = [];
  let i = 0;
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    while (j > i + 1 && !lineClear(room, pts[i], pts[j])) j--;
    out.push(pts[j]);
    i = j;
  }
  return out;
}

function lineClear(room, a, b) {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.2);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
    for (const [ox, oy] of [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]]) {
      if (!isWalkable(room, Math.floor(x + ox), Math.floor(y + oy))) return false;
    }
  }
  return true;
}
