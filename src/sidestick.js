import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { armor } from './finish.js';

// The socket stays bolted to the console. The handpiece rotates about the
// centre of the ball, with the recessed controls in their own inclined plane.
export function makeStick(accent, model = 0) {
  const root = new T.Group(),
    joint = new T.Group();
  const pivot = 0.19;
  root.name = 'Pilot sidestick';
  root.add(joint);
  joint.position.y = pivot;
  const tint = new T.Color(accent);
  const coat = (color, m, r, grain) => armor(color, m, r, grain, 0, tint);
  const steel = coat(0x97a7b8, 0.8, 0.28, 0.39),
    alloy = coat(0x465267, 0.72, 0.34, 0.86),
    shell = coat(
      [0x222a37, 0x534431, 0x756e91, 0x234c46, 0x395f8e, 0x80553a][model],
      0.58,
      0.395,
      0.68,
    ),
    grip = coat(0x20212a, 0.067, 0.61, 1.18),
    seal = coat(0x090d16, 0.09, 0.49, 0.51),
    gold = coat(0xc58d4d, 0.7, 0.31, 0.49),
    glow = new T.MeshBasicMaterial({ color: tint }),
    amber = new T.MeshStandardMaterial({
      color: 0xd05a0a,
      emissive: 0xff800d,
      emissiveIntensity: 0.63,
    }),
    boost = new T.MeshStandardMaterial({ color: tint, emissive: tint, emissiveIntensity: 0.4 });
  const batch = new Map();
  function add(material, geometry) {
    if (!batch.has(material)) batch.set(material, []);
    batch.get(material).push(geometry.index ? geometry.toNonIndexed() : geometry);
  }
  function finish(parent) {
    for (const [m, parts] of batch) {
      const g = mergeGeometries(parts);
      if (parent === joint) g.translate(0, -pivot, 0);
      parent.add(new T.Mesh(g, m));
    }
    batch.clear();
  }
  const box = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, r >= 0.03 ? 3 : 1, r);
  const turn = (points, n = 32) =>
    new T.LatheGeometry(
      points.map(([r, y]) => new T.Vector2(r, y)),
      n,
    );
  const cyl = (r, h, n = 28) => new T.CylinderGeometry(r, r, h, n);

  add(
    shell,
    turn([
      [0, 0],
      [0.294, 0],
      [0.3, 0.014],
      [0.3, 0.055],
      [0.29, 0.067],
      [0, 0.067],
    ]),
  );
  add(steel, cyl(0.301, 0.006, 40).translate(0, 0.047, 0));
  add(
    alloy,
    turn([
      [0.254, 0.066],
      [0.25, 0.082],
      [0.238, 0.09],
      [0.219, 0.09],
      [0.216, 0.066],
    ]),
  );
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const x = Math.cos(a) * 0.271,
      z = Math.sin(a) * 0.271;
    add(steel, cyl(0.013, 0.009, 10).translate(x, 0.069, z));
    add(seal, cyl(0.007, 0.003, 6).translate(x, 0.073, z));
  }
  const pleats = [[0.218, 0.063]];
  for (let i = 0; i < 4; i++) {
    const y = 0.09 + i * 0.029,
      r = 0.227 - i * 0.025;
    pleats.push([r - 0.016, y], [r, y + 0.005], [r, y + 0.013], [r - 0.045, y + 0.026]);
  }
  pleats.push([0.109, 0.208], [0.106, 0.193]);
  add(grip, turn(pleats));
  add(steel, new T.SphereGeometry(0.115, 24, 10).translate(0, pivot, 0));
  finish(root);

  // Palm rest and independent rubber ribs, tapered to the heel of the hand.
  add(
    shell,
    turn([
      [0.091, 0.213],
      [0.092, 0.258],
      [0.173, 0.288],
      [0.179, 0.314],
      [0.166, 0.33],
      [0.122, 0.342],
      [0, 0.342],
    ]).scale(1.04, 1, 1.15),
  );
  add(alloy, cyl(0.178, 0.01).scale(1.04, 1, 1.15).translate(0, 0.302, 0));
  add(seal, cyl(0.102, 0.42).translate(0, 0.53, 0));
  for (let i = 0; i < 5; i++) {
    const y = 0.324 + i * 0.081,
      r = [0.135, 0.128, 0.121, 0.12, 0.13][i];
    add(
      grip,
      turn(
        [
          [0.093, 0],
          [r - 0.007, 0.003],
          [r, 0.011],
          [r - 0.002, 0.064],
          [r - 0.009, 0.075],
          [0.094, 0.08],
        ],
        22,
      )
        .scale(0.92, 1, 1.06)
        .translate(0, y, 0),
    );
  }
  add(shell, box(0.087, 0.405, 0.053, 0.023).translate(0, 0.547, 0.12));
  add(seal, box(0.047, 0.306, 0.012, 0.005).translate(0, 0.564, 0.147));
  add(alloy, box(0.025, 0.279, 0.01, 0.005).translate(0, 0.562, 0.153));
  add(glow, box(0.009, 0.072, 0.005, 0.002).translate(0, 0.657, 0.16));
  add(gold, box(0.088, 0.144, 0.043, 0.015).rotateX(-0.45).translate(0, 0.667, -0.145));

  // Control head. Distances along local +Z stand proud of the instrument face.
  function head(m, g, x, y, z) {
    add(m, g.translate(x, y, z).rotateX(-0.32).translate(0, 0.843, 0));
  }
  head(alloy, box(0.393, 0.273, 0.243, 0.065), 0, 0, 0);
  head(seal, box(0.376, 0.25, 0.068, 0.034), 0, 0, 0.106);
  head(shell, box(0.354, 0.228, 0.045, 0.022), 0, 0, 0.122);
  const knob = (m, x, y, r, z, h, n) => head(m, cyl(r, h, n).rotateX(Math.PI / 2), x, y, z);
  // Four-way hat with a concave rubber top and a machined bezel.
  knob(seal, -0.073, 0.007, 0.093, 0.144, 0.019);
  knob(steel, -0.073, 0.007, 0.084, 0.154, 0.011);
  knob(seal, -0.073, 0.007, 0.077, 0.16, 0.009);
  head(
    grip,
    turn([
      [0.049, 0],
      [0.069, 0.016],
      [0.069, 0.03],
      [0.06, 0.037],
      [0.045, 0.037],
      [0.026, 0.027],
      [0, 0.026],
    ]).rotateX(Math.PI / 2),
    -0.073,
    0.007,
    0.161,
  );
  for (let i = 0; i < 4; i++) {
    head(
      steel,
      box(0.009, 0.019, 0.005, 0.002)
        .translate(0, 0.053, 0)
        .rotateZ((i * Math.PI) / 2),
      -0.073,
      0.007,
      0.198,
    );
  }
  for (const [x, y, r, m] of [
    [0.065, 0.041, 0.034, boost],
    [0.122, -0.03, 0.024, amber],
  ]) {
    knob(seal, x, y, r + 0.018, 0.15, 0.025);
    knob(alloy, x, y, r + 0.012, 0.164, 0.013);
    knob(seal, x, y, r + 0.005, 0.168, 0.007);
    head(
      m,
      turn(
        [
          [r, 0],
          [r, 0.014],
          [r * 0.86, 0.019],
          [0, 0.021],
        ],
        20,
      ).rotateX(Math.PI / 2),
      x,
      y,
      0.171,
    );
  }
  head(seal, box(0.085, 0.03, 0.01, 0.004), 0.065, -0.071, 0.146);
  for (let i = 0; i < 4; i++)
    head(
      i === 3 ? boost : glow,
      new T.BoxGeometry(0.012, 0.015, 0.002),
      0.037 + i * 0.019,
      -0.071,
      0.152,
    );
  for (const [x, y] of [
    [-0.142, -0.083],
    [0.147, 0.078],
  ]) {
    knob(steel, x, y, 0.011, 0.145, 0.007, 12);
    knob(seal, x, y, 0.005, 0.148, 0.003, 6);
  }
  finish(joint);
  return {
    root,
    move(x, z, fast) {
      joint.rotation.set(z * 0.19, 0, -x * 0.23, 'ZXY');
      boost.emissiveIntensity = fast ? 2.8 : 0.4;
    },
  };
}
