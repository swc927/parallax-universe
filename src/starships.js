import * as T from 'three';
import { stencil } from './fittings.js';

const { PI, sin, cos } = Math;
const turn = 2 * PI;
const sides = [-1, 1];

// Hull positions use the common flight frame, +Z aft, +Y up. All fittings
// are batched into the vehicle's existing material groups by the caller.
export function extendedHull(index, kit) {
  const {
    at,
    box,
    ball,
    disk,
    rail,
    bolt,
    bolts,
    port,
    sensor,
    ledArc,
    ledBar,
    alloy,
    shell,
    brass,
    brushed,
    inset,
    panel,
    gasket,
    edge,
    ceramic,
    glass,
    lens,
    core,
    matrix,
    glow,
  } = kit;
  const mark = stencil(index);
  const tag = (x, y, z, w, a = 0) =>
    at(new T.PlaneGeometry(w, w / 4).rotateX(-PI / 2), mark, x, y, z, a);
  function form(points, thickness, bevel) {
    const shape = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)));
    shape.closePath();
    return new T.ExtrudeGeometry(shape, {
      depth: thickness,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      bevelEnabled: bevel > 0,
    }).translate(0, 0, -thickness / 2);
  }
  function tube(points, m, r = 0.012) {
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    at(new T.TubeGeometry(path, 16, r, 7, false), m);
  }
  function barrel(x, y, z, m, profile, n = 40, a = 0, span = turn) {
    const g = new T.LatheGeometry(
      profile.map((p) => new T.Vector2(...p)),
      n,
      a,
      span,
    );
    at(g.rotateX(PI / 2), m, x, y, z);
  }
  function panelLights(x, y, z, r, span = 0.1) {
    const g = new T.CircleGeometry(r, 32);
    const uv = g.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * 12, uv.getY(j) * 12);
    at(g, matrix, x, y, z);
    glow(x, y, z + span, r * 3.6, r * 3.6, 0.42);
  }
  // Recessed emitter behind a conical bell, with a ceramic inner liner,
  // segmented cooling petals and annular fuel plumbing.
  function exhaust(x, y, z, r, petals) {
    const layer = (m, points, n = 44, a = 0, len = turn) =>
      barrel(
        x,
        y,
        z,
        m,
        points.map(([d, f]) => [d * r, f * r]),
        n,
        a,
        len,
      );
    layer(gasket, [
      [1.02, -1.45],
      [0.86, -0.74],
      [0.89, -0.23],
      [0.99, 0],
      [0.98, 0.045],
      [0.825, 0.043],
      [0.576, -0.69],
      [0.001, -0.69],
    ]);
    layer(edge, [
      [0.95, -0.06],
      [1.025, -0.025],
      [1.019, 0.043],
      [0.982, 0.076],
      [0.92, 0.076],
      [0.895, 0.032],
    ]);
    layer(brass, [
      [0.97, -1.17],
      [1.03, -1.11],
      [1.03, -0.97],
      [0.98, -0.93],
    ]);
    layer(brushed, [
      [1, -1.32],
      [1.056, -1.29],
      [1.056, -1.204],
      [1, -1.19],
    ]);
    layer(lens, [
      [0.795, -0.069],
      [0.806, -0.035],
      [0.763, -0.029],
      [0.741, -0.131],
    ]);
    layer(core, [
      [0.68, -0.42],
      [0.705, -0.37],
      [0.692, -0.32],
    ]);
    panelLights(x, y, z - 0.655 * r, 0.582 * r, 0.77 * r);
    glow(x, y, z + 0.15 * r, 5.7 * r, 5.7 * r, 0.45);
    for (let j = 0; j < petals; j++) {
      const a = (j * turn) / petals;
      layer(
        j % 4 ? panel : shell,
        [
          [0.96, -0.96],
          [1.015, -0.9],
          [0.978, -0.67],
          [1.021, -0.095],
          [0.979, -0.049],
        ],
        3,
        a,
        (turn * 0.91) / petals,
      );
      layer(
        j % 3 ? brushed : ceramic,
        [
          [0.646, -0.45],
          [0.72, -0.236],
          [0.73, -0.175],
        ],
        3,
        a,
        (0.85 * turn) / petals,
      );
      layer(
        edge,
        [
          [0.98, -0.675],
          [1, -0.661],
          [1.023, -0.151],
        ],
        2,
        a,
        (0.083 * turn) / petals,
      );
    }
  }
  if (index === 3) {
    // Aurora has three independent downward-facing lift stators around a
    // pressurised survey blister. The open centre of each rotor is visible.
    disk(
      [
        [0.001, -0.399],
        [0.397, -0.357],
        [0.617, -0.221],
        [0.689, -0.095],
        [0.686, 0.082],
        [0.626, 0.231],
        [0.527, 0.297],
        [0.001, 0.297],
      ],
      panel,
    );
    disk(
      [
        [0.61, 0.242],
        [0.599, 0.259],
        [0.601, 0.321],
        [0.576, 0.36],
        [0.001, 0.36],
      ],
      gasket,
    );
    rail(0.625, 0.023, 0.22, brushed);
    rail(0.59, 0.012, 0.333, brass);
    rail(0.512, 0.016, -0.308, lens);
    rail(0.457, 0.026, -0.334, brushed);
    ball(0, 0.333, 0, 0.543, 0.411, 0.543, glass);
    rail(0.54, 0.029, 0.345, shell);
    rail(0.547, 0.008, 0.372, lens);
    // Overhead shield and canopy frames.
    for (let j = 0; j < 6; j++) {
      const a = (j * PI) / 3;
      const curve = [];
      for (let k = 0; k <= 8; k++) {
        const u = k * 0.153 + 0.064,
          r = 0.547 * cos(u);
        curve.push([r * sin(a), 0.333 + 0.415 * sin(u), r * cos(a)]);
      }
      tube(curve, brushed, 0.011);
      ledArc(0.61, 0.277, 0.045, a + PI / 6, 0.94, 2);
      disk(
        [
          [0.688, -0.043],
          [0.708, 0.077],
          [0.676, 0.17],
          [0.64, 0.214],
        ],
        j % 2 ? shell : brushed,
        0.93,
        a - 0.465,
      );
    }
    ball(0, 0.729, 0, 0.196, 0.039, 0.196, shell);
    rail(0.115, 0.01, 0.762, inset);
    bolts(6, 0.137, 0.756, 0.011);
    port(0, -0.375, 0, 0.39);
    for (let j = 0; j < 3; j++) {
      const a = PI + (turn * j) / 3;
      const cx = 1.31 * sin(a),
        cz = 1.31 * cos(a);
      function hub(m, profile, n = 72, start = 0, span = turn) {
        at(
          new T.LatheGeometry(
            profile.map((p) => new T.Vector2(...p)),
            n,
            start,
            span,
          ),
          m,
          cx,
          0,
          cz,
        );
      }
      function arm(r, h, x, w, d, b, m, bevel = 0) {
        box(r * sin(a) + x * cos(a), h, r * cos(a) - x * sin(a), w, d, b, m, a, bevel);
      }
      // Reinforced torsion arm and paired hydraulic conduits.
      arm(0.706, 0, 0, 0.408, 0.299, 0.531, inset, 0.047);
      arm(0.787, -0.134, 0, 0.324, 0.052, 0.324, brushed, 0.019);
      arm(0.731, 0.133, 0, 0.361, 0.075, 0.283, brushed, 0.022);
      for (const s of sides) {
        arm(0.737, 0.15, s * 0.137, 0.04, 0.059, 0.31, brass, 0.014);
        arm(0.739, 0.052, s * 0.221, 0.053, 0.095, 0.491, panel, 0.013);
      }
      hub(gasket, [
        [0.31, 0.159],
        [0.299, 0.103],
        [0.303, -0.112],
        [0.36, -0.184],
        [0.435, -0.204],
        [0.518, -0.127],
        [0.56, -0.057],
        [0.56, 0.057],
        [0.512, 0.149],
        [0.419, 0.19],
        [0.31, 0.159],
      ]);
      hub(brushed, [
        [0.293, 0.117],
        [0.301, 0.15],
        [0.317, 0.165],
        [0.376, 0.176],
      ]);
      hub(lens, [
        [0.306, 0.091],
        [0.296, 0.082],
        [0.296, 0.04],
      ]);
      hub(lens, [
        [0.298, -0.07],
        [0.301, -0.124],
        [0.352, -0.177],
      ]);
      hub(edge, [
        [0.524, -0.12],
        [0.565, -0.084],
        [0.573, -0.057],
        [0.55, -0.043],
      ]);
      hub(edge, [
        [0.55, 0.047],
        [0.575, 0.062],
        [0.558, 0.089],
        [0.534, 0.116],
      ]);
      hub(brass, [
        [0.276, 0.073],
        [0.276, 0.081],
        [0.309, 0.09],
      ]);
      hub(brass, [
        [0.276, -0.077],
        [0.276, -0.069],
        [0.305, -0.06],
      ]);
      hub(brass, [
        [0.345, 0.166],
        [0.353, 0.179],
        [0.361, 0.174],
      ]);
      for (let k = 0; k < 12; k++) {
        const b = a + (k * turn) / 12,
          step = turn / 12;
        hub(
          k % 3 ? shell : panel,
          [
            [0.557, 0.096],
            [0.55, 0.122],
            [0.469, 0.204],
            [0.401, 0.205],
            [0.384, 0.181],
          ],
          7,
          b + 0.009,
          step - 0.018,
        );
        hub(
          k % 2 ? shell : brushed,
          [
            [0.407, -0.208],
            [0.459, -0.201],
            [0.543, -0.127],
            [0.536, -0.11],
          ],
          7,
          b + 0.012,
          step - 0.024,
        );
        const u = b + step / 2;
        bolt(cx + 0.44 * sin(u), 0.205, cz + 0.44 * cos(u), 0.012);
        const led = new T.LatheGeometry(
          [new T.Vector2(0.565, -0.037), new T.Vector2(0.565, 0.038)],
          7,
          b + 0.025,
          step - 0.05,
        );
        const uv = led.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 11, uv.getY(i) * 3);
        at(led, matrix, cx, 0, cz);
        if (k % 2 === 0) glow(cx + 0.59 * sin(u), 0.008, cz + 0.59 * cos(u), 0.45, 0.28, 0.39);
        for (const s of sides) {
          const t = b + 0.128 * s;
          box(
            cx + 0.286 * sin(t),
            -0.006,
            cz + 0.286 * cos(t),
            0.027,
            0.133,
            0.04,
            k % 4 ? brushed : brass,
            t + 0.31,
          );
        }
      }
      // A curved linking plate carries the rear ID tag between the rotors.
      const b = a + PI / 3;
      const bridge = (m, y, w, h, d, r) => box(0.837 * sin(b), y, 0.837 * cos(b), w, h, d, m, b, r);
      bridge(inset, 0, 1.62, 0.221, 0.341, 0.079);
      bridge(brushed, 0.105, 1.51, 0.055, 0.324, 0.025);
      bridge(panel, 0.134, 0.58, 0.019, 0.207, 0.008);
      bridge(panel, -0.102, 0.862, 0.042, 0.231, 0.018);
      bridge(inset, -0.117, 0.79, 0.026, 0.175, 0.009);
      for (let n = -4; n <= 4; n++) {
        const dx = 0.081 * n;
        box(
          0.834 * sin(b) + dx * cos(b),
          -0.132,
          0.834 * cos(b) - dx * sin(b),
          0.045,
          0.018,
          0.122,
          n === 0 ? lens : brushed,
          b + 0.22,
        );
      }
      tag(0.833 * sin(b), 0.145, 0.833 * cos(b), 0.5, b);
      ledBar(1.011 * sin(b), 0, 1.011 * cos(b), 0.88, 0.081, b, 3);
      for (const s of sides) {
        box(
          0.84 * sin(b) + 0.4 * s * cos(b),
          0.143,
          0.84 * cos(b) - 0.4 * s * sin(b),
          0.12,
          0.027,
          0.31,
          shell,
          b,
          0.013,
        );
        bolt(0.84 * sin(b) + 0.4 * s * cos(b), 0.159, 0.84 * cos(b) - 0.4 * s * sin(b), 0.018);
        sensor(0.676, 0.103, b + 0.369 * s, 0.071);
      }
    }
    return;
  }
  if (index === 4) {
    // Peregrine. Construct the fuselage as a loft through elliptical
    // sections. A flat lower keel meets the three wheel stations.
    function loft(m, sections, n = 16) {
      const pts = [],
        faces = [];
      for (let k = 0; k < sections.length; k++) {
        const [z, y, w, h] = sections[k];
        for (let j = 0; j < n; j++) {
          const a = (j * turn) / n;
          pts.push(w * sin(a), y + h * cos(a), z);
          const l = k * n + j,
            r = k * n + ((j + 1) % n);
          if (k) faces.push(l - n, l, r, r, r - n, l - n);
        }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((pts.length / 3) * 2), 2));
      g.setIndex(faces);
      g.computeVertexNormals();
      at(g, m);
    }
    loft(shell, [
      [-2.06, -0.06, 0.008, 0.008],
      [-1.98, -0.05, 0.115, 0.052],
      [-1.66, -0.018, 0.221, 0.137],
      [-1.33, 0, 0.291, 0.187],
      [-0.721, 0, 0.431, 0.223],
      [0.184, 0, 0.495, 0.255],
      [0.824, 0, 0.388, 0.214],
      [1.21, 0.004, 0.256, 0.153],
      [1.24, 0.004, 0.001, 0.001],
    ]);
    box(0, -0.16, -1.184, 0.278, 0.089, 0.421, panel, 0, 0.036);
    port(0, -0.23, -0.173, 0.295);
    box(0, -0.187, 0.66, 0.382, 0.091, 0.785, panel, 0, 0.035);
    loft(gasket, [
      [-1.529, 0.115, 0.041, 0.011],
      [-1.206, 0.136, 0.231, 0.162],
      [-0.844, 0.174, 0.284, 0.236],
      [-0.521, 0.179, 0.291, 0.225],
      [-0.235, 0.175, 0.273, 0.117],
      [-0.162, 0.169, 0.102, 0.013],
    ]);
    loft(
      glass,
      [
        [-1.508, 0.124, 0.022, 0.008],
        [-1.197, 0.152, 0.224, 0.166],
        [-0.852, 0.192, 0.28, 0.24],
        [-0.536, 0.197, 0.286, 0.223],
        [-0.253, 0.188, 0.268, 0.12],
        [-0.195, 0.168, 0.116, 0.012],
      ],
      28,
    );
    for (const [z, y, h, w] of [
      [-0.76, 0.188, 0.25, 0.288],
      [-0.436, 0.197, 0.191, 0.292],
    ]) {
      const arc = [];
      for (let k = 0; k <= 10; k++)
        arc.push([w * cos((PI * k) / 10), y + h * sin((PI * k) / 10), z]);
      tube(arc, edge, 0.011);
    }
    box(0, 0.203, 0.16, 0.433, 0.192, 0.624, panel, 0, 0.065);
    box(0, 0.314, 0.13, 0.353, 0.054, 0.513, brushed, 0, 0.018);
    tag(0, 0.342, 0.29, 0.265);
    for (let j = -2; j <= 2; j++) box(0, 0.343, 0.042 + j * 0.054, 0.282, 0.013, 0.031, gasket);
    for (const s of sides) {
      const x = 0.57 * s;
      const wing = (m, pts, y, h = 0.014, bevel = 0.01) =>
        at(
          form(
            pts.map(([a, z]) => [a * s, z]),
            h,
            bevel,
          ).rotateX(PI / 2),
          m,
          0,
          y,
          0,
        );
      wing(
        inset,
        [
          [0.183, -1.313],
          [1.854, 0.345],
          [1.849, 0.997],
          [0.744, 0.662],
          [0.183, 0.87],
        ],
        -0.035,
        0.131,
        0.039,
      );
      wing(
        ceramic,
        [
          [0.28, -1.176],
          [1.812, 0.36],
          [1.811, 0.481],
          [0.821, 0.089],
          [0.366, -0.718],
        ],
        0.057,
        0.023,
        0.012,
      );
      wing(
        shell,
        [
          [0.839, 0.129],
          [1.764, 0.49],
          [1.779, 0.754],
          [0.826, 0.507],
        ],
        0.059,
        0.027,
        0.011,
      );
      wing(
        brushed,
        [
          [0.8, 0.54],
          [1.819, 0.817],
          [1.801, 0.96],
          [0.869, 0.658],
        ],
        0.041,
        0.046,
        0.011,
      );
      wing(
        brushed,
        [
          [0.776, -0.039],
          [1.744, 0.385],
          [1.741, 0.468],
          [0.816, 0.104],
        ],
        -0.146,
        0.027,
        0.009,
      );
      wing(
        ceramic,
        [
          [0.843, 0.134],
          [1.732, 0.51],
          [1.744, 0.812],
          [0.865, 0.577],
        ],
        -0.148,
        0.026,
        0.007,
      );
      // Airbrake fins sweep outward from the spine of each engine.
      const fin = (m, pts, y, z, b) =>
        at(
          form(pts, 0.034, b)
            .rotateY(PI / 2)
            .rotateZ(-s * 0.345),
          m,
          x,
          y,
          z,
        );
      fin(
        inset,
        [
          [0.326, 0.027],
          [-0.338, 0.027],
          [-0.533, 0.667],
          [-0.311, 0.684],
        ],
        0.217,
        0.72,
        0.017,
      );
      fin(
        shell,
        [
          [0.265, 0.052],
          [-0.315, 0.051],
          [-0.489, 0.627],
          [-0.339, 0.638],
        ],
        0.217,
        0.72,
        0.024,
      );
      fin(
        brass,
        [
          [-0.251, 0.549],
          [-0.46, 0.536],
          [-0.483, 0.591],
          [-0.302, 0.602],
        ],
        0.217,
        0.72,
        0.027,
      );
      fin(
        lens,
        [
          [-0.342, 0.633],
          [-0.49, 0.628],
          [-0.493, 0.649],
          [-0.345, 0.659],
        ],
        0.217,
        0.72,
        0.027,
      );
      for (let j = 0; j < 6; j++) {
        const p = 0.975 + j * 0.121;
        box(s * p, 0.081, 0.324 + j * 0.044, 0.051, 0.017, 0.193, panel, s * 0.292);
        bolt(s * p, 0.082, 0.481 + j * 0.032, 0.012);
      }
      for (let j = 0; j < 8; j++) {
        const a = 0.772 + j * 0.119;
        box(s * a, 0.086, a - 1.323, 0.022, 0.009, 0.129, j === 4 ? lens : panel, s * 0.792);
      }
      box(s * 1.809, 0.032, 0.658, 0.112, 0.187, 0.824, panel, 0, 0.043);
      box(s * 1.843, 0.084, 0.676, 0.059, 0.049, 0.654, lens, 0, 0.019);
      box(s * 1.828, 0.122, 0.669, 0.027, 0.028, 0.493, core);
      ledBar(s * 1.808, 0.026, 1.072, 0.07, 0.074, 0, 3);
      glow(1.857 * s, 0.123, 0.642, 0.332, 0.203, 0.64);
      // Engine intake, fasteners and fluted hot section.
      barrel(x, 0.025, 0, panel, [
        [0.001, -0.607],
        [0.174, -0.531],
        [0.223, -0.283],
        [0.291, 0.112],
        [0.297, 0.89],
        [0.273, 1.021],
        [0.245, 1.099],
        [0.001, 1.105],
      ]);
      barrel(x, 0.025, 0, inset, [
        [0.001, -0.549],
        [0.134, -0.549],
        [0.174, -0.534],
      ]);
      barrel(x, 0.025, 0, brushed, [
        [0.198, -0.423],
        [0.224, -0.32],
        [0.221, -0.247],
      ]);
      for (let i = 0; i < 5; i++) {
        const z = 0.022 + i * 0.197;
        barrel(
          x,
          0.025,
          0,
          i === 2 ? ceramic : shell,
          [
            [0.299, z],
            [0.311, z + 0.019],
            [0.311, z + 0.162],
            [0.299, z + 0.186],
          ],
          29,
          PI - 1.49,
          2.98,
        );
        for (const side of sides) bolt(x + 0.105 * side, 0.319, z + 0.041, 0.011);
      }
      exhaust(x, 0.025, 1.364, 0.267, 16);
      for (let k = 0; k < 3; k++) {
        const y = 0.155 + k * 0.031;
        tube(
          [
            [x - 0.212 * s, y, -0.246],
            [x - 0.259 * s, y, 0.208],
            [x - 0.236 * s, y, 0.585],
            [x - 0.147 * s, y, 0.851],
          ],
          k === 1 ? brass : gasket,
          0.014,
        );
      }
      box(x, -0.261, 0.799, 0.333, 0.074, 0.321, inset, 0, 0.024);
      box(x, -0.294, 0.799, 0.278, 0.026, 0.273, edge, 0, 0.011);
      for (let j = 0; j < 3; j++) {
        const stripe = 0.027 + j * 0.075;
        barrel(
          x,
          0.025,
          0,
          j === 1 ? brass : panel,
          [
            [0.304, stripe],
            [0.317, stripe + 0.006],
            [0.318, stripe + 0.027],
            [0.304, stripe + 0.031],
          ],
          18,
          PI - 1.19,
          2.38,
        );
      }
      barrel(x, 0.025, 0, lens, [
        [0.186, -0.494],
        [0.2, -0.45],
        [0.198, -0.446],
      ]);
      box(s * 1.163, 0.047, 0.816, 0.48, 0.052, 0.126, inset, -s * 0.305, 0.016);
      box(s * 1.163, 0.076, 0.816, 0.46, 0.012, 0.046, brass, -s * 0.305);
      ledBar(s * 1.142, 0.048, 0.882, 0.397, 0.031, -s * 0.305, 1);
      for (let j = 0; j < 5; j++) {
        const p = 0.764 + j * 0.174;
        box(s * p, -0.013, p - 1.39, 0.031, 0.033, 0.113, j === 0 ? edge : lens, s * 0.788);
        box(s * (p + 0.083), -0.166, 0.266 + j * 0.068, 0.042, 0.017, 0.157, shell, s * 0.447);
      }
      tube(
        [
          [s * 0.19, 0.092, -1.616],
          [s * 0.26, 0.135, -1.368],
          [s * 0.348, 0.176, -0.824],
          [s * 0.33, 0.174, -0.462],
        ],
        panel,
        0.014,
      );
      tube(
        [
          [s * 0.167, 0.089, -1.616],
          [s * 0.243, 0.153, -1.357],
          [s * 0.308, 0.198, -0.785],
          [s * 0.298, 0.21, -0.413],
        ],
        brass,
        0.008,
      );
      for (let j = 0; j < 6; j++)
        box(x, -0.273, 0.134 + j * 0.071, 0.181, 0.024, 0.041, j === 5 ? lens : brushed);
      box(s * 0.169, 0.179, 0.783, 0.146, 0.113, 0.631, panel, 0, 0.026);
      for (let j = 0; j < 7; j++)
        box(s * 0.166, 0.241, 0.581 + j * 0.067, 0.114, 0.022, 0.036, brushed);
    }
    box(0, 0.195, 1.128, 0.416, 0.113, 0.284, shell, 0, 0.012);
    for (const s of sides) {
      box(0.121 * s, 0.258, 1.143, 0.153, 0.012, 0.131, gasket);
      for (let k = -1; k <= 1; k++)
        box(0.121 * s, 0.271, 1.146 + 0.036 * k, 0.136, 0.014, 0.018, k === 1 ? lens : brushed);
    }
    for (let j = 0; j < 8; j++)
      box(0, -0.237, 0.429 + j * 0.076, 0.284, 0.017, 0.028, j === 2 ? brass : brushed);
    box(0, 0, 1.179, 0.464, 0.261, 0.169, gasket, 0, 0.042);
    ledBar(0, 0.013, 1.269, 0.374, 0.107);
    return;
  }
  // Nomad has two octagonal nacelles connected by a service bridge. The
  // central crate latch rails, forward wheel wells and engines stay separate.
  const warning = alloy(0xb95c23, 0.5, 0.33, 0.66);
  box(0, -0.021, 0, 2.017, 0.362, 1.72, inset, 0, 0.071);
  box(0, 0.063, -0.785, 1.29, 0.542, 1.014, shell, 0, 0.137);
  box(0, 0.174, -1.147, 1.132, 0.486, 0.743, brushed, 0, 0.112);
  box(0, 0.215, -1.418, 1.075, 0.382, 0.343, gasket, 0, 0.089);
  box(0, 0.243, -1.451, 1.055, 0.291, 0.312, glass, 0, 0.083);
  box(0, 0.429, -1.27, 1.105, 0.119, 0.526, ceramic, 0, 0.051);
  box(0, 0.476, -1.28, 0.884, 0.064, 0.345, inset, 0, 0.026);
  box(0, 0.517, -1.28, 0.795, 0.036, 0.286, brushed, 0, 0.013);
  box(0, 0.542, -1.28, 0.633, 0.027, 0.228, panel, 0, 0.011);
  tag(0, 0.557, -1.28, 0.518, PI);
  for (const s of sides) for (const dz of sides) bolt(s * 0.36, 0.533, -1.28 + dz * 0.095, 0.014);
  // Folded loading arm on the roof, with insulated joints and a parked hook.
  box(0, 0.412, 0.851, 0.853, 0.128, 0.231, inset, 0, 0.035);
  box(0, 0.459, 0.851, 0.788, 0.104, 0.179, shell, 0, 0.026);
  for (const s of sides) {
    box(s * 0.324, 0.56, 0.851, 0.124, 0.286, 0.133, warning, 0, 0.021);
    barrel(
      s * 0.324,
      0.687,
      0.851,
      brushed,
      [
        [0.001, -0.093],
        [0.097, -0.083],
        [0.097, 0.079],
        [0.007, 0.088],
      ],
      16,
    );
    barrel(
      s * 0.324,
      0.687,
      0.851,
      brass,
      [
        [0.051, 0.086],
        [0.051, 0.104],
        [0.001, 0.104],
      ],
      8,
    );
  }
  box(0, 0.681, 0.844, 0.534, 0.107, 0.116, panel, 0, 0.014);
  box(0.06, 0.675, 0.905, 0.229, 0.117, 0.055, brass, 0, 0.011);
  box(0.06, 0.675, 0.936, 0.176, 0.077, 0.012, gasket);
  ledBar(0.06, 0.675, 0.945, 0.138, 0.047, 0, 2);
  tube(
    [
      [0.061, 0.684, 0.937],
      [0.058, 0.569, 0.946],
      [0.071, 0.521, 0.945],
      [0.119, 0.506, 0.94],
      [0.144, 0.548, 0.932],
    ],
    brushed,
    0.013,
  );
  // Roof access and ranging array.
  for (const s of sides) {
    const x = s * 0.543;
    box(x, 0.492, -0.761, 0.163, 0.33, 0.182, inset, 0, 0.023);
    box(x, 0.633, -0.781, 0.215, 0.163, 0.221, panel, 0, 0.023);
    barrel(
      x,
      0.633,
      -0.781,
      brass,
      [
        [0.07, -0.139],
        [0.085, -0.137],
        [0.084, -0.102],
      ],
      20,
    );
    barrel(
      x,
      0.633,
      -0.781,
      glass,
      [
        [0.001, -0.141],
        [0.066, -0.14],
        [0.069, -0.127],
      ],
      20,
    );
    ledBar(x, 0.637, -0.666, 0.16, 0.074, 0, 3);
    box(x, 0.716, -0.781, 0.15, 0.024, 0.155, brushed, 0, 0.009);
    bolt(x, 0.728, -0.781, 0.033);
    tube(
      [
        [x, 0.449, -0.688],
        [x, 0.483, -0.455],
        [x, 0.394, -0.359],
      ],
      warning,
      0.026,
    );
  }
  for (let j = -2; j <= 2; j++) {
    box(j * 0.19, 0.242, -1.612, 0.024, 0.33, 0.027, brushed, 0, 0.007);
    box(j * 0.19, 0.075, -1.622, 0.153, 0.021, 0.018, lens);
  }
  box(0, -0.062, -1.441, 1.064, 0.223, 0.329, inset, 0, 0.048);
  ledBar(0, -0.049, -1.609, 0.665, 0.072, PI, 3);
  box(0, 0.114, 1.084, 0.967, 0.588, 0.519, panel, 0, 0.072);
  box(0, 0.241, 1.32, 0.857, 0.209, 0.146, gasket, 0, 0.038);
  ledBar(0, 0.24, 1.399, 0.746, 0.092, 0, 3);
  box(0, 0.015, 1.344, 0.862, 0.19, 0.061, brushed, 0, 0.013);
  for (let j = -5; j <= 5; j++)
    box(j * 0.068, 0.011, 1.378, 0.039, 0.142, 0.022, j % 3 === 0 ? warning : panel, 0, 0.006);
  for (let j = 0; j < 3; j++) {
    const x = (j - 1) * 0.328;
    box(x, -0.253, 0.171, 0.303, 0.326, 2.051, ceramic, 0, 0.041);
    box(x, -0.25, 1.186, 0.29, 0.302, 0.143, inset, 0, 0.019);
    box(x, -0.25, 1.261, 0.246, 0.262, 0.038, shell, 0, 0.014);
    for (let k = 0; k < 5; k++) box(x, -0.338 + 0.045 * k, 1.282, 0.201, 0.024, 0.009, gasket);
    for (let k = 0; k < 6; k++)
      box(x, -0.426, -0.642 + k * 0.317, 0.313, 0.034, 0.05, k === 3 ? warning : panel);
  }
  for (let i = 0; i < 4; i++) {
    const z = -0.37 + i * 0.349;
    box(0, 0.19, z, 0.973, 0.429, 0.314, i === 1 ? warning : shell, 0, 0.045);
    box(0, 0.394, z, 0.79, 0.082, 0.264, brushed, 0, 0.033);
    if (i === 3) tag(0, 0.437, z, 0.712);
    else for (let k = -4; k <= 4; k++) box(k * 0.081, 0.438, z, 0.042, 0.017, 0.209, panel);
    for (const s of sides) bolt(0.431 * s, 0.407, z, 0.012);
  }
  for (const s of sides) {
    const x = 0.98 * s;
    const profile = [
      [-0.37, -0.223],
      [-0.261, -0.344],
      [0.225, -0.344],
      [0.37, -0.232],
      [0.37, 0.242],
      [0.214, 0.359],
      [-0.231, 0.359],
      [-0.37, 0.22],
    ];
    const segment = (m, z, len, scale = 1, b = 0.022) =>
      at(
        form(
          profile.map(([a, h]) => [s * a * scale, h * scale]),
          len,
          b,
        ),
        m,
        x,
        0,
        z,
      );
    segment(inset, -0.045, 2.594);
    for (const [n, z] of [-1.08, -0.579, -0.079, 0.421, 0.921].entries()) {
      segment(n === 1 ? warning : n === 4 ? panel : shell, z, 0.436, 1.044);
      box(x, 0.38, z, 0.403, 0.052, 0.402, n === 1 ? brass : brushed, 0, 0.021);
      box(x, 0.407, z, 0.339, 0.023, 0.335, inset, 0, 0.011);
      for (let k = -2; k <= 2; k++)
        box(x, 0.422, z + 0.059 * k, 0.271, 0.017, 0.033, n === 3 ? brass : panel);
      for (const side of sides) bolt(x + side * 0.182, 0.407, z - 0.14, 0.011);
      box(x + 0.41 * s, 0.009, z, 0.053, 0.409, 0.437, n === 1 ? panel : brushed, 0, 0.021);
      box(x + 0.441 * s, 0.015, z, 0.039, 0.293, 0.31, inset, 0, 0.017);
      for (let k = -2; k <= 2; k++)
        box(x + 0.462 * s, 0.013, z + 0.052 * k, 0.031, 0.242, 0.022, shell);
      box(x, -0.347, z, 0.394, 0.094, 0.314, gasket, 0, 0.028);
      box(x, -0.394, z, 0.233, 0.016, 0.221, brushed, 0, 0.007);
    }
    // Protective hoop pipes wrap the roof and exposed service tanks.
    for (const k of sides) {
      tube(
        [
          [x + k * 0.191, 0.323, -1.254],
          [x + k * 0.24, 0.427, -1.148],
          [x + k * 0.24, 0.447, -0.697],
          [x + k * 0.24, 0.456, 0.719],
          [x + k * 0.24, 0.421, 1.046],
          [x + k * 0.195, 0.283, 1.192],
        ],
        k === s ? brass : edge,
        0.023,
      );
      tube(
        [
          [s * 1.36, 0.155 * k, -1.244],
          [s * 1.469, 0.177 * k, -0.934],
          [s * 1.484, 0.181 * k, 0.805],
          [s * 1.363, 0.156 * k, 1.12],
        ],
        brass,
        0.022,
      );
    }
    for (const z of [-0.844, 0.751]) box(x, -0.356, z, 0.349, 0.133, 0.308, panel, 0, 0.014);
    for (const z of [-0.87, -0.142, 0.716]) {
      box(s * 1.413, 0, z, 0.153, 0.434, 0.088, warning, 0, 0.019);
      box(s * 1.494, 0, z, 0.021, 0.276, 0.044, lens);
    }
    segment(brushed, -1.32, 0.194, 0.97);
    segment(gasket, -1.432, 0.146, 0.884);
    box(x, 0, -1.522, 0.519, 0.474, 0.078, panel, 0, 0.033);
    for (const dx of sides) {
      box(x + dx * 0.225, 0.02, -1.535, 0.03, 0.392, 0.084, brass, 0, 0.012);
      box(x + dx * 0.153, 0.289, -1.269, 0.133, 0.161, 0.602, panel, 0, 0.038);
      box(x + dx * 0.153, 0.338, -1.508, 0.074, 0.042, 0.091, brass, 0, 0.012);
      box(x + dx * 0.153, 0.278, -1.568, 0.075, 0.041, 0.012, core);
    }
    ledBar(x, 0.107, -1.565, 0.43, 0.091, PI, 3);
    for (let j = 0; j < 4; j++) box(x, -0.054 - j * 0.037, -1.57, 0.399, 0.023, 0.031, brushed);
    segment(brushed, 1.199, 0.121, 1.037);
    segment(gasket, 1.269, 0.127, 0.985);
    for (const level of sides) exhaust(x, 0.182 * level, 1.548, 0.162, 12);
    for (const level of sides) {
      box(x + level * 0.255, 0, 1.36, 0.117, 0.491, 0.124, shell, 0, 0.031);
      ledBar(x + level * 0.255, 0, 1.426, 0.052, 0.338, 0, 14);
    }
    for (const z of [-0.611, 0.14, 0.891]) {
      box(s * 0.533, 0.351, z, 0.093, 0.193, 0.136, brass, 0, 0.023);
      box(s * 0.533, 0.444, z, 0.095, 0.043, 0.068, lens, 0, 0.011);
    }
    box(s * 0.511, 0.481, 0.106, 0.079, 0.079, 1.562, panel, 0, 0.023);
    box(s * 0.511, 0.519, 0.106, 0.048, 0.018, 1.406, brushed);
  }
}
