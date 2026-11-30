/** Mini-HUD : vie, XP, sorts, arme, salle, or. */
import { WEAPONS, xpToNext } from '/shared/rules.js';

export function createHud(root) {
  const el = {
    hp: root.querySelector('#hp-fill'),
    hpText: root.querySelector('#hp-text'),
    xp: root.querySelector('#xp-fill'),
    xpText: root.querySelector('#xp-text'),
    level: root.querySelector('#level'),
    gold: root.querySelector('#gold'),
    room: document.querySelector('#room-coords'),
    roomName: document.querySelector('#room-name'),
    weapon: root.querySelector('#weapon-name'),
    skills: [...root.querySelectorAll('.skill')],
    weapons: root.querySelector('#weapon-list'),
    toast: document.querySelector('#toast'),
    status: document.querySelector('#net-status'),
    players: document.querySelector('#player-count'),
  };

  function setVitals(p) {
    const pct = Math.max(0, p.hp / p.maxHp) * 100;
    el.hp.style.width = `${pct}%`;
    el.hpText.textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;
    const need = xpToNext(p.level);
    el.xp.style.width = `${Math.min(100, (p.xp / need) * 100)}%`;
    el.xpText.textContent = `${p.xp} / ${need} XP`;
    el.level.textContent = p.level;
    el.gold.textContent = p.gold;
  }

  function setWeapon(id, owned) {
    const w = WEAPONS[id];
    el.weapon.textContent = `${w.icon} ${w.name}`;
    el.skills.forEach((node, i) => {
      const skill = w.skills[i];
      node.querySelector('.skill-name').textContent = skill.name;
      node.title = `${skill.name} — ${skill.desc} (${skill.cd}s)`;
      node.dataset.kind = skill.kind;
    });
    el.weapons.innerHTML = '';
    for (const id2 of owned) {
      const b = document.createElement('button');
      b.className = `weapon-chip${id2 === id ? ' active' : ''}`;
      b.textContent = WEAPONS[id2].icon;
      b.title = WEAPONS[id2].name;
      b.dataset.weapon = id2;
      el.weapons.appendChild(b);
    }
  }

  function setCooldowns(cds, nowSec) {
    el.skills.forEach((node, i) => {
      const end = cds[i] || 0;
      const total = node.dataset.total ? Number(node.dataset.total) : 1;
      const left = Math.max(0, end - nowSec);
      node.querySelector('.cd').style.height = `${Math.min(100, (left / total) * 100)}%`;
      node.querySelector('.cd-text').textContent = left > 0.05 ? left.toFixed(1) : '';
      node.classList.toggle('ready', left <= 0.05);
    });
  }

  function setCooldownTotals(weaponId) {
    el.skills.forEach((node, i) => { node.dataset.total = WEAPONS[weaponId].skills[i].cd; });
  }

  function setRoom(key, name) {
    el.room.textContent = `[${key}]`;
    el.roomName.textContent = name;
  }

  let toastTimer = null;
  function toast(text, kind = 'info') {
    el.toast.textContent = text;
    el.toast.className = `show ${kind}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.toast.className = ''; }, 2600);
  }

  function setStatus(s) {
    el.status.textContent = s === 'online' ? 'En ligne' : 'Reconnexion…';
    el.status.className = s;
  }

  function setPlayerCount(n) { el.players.textContent = n; }

  return { setVitals, setWeapon, setCooldowns, setCooldownTotals, setRoom, toast, setStatus, setPlayerCount, el };
}
