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

// One draw per loose object, including fasteners, cable loops and luminous
// lenses. The brushed finish stays in object coordinates during a lift.
function finish() {
  const m = new T.MeshStandardMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.vertexShader =
      'attribute vec3 finish; varying vec3 detail, grainPos;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n detail=finish; grainPos=position;',
      );
    s.fragmentShader =
      'varying vec3 detail, grainPos;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        vec3 pGrain=grainPos*vec3(93.,211.,117.);
        float grain=sin(pGrain.y+sin(pGrain.x*.12)+pGrain.z*.21)*cos(pGrain.x*.6+pGrain.z);
        float patina=grain*.075+sin(pGrain.z*.16+sin(pGrain.y*.31)+pGrain.x*.33)*.05;
        diffuseColor.rgb*=.96+patina;
        totalEmissiveRadiance+=diffuseColor.rgb*detail.z;
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor=clamp(detail.x+patina,.12,.98);',
        )
        .replace(
          '#include <metalnessmap_fragment>',
          '#include <metalnessmap_fragment>\nmetalnessFactor=detail.y;',
        );
  };
  return m;
}

const alloy = [0.32, 0.76, 0],
  glaze = [0.21, 0.08, 0],
  matte = [0.73, 0.07, 0],
  lit = [0.19, 0.15, 2.5];
const dark = 0x23333e,
  silver = 0xc3d4da,
  brass = 0xd7a05e,
  wood = 0x914832,
  light = 0xa8fbff;
function shape(label, accent, mineral) {
  const xyz = [],
    rgb = [],
    normals = [],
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
    part(new T.CylinderGeometry(r, r, h, 16), c, x, y, z, f, ...a);
  const band = (c, y, r, thick, f = alloy) =>
    part(new T.TorusGeometry(r, thick, 6, 24), c, 0, y, 0, f, PI / 2);
  const oval = (c, x, y, z, w, h, d, f, ...a) =>
    part(new T.SphereGeometry(1, 12, 8).scale(w, h, d), c, x, y, z, f, ...a);
  function rod(c, a, b, r, f = alloy) {
    const from = new T.Vector3(...a),
      to = new T.Vector3(...b),
      dir = to.clone().sub(from);
    const g = new T.CylinderGeometry(r, r * 1.12, dir.length(), 8);
    g.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize()),
    );
    part(g, c, ...from.lerp(to, 0.5).toArray(), f);
  }
  if (label === 'Survey probe' || label === 'Solar sensor') {
    for (let i = 0; i < 3; i++) {
      const a = (tau * i) / 3 + 0.62,
        x = 0.44 * sin(a),
        z = 0.44 * cos(a);
      cyl(dark, x, 0.024, z, 0.085, 0.048);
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
    cyl(silver, 0, 0.99, 0, 0.045, 0.35, alloy);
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
          24,
        ),
        silver,
        0,
        1.13,
        0,
        alloy,
        0.52,
      );
      rod(dark, [0, 1.15, 0], [0, 1.5, 0.195], 0.024);
      oval(light, 0, 1.5, 0.195, 0.052, 0.052, 0.052, lit);
      for (const side of [-1, 1]) {
        box(silver, 0.43 * side, 0.857, 0, 0.55, 0.036, 0.46, alloy);
        for (let i = 0; i < 3; i++)
          for (let j = -1; j <= 1; j++)
            box(0x243e7b, (0.257 + i * 0.171) * side, 0.885, j * 0.14, 0.158, 0.022, 0.131, glaze);
      }
    } else {
      part(new RoundedBoxGeometry(0.46, 0.33, 0.34, 1, 0.054), silver, 0, 1.16, 0, alloy);
      for (const [r, z, c, f] of [
        [0.13, 0.18, dark, matte],
        [0.103, 0.21, brass, alloy],
        [0.078, 0.236, 0x3085c3, glaze],
        [0.035, 0.25, light, lit],
      ])
        cyl(c, 0.045, 1.16, z, r, 0.042, f, PI / 2);
      for (let i = 0; i < 4; i++) box(dark, -0.135, 1.1 + i * 0.04, 0.171, 0.071, 0.017, 0.014);
      rod(dark, [-0.16, 1.32, 0], [-0.16, 1.57, 0], 0.011);
      oval(0xff7c43, -0.16, 1.57, 0, 0.028, 0.035, 0.028, lit);
    }
  } else if (label === 'Supply case') {
    part(new RoundedBoxGeometry(1.02, 0.61, 0.7, 1, 0.065), accent, 0, 0.313, 0);
    box(dark, 0, 0.435, 0, 1.023, 0.046, 0.71);
    for (const d of [-1, 1]) {
      box(dark, d * 0.368, 0.316, 0, 0.093, 0.632, 0.726);
      box(silver, d * 0.368, 0.34, 0.376, 0.12, 0.145, 0.044, alloy);
      box(brass, d * 0.368, 0.351, 0.401, 0.076, 0.055, 0.013, alloy);
      box(dark, d * 0.129, 0.67, 0, 0.045, 0.1, 0.08);
      for (let j = 0; j < 5; j++) box(dark, d * 0.51, 0.247, (j - 2) * 0.078, 0.012, 0.244, 0.036);
    }
    box(silver, 0, 0.708, 0, 0.29, 0.043, 0.068, alloy);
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
    cyl(dark, 0, 0.452, 0, 0.226, 0.855, alloy);
    cyl(silver, 0, 0.448, 0, 0.232, 0.625, alloy);
    for (const y of [0.081, 0.823]) cyl(accent, 0, y, 0, 0.254, 0.105);
    for (const y of [0.026, 0.148, 0.754, 0.88]) band(dark, y, 0.232, 0.023);
    for (const k of [-1, 1]) box(dark, k * 0.13, 0.948, 0, 0.041, 0.145, 0.061, alloy);
    box(silver, 0, 1.014, 0, 0.302, 0.035, 0.061, alloy);
    box(dark, 0, 0.476, 0.236, 0.11, 0.45, 0.019);
    for (let i = 0; i < 6; i++)
      box(
        i < 4 ? light : silver,
        0,
        0.325 + i * 0.058,
        0.248,
        0.052,
        0.031,
        0.007,
        i < 4 ? lit : alloy,
      );
  } else if (label === 'Crystal cluster' || label === 'Amber') {
    const amber = label === 'Amber',
      c = amber ? 0xf3a12f : mineral;
    part(new T.DodecahedronGeometry(0.38).scale(1.23, 0.53, 1), 0x504745, 0, 0.115, 0);
    for (let i = 0; i < 7; i++) {
      const a = (tau * i) / 6,
        r = i === 6 ? 0 : 0.25;
      const w = i === 6 ? 0.185 : 0.103,
        h = (i === 6 ? 1.04 : 0.52 + 0.16 * sin(4 * i)) * (amber ? 0.59 : 1);
      const g = new T.CylinderGeometry(w * 0.86, w, h, 6, 1, true).toNonIndexed();
      const apex = new T.ConeGeometry(w * 0.86, w * 1.6, 6)
        .toNonIndexed()
        .translate(0, h / 2 + w * 0.8, 0);
      const s = i === 6 ? 0 : 0.42,
        tilt = new T.Quaternion().setFromEuler(new T.Euler(s, a, 0, 'YXZ'));
      const k = r + sin(s) * h * 0.5;
      for (const piece of [g, apex]) {
        piece.computeVertexNormals();
        piece.applyQuaternion(tilt);
        part(
          piece,
          piece === apex ? new T.Color(c).lerp(new T.Color(0xfff6cd), 0.38) : c,
          k * sin(a),
          0.13 + cos(s) * h * 0.46,
          k * cos(a),
          [0.22, 0.14, 0.19],
        );
      }
    }
  } else if (label === 'Glazed jar') {
    const jade = 0x618f87;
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
        24,
      ),
      jade,
      0,
      0,
      0,
      glaze,
    );
    for (const [y, r] of [
      [0.08, 0.232],
      [0.39, 0.32],
      [0.49, 0.318],
      [0.54, 0.31],
      [0.75, 0.185],
    ])
      band(0xf9eac6, y, r, 0.012, glaze);
    cyl(0x294039, 0, 0.648, 0, 0.154, 0.018);
    for (let i = 0; i < 16; i++) {
      const a = (tau * i) / 16;
      oval(0x164442, 0.32 * sin(a), 0.442, 0.32 * cos(a), 0.041, 0.03, 0.009, glaze, 0, a, 0.5);
    }
  } else if (label === 'Timber chest') {
    box(wood, 0, 0.306, 0, 1, 0.601, 0.65);
    for (let i = 1; i < 5; i++) box(0x543027, 0, i * 0.126, 0, 1.01, 0.012, 0.654);
    for (const side of [-1, 1]) {
      box(dark, 0.368 * side, 0.307, 0, 0.084, 0.614, 0.677, alloy);
      for (let i = 0; i < 4; i++)
        cyl(brass, 0.368 * side, 0.09 + i * 0.145, 0.34, 0.016, 0.014, alloy, PI / 2);
    }
    box(brass, 0, 0.445, 0.345, 0.13, 0.184, 0.032, alloy);
    box(wood, 0, 0.44, 0.363, 0.021, 0.05, 0.011);
  } else if (label === 'Market basket') {
    part(new T.CylinderGeometry(0.356, 0.217, 0.404, 20), 0xbd8551, 0, 0.205, 0);
    for (let i = 0; i < 10; i++)
      band(i % 2 ? 0xc48a4b : 0xe4b96e, 0.029 + i * 0.042, 0.23 + i * 0.014, 0.019, matte);
    for (let i = 0; i < 8; i++) {
      const a = (tau * i) / 8;
      rod(
        0x8d633e,
        [0.216 * sin(a), 0.02, 0.216 * cos(a)],
        [0.369 * sin(a), 0.43, 0.369 * cos(a)],
        0.018,
        matte,
      );
    }
    for (let i = 0; i < 10; i++) {
      const u = i * 2.4,
        r = 0.088 * Math.sqrt(i);
      oval(
        i % 3 === 0 ? 0xd54b2f : 0xf79430,
        r * sin(u),
        0.503 - r * 0.27,
        r * cos(u),
        0.086,
        0.085,
        0.086,
      );
    }
    part(new T.TorusGeometry(0.353, 0.023, 6, 16, PI), 0xdbae74, 0, 0.401, 0);
  } else if (label === 'Egg clutch') {
    for (let i = 0; i < 24; i++) {
      const a = (i * tau) / 24;
      rod(
        i % 2 ? 0x935942 : 0xad854e,
        [0.41 * sin(a), 0.02, 0.41 * cos(a)],
        [0.49 * sin(a + 0.88), 0.18 + 0.04 * cos(a * 5), 0.49 * cos(a + 0.88)],
        0.045,
        matte,
      );
    }
    for (let i = 0; i < 5; i++) {
      const a = (tau * i) / 5;
      oval(
        i % 2 ? 0x8ebcab : 0xe7cd9f,
        0.218 * sin(a),
        0.187,
        0.218 * cos(a),
        0.125,
        0.199,
        0.127,
        matte,
        0.36,
        a,
      );
    }
  } else if (label === 'Conifer cone') {
    oval(0x493522, 0, 0.266, 0, 0.199, 0.269, 0.216);
    for (let j = 0; j < 6; j++) {
      const y = 0.078 + j * 0.086,
        r = 0.12 + 0.073 * sin(j * 0.68);
      for (let i = 0; i < 7; i++) {
        const a = j * 0.54 + (tau * i) / 7;
        part(
          new T.IcosahedronGeometry(1).scale(0.104, 0.059, 0.132),
          j % 2 ? 0xa4623e : 0xbe8650,
          r * sin(a),
          y,
          r * cos(a),
          matte,
          -0.48,
          a,
        );
      }
    }
  } else if (label === 'Signal buoy') {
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
    band(0xff5923, 0.035, 0.425, 0.127, matte);
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 2;
      part(new T.TorusGeometry(0.425, 0.134, 10, 4, 0.41), 0xf7f8dd, 0, 0.035, 0, matte, PI / 2, a);
    }
  } else {
    rod(0x986c48, [-0.8, 0.014, -0.16], [0.78, 0.12, 0.142], 0.119, matte);
    rod(0x9b7349, [0.12, 0.069, 0], [0.414, 0.26, -0.261], 0.065, matte);
    rod(0xcc9763, [-0.57, 0.108, -0.071], [-0.279, 0.126, 0.23], 0.051, matte);
    for (let i = 0; i < 5; i++)
      rod(
        0x5c4130,
        [-0.75, 0.08 + i * 0.009, -0.13 + i * 0.032],
        [0.676, 0.172 + i * 0.009, 0.113 + i * 0.032],
        0.009,
        matte,
      );
  }
  const geometry = new T.BufferGeometry();
  for (const [key, array] of Object.entries({
    position: xyz,
    normal: normals,
    color: rgb,
    finish: surface,
  })) {
    geometry.setAttribute(key, new T.Float32BufferAttribute(array, 3));
  }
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
