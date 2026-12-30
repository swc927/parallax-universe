import { suitKit } from './person.js';
import * as T from 'three';
import { catalog } from './catalog.js';

const { sin, cos, atan2, hypot, max, min, abs, PI } = Math;
const { clamp, smoothstep } = T.MathUtils;
const parked = new T.Matrix4().makeTranslation(0, -10000, 0);

// Walkers share draw calls with the rest of the expedition or the waterfront.
// A tractor lift needs exactly one articulated pose, including the material and
// colour of every instanced part, without lifting the whole crowd.
export function walkerRoot(label, scale) {
  const root = new T.Group();
  root.name = label;
  root.userData.collectible = { label, person: true, radius: 0.73 * scale, offset: 0.91 * scale };
  const pieces = new Map();
  root.bindPart = (mesh, index) => {
    if (!pieces.has(mesh)) pieces.set(mesh, []);
    pieces.get(mesh).push(index);
  };
  let visible = true;
  const held = new Map();
  Object.defineProperty(root, 'visible', {
    get: () => visible,
    set(value) {
      if (visible === value) return;
      visible = value;
      // A cancelled sweep can be followed by another before the next
      // animation step. Restore the last pose immediately in that case.
      for (const [mesh, ids] of pieces) {
        const matrices = mesh.instanceMatrix.array;
        const saved = held.get(mesh) ?? new Float32Array(ids.length * 16);
        ids.forEach((i, j) => {
          if (visible) matrices.set(saved.subarray(16 * j, 16 * j + 16), 16 * i);
          else {
            saved.set(matrices.subarray(16 * i, 16 * i + 16), 16 * j);
            mesh.setMatrixAt(i, parked);
          }
          mesh.instanceMatrix.addUpdateRange(16 * i, 16);
        });
        if (!visible) held.set(mesh, saved);
        mesh.instanceMatrix.needsUpdate = true;
      }
      if (visible) held.clear();
    },
  });
  root.clone = () => {
    const pose = new T.Group();
    const part = new T.Matrix4(),
      color = new T.Color();
    root.updateMatrix();
    const local = root.matrix.clone().invert();
    for (const [mesh, ids] of pieces) {
      const copy = new T.InstancedMesh(mesh.geometry, mesh.material, ids.length);
      copy.castShadow = mesh.castShadow;
      copy.receiveShadow = mesh.receiveShadow;
      ids.forEach((index, i) => {
        mesh.getMatrixAt(index, part);
        copy.setMatrixAt(i, part.premultiply(local));
        mesh.getColorAt(index, color);
        copy.setColorAt(i, color);
      });
      pose.add(copy);
    }
    return pose;
  };
  return root;
}

// World-space body parts are grouped by finish. Pose all the skeletons first
// and upload just one matrix attribute per batch, including the shadow pass.
const sharedKit = new Map();
function uniforms(group, suited, solo = false) {
  let kit = solo && sharedKit.get(suited);
  if (!kit) {
    kit = suitKit(suited);
    if (solo) sharedKit.set(suited, kit);
  }
  kit.users++;
  const { rows } = kit;
  function free() {
    if (--kit.users > 0) return;
    for (const resource of new Set(Object.values(rows).flat())) resource.dispose();
    sharedKit.delete(suited);
  }
  const batches = new Map();
  const temp = new T.Object3D();
  function part(root, parent, shape, color, x, y, z, w, h, d, roll = 0, pitch = 0, yaw = 0) {
    temp.position.set(x, y, z);
    temp.scale.set(w, h, d);
    temp.rotation.set(pitch, yaw, roll);
    temp.updateMatrix();
    if (!batches.has(shape)) batches.set(shape, []);
    batches.get(shape).push({ root, parent, color, matrix: temp.matrix.clone() });
  }
  function prepare() {
    const pose = new T.Matrix4();
    const draws = [];
    for (const [shape, pieces] of batches) {
      const mesh = new T.InstancedMesh(...rows[shape], pieces.length);
      mesh.name = 'Crew · ' + shape;
      mesh.castShadow = mesh.receiveShadow = shape !== 'led';
      // A full expedition spans the patch. Individual returned people can
      // be culled separately with a conservative bound for every pose.
      mesh.frustumCulled = solo;
      if (solo) mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 0.96, 0), 1.4);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      group.add(mesh);
      pieces.forEach(({ root, color }, i) => {
        if (!solo) root.bindPart(mesh, i);
        mesh.setColorAt(i, new T.Color(color));
      });
      draws.push({ mesh, pieces });
    }
    const inverse = new T.Matrix4();
    return () => {
      if (solo) inverse.copy(group.matrixWorld).invert();
      for (const { mesh, pieces } of draws) {
        for (let i = 0; i < pieces.length; i++) {
          const { root, parent, matrix } = pieces[i];
          if (root.visible) {
            pose.multiplyMatrices(parent.matrixWorld, matrix);
            if (solo) pose.premultiply(inverse);
            mesh.setMatrixAt(i, pose);
          }
        }
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.needsUpdate = true;
      }
    };
  }
  return { part, prepare, free };
}

const personScale = (i, world) => 0.975 + 0.072 * sin((i * 2.39996 + world * 0.83) * 2.57);
function body(root, suited, make, i, world, period = false, fabric = 0, era) {
  const part = make.bind(null, root);
  const joint = (parent, x = 0, y = 0, z = 0) => {
    const j = new T.Object3D();
    j.position.set(x, y, z);
    parent.add(j);
    return j;
  };
  const ink = 0x1c2736;
  const trim = [0xf08b32, 0x43b9c7, 0xdd5140, 0x5488d7, 0xf2c637][(i + world) % 5];
  const jacket =
    fabric ||
    (period
      ? [0x635448, 0x92827b, 0x815343, 0x304d58, 0x58665d, 0x8a6139, 0xb49372][i % 7]
      : suited
        ? [0xe6e4d7, 0xbacbda, 0xdddcdc, 0x97a9b8][i % 4]
        : [0xd55036, 0x43755e, 0x35718b, 0xe0c380, 0xc1c8de, 0x335980][i % 6]);
  const skin = fabric
    ? [0xcb9872, 0xc08b63, 0xac7956, 0xcd9f7c][i % 4]
    : [0xb07758, 0xcf9a75, 0xe0ae87, 0x965e42, 0x84583e][i % 5];
  const hair = period || fabric ? 0x251d20 : [0x251d20, 0x503629, 0x292328, 0x816143][i % 4];
  const trouser = suited ? jacket : [ink, 0x615b53, 0x3b4958][i % 3];
  const boot = suited ? 0x343842 : 0x392a23;
  const torso = joint(root),
    neck = joint(torso, 0, 0.605, 0);
  const eyes = joint(neck, 0, 0.167, 0.12);
  const arms = [],
    legs = [];
  part(torso, 'ball', period ? jacket : trouser, 0, 0, 0, 0.393, 0.279, 0.306);
  part(torso, 'tube', jacket, 0, 0.289, 0, suited ? 0.447 : 0.393, 0.561, 0.308);
  part(torso, 'ball', jacket, 0, 0.471, 0, 0.506, 0.272, 0.316);
  if (!period) {
    part(torso, 'tube', ink, 0, 0.079, 0, 0.428, 0.082, 0.322);
    part(torso, 'box', 0x929ba0, 0, 0.079, 0.16, 0.083, 0.059, 0.018);
    part(torso, 'box', ink, 0, 0.079, 0.174, 0.052, 0.028, 0.009);
    part(torso, 'tube', jacket, 0, 0.135, 0, suited ? 0.446 : 0.401, 0.037, 0.321);
    for (const s of [-1, 1]) {
      part(torso, 'box', 0x57616b, s * 0.126, 0.081, 0.137, 0.053, 0.074, 0.036);
      part(torso, 'box', ink, s * 0.126, 0.081, 0.153, 0.022, 0.041, 0.009);
    }
  }
  part(
    torso,
    suited ? 'tube' : 'ball',
    suited ? ink : skin,
    0,
    0.621,
    0,
    suited ? 0.355 : 0.128,
    suited ? 0.15 : 0.235,
    suited ? 0.33 : 0.132,
  );
  if (suited) {
    // Pressure ring, dark gasket, mirror-coated bowl and external sun hood.
    part(torso, 'tube', jacket, 0, 0.619, 0, 0.414, 0.05, 0.379);
    part(torso, 'tube', trim, 0, 0.588, 0, 0.406, 0.018, 0.38);
    part(torso, 'tube', 0x6b8193, 0, 0.654, 0, 0.4, 0.022, 0.376);
    part(neck, 'ball', jacket, 0, 0.205, 0, 0.432, 0.469, 0.425);
    part(neck, 'ball', ink, 0, 0.202, 0.082, 0.415, 0.385, 0.358);
    part(neck, 'visor', i % 2 ? 0x659acd : 0xe49a36, 0, 0.201, 0.124, 0.392, 0.345, 0.362);
    part(neck, 'ball', ink, 0, 0.362, 0.109, 0.362, 0.096, 0.206);
    part(neck, 'box', ink, 0, 0.409, 0.054, 0.135, 0.056, 0.144);
    part(neck, 'box', jacket, 0, 0.424, 0.073, 0.123, 0.046, 0.127);
    part(neck, 'led', 0xccffff, 0, 0.41, 0.14, 0.092, 0.017, 0.018);
    part(neck, 'box', ink, 0, 0.031, 0.172, 0.225, 0.049, 0.059);
    for (let j = 0; j < 7; j++)
      part(neck, 'box', 0x798796, (j - 3) * 0.025, 0.032, 0.2, 0.012, 0.029, 0.005);
    // Rear helmet navigation strip recessed in a dark gasket.
    part(neck, 'box', ink, 0, 0.201, -0.19, 0.171, 0.09, 0.063);
    part(neck, 'box', 0x6c7e8d, 0, 0.201, -0.221, 0.15, 0.062, 0.009);
    part(neck, 'box', ink, 0, 0.201, -0.226, 0.123, 0.04, 0.009);
    part(neck, 'led', 0x73e6ed, 0, 0.201, -0.232, 0.087, 0.014, 0.004);
    part(torso, 'box', ink, 0, 0.364, 0.146, 0.264, 0.229, 0.099);
    part(torso, 'box', jacket, 0, 0.368, 0.195, 0.233, 0.195, 0.025);
    part(torso, 'box', ink, 0, 0.397, 0.211, 0.159, 0.073, 0.02);
    for (let j = 0; j < 8; j++) {
      const h = 0.014 + 0.019 * (0.5 + 0.5 * sin((i + j) * 0.56));
      part(
        torso,
        'led',
        j < 6 ? 0x8ffdf8 : 0xffcb6d,
        (j - 3.5) * 0.017,
        0.378 + h * 0.5,
        0.222,
        0.01,
        h,
        0.008,
      );
    }
    for (const s of [-1, 1]) {
      part(torso, 'box', 0x647382, s * 0.097, 0.391, 0.207, 0.015, 0.108, 0.016);
      part(torso, 'box', 0xcfd6d8, s * 0.097, 0.398, 0.217, 0.014, 0.033, 0.015);
      part(torso, 'box', ink, s * 0.17, 0.391, 0.098, 0.055, 0.308, 0.057, s * 0.16);
      part(torso, 'box', trim, s * 0.17, 0.393, 0.133, 0.039, 0.201, 0.012, s * 0.16);
      // Flexible corrugated gas return from the chest pack to the hip.
      for (let k = 0; k <= 8; k++) {
        const u = k / 8;
        part(
          torso,
          'ball',
          k === 0 || k === 8 ? 0x8c989f : ink,
          s * (0.094 + 0.138 * u),
          0.257 - 0.096 * u - 0.052 * sin(PI * u),
          0.183 + 0.036 * sin(PI * u) - 0.076 * u,
          0.046,
          0.044,
          0.046,
        );
      }
      part(torso, 'box', ink, s * 0.202, 0.102, 0.064, 0.084, 0.132, 0.108);
      part(torso, 'box', jacket, s * 0.212, 0.105, 0.063, 0.081, 0.102, 0.118);
      part(torso, 'box', trim, s * 0.243, 0.101, 0.07, 0.022, 0.034, 0.058);
    }
    for (let k = 0; k < 3; k++)
      part(torso, 'box', k ? ink : trim, k * 0.063 - 0.063, 0.31, 0.211, 0.036, 0.034, 0.024);
    part(torso, 'box', ink, 0, 0.34, -0.228, 0.389, 0.647, 0.236);
    part(torso, 'box', jacket, 0, 0.34, -0.254, 0.357, 0.612, 0.233);
    part(torso, 'box', trim, 0, 0.463, -0.375, 0.337, 0.085, 0.02);
    // Recessed pack handle, angled cooling fins and ID bars.
    part(torso, 'box', ink, 0, 0.559, -0.372, 0.184, 0.047, 0.009);
    part(torso, 'box', 0x939da2, 0, 0.575, -0.382, 0.172, 0.017, 0.017);
    for (let k = 0; k < 5; k++)
      part(torso, 'box', ink, (k - 2) * 0.024, 0.462, -0.389, 0.013, 0.058, 0.01, 0.31);
    for (let k = 0; k < 4; k++)
      part(torso, 'box', ink, 0, 0.314 - k * 0.039, -0.374, 0.238, 0.022, 0.021);
    for (const s of [-1, 1]) {
      part(torso, 'box', 0x566071, s * 0.151, 0.337, -0.369, 0.029, 0.522, 0.033);
      part(torso, 'led', 0x79eaff, s * 0.149, 0.504, -0.391, 0.014, 0.105, 0.016);
      part(torso, 'box', ink, s * 0.102, 0.104, -0.374, 0.046, 0.067, 0.032);
      part(torso, 'box', 0x97a7b2, s * 0.102, 0.103, -0.393, 0.026, 0.023, 0.014);
      part(torso, 'box', 0x97a7b2, s * 0.196, 0.341, -0.255, 0.028, 0.424, 0.05);
      part(torso, 'box', ink, s * 0.208, 0.338, -0.253, 0.027, 0.14, 0.079);
      part(torso, 'box', trim, s * 0.224, 0.339, -0.253, 0.013, 0.047, 0.061);
    }
    part(torso, 'tube', ink, 0.104, 0.721, -0.244, 0.021, 0.25, 0.021);
    part(torso, 'led', trim, 0.104, 0.853, -0.244, 0.028, 0.034, 0.028);
  } else {
    // Skull, jaw and hairline are separate from the eyelids. Facial tones
    // stay coherent across a moving head and the skin exposed at each cuff.
    const cap = !period && !fabric && i % 3 === 0;
    const longHair = i % 3 === 1 || i % 4 === 3;
    part(neck, 'face', skin, 0, 0, 0, 1, 1, 1);
    part(neck, 'ball', skin, 0, 0.139, 0.123, 0.029, 0.065, 0.041);
    part(neck, 'ball', skin, 0, 0.127, 0.138, 0.035, 0.027, 0.026);
    part(neck, 'ball', 0x904639, 0, 0.086, 0.122, 0.061, 0.013, 0.012);
    part(neck, 'ball', 0x562a25, 0, 0.086, 0.125, 0.056, 0.004, 0.008);
    part(neck, 'ball', hair, 0, 0.249, -0.018, 0.232, 0.175, 0.266);
    part(neck, 'ball', hair, 0, 0.194, -0.058, 0.216, 0.234, 0.178);
    for (const s of [-1, 1]) {
      part(neck, 'ball', hair, s * 0.088, 0.23, 0.042, 0.046, 0.099, 0.081, s * 0.24);
      part(neck, 'ball', hair, s * 0.09, 0.168, -0.052, 0.046, 0.119, 0.083, s * 0.09);
      part(neck, 'ball', skin, s * 0.104, 0.143, 0.017, 0.038, 0.061, 0.039);
      part(neck, 'ball', 0x945341, s * 0.112, 0.145, 0.032, 0.016, 0.028, 0.021);
      part(eyes, 'ball', 0xe2c9af, s * 0.041, -0.003, -0.002, 0.036, 0.013, 0.014, 0, 0, s * 0.39);
      part(eyes, 'ball', 0x2a211e, s * 0.041, -0.003, 0.005, 0.014, 0.014, 0.008);
      part(eyes, 'ball', 0xffffe7, s * 0.041 + 0.002, -0.001, 0.009, 0.003, 0.003, 0.002);
      part(neck, 'ball', hair, s * 0.042, 0.182, 0.12, 0.043, 0.009, 0.014, -s * 0.105);
    }
    if (period) {
      const edge = era === 'qing' ? 0xb86b47 : 0xddc48c;
      const silk = era === 'ming' ? 0x942e2c : 0x554134;
      part(neck, 'ball', hair, 0, 0.369, -0.04, 0.126, 0.129, 0.125);
      part(neck, 'tube', silk, 0, 0.338, -0.04, 0.138, 0.022, 0.14);
      if (i % 3 === 1) {
        part(neck, 'ball', 0xc99755, 0, 0.33, 0, 0.58, 0.085, 0.58);
        part(neck, 'ball', 0xa76a30, 0, 0.377, 0, 0.35, 0.086, 0.35);
      }
      part(torso, 'tube', jacket, 0, 0.067, 0, 0.506, 0.28, 0.378);
      part(torso, 'tube', edge, 0, -0.061, 0, 0.464, 0.021, 0.353);
      part(torso, 'tube', silk, 0, 0.2, 0, 0.465, 0.09, 0.36);
      part(torso, 'tube', edge, 0, 0.195, 0, 0.475, 0.018, 0.362);
      part(torso, 'box', edge, 0.023, 0.4, 0.147, 0.048, 0.412, 0.027, 0.58);
      part(torso, 'box', silk, 0.049, 0.4, 0.152, 0.023, 0.415, 0.028, 0.58);
      part(torso, 'box', edge, 0.069, 0.503, 0.144, 0.045, 0.202, 0.026, -0.59);
      part(torso, 'box', edge, 0.129, 0.082, 0.156, 0.025, 0.231, 0.018, 0.07);
    } else {
      if (cap) {
        part(neck, 'ball', trim, 0, 0.267, 0, 0.268, 0.162, 0.286);
        part(neck, 'ball', trim, 0, 0.226, 0.149, 0.234, 0.024, 0.174);
        part(neck, 'box', ink, 0, 0.272, 0.134, 0.074, 0.044, 0.012);
        part(neck, 'box', 0xe8debf, 0, 0.273, 0.141, 0.054, 0.012, 0.009);
      } else if (longHair) {
        part(neck, 'ball', hair, 0, 0.252, -0.143, 0.149, 0.151, 0.145);
        part(neck, 'ball', hair, 0, 0.119, -0.131, 0.094, 0.278, 0.085);
      }
      part(torso, 'tube', ink, 0, 0.58, 0, 0.259, 0.088, 0.239);
      part(torso, 'tube', jacket, 0, 0.571, 0, 0.271, 0.066, 0.245);
      part(torso, 'box', 0x334552, 0, 0.31, -0.19, 0.292, 0.437, 0.185);
      part(torso, 'box', trim, 0, 0.247, -0.27, 0.258, 0.222, 0.091);
      part(torso, 'box', ink, 0, 0.338, -0.314, 0.252, 0.022, 0.012);
      part(torso, 'box', 0xcbc8c0, 0.058, 0.323, -0.32, 0.019, 0.027, 0.009);
      part(torso, 'box', ink, 0, 0.329, 0.157, 0.015, 0.476, 0.011);
      part(torso, 'box', 0xd4cfb7, 0, 0.51, 0.167, 0.02, 0.037, 0.01);
    }
  }
  for (const side of [-1, 1]) {
    if (suited) {
      part(neck, 'ball', ink, side * 0.205, 0.201, 0, 0.088, 0.193, 0.181);
      part(neck, 'ball', trim, side * 0.237, 0.201, 0, 0.052, 0.134, 0.12);
      part(neck, 'led', 0xd2f5ff, side * 0.203, 0.254, 0.113, 0.043, 0.038, 0.039);
      part(torso, 'tube', 0x8b9caa, side * 0.194, 0.32, -0.243, 0.083, 0.438, 0.092);
      part(neck, 'ball', 0x566271, side * 0.256, 0.201, 0, 0.034, 0.105, 0.098);
      part(neck, 'ball', ink, side * 0.268, 0.201, 0, 0.022, 0.068, 0.063);
      part(neck, 'led', trim, side * 0.28, 0.201, 0.002, 0.007, 0.024, 0.026);
      part(torso, 'tube', ink, side * 0.194, 0.31, -0.243, 0.091, 0.091, 0.098);
    } else if (!period) {
      part(torso, 'box', 0x334552, side * 0.141, 0.42, 0.12, 0.048, 0.346, 0.05, side * 0.127);
      part(torso, 'box', ink, side * 0.137, 0.361, 0.144, 0.061, 0.058, 0.029);
      part(torso, 'box', 0x97a1a5, side * 0.137, 0.357, 0.159, 0.044, 0.018, 0.013);
      part(torso, 'box', ink, side * 0.082, 0.214, 0.144, 0.016, 0.106, 0.022, -side * 0.22);
    }
    const arm = joint(torso, side * (suited ? 0.252 : 0.224), 0.499);
    const elbow = joint(arm, 0, -0.296);
    arms.push({ side, arm, elbow });
    const w = suited || period ? 0.183 : 0.14;
    part(arm, 'ball', jacket, 0, -0.021, 0, w, w, w);
    part(arm, 'tube', jacket, 0, -0.136, 0, w * 0.96, 0.248, w * 0.96);
    part(arm, 'tube', period ? 0xc5b99b : trim, 0, -0.114, 0, w, 0.043, w);
    if (suited) {
      part(arm, 'box', ink, side * 0.087, -0.121, 0, 0.02, 0.105, 0.097);
      part(arm, 'box', trim, side * 0.098, -0.12, 0, 0.01, 0.079, 0.084);
      part(arm, 'box', 0xe1e2df, side * 0.106, -0.12, 0, 0.009, 0.029, 0.065);
      for (let k = 0; k < 3; k++)
        part(elbow, 'tube', 0x445165, 0, -0.055 - 0.019 * k, 0, 0.162, 0.012, 0.162);
      part(elbow, 'box', ink, -side * 0.028, -0.169, 0.077, 0.093, 0.113, 0.043);
      part(elbow, 'led', 0xc3ffff, -side * 0.028, -0.17, 0.102, 0.061, 0.067, 0.01);
    }
    part(arm, 'ball', suited ? ink : jacket, 0, -0.289, 0, w * 0.86, w * 0.86, w * 0.86);
    part(elbow, 'tube', jacket, 0, -0.139, 0, w * 0.86, 0.226, w * 0.86);
    part(elbow, 'tube', ink, 0, -0.239, 0, w * 0.88, 0.048, w * 0.88);
    part(
      elbow,
      'ball',
      suited ? jacket : skin,
      0,
      -0.304,
      0.013,
      suited ? 0.102 : 0.069,
      0.135,
      suited ? 0.125 : 0.098,
    );
    for (let f = 0; f < 4; f++)
      part(
        elbow,
        'ball',
        suited ? 0x324052 : skin,
        -side * 0.017,
        -0.371 + 0.004 * f,
        0.049 - 0.024 * f,
        suited ? 0.06 : 0.033,
        0.077,
        0.026,
      );
    part(
      elbow,
      'ball',
      suited ? ink : skin,
      -side * 0.033,
      -0.312,
      0.047,
      0.047,
      0.083,
      0.041,
      -side * 0.23,
    );
    const thigh = joint(root, side * 0.108),
      shin = joint(thigh, 0, -0.406),
      foot = joint(shin, 0, -0.406);
    legs.push({ side, thigh, shin, foot });
    const width = suited ? 0.205 : 0.172;
    part(thigh, 'tube', trouser, 0, -0.196, 0, width, 0.39, width);
    part(thigh, 'ball', trouser, 0, -0.403, 0, width * 0.91, 0.177, width);
    part(shin, 'tube', trouser, 0, -0.179, 0, width * 0.86, 0.33, width * 0.92);
    if (suited) {
      part(thigh, 'ball', boot, 0, -0.403, 0.069, 0.146, 0.173, 0.102);
      part(shin, 'tube', trim, 0, -0.195, 0, 0.189, 0.046, 0.199);
    }
    if (period) {
      // The split lower robe follows each thigh to avoid piercing the
      // fabric with a bent knee, including the high step in low gravity.
      part(thigh, 'tube', jacket, 0, -0.152, 0, 0.263, 0.364, 0.344);
      part(thigh, 'tube', 0xddc48c, 0, -0.303, 0, 0.246, 0.024, 0.329);
    } else {
      part(thigh, 'box', ink, side * width * 0.44, -0.19, 0, 0.047, 0.163, 0.134);
      part(
        thigh,
        'box',
        suited ? jacket : trouser,
        side * width * 0.53,
        -0.188,
        0,
        0.037,
        0.141,
        0.114,
      );
      part(thigh, 'box', trim, side * width * 0.6, -0.149, 0, 0.018, 0.022, 0.094);
    }
    part(shin, 'tube', boot, 0, -0.322, 0, width * 0.89, 0.16, width * 0.96);
    part(foot, 'ball', boot, 0, -0.029, 0.044, width * 0.9, 0.121, 0.268);
    part(foot, 'box', ink, 0, -0.068, 0.046, width * 0.89, 0.034, 0.274);
    part(foot, 'box', boot, 0, -0.031, 0.142, width * 0.79, 0.056, 0.078);
    part(shin, 'box', ink, 0, -0.34, 0.072, width * 0.72, 0.029, 0.056);
  }
  return { torso, neck, arms, legs, eyes };
}

// Derive each footfall from ground distance, then solve both legs against the
// terrain at the soles. A common hip height keeps the downhill leg in reach.
function pose(p, t, floor) {
  const { root, torso, neck, arms, legs, phase, run, stride, seed } = p;
  const scale = max(0.001, root.scale.x),
    yaw = root.rotation.y;
  const a = sin(yaw),
    b = cos(yaw);
  const blink = sin(1.65 * t + seed);
  p.eyes.scale.y = 1 - 0.95 * smoothstep(blink, 0.994, 0.9999);
  const cycle = cos(phase * 2 * PI) * stride;
  let hip = 0.874 - stride * (0.086 - 0.035 * abs(sin(phase * 2 * PI)) + run * 0.029);
  for (const foot of legs) {
    const u = (phase + (foot.side > 0 ? 0.5 : 0)) % 1;
    const stance = 0.56 - 0.2 * run;
    const lift = clamp((u - stance) / (1 - stance), 0, 1);
    const step = u < stance ? 0.5 - u / stance : smoothstep(lift, 0, 1) - 0.5;
    const travel = stride * step * stance * (1.15 + 0.98 * run);
    const swing = sin(lift * PI) * stride;
    const side = foot.side * 0.108 * scale;
    const x = root.position.x + side * b + travel * scale * a,
      z = root.position.z - side * a + travel * scale * b;
    const y = floor(x, z);
    const pitch = -Math.atan2(floor(x + 0.15 * a, z + 0.15 * b) - y, 0.15);
    const roll = Math.atan2(floor(x + 0.09 * b, z - 0.09 * a) - y, 0.09);
    foot.y = (y - root.position.y) / scale + 0.085 + swing * (0.135 + run * 0.24);
    foot.z = travel;
    foot.pitch = pitch + swing * (0.35 + run * 0.48);
    foot.roll = roll;
    hip = min(hip, foot.y + Math.sqrt(0.812 ** 2 - travel ** 2));
  }
  torso.position.y = hip;
  torso.rotation.set(
    0.04 + 0.235 * run + 0.008 * sin(2.7 * t + seed),
    0.093 * cycle,
    0.036 * cycle,
  );
  neck.rotation.set(-p.look - 0.18 * run, p.glance + 0.095 * sin(t * 1.55 + seed), 0);
  for (const { side, arm, elbow } of arms) {
    arm.rotation.z = side * (0.166 + 0.13 * run);
    arm.rotation.x = 0.23 + 0.25 * run - side * cycle * (0.48 + 0.37 * run);
    elbow.rotation.x = -0.435 - 0.91 * run;
  }
  // Aim one forearm above the eyes in dust, brace both shoulders
  // against strong wind, or spread the arms for a low-gravity step.
  if (p.balance !== undefined) {
    const tremor = p.shiver * sin(t * 31 + p.seed);
    torso.rotation.x += 0.29 * p.brace + 0.14 * p.shiver + 0.031 * tremor + 0.13 * p.inspect;
    torso.rotation.z += 0.045 * p.brace + 0.068 * p.balance * sin(t * 3 + p.seed) + 0.029 * tremor;
    for (const { side, arm, elbow } of arms) {
      const raise = side > 0 ? p.shield : p.brace;
      const wrist = side < 0 ? p.inspect : 0;
      const cover = raise + wrist + p.shiver;
      arm.rotation.x =
        arm.rotation.x * (1 - cover) -
        2.08 * raise -
        0.92 * wrist -
        (0.72 + 0.14 * side) * p.shiver +
        0.07 * tremor;
      arm.rotation.z =
        arm.rotation.z * (1 - cover) + side * (1.03 * p.balance + 0.12 * wrist + 0.07 * p.shiver);
      elbow.rotation.x =
        elbow.rotation.x * (1 - cover) - 0.69 * raise - 0.67 * wrist - 1.34 * p.shiver;
      elbow.rotation.z = -side * (0.88 * raise + 0.86 * wrist + 1.24 * p.shiver);
    }
  }
  for (const { thigh, shin, foot, y, z, pitch, roll } of legs) {
    thigh.position.y = hip;
    const angle = atan2(z, hip - y);
    const bend = Math.acos(min(1, hypot(hip - y, z) / 0.812));
    thigh.rotation.x = -angle - bend;
    shin.rotation.x = 2 * bend;
    foot.rotation.set(pitch + angle - bend, 0, roll);
  }
  root.updateMatrixWorld(true);
}

const stops = [
  [-6, -2],
  [-10, -4],
  [9, -7],
  [10, -10],
  [7, 5],
  [7, 8],
  [-6, 8],
  [-8, 11],
  [17, 11],
  [-15, -11],
  [-14, 2],
  [14, -3],
];
const turn = (angle) => atan2(sin(angle), cos(angle));
const offsets = [0, 0.52, -0.52, 0.98, -0.98, 1.51, -1.51, 2.04, -2.04, PI];

export function expeditionCrew(env, b, H, { era, region, city, early, openWater, wildlife }) {
  const suited = b.i !== 0;
  if (!suited && (city || early || openWater || era === 'jehol')) return () => {};
  const group = new T.Group();
  group.name = suited ? 'Surface expedition' : 'Lakeside hikers';
  const obstacles = [];
  env.traverse((o) => {
    const c = o.userData.collectible;
    if (c && !c.person) obstacles.push(o);
  });
  (suited ? wildlife : env).add(group);
  const floor = b.giant ? () => 0 : H;
  const batches = uniforms(group, suited);
  const people = stops.map(([x, z], i) => {
    const seed = i * 2.39996 + b.i * 0.83 + ((region?.seed || 0) % 23);
    const scale = personScale(i, b.i);
    const root = walkerRoot(suited ? 'Explorer' : 'Visitor', scale);
    root.userData.collectible.look = i;
    root.scale.setScalar(scale);
    root.rotation.y = atan2(-x, -z);
    group.add(root);
    return {
      root,
      ...body(root, suited, batches.part, i, b.i),
      i,
      seed,
      x,
      z,
      phase: i * 0.37,
      run: 0,
      stride: 0,
      speed: 0,
      alarm: 0,
      glance: 0,
      look: 0,
      active: false,
      homeX: 0,
      homeZ: 0,
      dodge: 0,
      check: 0,
    };
  });
  const draw = batches.prepare();
  let sx = 0,
    sz = 0;
  function open(p, x, z, state, spawn) {
    const d = hypot(x - sx, z - sz);
    if (d < 3.3 || (b.giant && d > 25.36)) return false;
    const y = floor(x, z);
    if (!suited && y < -0.875) return false;
    if (
      !b.giant &&
      (state.clearance?.(x, z) > 0.24 ||
        abs(y - floor(x + 0.4, z)) > 0.23 ||
        abs(y - floor(x, z + 0.4)) > 0.23)
    )
      return false;
    for (const other of people) {
      if (other === p || !other.active || !other.root.visible) continue;
      const q = other.root.position;
      if ((x - q.x) ** 2 + (z - q.z) ** 2 < (spawn ? 1.9 : 0.81) ** 2) return false;
    }
    for (const other of obstacles) {
      if (!other.visible) continue;
      const q = other.position;
      if (abs(x - q.x) > 4 || abs(z - q.z) > 4 || q.y - y > 2.5) continue;
      const r = (spawn ? 1.36 : 0.44) + min(1.65, other.userData.collectible.radius);
      if ((x - q.x) ** 2 + (z - q.z) ** 2 < r * r) return false;
    }
    return true;
  }
  // Recycle only beyond the occupied patch. Empty water and the gaps between
  // gas-giant platforms are never used as terrain.
  function place(p, focus, state) {
    const remote = !b.giant && hypot(focus.x, focus.z) > 65;
    const bearing = (state.local?.hdg || 0) + sin(p.seed) * 1.33;
    const ahead = 27 + p.i * 2.45;
    const x = remote ? focus.x - ahead * sin(bearing) : sx + p.x;
    const z = remote ? focus.z - ahead * cos(bearing) : sz + p.z;
    for (let i = 0; i < 42; i++) {
      const a = p.seed + i * 2.39996;
      const px = x + 0.54 * i * cos(a),
        pz = z + 0.54 * i * sin(a);
      if (!open(p, px, pz, state, true)) continue;
      p.homeX = px;
      p.homeZ = pz;
      p.root.position.set(px, floor(px, pz), pz);
      p.speed = p.alarm = p.run = p.stride = 0;
      return true;
    }
    return false;
  }
  function advance(p, dt, t, state) {
    const { root, seed } = p;
    const q = root.position;
    const ship = state.craft?.position;
    const impact = state.scare?.age < 1.7 && state.scare.point;
    const near = (v, d) => v && hypot(v.x - q.x, v.y - q.y - 1.4, v.z - q.z) < d;
    const threat = near(impact, 26)
      ? impact
      : !state.arrivalAnchor && near(ship, state.local?.active ? 23 : 6.2)
        ? ship
        : null;
    p.alarm = max(0, p.alarm - dt);
    if (threat) {
      if (!p.alarm) p.notice = 0.18 + 0.09 * sin(seed);
      p.alarm = 1.3 + 0.43 * cos(seed);
      p.notice = max(0, p.notice - dt);
      p.flee = atan2(q.x - threat.x, q.z - threat.z);
      p.pitch = atan2(threat.y - q.y - 1.4, max(1, hypot(q.x - threat.x, q.z - threat.z)));
    }
    const aware = p.alarm > 0,
      running = aware && !p.notice;
    const dx = p.homeX + 3.1 * cos(t * 0.36 + seed) - q.x;
    const dz = p.homeZ + 2.4 * sin(t * 0.51 + seed) - q.z;
    const target = running ? p.flee : aware ? p.flee + PI : atan2(dx, dz);
    const pace = running
      ? (suited ? 2.67 : 3.71) + 0.24 * sin(seed)
      : aware
        ? 0
        : min(hypot(dx, dz) * 0.87, 0.98 + 0.18 * sin(seed));
    // Select a clear heading a little ahead, then test the actual footstep.
    p.check -= dt;
    if (p.check <= 0) {
      p.check = 0.16;
      p.dodge = 0;
      for (const a of offsets) {
        if (running && abs(a) > 1.6) break;
        const angle = target + a;
        if (!open(p, q.x + sin(angle) * 0.69, q.z + cos(angle) * 0.69, state, false)) continue;
        p.dodge = a;
        break;
      }
    }
    const delta = turn(target + p.dodge - root.rotation.y);
    root.rotation.y += clamp(delta, -dt * 5.2, dt * 5.2);
    const speed = pace * max(0, cos(delta));
    p.speed += clamp(speed - p.speed, -10 * dt, 7 * dt);
    const step = dt * p.speed;
    const x = q.x + sin(root.rotation.y) * step,
      z = q.z + cos(root.rotation.y) * step;
    if (step && open(p, x, z, state, false)) q.set(x, floor(x, z), z);
    else {
      p.speed = 0;
      q.y = floor(q.x, q.z);
    }
    const blend = 1 - Math.exp(-dt * 9);
    p.run += (smoothstep(p.speed, 1.18, 2.47) - p.run) * blend;
    p.stride += (min(1, p.speed * 1.45) - p.stride) * blend;
    p.phase += (dt * p.speed) / ((1.15 + 0.98 * p.run) * root.scale.x);
    const glance = aware && (!running || cos(seed + t * 2.8) > 0.49);
    const eye = glance ? turn(p.flee + PI - root.rotation.y) : 0;
    p.glance += (clamp(eye, -0.98, 0.98) - p.glance) * blend;
    p.look += ((glance ? clamp(p.pitch, -0.32, 0.62) : 0) - p.look) * blend;
  }
  let first = true;
  const origin = new T.Vector3();
  function update(dt, t, state = {}) {
    if (!group.parent.visible) return;
    const focus =
      state.arrivalAnchor || (state.local?.active ? state.craft?.position : state.eye) || origin;
    if (b.giant) {
      sx = Math.round(focus.x / 480) * 480;
      sz = Math.round(focus.z / 480) * 480;
    }
    const steps = Math.ceil(dt / 0.045);
    for (const p of people) {
      const { root } = p;
      if (root.userData.capturing) {
        root.visible = false;
        continue;
      }
      const q = root.position;
      if (root.userData.captured) {
        // Reuse a captured actor's slot only after leaving the collection
        // area or reaching another station. Never repopulate under the beam.
        root.visible = false;
        if (
          b.giant
            ? hypot(q.x - sx, q.z - sz) < 26
            : hypot(p.lastX - focus.x, p.lastZ - focus.z) <= 114
        )
          continue;
        delete root.userData.captured;
        p.active = false;
      }
      p.lastX = focus.x;
      p.lastZ = focus.z;
      if (
        p.active &&
        (b.giant
          ? hypot(q.x - sx, q.z - sz) > 26
          : hypot(q.x - focus.x, q.z - focus.z) > 114 ||
            (!suited && H(q.x, q.z) < -1.06) ||
            (first && state.clearance?.(q.x, q.z) > 0.24))
      )
        p.active = false;
      if (!p.active && !(p.retry > t)) {
        p.active = place(p, focus, state);
        p.retry = p.active ? 0 : t + 0.76;
      }
      root.visible = p.active;
      if (!p.active) continue;
      for (let s = 0; s < steps; s++) advance(p, dt / steps, t, state);
      pose(p, t, floor);
    }
    draw();
    if (state.clearance) first = false;
  }
  update(0, 0);
  return update;
}

// A released passenger and a habitat visitor use a local, independently
// moving copy of the same skeleton. Only the instance transforms and colours
// belong to the individual. Surfaces and tessellation are shared by the group.
export function personRig(record) {
  const suited = record.label === 'Explorer';
  const seed = Number(record.seed) >>> 0;
  const look = Number.isSafeInteger(record.look) && record.look >= 0 ? record.look : seed % 12;
  // Resident look packs the source robe colour above six style bits.
  const i = look % 64;
  const world = catalog.find((b) => b.id === record.origin)?.i ?? 0;
  const scale = personScale(i, world);
  const root = new T.Group();
  root.name = record.label + ' · ' + record.id;
  root.userData.collectible = {
    label: record.label,
    person: true,
    look,
    radius: 0.65 * scale,
    offset: 0.93 * scale,
  };
  root.scale.setScalar(scale);
  const batches = uniforms(root, suited, true);
  const joints = body(
    root,
    suited,
    batches.part,
    i,
    world,
    record.label === 'Resident',
    Math.floor(look / 64),
    record.era,
  );
  const p = {
    root,
    ...joints,
    phase: (seed % 101) / 101,
    seed: (seed % 997) * 0.017,
    brace: 0,
    shield: 0,
    shiver: 0,
    balance: 0,
    inspect: 0,
    look: 0,
    glance: 0,
    stride: 0,
    run: 0,
  };
  const draw = batches.prepare();
  let disposed = false;
  const level = () => root.position.y;
  const poses = ['shield', 'shiver', 'brace', 'balance', 'inspect'];

  function animate(dt, t, m = {}) {
    if (disposed) return;
    const speed = Math.max(0, m.speed || 0),
      gesture = m.gesture;
    const k = dt > 0 ? 1 - Math.exp(-dt * 10) : 1;
    p.run += ((gesture === 'run' ? 1 : smoothstep(speed, 1.44, 2.78)) - p.run) * k;
    p.stride += (min(1, speed * 1.58) - p.stride) * k;
    const length = 1.15 + 0.98 * p.run;
    if (speed > 0) p.phase += (dt * speed) / (length * scale * max(0.35, p.stride));
    const time = t + p.seed;
    for (const g of poses) p[g] += ((gesture === g ? 1 : 0) - p[g]) * k;
    const glance =
      gesture === 'scan'
        ? 0.71 * sin(time * 1.8)
        : 0.284 * sin(time * 0.86) - p.inspect * 0.43 + p.shield * 0.22;
    p.glance += (glance - p.glance) * k;
    const lookAt =
      0.1 * sin(time * 0.76) +
      0.13 * (m.alert || 0) +
      0.19 * p.shield -
      0.28 * p.brace -
      0.22 * p.shiver -
      0.55 * p.inspect;
    p.look += (lookAt - p.look) * k;
    const floor = m.ground || m.H;
    pose(
      p,
      t,
      typeof floor === 'function' && !root.userData.inTransit && root.scale.x > 0.1 ? floor : level,
    );
    draw();
  }
  animate(0, 0);
  return {
    root,
    height: (suited ? 2.04 : record.label === 'Resident' ? 2.03 : 1.9) * scale,
    radius: 0.94 * scale,
    airborne: false,
    animate,
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      for (const child of root.children) if (child.isInstancedMesh) child.dispose();
      batches.free();
      root.clear();
    },
  };
}
