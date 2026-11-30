/** Construit le diorama 3D d'une salle à partir de ses données de tuiles. */
import * as THREE from 'three';
import { TILES_W, TILES_H, tileElevation } from '/shared/world.js';
import { roundedBox, cylinder, sphere, torusArc, cone, clay, mesh, PALETTE, softShadowTexture } from '../engine/clay.js';
import { gridToWorld } from '../engine/scene.js';

const WALL_H = 1.8;
const TILE_H = 0.26;

export function buildRoom(def) {
  const group = new THREE.Group();
  const animated = [];
  const lights = [];

  group.add(buildBase());
  group.add(buildFloor(def));
  group.add(buildWalls(def));
  group.add(buildArches(def));
  const props = buildProps(def, animated, lights);
  group.add(props);
  group.add(buildContactShadow());

  return { group, animated, lights };
}

/* ------------------------------------------------------------ socle */
function buildBase() {
  const g = new THREE.Group();
  const w = TILES_W + 0.5, d = TILES_H + 0.5;
  g.add(mesh(roundedBox(w, 0.5, d, 0.12), clay(PALETTE.stoneDark), { pos: [0, -0.37, 0], cast: true }));
  g.add(mesh(roundedBox(w - 0.9, 0.55, d - 0.9, 0.14), clay(PALETTE.stoneShade), { pos: [0, -0.8, 0] }));
  g.add(mesh(roundedBox(w - 2.4, 0.5, d - 2.4, 0.16), clay(0xa8a192), { pos: [0, -1.2, 0] }));
  return g;
}

function buildContactShadow() {
  const tex = softShadowTexture();
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(TILES_W * 1.9, TILES_H * 1.9), mat);
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = -1.52;
  plane.renderOrder = -1;
  return plane;
}

/* ------------------------------------------------------------- sol */
function floorColor(ch, gx, gy) {
  if (ch === ',') return PALETTE.floorDark;
  if (ch === '=' || ch === '_') return PALETTE.floorStep;
  if (ch === 'g') return 0x9fc4ff;
  return (gx + gy) % 2 === 0 ? PALETTE.floorA : PALETTE.floorB;
}

function buildFloor(def) {
  const g = new THREE.Group();
  for (let gy = 0; gy < TILES_H; gy++) {
    for (let gx = 0; gx < TILES_W; gx++) {
      const ch = def.tiles[gy][gx];
      if (ch === 'x') continue;
      const { x, z } = gridToWorld(gx + 0.5, gy + 0.5);
      if (ch === '#' || ch === 'o' || ch === 'n') {
        // dalle de fondation sous les murs
        g.add(mesh(roundedBox(1, TILE_H, 1, 0.05), clay(PALETTE.stoneShade), { pos: [x, -TILE_H / 2, z], cast: false }));
        continue;
      }
      const e = tileElevation(ch);
      const mat = ch === 'g'
        ? clay(floorColor(ch, gx, gy), { emissive: 0x2d5bd0, emissiveIntensity: 0.25 })
        : clay(floorColor(ch, gx, gy), { roughness: 0.9 });
      const tile = mesh(roundedBox(0.96, TILE_H + e, 0.96, 0.06), mat, {
        pos: [x, e - (TILE_H + e) / 2, z], cast: false,
      });
      g.add(tile);
      // liseré clair sur les marches
      if (ch === '=' || ch === '_') {
        g.add(mesh(roundedBox(0.98, 0.06, 0.98, 0.03), clay(0xf2eee3), { pos: [x, e + 0.01, z], cast: false }));
      }
    }
  }
  return g;
}

/* ------------------------------------------------------------ murs */
function buildWalls(def) {
  const g = new THREE.Group();
  for (let gy = 0; gy < TILES_H; gy++) {
    for (let gx = 0; gx < TILES_W; gx++) {
      const ch = def.tiles[gy][gx];
      const { x, z } = gridToWorld(gx + 0.5, gy + 0.5);
      if (ch === '#') {
        // Les bordures côté caméra deviennent de simples parapets : le plateau reste lisible.
        const near = gx === TILES_W - 1 || gy === TILES_H - 1;
        const h = near ? 0.5 : WALL_H;
        g.add(mesh(roundedBox(1, h, 1, 0.1), clay(PALETTE.stone), { pos: [x, h / 2, z] }));
        g.add(mesh(roundedBox(near ? 1.08 : 1.14, near ? 0.14 : 0.2, near ? 1.08 : 1.14, 0.06),
          clay(PALETTE.stoneDark), { pos: [x, h + (near ? 0.05 : 0.08), z] }));
      } else if (ch === 'o') {
        g.add(buildColumn(x, z));
      }
    }
  }
  return g;
}

function buildColumn(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.add(mesh(roundedBox(0.92, 0.22, 0.92, 0.07), clay(PALETTE.stoneDark), { pos: [0, 0.11, 0] }));
  g.add(mesh(cylinder(0.3, 0.33, 1.35, 18), clay(PALETTE.stone), { pos: [0, 0.9, 0] }));
  g.add(mesh(roundedBox(0.86, 0.24, 0.86, 0.08), clay(PALETTE.stoneDark), { pos: [0, 1.68, 0] }));
  g.add(mesh(roundedBox(1.02, 0.16, 1.02, 0.05), clay(PALETTE.stone), { pos: [0, 1.86, 0] }));
  return g;
}

/* ---------------------------------------------------------- arches */
/** Détecte les suites horizontales de 'n' et bâtit une arche par suite. */
function buildArches(def) {
  const g = new THREE.Group();
  for (let gy = 0; gy < TILES_H; gy++) {
    let run = [];
    for (let gx = 0; gx <= TILES_W; gx++) {
      const ch = gx < TILES_W ? def.tiles[gy][gx] : '#';
      if (ch === 'n') { run.push(gx); continue; }
      if (run.length) { g.add(buildArch(run, gy)); run = []; }
    }
  }
  return g;
}

function buildArch(run, gy) {
  const g = new THREE.Group();
  const w = run.length;
  const cx = run[0] + w / 2;
  const { x, z } = gridToWorld(cx, gy + 0.5);
  g.position.set(x, 0, z);

  const inner = w - 0.42;
  const r = inner / 2;
  const postH = Math.max(0.55, WALL_H * 0.52);
  const squash = w >= 3 ? 0.82 : 0.95;
  const top = postH + r * squash;

  // fond sombre (l'embrasure)
  g.add(mesh(roundedBox(inner, postH + r * squash * 0.9, 0.26, 0.05), clay(0x242a3b, { roughness: 0.95 }),
    { pos: [0, (postH + r * squash * 0.9) / 2, 0], cast: false }));
  const dark = new THREE.Mesh(new THREE.CircleGeometry(r, 20, 0, Math.PI), clay(0x242a3b, { roughness: 0.95 }));
  dark.position.set(0, postH, 0.001);
  dark.scale.y = squash;
  g.add(dark);

  // piédroits
  for (const sx of [-1, 1]) {
    g.add(mesh(roundedBox(0.34, top + 0.1, 0.92, 0.08), clay(PALETTE.stone),
      { pos: [sx * (r + 0.17), (top + 0.1) / 2, 0] }));
  }
  // voussure
  const arc = mesh(torusArc(r + 0.17, 0.18, Math.PI), clay(PALETTE.stone), { pos: [0, postH, 0] });
  arc.scale.set(1, squash, 1);
  arc.scale.z = 2.6;
  g.add(arc);

  // bandeau de mur au-dessus
  const bandH = 0.42;
  g.add(mesh(roundedBox(w + 0.1, bandH, 1, 0.08), clay(PALETTE.stone), { pos: [0, top + 0.26 + bandH / 2, 0] }));
  g.add(mesh(roundedBox(w + 0.24, 0.18, 1.14, 0.06), clay(PALETTE.stoneDark), { pos: [0, top + 0.26 + bandH + 0.08, 0] }));

  // clé de voûte dorée pour les grandes arches
  if (w >= 3) {
    const key = mesh(roundedBox(0.4, 0.4, 0.26, 0.05), clay(PALETTE.gold, { emissive: 0xa86a00, emissiveIntensity: 0.3 }),
      { pos: [0, top + 0.5, 0.42], rot: [0, 0, Math.PI / 4] });
    g.add(key);
  }
  return g;
}

/* ----------------------------------------------------------- décors */
function buildProps(def, animated, lights) {
  const g = new THREE.Group();
  for (const p of def.props || []) {
    const { x, z } = gridToWorld(p.x, p.y);
    let obj = null;
    switch (p.type) {
      case 'lantern': obj = buildLantern(lights); break;
      case 'banner': obj = buildBanner(p.color ?? PALETTE.cloth, animated); break;
      case 'planter': obj = buildPlanter(); break;
      case 'plant': obj = buildPlant(); break;
      case 'crystal': obj = buildCrystal(animated, lights); break;
    }
    if (!obj) continue;
    obj.position.set(x, 0, z);
    g.add(obj);
  }
  return g;
}

function buildLantern(lights) {
  const g = new THREE.Group();
  g.add(mesh(roundedBox(0.14, 0.14, 0.5, 0.05), clay(PALETTE.metal), { pos: [0, 1.5, 0.2] }));
  g.add(mesh(roundedBox(0.12, 0.42, 0.12, 0.04), clay(PALETTE.metal), { pos: [0, 1.32, 0.42] }));
  const glass = mesh(roundedBox(0.34, 0.44, 0.34, 0.1), clay(PALETTE.glow, { emissive: PALETTE.glow, emissiveIntensity: 1.5, roughness: 0.5 }),
    { pos: [0, 0.96, 0.42] });
  g.add(glass);
  g.add(mesh(cone(0.26, 0.2, 8), clay(PALETTE.metal), { pos: [0, 1.26, 0.42] }));
  const light = new THREE.PointLight(0xffaa33, 2.2, 5.5, 2);
  light.position.set(0, 0.96, 0.42);
  g.add(light);
  lights.push(light);
  return g;
}

function buildBanner(color, animated) {
  const g = new THREE.Group();
  g.add(mesh(roundedBox(0.7, 0.1, 0.12, 0.04), clay(PALETTE.metal), { pos: [0, 1.6, 0.42] }));
  const geo = new THREE.PlaneGeometry(0.58, 1.15, 2, 8);
  geo.userData.oneShot = true;
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    pos.setZ(i, Math.sin((y + 0.6) * 2.4) * 0.05);
  }
  geo.computeVertexNormals();
  const cloth = new THREE.Mesh(geo, clay(color, { roughness: 0.95, side: THREE.DoubleSide }));
  cloth.castShadow = true;
  cloth.position.set(0, 0.98, 0.44);
  g.add(cloth);
  // pointe triangulaire en bas
  const tip = mesh(cone(0.33, 0.3, 3), clay(color, { roughness: 0.95 }), { pos: [0, 0.3, 0.44], rot: [Math.PI, 0, Math.PI / 2] });
  tip.scale.set(1, 0.6, 0.12);
  g.add(tip);
  animated.push({ obj: cloth, kind: 'banner', phase: Math.random() * 6 });
  return g;
}

function leafCluster(scale = 1) {
  const g = new THREE.Group();
  const greens = [PALETTE.leaf, PALETTE.leafDark, 0x74d49b];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.random();
    const leaf = mesh(sphere(0.17 + Math.random() * 0.06, 12), clay(greens[i % 3]), {
      pos: [Math.cos(a) * 0.16, 0.16 + Math.random() * 0.22, Math.sin(a) * 0.16],
      rot: [Math.random() * 0.5, a, 0.4 + Math.random() * 0.4],
    });
    leaf.scale.set(0.55, 1.5, 0.55);
    g.add(leaf);
  }
  g.scale.setScalar(scale);
  return g;
}

function buildPlanter() {
  const g = new THREE.Group();
  g.add(mesh(roundedBox(0.86, 0.72, 0.86, 0.1), clay(PALETTE.pot), { pos: [0, 0.36, 0] }));
  g.add(mesh(roundedBox(0.95, 0.14, 0.95, 0.05), clay(PALETTE.stoneDark), { pos: [0, 0.72, 0] }));
  g.add(mesh(roundedBox(0.72, 0.1, 0.72, 0.04), clay(0x6b5a44), { pos: [0, 0.78, 0] }));
  const leaves = leafCluster(1.25);
  leaves.position.y = 0.78;
  g.add(leaves);
  return g;
}

function buildPlant() {
  const g = new THREE.Group();
  g.add(mesh(roundedBox(0.34, 0.2, 0.34, 0.07), clay(0x6b5a44), { pos: [0, 0.1, 0] }));
  const leaves = leafCluster(0.95);
  leaves.position.y = 0.16;
  g.add(leaves);
  return g;
}

function buildCrystal(animated, lights) {
  const g = new THREE.Group();
  g.add(mesh(roundedBox(0.8, 0.3, 0.8, 0.08), clay(PALETTE.stoneDark), { pos: [0, 0.15, 0] }));
  const geo = new THREE.OctahedronGeometry(0.34, 0);
  geo.userData.oneShot = true;
  const crystal = new THREE.Mesh(geo, clay(0xffc24b, { emissive: 0xff9500, emissiveIntensity: 0.9, roughness: 0.4 }));
  crystal.castShadow = true;
  crystal.position.y = 0.85;
  crystal.scale.y = 1.4;
  g.add(crystal);
  const light = new THREE.PointLight(0xffb347, 1.6, 6, 2);
  light.position.y = 0.9;
  g.add(light);
  lights.push(light);
  animated.push({ obj: crystal, kind: 'float', phase: Math.random() * 6, base: 0.85 });
  return g;
}

/** Animation continue des décors. */
export function animateProps(animated, time) {
  for (const a of animated) {
    if (a.kind === 'float') {
      a.obj.position.y = a.base + Math.sin(time * 1.6 + a.phase) * 0.09;
      a.obj.rotation.y = time * 0.7 + a.phase;
    } else if (a.kind === 'banner') {
      a.obj.rotation.z = Math.sin(time * 1.2 + a.phase) * 0.035;
      a.obj.rotation.x = Math.sin(time * 0.9 + a.phase) * 0.03;
    }
  }
}
