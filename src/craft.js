import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const ships = [
  [
    'Vesper',
    'Disc',
    '#5eeeff',
    'A silver survey saucer with balanced thrust and a panoramic observation dome.',
    1,
    1,
  ],
  [
    'Kestrel',
    'Delta',
    '#ffac54',
    'An angular interceptor with three engines. Quickest in a straight line.',
    1.62,
    0.83,
  ],
  [
    'Halo',
    'Annular',
    '#cb91ff',
    'A suspended core within twin field rings. Slow approach and precise lateral control.',
    0.71,
    1.37,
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
    batch = new Map(),
    color = ships[index][2],
    hot = new T.Color(color);
  const alloy = (color, m = 0.8, r = 0.25) =>
    new T.MeshStandardMaterial({
      color,
      metalness: m,
      roughness: r,
      envMapIntensity: 1.55,
      side: T.DoubleSide,
    });
  const silver = alloy(index === 1 ? 0x68717e : 0xc6d1de, 0.77, 0.28),
    shine = alloy(0xf5fbff, 0.94, 0.14),
    steel = alloy(0x4a5260),
    graphite = alloy(0x1c222e, 0.53, 0.37),
    bronze = alloy(0xb59670, 0.81, 0.31);
  const glass = alloy(0x123551, 0.77, 0.075),
    light = new T.MeshBasicMaterial({ color: hot.clone().lerp(new T.Color('white'), 0.54) }),
    neon = new T.MeshBasicMaterial({ color }),
    gold = new T.MeshBasicMaterial({ color: 0xffb567 });
  const at = (geo, m, x = 0, y = 0, z = 0, rot = 0) => {
    geo.rotateY(rot);
    geo.translate(x, y, z);
    if (!batch.has(m)) batch.set(m, []);
    batch.get(m).push(geo.index ? geo.toNonIndexed() : geo);
  };
  const ball = (x, y, z, w, h, d, m) => at(new T.SphereGeometry(1, 56, 28).scale(w, h, d), m, x, y, z);
  const box = (x, y, z, w, h, d, m, a = 0) => at(new T.BoxGeometry(w, h, d), m, x, y, z, a);
  const ring = (r, t, y, m, arc = tau, a = 0, x = 0, z = 0) =>
    at(
      new T.TorusGeometry(r, t, 8, Math.max(6, Math.ceil((112 * arc) / tau)), arc).rotateX(-Math.PI / 2),
      m,
      x,
      y,
      z,
      a,
    );
  const disk = (points, m, span = tau, start = 0) =>
    at(
      new T.LatheGeometry(
        points.map((p) => new T.Vector2(...p)),
        Math.max(5, Math.ceil((128 * span) / tau)),
        start,
        span,
      ),
      m,
    );
  const glow = (x, y, z, w, h, c = color, f = 1) => {
    const s = flare(c, w, h, f);
    s.position.set(x, y, z);
    root.add(s);
  };
  const radial = (n, r, y, w, h, d, m, offset = 0) => {
    for (let j = 0; j < n; j++) {
      let a = (tau * (j + offset)) / n;
      box(Math.sin(a) * r, y, Math.cos(a) * r, w, h, d, m, a);
    }
  };
  if (index === 0) {
    disk(
      [
        [0.01, -0.37],
        [0.49, -0.36],
        [0.78, -0.27],
        [1.4, -0.2],
        [1.78, -0.117],
        [1.81, -0.07],
        [1.81, 0.045],
        [1.77, 0.11],
        [1.45, 0.2],
        [0.82, 0.315],
        [0.01, 0.33],
      ],
      graphite,
    );
    for (let i = 0; i < 48; i++) {
      const a = (i * tau) / 48,
        b = tau / 48 - 0.004;
      disk(
        [
          [0.75, 0.35],
          [1, 0.328],
          [1.38, 0.243],
          [1.7, 0.145],
          [1.802, 0.091],
          [1.811, 0.05],
        ],
        i % 6 === 1 ? steel : i % 3 ? silver : shine,
        b,
        a,
      );
      disk(
        [
          [1.8, -0.085],
          [1.74, -0.155],
          [1.17, -0.256],
          [0.84, -0.28],
        ],
        i % 5 === 0 ? steel : silver,
        b,
        a,
      );
      if (i % 4 !== 0)
        disk(
          [
            [1.813, -0.037],
            [1.815, 0.018],
          ],
          light,
          b - 0.006,
          a + 0.003,
        );
      else
        disk(
          [
            [1.815, -0.012],
            [1.815, 0.001],
          ],
          bronze,
          b,
          a,
        );
    }
    for (let [r, y, t, m] of [
      [1.8, 0.054, 0.012, shine],
      [1.814, 0.033, 0.009, neon],
      [1.801, -0.062, 0.014, steel],
      [1.74, -0.153, 0.018, shine],
      [1.61, 0.17, 0.013, steel],
      [1.42, 0.233, 0.009, bronze],
      [1.29, 0.267, 0.014, graphite],
      [0.99, 0.338, 0.025, shine],
      [0.92, 0.368, 0.034, steel],
      [0.905, 0.4, 0.009, neon],
      [0.85, 0.425, 0.022, shine],
      [0.77, -0.29, 0.055, steel],
      [0.67, -0.33, 0.031, light],
      [0.46, -0.365, 0.045, steel],
    ])
      ring(r, t, y, m);
    radial(96, 1.51, 0.206, 0.016, 0.014, 0.038, graphite);
    radial(32, 1.131, 0.309, 0.105, 0.017, 0.082, steel);
    radial(32, 1.133, 0.318, 0.078, 0.008, 0.035, graphite);
    radial(32, 1.133, 0.323, 0.043, 0.003, 0.01, gold);
    radial(12, 1.812, -0.008, 0.086, 0.104, 0.022, steel);
    radial(12, 1.83, -0.008, 0.039, 0.028, 0.013, gold);
    ball(0, 0.361, 0, 0.84, 0.367, 0.84, glass);
    ring(0.804, 0.017, 0.47, steel);
    ring(0.61, 0.012, 0.612, shine);
    disk(
      [
        [0.01, 0.74],
        [0.26, 0.729],
        [0.43, 0.693],
        [0.567, 0.647],
        [0.594, 0.624],
      ],
      silver,
    );
    ring(0.43, 0.009, 0.694, steel);
    ring(0.217, 0.012, 0.736, light);
    ball(0, 0.735, 0, 0.17, 0.031, 0.17, graphite);
    for (let j = 0; j < 14; j++) {
      let a = (tau * (j + 0.5)) / 14;
      glow(1.84 * Math.sin(a), -0.012, 1.84 * Math.cos(a), 1.12, 0.29, color, 0.68);
    }
    glow(0, -0.395, 0.18, 1.96, 0.58);
  } else if (index === 1) {
    for (let sign of [-1, 1]) {
      const s = new T.Shape();
      s.moveTo(0, -1.95);
      s.lineTo(sign * 1.86, 1.28);
      s.lineTo(sign * 1.66, 1.39);
      s.lineTo(sign * 0.08, 0.8);
      s.closePath();
      const wing = new T.ExtrudeGeometry(s, {
        bevelSize: 0.045,
        bevelThickness: 0.056,
        depth: 0.12,
        bevelSegments: 2,
      }).rotateX(Math.PI / 2);
      at(wing, silver);
      box(sign * 0.965, 0.019, -0.212, 0.05, 0.11, 3.39, bronze, sign * 0.52);
      box(sign * 1.327, 0.049, 0.55, 0.032, 0.067, 1.64, light, sign * 0.52);
      for (let j = 0; j < 6; j++)
        box(
          sign * (0.42 + j * 0.088),
          0.102,
          0.37 + j * 0.082,
          0.062,
          0.055,
          0.53,
          graphite,
          sign * 0.3,
        );
      ball(sign * 1.34, 0.025, 0.886, 0.22, 0.18, 0.56, steel);
      box(sign * 1.34, 0.02, 1.395, 0.3, 0.097, 0.122, light);
      glow(sign * 1.34, 0, 1.47, 1.3, 0.77);
    }
    ball(0, 0.07, 0, 0.56, 0.25, 1.46, graphite);
    ball(0, 0.2, -0.37, 0.39, 0.299, 0.78, glass);
    for (let i = 0; i < 6; i++)
      box(0, 0.3 - i * 0.02, 0.4 + i * 0.111, 0.85 - i * 0.038, 0.06, 0.07, steel);
    box(0, 0, 1.332, 0.74, 0.15, 0.22, light);
    glow(0, 0.03, 1.5, 2, 0.64);
  } else {
    ring(1.58, 0.174, 0, steel);
    ring(1.59, 0.034, 0.169, light);
    ring(1.43, 0.026, 0.093, neon);
    ring(1.84, 0.039, 0, shine);
    ring(1.88, 0.014, 0, light);
    ring(1.38, 0.019, -0.126, bronze);
    for (let i = 0; i < 12; i++) {
      ring(1.62, 0.156, 0.056, silver, 0.338, (i * tau) / 12);
      const a = (i * tau) / 12;
      glow(1.58 * Math.sin(a), 0.2, 1.58 * Math.cos(a), 0.82, 0.45, color, 0.68);
    }
    radial(3, 1.03, 0, 0.12, 0.1, 0.87, bronze);
    ball(0, 0, 0, 0.8, 0.5, 0.8, glass);
    ring(0.785, 0.023, 0, light);
    ring(0.71, 0.05, 0.244, silver);
    ring(0.71, 0.05, -0.244, silver);
    ring(0.54, 0.03, 0.38, bronze);
    ball(0, 0.45, 0, 0.34, 0.14, 0.34, light);
    glow(0, 0.56, 0, 1.64, 0.89);
  }
  for (let [m, all] of batch) {
    const part = new T.Mesh(mergeGeometries(all), m);
    part.castShadow = part.receiveShadow = true;
    root.add(part);
    for (let g of all) g.dispose();
  }
  return root;
}
