/** Scène, caméra orthographique isométrique, lumières et rendu. */
import * as THREE from 'three';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { PALETTE } from './clay.js';
import { TILES_W, TILES_H } from '/shared/world.js';

export function createScene(canvas, labelLayer) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const labels = new CSS2DRenderer({ element: labelLayer });

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.bg);

  // Caméra isométrique 45°, orthographique, fixe.
  const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, -60, 120);
  const ISO = 35.264 * Math.PI / 180;           // inclinaison isométrique réelle
  const dist = 40;
  camera.position.set(
    Math.cos(Math.PI / 4) * Math.cos(ISO) * dist,
    Math.sin(ISO) * dist,
    Math.sin(Math.PI / 4) * Math.cos(ISO) * dist,
  );
  camera.lookAt(0, 0, 0);

  /* ------------------------------------------------------------ lumières */
  const hemi = new THREE.HemisphereLight(0xffffff, 0xc2cde6, 0.75);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xfff0dd, 2.0);
  key.position.set(9, 14, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 4;
  key.shadow.bias = -0.0012;
  key.shadow.normalBias = 0.02;
  const half = Math.max(TILES_W, TILES_H) * 0.8;
  Object.assign(key.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 60 });
  key.shadow.camera.updateProjectionMatrix();
  scene.add(key);
  scene.add(key.target);

  const fill = new THREE.DirectionalLight(0xc9d8ff, 0.5);
  fill.position.set(-8, 7, -6);
  scene.add(fill);

  const rim = new THREE.DirectionalLight(0xffffff, 0.3);
  rim.position.set(-4, 3, 10);
  scene.add(rim);

  /* ------------------------------------------------------------ cadrage */
  let zoom = 1;
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    labels.setSize(w, h);
    // On cadre le plateau entier quelle que soit la fenêtre.
    const aspect = w / h;
    // largeur projetée du plateau en isométrique + marge pour le HUD
    const needW = (TILES_W + TILES_H) * Math.SQRT1_2 * 1.1;
    const needH = (TILES_W + TILES_H) * Math.SQRT1_2 * 0.62 + 5.5;
    let vw = needW, vh = needW / aspect;
    if (vh < needH) { vh = needH; vw = vh * aspect; }
    const offY = -vh * 0.06;                       // remonte le plateau au-dessus du HUD
    camera.left = -vw / 2 / zoom; camera.right = vw / 2 / zoom;
    camera.top = vh / 2 / zoom + offY; camera.bottom = -vh / 2 / zoom + offY;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  return { renderer, labels, scene, camera, keyLight: key, resize };
}

/** Conversion coordonnées grille ↔ monde (le plateau est centré sur l'origine). */
export function gridToWorld(gx, gy) {
  return { x: gx - TILES_W / 2, z: gy - TILES_H / 2 };
}
export function worldToGrid(x, z) {
  return { gx: x + TILES_W / 2, gy: z + TILES_H / 2 };
}
