import * as T from 'three';
import { deepSkin, lightOrgans } from './deep-skin.js';

const kinds = ['lanternfish', 'angler', 'jelly', 'drifter', 'squid', 'cucumber', 'amphipod'];
const tau = 2 * Math.PI;
const { sin, cos, abs, pow, sqrt, exp } = Math;
const { lerp } = T.MathUtils;
const sides = [-1, 1];
const pearl = 0xb1f9ff,
  cyan = 0x17cbff,
  gold = 0xffb65b;
const V = ([x, y, z]) => new T.Vector3(x, y, z);
const mix = (a, b, u) => a.map((x, i) => lerp(x, b[i], u));
function polar(rad, y, a) {
  return [rad * cos(a), y, rad * sin(a)];
}
function pack() {
  return { p: [], c: [], o: [], index: [], w: [] };
}
const color = new T.Color();

// Parametric lofts, skin, fins and elastic filaments are packed into a
// few meshes per animal. Retain separate response phases for each organ.
function sculpt(kind) {
  const solid = pack(),
    veil = pack(),
    halos = pack();
  let shell = false,
    flex = 0;
  function vertex(data, p, c, e, phase) {
    data.p.push(...p);
    color.set(c);
    data.c.push(color.r, color.g, color.b);
    data.o.push(e, phase, flex);
  }
  function surface(n, m, fn, c, e = 0, phase = 0, wrap = false) {
    const g = shell ? veil : solid,
      start = g.p.length / 3,
      columns = wrap ? n : n + 1;
    for (let j = 0; j <= m; j++)
      for (let i = 0; i < columns; i++) {
        const u = i / n,
          v = j / m,
          p = fn(u, v);
        vertex(g, p, typeof c === 'function' ? c(u, v) : c, e, phase);
        if (j === m || i === n) continue;
        const a = start + j * columns + i,
          b = start + j * columns + ((i + 1) % columns);
        g.index.push(a, b, a + columns, b, b + columns, a + columns);
      }
  }
  function oval(p, r, c, e = 0, phase = 0, steps = 8) {
    surface(
      steps,
      Math.max(4, steps >> 1),
      (u, v) => {
        const a = tau * u,
          b = (v - 0.5) * Math.PI;
        return [p[0] + r[0] * cos(a) * cos(b), p[1] + r[1] * sin(b), p[2] + r[2] * sin(a) * cos(b)];
      },
      c,
      e,
      phase,
      true,
    );
  }
  function glow(p, r, c, phase, energy = 1, halo = 1) {
    const was = shell;
    shell = false;
    oval(p, [r, r, r], c, energy * 2.6, phase, r > 0.018 ? 12 : 6);
    vertex(halos, p, c, energy * 0.49, phase);
    halos.w.push(r * 14.7 * halo);
    shell = was;
  }
  function strand(points, width, c, e = 0, phase = 0, end = 1, steps = points.length * 2, ns = 5) {
    const curve = new T.CatmullRomCurve3(points.map(V), false, 'catmullrom', 0.44);
    const frames = curve.computeFrenetFrames(steps, false);
    const line = curve.getPoints(steps);
    surface(
      ns,
      steps,
      (u, v) => {
        const i = Math.round(v * steps),
          a = tau * u,
          r = width * lerp(1, end, v);
        return line[i]
          .clone()
          .addScaledVector(frames.normals[i], r * cos(a))
          .addScaledVector(frames.binormals[i], r * sin(a))
          .toArray();
      },
      c,
      e,
      phase,
      true,
    );
  }
  function fan(base, edge, c, bones, emission = 0.14) {
    const a = new T.CatmullRomCurve3(base.map(V)),
      b = new T.CatmullRomCurve3(edge.map(V));
    const at = (u, v) => a.getPoint(u).lerp(b.getPoint(u), v).toArray();
    shell = true;
    surface(16, 5, at, c);
    shell = false;
    for (let j = 0; j <= bones; j++) {
      const f = j / bones;
      strand([at(f, 0), at(f, 1)], 0.0027, c, emission, f * 3, 0.46, 3, 4);
    }
    strand(
      b.getPoints(10).map((p) => p.toArray()),
      0.003,
      c,
      emission * 2,
    );
  }
  function eye(p, r, s, iris) {
    oval(p, [r * 0.66, r, r], 0x10172a, 0, 0, 16);
    const rim = [p[0] + s * 0.29 * r, p[1] + 0.09 * r, p[2] + r * 0.19];
    oval(rim, [r * 0.52, r * 0.86, r * 0.82], iris, 0.48, 0, 16);
    oval(
      [rim[0] + s * r * 0.19, rim[1], rim[2] + r * 0.05],
      [r * 0.41, r * 0.69, r * 0.66],
      0x060818,
      0,
      0,
      16,
    );
    oval(
      [rim[0] + s * r * 0.57, rim[1] + r * 0.32, rim[2] + r * 0.24],
      [r * 0.075, r * 0.13, r * 0.13],
      0xf9ffff,
      1.36,
    );
  }
  function body(rows, c, div = 32) {
    // Station format [Z, centre Y, radius X, radius Y].
    const cols = rows[0].map((_, k) => rows.map((row) => row[k]));
    function station(v) {
      const x = v * (rows.length - 1),
        i = Math.min(Math.floor(x), rows.length - 2),
        f = x - i;
      return cols.map((a) =>
        interpolate(a[Math.max(0, i - 1)], a[i], a[i + 1], a[Math.min(i + 2, a.length - 1)], f),
      );
    }
    surface(
      div,
      (rows.length - 1) * 4,
      (u, v) => {
        const [z, y, rx, ry] = station(v),
          a = tau * u;
        return [Math.max(0, rx) * cos(a), y + Math.max(0, ry) * sin(a), z];
      },
      c,
      0,
      0,
      true,
    );
  }
  const index = kinds.indexOf(kind);
  if (index < 0) throw new RangeError('Unknown deep-water rig');
  if (index === 0 || index === 1) {
    const angler = index === 1;
    const fin = angler ? 0x68557f : 0x6199b8;
    if (angler) {
      body(
        [
          [-0.397, 0.04, 0, 0],
          [-0.33, 0.03, 0.035, 0.047],
          [-0.22, 0.008, 0.088, 0.105],
          [-0.105, -0.025, 0.151, 0.174],
          [0.045, -0.048, 0.22, 0.221],
          [0.19, -0.025, 0.236, 0.224],
          [0.3, -0.024, 0.198, 0.185],
          [0.35, -0.025, 0.093, 0.124],
          [0.382, -0.025, 0, 0],
        ],
        (u, v) => (sin(tau * u) < -0.6 ? 0x533944 : v < 0.43 ? 0x423959 : 0x282238),
      );
      // The open mouth has an inset throat, two raised lip ridges and
      // unequal, inward-curving teeth on both jaws.
      function lip(u, r = 1) {
        const a = tau * u;
        const h = sin(a) * r;
        return [
          0.207 * cos(a) * r * (1 - 0.18 * h),
          -0.017 + 0.159 * h,
          0.391 + 0.032 * r - 0.082 * h,
        ];
      }
      surface(48, 8, (u, v) => lip(u, v), 0x130913, 0, 0, true);
      surface(
        48,
        8,
        (u, v) => {
          const p = [0.222 * cos(u * tau), -0.023 + 0.193 * sin(u * tau), 0.226];
          const q = mix(p, lip(u), v);
          q[0] *= 1 + 0.038 * sin(v * Math.PI);
          q[1] -= 0.028 * sin(v * Math.PI);
          return q;
        },
        (u, v) => (v < 0.68 ? 0x342039 : 0x55314a),
        0,
        0,
        true,
      );
      for (let j = 0; j < 2; j++) {
        const path = Array.from({ length: 49 }, (_, i) => lip(i / 48, 1 - 0.071 * j));
        strand(path, j ? 0.008 : 0.021, j ? 0xae7564 : 0x58415c, 0, 0, 1, 56, 8);
      }
      for (let i = 0; i < 40; i++) {
        const u = (i + 0.14) / 40;
        const p = lip(u, 0.895),
          q = lip(u, 0.64 + 0.115 * cos(i * 71) + 0.09 * sin(i * 41));
        q[2] = p[2] - 0.014 + Math.max(0, q[2] - p[2]);
        const middle = mix(p, q, 0.43);
        middle[2] += 0.008;
        strand([p, middle, q], 0.0068, 0xffe0ba, 0.15, 0, 0.05, 6);
      }
      for (const s of sides) {
        eye([s * 0.157, 0.126, 0.273], 0.038, s, 0xe69350);
        const ridge = [
          [s * 0.146, 0.141, 0.342],
          [s * 0.165, 0.174, 0.265],
          [s * 0.162, 0.115, 0.091],
          [s * 0.127, 0.103, -0.045],
        ];
        strand(ridge, 0.017, 0x594260, 0.12, 0, 0.07);
        for (let j = 0; j < 3; j++)
          strand(
            [
              [s * 0.218, 0.042, 0.123 - 0.022 * j],
              [s * (0.234 - 0.009 * j), -0.034, 0.129 - 0.024 * j],
              [s * 0.181, -0.125, 0.095 - 0.021 * j],
            ],
            0.0043,
            0x82525d,
            0.1,
          );
      }
      flex = 1;
      strand(
        [
          [0, 0.175, 0.2],
          [0, 0.285, 0.19],
          [0, 0.39, 0.285],
          [0, 0.414, 0.438],
          [0, 0.37, 0.509],
          [0, 0.254, 0.528],
        ],
        0.0086,
        0x83ada9,
        0.29,
        0,
        0.41,
        34,
      );
      glow([0, 0.242, 0.528], 0.029, 0x7cffe7, 0.7, 2.1, 1.52);
      glow([0, 0.216, 0.53], 0.01, pearl, 1.3, 1.5);
      flex = 0;
    } else {
      body(
        [
          [-0.324, 0.011, 0, 0],
          [-0.31, 0.01, 0.014, 0.029],
          [-0.184, 0.003, 0.041, 0.068],
          [0.005, -0.002, 0.08, 0.118],
          [0.163, -0.006, 0.093, 0.133],
          [0.316, 0.003, 0.08, 0.112],
          [0.395, 0.012, 0.061, 0.07],
          [0.467, 0.026, 0, 0],
        ],
        (u, v) => (sin(tau * u) > 0.4 ? 0x264165 : sin(tau * u) < -0.55 ? 0x929dae : 0x486780),
      );
      for (const s of sides) {
        eye([s * 0.071, 0.034, 0.325], 0.067, s, 0x84f1ff);
        strand(
          [
            [s * 0.021, 0.028, 0.457],
            [s * 0.065, 0.006, 0.384],
            [s * 0.079, -0.032, 0.317],
            [s * 0.066, -0.057, 0.27],
          ],
          0.0046,
          0x0c2138,
        );
        strand(
          [
            [s * 0.043, 0.085, 0.245],
            [s * 0.092, -0.006, 0.224],
            [s * 0.066, -0.088, 0.185],
          ],
          0.006,
          0x88aabd,
          0.04,
        );
        for (let j = 0; j < 16; j++) {
          const z = 0.24 - j * 0.032,
            h = Math.max(0, 1 - Math.pow((z - 0.132) / 0.435, 2)),
            r = 0.105 * sqrt(h);
          glow(
            [s * r * 0.696, -0.023 - 0.063 * h + 0.025 * cos(0.2 + j * 0.35), z],
            0.008 + (j % 3) * 0.0008,
            cyan,
            j * 0.46,
            1.38,
          );
          if (j % 3 === 0) glow([s * r * 0.955, 0.015, z], 0.007, 0x98ffd7, j * 0.41, 1.08);
        }
        for (let j = 0; j < 6; j++) {
          const z = 0.15 - 0.039 * j;
          strand(
            [
              [s * (0.068 - j * 0.003), 0.081, z],
              [s * (0.094 - j * 0.003), 0.008, z - 0.031],
              [s * (0.082 - j * 0.004), -0.056, z],
            ],
            0.0016,
            0x7996ac,
            0.17,
          );
        }
      }
    }
    for (const s of sides) {
      const x = s * (angler ? 0.204 : 0.074),
        z = angler ? 0.048 : 0.172;
      fan(
        [
          [x, -0.026, z],
          [x, -0.052, z - 0.06],
        ],
        [
          [x, -0.026, z],
          [1.6 * x, -0.076, z - 0.142],
          [1.74 * x, -0.121, z - 0.191],
          [1.36 * x, -0.126, z - 0.164],
          [x, -0.052, z - 0.06],
        ],
        fin,
        7,
      );
    }
    const z = angler ? -0.322 : -0.302;
    fan(
      [
        [0, 0.042, z],
        [0, -0.021, z],
      ],
      [
        [0, 0.042, z],
        [0, 0.123, -0.45],
        [0, 0.12, -0.493],
        [0, 0.006, angler ? -0.52 : -0.42],
        [0, -0.116, -0.485],
        [0, -0.098, -0.436],
        [0, -0.021, z],
      ],
      fin,
      13,
    );
    fan(
      [
        [0, 0.1, angler ? -0.048 : 0.103],
        [0, 0.087, -0.11],
        [0, 0.035, -0.245],
      ],
      [
        [0, 0.1, angler ? -0.048 : 0.103],
        [0, 0.199, -0.043],
        [0, 0.14, -0.13],
        [0, 0.035, -0.245],
      ],
      fin,
      9,
    );
    fan(
      [
        [0, -0.081, -0.038],
        [0, -0.027, -0.25],
      ],
      [
        [0, -0.081, -0.038],
        [0, -0.121, -0.16],
        [0, -0.027, -0.25],
      ],
      fin,
      7,
    );
  }
  if (index === 2 || index === 3) {
    const crown = index === 2;
    const lobes = crown ? 22 : 8;
    // Everted bell, red central disk with radial canals and a scalloped
    // margin. The invented drifter gets eight swept ciliary rows.
    function bell(u, v) {
      const a = tau * u;
      if (crown) {
        const r =
          0.31 *
          sin(v * 1.66) *
          (1 - 0.13 * exp(-((v - 0.706) ** 2) * 122)) *
          (1 + 0.033 * sin(a * lobes) * v * v);
        return polar(r, 0.125 + 0.222 * cos(v * 1.72) + 0.013 * sin(a * lobes) * v * v, a);
      }
      const r = 0.216 * sin(Math.PI * v) * (1 + 0.064 * cos(8 * a + v * 2.4)) * (1.32 - v * 0.64);
      return polar(r, 0.07 + 0.367 * cos(Math.PI * v), a);
    }
    shell = true;
    surface(crown ? 110 : 72, 28, bell, crown ? 0xb05176 : 0x6885ca, 0, 0, true);
    shell = false;
    oval(
      [0, crown ? 0.201 : 0.07, 0],
      crown ? [0.122, 0.085, 0.122] : [0.08, 0.295, 0.08],
      crown ? 0xff452a : 0x483598,
      crown ? 0.76 : 0.64,
      0,
      26,
    );
    for (let i = 0; i < lobes; i++) {
      const u = i / lobes,
        a = tau * u;
      const tint = crown ? (i % 2 ? 0xef644b : 0xffae74) : i % 2 ? 0x6245fe : 0x16f7d0;
      const channel = Array.from({ length: 20 }, (_, j) =>
        bell(u, crown ? 0.12 + (0.88 * j) / 19 : (j + 1) / 21),
      );
      strand(channel, crown ? 0.0032 : 0.0036, tint, crown ? 0.86 : 1.49, a, 1, 20);
      if (!crown) {
        const inner = channel.map(([x, y, z]) => [x * 0.7, y, z * 0.7]);
        strand(inner, 0.0044, i % 2 ? 0xb03cff : 0x30c5ff, 0.85, a, 1, 20);
      }
      if (crown) {
        glow(bell(u, 0.906), 0.013, 0x15ceff, a, 1.5, 1.46);
        const end = bell(u, 1);
        const gap = i === 0 ? 0.704 : 0.29 + 0.131 * sin(i * 9.3);
        const line = [end];
        for (let j = 1; j <= 15; j++) {
          const f = j / 15;
          const r = 0.302 + 0.045 * sin(7 * f + i) * f - 0.138 * f;
          line.push(polar(r, end[1] - gap * f, a + 0.07 * sin(f * 6) * f));
        }
        strand(line, i % 3 === 0 ? 0.006 : 0.0042, i % 2 ? 0xff8a6a : 0x49bcd4, 0.83, a, 0.21, 21);
        const edge = Array.from({ length: 7 }, (_, j) => bell((i + j / 6) / lobes, 1));
        strand(edge, 0.0043, 0xffc88e, 1.3, a, 1, 8);
      } else {
        for (let j = 1; j < 18; j++) {
          const v = j / 18;
          const hue = new T.Color().setHSL((1.16 - v * 0.77 + u * 0.13) % 1, 0.95, 0.64).getHex();
          strand(
            [bell(u - 0.012, v), bell(u, v), bell(u + 0.012, v)],
            0.004,
            hue,
            2.32,
            a + 8 * v,
            1,
            4,
          );
          if (j % 3 === 0) glow(bell(u, v), 0.008, hue, a + 6 * v, 0.79, 1.11);
        }
      }
    }
    const n = crown ? 8 : 4;
    for (let i = 0; i < n; i++) {
      const a = (tau * i) / n;
      const pts = Array.from({ length: 16 }, (_, j) => {
        const f = j / 15;
        return polar(
          crown ? 0.101 + 0.028 * sin(f * 9) : 0.063 + 0.052 * sin(f * 7),
          crown ? 0.18 - 0.4 * f : -0.23 - 0.28 * f,
          a + f * 0.7,
        );
      });
      strand(pts, crown ? 0.021 : 0.007, crown ? 0xeb6c6c : 0x8c92fe, 0.57, a, 0.09);
      if (!crown) glow(pts[15], 0.007, cyan, a);
    }
  }
  if (index === 4) {
    const wine = 0x9a304a,
      rose = 0xe35d47;
    body(
      [
        [-0.167, -0.004, 0, 0],
        [-0.117, 0, 0.092, 0.101],
        [-0.037, 0, 0.127, 0.121],
        [0.036, 0.015, 0.11, 0.115],
        [0.185, 0.023, 0.139, 0.162],
        [0.35, 0.014, 0.112, 0.137],
        [0.435, 0.019, 0.079, 0.076],
        [0.477, 0.026, 0, 0],
      ],
      (u, v) => (sin(tau * u) > 0.16 ? wine : 0x642039),
    );
    for (const s of sides) {
      eye([s * 0.109, 0.02, -0.007], 0.074, s, 0x659bff);
      glow([s * 0.106, 0.078, 0.283], 0.012, cyan, s * 1.74, 1.4);
      flex = 1;
      fan(
        [
          [s * 0.1, 0.066, 0.328],
          [s * 0.12, 0.083, 0.2],
        ],
        [
          [s * 0.1, 0.066, 0.328],
          [s * 0.187, 0.11, 0.36],
          [s * 0.265, 0.103, 0.29],
          [s * 0.24, 0.1, 0.211],
          [s * 0.12, 0.083, 0.2],
        ],
        0xb74849,
        8,
        0.17,
      );
      flex = 0;
      const path = [
        [s * 0.108, -0.045, -0.094],
        [s * 0.132, -0.108, -0.31],
        [s * 0.156, -0.093, -0.42],
        [s * 0.17, -0.164, -0.49],
        [s * 0.14, -0.209, -0.552],
      ];
      strand(path, 0.0036, rose, 0.49, s, 0.23);
    }
    function arm(a, t) {
      const j = t * t,
        r = 0.076 + t * 0.14 + 0.048 * sin(t * 4.5) - 0.058 * j + 0.012 * sin(a * 5 + 4 * t);
      const b = a + 0.17 * t;
      return [r * cos(b), r * sin(b), -0.064 - t * (0.412 + 0.066 * sin(3 * a + 1.2))];
    }
    for (let i = 0; i < 8; i++) {
      const a = (tau * i) / 8;
      const path = Array.from({ length: 14 }, (_, j) => arm(a, j / 13));
      strand(path, 0.028, rose, 0.27, a, 0.186, 21, 7);
      shell = true;
      surface(
        9,
        16,
        (u, v) => {
          const t = v * (0.839 - 0.153 * sin(u * Math.PI));
          const p = arm(a + (u * tau) / 8, t);
          const r = 1 - 0.15 * sin(Math.PI * u) * t;
          return [p[0] * r, p[1] * r, p[2]];
        },
        wine,
        0.14,
        a,
      );
      shell = false;
      for (let j = 4; j < 12; j++) {
        const p = path[j];
        strand(
          [p, [p[0] * 0.72, p[1] * 0.72, p[2] - 0.014]],
          0.0034,
          0xe5aa77,
          0.42,
          a,
          0.18,
          2,
          4,
        );
      }
      glow(path[13], 0.01, cyan, a, 1.45, 1.18);
    }
  }
  if (index === 5) {
    const apricot = 0xff7c58;
    shell = true;
    body(
      [
        [-0.427, -0.076, 0, 0],
        [-0.382, -0.034, 0.106, 0.123],
        [-0.234, 0.013, 0.183, 0.149],
        [0.027, 0.048, 0.203, 0.142],
        [0.235, 0.044, 0.186, 0.134],
        [0.345, 0.028, 0.14, 0.098],
        [0.39, 0.021, 0, 0],
      ],
      apricot,
    );
    shell = false;
    strand(
      [
        [-0.04, 0, 0.37],
        [0.075, -0.012, 0.221],
        [-0.071, -0.026, 0.113],
        [0.072, 0.04, -0.041],
        [-0.092, 0, -0.105],
        [0.029, -0.044, -0.241],
        [0, -0.045, -0.406],
      ],
      0.057,
      0xce4137,
      0.34,
      0,
      0.38,
      39,
      10,
    );
    for (let i = 0; i < 15; i++) {
      const a = (tau * i) / 15;
      const crown = (v) => [
        cos(a) * 0.156 * (1 + 0.24 * v),
        0.022 + sin(a) * 0.091 * (1 + 0.48 * v),
        0.3 + v * (0.14 + 0.04 * sin(i * 5)),
      ];
      strand([crown(0), crown(0.6), crown(1)], 0.011, apricot, 0.43, a, 0.23);
      glow(crown(1), 0.007, cyan, a, 0.96);
    }
    for (const s of sides) {
      flex = 1;
      fan(
        [
          [s * 0.119, 0.048, 0.323],
          [s * 0.155, 0.055, 0.128],
          [s * 0.101, 0.037, -0.227],
        ],
        [
          [s * 0.119, 0.048, 0.323],
          [s * 0.274, 0.103, 0.34],
          [s * 0.339, 0.151, 0.133],
          [s * 0.296, 0.161, -0.074],
          [s * 0.101, 0.037, -0.227],
        ],
        0xff9079,
        11,
        0.32,
      );
      fan(
        [
          [s * 0.119, -0.029, -0.117],
          [s * 0.101, -0.063, -0.332],
        ],
        [
          [s * 0.119, -0.029, -0.117],
          [s * 0.213, -0.091, -0.308],
          [s * 0.184, -0.085, -0.455],
          [s * 0.101, -0.063, -0.332],
        ],
        0xea8379,
        6,
        0.34,
      );
      flex = 0;
      for (let i = 0; i < 10; i++) {
        const f = (i + 0.6) / 10;
        const p = [s * (0.121 + 0.079 * sin(Math.PI * f)), 0.067 - 0.127 * f * f, 0.291 - 0.63 * f];
        const q = [p[0] * 1.152, p[1] - 0.123, p[2] - 0.052];
        strand([p, q], 0.017, 0xfc9776, 0.36, f * 4, 0.153, 5);
        glow(q, 0.008, 0x82ffe4, f * 4, 1.2);
      }
    }
  }
  if (index === 6) {
    // Interlocked plates, two antenna pairs, seven limb pairs, pleopods
    // and a split uropod fan give the amphipod a curled laterally flat body.
    const bone = 0xe7ba9c,
      rim = 0xffce93;
    const spine = (f) => [0, 0.121 - 0.404 * pow(f, 2.6), 0.327 - 0.65 * sin(1.92 * f)];
    for (let i = 0; i < 12; i++) {
      const f = i / 11,
        p = spine(f);
      const k = 1 - 0.68 * f * f;
      oval(p, [0.098 * k, 0.134 * k, 0.1 * k], i % 2 ? 0xc99e87 : 0xb98477, 0.088, 0, 15);
      const a = Array.from({ length: 13 }, (_, j) => [
        0.099 * k * cos((Math.PI * j) / 12),
        p[1] + 0.134 * k * sin((Math.PI * j) / 12),
        p[2],
      ]);
      strand(a, 0.0048, rim, 0.13, 0, 0.83, 14);
      if (i >= 1 && i <= 7) {
        for (const s of sides) {
          const d = i <= 3 ? 0.105 : -0.091;
          const p0 = [s * 0.066, p[1] - 0.039, p[2]];
          const p1 = [s * 0.117, p[1] - 0.105, p[2] + d * 0.56];
          const p2 = [s * 0.093, p[1] - 0.212, p[2] + d * 1.32];
          const p3 = [s * 0.074, p[1] - 0.268, p[2] + d * 0.77];
          flex = 1;
          strand([p0, p1, p2], i < 3 ? 0.019 : 0.013, bone, 0.14, 0, 0.72, 8);
          strand([p2, p3, [p3[0], p3[1] - 0.021, p3[2] - 0.01]], 0.009, rim, 0.17, 0, 0.055, 7);
          oval(p1, [0.018, 0.016, 0.024], rim, 0.15);
          flex = 0;
        }
      }
    }
    for (const s of sides) {
      for (let i = 0; i < 2; i++) {
        flex = 0.43;
        strand(
          [
            [s * 0.036, 0.125, 0.377],
            [s * 0.086, 0.127 - i * 0.036, 0.475],
            [s * 0.121, 0.179 - i * 0.126, 0.52],
            [s * 0.152, 0.261 - i * 0.285, 0.567],
          ],
          0.0075,
          bone,
          0.17,
          0,
          0.025,
          14,
        );
        flex = 0;
      }
      fan(
        [
          [s * 0.013, -0.168, -0.336],
          [s * 0.021, -0.213, -0.292],
        ],
        [
          [s * 0.013, -0.168, -0.336],
          [s * 0.118, -0.288, -0.399],
          [s * 0.143, -0.342, -0.349],
          [s * 0.021, -0.213, -0.292],
        ],
        bone,
        4,
        0.1,
      );
      for (let i = 0; i < 4; i++) {
        flex = 0.82;
        const y = -0.04 - i * 0.044;
        strand(
          [
            [s * 0.04, y, -0.236],
            [s * 0.064, y - 0.026, -0.151],
            [s * 0.053, y - 0.039, -0.078],
          ],
          0.011,
          rim,
          0.13,
          0,
          0.17,
        );
        flex = 0;
      }
      for (let i = 1; i < 9; i++) {
        const p = spine(i / 11);
        p[0] = s * 0.103 * (1 - 0.48 * (i / 11) ** 2);
        p[1] += 0.054;
        glow(p, 0.007, gold, i * 0.38, 0.42);
      }
    }
  }
  return [solid, veil, halos];
}
function interpolate(a, b, c, d, t) {
  const l = (c - a) * 0.5,
    r = (d - b) * 0.5;
  return b + t * (l + t * (3 * (c - b) - 2 * l - r + t * (2 * (b - c) + l + r)));
}

// Geometry is immutable and shared only while a pod is alive. The animation
// uniforms and materials are private to each animal, even within a shoal.
const models = new Map();
function acquire(kind) {
  let entry = models.get(kind);
  if (!entry) {
    const sections = sculpt(kind).map((data, i) => {
      const geo = new T.BufferGeometry();
      const attribute = (key, arr, count = 3) =>
        geo.setAttribute(key, new T.Float32BufferAttribute(arr, count));
      attribute('position', data.p);
      attribute('organ', data.o);
      if (i === 2) {
        attribute('tint', data.c);
        attribute('diameter', data.w, 1);
      } else {
        attribute('color', data.c);
        geo.setIndex(data.index);
        geo.computeVertexNormals();
      }
      geo.computeBoundingSphere();
      geo.boundingSphere.radius += 0.176;
      return geo;
    });
    entry = { sections, users: 0 };
    models.set(kind, entry);
  }
  entry.users++;
  return entry;
}

export function deepRig(kind, seed = 0) {
  const type = kinds.indexOf(kind);
  const variant = (seed * 0.61803398875) % 1;
  const root = new T.Group();
  root.name = kind;
  let phase = variant * tau;
  const beat = { value: new T.Vector4(phase, 0, 0, 0) };
  const meshes = [];
  const entry = acquire(kind);
  let disposed = false;
  entry.sections.forEach((geo, i) => {
    const o =
      i === 2
        ? new T.Points(geo, lightOrgans(type, beat))
        : new T.Mesh(geo, deepSkin(type, beat, i === 1));
    if (i === 2) o.raycast = () => {};
    o.name = kind + [' body', ' membrane', ' photophores'][i];
    root.add(o);
    meshes.push(o);
  });
  return {
    root,
    animate(dt, t, { speed = 0, alert = 0, turn = 0, exposure = 0 } = {}) {
      const rate = [3.7, 2.4, 1.78, 1.57, 2.65, 2.1, 3.4][type];
      phase += dt * (rate * (0.8 + 0.42 * variant) + Math.min(5, speed) * 0.93 + alert * 3.36);
      beat.value.set(phase, alert, Math.min(1, speed * 0.52), exposure);
      for (const o of meshes) o.rotation.z = 0.029 * sin(phase * 0.71) + turn * 0.121;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      for (const o of meshes) o.material.dispose();
      if (--entry.users === 0) {
        for (const g of entry.sections) g.dispose();
        models.delete(kind);
      }
      root.clear();
    },
  };
}
