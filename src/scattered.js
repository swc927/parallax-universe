import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { hash } from './horizon.js';

const { PI, sin, cos, round, hypot, abs, min, max } = Math;
const tau = PI * 2;
const equipment = ['Survey probe', 'Supply case', 'Sample flask', 'Solar sensor'];
const minerals = ['Crystal cluster'];
const trade = ['Glazed jar', 'Market basket', 'Timber chest'];
const prehistoric = ['Egg clutch', 'Amber', 'Conifer cone'];
const flotsam = ['Driftwood', 'Signal buoy', 'Life ring'];
export const itemLabels = [...equipment, ...minerals, ...trade, ...prehistoric, ...flotsam];

import {
  finish,
  metal as alloy,
  paint as matte,
  porcelain,
  timber,
  stone,
  quartz,
  resin,
  shell,
  skin,
  reed,
  canvas,
  cell,
  rubber,
  lens as glaze,
  bark,
  foil,
  lit,
} from './item-finish.js';

const dark = 0x23333e,
  silver = 0xc3d4da,
  brass = 0xd7a05e,
  wood = 0x914832,
  light = 0xa8fbff;
function shape(label, accent, mineral, close = false) {
  const xyz = [],
    rgb = [],
    normals = [],
    coords = [],
    surface = [],
    faces = [];
  const shade = new T.Color();
  function part(geo, colour, x, y, z, coat = matte, rx = 0, ry = 0, rz = 0) {
    if (rx || ry || rz)
      geo.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')));
    geo.translate(x, y, z);
    const { position, normal } = geo.attributes,
      start = xyz.length / 3;
    xyz.push(...position.array);
    normals.push(...normal.array);
    coords.push(...geo.attributes.uv.array);
    shade.set(colour);
    for (let n = 0; n < position.count; n++) {
      rgb.push(shade.r, shade.g, shade.b);
      surface.push(...coat);
    }
    for (let n = 0; n < (geo.index?.count ?? position.count); n++)
      faces.push(start + (geo.index ? geo.index.array[n] : n));
    geo.dispose();
  }
  const box = (c, x, y, z, w, h, d, f, ...a) =>
    part(new T.BoxGeometry(w, h, d), c, x, y, z, f, ...a);
  const cyl = (c, x, y, z, r, h, f, ...a) =>
    part(
      new T.CylinderGeometry(r, r, h, close ? (r > 0.057 ? 44 : 18) : r > 0.057 ? 20 : 9),
      c,
      x,
      y,
      z,
      f,
      ...a,
    );
  const band = (c, y, r, thick, f = alloy) =>
    part(new T.TorusGeometry(r, thick, close ? 12 : 6, close ? 48 : 22), c, 0, y, 0, f, PI / 2);
  const oval = (c, x, y, z, w, h, d, f, ...a) =>
    part(
      new T.SphereGeometry(1, close ? 21 : 11, close ? 14 : 7).scale(w, h, d),
      c,
      x,
      y,
      z,
      f,
      ...a,
    );
  function rod(c, a, b, r, f = alloy) {
    const from = new T.Vector3(...a),
      to = new T.Vector3(...b),
      dir = to.clone().sub(from);
    const g = new T.CylinderGeometry(r, r * 1.12, dir.length(), close ? 12 : 6);
    g.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize()),
    );
    part(g, c, ...from.lerp(to, 0.5).toArray(), f);
  }
  const soft = (c, x, y, z, w, h, d, bevel, coat = matte, ...a) =>
    part(new RoundedBoxGeometry(w, h, d, close ? 2 : 1, bevel), c, x, y, z, coat, ...a);
  function cable(c, points, r, coat = rubber, loop = false) {
    const line = new T.CatmullRomCurve3(
      points.map((p) => new T.Vector3(...p)),
      loop,
    );
    part(
      new T.TubeGeometry(line, points.length * (close ? 5 : 2), r, close ? 8 : 5, loop),
      c,
      0,
      0,
      0,
      coat,
    );
  }
  function screw(x, y, z, r = 0.012, c = silver) {
    cyl(c, x, y, z, r, 0.008, alloy, PI / 2);
    if (close)
      box(dark, x, y, z + 0.004, r * 1.31, 0.0029, 0.002, rubber, 0, 0, 1.67 * sin(30 * x + 7 * y));
  }
  // An anodised maker's plate with punched vents, rating stripes and a
  // miniature machine-readable pattern on the cargo-facing side.
  function plate(x, y, z, w, h) {
    box(0x374754, x, y, z, w, h, 0.012, alloy);
    box(0xe2dac0, x, y, z + 0.007, w * 0.87, h * 0.75, 0.004, matte);
    for (let i = 0; i < 19; i++) {
      const g = sin(i * 135.4) * 0.5 + 0.5;
      box(
        0x2c3538,
        x + (i - 9) * w * 0.04,
        y + 0.01 * h,
        z + 0.01,
        (0.009 + 0.023 * g) * w,
        (0.36 + 0.18 * g) * h,
        0.003,
        matte,
      );
    }
  }
  function rock(x, y, z, w, h, d, c, coat, seed = 0) {
    const g = new T.IcosahedronGeometry(1, close ? 3 : 1);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i),
        v = pos.getY(i),
        k = pos.getZ(i);
      const ripple =
        1 +
        0.09 * cos(4 * u + 5 * k + seed) * sin(5 * v + 4 * k) +
        0.058 * sin(9 * k + 5 * v + seed);
      pos.setXYZ(i, w * (u + 0.12 * v) * ripple, h * max(-0.66, v * ripple), d * k * ripple);
    }
    g.computeVertexNormals();
    part(g, c, x, y, z, coat);
  }
  if (label === 'Stone') {
    rock(0, 0.139, 0, 0.33, 0.21, 0.28, 0x8f7967, stone);
  } else if (label === 'Survey probe' || label === 'Solar sensor') {
    for (let i = 0; i < 3; i++) {
      const a = (tau * i) / 3 + 0.62,
        x = 0.44 * sin(a),
        z = 0.44 * cos(a);
      cyl(dark, x, 0.024, z, 0.085, 0.048, rubber);
      cyl(silver, x, 0.055, z, 0.066, 0.021, alloy);
      for (const t of [0.15, 0.24, 0.58]) {
        const at = (q) => [x * (1 - 0.84 * q), 0.05 + 0.57 * q, z * (1 - 0.84 * q)];
        rod(t === 0.24 ? dark : silver, at(t), at(t + 0.044), 0.046, alloy);
      }
      rod(dark, [x * 0.32, 0.48, z * 0.32], [x * 0.2, 0.61, z * 0.2], 0.035, rubber);
      if (i === 2)
        cable(
          0xac4528,
          [
            [x * 0.12, 0.59, z * 0.12],
            [x * 0.21, 0.46, z * 0.28],
            [x * 0.41, 0.3, z * 0.46],
            [x * 0.69, 0.3, z * 0.69],
          ],
          0.014,
        );
      rod(silver, [x, 0.05, z], [x * 0.16, 0.62, z * 0.16], 0.025);
      rod(accent, [x * 0.91, 0.1, z * 0.91], [x * 0.61, 0.31, z * 0.61], 0.041);
      rod(dark, [x * 0.72, 0.25, z * 0.72], [0, 0.39, 0], 0.018);
    }
    cyl(dark, 0, 0.67, 0, 0.185, 0.31, alloy);
    cyl(accent, 0, 0.701, 0, 0.193, 0.126);
    for (const y of [0.52, 0.84]) band(silver, y, 0.185, 0.023);
    for (let i = 0; i < 10; i++) {
      const a = (i * tau) / 10;
      box(dark, 0.19 * sin(a), 0.69, 0.19 * cos(a), 0.055, 0.036, 0.02, alloy, 0, a);
    }
    for (const y of [0.565, 0.603, 0.786]) band(0x101820, y, 0.185, 0.009, rubber);
    cyl(silver, 0, 0.99, 0, 0.045, 0.35, alloy);
    cyl(dark, 0, 0.895, 0, 0.085, 0.066, alloy);
    cyl(brass, 0, 0.958, 0, 0.052, 0.024, alloy);
    cable(
      0x30373b,
      [
        [0.16, 0.79, 0],
        [0.17, 0.92, 0],
        [0.06, 1, 0],
        [0.018, 1.07, 0],
      ],
      0.014,
    );
    if (label === 'Solar sensor') {
      part(
        new T.LatheGeometry(
          [
            [0, 0],
            [0.09, 0.02],
            [0.2, 0.075],
            [0.35, 0.16],
            [0.38, 0.2],
            [0.38, 0.215],
            [0.34, 0.18],
            [0.18, 0.08],
            [0, 0.04],
          ].map(([x, y]) => new T.Vector2(x, y)),
          close ? 52 : 26,
        ),
        silver,
        0,
        1.13,
        0,
        alloy,
        0.52,
      );
      part(
        new T.TorusGeometry(0.376, 0.009, 6, close ? 56 : 28),
        dark,
        0,
        1.13 + 0.21 * cos(0.52),
        0.21 * sin(0.52),
        alloy,
        PI * 0.5 + 0.52,
      );
      for (let i = 0; i < 3; i++) {
        const a = (tau * i) / 3,
          h = 0.34 * sin(a);
        rod(
          dark,
          [
            0.34 * cos(a),
            1.13 + 0.182 * cos(0.52) - h * sin(0.52),
            0.182 * sin(0.52) + h * cos(0.52),
          ],
          [0, 1.5, 0.195],
          0.007,
        );
      }
      rod(dark, [0, 1.15, 0], [0, 1.5, 0.195], 0.024);
      oval(light, 0, 1.5, 0.195, 0.052, 0.052, 0.052, lit);
      for (const side of [-1, 1]) {
        box(silver, 0.43 * side, 0.857, 0, 0.55, 0.036, 0.46, alloy);
        box(dark, 0.419 * side, 0.838, 0, 0.59, 0.026, 0.078, alloy);
        rod(silver, [0.132 * side, 0.66, 0], [0.46 * side, 0.826, 0], 0.016);
        for (const z of [-0.224, 0.224])
          box(dark, 0.43 * side, 0.888, z, 0.557, 0.038, 0.011, alloy);
        for (let i = 0; i < 3; i++)
          for (let j = -1; j <= 1; j++)
            box(0x243e7b, (0.257 + i * 0.171) * side, 0.885, j * 0.14, 0.158, 0.022, 0.131, cell);
      }
    } else {
      part(new RoundedBoxGeometry(0.46, 0.33, 0.34, 1, 0.054), silver, 0, 1.16, 0, alloy);
      for (const yy of [1.033, 1.288]) for (const xx of [-0.18, 0.18]) screw(xx, yy, 0.171);
      for (const d of [-1, 1]) {
        for (let k = 0; k < 6; k++)
          box(dark, d * 0.23, 1.16, -0.094 + k * 0.037, 0.008, 0.152, 0.017, rubber);
      }
      plate(0, 1.162, -0.19, 0.26, 0.165);
      box(0x2a3d48, 0, 1.16, -0.178, 0.34, 0.237, 0.018, rubber);
      box(accent, 0, 1.29, -0.176, 0.31, 0.018, 0.014, matte);
      box(accent, 0.015, 1.331, 0, 0.36, 0.026, 0.22, foil);
      for (const c of [-0.16, -0.116])
        cyl(c === -0.16 ? 0xfe475d : light, c, 1.26, 0.178, 0.009, 0.016, lit, PI / 2);
      for (const [r, z, c, f] of [
        [0.13, 0.18, dark, matte],
        [0.103, 0.21, brass, alloy],
        [0.091, 0.222, dark, alloy],
        [0.078, 0.236, 0x173c74, glaze],
        [0.054, 0.243, 0x102544, glaze],
        [0.022, 0.25, light, lit],
      ])
        cyl(c, 0.045, 1.16, z, r, 0.042, f, PI / 2);
      for (let i = 0; i < 4; i++) box(dark, -0.135, 1.1 + i * 0.04, 0.171, 0.071, 0.017, 0.014);
      for (let i = 0; i < 19; i++) {
        const a = (tau * i) / 19;
        box(
          dark,
          0.045 + 0.1 * sin(a),
          1.16 + 0.1 * cos(a),
          0.225,
          0.007,
          0.009,
          0.016,
          alloy,
          0,
          0,
          -a,
        );
      }
      cyl(silver, -0.16, 1.334, 0, 0.028, 0.042, alloy);
      rod(dark, [-0.16, 1.32, 0], [-0.16, 1.57, 0], 0.011);
      oval(0xff7c43, -0.16, 1.57, 0, 0.028, 0.035, 0.028, lit);
    }
  } else if (label === 'Supply case') {
    part(new RoundedBoxGeometry(1.02, 0.61, 0.7, 1, 0.065), accent, 0, 0.313, 0);
    soft(dark, 0, 0.435, 0, 1.023, 0.046, 0.71, 0.015, rubber);
    for (const k of [-1, 1]) {
      for (const z of [-0.287, 0.287]) {
        soft(0x455560, k * 0.455, 0.071, z, 0.13, 0.136, 0.137, 0.024, alloy);
        soft(0x455560, k * 0.455, 0.546, z, 0.13, 0.139, 0.137, 0.024, alloy);
      }
      for (const y of [0.09, 0.56]) screw(k * 0.463, y, 0.36, 0.013);
      box(0x4f443a, k * 0.17, 0.62, 0, 0.104, 0.015, 0.51, foil);
      for (let i = 0; i < 3; i++)
        box(dark, k * 0.51, 0.536, (i - 1) * 0.082, 0.009, 0.052, 0.053, alloy);
      soft(dark, k * 0.367, 0.434, -0.378, 0.145, 0.09, 0.045, 0.013, alloy);
      cyl(silver, k * 0.367, 0.437, -0.398, 0.021, 0.132, alloy, 0, 0, PI / 2);
    }
    plate(0, 0.271, -0.355, 0.39, 0.193);
    box(0x43382b, 0, 0.533, 0.351, 0.4, 0.079, 0.012, alloy);
    box(accent, 0, 0.533, 0.36, 0.37, 0.055, 0.008, foil);
    for (const d of [-1, 1]) {
      soft(dark, d * 0.368, 0.316, 0, 0.093, 0.632, 0.726, 0.029, rubber);
      for (const x of [-0.039, 0.039])
        for (const y of [0.289, 0.39]) screw(d * 0.368 + x, y, 0.401, 0.009, dark);
      cyl(silver, d * 0.368, 0.441, 0.383, 0.015, 0.103, alloy, 0, 0, PI / 2);
      for (const k of [-1, 1])
        box(silver, d * 0.368 + k * 0.044, 0.414, 0.386, 0.013, 0.106, 0.032, alloy);
      box(silver, d * 0.368, 0.34, 0.376, 0.12, 0.145, 0.044, alloy);
      box(brass, d * 0.368, 0.351, 0.401, 0.076, 0.055, 0.013, alloy);
      box(dark, d * 0.129, 0.67, 0, 0.045, 0.1, 0.08);
      for (let j = 0; j < 5; j++) box(dark, d * 0.51, 0.247, (j - 2) * 0.078, 0.012, 0.244, 0.036);
    }
    cyl(silver, 0, 0.706, 0, 0.028, 0.293, alloy, 0, 0, PI / 2);
    cyl(dark, 0, 0.706, 0, 0.034, 0.2, rubber, 0, 0, PI / 2);
    box(dark, 0, 0.288, 0.355, 0.35, 0.143, 0.025);
    for (let i = 0; i < 6; i++)
      box(
        i === 0 ? light : silver,
        -0.127 + i * 0.043,
        0.286,
        0.37,
        0.026,
        0.063,
        0.009,
        i === 0 ? lit : matte,
      );
  } else if (label === 'Sample flask') {
    for (const dir of [-1, 1]) {
      for (const z of [-0.098, 0.098]) {
        const x = dir * 0.223;
        rod(dark, [x, 0.124, z], [x, 0.782, z], 0.012, rubber);
        rod(silver, [x, 0.256, z], [x, 0.645, z], 0.014);
      }
      cable(
        brass,
        [
          [dir * 0.16, 0.884, 0],
          [dir * 0.168, 0.947, 0],
          [dir * 0.13, 1.004, 0],
        ],
        0.014,
        alloy,
      );
    }
    for (let i = 0; i < 18; i++) {
      const a = (tau * i) / 18;
      box(dark, 0.254 * sin(a), 0.823, 0.254 * cos(a), 0.019, 0.041, 0.012, rubber, 0, a);
    }
    cyl(0x465565, 0, 0.904, 0, 0.141, 0.041, alloy);
    cyl(brass, 0, 0.929, 0, 0.068, 0.02, alloy);
    for (const y of [0.216, 0.673]) band(0x445664, y, 0.231, 0.009, alloy);
    for (let i = 0; i < 14; i++)
      box(
        dark,
        0.085,
        0.285 + i * 0.027,
        0.218,
        i % 2 ? 0.026 : 0.037,
        0.006,
        0.008,
        matte,
        0,
        0.35,
      );
    cyl(dark, 0, 0.452, 0, 0.226, 0.855, alloy);
    cyl(silver, 0, 0.448, 0, 0.232, 0.625, alloy);
    for (const y of [0.081, 0.823]) cyl(accent, 0, y, 0, 0.254, 0.105);
    for (const y of [0.026, 0.148, 0.754, 0.88]) band(dark, y, 0.232, 0.023);
    for (const k of [-1, 1]) box(dark, k * 0.13, 0.948, 0, 0.041, 0.145, 0.061, alloy);
    box(silver, 0, 1.014, 0, 0.302, 0.035, 0.061, alloy);
    soft(dark, 0, 0.476, 0.236, 0.11, 0.45, 0.028, 0.012, alloy);
    screw(0, 0.276, 0.25, 0.009);
    screw(0, 0.673, 0.25, 0.009);
    for (let i = 0; i < 6; i++)
      box(
        i < 4 ? light : silver,
        0,
        0.325 + i * 0.058,
        0.253,
        0.052,
        0.031,
        0.007,
        i < 4 ? lit : alloy,
      );
  } else if (label === 'Amber' || label === 'Crystal cluster') {
    const amber = label === 'Amber';
    rock(0, 0.119, 0, 0.457, 0.171, 0.391, amber ? 0x4f3c2d : 0x374248, stone);
    for (let i = 0; i < 14; i++) {
      const a = (tau * i) / 14,
        w = 0.049 + 0.043 * (0.5 + 0.5 * sin(i * 15));
      rock(
        0.339 * sin(a),
        0.144 + 0.048 * cos(3 * i),
        0.302 * cos(a),
        w,
        w * 0.83,
        w * 0.79,
        i % 3 ? 0x736259 : 0x545357,
        stone,
        i,
      );
    }
    for (let i = 0; i < 9; i++) {
      const a = (tau * i) / 8 + 0.08 * sin(i * 4.49),
        r = i === 8 ? 0 : 0.252;
      const w = i === 8 ? 0.158 : 0.068 + 0.051 * (0.5 + 0.5 * sin(i * 8.3));
      const h = i === 8 ? 1.01 : 0.323 + 0.48 * (0.5 + 0.5 * sin(3.93 * i));
      if (amber) {
        rock(
          r * sin(a),
          0.2 + (i === 8 ? 0.179 : 0.025),
          r * cos(a),
          w * 1.62,
          h * 0.323,
          w * 1.53,
          i % 3 === 0 ? 0xe37514 : 0xf7ad31,
          resin,
          i,
        );
      } else {
        const tilt = i === 8 ? -0.124 : 0.39 + 0.15 * sin(i * 4.73);
        const g = new T.CylinderGeometry(w * 0.89, w, h, 6, 1, true).toNonIndexed();
        const apex = new T.ConeGeometry(w * 0.89, w * 1.45, 6, 1, true)
          .toNonIndexed()
          .translate(0, h / 2 + w * 0.725, 0);
        const shade = new T.Color(mineral).offsetHSL(
          0.021 * sin(a * 6),
          -0.08,
          0.055 * sin(i * 1.23),
        );
        for (const piece of [g, apex]) {
          piece.computeVertexNormals();
          const distance = r + sin(tilt) * h * 0.5;
          part(
            piece,
            piece === apex ? shade.clone().lerp(new T.Color(0xeafffe), 0.29) : shade,
            distance * sin(a),
            0.15 + cos(tilt) * h * 0.5,
            distance * cos(a),
            quartz,
            tilt,
            a,
          );
        }
      }
    }
  } else if (label === 'Glazed jar') {
    const jade = 0x4e8c85;
    const profile = [
      [0, 0.01],
      [0.2, 0.01],
      [0.21, 0.043],
      [0.245, 0.11],
      [0.32, 0.39],
      [0.316, 0.51],
      [0.295, 0.58],
      [0.176, 0.67],
      [0.17, 0.72],
      [0.198, 0.738],
      [0.18, 0.765],
      [0.148, 0.76],
      [0.16, 0.64],
      [0, 0.55],
    ];
    part(
      new T.LatheGeometry(
        profile.map(([x, y]) => new T.Vector2(x, y)),
        close ? 72 : 32,
      ),
      jade,
      0,
      0,
      0,
      porcelain,
    );
    for (const [y, r] of [
      [0.08, 0.232],
      [0.39, 0.32],
      [0.49, 0.318],
      [0.54, 0.31],
      [0.75, 0.185],
    ])
      band(0xedd7a9, y, r, 0.009, alloy);
    for (const k of [-1, 1]) {
      cable(
        brass,
        [
          [k * 0.18, 0.669, 0],
          [k * 0.255, 0.716, 0],
          [k * 0.338, 0.689, 0],
          [k * 0.352, 0.614, 0],
          [k * 0.29, 0.557, 0],
        ],
        0.018,
        alloy,
      );
      oval(brass, k * 0.293, 0.568, 0, 0.023, 0.04, 0.044, alloy);
    }
    cyl(0x9e6033, 0, 0.024, 0, 0.201, 0.048, timber);
    band(brass, 0.042, 0.208, 0.008);
    cyl(0x294039, 0, 0.648, 0, 0.154, 0.018);
    for (let i = 0; i < 16; i++) {
      const a = (tau * i) / 16;
      oval(0x163441, 0.32 * sin(a), 0.442, 0.32 * cos(a), 0.032, 0.021, 0.008, matte, 0, a, 0.5);
    }
  } else if (label === 'Timber chest') {
    box(0x38251c, 0, 0.306, 0, 0.981, 0.597, 0.631, timber);
    for (let i = 0; i < 5; i++)
      soft(
        [0xa45530, 0x924127, 0xa25834, 0x984832, 0xb7683d][i],
        0,
        0.062 + i * 0.122,
        0,
        1,
        0.117,
        0.65,
        0.01,
        timber,
      );
    for (const side of [-1, 1]) {
      const x = 0.366 * side;
      for (const z of [-0.327, 0.327]) {
        box(0x503e2b, x, 0.31, z, 0.082, 0.62, 0.013, alloy);
        for (let i = 0; i < 5; i++)
          cyl(brass, x, 0.066 + i * 0.12, z * 1.027, 0.012, 0.013, alloy, PI / 2);
      }
      box(0x624b29, x, 0.612, 0, 0.082, 0.016, 0.674, alloy);
      box(brass, x, 0.479, -0.356, 0.137, 0.111, 0.02, alloy);
      cyl(0x634529, x, 0.48, -0.367, 0.021, 0.146, alloy, 0, 0, PI / 2);
      for (const zz of [-0.15, 0.15]) {
        cyl(brass, 0.51 * side, 0.33, zz, 0.043, 0.028, alloy, 0, 0, PI / 2);
        rod(dark, [0.508 * side, 0.33, zz], [0.556 * side, 0.33, zz], 0.018, alloy);
      }
      cable(
        brass,
        [
          [side * 0.545, 0.33, -0.15],
          [side * 0.551, 0.216, -0.12],
          [side * 0.55, 0.204, 0],
          [side * 0.551, 0.216, 0.12],
          [side * 0.545, 0.33, 0.15],
        ],
        0.016,
        alloy,
      );
      for (const y of [0.056, 0.555])
        for (const z of [-0.285, 0.285]) {
          box(0x9c6d37, 0.463 * side, y, z, 0.092, 0.096, 0.092, alloy);
          if (z > 0) screw(0.466 * side, y, 0.331, 0.012, 0x85582e);
        }
    }
    soft(0x452b1e, 0, 0.449, 0.332, 0.157, 0.194, 0.026, 0.018, alloy);
    soft(brass, 0, 0.451, 0.35, 0.126, 0.172, 0.026, 0.014, alloy);
    cyl(0x754625, 0, 0.485, 0.367, 0.019, 0.123, alloy, 0, 0, PI / 2);
    cyl(dark, 0, 0.444, 0.37, 0.021, 0.008, matte, PI / 2);
    box(dark, 0, 0.42, 0.371, 0.016, 0.043, 0.008, rubber);
    for (const x of [-0.045, 0.045])
      for (const y of [0.388, 0.513]) screw(x, y, 0.365, 0.008, 0x754628);
  } else if (label === 'Market basket') {
    part(new T.CylinderGeometry(0.349, 0.211, 0.4, 24), 0x754e2c, 0, 0.201, 0, reed);
    // Alternating over-under wicker windings offset around the upright canes.
    for (let i = 0; i < 14; i++) {
      const a = (tau * i) / 14;
      rod(
        0xb4834c,
        [0.216 * sin(a), 0.02, 0.216 * cos(a)],
        [0.362 * sin(a), 0.412, 0.362 * cos(a)],
        0.014,
        reed,
      );
    }
    for (let i = 0; i < 12; i++) {
      const y = 0.022 + i * 0.0347,
        r = 0.22 + 0.0123 * i;
      const line = [];
      for (let j = 0; j < 28; j++) {
        const a = (tau * j) / 28,
          w = r + 0.014 * (i % 2 ? 1 : -1) * cos(14 * a);
        line.push(new T.Vector3(w * sin(a), y, w * cos(a)));
      }
      const curve = new T.CatmullRomCurve3(line, true);
      part(
        new T.TubeGeometry(curve, close ? 84 : 28, 0.0175, close ? 6 : 4, true),
        i % 2 ? 0xd29c5b : 0xe1b981,
        0,
        0,
        0,
        reed,
      );
    }
    band(0xa16b36, 0.419, 0.366, 0.019, reed);
    for (let i = 0; i < 10; i++) {
      const u = i * 2.4,
        r = 0.088 * Math.sqrt(i);
      oval(
        [0xb33917, 0xd98020, 0xf8a242, 0x99a845][i % 4],
        r * sin(u),
        0.503 - r * 0.27,
        r * cos(u),
        0.086,
        0.085,
        0.086,
        skin,
      );
      const x = r * sin(u),
        y = 0.585 - r * 0.27,
        z = r * cos(u);
      rod(0x623a21, [x, y - 0.016, z], [x + 0.007, y + 0.025, z], 0.005, bark);
      if (i % 2)
        oval(0x607740, x + 0.025, y + 0.012, z, 0.034, 0.006, 0.016, skin, 0.1, 0.75, 0.35);
    }
    part(new T.TorusGeometry(0.356, 0.022, 7, close ? 48 : 24, PI), 0xdbae74, 0, 0.41, 0, reed);
    part(new T.TorusGeometry(0.356, 0.026, 7, 20, 0.64), 0x7d5130, 0, 0.41, 0, reed, 0, 0, 1.25);
  } else if (label === 'Egg clutch') {
    for (let i = 0; i < 24; i++) {
      const a = (i * tau) / 24;
      rod(
        i % 2 ? 0x935942 : 0xad854e,
        [0.41 * sin(a), 0.02, 0.41 * cos(a)],
        [0.49 * sin(a + 0.88), 0.18 + 0.04 * cos(a * 5), 0.49 * cos(a + 0.88)],
        0.036,
        bark,
      );
      if (i % 2)
        rod(
          0xdeba6c,
          [0.27 * sin(a), 0.138, 0.27 * cos(a)],
          [0.532 * sin(a + 0.723), 0.195, 0.532 * cos(a + 0.723)],
          0.009,
          reed,
        );
      rod(
        0x5b3822,
        [0.19 * sin(a), 0.079, 0.19 * cos(a)],
        [0.407 * sin(a + 0.61), 0.087, 0.407 * cos(a + 0.61)],
        0.024,
        bark,
      );
    }
    oval(0x654026, 0, 0.076, 0, 0.383, 0.075, 0.386, bark);
    for (let i = 0; i < 5; i++) {
      const a = (tau * i) / 5;
      oval(
        i % 2 ? 0x8ebcab : 0xe7cd9f,
        0.204 * sin(a),
        0.264 + 0.01 * sin(3 * a),
        0.204 * cos(a),
        0.125,
        0.199,
        0.127,
        shell,
        0.285,
        a,
      );
    }
  } else if (label === 'Conifer cone') {
    oval(0x493522, 0, 0.265, 0, 0.159, 0.266, 0.17, bark);
    for (let i = 0; i < 70; i++) {
      const a = i * 2.399963,
        y = 0.049 + i * 0.0072,
        t = i / 70;
      const breadth = 0.48 + 0.59 * sin(PI * t),
        r = 0.075 + 0.128 * sin(PI * t);
      const g = new T.IcosahedronGeometry(1, close ? 1 : 0);
      const pos = g.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        const z = pos.getZ(k);
        pos.setXYZ(
          k,
          0.088 * breadth * pos.getX(k) * (1 + 0.23 * z),
          0.027 * pos.getY(k) + 0.029 * z * z,
          0.128 * breadth * z,
        );
      }
      g.computeVertexNormals();
      part(g, [0xb7713d, 0x985132, 0xc8864d][i % 3], r * sin(a), y, r * cos(a), bark, -0.52, a);
      if (close)
        oval(
          0xe4b579,
          (r + 0.097 * breadth) * sin(a),
          y + 0.071 * breadth,
          (r + 0.097 * breadth) * cos(a),
          0.018,
          0.008,
          0.012,
          bark,
          -0.38,
          a,
        );
    }
  } else if (label === 'Signal buoy') {
    for (const y of [-0.076, 0.205]) band(0xf8eaca, y, 0.364, 0.014, canvas);
    for (let i = 0; i < 10; i++) {
      const a = (i * tau) / 10;
      cyl(silver, 0.286 * sin(a), 0.252, 0.286 * cos(a), 0.016, 0.016, alloy);
    }
    for (const y of [0.658, 0.697, 0.736, 0.775]) band(brass, y, 0.118, 0.007);
    cyl(silver, 0, 0.846, 0, 0.157, 0.037, alloy);
    part(new T.TorusGeometry(0.048, 0.009, 7, 16), dark, 0, 0.903, 0, alloy);
    cyl(accent, 0, 0.053, 0, 0.367, 0.383);
    band(dark, 0.113, 0.369, 0.048);
    cyl(silver, 0, 0.39, 0, 0.172, 0.37, alloy);
    cyl(accent, 0, 0.384, 0, 0.179, 0.179);
    cyl(dark, 0, 0.61, 0, 0.235, 0.08);
    cyl(0xffb84b, 0, 0.717, 0, 0.116, 0.177, lit);
    band(dark, 0.811, 0.129, 0.022);
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 2;
      rod(
        dark,
        [0.21 * sin(a), 0.61, 0.21 * cos(a)],
        [0.129 * sin(a), 0.837, 0.129 * cos(a)],
        0.019,
      );
    }
  } else if (label === 'Life ring') {
    part(
      new T.TorusGeometry(0.425, 0.128, close ? 22 : 14, close ? 72 : 36),
      0xf35b28,
      0,
      0.035,
      0,
      canvas,
      PI / 2,
    );
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 2;
      part(
        new T.TorusGeometry(0.425, 0.132, close ? 24 : 16, 6, 0.41),
        0xf7f8dd,
        0,
        0.035,
        0,
        canvas,
        PI / 2,
        a,
      );
      for (const t of [a + 0.018, a + 0.362])
        part(
          new T.TorusGeometry(0.425, 0.133, close ? 24 : 16, 1, 0.031),
          0xa99571,
          0,
          0.035,
          0,
          canvas,
          PI / 2,
          t,
        );
      const dir = a - 0.2;
      rod(
        0xf9e8bd,
        [0.534 * cos(dir), 0.039, -0.534 * sin(dir)],
        [0.591 * cos(dir), 0.039, -0.591 * sin(dir)],
        0.026,
        canvas,
      );
    }
    const ring = [];
    for (let i = 0; i < 32; i++) {
      const a = (tau * i) / 32 - 0.2,
        r = 0.584 + 0.047 * (0.5 - 0.5 * cos(4 * a + 0.8));
      ring.push([r * cos(a), 0.033 + 0.025 * sin(4 * a), -r * sin(a)]);
    }
    cable(0xe2cfa2, ring, 0.019, reed, true);
  } else {
    const log = [
      [-0.774, 0.037, -0.179],
      [-0.57, 0.059, -0.101],
      [-0.22, 0.112, -0.072],
      [0.065, 0.089, 0.012],
      [0.43, 0.142, 0.041],
      [0.78, 0.13, 0.146],
    ];
    cable(0x9c7653, log, 0.109, bark);
    cable(
      0x916944,
      [
        [0.02, 0.08, 0],
        [0.185, 0.158, -0.094],
        [0.25, 0.248, -0.157],
        [0.395, 0.255, -0.231],
      ],
      0.054,
      bark,
    );
    cable(
      0xb39267,
      [
        [-0.57, 0.049, -0.075],
        [-0.44, 0.16, 0.115],
        [-0.296, 0.185, 0.272],
      ],
      0.039,
      bark,
    );
    for (let i = 0; i < 14; i++) {
      const a = (tau * i) / 14;
      cable(
        i % 2 ? 0xaa8861 : 0x704c33,
        log.map(([x, y, z], j) => [
          x + 0.028 * sin(3 * i + j),
          y + 0.104 * sin(a + 0.14 * sin(i + j)),
          z + 0.104 * cos(a + 0.14 * sin(i + j)),
        ]),
        0.004 + 0.008 * (0.5 + 0.5 * sin(i)),
        bark,
      );
    }
    for (const end of [0, 5]) {
      const p = log[end];
      part(new T.CircleGeometry(0.112, 24), 0xbd9464, ...p, timber, 0, end ? 1.29 : -1.94);
    }
  }
  const geometry = new T.BufferGeometry();
  for (const [key, array] of Object.entries({
    position: xyz,
    normal: normals,
    color: rgb,
  })) {
    geometry.setAttribute(key, new T.Float32BufferAttribute(array, 3));
  }
  geometry.setAttribute('uv', new T.Float32BufferAttribute(coords, 2));
  geometry.setAttribute('finish', new T.Float32BufferAttribute(surface, 4));
  geometry.setIndex(faces);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

// Pairs share an anchor. Each anchor wraps separately, so nearby collections
// stay put as the pilot crosses a cell boundary. A new station uses its own
// deck centre. Remember emptied places for the lifetime of this surface.
const anchors = [
  [6.5, -4],
  [-8, -9],
  [4, -12.5],
  [-12, 5],
  [13, 9],
  [19, -6],
  [-6, 19],
  [4, 22],
  [-21, -5],
  [-31, -29],
  [5, -38],
  [30, -28],
  [39, 7],
  [29, 32],
  [-8, 42],
  [-36, 26],
  [-52, -8],
  [12, 59],
  [-58, -47],
  [-15, -64],
  [51, -50],
  [57, 37],
  [-48, 57],
  [62, -5],
];
const quay = [
  [7, -6],
  [-8, -7],
  [3, -8],
  [-13, 5],
  [14, 7],
  [19, -6],
  [-6, 19],
  [4, 22],
  [-21, -6],
];
const livery = {
  earth: [0xe45e22, 0x72ba9a],
  moon: [0xf1aa32, 0x7ddfea],
  mercury: [0x38aec5, 0xffcb55],
  venus: [0x93bd60, 0xc9ec66],
  mars: [0xffb436, 0x4cdac9],
  jupiter: [0xeda058, 0xbee1e1],
  saturn: [0x50c3c7, 0xf9a95f],
  uranus: [0xdd7759, 0x9addf1],
  neptune: [0xe79629, 0x7ed8fd],
  proximab: [0x53a5aa, 0xff763a],
  trappiste: [0xe2633f, 0x8fcff2],
};

// The inspection stand uses the same models with smoother curves. Its
// independent geometry and material are disposed by the deck visitor.
export function displayItem(label, worldId = 'earth') {
  if (label !== 'Stone' && !itemLabels.includes(label)) throw Error('Unknown cargo item');
  const [accent, mineral] = Object.hasOwn(livery, worldId) ? livery[worldId] : livery.earth;
  const g = shape(label, accent, mineral, true);
  const center = g.boundingBox.getCenter(new T.Vector3());
  g.translate(-center.x, -g.boundingBox.min.y, -center.z);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  const o = new T.Mesh(g, finish());
  o.name = label;
  o.castShadow = o.receiveShadow = true;
  return o;
}

export function scatterObjects(env, b, H, { era, region, city, early, openWater } = {}) {
  const earth = b.id === 'earth';
  const ancient = city && era !== 'modern';
  const palette = early
    ? prehistoric
    : ancient
      ? trade
      : b.giant
        ? equipment
        : earth
          ? city
            ? [...equipment, ...trade]
            : [...equipment, 'Conifer cone']
          : [...equipment, ...minerals, 'Crystal cluster'];
  const floating = ancient || early ? ['Driftwood'] : flotsam;
  const seed = (region?.seed ?? 17) + b.i * 717;
  const [accent, mineral] = livery[b.id];
  const material = finish(),
    models = new Map();
  // Water and rock meshes may alternate on a shore. Keep a hidden reference
  // so that land.js disposes every shared geometry even after a long flight.
  const bank = new T.Group();
  bank.name = 'Field equipment templates';
  bank.visible = false;
  env.add(bank);
  function model(label) {
    if (!models.has(label)) {
      const g = shape(label, accent, mineral);
      models.set(label, g);
      bank.add(new T.Mesh(g, material));
    }
    return models.get(label);
  }
  const pairs = anchors.slice(0, b.giant ? 9 : anchors.length).map(([x, z], i) => {
    if (city && quay[i]) [x, z] = quay[i];
    const items = [0, 1].map((j) => {
      const initial = openWater ? floating[0] : palette[0];
      const mesh = new T.Mesh(model(initial), material);
      // Register the slot with the tractor before the first terrain update.
      mesh.userData.collectible = { label: initial, radius: 0.5, offset: 0, item: true };
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.visible = false;
      env.add(mesh);
      return { mesh, j, spent: new Set(), rotation: new T.Quaternion() };
    });
    return { x, z, i, items };
  });
  const up = new T.Vector3(0, 1, 0),
    n = new T.Vector3();
  const span = b.giant ? 480 : 156;
  function orient(row, h) {
    const { mesh, angle, wet } = row,
      p = mesh.position;
    p.y = wet ? -1.15 : h;
    if (!wet && !b.giant) {
      const r = 0.28;
      n.set(
        H(p.x - r, p.z) - H(p.x + r, p.z),
        2 * r,
        H(p.x, p.z - r) - H(p.x, p.z + r),
      ).normalize();
      mesh.quaternion.setFromUnitVectors(up, n).multiply(row.rotation.setFromAxisAngle(up, angle));
    } else mesh.quaternion.setFromAxisAngle(up, angle);
    row.rotation.copy(mesh.quaternion);
    row.h = h;
  }
  function place(pair, row, u, v, state) {
    const { mesh, j } = row;
    const addr = u + ',' + v,
      k = 2 * pair.i + j;
    const rand = (id) => hash(seed + u * 257 + pair.i * 39, v * 941 + id);
    const shift = (u || v) && !b.giant ? 5 : 0;
    const ax = u * span + pair.x + (rand(1) - 0.5) * shift,
      az = v * span + pair.z + (rand(2) - 0.5) * shift;
    row.addr = addr;
    delete mesh.userData.captured;
    mesh.visible = false;
    if (row.spent.has(addr)) return;
    for (let pass = 0; pass < 12; pass++) {
      const angle = tau * rand(3) + pass * 2.4;
      const d = (j ? 1.66 : 0) + pass * 0.36;
      const x = ax + sin(angle) * d,
        z = az + cos(angle) * d;
      if (b.giant && hypot(x - u * span, z - v * span) > 25.3) continue;
      if (!b.giant && hypot(x, z) < 5.2) continue;
      if (
        j &&
        pair.items[0].mesh.visible &&
        hypot(x - pair.items[0].mesh.position.x, z - pair.items[0].mesh.position.z) < 1.38
      )
        continue;
      const h = b.giant ? 0 : H(x, z),
        wet = earth && h < -1.15;
      if (!Number.isFinite(h) || (!wet && earth && h < -1.0)) continue;
      if (
        !wet &&
        !b.giant &&
        (abs(H(x + 0.37, z) - H(x - 0.37, z)) > 0.47 || abs(H(x, z + 0.37) - H(x, z - 0.37)) > 0.47)
      )
        continue;
      if (
        state.clearance?.(x, z) > 0.08 ||
        state.clearance?.(x + 0.39, z) > 0.2 ||
        state.clearance?.(x - 0.39, z) > 0.2
      )
        continue;
      if (
        state.wildlife?.children.some(
          (o) =>
            o.visible && o.userData.collectible && hypot(o.position.x - x, o.position.z - z) < 1.25,
        )
      )
        continue;
      const choices = wet ? floating : palette;
      const label = choices[(k + Math.floor(rand(19) * choices.length)) % choices.length];
      const size = 0.87 + 0.24 * rand(j + 8);
      mesh.geometry = model(label);
      mesh.scale.setScalar(size);
      mesh.name = label;
      const bb = mesh.geometry.boundingBox;
      const radius = mesh.geometry.boundingSphere.radius * size;
      mesh.userData.collectible = {
        label,
        radius,
        offset: (bb.max.y + bb.min.y) * 0.5 * size,
        item: true,
      };
      mesh.userData.releaseCentre = { x, z, radius: min(radius, 0.75) };
      mesh.position.set(x, 0, z);
      row.wet = wet;
      row.angle = rand(11 + j) * 1.54 - 0.77;
      row.phase = rand(j + 16) * tau;
      orient(row, h);
      mesh.visible = true;
      return;
    }
  }
  return function update(dt, t, state) {
    const ship = state.craft?.position;
    const p =
      state.arrivalAnchor ||
      (state.local?.active ? ship : state.eye) ||
      state.local?.anchor ||
      ship;
    if (!p) return;
    for (const pair of pairs) {
      const u = round((p.x - (b.giant ? 0 : pair.x)) / span),
        v = round((p.z - (b.giant ? 0 : pair.z)) / span);
      for (const row of pair.items) {
        const { mesh } = row;
        if (mesh.userData.capturing) continue;
        if (mesh.userData.captured) {
          row.spent.add(row.addr);
          mesh.visible = false;
        }
        if (u !== row.u || v !== row.v) {
          row.u = u;
          row.v = v;
          place(pair, row, u, v, state);
        }
        if (!mesh.visible) continue;
        const { x, z } = mesh.position;
        const near = abs(x - p.x) < 42 && abs(z - p.z) < 42;
        if (!row.wet && !b.giant && near) {
          const h = H(x, z);
          if (h !== row.h) orient(row, h);
        }
        const strength =
          state.local?.active && near && ship ? max(0, 1 - ship.distanceTo(mesh.position) / 14) : 0;
        mesh.quaternion.copy(row.rotation);
        if (row.wet) {
          mesh.position.y = -1.15 + (0.036 + 0.094 * strength) * sin(1.68 * t + row.phase);
          mesh.rotateX((0.064 + 0.21 * strength) * sin(1.34 * t + row.phase));
          mesh.rotateZ(0.052 * sin(2.08 * t + row.phase));
        } else if (strength) {
          mesh.rotateX(0.017 * strength * sin(38 * t + row.phase));
          mesh.rotateZ(0.012 * strength * cos(45 * t + row.phase));
        }
      }
    }
  };
}
