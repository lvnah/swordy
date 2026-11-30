/**
 * Test d'intégration du serveur : protocole, passages entre salles, combat,
 * monstres partagés, XP/butin et visibilité entre joueurs.
 * Usage : node tests/smoke.mjs   (lance son propre serveur sur un port libre)
 */
import { spawn } from 'node:child_process';
import { WebSocket } from 'ws';
import { TILES_W } from '../shared/world.js';

const PORT = 3999;
const URL = `ws://127.0.0.1:${PORT}/ws`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failures = 0;
function check(label, ok, extra = '') {
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${label}${extra ? ` — ${extra}` : ''}`);
  if (!ok) failures++;
}

class Client {
  constructor(name) {
    this.name = name;
    this.state = null;
    this.events = [];
    this.me = null;
    this.room = null;
    this.ws = new WebSocket(URL);
    this.ready = new Promise((resolve) => {
      this.ws.on('open', () => this.send({ t: 'hello', name }));
      this.ws.on('message', (raw) => {
        const msg = JSON.parse(raw);
        if (msg.t === 'init') { this.me = msg.you; this.room = msg.you.room; resolve(); }
        else if (msg.t === 'state') this.state = msg;
        else if (msg.t === 'room') { this.room = msg.key; this.me.x = msg.x; this.me.y = msg.y; }
        else if (msg.t === 'snap') { this.me.x = msg.x; this.me.y = msg.y; }
        else if (msg.t === 'xp') this.me.xp += msg.amount;
        else if (msg.t === 'level') { this.me.level = msg.level; this.me.xp = msg.xp; }
        else if (msg.t === 'loot') { if (msg.kind === 'gold') this.me.gold = msg.gold; else this.me.weapons = msg.weapons; }
        else this.events.push(msg);
      });
    });
  }
  send(msg) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(msg)); }
  moveTo(x, y) { this.me.x = x; this.me.y = y; this.send({ t: 'move', x, y, f: 0, a: 'run' }); }
  /** Déplacement par petits pas, comme le ferait le client. */
  async walk(x, y, step = 0.3) {
    for (let i = 0; i < 300; i++) {
      const dx = x - this.me.x, dy = y - this.me.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.12) break;
      const k = Math.min(step, d) / d;
      this.moveTo(this.me.x + dx * k, this.me.y + dy * k);
      await sleep(16);
      if (this.pendingRoom) break;
    }
    await sleep(120);
  }
  myState() { return this.state?.players.find((p) => p.id === this.me.id); }
  close() { this.ws.close(); }
}

const server = spawn(process.execPath, ['server/index.js'], {
  env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'inherit'],
});
await new Promise((r) => server.stdout.on('data', (d) => String(d).includes('Swordy') && r()));

try {
  /* ------------------------------------------------- connexion & état */
  const alice = new Client(`Alice${Date.now() % 100000}`);
  await alice.ready;
  check('connexion et message init', !!alice.me?.id, `id=${alice.me.id}`);
  check('départ au Sanctuaire', alice.room === '0,0', alice.room);
  check('armes de départ', alice.me.weapons.join(',') === 'sword,bow', alice.me.weapons.join(','));

  await sleep(150);
  check('instantané de salle reçu', !!alice.state, `${alice.state?.players.length} joueur(s)`);
  check('Sanctuaire sans monstre', alice.state.monsters.length === 0);

  /* ------------------------------------------------ passage entre salles */
  await alice.walk(8.5, 6.5);
  await alice.walk(TILES_W - 0.3, 6.5);
  await sleep(250);
  check('passage Est vers [1,0]', alice.room === '1,0', alice.room);
  await sleep(200);
  check('monstres présents en [1,0]', alice.state.monsters.length === 3, `${alice.state.monsters.length}`);

  /* -------------------------------------------------- second joueur */
  const bob = new Client(`Bob${Date.now() % 100000}`);
  await bob.ready;
  await bob.walk(8.5, 6.5);
  await bob.walk(TILES_W - 0.3, 6.5);
  await sleep(300);
  check('Bob rejoint la même salle', bob.room === '1,0', bob.room);
  check('Alice voit Bob', alice.state.players.length === 2, `${alice.state.players.length} joueurs`);
  check('Bob voit les mêmes monstres', bob.state.monsters.length === alice.state.monsters.length);

  /* ----------------------------------------------------------- combat */
  const target = alice.state.monsters[0];
  await alice.walk(target.x - 0.9, target.y);
  const hpBefore = alice.state.monsters.find((m) => m.id === target.id)?.hp;
  alice.send({ t: 'cast', skill: 0, ax: target.x, ay: target.y });
  await sleep(200);
  const hpAfter = alice.state.monsters.find((m) => m.id === target.id)?.hp;
  check('la taillade blesse le monstre', hpAfter < hpBefore, `${hpBefore} → ${hpAfter}`);

  alice.send({ t: 'cast', skill: 0, ax: target.x, ay: target.y });
  await sleep(60);
  const hpSpam = alice.state.monsters.find((m) => m.id === target.id)?.hp;
  check('le cooldown bloque le spam', hpSpam === hpAfter, `${hpSpam}`);

  // on achève le monstre
  let killed = false;
  for (let i = 0; i < 40 && !killed; i++) {
    const m = alice.state.monsters.find((x) => x.id === target.id);
    if (!m) { killed = true; break; }
    await alice.walk(m.x - 0.9, m.y, 0.25);
    alice.send({ t: 'cast', skill: 0, ax: m.x, ay: m.y });
    await sleep(480);
  }
  check('monstre vaincu', killed);
  check('XP gagnée', alice.me.xp > 0 || alice.me.level > 1, `xp=${alice.me.xp} niv=${alice.me.level}`);

  // le butin tombe et se ramasse automatiquement en passant dessus
  await sleep(400);
  for (const l of alice.state.loot) await alice.walk(l.x, l.y, 0.2);
  await sleep(300);
  check('pièces ramassées', alice.me.gold > 0, `or=${alice.me.gold}`);

  /* ---------------------------------------------- verrou de niveau */
  // (les monstres peuvent ralentir le trajet : on retente jusqu'à toucher le passage)
  let blocked = null;
  for (let i = 0; i < 6 && !blocked; i++) {
    await alice.walk(8.5, 11.5);
    await alice.walk(8.5, 12.9);
    await sleep(300);
    blocked = alice.events.find((e) => e.t === 'blocked');
  }
  check('Autel verrouillé sous le niveau 3', alice.room === '1,0' && !!blocked,
    blocked ? `niveau ${blocked.minLevel} requis` : `salle=${alice.room}`);

  /* --------------------------------------------- anti-triche vitesse */
  const before = alice.myState();
  alice.send({ t: 'move', x: 2, y: 2, f: 0, a: 'run' });
  await sleep(200);
  const after = alice.myState();
  check('téléportation refusée', Math.hypot(after.x - before.x, after.y - before.y) < 2.6,
    `déplacement ${Math.hypot(after.x - before.x, after.y - before.y).toFixed(2)} tuiles`);

  /* ----------------------------------------------- dégâts des monstres */
  const hpStart = alice.myState().hp;
  for (let i = 0; i < 60; i++) {
    const m = alice.state.monsters[0];
    if (m) await alice.walk(m.x, m.y, 0.25);
    await sleep(100);
    if (alice.myState().hp < hpStart) break;
  }
  check('les monstres infligent des dégâts', alice.myState().hp < hpStart,
    `${hpStart} → ${alice.myState().hp}`);

  alice.close(); bob.close();
  await sleep(200);
} finally {
  server.kill();
}

console.log(failures ? `\n${failures} test(s) en échec` : '\nTous les tests passent');
process.exit(failures ? 1 : 0);
