import * as T from 'three';
import { reefFish } from './reef-fish.js';
import { reefCoral } from './reef-coral.js';
import { waterLight } from './reef-light.js';
import { oceanWorld } from './ocean.js';

const { sin, cos, max, abs, PI } = Math;
const { clamp } = T.MathUtils;
const waves =
  '<svg fill="none" stroke="currentColor" stroke-width="1.6" width="22" height="22" viewBox="0 0 24 24"><path d="M2 7q2.5-3 5 0t5 0 5 0 5 0M2 12q2.5-3 5 0t5 0 5 0 5 0M2 17q2.5-3 5 0t5 0 5 0 5 0"/></svg>';
export function reefView({ renderer, exit, reduced, pilot }) {
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(58, innerWidth / innerHeight, 0.012, 85);
  const shadow = renderer.shadowMap.enabled;
  renderer.shadowMap.enabled = true;
  const corals = reefCoral(scene),
    fish = reefFish(scene),
    water = waterLight(scene);
  const targets = [...fish.targets, ...corals.targets];
  const ui = document.createElement('section');
  ui.id = 'lagoon';
  ui.setAttribute('aria-label', 'Coral reef dive');
  ui.innerHTML = `
   <div id="reef-veil" aria-hidden="true"></div>
   <div class="dive-header">
    <div class="dive-badge">${waves}<div><small>EARTH &nbsp; / &nbsp; INDO-PACIFIC</small><strong id="reef-location">Coral reef</strong></div></div>
    <div class="dive-actions">
      <button id="reef-pilot" class="glass">Fly ship</button>
      <button id="reef-exit" class="glass">Return <kbd>Esc</kbd></button>
    </div>
   </div>
   <div class="depth"><span id="reef-depth"></span><small>DEPTH</small></div>
   <div class="dive-touch"><button id="reef-swim">Swim</button><div><button id="reef-up" aria-label="Rise">↑</button><button id="reef-down" aria-label="Descend">↓</button></div></div>
   <div class="dive-footer">
    <div id="reef-notes" hidden><small id="reef-group"></small><div id="reef-name"></div><div id="reef-detail"></div></div>
    <div class="dive-nav glass">
      <button id="reef-free">Free swim</button><button id="reef-fish">Fish</button><button id="reef-coral">Corals</button>
      <button id="reef-prev" aria-label="Previous species">‹</button><button id="reef-next" aria-label="Next species">›</button>
    </div>
    <div class="dive-hint"></div>
   </div>`;
  document.body.append(ui);
  const get = (id) => ui.querySelector('#reef-' + id);
  const keys = new Set(),
    motion = new T.Vector3(),
    position = new T.Vector3();
  let t = 0,
    yaw = 0,
    pitch = 0,
    index = -1,
    zoom = 1,
    drag = null,
    following = false,
    spin = 0,
    side = 0;
  const holds = new Map();
  let ocean = null,
    veil = 0,
    selected = null;
  function leaveOcean() {
    ocean?.dispose();
    ocean = selected = null;
    veil = 0;
    get('veil').style.opacity = '0';
    get('location').textContent = 'Coral reef';
  }
  function enterOcean() {
    ocean = oceanWorld();
    ocean.drive.brake();
    ocean.drive.position.copy(position);
    ocean.drive.position.y -= 6;
    get('location').textContent = 'Open ocean';
    ui.querySelector('.dive-hint').textContent =
      'W A S D  Swim    ·    Q / E  Down / up    ·    Select wildlife    ·    F to return to reef';
    veil = 1;
  }
  function swim(dt, speed) {
    const p = ocean ? ocean.drive.position : position;
    p.addScaledVector(motion, dt * speed);
    if (!ocean) {
      // Glide above the two coral ridges when leaving the sandy channel.
      const ridge = 1 - T.MathUtils.smoothstep(p.z, 0.2, 2.7);
      const height = 2.6 * ridge * T.MathUtils.smoothstep(abs(p.x), 0.35, 1.95);
      p.y = clamp(p.y, 0.19 + height, 5.82);
      const distance = Math.hypot(p.x, p.z - 4);
      // A swimmer who stops short of the drop-off still has a clear view.
      veil = T.MathUtils.smoothstep(distance, 6.2, 7) * motion.length();
      if (distance >= 7) enterOcean();
    } else {
      veil = max(0, veil - dt * 1.85);
    }
    if (veil || get('veil').style.opacity !== '0') get('veil').style.opacity = String(veil);
    if (!ocean) return position;

    // The swimmer shares the streamed terrain and origin with the flight
    // controller but needs less clearance and never auto-dives or surfaces.
    const { position: eye, velocity, offset } = ocean.drive;
    if (abs(eye.x) > 1024 || abs(eye.z) > 1024) {
      const dx = -Math.round(eye.x / 512) * 512,
        dz = -Math.round(eye.z / 512) * 512;
      ocean.shift(dx, dz);
      eye.x += dx;
      eye.z += dz;
      offset.x -= dx;
      offset.z -= dz;
    }
    eye.y = clamp(eye.y, ocean.local.H(eye.x, eye.z) + 0.4, -0.18);
    velocity.copy(motion).multiplyScalar(speed);
    ocean.update(dt, t, yaw, 1, false);
    if (selected) {
      const { animal, generation, until } = selected;
      if (animal.generation !== generation || t > until) {
        selected = null;
        get('notes').hidden = true;
      } else {
        const distance = eye.distanceTo(animal.position);
        const detail =
          distance.toFixed(1) +
          ' m  ·  ' +
          (animal.alert > 0.25 ? 'Moving away' : animal.spec.calm);
        if (get('detail').textContent !== detail) get('detail').textContent = detail;
      }
    }
    return eye;
  }
  function visit(n) {
    leaveOcean();
    index = n === -1 ? -1 : (n + targets.length) % targets.length;
    following = index >= 0;
    zoom = 1;
    motion.setScalar(0);
    const animal = index < fish.targets.length;
    yaw = 0;
    pitch = following ? (animal ? 0.075 : 0.24) : -0.148;
    if (!following) position.set(0, 1.42, 4);
    for (const id of ['free', 'fish', 'coral'])
      get(id).setAttribute(
        'aria-pressed',
        String(id === (!following ? 'free' : animal ? 'fish' : 'coral')),
      );
    get('notes').hidden = !following;
    ui.classList.toggle('observing', following);
    if (following) {
      const item = targets[index];
      spin = animal ? item.root.rotation.y : -Math.sign(item.root.position.x) * 0.45;
      if (animal && cos(spin) < 0) spin += PI;
      side = spin - item.root.rotation.y;
      const count = animal ? fish.targets.length : corals.targets.length;
      get('group').textContent =
        (animal ? 'Reef fish' : 'Reef life') +
        '  /  ' +
        String(1 + (animal ? index : index - fish.targets.length)).padStart(2, '0') +
        ' of ' +
        String(count).padStart(2, '0');
      get('name').textContent = item.name;
      get('detail').textContent = item.detail;
    }
    ui.querySelector('.dive-hint').textContent = following
      ? 'Drag to orbit    ·    Scroll to zoom    ·    [ ] to browse    ·    F to swim'
      : 'W A S D  Swim    ·    Q / E  Down / up    ·    Drag to look    ·    Select a fish or coral';
  }
  function next(direction) {
    visit(
      index === -1
        ? direction > 0
          ? 0
          : targets.length - 1
        : (index + targets.length + direction) % targets.length,
    );
  }
  get('free').onclick = () => visit(-1);
  get('fish').onclick = () => visit(0);
  get('coral').onclick = () => visit(fish.targets.length);
  get('prev').onclick = () => next(-1);
  get('next').onclick = () => next(1);
  get('exit').onclick = exit;
  get('pilot').hidden = !pilot;
  get('pilot').onclick = pilot;
  function turn(dx, dy) {
    yaw += dx;
    pitch = clamp(pitch + dy, following ? -0.58 : -1.46, 1.46);
  }
  function pick(x, y) {
    if (ocean) {
      const animal = ocean.pick(cam, x, y);
      selected = animal ? { animal, generation: animal.generation, until: t + 6 } : null;
      get('notes').hidden = !animal;
      if (animal) {
        get('group').textContent = 'Ocean wildlife';
        get('name').textContent = animal.name;
        get('detail').textContent = animal.spec.calm;
      }
      return;
    }
    let best = -1,
      score = 1;
    for (const [i, item] of targets.entries()) {
      const p = item.root.position.clone().project(cam);
      if (p.z > 1 || p.z < 0) continue;
      const distance = Math.hypot(
        ((p.x + 1) * innerWidth) / 2 - x,
        ((1 - p.y) * innerHeight) / 2 - y,
      );
      const size = Math.max(
        20,
        (item.length * innerHeight * 0.48) / cam.position.distanceTo(item.root.position),
      );
      if (distance / size < score) {
        score = distance / size;
        best = i;
      }
    }
    if (best >= 0) visit(best);
  }
  ui.onpointerdown = (e) => {
    const b = e.target.closest('button');
    if (b) {
      const key = { 'reef-swim': 'KeyW', 'reef-up': 'KeyE', 'reef-down': 'KeyQ' }[b.id];
      if (key) {
        holds.set(e.pointerId, key);
        b.setPointerCapture(e.pointerId);
      }
      return;
    }
    if (!drag) {
      ui.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, d: 0 };
    }
  };
  ui.onpointermove = (e) => {
    if (e.pointerId !== drag?.id) return;
    const x = drag.x - e.clientX,
      y = drag.y - e.clientY;
    drag.d += abs(x) + abs(y);
    turn(x * 0.005, y * 0.004);
    drag.x = e.clientX;
    drag.y = e.clientY;
  };
  ui.onpointerup = (e) => {
    if (!following && e.pointerId === drag?.id && drag.d < 6) pick(e.clientX, e.clientY);
  };
  ui.onlostpointercapture = (e) => {
    holds.delete(e.pointerId);
    if (e.pointerId === drag?.id) drag = null;
  };
  ui.onwheel = (e) => {
    if (following) zoom = clamp(zoom * Math.exp(e.deltaY * 0.001), 0.68, 2.7);
    else if (ocean) ocean.drive.position.y -= 0.002 * e.deltaY;
    else position.y = clamp(position.y - 0.002 * e.deltaY, 0.2, 5.82);
    e.preventDefault();
  };
  const clear = () => {
    keys.clear();
    holds.clear();
    motion.setScalar(0);
    drag = null;
  };
  window.addEventListener('blur', clear);
  const held = (key) => keys.has(key) || [...holds.values()].includes(key);
  const axis = (a, b) => Number(held(a)) - Number(held(b));
  visit(-1);
  return {
    key(e, down) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (!down) {
        keys.delete(e.code);
        return;
      }
      keys.add(e.code);
      if (e.code.startsWith('Arrow')) e.preventDefault();
      if (e.repeat) return;
      if (e.code === 'Escape' || (e.shiftKey && e.code === 'KeyU')) return exit();
      if (e.code === 'KeyF') visit(following || ocean ? -1 : 0);
      if (e.code === 'BracketLeft') next(-1);
      if (e.code === 'BracketRight') next(1);
    },
    frame(dt) {
      t += dt * (reduced ? 0.52 : 1);
      cam.aspect = innerWidth / innerHeight;
      cam.fov = cam.aspect < 0.86 ? 72 : 58;
      turn(axis('ArrowLeft', 'ArrowRight') * dt * 1.55, axis('ArrowUp', 'ArrowDown') * dt * 1.35);
      if (!ocean) {
        fish.update(dt, t, cam);
        corals.update(dt, t);
        water.update(t);
      }
      if (following) {
        const { root, length } = targets[index],
          p = root.position.clone();
        const animal = index < fish.targets.length;
        if (animal) {
          const d = root.rotation.y + side - spin;
          spin += Math.atan2(sin(d), cos(d));
        }
        const a = spin + yaw;
        const dist = length * zoom * (animal ? 1.21 : 1.49) * max(1, 1 / cam.aspect);
        cam.position.set(
          p.x + dist * sin(a) * cos(pitch),
          max(0.09, p.y + dist * sin(pitch)),
          p.z + dist * cos(a) * cos(pitch),
        );
        p.y -= dist * (cam.aspect < 0.85 ? 0.115 : 0.041);
        cam.lookAt(p);
      } else {
        const dir = new T.Vector3(axis('KeyD', 'KeyA'), 0, axis('KeyS', 'KeyW')).applyEuler(
          new T.Euler(pitch, yaw, 0, 'YXZ'),
        );
        dir.y += axis('KeyE', 'KeyQ');
        motion.lerp(dir.clampLength(0, 1), 1 - Math.exp(-dt * 7));
        cam.position.copy(swim(dt, held('ShiftLeft') || held('ShiftRight') ? 3.2 : 1.21));
        if (!reduced) cam.position.y += 0.012 * sin(t * 1.22);
        cam.rotation.set(pitch, yaw, 0, 'YXZ');
      }
      const depth = max(0, (ocean ? 0 : 6) - cam.position.y).toFixed(1) + ' m';
      if (get('depth').textContent !== depth) get('depth').textContent = depth;
      cam.updateProjectionMatrix();
      renderer.render(ocean ? ocean.scene : scene, cam);
    },
    dispose() {
      window.removeEventListener('blur', clear);
      leaveOcean();
      fish.dispose();
      corals.dispose();
      water.dispose();
      scene.clear();
      ui.remove();
      renderer.shadowMap.enabled = shadow;
    },
  };
}
