import { extendedHull } from './starships.js';
import { machinery } from './fittings.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { armor, diodeMatrix } from './finish.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const ships = [
  [
    'Vesper',
    'Disc',
    '#64d8ff',
    'A titanium survey saucer with balanced thrust and a panoramic observation dome.',
    1,
    1,
  ],
  [
    'Kestrel',
    'Delta',
    '#ffaf54',
    'An angular interceptor with three engines. Quickest in a straight line.',
    1.62,
    0.83,
  ],
  [
    'Halo',
    'Annular',
    '#b29aff',
    'A suspended core within twin field rings. Slow approach and precise lateral control.',
    0.71,
    1.37,
  ],
  [
    'Aurora',
    'Triad',
    '#55f3b8',
    'Three induction rotors around a glass dome. Responsive steering for close surveys.',
    0.92,
    1.53,
  ],
  [
    'Peregrine',
    'Spaceplane',
    '#619dff',
    'Swept wings, canted fins and twin blue engines for fast, sweeping turns.',
    1.44,
    1.09,
  ],
  [
    'Nomad',
    'Hauler',
    '#ff795f',
    'A twin-hull freight ship with four drive bells and a ventral cargo bay.',
    0.84,
    0.74,
  ],
];
const tau = Math.PI * 2;
let halo;
export function flare(color, w, h, opacity = 1) {
  if (!halo) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d'),
      g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (let [p, a] of [
      [0, 1],
      [0.06, 0.88],
      [0.18, 0.43],
      [0.44, 0.12],
      [1, 0],
    ])
      g.addColorStop(p, 'rgba(255,255,255,' + a + ')');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    halo = new T.CanvasTexture(c);
  }
  const sp = new T.Sprite(
    new T.SpriteMaterial({
      map: halo,
      transparent: true,
      opacity,
      color,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  sp.scale.set(w, h, 1);
  return sp;
}
export function makeCraft(index) {
  const root = new T.Group(),
    batch = new Map();
  const tint = new T.Color(ships[index][2]);
  const alloy = (color, m, r, damage = 1) => armor(color, m, r, damage, index, tint);
  const shell = alloy(
      [0x657384, 0x59616c, 0x585c72, 0x70807e, 0x899bb2, 0x91806a][index],
      0.78,
      0.358,
    ),
    inset = alloy(0x202536, 0.68, 0.425, 0.85),
    gasket = alloy(0x0f131d, 0.38, 0.51, 0.45),
    panel = alloy(0x303846, 0.72, 0.354),
    edge = alloy(0x8190a3, 0.9, 0.24, 0.57),
    brushed = alloy(0x616c7b, 0.84, 0.315, 0.81),
    brass = alloy(0xb18b59, 0.87, 0.289, 0.65),
    ceramic = alloy(0xaab0b1, 0.45, 0.394, 0.62),
    glass = alloy(0x101e2c, 0.53, 0.095, 0.045);
  const lens = new T.MeshBasicMaterial({ color: tint }),
    core = new T.MeshBasicMaterial({ color: tint.clone().lerp(new T.Color(0xffffff), 0.59) }),
    matrix = diodeMatrix(tint);
  const { sin, cos, PI } = Math;
  // Assemble parts once in hull coordinates, then batch by finish.
  function at(geometry, m, x = 0, y = 0, z = 0, angle = 0) {
    geometry.rotateY(angle);
    geometry.translate(x, y, z);
    if (!batch.has(m)) batch.set(m, []);
    batch.get(m).push(geometry.index ? geometry.toNonIndexed() : geometry);
  }
  function disk(points, m, span = tau, start = 0) {
    at(
      new T.LatheGeometry(
        points.map((p) => new T.Vector2(...p)),
        Math.max(5, Math.ceil((192 * span) / tau)),
        start,
        span,
      ),
      m,
    );
  }
  const ball = (x, y, z, w, h, d, m) => at(new T.SphereGeometry(1, 64, 32).scale(w, h, d), m, x, y, z);
  const box = (x, y, z, w, h, d, m, a = 0, bevel = 0) =>
    at(bevel ? new RoundedBoxGeometry(w, h, d, 1, bevel) : new T.BoxGeometry(w, h, d), m, x, y, z, a);
  function rail(r, t, y, m, span = tau, start = 0) {
    const points = Math.max(6, Math.ceil((160 * span) / tau));
    at(new T.TorusGeometry(r, t, 8, points, span).rotateX(-PI / 2), m, 0, y, 0, start - PI / 2);
  }
  function radial(n, r, y, w, h, d, m, offset = 0, bevel = 0) {
    for (let j = 0; j < n; j++) {
      const a = (tau * (j + offset)) / n;
      box(r * sin(a), y, r * cos(a), w, h, d, m, a, bevel);
    }
  }
  function bolt(x, y, z, r = 0.017) {
    at(new T.CylinderGeometry(r * 1.25, r * 1.4, 0.007, 10), gasket, x, y, z);
    at(new T.CylinderGeometry(r * 0.87, r, 0.011, 6), brushed, x, y + 0.004, z);
    at(new T.CylinderGeometry(r * 0.44, r * 0.44, 0.002, 6), gasket, x, y + 0.01, z);
  }
  function bolts(n, r, y, size = 0.017, offset = 0) {
    for (let j = 0; j < n; j++) {
      const a = ((j + offset) * tau) / n;
      bolt(r * sin(a), y, r * cos(a), size);
    }
  }
  function glow(x, y, z, w, h, f = 0.63, c = tint) {
    const s = flare(c, w, h, f);
    s.position.set(x, y, z);
    root.add(s);
  }
  function ledArc(r, mid, h, a, span, rows) {
    const g = new T.LatheGeometry(
      [new T.Vector2(r, mid - h / 2), new T.Vector2(r, mid + h / 2)],
      Math.max(8, Math.ceil(span * 36)),
      a - span / 2,
      span,
    );
    const uv = g.attributes.uv,
      cols = Math.round((span * r * rows) / h);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * cols, uv.getY(i) * rows);
    at(g, matrix);
    const count = Math.ceil((span * r) / 0.21);
    for (let k = 0; k < count; k++) {
      const angle = a + ((k + 0.5) / count - 0.5) * span;
      glow((r + 0.042) * sin(angle), mid + 0.015, (r + 0.042) * cos(angle), 0.48, h * 3.5, 0.345);
    }
  }
  function ledBar(x, y, z, w, h, a = 0, rows = 4) {
    const p = new T.PlaneGeometry(w, h),
      uv = p.attributes.uv;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, uv.getX(i) * Math.round((w * rows) / h), uv.getY(i) * rows);
    at(p, matrix, x, y, z, a);
    const count = Math.ceil(w / 0.18);
    for (let k = 0; k < count; k++) {
      const d = ((k + 0.5) / count - 0.5) * w;
      glow(
        x + 0.066 * sin(a) + d * cos(a),
        y,
        z + 0.066 * cos(a) - d * sin(a),
        h * 2.72,
        h * 2.33,
        0.55,
      );
    }
  }
  // Layered sensor pod with a recessed lens, retaining bolts and indicator arc.
  function sensor(r, y, a, s) {
    const mount = (geo, m, x, z, h) =>
      at(geo, m, sin(a) * (r + z) + cos(a) * x, y + h, cos(a) * (r + z) - sin(a) * x, a);
    function cap(radius, depth, z, m, x = 0, h = 0, n = 36) {
      mount(
        new T.CylinderGeometry(radius * s * 0.98, radius * s, depth * s, n).rotateX(PI / 2),
        m,
        x * s,
        z * s,
        h * s,
      );
    }
    cap(1, 0.42, -0.09, gasket);
    cap(0.93, 0.13, 0.128, brushed);
    cap(0.88, 0.14, 0.19, inset);
    cap(0.72, 0.03, 0.27, gasket);
    cap(0.59, 0.09, 0.3, edge);
    cap(0.54, 0.1, 0.32, panel);
    cap(0.39, 0.16, 0.36, gasket);
    cap(0.29, 0.09, 0.44, lens);
    cap(0.17, 0.04, 0.492, core);
    mount(
      new T.TorusGeometry(0.685 * s, 0.029 * s, 6, 26, PI * 0.66).rotateZ(0.47),
      lens,
      0,
      0.31 * s,
      0,
    );
    for (let j = 0; j < 8; j++) {
      const t = (tau * j) / 8;
      cap(0.055, 0.046, 0.27, edge, 0.812 * cos(t), 0.812 * sin(t), 6);
    }
    glow(sin(a) * (r + s * 0.57), y, cos(a) * (r + s * 0.57), 3 * s, 3 * s, 0.74);
  }
  // Flush landing rangefinder, visible from beneath the vehicle.
  function port(x, y, z, r) {
    const layer = (size, depth, h, m, n = 48) =>
      at(new T.CylinderGeometry(size * r, (size - 0.022) * r, h * r, n), m, x, y - depth * r, z);
    layer(1, 0, 0.19, inset);
    layer(0.94, 0.101, 0.05, brushed);
    layer(0.89, 0.135, 0.053, gasket);
    layer(0.723, 0.165, 0.04, edge);
    layer(0.691, 0.184, 0.035, panel);
    layer(0.555, 0.203, 0.035, lens);
    layer(0.5, 0.222, 0.037, inset);
    layer(0.39, 0.237, 0.036, gasket);
    layer(0.306, 0.26, 0.038, brushed);
    layer(0.268, 0.28, 0.038, glass);
    layer(0.128, 0.299, 0.026, core);
    for (let i = 0; i < 12; i++) {
      const a = (i * tau) / 12;
      const ox = x + sin(a) * r * 0.809,
        oz = z + cos(a) * r * 0.809;
      at(new T.CylinderGeometry(0.039 * r, 0.039 * r, 0.041 * r, 6), brushed, ox, y - 0.17 * r, oz);
    }
  }
  function cowl(r, y, h) {
    const t = y + h * 0.42;
    disk(
      [
        [0.001, y - 0.02],
        [r * 0.95, y - 0.02],
        [r, y + 0.012],
        [r, t],
        [r * 0.97, t + 0.02],
        [0.001, t],
      ],
      inset,
    );
    ball(0, t - 0.01, 0, r * 0.975, h * 0.6, r * 0.975, shell);
    rail(r * 0.99, 0.017, t, edge);
    rail(r * 0.985, 0.014, y + 0.006, edge);
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 2;
      for (let j = -2; j <= 2; j++) {
        const b = a + j * 0.245;
        disk(
          [
            [r + 0.001, y + 0.038],
            [r + 0.008, y + 0.051],
            [r + 0.006, t - 0.009],
            [r - 0.004, t],
          ],
          glass,
          0.218,
          b - 0.109,
        );
        disk(
          [
            [r + 0.009, y + 0.037],
            [r + 0.009, t - 0.011],
          ],
          brushed,
          0.011,
          b + 0.111,
        );
        ledArc(r + 0.008, y + 0.026, 0.022, b, 0.195, 1);
      }
      rail(r + 0.003, 0.005, y + 0.043, brass, 1.22, a - 0.61);
      sensor(r + 0.017, y + h * 0.245, a + PI * 0.25, h * 0.245);
    }
    // Continuous shoulder seam and sunken hex fasteners on the dome.
    rail(r * 0.757, 0.008, t + 0.367 * h - 0.009, inset);
    bolts(12, r * 0.716, t + 0.404 * h - 0.006, 0.015, 0.5);
  }
  if (index === 0) {
    disk(
      [
        [0.001, -0.393],
        [0.48, -0.38],
        [1.24, -0.28],
        [1.72, -0.153],
        [1.787, -0.103],
        [1.797, -0.085],
        [1.797, 0.09],
        [1.725, 0.148],
        [1.24, 0.269],
        [0.78, 0.335],
        [0.001, 0.336],
      ],
      inset,
    );
    const n = 24;
    for (let i = 0; i < n; i++) {
      const a = ((i - 0.5) * tau) / n,
        span = tau / n - 0.006;
      disk(
        [
          [0.86, 0.336],
          [0.882, 0.343],
          [1.04, 0.325],
          [1.285, 0.284],
          [1.59, 0.198],
          [1.769, 0.143],
          [1.812, 0.11],
          [1.814, 0.093],
          [1.796, 0.081],
        ],
        i % 6 === 3 ? panel : shell,
        span,
        a + 0.003,
      );
      disk(
        [
          [1.79, -0.092],
          [1.812, -0.108],
          [1.766, -0.149],
          [1.36, -0.258],
          [0.89, -0.326],
          [0.84, -0.324],
        ],
        i % 3 ? panel : shell,
        span,
        a + 0.003,
      );
    }
    for (const [r, w, y, m] of [
      [1.808, 0.011, 0.09, edge],
      [1.809, 0.011, -0.104, edge],
      [1.79, 0.01, -0.14, panel],
      [1.702, 0.008, 0.164, brushed],
      [1.529, 0.007, 0.216, gasket],
      [1.306, 0.011, 0.279, inset],
      [1.035, 0.009, 0.326, brushed],
      [0.933, 0.027, 0.349, gasket],
      [0.894, 0.024, 0.373, brushed],
      [0.85, 0.024, 0.397, panel],
      [0.82, 0.021, -0.332, brushed],
      [0.715, 0.049, -0.35, gasket],
      [0.676, 0.026, -0.365, lens],
      [0.52, 0.021, -0.384, edge],
    ])
      rail(r, w, y, m);
    for (let i = 0; i < 12; i++) {
      const a = (tau * i) / 12;
      disk(
        [
          [1.8, -0.083],
          [1.802, 0.074],
        ],
        glass,
        0.411,
        a - 0.2055,
      );
      for (const sign of [-1, 1]) ledArc(1.806, 0.017, 0.059, a + sign * 0.102, 0.186, 2);
      rail(1.805, 0.008, -0.022, brass, 0.419, a - 0.2095);
      rail(1.805, 0.006, 0.061, brushed, 0.419, a - 0.2095);
      if (i % 3 === 1) sensor(1.804, -0.005, a + PI / 12, 0.114);
    }
    radial(12, 1.799, -0.006, 0.174, 0.2, 0.061, panel, 0.5, 0.013);
    radial(12, 1.831, -0.006, 0.112, 0.11, 0.009, gasket, 0.5);
    radial(12, 1.84, -0.006, 0.061, 0.018, 0.018, lens, 0.5);
    radial(24, 1.155, 0.309, 0.101, 0.025, 0.114, inset, 0, 0.009);
    for (let i = 0; i < 4; i++)
      radial(24, 1.12 + i * 0.023, 0.324, 0.079, 0.008, 0.011, i === 0 ? brushed : gasket);
    bolts(24, 1.636, 0.184, 0.016);
    bolts(24, 1.387, 0.256, 0.015, 0.425);
    cowl(0.836, 0.391, 0.436);
    port(0, -0.396, 0, 0.464);
    radial(24, 1.088, -0.302, 0.099, 0.02, 0.131, inset, 0, 0.009);
    radial(24, 1.098, -0.314, 0.074, 0.008, 0.026, brushed);
    for (let i = 0; i < 6; i++) {
      const a = (i * tau) / 6;
      port(1.465 * sin(a), -0.221, 1.465 * cos(a), 0.092);
    }
  } else if (index === 1) {
    for (const sign of [-1, 1]) {
      const shape = new T.Shape();
      shape.moveTo(0, -1.95);
      shape.lineTo(sign * 1.86, 1.28);
      shape.lineTo(sign * 1.66, 1.39);
      shape.lineTo(sign * 0.08, 0.8);
      shape.closePath();
      const wing = new T.ExtrudeGeometry(shape, {
        bevelSize: 0.045,
        bevelThickness: 0.056,
        depth: 0.12,
        bevelSegments: 2,
      }).rotateX(PI / 2);
      at(wing, shell);
      const yaw = sign * 0.519;
      box(sign * 0.91, -0.177, -0.155, 0.097, 0.031, 3.27, inset, yaw, 0.012);
      for (let i = 0; i < 6; i++) {
        const z = -1.274 + i * 0.423;
        box(sign * (z + 1.75) * 0.57, -0.195, z, 0.027, 0.011, 0.36, i % 2 ? lens : brushed, yaw);
      }
      box(sign * 0.647, -0.18, 0.388, 0.29, 0.053, 1.15, panel, sign * 0.31, 0.026);
      for (let i = 0; i < 9; i++) {
        const z = -0.031 + i * 0.103;
        box(sign * (0.523 + 0.31 * z), -0.213, z, 0.219, 0.021, 0.038, gasket, sign * 0.31, 0.006);
      }
      port(sign * 1.231, -0.18, 0.741, 0.187);
      // Recessed wing rail with a split luminous guide strip.
      box(sign * 0.94, 0.055, -0.207, 0.102, 0.037, 3.32, inset, yaw, 0.012);
      box(sign * 0.931, 0.075, -0.202, 0.022, 0.012, 3.25, brushed, yaw);
      for (let j = 0; j < 5; j++) {
        const z = -0.69 + j * 0.39,
          x = sign * (z + 1.89) * 0.57;
        box(x, 0.078, z, 0.017, 0.018, 0.324, lens, yaw);
        glow(x, 0.089, z, 0.44, 0.15, 0.43);
      }
      for (let j = 0; j < 8; j++) {
        const x = sign * (0.482 + j * 0.076);
        box(x, 0.078, 0.37 + j * 0.061, 0.063, 0.073, 0.5, graphiteTrim(j), sign * 0.3, 0.011);
        bolt(x, 0.119, 0.39 + j * 0.061, 0.013);
      }
      for (let j = 0; j < 9; j++) {
        const z = -0.53 + j * 0.205;
        bolt(sign * (z + 1.95) * 0.47, 0.057, z, 0.016);
      }
      // Each outrigger has its own armored shroud and recessed exhaust grid.
      ball(sign * 1.343, 0.049, 0.937, 0.236, 0.201, 0.523, panel);
      for (let j = 0; j < 5; j++)
        box(
          sign * 1.342,
          0.247 - j * 0.003,
          0.973 + j * 0.045,
          0.219,
          0.017,
          0.024,
          j === 0 ? brushed : inset,
        );
    }
    function graphiteTrim(i) {
      return i === 0 || i === 7 ? brushed : inset;
    }
    ball(0, 0.052, 0, 0.552, 0.281, 1.4, panel);
    ball(0, 0.19, -0.37, 0.384, 0.322, 0.797, glass);
    box(0, 0.012, 1.175, 0.962, 0.344, 0.496, shell, 0, 0.091);
    box(0, 0.008, 1.413, 0.858, 0.278, 0.054, brushed, 0, 0.023);
    box(0, 0.008, 1.439, 0.827, 0.241, 0.026, gasket, 0, 0.011);
    ledBar(0, 0.008, 1.455, 0.771, 0.129, 0, 4);
    for (let i = 0; i < 6; i++) {
      const y = 0.348 - i * 0.017,
        z = 0.429 + i * 0.111,
        w = 0.855 - i * 0.042;
      box(0, y, z, w, 0.062, 0.092, i % 3 ? panel : shell, 0, 0.023);
      box(0, y - 0.005, z + 0.047, w * 0.8, 0.019, 0.007, i === 4 ? lens : gasket);
      for (let s of [-1, 1]) bolt(s * w * 0.414, y + 0.03, z, 0.012);
    }
    for (let i = 0; i < 2; i++) sensor(0.513, 0.155, PI * (0.5 + i), 0.095);
    port(0, -0.226, 0, 0.361);
    box(0, -0.168, -1.276, 0.259, 0.168, 1.04, inset, 0, 0.05);
    box(0, -0.248, -1.492, 0.183, 0.022, 0.31, brushed, 0, 0.011);
    for (let j = 0; j < 4; j++)
      box(0, -0.263, -1.607 + 0.073 * j, 0.141, 0.016, 0.04, j === 0 ? lens : gasket);
    box(0, -0.157, 0.869, 0.49, 0.145, 0.748, panel, 0, 0.056);
    for (let j = 0; j < 5; j++)
      box(0, -0.23, 0.652 + j * 0.103, 0.353, 0.026, 0.046, j === 4 ? lens : gasket);
  } else if (index === 2) {
    rail(1.58, 0.188, 0, panel);
    rail(1.814, 0.024, 0, gasket);
    rail(1.42, 0.013, 0.089, lens);
    rail(1.363, 0.022, 0, brushed);
    rail(1.418, 0.019, -0.124, edge);
    disk(
      [
        [1.705, -0.15],
        [1.81, -0.103],
        [1.843, -0.081],
        [1.843, 0.081],
        [1.81, 0.102],
        [1.705, 0.15],
      ],
      inset,
    );
    for (let i = 0; i < 12; i++) {
      const a = (tau * i) / 12;
      rail(1.617, 0.202, 0.008, i % 3 ? shell : panel, 0.421, a - 0.21);
      for (let k = -1; k <= 1; k++) ledArc(1.849, 0.019, 0.062, a + 0.135 * k, 0.115, 2);
      if (i % 3 === 0) sensor(1.829, 0, a + PI / 12, 0.113);
    }
    radial(12, 1.821, 0, 0.158, 0.194, 0.085, shell, 0.5, 0.02);
    radial(36, 1.598, 0.204, 0.064, 0.016, 0.094, inset, 0, 0.007);
    bolts(24, 1.671, 0.203, 0.016, 0.5);
    rail(1.847, 0.013, 0.085, brushed);
    rail(1.847, 0.013, -0.085, edge);
    rail(1.565, 0.013, 0.211, brushed);
    rail(1.492, 0.012, 0.17, inset);
    radial(3, 1.085, 0, 0.158, 0.14, 0.87, panel, 0, 0.033);
    radial(3, 1.086, 0.072, 0.024, 0.011, 0.562, lens);
    bolts(3, 1.342, 0.079, 0.021);
    ball(0, 0, 0, 0.799, 0.524, 0.799, panel);
    port(0, -0.486, 0, 0.349);
    rail(0.726, 0.041, -0.202, brushed);
    rail(0.725, 0.021, -0.225, lens);
    for (let i = 0; i < 6; i++) {
      disk(
        [
          [0.797, -0.069],
          [0.802, 0.039],
          [0.794, 0.13],
        ],
        glass,
        0.87,
        (tau * i) / 6 - 0.435,
      );
      for (let k = -2; k <= 2; k++) {
        const b = (tau * i) / 6 + k * 0.174;
        ledArc(0.809, 0.019, 0.063, b, 0.146, 2);
        disk(
          [
            [0.801, 0.056],
            [0.798, 0.126],
          ],
          brushed,
          0.012,
          b - 0.078,
        );
      }
      sensor(0.8, 0.036, (tau * (i + 0.5)) / 6, 0.097);
    }
    rail(0.799, 0.019, 0.147, brushed);
    rail(0.8, 0.019, -0.075, edge);
    rail(0.71, 0.021, 0.25, edge);
    rail(0.55, 0.024, 0.384, inset);
    ball(0, 0.39, 0, 0.456, 0.205, 0.456, glass);
    rail(0.386, 0.009, 0.5, brass);
  }
  const buildDetails = index < 3 ? machinery : extendedHull;
  buildDetails(index, {
    ball,
    sensor,
    bolts,
    port,
    ledArc,
    ledBar,
    matrix,
    alloy,
    at,
    box,
    disk,
    rail,
    bolt,
    radial,
    shell,
    panel,
    edge,
    brushed,
    inset,
    gasket,
    glass,
    lens,
    core,
    brass,
    ceramic,
    glow,
  });
  for (const [m, all] of batch) {
    const part = new T.Mesh(mergeGeometries(all), m);
    part.castShadow = part.receiveShadow = true;
    root.add(part);
    for (const g of all) g.dispose();
  }
  return root;
}
