/** Plaques flottantes : pseudo + barre de vie. */
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

export function createNameplate({ name, level, foe = false, height = 1.55 }) {
  const el = document.createElement('div');
  el.className = `plate ${foe ? 'foe' : 'ally'}`;
  el.innerHTML = `
    <div class="plate-name">${level != null ? `<span class="lv">${level}</span>` : ''}${escapeHtml(name)}</div>
    <div class="plate-bar"><i></i></div>`;
  const bar = el.querySelector('i');
  const nameEl = el.querySelector('.plate-name');
  const obj = new CSS2DObject(el);
  obj.position.y = height;
  return {
    object: obj,
    setHp(hp, maxHp) { bar.style.width = `${Math.max(0, Math.min(1, hp / maxHp)) * 100}%`; },
    setName(n, lv) { nameEl.innerHTML = `${lv != null ? `<span class="lv">${lv}</span>` : ''}${escapeHtml(n)}`; },
    dispose() { el.remove(); },
  };
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
