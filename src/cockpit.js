import * as T from 'three';
import { buildBridge } from './bridge.js';
import { paint, labelKey } from './instruments.js';

const parked = {
  boost: 'torch',
  align: 'front',
  orbit: 'day',
  minus: 'left',
  plus: 'right',
  cruise: 'weather',
  brake: 'cycle',
  skyrate: 'log',
  land: 'lift',
  camera: 'exit',
};
const lowKeys = { align: 'home', land: 'low', orbit: 'lift', skyrate: 'day' };
const labels = {
  dive: ['DIVE', 'Dive into the sea (B)'],
  surface: ['SURFACE', 'Rise to the surface (B)'],
  home: ['PAD', 'Return to the starting pad (R)'],
  low: ['LAND', 'Land here (B)'],
  left: ['◀', 'Look left'],
  right: ['▶', 'Look right'],
  front: ['FRONT', 'Face forward'],
  day: ['DAY / N', 'Switch day and night (N)'],
  torch: ['LAMP', 'Toggle the landing light (T)'],
  cycle: ['CYCLE', 'Run or pause local time'],
  weather: ['STORM', 'Toggle local weather'],
  lift: ['LIFT', 'Return to orbit (L)'],
  exit: ['EXIT', 'Step outside (C)'],
  log: ['LOG', 'Visit log (J)'],
  hangar: ['HANGAR', 'Change spacecraft (H)'],
  skyrate: ['TIME', 'Change sky clock speed (Y)'],
  dim: ['LIGHTS', 'Dim the instrument lighting'],
  audio: ['SOUND', 'Cabin sound'],
  help: ['HELP', 'Flight manual (?)'],
  cruise: ['CRUISE', 'Hold forward thrust'],
  brake: ['BRAKE', 'All stop (Space)'],
  align: ['ALIGN', 'Turn to face this world'],
  boost: ['BOOST', 'Toggle boost'],
  orbit: ['ORBIT', 'Toggle automatic orbit (O)'],
  atlas: ['ATLAS', 'Star atlas (M)'],
  land: ['LAND', 'Descend to the landing site (L)'],
  info: ['INFO', 'About this destination (I)'],
  camera: ['VIEW', 'Return to outside view (C)'],
  minus: ['−', 'Halve speed ([)'],
  plus: ['+', 'Double speed (])'],
};

export function cockpit(renderer, reduced, action, input, clickSound) {
  const box = document.querySelector('#deck');
  const caps = [],
    screens = [];
  let build = '',
    rig,
    dim = false,
    stamp = -1,
    roll = 0,
    accel = 0,
    previous;
  function reset() {
    input.x = input.y = input.z = 0;
    for (const b of box.querySelectorAll('[data-axis]')) b.release?.();
  }
  const button = (title) => {
    const b = document.createElement('button');
    b.title = title;
    b.setAttribute('aria-label', title);
    box.append(b);
    return b;
  };
  function key(name, d, cap) {
    const el = button(labels[name][1]);
    el.dataset.deck = name;
    el.onclick = () => {
      clickSound();
      if (name === 'dim') dim = !dim;
      else action(el.dataset.deck === 'exit' ? 'camera' : el.dataset.deck);
    };
    const k = { name, el, d, cap, z: cap.position.z, signature: '' };
    el.onpointerenter = () => (k.hover = true);
    el.onpointerleave = () => {
      k.hover = false;
      k.down = false;
    };
    el.onpointerdown = () => (k.down = true);
    el.onpointercancel = el.onpointerup = () => (k.down = false);
    caps.push(k);
  }
  function grip(axis, x, y, w, h, W, H) {
    const steering = axis === 'steer';
    const el = button(
      steering
        ? 'Drag to steer · release to centre'
        : 'Drag up for thrust, down to reverse · release to idle',
    );
    el.dataset.axis = axis;
    el.style.cssText =
      'left:' +
      (50 + ((x - w / 2) * 100) / W) +
      '%;top:' +
      (100 - ((y + h / 2) * 100) / H) +
      '%;width:' +
      (w * 100) / W +
      '%;height:' +
      (h * 100) / H +
      '%';
    let start;
    el.onpointerdown = (e) => {
      action(steering ? 'steer' : 'manual');
      el.setPointerCapture(e.pointerId);
      start = { x: e.clientX, y: e.clientY, id: e.pointerId };
    };
    el.onpointermove = (e) => {
      if (e.pointerId !== start?.id) return;
      const radius = el.offsetHeight * 0.32;
      const dx = T.MathUtils.clamp((e.clientX - start.x) / radius, -1, 1);
      const dy = T.MathUtils.clamp((e.clientY - start.y) / radius, -1, 1);
      if (steering) {
        input.x = dx;
        input.y = dy;
      } else input.z = dy;
    };
    el.release = el.onlostpointercapture = () => {
      start = null;
      if (steering) input.x = input.y = 0;
      else input.z = 0;
    };
    el.onkeydown = (e) => {
      if (e.code === 'Enter')
        action(
          steering ? (document.body.classList.contains('landed') ? 'front' : 'align') : 'cruise',
        );
    };
  }
  function sync(s) {
    const compact =
      innerWidth / innerHeight < 1.17 || (innerWidth < 740 && innerWidth / innerHeight < 1.45);
    const signature = [s.model, innerWidth, innerHeight].join('/');
    if (signature === build) return;
    build = signature;
    reset();
    rig?.dispose();
    box.replaceChildren();
    caps.length = screens.length = 0;
    rig = buildBridge(s.model, innerWidth / innerHeight, compact, key, grip, (kind, d) =>
      screens.push({ kind, d }),
    );
    box.style.setProperty('--tint', s.color);
    box.parentElement.style.setProperty(
      '--deck-height',
      compact
        ? Math.min((innerWidth * 375) / 720, innerHeight * 0.418) + 'px'
        : Math.min((innerWidth / 1600) * 235, innerHeight * 0.3) + 'px',
    );
    stamp = -1;
  }
  function draw(s) {
    sync(s);
    const { eye, room, scene, control, lever, sky, fill, spill, sun } = rig;
    const ease = 1 - Math.exp(-s.dt * 9);
    accel += (s.z - accel) * ease;
    roll += (s.x - roll) * ease;
    if (lever) lever.position.y = -accel * 82;
    control?.move(roll, s.stickY, s.fast);
    for (const reflection of rig.reflected) reflection.uniforms.brightness.value = dim ? 0.28 : 1;
    rig.film.uniforms.shade.value = dim ? 0.29 : 1;
    sky.intensity = dim ? 0.34 : 1.22;
    fill.intensity = dim ? 0.28 : 1.38;
    spill.intensity = dim ? 6800 : 50000;
    sun.position.copy(s.light).normalize().applyQuaternion(s.attitude.clone().invert());
    sun.intensity =
      (dim ? 0.58 : 2.15) *
      (s.ground || s.local ? T.MathUtils.smoothstep(s.light.y, -0.1, 0.14) : 1);
    scene.environment = s.map;
    scene.environmentIntensity = dim ? 0.21 : 0.79;
    scene.environmentRotation.setFromQuaternion(s.attitude.clone().invert());
    eye.position.x = reduced ? 0 : roll * 9;
    eye.position.y = rig.H / 2 + (reduced ? 0 : Math.sin(s.t * 1.57) * 1.9 + accel * 6);
    eye.position.z = rig.D + (reduced ? 0 : accel * 5);
    eye.rotation.z = reduced ? 0 : roll * 0.008;
    eye.updateMatrixWorld();
    room.updateMatrixWorld();
    const throttle = box.querySelector('[data-axis=throttle]');
    if (throttle && throttle.hidden !== !!s.ground) throttle.hidden = !!s.ground;
    const stick = box.querySelector('[data-axis=steer]');
    if (stick) {
      const hint = s.ground ? 'Drag to look around' : 'Drag to steer';
      if (stick.title !== hint) {
        stick.title = hint;
        stick.setAttribute('aria-label', hint);
      }
    }
    const active = {
      cycle: s.auto,
      weather: s.weather,
      torch: s.torch,
      cruise: s.cruise,
      orbit: s.orbit,
      dim,
      audio: s.audio,
      boost: s.fast,
    };
    for (const k of caps) {
      const { d, el, cap } = k;
      const name =
        k.name === 'land' && s.underwater
          ? 'surface'
          : k.name === 'land' && s.overWater
            ? 'dive'
            : s.local
              ? lowKeys[k.name] || k.name
              : s.ground
                ? k.name === 'cruise' && !s.air
                  ? 'info'
                  : parked[k.name] || k.name
                : k.name === 'land' && !s.canLand
                  ? 'info'
                  : k.name;
      if (name !== el.dataset.deck) {
        el.removeAttribute('aria-pressed');
        el.dataset.deck = name;
        el.title = labels[name][1];
        el.setAttribute('aria-label', el.title);
      }
      const on = !!active[name];
      if (name in active && el.getAttribute('aria-pressed') !== String(on))
        el.setAttribute('aria-pressed', String(on));
      const hover = k.hover || el.matches(':focus-visible');
      const legend = name === 'day' ? (s.daylight ? 'NIGHT' : 'DAY') : labels[name][0];
      const sign = [legend, on, hover, k.down, dim].join('/');
      if (k.signature !== sign) {
        k.signature = sign;
        cap.position.z = k.z - (k.down ? 5 : on ? 2 : 0);
        labelKey(d, legend, s.color, on, hover, k.down);
        d.mesh.material.color.setScalar(dim ? 0.54 : 1);
      }
      // Accessible DOM targets track the actual projections of the moving keys.
      const rect = new T.Box2();
      for (const x of [-1, 1])
        for (const y of [-1, 1]) {
          const pt = new T.Vector3(x * (d.w / 2 + 6), y * (d.h / 2 + 7), 0)
            .applyMatrix4(d.mesh.matrixWorld)
            .project(eye);
          rect.expandByPoint(
            new T.Vector2((1 + pt.x) * 0.5 * innerWidth, (1 - pt.y) * 0.5 * innerHeight),
          );
        }
      const css =
        'left:' +
        Math.round(rect.min.x) +
        'px;top:' +
        Math.round(rect.min.y) +
        'px;width:' +
        Math.round(rect.max.x - rect.min.x) +
        'px;height:' +
        Math.round(rect.max.y - rect.min.y) +
        'px';
      if (k.css !== css) {
        k.css = css;
        el.style.cssText = css;
      }
    }
    const state = [
      s.world,
      s.ground,
      s.local,
      s.guided,
      s.beam,
      s.condition,
      s.fast,
      s.cruise,
      s.orbit,
      s.gain,
      s.rate,
      dim,
    ].join('/');
    if (s.t - stamp > 0.075 || state !== previous) {
      for (const { d, kind } of screens) {
        paint(d, kind, s);
        d.mesh.material.color.setScalar(dim ? 0.42 : 1);
      }
      previous = state;
      stamp = s.t;
    }
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(scene, eye);
    renderer.autoClear = auto;
  }
  return { reset, draw };
}
