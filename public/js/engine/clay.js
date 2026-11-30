/** Fabrique de géométries/matériaux "argile" (clay toy-3D) — tout est mis en cache. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const geos = new Map();
const mats = new Map();

export function roundedBox(w, h, d, r = 0.07, seg = 3) {
  const radius = Math.min(r, w / 2.05, h / 2.05, d / 2.05);
  const key = `rb${w}|${h}|${d}|${radius}|${seg}`;
  if (!geos.has(key)) geos.set(key, new RoundedBoxGeometry(w, h, d, seg, radius));
  return geos.get(key);
}

export function cylinder(rt, rb, h, seg = 16) {
  const key = `cy${rt}|${rb}|${h}|${seg}`;
  if (!geos.has(key)) geos.set(key, new THREE.CylinderGeometry(rt, rb, h, seg));
  return geos.get(key);
}

export function sphere(r, seg = 20) {
  const key = `sp${r}|${seg}`;
  if (!geos.has(key)) geos.set(key, new THREE.SphereGeometry(r, seg, Math.max(8, seg / 2)));
  return geos.get(key);
}

export function torusArc(r, tube, arc = Math.PI) {
  const key = `to${r}|${tube}|${arc}`;
  if (!geos.has(key)) geos.set(key, new THREE.TorusGeometry(r, tube, 10, 24, arc));
  return geos.get(key);
}

export function cone(r, h, seg = 12) {
  const key = `co${r}|${h}|${seg}`;
  if (!geos.has(key)) geos.set(key, new THREE.ConeGeometry(r, h, seg));
  return geos.get(key);
}

/** Matériau mat type pâte à modeler. */
export function clay(color, { roughness = 0.85, metalness = 0, emissive = 0x000000, emissiveIntensity = 1, transparent = false, opacity = 1, side } = {}) {
  const key = `m${color}|${roughness}|${metalness}|${emissive}|${emissiveIntensity}|${transparent}|${opacity}|${side}`;
  if (!mats.has(key)) {
    mats.set(key, new THREE.MeshStandardMaterial({
      color, roughness, metalness, emissive, emissiveIntensity,
      transparent, opacity, side: side ?? THREE.FrontSide,
    }));
  }
  return mats.get(key);
}

/** Raccourci maillage + ombres. */
export function mesh(geometry, material, { cast = true, receive = true, pos, rot, scale } = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = cast; m.receiveShadow = receive;
  if (pos) m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  if (scale) m.scale.set(scale[0], scale[1], scale[2]);
  return m;
}

/** Palette du jeu. */
export const PALETTE = {
  bg: 0xeef2f9,
  floorA: 0x6f8fd6,
  floorB: 0x7f9ce0,
  floorDark: 0x5a77bb,
  floorStep: 0xd9d4c8,
  stone: 0xe8e3d7,
  stoneDark: 0xd3cdbe,
  stoneShade: 0xbdb6a6,
  wood: 0x8b6a4a,
  metal: 0x3a3f4b,
  glow: 0xffaa00,
  leaf: 0x5fbf86,
  leafDark: 0x3f9c69,
  pot: 0xc9c2b2,
  cloth: 0x3b6bf0,
  skin: 0xffffff,
  gold: 0xffc24b,
};

/** Dégradé radial utilisé comme ombre de contact sous le plateau. */
export function softShadowTexture(size = 256) {
  const key = `shadowTex${size}`;
  if (geos.has(key)) return geos.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.1, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(90,110,160,0.38)');
  g.addColorStop(0.55, 'rgba(90,110,160,0.16)');
  g.addColorStop(1, 'rgba(90,110,160,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  geos.set(key, tex);
  return tex;
}

export function disposeGroup(group) {
  group.traverse((o) => {
    if (o.isMesh && o.geometry && o.geometry.userData?.oneShot) o.geometry.dispose();
  });
}
