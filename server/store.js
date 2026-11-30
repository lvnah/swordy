/** Persistance légère de la progression (fichier JSON, écriture différée). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const FILE = path.join(DIR, '..', 'data', 'players.json');

let cache = {};
let dirty = false;

try {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  if (fs.existsSync(FILE)) cache = JSON.parse(fs.readFileSync(FILE, 'utf8'));
} catch (err) {
  console.warn('[store] lecture impossible :', err.message);
  cache = {};
}

const key = (name) => String(name || '').toLowerCase().slice(0, 24);

export function load(name) {
  return cache[key(name)] || null;
}

export function save(name, data) {
  cache[key(name)] = data;
  dirty = true;
}

setInterval(() => {
  if (!dirty) return;
  dirty = false;
  fs.writeFile(FILE, JSON.stringify(cache), (err) => {
    if (err) console.warn('[store] écriture impossible :', err.message);
  });
}, 5000).unref();
