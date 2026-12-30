import * as T from 'three';
import { habitatRoom } from './habitat-room.js';
import { passenger } from './passenger.js';
import { promenade, stepInside, showcase } from './deck.js';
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
  aquarium,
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
  <div id="bay-tabs" class="glass" role="group" aria-label="Ship decks">
    <button id="bay-people">People</button><button id="bay-wildlife">Wildlife</button><button id="bay-cargo">Cargo</button><button id="bay-aquarium">Aquarium</button>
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
        <button id="bay-release-all" title="Release all people and wildlife here. Equipment stays aboard."></button>
      </div>
    </div>
    <div id="bay-help"></div>
  </div>`;
  document.body.append(ui);
  const el = (id) => ui.querySelector('#' + id);
  const items = ledger.items;
  if (ledger.stones) items.push(['Stone', ledger.stones]);
  const decks = {
    people: ledger.passengers,
    wildlife: ledger.aboard,
    cargo: items.map(([label, count]) => ({ label, count })),
  };
  const all = [...decks.people, ...decks.wildlife];
  let tab = decks.people.some((r) => r.id === selected)
    ? 'people'
    : decks.wildlife.some((r) => r.id === selected)
      ? 'wildlife'
      : decks.people.length
        ? 'people'
        : decks.wildlife.length
          ? 'wildlife'
          : items.length
            ? 'cargo'
            : 'people';
  let roster = decks[tab],
    group = [],
    watchIndex = 0,
    wide = false,
    remaining = 0;
  const allButton = el('bay-release-all');
  for (const [id, records] of Object.entries(decks)) {
    const button = el('bay-' + id);
    button.textContent +=
      '  ' + (id === 'cargo' ? items.reduce((count, [, n]) => count + n, 0) : records.length);
    button.onclick = () => {
      if (field || tab === id) return;
      tab = id;
      roster = records;
      toggleFocus(false);
      show(0);
    };
  }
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
    if (tab === 'cargo' && rigs.length) {
      const display = rigs[0];
      yaw -= motion.x * dt * 1.9;
      display.sample.rotation.y = t * (reduced ? 0 : 0.19) - yaw;
      const elevation = clamp(0.29 - pitch, -0.13, 1.4);
      const d = max(1, 0.88 / cam.aspect) * 2.7;
      cam.position.set(0, display.height + d * sin(elevation), d * cos(elevation));
      cam.lookAt(0, display.height - 0.165, 0);
      cam.fov = damp(cam.fov, focus ? 28 : 50, 10, dt);
      room.update(dt, t);
      cam.updateProjectionMatrix();
      renderer.render(room.scene, cam);
      return;
    }
    const people = tab === 'people';
    const prior = position.clone();
    const a = atan2(position.x, position.z);
    if (people && focus && motion.length() > 0.16) toggleFocus(false);
    if (people) {
      rigs.forEach((r) => r.walk(dt, t));
      stepInside(position, focus ? cam.rotation.y : yaw, motion.x, motion.y, dt * speed, rigs);
    } else galleryStep(position, focus ? cam.rotation.y : a + yaw, motion.x, motion.y, dt * speed);
    phase += position.distanceTo(prior) * 2.04;
    cam.position.copy(position);
    if (!reduced) cam.position.y += 0.021 * sin(phase * 2) * motion.length();
    if (!people) rigs.forEach((rig, i) => stroll(rig, i, t, dt));
    if (focus && rigs.length) {
      if (people) {
        const person = rigs[0].root;
        // Keep a face readable from shoulder height, clear of other walkers.
        const angle = person.rotation.y + 0.66;
        cam.position.set(
          person.position.x + 1.63 * sin(angle),
          1.45,
          person.position.z + 1.63 * cos(angle),
        );
      }
      const leader = rigs[0],
        p = leader.root.position.clone();
      p.y += leader.airborne ? 0 : leader.height * (people ? 0.71 : 0.54);
      cam.lookAt(p);
      const goal = clamp(
        (2 *
          Math.atan(
            max(leader.height * (people ? 0.51 : 0.84), (leader.radius * 1.1) / cam.aspect) /
              max(1.45, p.distanceTo(cam.position)),
          ) *
          180) /
          Math.PI,
        people ? 6 : 17,
        64,
      );
      cam.fov = damp(cam.fov, goal, 9, dt);
    } else {
      cam.rotation.set(pitch, (people ? 0 : atan2(position.x, position.z)) + yaw, 0, 'YXZ');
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
    if (record?.id) choose(record.id);
    const people = tab === 'people',
      cargo = tab === 'cargo';
    tag('bay-heading', people ? 'Passenger deck' : cargo ? 'Cargo hold' : 'Living habitat');
    for (const key of Object.keys(decks))
      el('bay-' + key).setAttribute('aria-pressed', String(key === tab));
    pad.hidden = cargo;
    motion.setScalar(0);
    for (const rig of rigs) rig.dispose();
    rigs = people
      ? promenade(room.scene, roster, index)
      : cargo
        ? record
          ? [showcase(room.scene, record.label, ships[model][2])]
          : []
        : groupInRoom(room.scene, roster, index);
    yaw = 0;
    pitch = people ? -0.2 : 0;
    if (cam.aspect < 0.85 && rigs[0]?.radius > 3.5) {
      rigs[0].theta = -0.88;
      yaw = 0.125;
    }
    position.set(0, 1.66, people ? 10.74 : cam.aspect < 0.85 ? 13.25 : 10.6);
    cam.fov = cam.aspect < 0.85 ? 81 : 61;
    el('bay-warn').hidden = true;
    tag(
      'bay-source',
      record
        ? cargo
          ? 'Sample ' + (index + 1) + ' / ' + roster.length
          : (record.origin ? nameOf(record.origin) : 'Earlier save') +
            '  ·  No. ' +
            record.id +
            '  /  ' +
            roster.length +
            ' aboard'
        : 'No ' + tab + ' aboard',
    );
    tag('bay-title', record?.label || 'Ready for transport');
    tag(
      'bay-action',
      !record
        ? 'Fly low and use T → Absorb all.'
        : cargo
          ? record.count + ' stored · Rotate to inspect'
          : people
            ? rigs.length === 1
              ? 'Walking on deck'
              : rigs.length + ' walking on deck'
            : rigs.length > 1
              ? rigs.length + ' sharing this chamber'
              : rigs[0].airborne
                ? 'In flight'
                : 'Exploring the chamber',
    );
    for (const id of ['bay-prev', 'bay-next']) el(id).hidden = roster.length < 2;
    el('bay-focus').hidden = !record;
    allButton.hidden = !site || !all.length;
    allButton.textContent = 'Release all · ' + all.length;
    release.textContent = !record || cargo ? 'Back to ship' : site ? 'Release one' : 'Choose world';
    release.title = site ? 'Release this individual on ' + world.name : 'Land before releasing';
    if (cargo || !record) release.title = 'Return to your craft';
    tag(
      'bay-help',
      cargo
        ? 'Drag to rotate     ·     F to zoom     ·     [ ] to browse'
        : 'W A S D  Walk     ·     Drag to look     ·     Shift to run' +
            (record ? '     ·     F to focus' : '') +
            (site && all.length ? '     ·     Release all includes people and wildlife' : ''),
    );
  }
  function toggleFocus(on) {
    if (!on && focus && !field && tab === 'people') {
      yaw = cam.rotation.y;
      pitch = cam.rotation.x;
      position.copy(cam.position);
    }
    if (on) motion.setScalar(0);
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
    for (const id of ['bay-prev', 'bay-next']) el(id).hidden = group.length < 2;
    el('bay-tabs').hidden = allButton.hidden = true;
    wide = group.length > 1;
    el('bay-focus').hidden = false;
    toggleFocus(false);
    el('bay-exit').textContent = 'Return';
    tag('bay-craft', world.name + '   /   Surface');
    tag(
      'bay-heading',
      group.length > 1
        ? group.length + ' released' + (remaining ? ' · ' + remaining + ' still aboard' : '')
        : 'Field observation',
    );
    tag('bay-title', record.label);
    tag(
      'bay-source',
      nameOf(record.origin) +
        '  ·  ' +
        (stage.protected ? 'Life support active' : 'Native environment'),
    );
    tag('bay-action', stage.reaction);
    tag(
      'bay-help',
      group.length > 1
        ? 'Drag to orbit     ·     F for group or close view     ·     [ ] to follow individuals'
        : 'Drag to orbit     ·     F to focus     ·     Esc to return',
    );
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
    const near = max(3.2, radius * (focus ? 2.92 : 3.38));
    let distance = T.MathUtils.lerp(far, near, travel) * max(1, 0.92 / cam.aspect);
    let elevation = (group.length > 1 ? 0.4 : 0.235) + pitch;
    if (wide) {
      const bounds = new T.Box3();
      for (const { stage, point } of group) {
        bounds.expandByPoint(stage.root.position);
        if (!stage.arrived) bounds.expandByPoint(point);
      }
      bounds.getCenter(center);
      center.y += 0.8;
      const extent = bounds.getSize(new T.Vector3()).length() / 2;
      distance = max(8, (extent + 2.3) * 2.18) * max(1, 1 / cam.aspect);
      elevation = clamp(0.65 + pitch, 0.12, 1.5);
    }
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
    if (group.length > 1) {
      tag('bay-title', record.label + ' № ' + record.id);
      tag(
        'bay-source',
        (wide ? 'Group' : 'Following') +
          ' · ' +
          (watchIndex + 1) +
          ' / ' +
          group.length +
          '  ·  ' +
          (field.protected ? 'Life support active' : 'Native environment'),
      );
    }
    site.update(dt, clock, cam);
    renderer.render(site.env, cam);
  }
  function axis(a, b) {
    return Number(keys.has(a)) - Number(keys.has(b));
  }
  function aim(dx, dy) {
    if (!field && focus && tab !== 'cargo') toggleFocus(false);
    yaw += dx;
    pitch = clamp(pitch + dy, field ? -0.16 : -1.24, 1.16);
  }
  el('bay-exit').onclick = exit;
  el('bay-aquarium').onclick = aquarium;
  function browse(direction) {
    if (!field) return show(index + direction);
    if (group.length < 2) return;
    watchIndex = (watchIndex + direction + group.length) % group.length;
    const next = group[watchIndex];
    field = next.stage;
    record = next.record;
    spot = next.point;
    travel = field.arrived ? 1 : 0;
    azimuth = atan2(site.craft.position.x - spot.x, site.craft.position.z - spot.z);
    yaw = pitch = 0;
    if (record.person) azimuth = field.root.rotation.y - 0.21;
    wide = false;
    toggleFocus(true);
  }
  function focusView() {
    if (group.length > 1) {
      wide = focus;
      if (!wide && record.person) azimuth = field.root.rotation.y - 0.21;
    }
    toggleFocus(!focus);
  }
  el('bay-prev').onclick = () => browse(-1);
  el('bay-next').onclick = () => browse(1);
  el('bay-focus').onclick = focusView;
  function deploy(everyone) {
    if (field || (!everyone && !record?.id)) return exit();
    if (!site) return atlas();
    const selected = record?.id ? [record, ...all.filter((r) => r !== record)] : all;
    const result = site.field.launchAll(everyone ? selected : [record]);
    if (result.error) {
      el('bay-warn').hidden = false;
      tag('bay-warn', result.error);
      return;
    }
    group = result.group;
    remaining = result.remaining;
    observe();
    watch(group[0].stage, group[0].record, group[0].point);
    if (remaining) {
      el('bay-warn').hidden = false;
      tag('bay-warn', remaining + ' still aboard · Find more open ground');
    }
  }
  release.onclick = () => deploy(false);
  allButton.onclick = () => deploy(true);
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
      if (e.code === 'KeyF' && (record || field)) focusView();
      if (field ? group.length > 1 : roster.length > 1) {
        if (e.code === 'BracketLeft') browse(-1);
        if (e.code === 'BracketRight') browse(1);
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
