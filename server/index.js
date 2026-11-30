/** Serveur HTTP statique + WebSocket temps réel. */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Game } from './game.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = process.env.PORT || 3000;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};

/** Préfixes URL → dossiers servis (tout le reste est refusé). */
const MOUNTS = [
  ['/vendor/three/', path.join(ROOT, 'node_modules', 'three')],
  ['/shared/', path.join(ROOT, 'shared')],
  ['/', path.join(ROOT, 'public')],
];

function resolveFile(urlPath) {
  const clean = decodeURIComponent(urlPath.split('?')[0]);
  for (const [prefix, dir] of MOUNTS) {
    if (!clean.startsWith(prefix)) continue;
    let rel = clean.slice(prefix.length);
    if (rel === '' || rel.endsWith('/')) rel += 'index.html';
    const file = path.resolve(dir, rel);
    if (!file.startsWith(path.resolve(dir))) return null; // anti path traversal
    if (fs.existsSync(file) && fs.statSync(file).isFile()) return file;
  }
  return null;
}

const server = http.createServer((req, res) => {
  const file = resolveFile(req.url || '/');
  if (!file) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 — introuvable');
    return;
  }
  res.writeHead(200, {
    'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
    'Cache-Control': 'no-cache',
  });
  fs.createReadStream(file).pipe(res);
});

const game = new Game();
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (socket) => {
  let player = null;

  socket.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg || typeof msg.t !== 'string') return;

    if (msg.t === 'hello') {
      if (player) return;
      player = game.addPlayer(socket, msg.name);
      socket.send(JSON.stringify({
        t: 'init',
        you: {
          id: player.id, name: player.name, room: player.room, x: player.x, y: player.y,
          hp: player.hp, maxHp: player.maxHp, level: player.level, xp: player.xp,
          gold: player.gold, weapons: player.weapons, weapon: player.weapon,
        },
      }));
      console.log(`[+] ${player.name} (${player.id}) — ${wss.clients.size} connecté(s)`);
      return;
    }
    if (!player) return;

    switch (msg.t) {
      case 'move': game.onMove(player, msg); break;
      case 'cast': game.onCast(player, msg); break;
      case 'equip': game.onEquip(player, msg); break;
      case 'ping': socket.send(JSON.stringify({ t: 'pong', s: msg.s })); break;
    }
  });

  socket.on('close', () => {
    if (!player) return;
    console.log(`[-] ${player.name} (${player.id})`);
    game.removePlayer(player.id);
    player = null;
  });

  socket.on('error', () => {});
});

server.listen(PORT, () => {
  console.log(`Swordy — http://localhost:${PORT}`);
});
