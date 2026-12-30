import * as T from 'three';
import { badge } from './icons.js';
import { ships } from './craft.js';

// All readouts are textures on the instrument glass. Render in logical panel
// coordinates so small legends stay sharp on the angled side displays.
export function display(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w * 2;
  canvas.height = h * 2;
  const c = canvas.getContext('2d');
  c.scale(2, 2);
  c.textBaseline = 'middle';
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = T.LinearFilter;
  const mat = new T.MeshBasicMaterial({ map: texture });
  const mesh = new T.Mesh(new T.PlaneGeometry(w, h), mat);
  function text(s, x, y, size, color, limit = w, align = 'left', weight = 600) {
    c.font =
      weight + ' ' + size + 'px ' + (weight >= 700 ? 'Manrope, sans-serif' : 'Plex, monospace');
    c.textAlign = align;
    c.fillStyle = color;
    c.fillText(s, x, y, limit);
  }
  function rect(x, y, width, height, color) {
    c.fillStyle = color;
    c.fillRect(x, y, width, height);
  }
  function line(x, y, x1, y1, color, width = 1) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x1, y1);
    c.stroke();
  }
  function fill(top, bottom) {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    rect(0, 0, w, h, g);
  }
  return {
    mesh,
    w,
    h,
    c,
    text,
    rect,
    line,
    fill,
    refresh() {
      texture.needsUpdate = true;
    },
  };
}

const white = '#f2fbff',
  muted = '#9ab6c8',
  amber = '#ffd18c';
const degrees = (a) => (a * 180) / Math.PI;
const heading = (a) => String(((Math.round(degrees(-a)) % 360) + 360) % 360).padStart(3, '0') + '°';
const profile = [];
function outline(i) {
  if (!profile[i]) {
    const im = new Image();
    im.src =
      'data:image/svg+xml;charset=utf-8,' +
      encodeURIComponent(
        badge(i).replace(
          '<svg ',
          '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="224" ',
        ),
      );
    profile[i] = im;
  }
  return profile[i];
}

function field(d, hue) {
  const { fill, w, h, line, rect } = d;
  fill('#0c202b', '#030e18');
  rect(0, 0, w, h, hue + '0b');
  for (let y = 0; y < h; y += 4) line(0, y, w, y, '#00000023');
  line(0, 1, w, 1, hue + '95', 2);
}

// Matching the drive topology gives each instrument cluster a recognizable
// shape. The needles and bar graphs take the same input as the two grips.
function power(d, s) {
  const { w, h, c, text, rect, line } = d,
    a = s.color;
  const hue = s.fast ? amber : a;
  const fraction = s.ground ? 0 : T.MathUtils.clamp(s.drive, 0, 1);
  text(ships[s.model][0].toUpperCase(), 8, 16, 20, white, 117, 'left', 800);
  const im = outline(s.model);
  if (im.complete && im.naturalWidth) c.drawImage(im, 7, 29, 106, 50);
  text(s.ground ? 'GEAR' : s.fast ? 'BOOST' : 'THR', w - 60, 16, 14, a, 51, 'right');
  text(s.ground ? 'DOWN' : Math.round(fraction * 100) + '%', w - 7, 16, 17, white, 48, 'right');
  const gauge = (x, y, r, spread = 1.55) => {
    const start = Math.PI * (1.5 - spread / 2);
    const arc = spread * Math.PI;
    for (const [ink, n] of [
      [a + '40', 1],
      [hue, fraction],
    ]) {
      c.strokeStyle = ink;
      c.lineWidth = 3.5;
      c.beginPath();
      c.arc(x, y, r, start, start + n * arc);
      c.stroke();
    }
    const theta = start + fraction * arc;
    line(x, y, x + Math.cos(theta) * r * 0.76, y + Math.sin(theta) * r * 0.76, white, 2.1);
    c.fillStyle = a;
    c.beginPath();
    c.arc(x, y, 2.25, 0, Math.PI * 2);
    c.fill();
  };
  switch (s.model) {
    case 0:
      for (let i = 0; i < 16; i++) {
        const k = i / 15;
        rect(124 + 6.9 * i, 71 - 39 * k, 5, 7 + 39 * k, k < fraction ? hue : a + '45');
      }
      break;
    case 1:
      for (let i = 0; i < 3; i++) gauge(137 + 39 * i, 57, 16);
      break;
    case 2:
      for (let i = 0; i < 2; i++) gauge(151 + 50 * i, 57, 21, 1.93);
      break;
    case 3:
      gauge(174, 43, 13);
      gauge(149, 65, 13);
      gauge(199, 65, 13);
      break;
    case 4:
    case 5: {
      const rows = s.model === 4 ? 2 : 4;
      for (let i = 0; i < rows; i++)
        for (let j = 0; j < 18; j++)
          rect(
            124 + 6.15 * j,
            31 + (48 * i) / rows,
            4.8,
            48 / rows - 3,
            j / 18 < fraction ? hue : a + '47',
          );
      break;
    }
  }
  rect(8, h - 6, w - 16, 3, a + '22');
  rect(8, h - 6, (w - 16) * fraction, 3, hue);
}

function direction(d, s) {
  const { w, h, c, text, line, rect } = d,
    a = s.color;
  text(s.world, 8, 16, 21, white, s.beam ? 137 : 153, 'left', 800);
  text(s.time, w - 8, 16, 16, a, 70, 'right');
  line(8, 32, w - 8, 32, a + '44');
  text('HDG', 8, 47, 14, muted);
  text(heading(s.yaw), 8, 71, 23, white, 88);
  text('PITCH', w - 8, 47, 14, muted, 84, 'right');
  text(
    (s.pitch > 0 ? '+' : '') + Math.round(degrees(s.pitch)) + '°',
    w - 8,
    71,
    23,
    white,
    85,
    'right',
  );
  c.save();
  c.translate(w / 2, 61);
  for (let i = 0; i < 24; i++) {
    rect(-0.9, -25, 1.8, i % 6 ? 2.5 : 5, i % 6 ? a + '90' : a);
    c.rotate(Math.PI / 12);
  }
  c.rotate(s.target);
  c.fillStyle = amber;
  c.beginPath();
  c.moveTo(0, -19);
  c.lineTo(8, 13);
  c.lineTo(0, 8);
  c.lineTo(-8, 13);
  c.fill();
  c.restore();
}

// Navigation scope switches between radar, direction home and local solar time.
function scope(d, s, x, y, r) {
  const { c, text, line, rect } = d,
    a = s.color;
  if (!s.local && !s.ground) {
    c.drawImage(s.radar, x - r, y - r, r * 2, r * 2);
    return;
  }
  c.save();
  c.translate(x, y);
  c.strokeStyle = a + '65';
  c.lineWidth = 1.5;
  c.beginPath();
  c.arc(0, 0, r - 2, 0, Math.PI * 2);
  c.stroke();
  if (s.ground) {
    for (let j = 0; j < 24; j++) {
      c.rotate(Math.PI / 12);
      rect(-1, -r + 4, 2, j % 6 === 0 ? 7 : 3, a);
    }
    const angle = 2 * Math.PI * s.phase;
    c.fillStyle = s.daylight ? amber : a;
    c.beginPath();
    c.arc(-Math.sin(angle) * (r - 7), Math.cos(angle) * (r - 7), 5, 0, Math.PI * 2);
    c.fill();
    text(s.time, 0, -10, r * 0.36, white, r * 1.31, 'center');
    text(s.daylight ? 'DAY' : 'NIGHT', 0, 12, r * 0.29, amber, r * 1.23, 'center');
  } else {
    c.save();
    c.rotate(s.target);
    c.fillStyle = amber;
    c.beginPath();
    c.moveTo(0, -r + 1);
    c.lineTo(-8, -r + 15);
    c.lineTo(8, -r + 15);
    c.fill();
    c.restore();
    text('PAD', 0, -10, r * 0.28, muted, r * 1.2, 'center');
    text(s.range, 0, 10, r * 0.36, white, r * 1.3, 'center');
  }
  c.restore();
}

export function paint(d, kind, s) {
  const { w, h, c, text, line, rect } = d,
    a = s.color;
  const mode = s.guided
    ? 'GUIDED'
    : s.ground
      ? 'PARKED'
      : s.orbit
        ? 'ORBIT'
        : s.cruise
          ? 'CRUISE'
          : s.fast
            ? 'BOOST'
            : s.local
              ? 'LOCAL'
              : 'MANUAL';
  const level = s.underwater
    ? 'DEPTH'
    : s.guided
      ? 'DISTANCE'
      : s.ground
        ? 'SITE'
        : s.local
          ? 'CLEARANCE'
          : s.deep
            ? 'RANGE'
            : 'ALTITUDE';
  const speed = s.ground ? 'CONDITIONS' : 'SPEED';
  const alt = s.ground ? s.site : s.alt;
  const speedValue = s.ground ? s.condition : s.speed;
  field(d, a);
  switch (kind) {
    case 'engine':
      power(d, s);
      break;
    case 'bearing':
      direction(d, s);
      break;
    case 'flight': {
      const limit = w * 0.5 - 56;
      text(level, 9, 17, 15, a, limit);
      text(alt, 9, 46, 23, white, limit, 'left', 800);
      text(speed, w - 9, 17, 15, a, limit, 'right');
      text(speedValue, w - 9, 46, 23, white, limit, 'right', 800);
      line(9, 66, limit + 4, 66, a + '55');
      line(w - limit - 4, 66, w - 9, 66, a + '55');
      rect(9, 81, 8, 8, s.orbit || s.cruise ? amber : a);
      text(!s.ground && !s.guided ? mode + ' ×' + s.gain : mode, 24, 85, 15, white, limit - 18);
      const rate = s.guided
        ? 'ETA ' + Math.ceil(s.remaining) + ' s'
        : s.ground || s.local
          ? s.rate
          : 'SIM ' + s.rate;
      text(rate, w - 9, 85, 15, s.fast ? amber : a, limit, 'right');
      scope(d, s, w / 2, h / 2, 49);
      break;
    }
    case 'compact': {
      const x = 211;
      text(s.world, 11, 24, 29, white, 184, 'left', 800);
      text(ships[s.model][0].toUpperCase(), 11, 68, 25, a, 181);
      text(mode, 11, 108, 23, s.orbit || s.cruise ? amber : white);
      text(s.ground ? 'PAD' : '×' + s.gain, 11, 146, 25, a, 90);
      text(heading(s.yaw), 189, 146, 22, white, 93, 'right');
      text(
        s.guided
          ? 'ETA ' + Math.ceil(s.remaining) + ' s'
          : (s.ground || s.local ? 'LCL ' : 'SIM ') + s.time + ' ' + s.rate,
        x,
        19,
        21,
        a,
        s.beam ? 230 : 248,
      );
      for (const [i, label, val] of [
        [0, level, alt],
        [1, speed, speedValue],
      ]) {
        text(label, x, 50 + i * 65, 20, muted, 240);
        text(val, x, 78 + i * 65, 31, white, 244, 'left', 800);
      }
      scope(d, s, w - 86, h / 2, 78);
      break;
    }
  }
  if (s.beam && (kind === 'bearing' || kind === 'compact')) {
    const x = kind === 'bearing' ? w - 85 : w - 178,
      y = kind === 'bearing' ? 18 : 20;
    c.save();
    c.translate(x, y);
    c.scale(kind === 'bearing' ? 1 : 1.7, kind === 'bearing' ? 1 : 1.7);
    c.strokeStyle = '#b2f7ff';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, 0, 5, Math.PI, Math.PI * 2);
    c.closePath();
    c.stroke();
    for (let j = -1; j <= 1; j++) line(j * 3, 3, j * 5, 7, '#b2f7ff', 1.5);
    c.restore();
  }
  const glint = c.createLinearGradient(0, 0, 39, h * 0.74);
  glint.addColorStop(0, '#a7dfff19');
  glint.addColorStop(0.41, '#b4e5ff08');
  glint.addColorStop(0.43, '#9cd8ff00');
  rect(0, 0, w, h, glint);
  d.refresh();
}

// Raised switches have separate physical housings and backlit legends.
export function labelKey(d, legend, accent, on, hover, down) {
  const { w, h, c, text, rect, fill } = d;
  const stop = legend === 'BRAKE';
  const color = stop ? '#ff9d7b' : accent;
  fill(stop ? '#71352d' : on ? '#233746' : '#263241', stop ? '#391b17' : '#0c111c');
  if (on || hover || down) rect(0, 0, w, h, color + (down ? '68' : on ? '45' : '20'));
  rect(0, 0, w, 1.8, hover || on ? color : '#94a4b78a');
  const plus = legend === '−' || legend === '+';
  c.shadowColor = on || hover ? color : '#e7faff55';
  c.shadowBlur = on ? 12 : 4;
  const size = plus ? h * 0.59 : Math.min(h * 0.52, w / (legend.length * 0.69 + 0.72));
  text(
    legend,
    w / 2,
    h * 0.45,
    size,
    on || hover ? 'white' : stop ? '#ffd5c5' : '#e5eff9',
    w * 0.9,
    'center',
    800,
  );
  c.shadowColor = color;
  c.shadowBlur = on || hover ? 9 : 0;
  rect(w * 0.32, h * 0.82, w * 0.36, 2.35, on || hover || down ? color : color + '69');
  c.shadowBlur = 0;
  d.refresh();
}
