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

export function paint(d, kind, s) {
  const { c, w, h, text, line, rect } = d,
    a = s.color;
  const mode =
    s.local && !s.cruise
      ? 'LOCAL'
      : s.ground
        ? 'PARKED'
        : s.orbit
          ? 'ORBIT'
          : s.cruise
            ? 'CRUISE'
            : s.fast
              ? 'BOOST'
              : 'MANUAL';
  field(d, a);
  if (kind === 'pilot' || kind === 'compact') {
    const small = kind === 'compact';
    const x = small ? 220 : 16;
    const l = small ? 201 : 181;
    const top = small ? 43 : 17;
    if (small) {
      text(s.world, 16, 26, 30, white, 181, 'left', 800);
      text(ships[s.model][0].toUpperCase(), 16, 70, 24, a);
      text(mode, 16, 105, 22, s.orbit || s.cruise ? amber : white);
      text(s.ground ? 'PAD' : '×' + s.gain, 16, 144, 26, a, 90);
      text(heading(s.yaw), 200, 144, 22, white, 93, 'right');
      text((s.ground || s.local ? 'LCL  ' : 'SIM  ') + s.time + '   ' + s.rate, x, 20, 20, a, 230);
    }
    text(
      s.ground ? 'SITE' : s.local ? 'CLEARANCE' : s.deep ? 'RANGE' : 'ALTITUDE',
      x,
      top,
      small ? 19 : 16,
      a,
    );
    text(s.ground ? s.site : s.alt, x, top + 32, small ? 31 : 29, white, l, 'left', 700);
    line(x, top + 54, x + l, top + 54, a + '45');
    text(s.ground ? 'CONDITIONS' : 'SPEED', x, top + 74, small ? 19 : 16, a);
    text(s.ground ? s.condition : s.speed, x, top + 106, small ? 31 : 29, white, l, 'left', 700);
    const size = small ? 166 : 150;
    const dx = w - size - 4,
      dy = (h - size) / 2;
    if (s.ground) {
      c.save();
      c.translate(dx + size / 2, h / 2);
      c.strokeStyle = a + '65';
      c.beginPath();
      c.arc(0, 0, 65, 0, Math.PI * 2);
      c.stroke();
      for (let j = 0; j < 24; j++) {
        c.rotate(Math.PI / 12);
        rect(-1, -63, 2, j % 6 === 0 ? 10 : 5, a);
      }
      line(-65, 0, 65, 0, a + '74');
      const angle = 2 * Math.PI * s.phase;
      c.fillStyle = s.daylight ? amber : a;
      c.beginPath();
      c.arc(-Math.sin(angle) * 56, Math.cos(angle) * 56, 7, 0, 2 * Math.PI);
      c.fill();
      text(s.time, 0, -17, 24, white, 90, 'center');
      text(s.daylight ? 'DAY' : 'NIGHT', 0, 20, 17, amber, 86, 'center');
      c.restore();
    } else if (s.local) {
      c.save();
      c.translate(dx + size / 2, h / 2);
      c.strokeStyle = a + '60';
      for (const r of [29, 49, 66]) {
        c.beginPath();
        c.arc(0, 0, r, 0, Math.PI * 2);
        c.stroke();
      }
      c.save();
      c.rotate(s.target);
      c.fillStyle = amber;
      c.beginPath();
      c.moveTo(0, -66);
      c.lineTo(-9, -46);
      c.lineTo(9, -46);
      c.fill();
      c.restore();
      text('PAD', 0, -10, 14, muted, 78, 'center');
      text(s.range, 0, 11, 19, white, 85, 'center');
      c.restore();
    } else c.drawImage(s.radar, dx, dy, size, size);
    if (!small) {
      rect(x, 155, 8, 8, s.cruise || s.orbit ? amber : '#68efcf');
      text(mode, x + 16, 159, 15, white, 83);
      text(
        s.ground || s.local ? 'LCL' : '×' + s.gain,
        x + l,
        159,
        17,
        s.fast ? amber : a,
        80,
        'right',
      );
    }
  } else if (kind === 'drive') {
    text(ships[s.model][0].toUpperCase(), 14, 21, 23, white, 125, 'left', 800);
    text(
      '0' + (s.model + 1) + '  /  ' + ships[s.model][1].toUpperCase(),
      w - 12,
      21,
      14,
      a,
      116,
      'right',
    );
    line(12, 39, w - 12, 39, a + '55');
    for (let i = 0; i < 12; i++) line(14 + i * 12, 48, 14 + i * 12, 117, a + '17');
    for (let j = 0; j < 6; j++) line(12, 49 + j * 13, 148, 49 + j * 13, a + '17');
    const im = outline(s.model);
    if (im.complete && im.naturalWidth) c.drawImage(im, 13, 51, 134, 64);
    text(s.ground ? 'GEAR' : 'THRUST', w - 14, 59, 15, muted, 90, 'right');
    text(
      s.ground ? 'DOWN' : Math.round(s.drive * 100) + '%',
      w - 14,
      94,
      33,
      s.fast ? amber : white,
      98,
      'right',
    );
    const n = 31;
    for (let i = 0; i < n; i++)
      rect(
        14 + (i * (w - 26)) / n,
        h - 28,
        (w - 26) / n - 2,
        14,
        i < s.drive * n ? (s.fast ? amber : a) : a + '32',
      );
  } else {
    text(s.world, 14, 26, 27, white, w - 28, 'left', 800);
    line(12, 48, w - 12, 48, a + '55');
    text('HDG', 14, 69, 16, muted);
    text(heading(s.yaw), 14, 99, 25, a);
    text('PITCH', w - 15, 69, 16, muted, 90, 'right');
    text(
      (s.pitch > 0 ? '+' : '') + Math.round(degrees(s.pitch)) + '°',
      w - 15,
      99,
      25,
      a,
      85,
      'right',
    );
    c.save();
    c.translate(w / 2, 88);
    c.beginPath();
    c.arc(0, 0, 30, 0, 2 * Math.PI);
    c.strokeStyle = a + '80';
    c.stroke();
    c.rotate(s.target);
    c.fillStyle = amber;
    c.beginPath();
    c.moveTo(0, -25);
    c.lineTo(10, 14);
    c.lineTo(0, 8);
    c.lineTo(-10, 14);
    c.fill();
    c.restore();
    line(12, h - 40, w - 12, h - 40, a + '55');
    text((s.ground || s.local ? 'LCL ' : 'UTC ') + s.time, 14, h - 19, 17, white);
    text(s.rate, w - 14, h - 19, 16, a, 110, 'right');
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
  const size = plus ? h * 0.59 : Math.min(h * 0.44, w / (legend.length * 0.71 + 1.1));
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
  c.shadowBlur = on || hover ? 14 : 0;
  rect(w * 0.32, h * 0.8, w * 0.36, 3.5, on || hover || down ? color : color + '69');
  c.shadowBlur = 0;
  d.refresh();
}
