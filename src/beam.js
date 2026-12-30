// A top-down gimbal. The top of the disc points over the nose. A radial
// gesture changes tilt while the angle around the centre changes azimuth.
const limit = 76;
const arrows = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  Digit0: [0, 0],
};
const keypad = {
  Numpad4: [-1, 0],
  Numpad6: [1, 0],
  Numpad8: [0, -1],
  Numpad2: [0, 1],
  Numpad5: [0, 0],
};

export function beamControl(hud, look) {
  const box = document.createElement('aside');
  box.id = 'beam-controls';
  box.className = 'glass';
  box.hidden = true;
  box.setAttribute('aria-label', 'Light controls');
  box.innerHTML = `
    <button id="beam-toggle" aria-controls="beam-pad beam-reset beam-sliders" aria-expanded="true" title="Show or hide light controls">
      <span>Beam</span><output>0°</output>
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="m2 7 4-4 4 4" stroke="currentColor" fill="none" stroke-width="1.4"/></svg>
    </button>
    <button id="beam-pad" aria-describedby="beam-hint" title="Drag to aim. Up points forward. Hold K or Alt and use the arrows.">
      <svg viewBox="0 0 100 100" fill="none" aria-hidden="true">
        <circle cx="50" cy="50" r="48" stroke="currentColor" opacity=".36"/>
        <circle cx="50" cy="50" r="41" stroke="currentColor" stroke-dasharray="1.2 5.24" stroke-width="3" opacity=".6"/>
        <circle cx="50" cy="50" r="21" stroke="currentColor" opacity=".25"/>
        <path d="M50 12v76M12 50h76" stroke="currentColor" opacity=".4"/>
        <path d="m50 2-5 9 5-2 5 2z" fill="var(--a)"/>
        <path d="m46 95h8M5 46v8M95 46v8" stroke="currentColor" stroke-width="2"/>
        <line x1="50" y1="50" x2="50" y2="50" stroke="var(--a)" stroke-width="2"/>
        <circle id="beam-field" cx="50" cy="50" r="13" fill="var(--a)" opacity=".2"/>
        <circle id="beam-marker" cx="50" cy="50" r="6" fill="var(--a)" stroke="white" stroke-width="1.4"/>
      </svg>
    </button>
    <button id="beam-reset" title="Point straight down (K + 0)">
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" aria-hidden="true"><circle cx="6" cy="6" r="4"/><circle cx="6" cy="6" r="1"/><path d="M6 0v3m0 6v3M0 6h3m6 0h3"/></svg>
      Centre
    </button>
    <div id="beam-sliders">
      <label for="beam-power">Brightness<output id="power-level"></output></label>
      <input id="beam-power" type="range" min="5" max="100" step="1" value="82" aria-label="Brightness" title="Brightness (comma / period)">
      <label for="beam-size">Beam size<output id="size-level"></output></label>
      <input id="beam-size" type="range" min="0" max="100" step="1" value="55" aria-label="Beam size" title="Spot to flood (Shift + comma / period)">
    </div>
    <button id="beam-look" title="Switch between looking ahead and looking down">Look down</button>
    <span id="beam-hint">K + arrows to aim</span>`;
  hud.append(box);
  const pad = box.querySelector('#beam-pad'),
    toggle = box.querySelector('#beam-toggle'),
    angle = box.querySelector('output'),
    marker = box.querySelector('#beam-marker'),
    needle = box.querySelector('line'),
    field = box.querySelector('#beam-field'),
    brightness = box.querySelector('#beam-power'),
    size = box.querySelector('#beam-size'),
    vector = { x: 0, y: -1, z: 0 };
  // Only operator preferences persist. Never restore an active lamp or pilot input.
  const prefs = 'parallax-optics-v1';
  try {
    const saved = JSON.parse(localStorage.getItem(prefs));
    if (Number.isFinite(saved?.brightness)) brightness.value = saved.brightness;
    if (Number.isFinite(saved?.size)) size.value = saved.size;
  } catch {}
  function adjust(save) {
    vector.brightness = brightness.valueAsNumber / 100;
    vector.size = size.valueAsNumber / 100;
    const powerText = brightness.value + '%';
    const sizeText = size.value + '%';
    box.querySelector('#power-level').textContent = powerText;
    box.querySelector('#size-level').textContent = sizeText;
    brightness.setAttribute('aria-valuetext', powerText);
    size.setAttribute('aria-valuetext', sizeText + ' from spot to flood');
    for (const input of [brightness, size]) {
      const percent = (input.valueAsNumber - +input.min) / (+input.max - +input.min);
      input.style.setProperty('--level', 100 * percent + '%');
    }
    field.setAttribute('r', 7 + vector.size * 14);
    field.setAttribute('opacity', 0.08 + vector.brightness * 0.3);
    if (save)
      try {
        localStorage.setItem(
          prefs,
          JSON.stringify({ brightness: brightness.valueAsNumber, size: size.valueAsNumber }),
        );
      } catch {}
  }
  for (const control of [brightness, size]) {
    control.oninput = () => adjust(true);
    control.onpointerup = () => control.blur();
  }
  adjust(false);
  let x = 0,
    y = 0,
    drag = null;
  let revision = 0;
  function set(a, b, auto = false) {
    if (!auto) revision++;
    const r = Math.hypot(a, b);
    x = r < 0.035 ? 0 : a / Math.max(1, r);
    y = r < 0.035 ? 0 : b / Math.max(1, r);
    const radius = Math.hypot(x, y);
    const theta = (radius * limit * Math.PI) / 180;
    const scale = radius ? Math.sin(theta) / radius : 0;
    vector.x = x * scale;
    vector.y = -Math.cos(theta);
    vector.z = y * scale;
    const cx = 50 + x * 41,
      cy = 50 + y * 41;
    field.setAttribute('cx', cx);
    field.setAttribute('cy', cy);
    marker.setAttribute('cx', cx);
    marker.setAttribute('cy', cy);
    needle.setAttribute('x2', cx);
    needle.setAttribute('y2', cy);
    const degrees = Math.round(radius * limit);
    angle.textContent = degrees + '°';
    const bearing = (Math.round((Math.atan2(x, -y) * 180) / Math.PI) + 360) % 360;
    pad.setAttribute(
      'aria-label',
      'Aim searchlight. ' +
        (degrees
          ? degrees + ' degrees from vertical, ' + bearing + ' degrees clockwise from nose'
          : 'Straight down'),
    );
  }
  function point(e) {
    const rect = pad.getBoundingClientRect();
    set(
      ((e.clientX - rect.left) / rect.width - 0.5) / 0.41,
      ((e.clientY - rect.top) / rect.height - 0.5) / 0.41,
    );
  }
  function expand(on) {
    box.classList.toggle('compact', !on);
    toggle.setAttribute('aria-expanded', String(on));
  }
  pad.onpointerdown = (e) => {
    if (e.button !== 0 || drag !== null) return;
    drag = e.pointerId;
    pad.setPointerCapture(drag);
    point(e);
  };
  pad.onpointermove = (e) => {
    if (e.pointerId === drag) point(e);
  };
  pad.onlostpointercapture = (e) => {
    if (e.pointerId === drag) drag = null;
  };
  pad.onclick = (e) => {
    if (!e.detail && !e.pointerType) set(0, 0);
  };
  box.querySelector('#beam-reset').onclick = () => set(0, 0);
  toggle.onclick = () => expand(box.classList.contains('compact'));
  const lookButton = box.querySelector('#beam-look');
  lookButton.onclick = look;
  set(0, 0);
  return {
    get revision() {
      return revision;
    },
    pointAt(direction, heading) {
      const { x, y, z } = direction,
        c = Math.cos(heading),
        s = Math.sin(heading);
      const side = c * x - s * z,
        forward = s * x + c * z;
      const r = Math.hypot(side, forward);
      const scale = r ? Math.atan2(r, -y) / r / ((limit * Math.PI) / 180) : 0;
      set(side * scale, forward * scale, true);
    },
    pitch(angle) {
      const label = angle < -0.55 ? 'Look ahead' : 'Look down';
      if (lookButton.textContent !== label) lookButton.textContent = label;
    },
    vector,
    show(on, handheld = false) {
      box.classList.toggle('handheld', handheld);
      toggle.querySelector('span').textContent = handheld ? 'Torch' : 'Beam';
      if (on && box.hidden) expand(true);
      if (!on) drag = null;
      box.hidden = !on;
    },
    key(e, held) {
      if (e.metaKey || e.ctrlKey) return false;
      if (!e.altKey && ['Comma', 'Period'].includes(e.code)) {
        e.preventDefault();
        const input = e.shiftKey ? size : brightness;
        input.value = input.valueAsNumber + (e.code === 'Period' ? 5 : -5);
        adjust(true);
        return true;
      }
      if (box.classList.contains('handheld')) return false;
      const movement = e.altKey || held?.has('KeyK') ? arrows[e.code] : keypad[e.code];
      if (!movement) return false;
      e.preventDefault();
      const [dx, dy] = movement;
      const step = e.repeat ? 0.045 : 0.125;
      if (!dx && !dy) set(0, 0);
      else set(x + dx * step, y + dy * step);
      return true;
    },
  };
}
