import * as T from 'three';
import { pulseEffects } from './pulsefx.js';
import { sentinel } from './sentinel.js';
import { floorAt, surfaceHit, orbitHit, visibleTarget } from './targeting.js';

const v = (x, y, z) => new T.Vector3(x, y, z);
const clamp = T.MathUtils.clamp;
const sight =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/><path d="M2 12h4m12 0h4M12 2v4m0 12v4"/></svg>';
const laser =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M3 17l11-11 4 4L7 21H3zm10-3 6-6m-3-3 3 3 2-5zM3 11l4-4m6 14 4-4"/></svg>';
// Shape short bursts of filtered noise for the impact and its tail.
// Reuse one mono buffer across rapid shots and disconnect every voice.
const noiseBuffers = new WeakMap();
const tails = new Set();
export function silenceImpacts() {
  for (const src of tails) src.stop();
  tails.clear();
}
function impactSound(ctx, kind) {
  let noise = noiseBuffers.get(ctx);
  if (!noise) {
    noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 2.5), ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = 2 * Math.random() - 1;
    noiseBuffers.set(ctx, noise);
  }
  function layer(delay, duration, attack, from, to, strength, band = false) {
    const src = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter(),
      env = ctx.createGain();
    const t = ctx.currentTime + delay;
    src.buffer = noise;
    filter.type = band ? 'bandpass' : 'lowpass';
    filter.Q.value = band ? 1.12 : 0.75;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + duration);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(strength, t + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter).connect(env).connect(ctx.destination);
    tails.add(src);
    src.onended = () => {
      tails.delete(src);
      src.disconnect();
      filter.disconnect();
      env.disconnect();
    };
    src.start(t, Math.random() * 0.23, duration);
  }
  if (kind === 'building') {
    layer(0, 1.6, 0.012, 680, 54, 0.62);
    layer(0, 0.38, 0.005, 4400, 570, 0.16, true);
    layer(0.39, 2.15, 0.43, 440, 99, 0.41);
    for (let i = 0; i < 5; i++)
      layer(0.42 + i * 0.18, 0.24, 0.016, 1300 + Math.random() * 1100, 370, 0.072, true);
  } else if (kind === 'water') {
    layer(0, 0.75, 0.025, 620, 88, 0.34);
    layer(0.036, 1.27, 0.19, 1370, 5800, 0.102, true);
  } else {
    layer(0, 0.61, 0.017, 720, 75, 0.35);
    layer(0.044, 0.48, 0.016, 2730, 430, 0.066, true);
  }
}

// Use the same opt-in cabin audio as the propulsion system.
export function plasmaSound(ctx, kind) {
  if (['building', 'water', 'ground', 'sand'].includes(kind)) impactSound(ctx, kind);
  const osc = ctx.createOscillator(),
    amp = ctx.createGain();
  const now = ctx.currentTime,
    fire = kind === 'fire',
    burst = kind === 'kill' || kind === 'building';
  const end = now + (fire ? 0.18 : burst ? 0.48 : 0.14);
  osc.type = fire ? 'triangle' : 'sine';
  osc.frequency.setValueAtTime(fire ? 1140 : burst ? 150 : 370, now);
  osc.frequency.exponentialRampToValueAtTime(fire ? 83 : 40, end);
  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.exponentialRampToValueAtTime(burst ? 0.13 : 0.069, now + 0.008);
  amp.gain.exponentialRampToValueAtTime(0.0001, end);
  osc.connect(amp).connect(ctx.destination);
  osc.onended = () => {
    osc.disconnect();
    amp.disconnect();
  };
  osc.start();
  osc.stop(end + 0.015);
}

export function arsenal(hud, reduced, audio, message, onLaunch) {
  const layer = document.createElement('div');
  layer.id = 'arsenal';
  layer.hidden = true;
  layer.innerHTML = `
    <div id="gunsight" hidden><i></i></div>
    <div id="weapons" class="glass" role="group" aria-label="Plasma cannon">
      <button id="drones" title="Launch or recall three target drones (0)" aria-pressed="false">${sight}<span>Drones</span><kbd>0</kbd></button>
      <button id="fire" title="Fire the pulse cannon (hold Enter or right-click)" aria-keyshortcuts="Enter">${laser}Fire<kbd>↵</kbd></button>
    </div>`;
  hud.prepend(layer);
  const $ = (s) => layer.querySelector(s);
  const fire = $('#fire'),
    mode = $('#drones'),
    reticle = $('#gunsight');
  const effect = pulseEffects(),
    drones = [],
    pending = [];
  let ready = false,
    spawn = false,
    queued = false,
    side = 1,
    cooldown = 0,
    clock = 0;
  let hold = null,
    lastShot = -10,
    mark = -10,
    targetTime = 0,
    score = 0;
  const report = () => {
    mode.setAttribute('aria-pressed', String(!!drones.length));
    mode.querySelector('span').textContent = drones.length ? 'End · ' + score + '/3' : 'Drones';
    mode.title = drones.length ? 'Recall target drones (0)' : 'Launch three target drones (0)';
    layer.dataset.score = String(score);
  };
  function release(id) {
    if (id === undefined || hold?.id === id) hold = null;
  }
  function cancel() {
    release();
    queued = false;
    fire.removeAttribute('data-firing');
  }
  function recall() {
    for (const d of drones) {
      d.rig.group.removeFromParent();
      d.rig.dispose();
      d.button.remove();
    }
    drones.length = 0;
    spawn = false;
    report();
  }
  function clear() {
    cancel();
    recall();
    pending.length = 0;
    delete layer.dataset.impact;
    effect.clear();
    cooldown = 0;
    lastShot = mark = -10;
    reticle.hidden = true;
  }
  function enable(on) {
    if (!on && ready) clear();
    ready = on;
    layer.hidden = !on;
  }
  function start(id, x, y, enemy) {
    if (!ready) return;
    hold = { id, x, y, enemy };
    queued = hold;
  }
  function bind(el, drone) {
    el.onpointerdown = (e) => {
      if (e.button !== 0 && !(drone && e.button === 2)) return;
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      start(e.pointerId, null, null, drone);
    };
    el.oncontextmenu = (e) => e.preventDefault();
    el.onlostpointercapture = (e) => release(e.pointerId);
    el.onpointerup = el.onpointercancel = (e) => release(e.pointerId);
    el.onclick = (e) => {
      if (e.detail === 0 && !e.pointerType) {
        start('click', null, null, drone);
        release('click');
      }
    };
  }
  bind(fire);
  function toggle() {
    if (!ready) return;
    if (drones.length || spawn) {
      clear();
      message('Drones recalled');
      return;
    }
    score = 0;
    spawn = true;
    onLaunch();
    message('Target drones · Hold Enter or tap a target');
  }
  mode.onpointerdown = (e) => e.preventDefault();
  mode.onclick = toggle;
  let previousSeat, previousRatio;
  function launch(scene, cam, site, first) {
    previousSeat = first;
    previousRatio = cam.aspect;
    spawn = false;
    targetTime = clock;
    const right = v(1, 0, 0).applyQuaternion(cam.quaternion);
    const up = v(0, 1, 0).applyQuaternion(cam.quaternion);
    const ahead = cam.getWorldDirection(v());
    const tan = Math.tan(T.MathUtils.degToRad(cam.fov / 2));
    const portrait = cam.aspect < 0.83;
    const baseDepth = site ? 27 : Math.max(27, (27 * 0.51) / tan);
    const rows = portrait
      ? first
        ? [0.27, 0.34, 0.22]
        : [-0.08, -0.11, 0.12]
      : first && innerHeight < 480
        ? [0.12, 0.41, 0.22]
        : [0.31, 0.14, 0.09];
    for (let i = 0; i < 3; i++) {
      const depth = baseDepth * (i === 0 ? 1 : i === 1 ? 1.37 : 1.54);
      const shift = i === 0 ? 0 : i === 1 ? -1 : 1;
      const span = Math.min((portrait ? 0.55 : 0.345) * cam.aspect, 0.77) * depth * tan;
      const anchor = cam.position
        .clone()
        .addScaledVector(ahead, depth)
        .addScaledVector(right, shift * span)
        .addScaledVector(up, rows[i] * depth * tan);
      if (site)
        anchor.y = Math.max(
          anchor.y,
          site.local.anchor.y + 0.72 + 1.8 * (i === 1),
          floorAt(site, anchor.x, anchor.z) + 3.6,
        );
      // Keep active models and in-flight damage events when reframing.
      if (drones[i]) {
        const d = drones[i];
        Object.assign(d, {
          anchor,
          right,
          up,
          ahead,
          span,
          pilot: site?.local.anchor.clone(),
          orbitScale: portrait ? 0.45 : 1,
        });
        continue;
      }
      const rig = sentinel();
      scene.add(rig.group);
      const button = document.createElement('button');
      button.className = 'drone';
      button.setAttribute('aria-label', 'Fire at drone ' + (i + 1));
      button.innerHTML = '<i></i><span><b></b><b></b><b></b></span>';
      layer.insertBefore(button, layer.firstChild);
      const d = {
        rig,
        anchor,
        right,
        up,
        ahead,
        span,
        button,
        hp: 3,
        flash: 0,
        phase: i * 2.9,
        visible: false,
        pilot: site?.local.anchor.clone(),
        orbitScale: portrait ? 0.45 : 1,
      };
      bind(button, d);
      drones.push(d);
    }
    report();
  }
  function moveDrones(dt, cam, site) {
    const t = clock - targetTime;
    const k = reduced ? 0.43 : 1;
    const view = cam.getWorldDirection(v());
    for (const d of drones) {
      if (d.hp === 0) continue;
      const { group } = d.rig,
        p = group.position;
      const a = d.phase + t * 0.88;
      if (site) {
        // Keep pace with the pilot, even in fast low-level passes.
        d.anchor.add(site.local.anchor).sub(d.pilot);
        d.pilot.copy(site.local.anchor);
      }
      p.copy(d.anchor)
        .addScaledVector(d.right, k * Math.min(3, d.span * 0.18) * Math.sin(a))
        .addScaledVector(d.up, k * 1.14 * d.orbitScale * Math.sin(a * 1.36 + 0.56))
        .addScaledVector(d.ahead, k * 2.15 * Math.cos(0.75 * a));
      if (site) p.y = Math.max(p.y, floorAt(site, p.x, p.z) + 2.4);
      group.lookAt(cam.position);
      group.rotateZ(0.11 * k * Math.cos(a));
      d.flash = Math.max(0, d.flash - dt * 4.3);
      d.rig.update(t, d.hp / 3, d.flash);
      const delta = p.clone().sub(cam.position);
      const depth = delta.dot(view);
      const project = p.clone().project(cam);
      d.u = ((project.x + 1) * innerWidth) / 2;
      d.v = ((1 - project.y) * innerHeight) / 2;
      d.radius = clamp(
        (innerHeight * cam.projectionMatrix.elements[5] * 1.13) / Math.max(depth, 1),
        21,
        95,
      );
      d.visible = depth > cam.near && Math.abs(project.x) < 0.96 && Math.abs(project.y) < 0.91;
      if (d.visible && site) {
        const distance = delta.length();
        d.visible = !surfaceHit(site, cam.position, delta.normalize(), Math.min(210, distance - 1));
      }
      d.button.hidden = !d.visible;
      if (d.visible) {
        const w = Math.round(d.radius * 2);
        d.button.style.cssText =
          'left:' +
          d.u +
          'px;top:' +
          d.v +
          'px;width:' +
          w +
          'px;height:' +
          Math.round(w * 0.64) +
          'px';
        d.button.dataset.hp = String(d.hp);
      }
    }
  }
  function step({ scene, ship, cam, site, catalog, first, dt, color }) {
    if (!ready || dt <= 0) return;
    if (!spawn && !drones.length && !hold && !queued && !pending.length && clock - lastShot > 1.75)
      return;
    clock += dt;
    cooldown = Math.max(0, cooldown - dt);
    cam.updateMatrixWorld();
    if (spawn) launch(scene, cam, site, first);
    else if (
      drones.length &&
      (first !== previousSeat || previousRatio < 0.83 !== cam.aspect < 0.83)
    ) {
      launch(scene, cam, site, first);
    }
    if (drones.length) moveDrones(dt, cam, site);
    const request = queued || hold;
    const manual = request?.x != null;
    const focus = {
      x: manual ? request.x : innerWidth * 0.5,
      y: manual ? request.y : innerHeight * 0.5,
      range: Math.hypot(innerWidth, innerHeight) * 0.415,
    };
    let lock = request?.enemy;
    if (!lock?.hp || !lock.visible) lock = visibleTarget(drones, focus, manual);
    for (const d of drones) d.button.classList.toggle('locked', lock === d);
    if (!lock && !manual && clock - lastShot > 0.46) {
      reticle.style.left = reticle.style.top = '50%';
    }
    if (request && cooldown <= 0) {
      queued = false;
      const tint = new T.Color(color).getHex();
      side *= -1;
      const start = first
        ? v(side * 0.59, -0.34, -1.65)
            .applyQuaternion(cam.quaternion)
            .add(cam.position)
        : v(1.5 * side, 0.31, -0.64)
            .multiplyScalar(ship.scale.x)
            .applyQuaternion(ship.quaternion)
            .add(ship.position);
      const ray = v((2 * focus.x) / innerWidth - 1, 1 - (2 * focus.y) / innerHeight, 0.5)
        .unproject(cam)
        .sub(cam.position)
        .normalize();
      const impact = lock
        ? {
            point: lock.rig.group.position.clone(),
            normal: cam.getWorldDirection(v()).negate(),
            enemy: lock,
          }
        : site
          ? surfaceHit(site, cam.position, ray)
          : orbitHit(cam.position, ray, catalog);
      const end = impact?.point || cam.position.clone().addScaledVector(ray, site ? 210 : 175);
      const duration = clamp(start.distanceTo(end) / 285, 0.17, 0.36);
      effect.shoot(scene, start, end, duration, tint, reduced);
      if (impact) pending.push({ ...impact, time: clock + duration, tint });
      audio('fire');
      cooldown = 0.29;
      lastShot = clock;
      if (manual) {
        reticle.style.left = focus.x + 'px';
        reticle.style.top = focus.y + 'px';
      } else if (!lock) {
        reticle.style.left = reticle.style.top = '50%';
      }
    }
    for (let i = pending.length - 1; i >= 0; i--) {
      const q = pending[i];
      if (clock < q.time) continue;
      pending.splice(i, 1);
      if (q.enemy) {
        const d = q.enemy;
        if (!d.hp) continue;
        q.point.copy(d.rig.group.position);
        d.hp--;
        d.flash = reduced ? 0.25 : 1;
        d.button.dataset.hp = String(d.hp);
        q.kind = d.hp ? 'drone' : 'kill';
        mark = clock;
        if (!d.hp) {
          d.rig.group.visible = false;
          d.button.hidden = true;
          score++;
          report();
          if (score === 3) {
            recall();
            cancel();
            message('3 / 3 destroyed · Press 0 to launch again');
          }
        }
      }
      const changed = !q.enemy && site?.impact(q);
      if (changed) {
        mark = clock;
        layer.dataset.impact = q.kind;
      }
      effect.hit(scene, q.point, q.normal, q.kind, q.tint, reduced);
      audio(q.kind);
    }
    effect.step(dt);
    if (clock - lastShot > 1.75 && lastShot >= 0) {
      effect.clear();
      lastShot = -10;
    }
    fire.toggleAttribute('data-firing', clock - lastShot < 0.16);
    reticle.hidden = (!drones.length && clock - lastShot > 1.2) || !!lock;
    reticle.classList.toggle('hit', clock - mark < 0.17);
  }
  return {
    enable,
    step,
    clear,
    start,
    tap(x, y) {
      if (ready) queued = { x, y };
    },
    release,
    cancel,
    toggle,
    move(id, x, y) {
      if (hold?.id === id) {
        hold.x = x;
        hold.y = y;
      }
    },
    conceal: (on) => effect.conceal(on),
    get active() {
      return ready;
    },
    get engaged() {
      return !!drones.length || spawn;
    },
  };
}
