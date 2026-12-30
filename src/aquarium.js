import * as T from 'three';
import { aquariumRoom } from './aquarium-room.js';
import { alienSpecies } from './xeno.js';
import { tankLife } from './tank-life.js';
import { oceans, seaNames, serial } from './marine-log.js';

const { sin, cos, atan2, hypot, min, max } = Math;
const { damp, clamp } = T.MathUtils;
const fishIcon = `<svg width="36" height="36" viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M5 14q10-12 22-1l5-4v11l-5-4Q15 27 5 14Zm12-5q7 5 0 11M4 26q4-3 9 0t9 0 10 0"/><circle cx="12" cy="14" r="1" fill="currentColor"/></svg>`;
const icons = {
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  focus: 'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  back: 'M4 12h16M11 5l-7 7 7 7',
  map: 'M2 7l6-3 8 3 6-3v13l-6 3-8-3-6 3ZM8 4v13m8-10v13',
};
const icon = (k) =>
  `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="${icons[k]}"/></svg>`;

export function aquariumView({
  renderer,
  craft,
  log,
  selected,
  choose,
  exit,
  wet,
  world,
  release,
  travel,
  habitat,
  reduced,
}) {
  const ui = document.createElement('section');
  ui.id = 'aquarium';
  ui.setAttribute('aria-label', 'Aquarium deck');
  // Show a representative of each species before filling the remaining lanes.
  const aboard = log.aboard,
    field = log.released;
  const first = new Set();
  const roster = [],
    rest = [];
  for (const a of aboard.slice().sort((a, b) => b.length - a.length)) {
    (first.has(a.kind) ? rest : roster).push(a);
    first.add(a.kind);
  }
  roster.push(...rest);
  ui.innerHTML = `
 <div class="aq-top">
   <div class="aq-heading">${fishIcon}<div><small id="aq-craft"></small><strong>Aquarium</strong></div></div>
   <div class="aq-links">
     <button id="aq-night" title="Dim the lights (N)"><svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M16 13A8 8 0 0 1 7 3a7.5 7.5 0 1 0 9 10Z"/></svg><span>Dim</span></button>
     <button id="aq-habitat">Habitat</button>
     <button id="aq-map" aria-expanded="false" aria-controls="aq-sites">${icon('map')} Oceans</button>
     <button id="aq-exit">${icon('back')} Return</button>
   </div>
 </div>
 <aside id="aq-sites" hidden><small>Choose a dive site</small>
 ${Object.keys(oceans)
   .map(
     (id) =>
       `<button id="aq-${id}"><span>${seaNames[id]}<small>${oceans[id][2]}${id === 'earth' ? '' : ' · 3 alien species · Imagined'}</small></span>${icon('right')}</button>`,
   )
   .join('')}
 <button id="aq-trench"><span>Mariana Trench<small>Earth · Challenger Deep</small></span>${icon('right')}</button>
 <div id="aq-field" hidden><small>Return to a released animal</small></div>
 </aside>
 <div id="aq-foot">
 <div id="aq-message" role="status"></div>
 <div id="aq-console">
  <div id="aq-readout">
   <button id="aq-prev" aria-label="Previous animal">${icon('left')}</button>
   <div><small id="aq-tag"></small><strong id="aq-name"></strong><select id="aq-choose" aria-label="Select an animal"></select><span id="aq-source"></span></div>
   <button id="aq-next" aria-label="Next animal">${icon('right')}</button>
  </div>
  <div id="aq-actions">
   <button id="aq-focus" aria-pressed="false" title="Track through glass (F)">${icon('focus')} Focus</button>
   <button id="aq-release">Release one</button>
   <button id="aq-all">Release all</button>
   <button id="aq-dive">Choose ocean ${icon('right')}</button>
  </div>
 </div>
 <div id="aq-help">W A S D &nbsp; Walk &nbsp; · &nbsp; Drag to look &nbsp; · &nbsp; Scroll to zoom &nbsp; · &nbsp; V &nbsp; Hide controls</div>
 </div>
 <div id="aq-walk" aria-label="Move"><i></i></div>`;
  document.body.append(ui);
  const el = (id) => ui.querySelector('#aq-' + id);
  const panel = el('sites');
  const picker = el('choose');
  picker.hidden = roster.length < 2;
  for (const a of roster) {
    const item = new Option(serial(a.id) + ' · ' + a.name, String(a.id));
    picker.add(item);
  }
  picker.onchange = () => {
    select(picker.selectedIndex);
    picker.blur();
  };
  el('craft').textContent = craft + '  /  ' + roster.length + ' aboard';
  el('exit').onclick = exit;
  el('habitat').onclick = habitat;
  function menu(show) {
    panel.hidden = !show;
    el('map').setAttribute('aria-expanded', String(show));
    keys.clear();
    stick.setScalar(0);
  }
  el('map').onclick = el('dive').onclick = () => menu(panel.hidden);
  for (const k of [...Object.keys(oceans), 'trench']) el(k).onclick = () => travel(k);
  for (const a of field.sort((a, b) => b.length - a.length)) {
    el('field').hidden = false;
    const b = document.createElement('button');
    b.id = 'aq-visit-' + a.id;
    const r = document.createElement('span');
    r.textContent = serial(a.id) + ' · ' + a.name;
    const h = document.createElement('small');
    h.textContent = seaNames[a.at.world] + ' · ' + a.at.depth.toFixed(1) + ' m';
    r.append(h);
    b.append(r);
    b.onclick = () => travel(a.at.world, a);
    el('field').append(b);
  }
  const scene = new T.Scene(),
    room = aquariumRoom(scene),
    life = tankLife(scene);
  const cam = new T.PerspectiveCamera(60, innerWidth / innerHeight, 0.04, 190);
  cam.rotation.order = 'YXZ';
  const eye = cam.position.set(0, 1.65, 8.3),
    motion = new T.Vector3(),
    axis = new T.Vector3(0, 1, 0);
  const keys = new Set(),
    stick = new T.Vector2(),
    delta = new T.Vector3();
  let index = max(
      0,
      roster.findIndex((r) => r.id === selected),
    ),
    animal = life.set(roster, roster[index]?.id);
  let t = 0,
    yaw = 0,
    pitch = 0.125,
    focus = false,
    zoom = 1,
    drag = null,
    walk = null,
    step = 0;
  let night = false;
  function dim(on) {
    night = on;
    el('night').setAttribute('aria-pressed', String(night));
  }
  el('night').onclick = () => dim(!night);
  function toggle(active) {
    focus = active && !!animal;
    el('focus').setAttribute('aria-pressed', String(focus));
    zoom = 1;
  }
  function display() {
    const r = roster[index];
    for (const id of ['prev', 'next']) el(id).hidden = roster.length < 2;
    el('focus').hidden = !r;
    el('release').hidden = !r || !wet;
    el('all').hidden = !wet || roster.length < 2;
    el('dive').hidden = !!r && wet;
    el('all').textContent = 'Release all · ' + roster.length;
    el('tag').textContent = r
      ? serial(r.id) + '  /  ' + (index + 1) + ' of ' + roster.length
      : 'Collection';
    el('name').textContent = r ? r.name : 'No animals aboard';
    el('source').textContent = r
      ? (alienSpecies[r.kind] ? 'Alien · ' : r.kind === 'drifter' ? 'Imagined · ' : '') +
        seaNames[r.source.world] +
        ' · ' +
        r.source.depth.toFixed(1) +
        ' m'
      : 'Choose a sea and select Absorb';
    if (r) {
      choose(r.id);
      picker.selectedIndex = index;
    }
    dim(
      ['drifter', 'jelly', 'lanternfish', 'angler', 'squid', 'amphipod', 'cucumber'].includes(
        r?.kind,
      ),
    );
    for (const a of life.animals)
      if (['whale', 'dolphin', 'shark', 'turtle'].includes(a.kind)) room.illuminate(a.root);
    el('message').textContent = !log.saved
      ? 'Session only · Local save unavailable'
      : wet && r
        ? world === 'earth'
          ? 'Release here · Earth waters'
          : 'Release here · ' + seaNames[world] + ' · Imagined ocean'
        : '';
  }
  display();
  function select(i) {
    if (!roster.length) return;
    index = (i + roster.length) % roster.length;
    animal = life.focus(roster[index].id);
    display();
    toggle(true);
  }
  el('prev').onclick = () => select(index - 1);
  el('next').onclick = () => select(index + 1);
  el('focus').onclick = () => toggle(!focus);
  function deploy(all) {
    if (!wet || !animal) return;
    const r = roster[index];
    const error = release(all ? [r, ...roster.filter((a) => a !== r)] : [r]);
    if (error) el('message').textContent = error;
    else exit();
  }
  el('release').onclick = () => deploy(false);
  el('all').onclick = () => deploy(true);
  const pick = new T.Raycaster();
  ui.onpointerdown = (e) => {
    if (e.target.closest('button,select,aside,#aq-console')) return;
    if (!panel.hidden) return menu(false);
    const id = e.pointerId;
    ui.setPointerCapture(id);
    if (e.target.closest('#aq-walk')) {
      const rect = el('walk').getBoundingClientRect();
      walk = { id, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      ui.onpointermove(e);
    } else drag = { id, x: e.clientX, y: e.clientY, total: 0 };
  };
  ui.onpointermove = (e) => {
    if (e.pointerId === walk?.id) {
      stick
        .set(e.clientX - walk.x, e.clientY - walk.y)
        .divideScalar(29)
        .clampLength(0, 1);
      el('walk').firstElementChild.style.transform =
        'translate(' + stick.x * 29 + 'px,' + stick.y * 29 + 'px)';
    } else if (e.pointerId === drag?.id) {
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      drag.total += hypot(dx, dy);
      drag.x = e.clientX;
      drag.y = e.clientY;
      if (drag.total > 4) {
        if (focus) toggle(false);
        yaw -= (dx * 0.004) / zoom;
        pitch = clamp(pitch - (dy * 0.004) / zoom, -1.52, 1.52);
      }
    }
  };
  ui.onpointerup = ui.onpointercancel = (e) => {
    if (walk?.id === e.pointerId) {
      stick.setScalar(0);
      walk = null;
      el('walk').firstElementChild.style.transform = '';
    }
    if (drag?.id !== e.pointerId) return;
    if (drag.total < 5 && e.type === 'pointerup') {
      pick.setFromCamera(
        { x: (2 * e.clientX) / innerWidth - 1, y: 1 - (2 * e.clientY) / innerHeight },
        cam,
      );
      let hit = pick.intersectObjects(
        life.animals.map((a) => a.root),
        true,
      )[0]?.object;
      while (hit && !hit.userData.id) hit = hit.parent;
      if (hit) select(roster.findIndex((r) => r.id === hit.userData.id));
      else if (ui.classList.contains('aq-hide')) ui.classList.remove('aq-hide');
    }
    drag = null;
  };
  ui.onwheel = (e) => {
    if (panel.hidden) zoom = clamp(zoom * Math.exp(-e.deltaY * 0.0017), 0.78, 4.2);
  };
  function reset() {
    keys.clear();
    stick.setScalar(0);
    drag = walk = null;
    el('walk').firstElementChild.style.transform = '';
  }
  window.addEventListener('blur', reset);
  const axisValue = (a, b) => Number(keys.has(a)) - Number(keys.has(b));
  return {
    key(e, down) {
      const k = e.code;
      if (!down) {
        keys.delete(k);
        return;
      }
      if (e.target === picker && k !== 'Escape') return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (k === 'Escape') return !panel.hidden ? menu(false) : exit();
      if (k === 'KeyV') {
        menu(false);
        ui.classList.toggle('aq-hide');
        return;
      }
      if (k === 'KeyM') return menu(panel.hidden);
      if (!panel.hidden) return;
      if (k === 'KeyN') return dim(!night);
      if (k === 'KeyF') return toggle(!focus);
      if (k === 'BracketLeft') return select(index - 1);
      if (k === 'BracketRight') return select(index + 1);
      keys.add(k);
    },
    frame(dt) {
      t += dt;
      life.update(dt, t);
      const turn = axisValue('ArrowLeft', 'ArrowRight'),
        look = axisValue('ArrowUp', 'ArrowDown');
      if ((turn || look) && focus) toggle(false);
      yaw += turn * dt * 1.4;
      pitch = clamp(pitch + look * dt, -1.52, 1.52);
      const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 7 : 3.8;
      delta
        .set(axisValue('KeyD', 'KeyA') + stick.x, 0, axisValue('KeyS', 'KeyW') + stick.y)
        .clampLength(0, 1)
        .applyAxisAngle(axis, yaw)
        .multiplyScalar(speed);
      motion.lerp(delta, 1 - Math.exp(-12 * dt));
      eye.addScaledVector(motion, dt);
      eye.x = clamp(eye.x, -29, 29);
      eye.z = clamp(eye.z, 0.9, 10.5);
      step += motion.length() * dt;
      eye.y = 1.65 + (reduced ? 0 : sin(step * 3.2) * min(1, motion.length()) * 0.027);
      cam.aspect = innerWidth / innerHeight;
      let fov = cam.aspect < 0.85 ? 80 : 60;
      if (focus) {
        delta.subVectors(animal.position, eye);
        const target = atan2(-delta.x, -delta.z);
        const factor = reduced ? 1 : 1 - Math.exp(-(cam.fov < 10 ? 30 : 12) * dt);
        yaw += atan2(sin(target - yaw), cos(target - yaw)) * factor;
        pitch += factor * (atan2(delta.y, hypot(delta.x, delta.z)) - pitch);
        fov = clamp(
          (2 * Math.atan((1.04 * animal.length) / delta.length() / min(1, cam.aspect)) * 180) /
            Math.PI,
          0.6,
          84,
        );
      }
      cam.fov = damp(cam.fov, clamp(fov / zoom, 0.45, 99), reduced ? 150 : 6, dt);
      cam.rotation.set(pitch, yaw, 0, 'YXZ');
      cam.updateProjectionMatrix();
      room.update(dt, t, eye, night);
      renderer.render(scene, cam);
      ui.dataset.walk = eye.x.toFixed(2) + ',' + eye.z.toFixed(2);
    },
    dispose() {
      window.removeEventListener('blur', reset);
      life.dispose();
      room.dispose();
      scene.clear();
      ui.remove();
    },
  };
}
