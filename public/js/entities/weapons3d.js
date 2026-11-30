/** Modèles 3D des armes tenues en main. */
import * as THREE from 'three';
import { roundedBox, cylinder, sphere, torusArc, clay, mesh, PALETTE } from '../engine/clay.js';

export function buildWeapon(id) {
  const g = new THREE.Group();
  if (id === 'bow') {
    const arc = mesh(torusArc(0.26, 0.035, Math.PI * 1.1), clay(PALETTE.wood), { pos: [0, 0, 0], rot: [0, Math.PI / 2, -Math.PI * 0.55] });
    g.add(arc);
    const string = mesh(roundedBox(0.012, 0.5, 0.012, 0.005), clay(0xf0ece2), { pos: [0, 0, -0.02] });
    g.add(string);
    g.rotation.x = 0.2;
  } else if (id === 'staff') {
    g.add(mesh(cylinder(0.035, 0.045, 0.95, 10), clay(0x6b5a44), { pos: [0, 0, 0] }));
    const orb = mesh(sphere(0.12, 14), clay(0xb8a6ff, { emissive: 0x7f6bd8, emissiveIntensity: 1.1, roughness: 0.4 }), { pos: [0, 0.54, 0] });
    g.add(orb);
    g.add(mesh(torusArc(0.14, 0.03, Math.PI * 2), clay(PALETTE.gold), { pos: [0, 0.54, 0], rot: [Math.PI / 2, 0, 0] }));
  } else {
    // épée
    g.add(mesh(roundedBox(0.09, 0.62, 0.035, 0.015), clay(0xdfe6f2, { roughness: 0.45, metalness: 0.15 }), { pos: [0, 0.34, 0] }));
    g.add(mesh(roundedBox(0.26, 0.07, 0.09, 0.025), clay(PALETTE.gold), { pos: [0, 0.03, 0] }));
    g.add(mesh(roundedBox(0.06, 0.2, 0.06, 0.025), clay(0x4a4a58), { pos: [0, -0.1, 0] }));
    g.add(mesh(sphere(0.045, 10), clay(PALETTE.gold), { pos: [0, -0.21, 0] }));
  }
  return g;
}
