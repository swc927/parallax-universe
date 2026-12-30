import * as T from 'three';
import { marineSkin } from './marine-skin.js';

const { PI, sin, cos, hypot, max, min, abs, floor } = Math;
const { clamp, smoothstep } = T.MathUtils;
const TAU = PI * 2;
// Stations run from the nose to the trailing edge, in fractions of total
// length. The dorsal line, ventral line and beam are independent splines.
// Fin stations run outwards, and give leading and trailing positions,
// thickness and vertical rake (or height for the horizontal surfaces).
const anatomy = {
  shark: {
    length: 3.5,
    height: 1.28,
    colour: 0x917f70,
    body: [
      [0, 0.008, -0.005, 0.009],
      [0.008, 0.018, -0.012, 0.033],
      [0.033, 0.03, -0.02, 0.057],
      [0.093, 0.052, -0.036, 0.071],
      [0.16, 0.066, -0.055, 0.075],
      [0.245, 0.078, -0.069, 0.078],
      [0.34, 0.081, -0.072, 0.076],
      [0.44, 0.071, -0.061, 0.068],
      [0.55, 0.053, -0.044, 0.049],
      [0.665, 0.031, -0.023, 0.029],
      [0.755, 0.021, -0.014, 0.019],
      [0.802, 0.018, -0.01, 0.014],
      [0.835, 0.026, 0.001, 0.01],
      [0.876, 0.051, 0.038, 0.003],
      [0.9, 0.078, 0.076, 0.001],
    ],
    dorsal: [
      [0.069, 0.281, 0.446, 0.015],
      [0.087, 0.311, 0.405, 0.011],
      [0.111, 0.342, 0.402, 0.008],
      [0.137, 0.377, 0.409, 0.005],
      [0.152, 0.405, 0.419, 0.003],
      [0.155, 0.416, 0.42, 0.001],
    ],
    pectoral: [
      [0.042, 0.193, 0.313, 0.014, -0.027],
      [0.094, 0.222, 0.313, 0.012, -0.034],
      [0.144, 0.268, 0.326, 0.008, -0.053],
      [0.197, 0.324, 0.369, 0.004, -0.073],
      [0.219, 0.356, 0.374, 0.002, -0.079],
      [0.221, 0.366, 0.37, 0.0006, -0.081],
    ],
    tail: [
      [0.005, 0.768, 0.891, 0.014],
      [0.029, 0.806, 0.875, 0.012],
      [0.064, 0.847, 0.91, 0.009],
      [0.115, 0.897, 0.951, 0.006],
      [0.145, 0.937, 0.973, 0.004],
      [0.157, 0.949, 0.969, 0.003],
      [0.169, 0.961, 0.989, 0.003],
      [0.189, 0.994, 1, 0.001],
    ],
    lower: [
      [0.001, 0.797, 0.892, 0.01],
      [0.021, 0.802, 0.867, 0.008],
      [0.056, 0.82, 0.863, 0.005],
      [0.088, 0.849, 0.874, 0.004],
      [0.107, 0.88, 0.89, 0.001],
    ],
  },
  dolphin: {
    length: 2.7,
    height: 0.85,
    colour: 0x678da4,
    body: [
      [0, -0.021, -0.027, 0.006],
      [0.008, -0.014, -0.032, 0.016],
      [0.052, -0.009, -0.032, 0.022],
      [0.081, -0.008, -0.034, 0.029],
      [0.097, 0.017, -0.039, 0.042],
      [0.111, 0.043, -0.043, 0.052],
      [0.145, 0.065, -0.05, 0.065],
      [0.222, 0.082, -0.065, 0.073],
      [0.318, 0.089, -0.072, 0.076],
      [0.405, 0.083, -0.067, 0.071],
      [0.52, 0.062, -0.056, 0.059],
      [0.65, 0.042, -0.043, 0.039],
      [0.761, 0.033, -0.039, 0.027],
      [0.832, 0.023, -0.026, 0.019],
      [0.897, 0.016, -0.015, 0.018],
      [0.955, 0.005, -0.006, 0.008],
      [0.965, 0.001, -0.002, 0.002],
    ],
    dorsal: [
      [0.073, 0.324, 0.528, 0.014],
      [0.084, 0.351, 0.503, 0.014],
      [0.105, 0.381, 0.465, 0.011],
      [0.134, 0.405, 0.451, 0.008],
      [0.151, 0.43, 0.462, 0.006],
      [0.166, 0.47, 0.491, 0.003],
      [0.168, 0.489, 0.493, 0.001],
    ],
    pectoral: [
      [0.042, 0.215, 0.299, 0.012, -0.024],
      [0.081, 0.242, 0.307, 0.01, -0.043],
      [0.122, 0.293, 0.339, 0.006, -0.078],
      [0.149, 0.342, 0.38, 0.004, -0.103],
      [0.156, 0.37, 0.382, 0.002, -0.106],
    ],
    tail: [
      [0, 0.862, 0.947, 0.012, 0],
      [0.016, 0.865, 0.968, 0.012, 0.001],
      [0.062, 0.884, 0.965, 0.009, 0.005],
      [0.098, 0.912, 0.961, 0.006, 0.01],
      [0.123, 0.943, 0.973, 0.004, 0.018],
      [0.149, 0.995, 1, 0.0008, 0.029],
    ],
  },
  whale: {
    length: 13,
    height: 3.38,
    colour: 0x394758,
    body: [
      [0, 0.024, 0.003, 0.009],
      [0.011, 0.037, -0.016, 0.048],
      [0.047, 0.048, -0.048, 0.07],
      [0.107, 0.055, -0.074, 0.082],
      [0.182, 0.072, -0.084, 0.087],
      [0.239, 0.083, -0.087, 0.084],
      [0.308, 0.089, -0.08, 0.087],
      [0.412, 0.086, -0.071, 0.08],
      [0.521, 0.068, -0.059, 0.069],
      [0.587, 0.058, -0.051, 0.057],
      [0.626, 0.059, -0.042, 0.048],
      [0.682, 0.044, -0.035, 0.038],
      [0.768, 0.037, -0.028, 0.025],
      [0.851, 0.028, -0.025, 0.019],
      [0.902, 0.013, -0.014, 0.021],
      [0.962, 0.003, -0.003, 0.002],
    ],
    dorsal: [
      [0.043, 0.512, 0.695, 0.013],
      [0.062, 0.566, 0.677, 0.01],
      [0.072, 0.593, 0.644, 0.007],
      [0.087, 0.615, 0.647, 0.005],
      [0.092, 0.638, 0.649, 0.002],
    ],
    pectoral: [
      [0.056, 0.252, 0.367, 0.022, -0.014],
      [0.093, 0.265, 0.361, 0.019, -0.024],
      [0.145, 0.281, 0.36, 0.015, -0.046],
      [0.191, 0.3, 0.366, 0.012, -0.076],
      [0.23, 0.322, 0.376, 0.009, -0.102],
      [0.269, 0.356, 0.396, 0.006, -0.12],
      [0.304, 0.402, 0.418, 0.003, -0.145],
      [0.312, 0.419, 0.422, 0.001, -0.15],
    ],
    tail: [
      [0, 0.856, 0.943, 0.015, 0],
      [0.02, 0.859, 0.971, 0.012, 0.003],
      [0.063, 0.877, 0.965, 0.009, 0.005],
      [0.108, 0.899, 0.962, 0.006, 0.014],
      [0.144, 0.93, 0.975, 0.005, 0.022],
      [0.175, 0.966, 0.992, 0.002, 0.033],
      [0.187, 0.994, 1, 0.0007, 0.041],
    ],
  },
  turtle: {
    length: 1.15,
    height: 0.47,
    colour: 0x906334,
    body: [
      [0.202, 0.012, -0.033, 0.05],
      [0.218, 0.05, -0.051, 0.133],
      [0.263, 0.104, -0.077, 0.214],
      [0.351, 0.157, -0.106, 0.285],
      [0.462, 0.187, -0.119, 0.316],
      [0.577, 0.188, -0.118, 0.32],
      [0.69, 0.161, -0.105, 0.295],
      [0.807, 0.11, -0.077, 0.237],
      [0.907, 0.059, -0.054, 0.152],
      [0.977, 0.008, -0.028, 0.061],
      [1, -0.012, -0.018, 0.009],
    ],
    head: [
      [0, -0.012, -0.02, 0.008],
      [0.006, 0.018, -0.026, 0.029],
      [0.016, 0.041, -0.038, 0.047],
      [0.049, 0.07, -0.055, 0.071],
      [0.105, 0.075, -0.06, 0.078],
      [0.158, 0.054, -0.058, 0.07],
      [0.19, 0.031, -0.057, 0.059],
      [0.236, 0.022, -0.058, 0.059],
      [0.278, 0.015, -0.049, 0.057],
    ],
    pectoral: [
      [0.103, 0.263, 0.431, 0.04, -0.05],
      [0.205, 0.226, 0.356, 0.039, -0.069],
      [0.291, 0.189, 0.316, 0.028, -0.079],
      [0.367, 0.184, 0.34, 0.022, -0.094],
      [0.468, 0.227, 0.38, 0.017, -0.109],
      [0.543, 0.302, 0.419, 0.013, -0.126],
      [0.602, 0.404, 0.46, 0.009, -0.144],
      [0.616, 0.46, 0.477, 0.005, -0.147],
    ],
    rear: [
      [0.097, 0.649, 0.787, 0.037, -0.05],
      [0.169, 0.657, 0.831, 0.032, -0.064],
      [0.207, 0.688, 0.92, 0.023, -0.074],
      [0.242, 0.745, 0.968, 0.018, -0.08],
      [0.253, 0.866, 0.938, 0.009, -0.083],
    ],
  },
};

function sections(rows, divisions, fn) {
  let count = 0;
  for (let i = 0; i < rows.length - 1; i++) {
    const [p, a, b, n] = [
      rows[max(i - 1, 0)],
      rows[i],
      rows[i + 1],
      rows[min(i + 2, rows.length - 1)],
    ];
    const steps = max(2, Math.ceil((b[0] - a[0]) * divisions));
    for (let j = 0; j < steps; j++) {
      const t = j / steps,
        d = b[0] - a[0];
      const q = a.map((value, k) => {
        const aa = value,
          bb = b[k],
          prev = p[k],
          next = n[k];
        let m1 = ((bb - prev) * d) / (b[0] - p[0]),
          m2 = ((next - aa) * d) / (n[0] - a[0]);
        if ((aa - prev) * (bb - aa) < 0) m1 = 0;
        if ((bb - aa) * (next - bb) < 0) m2 = 0;
        return aa + (bb - aa) * t * t * (3 - 2 * t) + t * (1 - t) * (m1 * (1 - t) - m2 * t);
      });
      fn(q, count++);
    }
  }
  fn(rows.at(-1), count);
}
// Surfaces share a draw call. The markings attribute stores undeformed
// coordinates, a tissue identifier and a span parameter for the skin shader.
function sculpt(kind) {
  const shape = anatomy[kind],
    isTurtle = kind === 'turtle',
    whale = kind === 'whale';
  const pos = [],
    indices = [],
    colour = [],
    mark = [],
    joints = [];
  function vertex(x, y, z, col, part, u = 0, v = 0, w = 0, joint = 0) {
    pos.push(x, y, z);
    colour.push(col.r, col.g, col.b);
    mark.push(u, v, part, w);
    joints.push(joint);
  }
  function ring(count, first, sign = 1) {
    if (first) return;
    const base = pos.length / 3 - count;
    for (let i = 0; i < count; i++) {
      const a = base + i,
        b = base + ((i + 1) % count);
      if (sign > 0) indices.push(a - count, b - count, b, a - count, b, a);
      else indices.push(a - count, b, b - count, a - count, a, b);
    }
  }
  function seal(first, n, sign = 1) {
    const end = pos.length / 3 - n;
    for (let i = 1; i < n - 1; i++) {
      if (sign > 0) indices.push(first, first + i + 1, first + i, end, end + i, end + i + 1);
      else indices.push(first, first + i, first + i + 1, end, end + i + 1, end + i);
    }
  }
  function body(rows, part) {
    const first = pos.length / 3;
    const C = new T.Color(shape.colour);
    const stations = [];
    const shell = part === 2,
      n = shell ? 60 : 40;
    function pt([u, up, low, r], a, offset = 0) {
      const s = sin(a),
        c = cos(a);
      let x = r * s,
        y = (up + low) * 0.5 + (up - low) * 0.5 * c;
      if (shell) {
        const edge = (up + low) * 0.32 - 0.032;
        y = edge + (c > 0 ? up - edge : edge - low) * c;
        x *= 0.965 + 0.035 * Math.pow(abs(s), 22);
      }
      if (whale && c < -0.18) {
        const f =
          0.00028 *
          smoothstep(-c, 0.18, 0.45) *
          (1 - smoothstep(u, 0.36, 0.56)) *
          sin(62 * a + sin(u * 11));
        y += f * c;
        x += f * s;
      }
      return [x + offset * s, y + offset * c, 0.5 - u];
    }
    sections(rows, 86, (q, index) => {
      stations.push(q);
      for (let j = 0; j < n; j++) {
        const a = (TAU * j) / n;
        vertex(...pt(q, a), C, part, q[0], sin(a), cos(a));
      }
      ring(n, !index);
    });
    seal(first, n);
    function locate(u, a, offset = 0) {
      const i = max(
        1,
        stations.findIndex((s) => s[0] >= u),
      );
      const l = stations[i - 1],
        r = stations[i],
        t = clamp((u - l[0]) / (r[0] - l[0]), 0, 1);
      return pt(
        l.map((v, k) => v + (r[k] - v) * t),
        a,
        offset,
      );
    }
    return locate;
  }
  function ball(p, scale, tint, part = 0) {
    const C = new T.Color(tint),
      n = part === 0 ? 14 : 9;
    for (let j = 0; j <= 7; j++) {
      const a = (j / 7 - 0.5) * PI;
      for (let i = 0; i < n; i++) {
        const b = (TAU * i) / n;
        vertex(
          p[0] + cos(a) * sin(b) * scale[0],
          p[1] + sin(a) * scale[1],
          p[2] + cos(a) * cos(b) * scale[2],
          C,
          part,
        );
      }
      ring(n, !j, 1);
    }
  }
  function stripe(path, radius, tint) {
    const C = new T.Color(tint),
      n = 6;
    const forward = new T.Vector3(),
      across = new T.Vector3(),
      other = new T.Vector3(1, 0, 0);
    path.forEach((p, k) => {
      const q = path[max(0, k - 1)],
        r = path[min(path.length - 1, k + 1)];
      forward.set(r[0] - q[0], r[1] - q[1], r[2] - q[2]).normalize();
      across.crossVectors(forward, other).normalize();
      other.crossVectors(across, forward);
      const a = radius * (0.22 + 0.78 * Math.pow(sin((PI * k) / (path.length - 1)), 0.54));
      for (let j = 0; j < n; j++) {
        const s = sin((TAU * j) / n) * a,
          c = cos((TAU * j) / n) * a;
        vertex(
          p[0] + across.x * s + other.x * c,
          p[1] + across.y * s + other.y * c,
          p[2] + across.z * s + other.z * c,
          C,
          0,
        );
      }
      ring(n, !k, 1);
    });
  }
  function fin(rows, side, flat, part, joint = 0) {
    const C = new T.Color(shape.colour),
      n = 16;
    const end = rows.at(-1)[0],
      first = pos.length / 3;
    sections(rows, whale ? 145 : 67, ([span, front, back, thick, slope = 0], index) => {
      const h = (span - rows[0][0]) / (end - rows[0][0]);
      for (let i = 0; i < n; i++) {
        const a = (i * TAU) / n,
          f = 0.5 - 0.5 * cos(a),
          y = sin(a) * thick * (1.39 - 0.91 * f);
        let u = front + (back - front) * f;
        if (whale && flat && part === 5)
          u -=
            0.0032 *
            (1 + cos(h * 67)) *
            (1 - f) ** 4 *
            smoothstep(h, 0.07, 0.19) *
            (1 - smoothstep(h, 0.78, 0.96));
        if (whale && part === 6) u += 0.002 * sin(h * 84) * f ** 6;
        vertex(
          flat ? side * span : y,
          flat ? y + slope : side * span,
          0.5 - u,
          C,
          part,
          u,
          f,
          h,
          joint * side,
        );
      }
      ring(n, !index, flat ? -side : side);
    });
    seal(first, n, flat ? -side : side);
  }
  const torso = body(shape.body, isTurtle ? 2 : 1);
  const head = isTurtle ? body(shape.head, 3) : torso;
  if (shape.dorsal) fin(shape.dorsal, 1, false, 4);
  if (kind === 'shark') {
    fin(shape.tail, 1, false, 4);
    fin(shape.lower, -1, false, 4);
    fin(
      [
        [0.026, 0.643, 0.735, 0.006],
        [0.034, 0.657, 0.697, 0.004],
        [0.052, 0.687, 0.701, 0.001],
      ],
      1,
      false,
      4,
    );
    fin(
      [
        [0.016, 0.667, 0.745, 0.005],
        [0.03, 0.685, 0.716, 0.003],
        [0.043, 0.708, 0.716, 0.001],
      ],
      -1,
      false,
      4,
    );
  }
  if (kind === 'dolphin' || whale) {
    const h = torso(whale ? 0.178 : 0.179, 0, -0.0007);
    ball(h, [0.011, 0.0018, 0.006], 0x17202b);
    if (whale)
      for (const s of [-1, 1]) ball([s * 0.009, h[1], h[2]], [0.006, 0.002, 0.015], 0x17202b);
  }
  for (const side of [-1, 1]) {
    fin(shape.pectoral, side, true, 5, 1);
    if (isTurtle) fin(shape.rear, side, true, 7, 2);
    else if (kind === 'shark')
      fin(
        [
          [0.032, 0.48, 0.582, 0.008, -0.027],
          [0.056, 0.506, 0.564, 0.006, -0.038],
          [0.075, 0.548, 0.576, 0.001, -0.045],
        ],
        side,
        true,
        4,
      );
    else fin(shape.tail, side, true, 6);
    const [eye, angle, r] = {
      shark: [0.081, 1.474, 0.0076],
      dolphin: [0.135, 1.79, 0.0078],
      whale: [0.217, 1.72, 0.0035],
      turtle: [0.067, 1.286, 0.0134],
    }[kind];
    const socket = head(eye, angle * side);
    function dot(offset, dy, dz, width, height, tint) {
      ball(
        [socket[0] + side * offset * r, socket[1] + dy * r, socket[2] + dz * r],
        [width * 0.69 * r, height * r, width * r],
        tint,
      );
    }
    dot(-0.26, 0, 0, 1.51, 1.12, whale ? 0x192333 : isTurtle ? 0xdec687 : 0x273845);
    dot(0.36, 0, 0, 1.16, 0.94, isTurtle ? 0x69442a : 0x415467);
    dot(0.75, 0, 0, 0.78, 0.78, 0x070d11);
    dot(1.233, 0.29, 0.16, 0.14, 0.127, 0xdef5ff);
    const mouth = {
      shark: [0.031, 0.125, 3.14, 2.2, 0.0025],
      dolphin: [0.002, 0.122, 1.8, 1.99, 0.00195],
      whale: [0.004, 0.211, 1.63, 1.68, 0.0022],
      turtle: [0.003, 0.107, 1.87, 1.96, 0.00195],
    }[kind];
    stripe(
      Array.from({ length: 25 }, (_, i) => {
        const a = i / 24,
          s = mouth[0] + a * (mouth[1] - mouth[0]);
        let angle = mouth[2] + a * (mouth[3] - mouth[2]);
        angle += whale
          ? -0.22 * sin(PI * a)
          : kind === 'dolphin'
            ? 0.19 * sin(PI * a)
            : 0.09 * sin(a * PI * 1.5);
        return head(s, side * angle, 0.00045);
      }),
      mouth[4],
      0x1b2028,
    );
    if (kind === 'shark') {
      for (let g = 0; g < 5; g++)
        stripe(
          Array.from({ length: 10 }, (_, i) =>
            torso(
              0.156 + g * 0.013 - 0.006 * sin((i * PI) / 9),
              side * (1.17 + i * (0.092 - g * 0.004)),
              0.00058,
            ),
          ),
          0.0023,
          0x29323c,
        );
      ball(head(0.024, side * 2.13), [0.0035, 0.0028, 0.004], 0x282930);
    }
    if (whale) {
      for (let k = 0; k < 12; k++) {
        const a = k / 11;
        const p = head(0.012 + 0.145 * a, side * (0.89 + 0.31 * sin(PI * a)), 0.00055);
        const r = 0.0045 + 0.0026 * sin(k * 8.31);
        ball(p, [r, r * 0.74, r * 1.14], 0x505967, 8);
      }
      for (let k = 0; k < 8; k++) {
        const a = k / 8;
        const p = head(0.007 + 0.12 * a, side * (0.17 + 0.1 * sin(PI * a)), 0.0005);
        ball(p, [0.0052, 0.0039, 0.0062], 0x465364, 8);
      }
    }
    if (isTurtle) ball(head(0.015, side * 0.62), [0.004, 0.003, 0.004], 0x45382a);
  }
  const base = new T.BufferGeometry();
  base.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  base.setAttribute('color', new T.Float32BufferAttribute(colour, 3));
  base.setAttribute('marineMark', new T.Float32BufferAttribute(mark, 4));
  base.setIndex(indices);
  base.computeVertexNormals();
  return { base, joints };
}

const templates = new Map();
export function marineRig(kind, seed = 0) {
  if (!Object.hasOwn(anatomy, kind)) throw new Error('Unknown marine species');
  const { length, height } = anatomy[kind];
  if (!templates.has(kind)) templates.set(kind, sculpt(kind));
  const { base, joints } = templates.get(kind);
  const original = base.attributes.position.array,
    normals = base.attributes.normal.array;
  const mesh = base.clone();
  const position = mesh.attributes.position,
    normal = mesh.attributes.normal;
  position.setUsage(T.DynamicDrawUsage);
  normal.setUsage(T.DynamicDrawUsage);
  const root = new T.Mesh(mesh, marineSkin(kind, seed));
  root.castShadow = root.receiveShadow = true;
  root.name = kind;
  const turtle = kind === 'turtle',
    shark = kind === 'shark',
    whale = kind === 'whale';
  let phase = (seed * 2.39996) % TAU,
    disposed = false;
  const count = 244;
  const angles = new Float32Array(count * 3);
  const fluke = new Uint8Array(joints.length);
  for (let i = 0; i < joints.length; i++) {
    fluke[i] = clamp(Math.round((0.5 - original[i * 3 + 2]) * (count - 1)), 0, count - 1);
  }
  const rest = shark ? 0.56 : whale ? 0.145 : turtle ? 0.39 : 0.69;
  const out = position.array,
    ns = normal.array;
  const origin = anatomy[kind].pectoral[0];
  function animate(dt, t, { speed = 0, alert = 0, turn = 0 } = {}) {
    if (disposed) return;
    const effort = clamp((speed / length) * 0.55 + alert * 0.72, 0, 1);
    phase += dt * TAU * rest * (1 + effort * 0.96);
    // Use one bending profile across each station so the tail, fins and
    // body stay joined. The shark sweeps laterally and cetaceans dorsoventrally.
    const amp = (shark ? 0.095 : whale ? 0.079 : 0.088) * (0.58 + 0.57 * effort);
    for (let i = 0; i < count; i++) {
      const p = max(0, (i / (count - 1) - 0.31) / 0.69),
        a = phase - 3.03 * p;
      const offset = amp * p * p * sin(a);
      const d = (amp / 0.69) * (2 * p * sin(a) - 3.03 * p * p * cos(a));
      angles[3 * i] = (shark ? offset : 0) - turn * 0.08 * p * p;
      angles[3 * i + 1] = shark ? 0 : offset;
      angles[3 * i + 2] = d;
    }
    const flap = turtle ? 0.59 * sin(phase) + 0.135 : 0.073 * sin(0.51 * phase);
    const twist = turtle ? 0.21 * cos(phase) : 0.035 * sin(phase * 0.68);
    const lift = sin(flap),
      reach = cos(flap),
      rake = sin(twist),
      force = cos(twist);
    for (let i = 0, k = 0; i < joints.length; i++, k += 3) {
      let x = original[k],
        y = original[k + 1],
        z = original[k + 2];
      let nx = normals[k],
        ny = normals[k + 1],
        nz = normals[k + 2];
      const joint = joints[i];
      if (abs(joint) === 1) {
        const dx = abs(x) - origin[0],
          dy = y - origin[4];
        x = joint * (origin[0] + reach * dx - lift * dy);
        y = origin[4] + lift * dx + reach * dy;
        const newX = reach * nx - joint * lift * ny;
        ny = lift * joint * nx + reach * ny;
        nx = newX;
        const dz = z - (0.5 - (origin[1] + origin[2]) * 0.5);
        z += rake * (y - origin[4]) + (force - 1) * dz;
        y = origin[4] + force * (y - origin[4]) - rake * dz;
        const newY = force * ny - rake * nz;
        nz = rake * ny + force * nz;
        ny = newY;
      } else if (turtle) {
        if (joint) y += 0.029 * sin(phase + 0.67) * smoothstep(0.5 - z, 0.62, 0.95);
      } else {
        const l = fluke[i] * 3;
        x += angles[l];
        y += angles[l + 1];
        const dx = (shark ? angles[l + 2] : 0) - (0.23 * turn * max(0, 0.19 - z)) / 0.69;
        const dy = shark ? 0 : angles[l + 2];
        const blend = smoothstep(0.5 - z, 0.78, 0.93);
        // Pitch the trailing surface across the local curve.
        z += (dx * x + dy * y) * blend;
        const c = nx * dx + ny * dy;
        nx -= nz * dx * blend;
        ny -= nz * dy * blend;
        nz += c;
      }
      out[k] = x * length;
      out[k + 1] = y * length;
      out[k + 2] = z * length;
      ns[k] = nx;
      ns[k + 1] = ny;
      ns[k + 2] = nz;
    }
    position.needsUpdate = normal.needsUpdate = true;
  }
  animate(0, 0);
  mesh.boundingSphere = new T.Sphere(new T.Vector3(), length * (turtle ? 0.85 : 0.62));
  return {
    root,
    length,
    height,
    animate,
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      mesh.dispose();
      root.material.dispose();
    },
  };
}
