import * as T from 'three';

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
function uniforms(group, suited) {
  const cloth = new T.MeshStandardMaterial({ roughness: 0.77 });
  const sphere = new T.SphereGeometry(0.5, 12, 9);
  const box = new T.BoxGeometry();
  const rows = {
    ball: [sphere, cloth],
    tube: [new T.CylinderGeometry(0.5, 0.46, 1, 12), cloth],
    box: [box, cloth],
  };
  if (suited) {
    rows.visor = [sphere, new T.MeshStandardMaterial({ roughness: 0.145, metalness: 0.81 })];
    rows.led = [box, new T.MeshBasicMaterial({ toneMapped: false })];
  }
  const batches = new Map();
  const temp = new T.Object3D();
  function part(root, parent, shape, color, x, y, z, w, h, d, roll = 0) {
    temp.position.set(x, y, z);
    temp.scale.set(w, h, d);
    temp.rotation.z = roll;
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
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      group.add(mesh);
      pieces.forEach(({ root, color }, i) => {
        root.bindPart(mesh, i);
        mesh.setColorAt(i, new T.Color(color));
      });
      draws.push({ mesh, pieces });
    }
    return () => {
      for (const { mesh, pieces } of draws) {
        for (let i = 0; i < pieces.length; i++) {
          const { root, parent, matrix } = pieces[i];
          if (root.visible) mesh.setMatrixAt(i, pose.multiplyMatrices(parent.matrixWorld, matrix));
        }
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.needsUpdate = true;
      }
    };
  }
  return { part, prepare };
}

function body(root, suited, make, i, world) {
  const part = make.bind(null, root);
  const joint = (parent, x = 0, y = 0, z = 0) => {
    const j = new T.Object3D();
    j.position.set(x, y, z);
    parent.add(j);
    return j;
  };
  const ink = 0x1c2736;
  const trim = [0xf08b32, 0x43b9c7, 0xdd5140, 0x5488d7, 0xf2c637][(i + world) % 5];
  const jacket = suited
    ? [0xe6e4d7, 0xbacbda, 0xdddcdc, 0x97a9b8][i % 4]
    : [0xd55036, 0x43755e, 0x35718b, 0xe0c380, 0xc1c8de, 0x335980][i % 6];
  const skin = [0xb07758, 0xcf9a75, 0xe0ae87, 0x965e42, 0x84583e][i % 5];
  const hair = [0x251d20, 0x503629, 0x292328, 0x816143][i % 4];
  const trouser = suited ? jacket : [ink, 0x615b53, 0x3b4958][i % 3];
  const boot = suited ? 0x343842 : 0x392a23;
  const torso = joint(root),
    neck = joint(torso, 0, 0.605, 0);
  const arms = [],
    legs = [];
  part(torso, 'ball', trouser, 0, 0, 0, 0.393, 0.279, 0.306);
  part(torso, 'tube', jacket, 0, 0.289, 0, suited ? 0.447 : 0.393, 0.561, 0.308);
  part(torso, 'ball', jacket, 0, 0.471, 0, 0.506, 0.272, 0.316);
  part(torso, 'tube', ink, 0, 0.079, 0, 0.428, 0.082, 0.322);
  part(torso, 'box', 0x929ba0, 0, 0.079, 0.16, 0.083, 0.059, 0.018);
  part(
    torso,
    'tube',
    suited ? ink : skin,
    0,
    0.621,
    0,
    suited ? 0.355 : 0.121,
    0.15,
    suited ? 0.33 : 0.126,
  );
  if (suited) {
    // Pressure ring, dark gasket, mirror-coated bowl and external sun hood.
    part(torso, 'tube', jacket, 0, 0.619, 0, 0.414, 0.05, 0.379);
    part(neck, 'ball', jacket, 0, 0.205, 0, 0.468, 0.492, 0.462);
    part(neck, 'ball', ink, 0, 0.202, 0.082, 0.431, 0.385, 0.358);
    part(neck, 'visor', i % 2 ? 0x659acd : 0xe49a36, 0, 0.201, 0.101, 0.407, 0.345, 0.343);
    part(neck, 'ball', ink, 0, 0.362, 0.109, 0.362, 0.096, 0.206);
    part(neck, 'box', trim, 0, 0.432, -0.01, 0.064, 0.037, 0.147);
    part(torso, 'box', ink, 0, 0.364, 0.146, 0.264, 0.229, 0.099);
    part(torso, 'box', jacket, 0, 0.368, 0.195, 0.233, 0.195, 0.025);
    part(torso, 'box', ink, 0, 0.397, 0.211, 0.159, 0.073, 0.02);
    part(torso, 'led', 0x8ffdf8, 0, 0.402, 0.222, 0.126, 0.024, 0.01);
    for (let k = 0; k < 3; k++)
      part(torso, 'box', k ? ink : trim, k * 0.063 - 0.063, 0.31, 0.211, 0.036, 0.034, 0.024);
    part(torso, 'box', ink, 0, 0.34, -0.228, 0.389, 0.647, 0.236);
    part(torso, 'box', jacket, 0, 0.34, -0.254, 0.357, 0.612, 0.233);
    part(torso, 'box', trim, 0, 0.463, -0.375, 0.337, 0.085, 0.02);
    for (let k = 0; k < 4; k++)
      part(torso, 'box', ink, 0, 0.314 - k * 0.039, -0.374, 0.238, 0.022, 0.021);
    part(torso, 'tube', ink, 0.104, 0.721, -0.244, 0.021, 0.25, 0.021);
    part(torso, 'led', trim, 0.104, 0.853, -0.244, 0.028, 0.034, 0.028);
  } else {
    part(neck, 'ball', skin, 0, 0.168, 0.015, 0.233, 0.305, 0.249);
    part(neck, 'ball', skin, 0, 0.111, 0.046, 0.178, 0.177, 0.187);
    part(neck, 'ball', skin, 0, 0.146, 0.14, 0.04, 0.061, 0.046);
    part(neck, 'ball', 0x944835, 0, 0.098, 0.132, 0.061, 0.016, 0.018);
    part(neck, 'ball', hair, 0, 0.248, -0.021, 0.251, 0.193, 0.282);
    part(neck, 'ball', hair, 0, 0.177, -0.069, 0.227, 0.24, 0.165);
    if (i % 3 === 0) {
      part(neck, 'ball', trim, 0, 0.271, 0, 0.278, 0.171, 0.288);
      part(neck, 'ball', trim, 0, 0.238, 0.151, 0.244, 0.037, 0.18);
    } else if (i % 3 === 1) {
      part(neck, 'ball', hair, 0, 0.245, -0.156, 0.154, 0.151, 0.134);
    }
    part(torso, 'box', 0x334552, 0, 0.31, -0.171, 0.282, 0.446, 0.156);
    part(torso, 'box', trim, 0, 0.246, -0.264, 0.236, 0.221, 0.047);
    part(torso, 'box', ink, 0, 0.335, 0.15, 0.011, 0.444, 0.013);
  }
  for (const side of [-1, 1]) {
    if (suited) {
      part(neck, 'ball', ink, side * 0.216, 0.201, 0, 0.088, 0.193, 0.181);
      part(neck, 'ball', trim, side * 0.244, 0.201, 0, 0.052, 0.134, 0.12);
      part(neck, 'led', 0xd2f5ff, side * 0.203, 0.254, 0.113, 0.043, 0.038, 0.039);
      part(torso, 'tube', 0x8b9caa, side * 0.194, 0.32, -0.243, 0.083, 0.438, 0.092);
    } else {
      part(neck, 'ball', skin, side * 0.112, 0.15, 0.014, 0.043, 0.064, 0.052);
      part(neck, 'ball', 0x2e2522, side * 0.046, 0.172, 0.129, 0.027, 0.014, 0.011);
      part(neck, 'box', hair, side * 0.048, 0.191, 0.126, 0.047, 0.01, 0.012, -side * 0.086);
      part(torso, 'box', 0x334552, side * 0.142, 0.435, 0.115, 0.048, 0.322, 0.053, side * 0.127);
    }
    const arm = joint(torso, side * (suited ? 0.252 : 0.224), 0.499);
    const elbow = joint(arm, 0, -0.296);
    arms.push({ side, arm, elbow });
    const w = suited ? 0.193 : 0.141;
    part(arm, 'ball', jacket, 0, -0.021, 0, w, w, w);
    part(arm, 'tube', jacket, 0, -0.136, 0, w * 0.96, 0.248, w * 0.96);
    part(arm, 'tube', trim, 0, -0.114, 0, w, 0.048, w);
    part(arm, 'ball', suited ? ink : jacket, 0, -0.289, 0, w * 0.86, w * 0.86, w * 0.86);
    part(elbow, 'tube', jacket, 0, -0.139, 0, w * 0.86, 0.226, w * 0.86);
    part(elbow, 'tube', ink, 0, -0.239, 0, w * 0.88, 0.048, w * 0.88);
    part(elbow, 'ball', suited ? jacket : skin, 0, -0.315, 0.019, 0.119, 0.174, 0.137);
    part(elbow, 'ball', suited ? ink : skin, -side * 0.044, -0.312, 0.068, 0.061, 0.091, 0.053);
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
    part(shin, 'tube', boot, 0, -0.322, 0, width * 0.89, 0.16, width * 0.96);
    part(foot, 'ball', boot, 0, -0.029, 0.044, width * 0.9, 0.121, 0.268);
    part(foot, 'box', ink, 0, -0.068, 0.046, width * 0.9, 0.034, 0.268);
  }
  return { torso, neck, arms, legs };
}

// Derive each footfall from ground distance, then solve both legs against the
// terrain at the soles. A common hip height keeps the downhill leg in reach.
function pose(p, t, floor) {
  const { root, torso, neck, arms, legs, phase, run, stride, seed } = p;
  const scale = root.scale.x,
    yaw = root.rotation.y;
  const a = sin(yaw),
    b = cos(yaw);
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
    const scale = 0.975 + 0.072 * sin(seed * 2.57);
    const root = walkerRoot(suited ? 'Explorer' : 'Visitor', scale);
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
