import * as T from 'three';
import { catalog } from './catalog.js';
import { V, bodies, globe, skyMesh, clamp, distLabel, distantModel } from './space.js';
import { flightTime } from './transfers.js';
import { icon } from './icons.js';

// Project the current ephemeris onto the ecliptic. Space orbits apart and
// let closely grouped targets slide along their tracks for a usable hit area.
const ring = [0.47, 0, 0.225, 0.35, 0.59, 0.715, 0.824, 0.914, 1, 0];
const sizes = [33, 15, 16, 25, 23, 47, 34, 29, 28, 52, 37, 23, 43, 31, 23, 48, 34, 55];
const pi = Math.PI;
const farPoints = [
  [-0.63, 0.47],
  [-0.28, 0.28],
  [0.51, 0.59],
  [0.48, -0.39],
  [0.81, -0.16],
  [-0.03, -0.68],
  [-0.75, -0.49],
  [0.01, 0.04],
];
const ex = bodies.earth.pos.clone().normalize();
const ey = ex.clone().cross(bodies.mars.pos).normalize().cross(ex).normalize();

export function arrangement(width, height, far) {
  const small = width < 680,
    short = height < 510;
  const top = short ? 49 : small ? 112 : 92,
    bottom = short ? 41 : small ? 105 : 96;
  const scale = clamp(Math.min(width / 1080, height / 725), 0.54, 1.58);
  const rx = width / 2 - Math.max(46, 67 * scale),
    ry = (height - top - bottom) / 2 - 42 * scale - 12;
  const mid = top + (height - top - bottom) / 2 - 10;
  const points = catalog.slice(far ? 10 : 0, far ? 18 : 10).map((b) => {
    const angle = Math.atan2(b.pos.dot(ey), b.pos.dot(ex)) + (small ? 1.4 : 2.47);
    const [fx, fy] = farPoints[b.i - 10] || [0, 0];
    return { b, angle, theta: angle, r: sizes[b.i] * scale, x: fx * rx, y: fy * ry };
  });
  function place(p) {
    const i = p.b.i;
    if (far || i === 9) return;
    if (i === 1) {
      const earth = points[0];
      p.x = earth.x + Math.cos(p.theta) * Math.max(69, 100 * scale);
      p.y = earth.y - Math.sin(p.theta) * Math.max(55, 78 * scale);
    } else {
      p.x = Math.cos(p.theta) * ring[i] * rx;
      p.y = -Math.sin(p.theta) * ring[i] * ry;
    }
  }
  // A deterministic search keeps the same silhouettes when the map reopens.
  const ordered = far ? points : [9, 0, 5, 6, 8, 7, 4, 3, 2, 1].map((i) => points[i]);
  for (const [idx, p] of ordered.entries()) {
    if (far || p.b.i === 9) continue;
    let best = Infinity,
      theta = p.angle;
    for (let j = -180; j <= 180; j++) {
      p.theta = p.angle + (j * pi) / 180;
      place(p);
      let score = Math.abs(j) * 0.095;
      score += Math.max(0, Math.abs(p.x) + Math.max(p.r, 35) - width / 2 + 3) * 10;
      score += Math.max(0, Math.abs(p.y) + p.r + 19 - (height - top - bottom) * 0.5) * 10;
      for (let k = 0; k < idx; k++) {
        const q = ordered[k],
          dx = Math.abs(p.x - q.x),
          dy = Math.abs(p.y - q.y);
        const w = Math.max(p.r + q.r + 20, small ? 66 : 91);
        const h = p.r + q.r + (small ? 33 : 55);
        const d = Math.hypot(dx / w, dy / h);
        score += Math.max(0, 1.12 - d) ** 2 * 1400 + 10 * Math.max(0, 1.65 - d);
      }
      if (score < best) {
        best = score;
        theta = p.theta;
      }
    }
    p.theta = theta;
    place(p);
  }
  if (far && small) {
    for (const [i, p] of points.entries()) {
      p.x = rx * [-0.73, 0.37, -0.62, -0.78, 0.43, -0.18, 0.73, 0.64][i];
      p.y = ry * [-0.94, -0.78, -0.31, 0.81, 0.97, 0.29, -0.13, 0.49][i];
    }
  }
  return { points, rx, ry, mid, scale };
}

export function systemView(renderer, go, back, reduced) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(23, 1, 1, 300000);
  const sky = skyMesh();
  scene.add(sky);
  const models = new Map();
  const tracks = new T.Group();
  scene.add(tracks);
  const orbitMat = new T.LineBasicMaterial({
    color: 0x8fbce7,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  });
  const orbitGeo = new T.BufferGeometry().setFromPoints(
    Array.from({ length: 240 }, (_, i) => V(Math.cos((i * pi) / 120), Math.sin((i * pi) / 120), 0)),
  );
  const pane = document.createElement('section');
  pane.id = 'overview';
  pane.hidden = true;
  pane.setAttribute('aria-label', 'Flight map');
  pane.innerHTML = `<div class="chart-targets"></div>
  <div class="chart-head">
    <button class="map-back glass">${icon('arrow')}<span>Flight</span></button>
    <div class="map-switch glass"><button>Solar System</button><button>Beyond</button></div>
    <div class="chart-scale">Schematic view</div>
  </div>
  <div class="chart-bottom"><div class="chart-near"></div>
    <div class="chart-zoom glass"><button aria-label="Zoom out">−</button><button title="Fit map">Fit</button><button aria-label="Zoom in">+</button></div></div>
  <div class="chart-instruct">Select a destination to fly there</div>`;
  document.body.append(pane);
  const get = (s) => pane.querySelector(s);
  const near = get('.chart-near'),
    targets = get('.chart-targets');
  const tabs = [...pane.querySelectorAll('.map-switch button')];
  const zooms = [...pane.querySelectorAll('.chart-zoom button')];
  let map,
    far = false,
    active = false,
    w,
    h,
    zoom = 1,
    panX = 0,
    panY = 0,
    start,
    entry,
    velocity,
    focus,
    current;
  const pointers = new Map();
  const distance = (b) => Math.max(0, b.pos.distanceTo(start) - (b.deep ? 0 : b.r));
  const seconds = (b) => Math.ceil(flightTime(b.pos.distanceTo(start), velocity));
  function marker(b) {
    let group = models.get(b.id);
    if (!group) {
      const copy = { ...b };
      group = b.deep ? distantModel(copy) : globe(copy);
      if (copy.disk && !b.deep) {
        const l = copy.disk.material.uniforms.sunDir.value;
        l.set(-0.84, 0.45, 0.64).normalize();
      }
      scene.add(group);
      models.set(b.id, group);
    }
    group.visible = true;
    return group;
  }
  function layout() {
    w = innerWidth;
    h = innerHeight;
    map = arrangement(w, h, far);
    camera.aspect = w / h;
    camera.position.z = (h * 0.5) / Math.tan((camera.fov * pi) / 360);
    camera.updateProjectionMatrix();
    tracks.clear();
    targets.replaceChildren();
    for (const m of models.values()) m.visible = false;
    for (const [i, t] of tabs.entries()) t.setAttribute('aria-pressed', String(!!i === far));
    for (const p of map.points) {
      const b = p.b;
      p.model = marker(b);
      if (!far && b.i !== 9) {
        p.line = new T.LineLoop(orbitGeo, orbitMat);
        tracks.add(p.line);
      }
      const btn = document.createElement('button');
      p.btn = btn;
      btn.className = 'map-object';
      btn.dataset.fly = b.id;
      const here = b === current;
      const label = here ? 'You are here' : distLabel(distance(b));
      btn.title = here ? 'Back to flight' : 'Fly to ' + b.name + ' · ' + seconds(b) + ' s';
      btn.setAttribute('aria-label', here ? b.name + ' · Return to flight' : btn.title);
      btn.classList.toggle('map-here', here);
      btn.innerHTML = '<span class="map-label">' + b.name + '<small>' + label + '</small></span>';
      targets.append(btn);
    }
    near.innerHTML = '<small>Nearest</small>';
    const list = catalog
      .filter((b) => b !== current && !b.star && !b.deep)
      .sort((a, b) => distance(a) - distance(b))
      .slice(0, 3);
    for (const b of list)
      near.insertAdjacentHTML(
        'beforeend',
        '<button class="glass" data-direct="' +
          b.id +
          '">' +
          b.name +
          '<span>' +
          seconds(b) +
          ' s</span></button>',
      );
  }
  function fit() {
    zoom = 1;
    panX = panY = 0;
  }
  function select(b) {
    if (b === current) back();
    else go(b);
  }
  function adjust(factor, x = innerWidth / 2, y = innerHeight / 2) {
    const old = zoom;
    zoom = clamp(zoom * factor, 0.73, 4.2);
    panX = ((panX - x + w / 2) * zoom) / old + x - w / 2;
    panY = ((panY - y + map.mid) * zoom) / old + y - map.mid;
    confine();
  }
  function confine() {
    panX = clamp(panX, -map.rx * zoom, map.rx * zoom);
    panY = clamp(panY, -map.ry * zoom, map.ry * zoom);
  }
  get('.map-back').onclick = back;
  tabs.forEach(
    (t, i) =>
      (t.onclick = () => {
        far = !!i;
        fit();
        layout();
      }),
  );
  zooms[0].onclick = () => adjust(0.78);
  zooms[1].onclick = fit;
  zooms[2].onclick = () => adjust(1.28);
  near.onclick = (e) => {
    const b = e.target.closest('[data-direct]');
    if (b) select(bodies[b.dataset.direct]);
  };
  pane.onwheel = (e) => {
    e.preventDefault();
    adjust(Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0018)), e.clientX, e.clientY);
  };
  let block = false;
  targets.onpointerdown = (e) => {
    if (e.button !== 0) return;
    e.target.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, motion: 0 });
    block = pointers.size > 1;
  };
  targets.onpointermove = (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y;
    p.motion += Math.hypot(dx, dy);
    if (p.motion > 5) block = true;
    if (pointers.size === 2) {
      const q = [...pointers.values()].find((q) => q !== p);
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      if (len > 1)
        adjust(
          Math.hypot(q.x - e.clientX, q.y - e.clientY) / len,
          (q.x + e.clientX) / 2,
          (q.y + e.clientY) / 2,
        );
    } else if (block) {
      panX += dx;
      panY += dy;
      confine();
    }
    p.x = e.clientX;
    p.y = e.clientY;
  };
  targets.onlostpointercapture =
    targets.onpointerup =
    targets.onpointercancel =
      (e) => pointers.delete(e.pointerId);
  targets.onclick = (e) => {
    const el = e.target.closest('[data-fly]');
    if (el && (!block || !e.detail)) select(bodies[el.dataset.fly]);
  };
  return {
    get active() {
      return active;
    },
    open(pos, body, speed, now) {
      active = true;
      pane.hidden = false;
      entry = now;
      start = pos.clone();
      velocity = speed;
      focus = document.activeElement;
      current = pos.distanceTo(body.pos) < body.r * 9 ? body : null;
      far = body.i > 9;
      fit();
      layout();
      if (focus?.matches(':focus-visible') && focus !== document.body)
        get('.map-back').focus({ preventScroll: true });
    },
    close() {
      active = false;
      pane.hidden = true;
      pointers.clear();
      focus?.focus({ preventScroll: true });
    },
    key(e) {
      if (['KeyZ', 'Escape'].includes(e.code)) back();
      if (e.code === 'Minus' || e.code === 'NumpadSubtract') adjust(0.8);
      if (e.code === 'Equal' || e.code === 'NumpadAdd') adjust(1.25);
      if (e.code === 'Digit0') fit();
    },
    render(now) {
      if (w !== innerWidth || h !== innerHeight) {
        fit();
        layout();
      }
      const t = (now - entry) / 1000,
        a = reduced ? 1 : T.MathUtils.smoothstep(t, 0, 0.47);
      const ratio = zoom * (1 + 0.38 * (1 - a));
      const cx = w / 2 + panX,
        cy = map.mid + panY;
      for (const p of map.points) {
        const b = p.b,
          x = cx + p.x * ratio,
          y = cy + p.y * ratio;
        const r = p.r * Math.pow(ratio, 0.69);
        p.model.position.set(x - w / 2, h / 2 - y, 0);
        p.model.scale.setScalar(r * (b.id === 'sgr' ? 0.56 : 1));
        if (!reduced && !b.deep) {
          const disk = p.model.children[0];
          disk.rotation.y = (b.i === 0 ? -3.26 : b.i * 0.8) + t * 0.046;
          disk.material.uniforms.t.value = t;
        }
        if (p.line) {
          const earth = map.points[0];
          const moon = b.i === 1;
          const rx = moon ? Math.max(69, 100 * map.scale) : map.rx * ring[b.i];
          const ry = moon ? Math.max(55, 78 * map.scale) : map.ry * ring[b.i];
          p.line.position.set(
            cx - w / 2 + (moon ? earth.x * ratio : 0),
            h / 2 - cy - (moon ? earth.y * ratio : 0),
            -1,
          );
          p.line.scale.set(rx * ratio, ry * ratio, 1);
        }
        p.btn.style.cssText =
          'left:' + x + 'px;top:' + y + 'px;--d:' + Math.max(36, r * 2 + 10) + 'px;';
      }
      renderer.render(scene, camera);
    },
  };
}
