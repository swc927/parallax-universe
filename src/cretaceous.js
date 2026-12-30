// An imagined Jehol lakeshore. Fossils inform body plans and integument.
// https://www.nature.com/articles/nature10906 (filamentous Yutyrannus)
// https://doi.org/10.1016/j.cub.2016.06.065 (Psittacosaurus shading and bristles)
// https://www.nature.com/articles/ncomms8141 (paired rectrices in some Confuciusornis)
// https://www.journals.uchicago.edu/doi/full/10.1086/702641 (Yixian flora)
// Colours, posture, movement and the grouping here are illustrative.
import * as T from 'three';
import { runner, nearbyLight, flyer } from './startle.js';
const { sin, cos, abs, PI, hypot, max, min } = Math;
const V = (...a) => new T.Vector3(...a);
const C = (c) => new T.Color(c);
const tau = 2 * PI;
const sides = [-1, 1];
const clamp = (n) => max(0, min(1, n));
function group(root, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  root.add(g);
  return g;
}

// Batch all the rigid parts of one moving joint into a single indexed mesh.
// The long axis of each animal points down local +X.
function batch() {
  const points = [],
    colours = [],
    faces = [],
    uv = [];
  function point(p, c, u = 0, v = 0) {
    points.push(p.x, p.y, p.z);
    colours.push(c.r, c.g, c.b);
    uv.push(u, v);
    return points.length / 3 - 1;
  }
  function quad(a, b, c, d) {
    faces.push(a, b, c, a, c, d);
  }
  function vane(a, b, w, c, soft = 0.62) {
    const p = a.clone().lerp(b, 0.42);
    const k = point(a, c.clone().multiplyScalar(soft), 0, 0.5);
    point(p.clone().add(w), c, 0.5, 0);
    point(b, c.clone().multiplyScalar(1.21), 1, 0.5);
    point(p.clone().sub(w), c, 0.5, 1);
    quad(k, k + 1, k + 2, k + 3);
  }
  function tube(path, color, n = 10, steps = 2) {
    const center = new T.CatmullRomCurve3(
      path.map(([x, y, z]) => V(x, y, z)),
      false,
      'catmullrom',
      0.45,
    );
    const r = new T.CatmullRomCurve3(
      path.map(([, , , h, w = h]) => V(h, w, 0)),
      false,
      'catmullrom',
      0.39,
    );
    const k = (path.length - 1) * steps;
    let ref = V(0, 0, 1);
    for (let i = 0; i <= k; i++) {
      const t = i / k,
        p = center.getPoint(t),
        rad = r.getPoint(t);
      const dir = center.getTangent(t);
      if (abs(dir.dot(ref)) > 0.97) ref.set(0, 1, 0);
      const up = V().crossVectors(ref, dir).normalize();
      ref = V().crossVectors(dir, up).normalize();
      for (let j = 0; j <= n; j++) {
        const angle = (j / n) * tau,
          u = cos(angle),
          v = sin(angle);
        const pos = p
          .clone()
          .addScaledVector(up, u * max(0.001, rad.x))
          .addScaledVector(ref, v * max(0.001, rad.y));
        const col = typeof color === 'function' ? color(pos, u, v, t) : color;
        const q = point(pos, col, ((t * k) / steps) * 0.1, j / n);
        if (i && j) quad(q - n - 2, q - n - 1, q, q - 1);
      }
    }
  }
  function ell(x, y, z, a, b, d, c, n = 12) {
    const profile = [];
    for (let i = 0; i <= 8; i++) {
      const t = (i * PI) / 8;
      profile.push([x - a * cos(t), y, z, b * sin(t), d * sin(t)]);
    }
    tube(profile, c, n, 1);
  }
  function mesh(parent, mat) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(faces);
    geo.computeVertexNormals();
    const o = new T.Mesh(geo, mat);
    o.castShadow = o.receiveShadow = true;
    parent.add(o);
    return o;
  }
  return { tube, ell, vane, mesh };
}

function hideMaterial(rand) {
  // An irregular tiled relief breaks up the coloured patches at walking distance.
  const n = 256,
    data = new Uint8Array(n * n);
  const jitter = Array.from({ length: 24 * 24 }, () => [
    rand() * 0.56 + 0.22,
    rand() * 0.56 + 0.22,
    rand(),
  ]);
  for (let i = 0; i < n * n; i++) {
    const u = ((i % n) * 24) / n,
      v = (Math.floor(i / n) * 24) / n;
    let closest = 9,
      next = 9,
      shade = 0;
    for (let x = Math.floor(u) - 1; x <= Math.floor(u) + 1; x++) {
      for (let y = Math.floor(v) - 1; y <= Math.floor(v) + 1; y++) {
        const a = jitter[((y + 24) % 24) * 24 + ((x + 24) % 24)];
        const r = (u - x - a[0]) ** 2 + (v - y - a[1]) ** 2;
        if (r < closest) {
          next = closest;
          closest = r;
          shade = a[2];
        } else next = min(next, r);
      }
    }
    data[i] = min(255, 128 + 53 * clamp((next - closest) * 9) + shade * 32 + rand() * 32);
  }
  const tile = new T.DataTexture(data, n, n, T.RedFormat);
  tile.wrapS = tile.wrapT = T.RepeatWrapping;
  tile.magFilter = T.LinearFilter;
  tile.minFilter = T.LinearMipmapLinearFilter;
  tile.generateMipmaps = true;
  tile.repeat.set(3, 6);
  tile.needsUpdate = true;
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.77,
    bumpMap: tile,
    bumpScale: 0.014,
  });
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      float scaleTint=texture2D(bumpMap,vBumpMapUv).r;
      float patchTint=texture2D(bumpMap,vBumpMapUv*.23).r;
      diffuseColor.rgb*=.07+.99*scaleTint+.34*patchTint;`,
    );
  };
  mat.addEventListener('dispose', () => tile.dispose());
  return mat;
}
const claw = C(0x2e241e),
  tooth = C(0xd9c197),
  mouth = C(0x36131a),
  black = C(0x151718),
  eye = C(0xe19a35),
  iris = C(0xffefab);
function eyes(b, x, y, z, r) {
  for (const side of sides) {
    b.ell(x, y, z * side, r * 1.65, r * 1.33, r * 0.57, black);
    b.ell(x + 0.06 * r, y, z * side + side * r * 0.42, r, r * 0.93, r * 0.47, eye);
    b.ell(x + 0.24 * r, y, z * side + side * r * 0.76, r * 0.53, r * 0.62, r * 0.21, black);
    b.ell(
      x + 0.07 * r,
      y + 0.31 * r,
      z * side + side * r * 0.95,
      r * 0.17,
      r * 0.16,
      r * 0.08,
      iris,
      6,
    );
  }
}

function predator(env, H, rand, skin, plain, safe, gait) {
  const root = group(env, -0.38, H(-0.38, -6.55), -6.55);
  root.name = 'Yutyrannus huali';
  root.rotation.y = -0.19;
  const drive = gait || runner(root, H, safe, true, 0);
  const chest = group(root, 0, 2.18);
  const coat = C(0x986343),
    dark = C(0x403730),
    cream = C(0xe8d3ae),
    red = C(0xb45531),
    leg = C(0x706050);
  function stripe(p, u) {
    const bar = sin(p.x * 10 + 2.4 * p.y + 0.28 * sin(p.x * 21));
    const band = clamp((bar - 0.29) * 2.6) * clamp((u + 0.59) * 1.25);
    return coat
      .clone()
      .lerp(dark, 0.19 + band * 0.7)
      .lerp(cream, clamp((-u - 0.26) * 1.44))
      .multiplyScalar(0.8 + rand() * 0.37);
  }
  function feather(b, profiles, count) {
    for (let i = 0; i < count; i++) {
      const j = Math.floor(rand() * (profiles.length - 1)),
        u = rand(),
        p = profiles[j].map((a, k) => a * (1 - u) + u * profiles[j + 1][k]);
      const a = (rand() - 0.5) * 3.15,
        h = cos(a),
        z = sin(a),
        s = 0.087 + rand() * 0.15;
      const pt = V(p[0], p[1] + h * p[3] * 0.94, p[2] + z * p[4] * 0.94);
      const tip = pt.clone().add(V(-s, h * s * 0.66, z * s * 0.51));
      const tint = stripe(pt, h).multiplyScalar(0.54 + rand() * 0.84);
      b.vane(pt, tip, V(0.014, -z * 0.024, h * 0.023), tint);
    }
  }
  const b = batch(),
    back = [
      [-0.79, -0.02, 0, 0.31, 0.33],
      [-0.43, 0.02, 0, 0.57, 0.47],
      [0.13, 0.03, 0, 0.72, 0.59],
      [0.8, -0.02, 0, 0.79, 0.64],
      [1.39, 0.045, 0, 0.71, 0.56],
      [1.91, 0.13, 0, 0.54, 0.42],
      [2.16, 0.22, 0, 0.34, 0.31],
      [2.32, 0.27, 0, 0.08, 0.16],
    ];
  b.tube(back, stripe, 36, 6);
  feather(b, back, 1080);
  for (const side of sides) {
    const z = side * 0.39;
    b.tube(
      [
        [1.6, 0.14, z, 0.22],
        [1.77, -0.26, z * 1.17, 0.18],
        [1.59, -0.57, z * 1.28, 0.105],
        [1.89, -0.85, z * 1.28, 0.084],
        [2.03, -0.86, z * 1.28, 0.092],
      ],
      stripe,
      14,
      4,
    );
    for (let j = -1; j <= 1; j++) {
      const d = 2.28 - 0.05 * abs(j);
      b.tube(
        [
          [1.94, -0.82, z * 1.28, 0.048],
          [2.12, -0.91, z * 1.28 + j * 0.047, 0.041],
          [d, -0.94, z * 1.34 + j * 0.071, 0.027],
        ],
        leg,
        8,
      );
      b.tube(
        [
          [d, -0.94, z * 1.34 + j * 0.071, 0.031],
          [d + 0.027, -1.013, z * 1.34 + j * 0.071, 0.017],
          [d - 0.025, -1.07, z * 1.34 + j * 0.071, 0],
        ],
        claw,
        7,
      );
    }
  }
  b.mesh(chest, skin);
  const tail = group(chest, -0.33, 0),
    q = batch();
  const tailShape = [
    [-4.64, 0.18, 0.31, 0.001, 0.001],
    [-4.29, 0.14, 0.25, 0.043, 0.042],
    [-3.6, -0.03, 0.08, 0.085, 0.072],
    [-2.83, -0.13, -0.07, 0.144, 0.119],
    [-2.12, -0.14, -0.17, 0.22, 0.18],
    [-1.47, -0.09, -0.1, 0.313, 0.257],
    [-0.6, 0.014, -0.05, 0.436, 0.338],
    [0, 0.03, 0, 0.53, 0.44],
    [0.38, 0, 0, 0.46, 0.41],
  ];
  q.tube(tailShape, stripe, 23, 5);
  feather(q, tailShape, 650);
  q.mesh(tail, skin);
  const neck = group(chest, 1.69, 0.17);
  const f = batch();
  f.tube(
    [
      [-0.25, 0.04, 0, 0.47, 0.39],
      [0.31, 0.13, 0, 0.5, 0.398],
      [0.64, 0.38, 0, 0.438, 0.33],
      [0.83, 0.79, 0, 0.37, 0.3],
      [1.15, 1.03, 0, 0.31, 0.29],
      [1.5, 1.08, 0, 0.16, 0.14],
    ],
    stripe,
    30,
    6,
  );
  for (let i = 0; i < 490; i++) {
    const a = rand() * 1.15,
      z = (rand() - 0.5) * 0.51;
    const p = V(0.18 + 0.4 * a + 0.27 * a * a, 0.39 + a * 0.77 - abs(z) * 0.7, z);
    f.vane(
      p,
      p.clone().add(V(-0.18 - rand() * 0.13, 0.11 + rand() * 0.08, z * 0.23)),
      V(0.018, 0.021, 0.016),
      dark.clone().lerp(coat, rand() * 0.75),
    );
  }
  for (const s of sides) {
    for (let j = 0; j < 280; j++) {
      const t = rand(),
        a = t * 1.25,
        h = rand() * 1.29;
      const p = V(0.19 + 0.64 * a, 0.08 + 0.87 * a + 0.18 * sin(h), s * (0.264 + 0.085 * (1 - t)));
      const tip = p.clone().add(V(-0.08 - rand() * 0.088, 0.03 * rand(), s * 0.041));
      const tint = coat.clone().lerp(dark, rand() * 0.84);
      f.vane(p, tip, V(0.003, 0.021, 0.002), tint);
    }
  }
  f.mesh(neck, skin);
  const head = group(neck, 1.13, 1.028),
    sk = batch();
  sk.tube(
    [
      [-0.24, 0.03, 0, 0.12, 0.1],
      [-0.1, 0.07, 0, 0.27, 0.24],
      [0.16, 0.094, 0, 0.32, 0.275],
      [0.41, 0.106, 0, 0.254, 0.219],
      [0.77, 0.094, 0, 0.186, 0.157],
      [1.035, 0.06, 0, 0.161, 0.14],
      [1.13, 0.016, 0, 0.094, 0.084],
      [1.147, 0.017, 0, 0, 0],
    ],
    (p, u) =>
      coat
        .clone()
        .lerp(dark, clamp(0.3 + p.x * 0.48 + u * 0.31))
        .multiplyScalar(0.71 + rand() * 0.49),
    28,
    6,
  );
  sk.tube(
    [
      [0.16, 0.338, 0, 0.07, 0.075],
      [0.4, 0.34, 0, 0.117, 0.083],
      [0.6, 0.304, 0, 0.073, 0.043],
      [0.95, 0.202, 0, 0, 0],
    ],
    red,
    12,
    4,
  );
  sk.ell(0.625, -0.092, 0, 0.464, 0.052, 0.119, mouth, 21);
  eyes(sk, 0.302, 0.145, 0.24, 0.052);
  for (const side of sides) {
    sk.tube(
      [
        [0.08, 0.221, side * 0.21, 0.061],
        [0.22, 0.26, side * 0.258, 0.066],
        [0.385, 0.221, side * 0.235, 0.039],
        [0.5, 0.16, side * 0.206, 0.004],
      ],
      red,
      10,
      4,
    );
    sk.ell(0.962, 0.13, side * 0.144, 0.054, 0.024, 0.025, black);
    for (let j = 0; j < 15; j++) {
      const x = 0.365 + j * 0.049,
        z = side * (0.142 - 0.068 * (x - 0.37)),
        size = 0.039 + rand() * 0.061;
      sk.tube(
        [
          [x, -0.058, z, 0.021],
          [x + 0.004, -0.09, z, 0.016],
          [x - 0.019, -0.076 - size, z, 0.001],
        ],
        tooth,
        7,
      );
    }
    for (let j = 0; j < 6; j++) {
      const x = 0.41 + j * 0.078;
      sk.ell(
        x,
        0.012 + rand() * 0.05,
        side * (0.219 - 0.115 * (x - 0.38)),
        0.014,
        0.012,
        0.009,
        claw,
        6,
      );
    }
  }
  // Patches of scutes along the upper jaw shade into the eye socket.
  for (const side of sides)
    for (let i = 0; i < 24; i++) {
      const x = 0.41 + i * 0.026,
        z = 0.205 - (x - 0.37) * 0.134;
      const p = V(x, -0.042, z * side);
      sk.vane(
        p,
        p.clone().add(V(-0.045, 0.061, side * 0.023)),
        V(0.021, 0.003, 0),
        coat.clone().lerp(dark, rand()),
      );
    }
  sk.mesh(head, skin);
  const jaw = group(head, 0.146, -0.121),
    mand = batch();
  mand.tube(
    [
      [-0.116, -0.018, 0, 0.086, 0.116],
      [0.04, -0.053, 0, 0.16, 0.195],
      [0.35, -0.065, 0, 0.094, 0.138],
      [0.67, -0.063, 0, 0.076, 0.12],
      [0.872, -0.047, 0, 0.078, 0.109],
      [0.956, -0.03, 0, 0.004, 0.01],
    ],
    (p, u) => coat.clone().lerp(cream, clamp(0.23 - u * 0.71)),
    20,
    4,
  );
  mand.ell(0.49, 0.018, 0, 0.409, 0.034, 0.105, C(0x9b4a48));
  for (const s of sides) {
    for (let j = 0; j < 12; j++) {
      const x = 0.21 + j * 0.055,
        z = s * (0.11 - 0.033 * x);
      mand.tube(
        [
          [x, -0.012, z, 0.018],
          [x + 0.005, 0.027, z, 0.014],
          [x - 0.01, 0.041 + rand() * 0.036, z, 0],
        ],
        tooth,
        6,
      );
    }
  }
  mand.mesh(jaw, plain);
  const legs = [];
  for (const s of sides) {
    const x = s * 0.42,
      z = s * 0.414;
    const foot = group(root, x, 0, z);
    const k = batch();
    k.tube(
      [
        [0.066, 0.1, 0, 0.12, 0.126],
        [-0.092, 0.42, 0, 0.124, 0.105],
        [-0.262, 0.827, 0, 0.122, 0.132],
        [-0.212, 0.924, 0, 0.091, 0.08],
      ],
      leg,
      14,
      3,
    );
    for (let j = -1; j <= 1; j++) {
      const l = 0.58 - abs(j) * 0.105;
      k.tube(
        [
          [-0.034, 0.129, 0, 0.104],
          [0.139, 0.092, j * 0.087, 0.097],
          [l - 0.175, 0.103, j * 0.174, 0.076],
          [l - 0.04, 0.075, j * 0.215, 0.065],
        ],
        leg,
        9,
      );
      k.tube(
        [
          [l - 0.069, 0.078, j * 0.212, 0.069],
          [l + 0.037, 0.089, j * 0.237, 0.041],
          [l + 0.132, 0.016, j * 0.256, 0.001],
        ],
        claw,
        9,
      );
    }
    k.mesh(foot, skin);
    const thigh = group(root),
      calf = group(root),
      femur = batch(),
      shin = batch();
    femur.tube(
      [
        [0, 0.26, 0, 0.01, 0.01],
        [0, 0.082, 0, 0.375, 0.268],
        [0, -0.27, 0, 0.481, 0.327],
        [0, -0.68, 0, 0.316, 0.234],
        [0, -1, 0, 0.222, 0.163],
        [0, -1.13, 0, 0.032, 0.031],
      ],
      stripe,
      21,
      4,
    );
    shin.tube(
      [
        [0, 0.06, 0, 0.156, 0.14],
        [0, -0.27, 0, 0.235, 0.189],
        [0, -0.62, 0, 0.176, 0.127],
        [0, -1, 0, 0.126, 0.104],
        [0, -1.06, 0, 0.042, 0.05],
      ],
      leg,
      17,
      4,
    );
    femur.mesh(thigh, skin);
    shin.mesh(calf, skin);
    legs.push((dy) => {
      // Re-sample both foot and toe on the new heading before solving
      // hip, knee and heel. Ground contact moves backward in body space.
      const yaw = root.rotation.y,
        c = cos(yaw),
        sn = sin(yaw);
      const phase = (drive.phase + (s === 1 ? 0 : 0.5)) % 1;
      const moving = min(1, drive.speed * 1.8);
      const stroke = phase < 0.51 ? 1 - (2 * phase) / 0.51 : -cos((PI * (phase - 0.51)) / 0.49);
      const step = x * (1 - moving) + stroke * 0.85 * moving;
      const lift =
        phase > 0.51
          ? sin((PI * (phase - 0.51)) / 0.49) * (0.22 + 0.24 * drive.effort) * moving
          : 0;
      const px = root.position.x + c * step + sn * z,
        pz = root.position.z - sn * step + c * z;
      const ground = H(px, pz);
      foot.position.set(step, ground - root.position.y + lift - 0.024, z);
      foot.rotation.z = Math.atan((H(px + c * 0.6, pz - sn * 0.6) - ground) / 0.6) - 0.19 * lift;
      const hipY = 2.19 + dy,
        heelY = foot.position.y + 0.827 * cos(foot.rotation.z) - 0.262 * sin(foot.rotation.z),
        heelX = step - 0.262 * cos(foot.rotation.z) - 0.827 * sin(foot.rotation.z);
      const d = hypot(hipY - heelY, heelX),
        bend = Math.sqrt(max(0.015, 1.02 ** 2 - d * d * 0.25));
      const kneeX = heelX * 0.5 + (bend * (hipY - heelY)) / d,
        kneeY = (hipY + heelY) * 0.5 + (bend * heelX) / d;
      thigh.position.set(0, hipY, z);
      thigh.scale.y = hypot(kneeX, hipY - kneeY);
      thigh.rotation.z = Math.atan2(kneeX, hipY - kneeY);
      calf.position.set(kneeX, kneeY, z);
      calf.scale.y = hypot(heelX - kneeX, kneeY - heelY);
      calf.rotation.z = Math.atan2(heelX - kneeX, kneeY - heelY);
    });
  }
  return (t, dt, state, light) => {
    if (!drive.step(dt, t, state, light)) return;
    const { effort, phase, alert, turn, stagger } = drive;
    const breath =
        0.035 * sin(t * 2.03) - effort * (0.108 + 0.087 * cos(phase * tau * 2)) - 0.24 * stagger,
      display = Math.pow(max(0, sin(t * 0.66 + 0.27)), 6);
    chest.position.y = 2.18 + breath;
    chest.scale.z = 1 + 0.022 * sin(t * 2.03);
    chest.rotation.z = -0.088 * effort + 0.047 * alert - 0.094 * stagger;
    chest.rotation.x = -0.09 * turn + 0.031 * effort * sin(phase * tau);
    for (const foot of legs) foot(breath);
    neck.rotation.z = 0.088 * sin(t * 0.83) + 0.21 * display - 0.11 + 0.32 * alert - 0.28 * effort;
    neck.rotation.y = -0.14 + 0.197 * sin(t * 0.49);
    head.rotation.y = -0.14 + 0.27 * cos(t * 0.89) + 0.27 * turn;
    head.rotation.z = -0.17 + 0.106 * sin(t * 1.47) - neck.rotation.z * 0.46;
    head.rotation.x = 0.08 * sin(t * 0.61);
    jaw.rotation.z = -0.072 - 0.397 * display - 0.032 * sin(t * 1.73) - 0.23 * alert;
    tail.rotation.y = 0.155 * sin(t * 0.86) - 0.29 * turn + 0.096 * effort * sin(phase * tau);
    tail.rotation.z = 0.058 * cos(t * 0.86);
  };
}

// Stream only the outer families. The original animals keep their home sites.
// A distant pool slot becomes a different animal once the pilot has left the
// area. Reuse its meshes and subject registration, but start a new motion path.
function onward(actor, observer, state, H, i, airborne) {
  const p = actor.position;
  if (!observer || actor.userData.capturing || hypot(observer.x - p.x, observer.z - p.z) < 112)
    return null;
  const bearing = (state.local?.hdg || 0) + [-0.8, -0.35, 0.14, 0.68][Math.floor(i / 3)];
  const distance = 50 + (i % 3) * 4.5 + (i % 2) * 5;
  for (let k = 0; k < 12; k++) {
    const a = bearing + 0.088 * (i % 3) + 0.49 * k;
    const x = observer.x - distance * sin(a),
      z = observer.z - distance * cos(a),
      y = H(x, z);
    if (!airborne) {
      if (y < -0.45 || state.clearance?.(x, z) > 0.18) continue;
      // Leave room for a complete grazing circuit on dry, gentle ground.
      if (
        [H(x + 1.6, z), H(x - 1.6, z), H(x, z + 1.6), H(x, z - 1.6)].some(
          (h) => h < -0.78 || abs(h - y) > 0.62,
        )
      )
        continue;
    }
    delete actor.userData.captured;
    actor.visible = true;
    p.set(x, y, z);
    actor.rotation.y = a;
    return { x, z, y: max(-1.15, y), phase: 2.75 + i * 0.3 };
  }
  return null;
}

function travellingObserver(state) {
  return state?.arrivalAnchor || (state?.local?.active ? state.craft?.position : state?.eye);
}

function grazers(env, H, skin, safe, gait) {
  const buff = C(0xd4af7c),
    sienna = C(0xa6552d),
    umber = C(0x472d23);
  function pattern(p, u) {
    const dapple = cos(42 * p.x + 3.3 * p.y) * cos(51 * p.y + 14 * p.x);
    return sienna
      .clone()
      .lerp(umber, clamp(0.52 + 0.34 * sin(p.x * 23 + p.y * 4) + 0.2 * dapple))
      .lerp(buff, clamp((-u - 0.12) * 1.57))
      .multiplyScalar(0.92 + 0.29 * dapple);
  }
  const body = batch();
  body.tube(
    [
      [-1.19, 0.53, 0, 0],
      [-1, 0.58, 0.02, 0.032],
      [-0.71, 0.65, 0.064, 0.059],
      [-0.36, 0.666, 0.03, 0.101],
      [-0.09, 0.632, 0, 0.16],
      [0.095, 0.576, 0, 0.223, 0.187],
      [0.308, 0.578, 0, 0.22, 0.171],
      [0.492, 0.585, 0, 0.114],
      [0.58, 0.63, 0, 0.092],
    ],
    pattern,
    22,
    4,
  );
  for (let j = 0; j < 47; j++) {
    const a = j / 47;
    const x = -0.9 + a * 0.55;
    body.vane(
      V(x, 0.641 + 0.099 * a, 0.046),
      V(x - 0.065 - 0.089 * a, 0.71 + 0.18 * a + 0.026 * sin(j * 31), 0.045 + 0.036 * sin(j * 17)),
      V(0.006, -0.001, 0.003),
      umber,
    );
  }
  for (const s of sides) {
    const z = s * 0.117;
    body.tube(
      [
        [0.389, 0.609, z, 0.061],
        [0.353, 0.435, z * 1.35, 0.048],
        [0.48, 0.29, z * 1.3, 0.034],
        [0.498, 0.239, z * 1.33, 0.026],
      ],
      sienna,
      8,
    );
    for (let j = -1; j <= 1; j++)
      body.tube(
        [
          [0.483, 0.272, z * 1.33, 0.019],
          [0.509, 0.231, z * 1.33 + 0.032 * j, 0.014],
          [0.506, 0.192, z * 1.33 + 0.036 * j, 0],
        ],
        umber,
        6,
      );
  }
  const skull = batch();
  skull.tube(
    [
      [-0.111, 0.002, 0, 0.054],
      [-0.019, 0.094, 0, 0.109, 0.096],
      [0.049, 0.131, 0, 0.157, 0.14],
      [0.141, 0.114, 0, 0.142, 0.14],
      [0.251, 0.075, 0, 0.088, 0.068],
      [0.307, 0.08, 0, 0.019],
    ],
    pattern,
    18,
    3,
  );
  skull.tube(
    [
      [0.19, 0.051, 0, 0.038, 0.05],
      [0.267, 0.084, 0, 0.075, 0.067],
      [0.32, 0.057, 0, 0.066, 0.052],
      [0.36, -0.01, 0, 0.002, 0.002],
    ],
    C(0x584536),
    15,
  );
  skull.tube(
    [
      [0.141, 0.018, 0, 0.046],
      [0.247, -0.005, 0, 0.044],
      [0.321, 0.024, 0, 0.001],
    ],
    buff,
    10,
  );
  eyes(skull, 0.154, 0.151, 0.127, 0.024);
  for (const s of sides) {
    skull.tube(
      [
        [0.118, 0.044, s * 0.085, 0.036],
        [0.11, 0.059, s * 0.144, 0.043],
        [0.043, 0.077, s * 0.211, 0],
      ],
      buff,
      9,
    );
    skull.ell(0.255, 0.111, s * 0.066, 0.009, 0.006, 0.007, black, 6);
  }
  const leg = batch();
  leg.tube(
    [
      [0, 0.686, 0, 0.066],
      [0.074, 0.59, 0, 0.122],
      [0.142, 0.414, 0, 0.07],
      [-0.062, 0.228, 0, 0.043],
      [0.017, 0.049, 0, 0.035],
    ],
    pattern,
    11,
    3,
  );
  for (let j = -1; j <= 1; j++) {
    leg.tube(
      [
        [0.011, 0.036, 0, 0.034],
        [0.125 - 0.03 * abs(j), 0.024, j * 0.041, 0.023],
        [0.163 - 0.028 * abs(j), 0.019, j * 0.051, 0],
      ],
      claw,
      6,
    );
  }
  const tmp = new T.Group(),
    torso = body.mesh(tmp, skin),
    face = skull.mesh(tmp, skin),
    limb = leg.mesh(tmp, skin);
  const family = [];
  const hides = [skin];
  if (!gait) {
    for (const tint of [0xffca95, 0xccdadc]) {
      const coat = skin.clone();
      coat.color.set(tint);
      coat.onBeforeCompile = skin.onBeforeCompile;
      hides.push(coat);
    }
  }
  for (const [x, z, s, yaw] of gait
    ? [[0, 0, 1, 0]]
    : [
        [-4.36, 0.05, 1.12, -0.46],
        [4.52, -0.34, 1.16, 3.54],
        [5.53, 0.74, 0.75, 3.64],
        [-6.1, 0.71, 0.82, 0.51],
        [5.9, 7.3, 1, 2.3],
        [-8, 8, 1.08, -1.5],
        [-8.9, 7, 0.83, -1.64],
        [4.3, 15.4, 0.91, -0.49],
        [-8.9, -5.9, 1.06, 1.2],
        [-11.4, -9.4, 0.68, 1.48],
        [-13.7, -12.5, 0.79, 0.22],
        [-14, -6.4, 1.12, 2.1],
        [-11.2, -1.2, 0.82, -2.1],
        [-15, -1, 0.94, -1.73],
        [7.3, -3.8, 0.67, 3.27],
        [10.9, -3.5, 1.13, 2.73],
        [14.5, -1.8, 0.84, 2.7],
        [9.4, 2.9, 0.92, 2],
        [12.6, 5.7, 0.62, 0.17],
        [14.5, 2.2, 1.05, 1.2],
      ]) {
    const g = group(env, x, H(x, z), z);
    g.scale.setScalar(s);
    g.name = 'Psittacosaurus';
    g.rotation.y = yaw;
    const h = group(g, 0.49, 0.581);
    const limbs = sides.map((sign) => {
      const k = group(g, 0, 0.612, sign * 0.135),
        m = limb.clone();
      m.position.y = -0.612;
      k.add(m);
      return k;
    });
    h.add(face.clone());
    g.add(torso.clone());
    if (family.length >= 8)
      g.traverse((o) => {
        if (o.isMesh) o.material = hides[family.length % 3];
      });
    family.push({
      h,
      g,
      limbs,
      s,
      drive: gait || runner(g, H, safe, false, family.length),
      retry: 0,
    });
  }
  return (t, dt, state, light) => {
    const observer = travellingObserver(state);
    family.forEach((member, i) => {
      const { h, g, limbs, s } = member;
      if (i >= 8 && observer && t >= member.retry) {
        // Over deep water, keep the runners on the last viable shore and
        // sample again at walking intervals instead of every render.
        member.retry = t + 0.41 + 0.04 * (i % 4);
        if (onward(g, observer, state, H, i - 8, false)) {
          safe.splice(safe.indexOf(member.drive.area), 1);
          member.drive = runner(g, H, safe, false, i);
        }
      }
      const drive = member.drive;
      if (!drive.step(dt, t, state, light)) return;
      const { effort, alert, area, turn, stagger } = drive;
      const u = t * (0.72 + (i % 8) * 0.046) + i * 3.44;
      const browse = -0.33 + 0.46 * cos(u * 1.4) - 0.27 * cos(u * 2.7);
      h.rotation.z = browse * (1 - alert) + 0.23 * alert - 0.24 * stagger;
      h.rotation.y = 0.34 * cos(1.3 * u) * (1 - alert) + turn * 0.31;
      const angle = g.rotation.y;
      const stride = drive.phase * tau;
      g.rotation.z = 0.023 * sin(u * 2) + 0.058 * effort * cos(stride * 2) - 0.11 * stagger;
      g.rotation.x = -turn * 0.12;
      g.position.y += 0.043 * effort * sin(stride * 2) - 0.074 * stagger;
      const moving = min(1, drive.speed * 2.3);
      limbs.forEach((l, k) => {
        const phase = stride + k * PI;
        l.rotation.z = -0.49 * moving * sin(phase) + 0.021 * (1 - moving) * sin(u + k);
        const advance = sin(l.rotation.z) * 0.612 * s,
          side = l.position.z * s;
        const floor = H(
          area.x + advance * cos(angle) + side * sin(angle),
          area.z - advance * sin(angle) + side * cos(angle),
        );
        const rise = moving * (0.082 + 0.056 * effort) * max(0, -cos(phase));
        l.position.y = 0.612 * cos(l.rotation.z) + (floor - g.position.y - 0.014) / s + rise;
      });
    });
  };
}

// Some specimens preserve the long paired ornamental tail feathers. Short-tailed
// individuals share the same body and wing meshes in this mixed flock.
function birds(env, H, plain, flap) {
  const slate = C(0x203439),
    blue = C(0x376670),
    ochre = C(0xb16d42),
    pale = C(0xdfcfab);
  const b = batch(),
    wing = batch(),
    plume = batch();
  b.tube(
    [
      [-0.231, 0.024, 0, 0.003],
      [-0.121, 0.002, 0, 0.045],
      [0.018, 0, 0, 0.066, 0.058],
      [0.103, 0.009, 0, 0.056],
      [0.142, 0.036, 0, 0.039],
    ],
    (p, u) => slate.clone().lerp(ochre, clamp(-u * 1.42)),
    10,
  );
  b.ell(0.15, 0.048, 0, 0.064, 0.054, 0.049, blue, 9);
  eyes(b, 0.17, 0.061, 0.045, 0.009);
  b.tube(
    [
      [0.188, 0.04, 0, 0.025],
      [0.224, 0.039, 0, 0.018],
      [0.258, 0.03, 0, 0.001],
    ],
    claw,
    8,
  );
  for (const s of sides) {
    plume.tube(
      [
        [-0.12, 0.002, s * 0.013, 0.009, 0.014],
        [-0.394, 0.013, s * 0.03, 0.006, 0.013],
        [-0.535, 0.028, s * 0.055, 0.009, 0.019],
        [-0.62, 0.061, s * 0.079, 0],
      ],
      slate,
      6,
      2,
    );
    for (let i = 0; i < 4; i++)
      b.vane(
        V(-0.106, 0, 0),
        V(-0.257 + i * 0.012, 0.019, s * (i + 0.25) * 0.014),
        V(0.007, 0.003, 0.019),
        slate,
      );
    b.tube(
      [
        [0.019, -0.023, s * 0.021, 0.014],
        [-0.073, -0.064, s * 0.025, 0.008],
        [-0.143, -0.043, s * 0.029, 0.001],
      ],
      ochre,
      6,
      1,
    );
  }
  wing.tube(
    [
      [0.023, 0, 0, 0.049, 0.054],
      [0.047, 0.056, 0.144, 0.082, 0.027],
      [0.02, 0.081, 0.261, 0.054, 0.018],
      [-0.104, 0.019, 0.399, 0.003, 0.008],
    ],
    blue,
    8,
  );
  for (let j = 0; j < 18; j++) {
    const u = j / 17;
    const v = V(0.043, 0.06 * sin(u * 2.4), 0.042 + 0.238 * u);
    const q = V(-0.141 - 0.056 * sin(u * 2.5), 0.045 * sin(u * 3.9), 0.047 + 0.433 * u);
    wing.vane(v, q, V(0.001, 0.008, 0.035), j === 12 || j === 13 ? pale : slate);
    wing.vane(
      v.clone().add(V(0, 0.015, 0)),
      v
        .clone()
        .lerp(q, 0.62)
        .add(V(0, 0.032, 0)),
      V(0.009, 0.004, 0.036),
      j % 6 === 1 ? ochre : blue,
    );
  }
  const tmp = new T.Group(),
    bird = b.mesh(tmp, plain),
    tail = plume.mesh(tmp, plain),
    fan = wing.mesh(tmp, plain),
    flock = [];
  for (let i = 0; i < (flap ? 1 : 18); i++) {
    const o = group(env);
    o.name = 'Confuciusornis';
    o.add(bird.clone());
    if (i % 3 !== 2) o.add(tail.clone());
    const wings = sides.map((s) => {
      const w = fan.clone();
      w.scale.z = s;
      o.add(w);
      return w;
    });
    const patch =
      i < 9
        ? undefined
        : {
            x: [-15, 15, -2][i % 3],
            z: [-6, -2, 17][i % 3],
            y: 0,
            phase: 3.2 + i * 0.72,
          };
    if (patch) o.scale.setScalar(0.81 + 0.072 * (i % 5));
    flock.push({ o, wings, flight: flap || flyer(o, i % 9, H, patch) });
  }
  return (t, dt, state, light) => {
    const observer = travellingObserver(state);
    flock.forEach((member, i) => {
      const { o, wings } = member;
      if (i >= 9) {
        const centre = onward(o, observer, state, H, i - 9, true);
        if (centre) member.flight = flyer(o, i % 9, H, centre);
      }
      const flap = member.flight(dt, t, state, light);
      if (flap === undefined) return;
      wings[0].rotation.x = 0.092 + flap;
      wings[1].rotation.x = -0.092 - flap;
    });
  };
}

// Reuse the Jehol joint builders and foot solver in an enclosure or on a
// different planet. The caller owns the route, so only pose the skeleton.
export function singleJehol(label, rand, H) {
  const root = new T.Group();
  const large = label === 'Yutyrannus';
  const bird = label === 'Confuciusornis';
  const skin = bird ? null : hideMaterial(rand);
  const plain =
    large || bird
      ? new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.64, side: T.DoubleSide })
      : null;
  const gait = {
    area: { x: 0, z: 0 },
    step: () => true,
    phase: rand(),
    turn: 0,
    stagger: 0,
  };
  let wing = rand() * tau;
  const pose = large
    ? predator(root, H, rand, skin, plain, null, gait)
    : bird
      ? birds(root, H, plain, () => 0.69 * sin(wing))
      : grazers(root, H, skin, null, gait);
  const body = root.children[0];
  body.rotation.y = -PI / 2;
  body.position.set(0, 0, 0);
  const radius = large ? 3.2 : bird ? 0.44 : 0.9;
  const offset = large ? 1.95 : bird ? 0 : 0.54;
  root.userData.collectible = { label, radius, offset };
  return {
    root,
    hoverHeight: bird ? 1.45 : 0,
    animate(dt, t, { speed, alert, effort }) {
      gait.speed = speed;
      gait.phase = (gait.phase + (speed * dt) / (large ? 3.33 : 1.19)) % 1;
      gait.alert = alert;
      gait.effort = effort;
      if (bird) {
        wing += dt * (13 + 4 * effort + 5 * alert);
        body.rotation.x = 0.12 * sin(t * 1.7);
        body.rotation.z = 0.08 * sin(t * 2) + 0.17 * alert;
      } else body.position.y = large ? 0 : -0.014;
      pose(t, dt);
    },
  };
}

function understory(env, H, rand) {
  const fronds = batch(),
    wood = C(0x6e5530),
    olive = C(0x475b25),
    light = C(0x9caa53),
    shadow = C(0x2b4929);
  const local = new T.Group();
  for (let j = 0; j < 8; j++) {
    const a = j * 2.397,
      d = V(cos(a), 0, sin(a)),
      w = V(-sin(a), 0, cos(a)),
      size = 0.6 + rand() * 0.6;
    const pt = (u) =>
      d
        .clone()
        .multiplyScalar(0.84 * u * size)
        .add(V(0, (u * 1.75 - u * u * 1.32) * size, 0));
    const tint = shadow.clone().lerp(light, rand() * 0.58);
    const path = [];
    for (let k = 0; k < 6; k++) path.push([...pt(k / 5).toArray(), 0.012 * (1 - 0.16 * k)]);
    fronds.tube(path, olive, 4, 1);
    for (let k = 1; k <= 14; k++) {
      const u = k / 15;
      for (const s of sides) {
        const width = (0.052 + 0.067 * sin(PI * u)) * (1 - u * u) * size;
        const start = pt(u),
          tip = pt(u + 0.076).addScaledVector(w, s * width);
        tip.y -= 0.028 + rand() * 0.059;
        fronds.vane(
          start,
          tip,
          d.clone().multiplyScalar(0.031),
          tint.clone().lerp(light, u * 0.38),
        );
      }
    }
  }
  const shoots = batch();
  for (let i = 0; i < 4; i++) {
    const x = rand() * 0.28 - 0.14,
      z = rand() * 0.28 - 0.14,
      y = 0.51 + rand() * 0.7;
    shoots.tube(
      [
        [x, 0, z, 0.013],
        [x, y * 0.52, z, 0.01],
        [x + 0.062, y, z, 0.005],
      ],
      olive,
      6,
    );
    for (let q = 1; q < 6; q++) {
      const u = q / 6;
      const base = V(x + 0.062 * max(0, 2 * u - 1), y * u, z);
      for (let j = 0; j < 7; j++) {
        const a = (j * tau) / 7;
        const l = (1.3 - u) * 0.19;
        shoots.vane(
          base,
          base.clone().add(V(cos(a) * l, 0.06, sin(a) * l)),
          V(-sin(a) * 0.009, 0.002, cos(a) * 0.009),
          shadow.clone().lerp(light, 0.4 * u + 0.35),
        );
      }
    }
    shoots.tube(
      [
        [x + 0.062, y - 0.044, z, 0.015],
        [x + 0.062, y + 0.026, z, 0.012],
        [x + 0.062, y + 0.06, z, 0],
      ],
      wood,
      5,
      1,
    );
  }
  const m = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  for (const [type, source, count] of [
    ['Fern', fronds, 71],
    ['Horsetail', shoots, 42],
  ]) {
    const original = source.mesh(local, m);
    const collection = new T.InstancedMesh(original.geometry, m, count);
    collection.name = type;
    collection.userData.response = 'shrub';
    collection.receiveShadow = true;
    const dummy = new T.Object3D();
    let n = 0;
    for (let i = 0; i < 280 && n < count; i++) {
      const a = rand() * tau,
        r = 4.4 + rand() ** 1.55 * 34;
      const x = cos(a) * r,
        z = sin(a) * r,
        y = H(x, z);
      if (y < -0.94 || (abs(x) < 1.98 && z > 0) || (abs(x) < 5 && z < -3 && z > -10)) continue;
      const scale = (0.45 + rand() * 0.88) * min(1.75, r / 9);
      dummy.scale.setScalar(scale);
      dummy.position.set(x, y - 0.022, z);
      dummy.rotation.y = rand() * tau;
      dummy.updateMatrix();
      collection.setMatrixAt(n++, dummy.matrix);
    }
    collection.count = n;
    env.add(collection);
  }
}

// A sparse conifer canopy starts beyond the landing and grazing area.
// Each tree shares one branch mesh, including the irregular crown silhouette.
function forest(env, H, rand, safe) {
  const trunk = C(0x624a3d),
    base = C(0x112c25),
    tips = C(0x64814b);
  const tree = batch();
  tree.tube(
    [
      [0, -0.055, 0, 0.024],
      [0, 0.15, 0, 0.016],
      [0.005, 0.4, 0, 0.014],
      [0.007, 0.77, 0, 0.007],
      [0.011, 1, 0, 0.002],
    ],
    trunk,
    7,
    1,
  );
  for (let i = 0; i < 67; i++) {
    const a = i * 2.39996;
    const u = i / 67;
    const dir = V(cos(a), 0, sin(a)),
      side = V(-sin(a), 0, cos(a));
    const start = V(0.009 * u, 0.23 + u * 0.76, 0);
    const reach = (0.032 + 0.171 * (1 - u ** 1.65)) * (0.71 + rand() * 0.41);
    const tip = start
      .clone()
      .addScaledVector(dir, reach)
      .add(V(0, 0.05 + 0.055 * u - 0.112 * (1 - u) - 0.043 * rand(), 0));
    const color = base.clone().lerp(tips, 0.18 + rand() * 0.39 + 0.27 * u);
    tree.vane(start, tip, side.clone().multiplyScalar(reach * 0.29), color, 0.45);
    tree.vane(start, tip, V(0, reach * 0.28, 0), color, 0.39);
    for (const s of sides) {
      const sub = start.clone().lerp(tip, 0.31 + rand() * 0.15);
      const end = sub
        .clone()
        .addScaledVector(side, s * 0.36 * reach)
        .addScaledVector(dir, 0.28 * reach);
      end.y += reach * (rand() * 0.56 - 0.19);
      tree.vane(sub, end, V(0.012, reach * 0.15, 0.006), color);
    }
  }
  // Alpha-cut branchlets break up the silhouettes of the four sprays per bough.
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = 256;
  const brush = sheet.getContext('2d');
  let seed = 41;
  const noise = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
  function draw(x, y, dx, dy, w, tint) {
    brush.lineWidth = w;
    brush.strokeStyle = 'rgb(' + tint + ',' + tint + ',' + tint + ')';
    brush.beginPath();
    brush.moveTo(x, y);
    brush.lineTo(x + dx, y + dy);
    brush.stroke();
  }
  draw(0, 128, 256, 0, 16, 160);
  for (let j = 0; j < 64; j++) {
    const x = noise() * 221;
    const r = (0.37 + 0.63 * noise()) * (1 - Math.abs(x - 110) / 181);
    const dx = 22 + 37 * noise(),
      dy = (j % 2 ? 1 : -1) * r * 127;
    draw(x, 128, dx, dy, 6, 165);
    for (let k = 0; k < 27; k++) {
      const u = k / 27;
      draw(
        x + dx * u,
        128 + dy * u,
        noise() * 26,
        noise() * 34 - 16,
        1.5 + noise() * 3,
        147 + Math.floor(108 * noise()),
      );
    }
  }
  const needles = new T.CanvasTexture(sheet);
  const material = new T.MeshLambertMaterial({
    vertexColors: true,
    map: needles,
    alphaTest: 0.39,
    side: T.DoubleSide,
  });
  material.addEventListener('dispose', () => needles.dispose());
  const obj = tree.mesh(new T.Group(), material);
  const uv = obj.geometry.attributes.uv;
  // Five trunk rings of eight vertices take the opaque branch centre.
  for (let j = 0; j < 40; j++) uv.setXY(j, 0.47, 0.5);

  const trees = new T.InstancedMesh(obj.geometry, material, 138),
    dummy = new T.Object3D();
  trees.name = 'Jehol conifer woodland';
  trees.userData.response = 'pine';
  trees.castShadow = trees.receiveShadow = true;
  let n = 0;
  for (let i = 0; i < 360 && n < trees.count; i++) {
    const a = rand() * tau,
      r = 16 + rand() ** 1.41 * 109;
    const x = r * sin(a),
      z = r * cos(a),
      y = H(x, z);
    if (y < -0.52 || (z < -6 && abs(x) < 10) || (z > 0 && r < 22)) continue;
    const h = 5.1 + rand() * 10.5;
    dummy.position.set(x, y, z);
    dummy.rotation.set(0.037 * sin(a), a, 0.071 * cos(a * 2));
    dummy.scale.set(h * (0.61 + rand() * 0.46), h, h * (0.72 + rand() * 0.34));
    dummy.updateMatrix();
    trees.setMatrixAt(n++, dummy.matrix);
    safe.push({ x, z, r: h * 0.145, h: h * 1.05 });
  }
  trees.count = n;
  env.add(trees);
}

export function cretaceous(env, H, rand) {
  const skin = hideMaterial(rand),
    plain = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.64, side: T.DoubleSide });
  const safe = [];
  const step = [predator(env, H, rand, skin, plain, safe)];
  step.push(grazers(env, H, skin, safe), birds(env, H, plain));
  understory(env, H, rand);
  forest(env, H, rand, safe);
  function update(dt, t, day, state) {
    const light = nearbyLight(env);
    for (const animate of step) animate(t, dt, state, light);
  }
  function clearance(x, z) {
    let h = 0;
    for (const o of safe) {
      if (o.root?.userData.captured || o.root?.userData.capturing) continue;
      const dx = x - o.x,
        dz = z - o.z;
      if (o === safe[0]) {
        const a = o.root.rotation.y;
        if (abs(dx * cos(a) - dz * sin(a)) < 5.3 && abs(dx * sin(a) + dz * cos(a)) < 1.52)
          h = max(h, o.h);
      } else if (dx * dx + dz * dz < o.r * o.r) h = max(h, o.h);
    }
    return h;
  }
  update(0, 0);
  return { update, clearance };
}
