import * as T from 'three';

// The stencils are printed onto the service hatches. Their alpha cuts out the
// metal underneath, leaving the texture and reflections of the surrounding skin.
export function stencil(i) {
  const sheet = document.createElement('canvas');
  sheet.width = 768;
  sheet.height = 192;
  const c = sheet.getContext('2d');
  c.fillStyle = '#ccd5d4';
  c.font = 'bold 99px monospace';
  c.fillText(['VS–01', 'KS–02', 'HL–03', 'AU–04', 'PG–05', 'NM–06'][i], 8, 108);
  c.font = 'bold 32px monospace';
  c.fillText('LIFT  /  LOCK', 10, 165);
  for (let j = 0; j < 38; j++) c.fillRect(373 + j * 5, 47, 1 + ((j * 47) % 3), 64);
  c.fillRect(376, 135, 183, 6);
  c.fillRect(376, 153, 110, 6);
  c.fillStyle = '#e5a451';
  c.beginPath();
  c.moveTo(666, 32);
  c.lineTo(744, 162);
  c.lineTo(588, 162);
  c.closePath();
  c.fill();
  c.fillStyle = '#172330';
  c.fillRect(659, 82, 14, 39);
  c.fillRect(659, 130, 14, 14);
  const map = new T.CanvasTexture(sheet);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return new T.MeshStandardMaterial({
    map,
    alphaTest: 0.43,
    roughness: 0.59,
    metalness: 0.18,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    side: T.DoubleSide,
  });
}

export function machinery(index, kit) {
  const {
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
  } = kit;
  const { sin, cos, PI } = Math,
    tau = PI * 2,
    mark = stencil(index);
  function conduit(p, r, m, steps = 16) {
    const curve = new T.CatmullRomCurve3(p.map((pt) => new T.Vector3(...pt)));
    at(new T.TubeGeometry(curve, steps, r, 7, false), m);
  }
  function hull(a, r, y, x = 0) {
    return [r * sin(a) + x * cos(a), y, r * cos(a) - x * sin(a)];
  }
  function fit(a, r, y, x, w, h, d, m, tilt = 0) {
    const g = new T.BoxGeometry(w, h, d);
    g.rotateX(tilt);
    at(g, m, ...hull(a, r, y, x), a);
  }
  function tag(x, y, z, w, a = 0, slope = 0) {
    const g = new T.PlaneGeometry(w, w * 0.25).rotateX(-PI / 2 + slope);
    at(g, mark, x, y, z, a);
  }
  // Concentric ventilated attachment flanges, alternating rib and latch positions.
  function collar(r, y, n, thickness) {
    rail(r, thickness, y, gasket);
    rail(r - 0.006, thickness * 0.32, y + thickness, brass);
    for (let k = 0; k < n; k++) {
      const a = (tau * k) / n;
      fit(
        a,
        r,
        y + thickness * 0.43,
        0,
        0.041,
        thickness * 1.38,
        thickness * 2.8,
        k % 4 ? brushed : ceramic,
      );
    }
  }
  if (index === 0) {
    // A layered deck with individually stepped access doors, dark recesses,
    // ceramic heat shields and copper heat exchanger channels.
    for (let j = 0; j < 12; j++) {
      const a = (j * tau) / 12;
      const patch = (x, w, y, m, inner = 1.315, outer = 1.521) => {
        const h = (r) => 0.284 - (r - 1.285) * 0.282 + y;
        disk(
          [
            [inner, h(inner) - 0.013],
            [inner + 0.01, h(inner + 0.01)],
            [outer - 0.01, h(outer - 0.01)],
            [outer, h(outer) - 0.012],
          ],
          m,
          w,
          a + x - w / 2,
        );
      };
      patch(0, 0.446, 0.006, gasket);
      patch(-0.06, 0.295, 0.016, j % 3 === 0 ? ceramic : panel);
      patch(0.155, 0.104, 0.017, inset);
      for (let k = 0; k < 6; k++)
        fit(
          a + 0.155,
          1.339 + k * 0.029,
          0.289 - k * 0.008,
          0,
          0.114,
          0.012,
          0.012,
          k % 3 ? brushed : brass,
          0.277,
        );
      for (let sign of [-1, 1])
        fit(a - 0.06, 1.421, 0.266, sign * 0.17, 0.022, 0.024, 0.092, brushed, 0.277);
      if (j % 3 === 0) tag(...hull(a - 0.06, 1.415, 0.27), 0.254, a - 0.06, 0.275);
      else {
        fit(a - 0.06, 1.421, 0.267, 0, 0.114, 0.012, 0.038, gasket, 0.277);
        fit(a - 0.06, 1.422, 0.275, 0, 0.083, 0.011, 0.014, brass, 0.277);
      }
      // An outer channel surrounds the panels, punctuated by latches.
      for (let k = -1; k <= 1; k++) {
        const b = a + k * 0.125;
        fit(b, 1.611, 0.199, 0, 0.113, 0.014, 0.022, k === 0 ? brass : inset, 0.285);
      }
      fit(a + 0.258, 1.69, 0.176, 0, 0.067, 0.034, 0.198, panel, 0.29);
      fit(a + 0.258, 1.697, 0.195, 0, 0.039, 0.014, 0.084, brushed, 0.29);
      for (let k = 0; k < 7; k++) {
        const b = a + (k - 3) * 0.053;
        fit(b, 1.801, -0.056, 0, 0.063, 0.021, 0.012, brushed);
      }
    }
    collar(0.938, 0.354, 36, 0.024);
    // Overhead observation hatch and ceramic perimeter guards.
    disk(
      [
        [0.001, 0.831],
        [0.225, 0.824],
        [0.252, 0.813],
        [0.267, 0.805],
        [0.255, 0.791],
      ],
      panel,
    );
    rail(0.242, 0.008, 0.817, brass);
    rail(0.211, 0.006, 0.827, gasket);
    for (let j = 0; j < 8; j++) {
      const a = (tau * j) / 8;
      const hood = [
        [0.267, 0.808],
        [0.34, 0.802],
        [0.46, 0.787],
        [0.536, 0.768],
        [0.57, 0.751],
      ];
      disk(hood, j % 4 ? brushed : inset, 0.72, a - 0.36);
      for (const sign of [-1, 1])
        fit(a, 0.453, 0.791, sign * 0.093, 0.052, 0.009, 0.033, sign === 1 ? brass : gasket, 0.22);
    }
    tag(0, 0.834, 0, 0.305);
    for (let k = 0; k < 16; k++) {
      let a = (k * tau) / 16;
      fit(a, 0.807, 0.617, 0, 0.048, 0.07, 0.047, inset);
      fit(a, 0.832, 0.61, 0, 0.023, 0.024, 0.012, brushed);
    }
  } else if (index === 1) {
    // Trapezoidal armour leaves a dark cut line between adjoining wing plates.
    for (const s of [-1, 1]) {
      function plate(pts, y, m) {
        const shape = new T.Shape(pts.map(([x, z]) => new T.Vector2(s * x, z)));
        at(
          new T.ExtrudeGeometry(shape, {
            depth: 0.011,
            bevelSize: 0.004,
            bevelThickness: 0.004,
            bevelSegments: 1,
          }).rotateX(PI / 2),
          m,
          0,
          y,
          0,
        );
      }
      plate(
        [
          [0.41, -0.935],
          [0.899, -0.029],
          [0.563, -0.17],
          [0.366, -0.45],
        ],
        0.062,
        panel,
      );
      plate(
        [
          [0.561, -0.135],
          [0.919, 0.015],
          [1.25, 0.67],
          [0.998, 0.535],
          [0.553, 0.19],
        ],
        0.064,
        brushed,
      );
      plate(
        [
          [0.59, 0.188],
          [1.258, 0.715],
          [1.098, 1.12],
          [0.457, 0.908],
        ],
        0.062,
        inset,
      );
      plate(
        [
          [1.49, 0.868],
          [1.753, 1.28],
          [1.622, 1.34],
          [1.465, 1.18],
        ],
        0.063,
        ceramic,
      );
      for (let k = 0; k < 5; k++) {
        const x = 0.615 + k * 0.057;
        box(x * s, 0.075, 0.017 + k * 0.035, 0.035, 0.014, 0.146, inset, s * 0.519, 0.003);
      }
      tag(s * 0.963, 0.072, 0.35, 0.274, -s * 0.57);
      // Curved thermal lines and clips on the wing roots.
      for (const k of [0, 1]) {
        const q = k * 0.037;
        conduit(
          [
            [s * (0.411 + q), 0.154, -0.685],
            [s * (0.53 + q), 0.106, -0.35],
            [s * (0.573 + q), 0.104, 0.026],
            [s * (0.597 + q), 0.109, 0.266],
          ],
          0.012,
          k ? brass : inset,
          12,
        );
      }
      box(s * 0.576, 0.105, -0.106, 0.121, 0.027, 0.038, edge, s * 0.169, 0.006);
      // Swept stabilisers with a ceramic leading edge.
      for (let j = 0; j < 2; j++) {
        const shape = new T.Shape(
          [
            [0.276, 0.069],
            [0.56, 0.128],
            [0.962, 0.398],
            [1.045, 0.393],
            [1.104, 0.066],
          ].map(([z, y]) => new T.Vector2(-z, y)),
        );
        const fin = new T.ExtrudeGeometry(shape, {
          depth: 0.028,
          bevelThickness: 0.005,
          bevelSize: 0.005,
          bevelSegments: 1,
        });
        fin.rotateY(PI / 2);
        fin.rotateZ(-s * 0.42);
        at(fin, j === 0 ? panel : inset, s * (j === 0 ? 1.04 : 0.91), 0, 0);
        const x = s * (j === 0 ? 1.04 : 0.91) + 0.012;
        conduit(
          [
            [x + s * 0.067, 0.118, 0.56],
            [x + s * 0.168, 0.361, 0.962],
            [x + s * 0.164, 0.357, 1.045],
          ],
          0.011,
          j === 0 ? ceramic : brass,
          7,
        );
      }
      // Multi-stage exhaust with nested lips, dark throat and radiating vanes.
      const x = s * 1.342;
      for (let j = 0; j < 4; j++) {
        const z = 1.093 + j * 0.065;
        at(new T.TorusGeometry(0.204 + j * 0.003, 0.012, 6, 40), j === 0 ? brass : brushed, x, 0.035, z);
      }
      for (let j = 0; j < 18; j++) {
        const a = (tau * j) / 18;
        const g = new T.BoxGeometry(0.055, 0.032, 0.209).rotateZ(-a);
        at(g, j % 3 ? panel : brushed, x + 0.205 * sin(a), 0.034 + 0.205 * cos(a), 1.407);
      }
      const cap = (r, m, z, d) =>
        at(new T.CylinderGeometry(r, r * 1.04, d, 48).rotateX(PI / 2), m, x, 0.034, z);
      cap(0.216, gasket, 1.394, 0.202);
      cap(0.193, edge, 1.493, 0.022);
      cap(0.184, inset, 1.508, 0.02);
      cap(0.159, lens, 1.52, 0.007);
      cap(0.144, gasket, 1.527, 0.009);
      cap(0.101, brass, 1.532, 0.011);
      cap(0.092, lens, 1.541, 0.01);
      cap(0.067, core, 1.55, 0.008);
      for (let j = 0; j < 16; j++) {
        const a = (tau * j) / 16;
        at(
          new T.BoxGeometry(0.012, 0.047, 0.014).rotateZ(-a + 0.43),
          brushed,
          x + 0.121 * sin(a),
          0.034 + 0.121 * cos(a),
          1.539,
        );
      }
      glow(x, 0.034, 1.571, 0.62, 0.62, 0.61);
    }
    // Cockpit glazing bows and rubber seals.
    for (const phi of [-0.76, 0.066, 0.63]) {
      const p = Array.from({ length: 23 }, (_, j) => {
        const a = (PI * j) / 22;
        return [0.39 * cos(phi) * cos(a), 0.19 + 0.329 * cos(phi) * sin(a), -0.37 + 0.8 * sin(phi)];
      });
      conduit(p, 0.016, inset, 24);
      conduit(
        p.map(([x, y, z]) => [x, y + 0.01, z]),
        0.008,
        brushed,
        24,
      );
    }
    for (let s of [-1, 1]) {
      const p = Array.from({ length: 19 }, (_, j) => {
        const a = -1.08 + j * 0.117;
        return [s * 0.373 * cos(a), 0.19 + 0.098 * cos(a), -0.37 + 0.8 * sin(a)];
      });
      conduit(p, 0.023, panel, 20);
    }
    for (let j = -4; j <= 4; j++) box(j * 0.088, 0.006, 1.461, 0.012, 0.199, 0.023, brushed);
    for (const s of [-1, 1]) {
      box(s * 0.426, 0.199, 1.152, 0.055, 0.032, 0.437, brass, 0, 0.008);
      for (let j = 0; j < 4; j++) bolt(s * 0.425, 0.213, 1.01 + 0.095 * j, 0.011);
    }
  } else {
    // The annular vehicle has interrupted magnetic stator housings and visible
    // coil packs. The core is joined by three paired hydraulic conduits.
    for (let j = 0; j < 12; j++) {
      const a = (tau * (j + 0.5)) / 12;
      for (let k = -3; k <= 3; k++) {
        const b = a + k * 0.015;
        at(
          new T.TorusGeometry(0.205, 0.009, 5, 24).rotateY(b + PI / 2),
          k % 2 ? brass : inset,
          ...hull(b, 1.61, 0),
        );
      }
      for (const s of [-1, 1]) {
        const b = a + s * 0.073;
        fit(b, 1.603, 0.193, 0, 0.047, 0.058, 0.23, panel);
        fit(b, 1.603, 0.223, 0, 0.015, 0.009, 0.15, brushed);
      }
      const t = a - PI / 12;
      disk(
        [
          [1.518, 0.195],
          [1.556, 0.221],
          [1.665, 0.22],
          [1.72, 0.184],
        ],
        j % 3 === 0 ? ceramic : panel,
        0.239,
        t - 0.1195,
      );
      if (j % 3 === 0) tag(...hull(t, 1.605, 0.227), 0.264, t);
      else
        for (let k = -2; k <= 2; k++)
          fit(t, 1.606, 0.224, k * 0.058, 0.032, 0.011, 0.086, k === 0 ? brass : gasket);
      for (let k = -3; k <= 3; k++) fit(t + k * 0.048, 1.848, -0.047, 0, 0.042, 0.018, 0.016, brushed);
    }
    for (let j = 0; j < 3; j++) {
      const a = (j * tau) / 3;
      for (let s of [-1, 1]) {
        conduit(
          [
            hull(a, 0.719, 0.027, s * 0.087),
            hull(a, 0.854, 0.094, s * 0.106),
            hull(a, 1.29, 0.091, s * 0.106),
            hull(a, 1.51, 0.087, s * 0.089),
          ],
          0.024,
          brass,
          15,
        );
        for (let k = 0; k < 6; k++)
          fit(a, 0.866 + 0.084 * k, 0.086, s * 0.104, 0.067, 0.065, 0.029, k % 3 === 0 ? edge : inset);
      }
      fit(a, 1.347, 0.093, 0, 0.323, 0.137, 0.16, brushed);
      fit(a, 1.347, 0.163, 0, 0.21, 0.011, 0.086, panel);
    }
    collar(0.731, 0.225, 30, 0.021);
    for (let j = 0; j < 12; j++) {
      const a = (j * tau) / 12;
      disk(
        [
          [0.456, 0.447],
          [0.499, 0.427],
          [0.667, 0.313],
          [0.69, 0.27],
        ],
        j % 3 ? panel : brushed,
        0.461,
        a - 0.231,
      );
      fit(a, 0.593, 0.369, 0, 0.115, 0.031, 0.098, gasket, 0.61);
      for (let k = -1; k <= 1; k++)
        fit(a, 0.59, 0.386, k * 0.029, 0.014, 0.019, 0.065, k ? brass : core, 0.61);
    }
    rail(0.425, 0.012, 0.473, brushed);
    for (let k = 0; k < 4; k++) {
      const a = (k * PI) / 2 + PI / 4;
      conduit(
        Array.from({ length: 13 }, (_, i) => {
          const t = (i * PI) / 26;
          return hull(a, 0.455 * cos(t), 0.386 + 0.217 * sin(t));
        }),
        0.012,
        brushed,
      );
    }
  }
}
