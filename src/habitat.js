import * as T from 'three';
import { habitatRoom } from './habitat-room.js';
import { passenger } from './passenger.js';
import { ships } from './craft.js';
import { catalog } from './catalog.js';
const { sin, cos, hypot, atan2, min, max } = Math;
const { clamp, damp, smoothstep } = T.MathUtils;
const nameOf = (id) => catalog.find((b) => b.id === id)?.name || 'Unknown';
const tag = (id, text) => {
  const el = document.getElementById(id);
  if (el.textContent !== text) el.textContent = text;
};
const arrow = (side) =>
  `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="${side ? 'M6 3l5 5-5 5' : 'M10 3L5 8l5 5'}"/></svg>`;
const sight =
  '<svg width="18" height="18" viewBox="0 0 20 20" stroke="currentColor" fill="none" stroke-width="1.5"><path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4"/><circle cx="10" cy="10" r="3"/></svg>';
const wave =
  '<svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><ellipse cx="10" cy="15" rx="8" ry="3"/><path d="M10 13V2M6 9l4 4 4-4"/></svg>';

// Multiple occupants share the chamber in separated lanes. The largest animals
// need the entire turning circle. Any occupant can be brought to the foreground.
function groupInRoom(scene, roster, index) {
  const selected = roster[index];
  if (!selected) return [];
  const rigs = [];
  for (let i = 0; i < roster.length && rigs.length < 3; i++) {
    const r = roster[(index + i) % roster.length];
    if (i && ['Yutyrannus', 'Jetstream serpent'].includes(r.label)) continue;
    const rig = passenger(r.label, r.seed);
    if (i && (rig.radius > 2.2 || (rigs.length === 2 && rigs[1].radius + rig.radius > 4.05))) {
      rig.dispose();
      continue;
    }
    rig.root.traverse((o) => {
      if (o.isMesh) o.castShadow = o.receiveShadow = true;
    });
    scene.add(rig.root);
    rigs.push(rig);
    if (rig.radius > 3.5) break;
  }
  return rigs;
}
function stroll(rig, i, t, dt) {
  const { root, radius, airborne, hoverHeight } = rig;
  const large = radius > 3.5;
  const range = large ? 2.32 : i ? 1.47 : radius > 2.5 ? 2.4 : 2.82;
  const tempo = (airborne ? 1.74 : large ? 1.03 : 0.94) / range;
  const activity = airborne ? 0.95 : 0.66 + 0.33 * cos(0.86 * t + 2 * i);
  const speed = range * tempo * activity;
  rig.theta = (rig.theta ?? (i ? (i === 1 ? -1 : 1) : 0)) + tempo * activity * dt;
  const angle = rig.theta;
  const x = (i ? (i === 1 ? -4.15 : 4.15) : 0) + range * sin(angle);
  const z = (i ? -2.98 : large ? 0.36 : radius > 2.5 ? 1.55 : 2.45) + range * cos(angle);
  root.position.set(x, airborne ? hoverHeight + 0.22 * sin(1.56 * t + i) : 0, z);
  root.rotation.y = Math.PI / 2 + angle;
  rig.animate(dt, t, {
    speed,
    effort: min(1, speed * 0.54),
    alert: 0.3 + 0.25 * sin(t * 0.74 + i),
    day: 0.86,
  });
}

// Movement relative to the eye with radial collision against glass and hull.
export function galleryStep(position, heading, x, z, step) {
  position.x += (cos(heading) * x + sin(heading) * z) * step;
  position.z += (-sin(heading) * x + cos(heading) * z) * step;
  const radius = hypot(position.x, position.z);
  if (radius < 1e-5) {
    position.z = 9.6;
    return;
  }
  const scale = clamp(radius, 9.62, 13.42) / radius;
  position.x *= scale;
  position.z *= scale;
}

export function habitatView({
  renderer,
  model,
  world,
  site,
  ledger,
  selected,
  reduced,
  exit,
  choose,
  observe,
  atlas,
  existing,
}) {
  const cam = new T.PerspectiveCamera(61, innerWidth / innerHeight, 0.045, 400);
  const shadow = renderer.shadowMap.enabled;
  renderer.shadowMap.enabled = true;
  const ui = document.createElement('section');
  ui.id = 'habitat';
  ui.setAttribute('aria-label', 'Habitat deck');
  ui.innerHTML = `
  <div class="bay-top">
    <div><small id="bay-craft"></small><div id="bay-heading"></div></div>
    <button id="bay-exit" class="glass">Return <kbd>Esc</kbd></button>
  </div>
  <div id="bay-warn" role="status" hidden></div>
  <div class="bay-bottom">
    <div id="bay-stick"><i></i></div>
    <div class="bay-console glass">
      <div class="bay-data"><small id="bay-source"></small>
      <div id="bay-title"></div><div id="bay-action"></div></div>
      <div class="bay-options">
        <button id="bay-prev" aria-label="Previous occupant">${arrow(false)}</button>
        <button id="bay-next" aria-label="Next occupant">${arrow(true)}</button>
        <button id="bay-focus" title="Focus view (F)" aria-label="Focus view" aria-pressed="false">${sight}</button>
        <button id="bay-release"></button>
      </div>
    </div>
    <div id="bay-help"></div>
  </div>`;
  document.body.append(ui);
  const el = (id) => ui.querySelector('#' + id);
  const roster = ledger.aboard;
  const keys = new Set(),
    motion = new T.Vector2(),
    stick = new T.Vector2(),
    position = new T.Vector3(0, 1.66, 10.6);
  let index = Math.max(
      0,
      roster.findIndex((q) => q.id === selected),
    ),
    t = 0,
    phase = 0,
    focus = false,
    yaw = 0,
    pitch = 0,
    look = null,
    thumb = null;
  let rigs = [],
    room,
    field,
    record,
    spot,
    azimuth = 0,
    travel = 0,
    initialHeight = 0;
  const release = el('bay-release'),
    pad = el('bay-stick');
  function frameRoom(dt) {
    const inputX = axis('KeyD', 'KeyA') + stick.x,
      inputZ = axis('KeyS', 'KeyW') + stick.y;
    const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 6.2 : 3.55;
    motion.lerp(new T.Vector2(inputX, inputZ).clampLength(0, 1), 1 - Math.exp(-dt * 13));
    const prior = position.clone();
    const a = atan2(position.x, position.z);
    galleryStep(position, focus ? cam.rotation.y : a + yaw, motion.x, motion.y, dt * speed);
    phase += position.distanceTo(prior) * 2.04;
    cam.position.copy(position);
    if (!reduced) cam.position.y += 0.021 * sin(phase * 2) * motion.length();
    rigs.forEach((rig, i) => stroll(rig, i, t, dt));
    if (focus && rigs.length) {
      const leader = rigs[0],
        p = leader.root.position.clone();
      p.y += leader.airborne ? 0 : leader.height * 0.54;
      cam.lookAt(p);
      const goal = clamp(
        (2 *
          Math.atan(
            max(leader.height * 0.84, (leader.radius * 1.1) / cam.aspect) /
              max(2, p.distanceTo(position)),
          ) *
          180) /
          Math.PI,
        17,
        64,
      );
      cam.fov = damp(cam.fov, goal, 9, dt);
    } else {
      cam.rotation.set(pitch, atan2(position.x, position.z) + yaw, 0, 'YXZ');
      cam.fov = damp(cam.fov, cam.aspect < 0.85 ? 81 : 61, 9, dt);
    }
    room.update(dt, t);
    cam.updateProjectionMatrix();
    renderer.render(room.scene, cam);
  }
  function show(n) {
    index = roster.length ? (n + roster.length) % roster.length : 0;
    record = roster[index];
    t = 0;
    if (record) choose(record.id);
    for (const rig of rigs) rig.dispose();
    rigs = groupInRoom(room.scene, roster, index);
    yaw = 0;
    pitch = 0;
    if (cam.aspect < 0.85 && rigs[0]?.radius > 3.5) {
      rigs[0].theta = -0.88;
      yaw = 0.125;
    }
    position.set(0, 1.66, cam.aspect < 0.85 ? 13.25 : 10.6);
    cam.fov = cam.aspect < 0.85 ? 81 : 61;
    el('bay-warn').hidden = true;
    tag(
      'bay-source',
      record
        ? nameOf(record.origin) + '  ·  No. ' + record.id + '  /  ' + roster.length + ' aboard'
        : 'No animals aboard',
    );
    tag('bay-title', record?.label || 'Habitat ready');
    tag(
      'bay-action',
      record
        ? rigs.length > 1
          ? rigs.length + ' sharing this chamber'
          : rigs[0].airborne
            ? 'In flight'
            : 'Exploring the chamber'
        : 'Fly above wildlife, then use T → Next → Absorb.',
    );
    for (const id of ['bay-prev', 'bay-next']) el(id).hidden = roster.length < 2;
    el('bay-focus').hidden = !record;
    release.innerHTML = !record
      ? 'Back to ship'
      : site
        ? wave + 'Release on ' + world.name
        : 'Choose world';
    release.title = site
      ? 'Release this individual at a clear site below 35 m'
      : 'Land before releasing an animal';
    tag(
      'bay-help',
      'W A S D  Walk     ·     Drag to look     ·     Shift to run' +
        (record ? '     ·     F to focus' : ''),
    );
  }
  function toggleFocus(on) {
    focus = !!on;
    el('bay-focus').setAttribute('aria-pressed', String(focus));
  }
  function leaveRoom() {
    for (const rig of rigs) rig.dispose();
    rigs = [];
    room?.dispose();
    room = null;
  }
  function watch(stage, subject, point) {
    leaveRoom();
    record = subject;
    field = stage;
    spot = point;
    t = 0;
    travel = 0;
    look = null;
    thumb = null;
    pad.hidden = true;
    keys.clear();
    yaw = 0;
    pitch = 0;
    initialHeight = site.craft.position.y - point.y;
    azimuth = atan2(site.craft.position.x - point.x, site.craft.position.z - point.z);
    // Surface lighting includes a 1,750 m sky dome outside the short cabin frustum.
    cam.far = 3600;
    ui.classList.add('watching');
    el('bay-warn').hidden = true;
    for (const id of ['bay-prev', 'bay-next']) el(id).hidden = true;
    el('bay-focus').hidden = false;
    toggleFocus(false);
    el('bay-exit').textContent = 'Return';
    tag('bay-craft', world.name + '   /   Surface');
    tag('bay-heading', 'Field observation');
    tag('bay-title', record.label);
    tag(
      'bay-source',
      nameOf(record.origin) +
        '  ·  ' +
        (stage.protected ? 'Life support active' : 'Native environment'),
    );
    tag('bay-action', stage.reaction);
    tag('bay-help', 'Drag to orbit     ·     F to focus     ·     Esc to return');
    release.textContent = 'Resume exploring';
  }
  function frameField(dt, clock) {
    const root = field.root;
    const p = root.position.clone();
    const size = root.userData.collectible;
    const arrived = field.arrived;
    const radius = size.radius || 1.5;
    const delta = arrived ? 1 : 0;
    travel = damp(travel, delta, reduced ? 30 : 2.1, dt);
    const center = site.craft.position.clone().lerp(spot, 0.54);
    center.y += 0.62;
    p.y += size.offset ?? 0;
    center.lerp(p, travel);
    const view = azimuth + 1.18 - 0.52 * travel + yaw;
    const far = max(
      11,
      Math.abs(initialHeight) * 0.99,
      site.craft.position.distanceTo(spot) * 1.04,
    );
    const near = max(3.2, radius * (focus ? 2.35 : 3.38));
    const distance = T.MathUtils.lerp(far, near, travel) * max(1, 0.92 / cam.aspect);
    const elevation = 0.235 + pitch;
    cam.position.set(
      center.x + distance * sin(view) * cos(elevation),
      center.y + distance * sin(elevation),
      center.z + distance * cos(view) * cos(elevation),
    );
    const { x, z } = cam.position;
    const ground = site.b.giant ? 0 : site.isWater(x, z) ? -1.15 : site.H(x, z);
    cam.position.y = max(cam.position.y, ground + site.clearance(x, z) + 1.14);
    center.y -= 0.046 * distance;
    cam.lookAt(center);
    cam.fov = damp(cam.fov, focus ? 48 : 61, 8, dt);
    cam.updateProjectionMatrix();
    tag('bay-action', field.reaction);
    site.update(dt, clock, cam);
    renderer.render(site.env, cam);
  }
  function axis(a, b) {
    return Number(keys.has(a)) - Number(keys.has(b));
  }
  function aim(dx, dy) {
    yaw += dx;
    pitch = clamp(pitch + dy, field ? -0.16 : -1.24, 1.16);
    if (!field && focus) toggleFocus(false);
  }
  el('bay-exit').onclick = exit;
  el('bay-prev').onclick = () => show(index - 1);
  el('bay-next').onclick = () => show(index + 1);
  el('bay-focus').onclick = () => toggleFocus(!focus);
  release.onclick = () => {
    if (field || !record) return exit();
    if (!site) return atlas();
    const result = site.field.launch(record);
    if (result.error) {
      el('bay-warn').hidden = false;
      tag('bay-warn', result.error);
      return;
    }
    observe();
    watch(result.stage, record, result.point);
  };
  ui.onpointerdown = (e) => {
    if (e.target.closest('button')) return;
    if (pad.contains(e.target)) {
      thumb = e.pointerId;
      ui.setPointerCapture(e.pointerId);
      moveStick(e);
      return;
    }
    if (look) return;
    look = { id: e.pointerId, x: e.clientX, y: e.clientY };
    ui.setPointerCapture(e.pointerId);
  };
  function moveStick(e) {
    const box = pad.getBoundingClientRect();
    stick
      .set((e.clientX - box.x - box.width / 2) / 29, (e.clientY - box.y - box.height / 2) / 29)
      .clampLength(0, 1);
    pad.firstElementChild.style.transform =
      'translate(' + stick.x * 24 + 'px,' + stick.y * 24 + 'px)';
  }
  ui.onpointermove = (e) => {
    if (thumb === e.pointerId) return moveStick(e);
    if (e.pointerId !== look?.id) return;
    aim((look.x - e.clientX) * 0.005, (look.y - e.clientY) * 0.004);
    look.x = e.clientX;
    look.y = e.clientY;
  };
  ui.onlostpointercapture = (e) => {
    if (thumb === e.pointerId) {
      thumb = null;
      stick.setScalar(0);
      pad.firstElementChild.style.transform = '';
    }
    if (look?.id === e.pointerId) look = null;
  };
  const clear = () => {
    keys.clear();
    stick.setScalar(0);
    motion.setScalar(0);
  };
  window.addEventListener('blur', clear);
  cam.rotation.order = 'YXZ';
  if (existing) {
    const { stage, subject } = existing;
    watch(stage, subject, stage.root.position.clone());
    travel = 1;
  } else {
    room = habitatRoom({ renderer, model, accent: ships[model][2], world });
    tag('bay-craft', ships[model][0] + '   /   Deck 02');
    tag('bay-heading', 'Living habitat');
    show(index);
  }
  return {
    get outside() {
      return !!field;
    },
    key(e, down) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (!down) {
        keys.delete(e.code);
        return;
      }
      if (e.code === 'Escape' || (e.shiftKey && e.code === 'KeyH')) {
        e.preventDefault();
        exit();
        return;
      }
      if (e.code === 'Space' && e.target.closest('button')) return;
      if (e.code.startsWith('Arrow')) e.preventDefault();
      keys.add(e.code);
      if (e.repeat) return;
      if (e.code === 'KeyF' && (record || field)) toggleFocus(!focus);
      if (!field && roster.length > 1) {
        if (e.code === 'BracketLeft') show(index - 1);
        if (e.code === 'BracketRight') show(index + 1);
      }
    },
    frame(dt, clock) {
      t += dt;
      const dx = axis('ArrowLeft', 'ArrowRight'),
        dy = axis('ArrowUp', 'ArrowDown');
      if (dx || dy) aim(dx * dt * 1.65, dy * dt);
      cam.aspect = innerWidth / innerHeight;
      if (field) frameField(dt, clock);
      else frameRoom(dt);
    },
    dispose() {
      window.removeEventListener('blur', clear);
      leaveRoom();
      ui.remove();
      renderer.shadowMap.enabled = shadow;
    },
  };
}
