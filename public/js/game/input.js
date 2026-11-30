/** Clavier (ZQSD/WASD/flèches), souris (visée, clic-déplacement), sorts 1/2/3. */
import * as THREE from 'three';
import { worldToGrid } from '../engine/scene.js';

export function createInput(canvas, camera) {
  const keys = new Set();
  const state = {
    move: { x: 0, y: 0 },
    cursor: { x: 0, y: 0 },        // en coordonnées grille
    pointerDown: false,
    events: [],
  };

  const raycaster = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const ndc = new THREE.Vector2();
  const hit = new THREE.Vector3();

  const CODE_MOVE = {
    KeyW: [0, -1], KeyZ: [0, -1], ArrowUp: [0, -1],
    KeyS: [0, 1], ArrowDown: [0, 1],
    KeyA: [-1, 0], KeyQ: [-1, 0], ArrowLeft: [-1, 0],
    KeyD: [1, 0], ArrowRight: [1, 0],
  };

  addEventListener('keydown', (e) => {
    const active = document.activeElement;
    if (active && /^(INPUT|TEXTAREA)$/.test(active.tagName)) return;
    keys.add(e.code);
    if (e.code === 'Digit1' || e.code === 'Numpad1') state.events.push({ type: 'cast', skill: 0 });
    if (e.code === 'Digit2' || e.code === 'Numpad2') state.events.push({ type: 'cast', skill: 1 });
    if (e.code === 'Digit3' || e.code === 'Numpad3') state.events.push({ type: 'cast', skill: 2 });
    if (e.code === 'Tab' || e.code === 'KeyX') { e.preventDefault(); state.events.push({ type: 'cycleWeapon' }); }
    if (CODE_MOVE[e.code]) e.preventDefault();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  function updateCursor(e) {
    ndc.x = (e.clientX / innerWidth) * 2 - 1;
    ndc.y = -(e.clientY / innerHeight) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    if (raycaster.ray.intersectPlane(plane, hit)) {
      const g = worldToGrid(hit.x, hit.z);
      state.cursor.x = g.gx; state.cursor.y = g.gy;
    }
  }

  canvas.addEventListener('pointermove', updateCursor);
  canvas.addEventListener('pointerdown', (e) => {
    updateCursor(e);
    if (e.button === 0) {
      state.pointerDown = true;
      state.events.push({ type: 'moveTo', x: state.cursor.x, y: state.cursor.y });
    } else if (e.button === 2) {
      state.events.push({ type: 'cast', skill: 0 });
    }
  });
  addEventListener('pointerup', () => { state.pointerDown = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  function poll() {
    let mx = 0, my = 0;
    for (const code of keys) {
      const d = CODE_MOVE[code];
      if (d) { mx += d[0]; my += d[1]; }
    }
    const len = Math.hypot(mx, my);
    state.move.x = len ? mx / len : 0;
    state.move.y = len ? my / len : 0;
    const events = state.events;
    state.events = [];
    return { move: state.move, cursor: state.cursor, pointerDown: state.pointerDown, events };
  }

  return { poll, state };
}
