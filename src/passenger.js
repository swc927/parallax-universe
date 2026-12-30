import * as T from 'three';
import { random } from './space.js';
import { singleAlien, alienWorlds } from './aliens.js';
import { singleJehol } from './cretaceous.js';

export const passengerLabels = Object.freeze([
  'Yutyrannus',
  'Psittacosaurus',
  'Confuciusornis',
  'Lake bird',
  ...alienWorlds.keys(),
]);

export function nativeWorld(label) {
  return alienWorlds.get(label) ?? (passengerLabels.includes(label) ? 'earth' : null);
}

// Half-width of the turning circle and full height, in metres. Measured
// across a gait or wing cycle so a change of pose won't resize an enclosure.
const footprint = {
  Yutyrannus: [5.35, 4.22],
  Psittacosaurus: [1.26, 0.97],
  Confuciusornis: [0.64, 0.7],
  'Lake bird': [0.83, 0.8],
  'Pearlback mite': [1.9, 1.68],
  'Solar thorn': [2.19, 1.91],
  'Veil bloom': [1.38, 3.74],
  'Dune strider': [2.19, 3.11],
  'Tempest ray': [3.1, 2.12],
  'Halo nautilus': [1.61, 3.6],
  'Prism moth': [2.91, 2.7],
  'Jetstream serpent': [4.7, 2.8],
  'Cinder prowler': [2.19, 2.26],
  'Frost crown': [1.75, 3.35],
};

// Keep the small silhouette of the lake flock at cabin viewing distances.
// The outer wing folds back on the upstroke. Forward is local +Z.
export function lakeBird(phase = 0) {
  const root = new T.Group();
  const dark = new T.MeshStandardMaterial({ color: 0x28323c, roughness: 0.8, side: T.DoubleSide });
  const light = new T.MeshStandardMaterial({ color: 0xcac7b8, roughness: 0.8, side: T.DoubleSide });
  const beak = new T.MeshStandardMaterial({ color: 0xd39c52, roughness: 0.65 });
  const shape = new T.SphereGeometry(1, 16, 12);
  function ellipsoid(material, x, y, z, w, h, d) {
    const mesh = new T.Mesh(shape, material);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    root.add(mesh);
    return mesh;
  }
  ellipsoid(dark, 0, 0, 0, 0.089, 0.076, 0.254);
  ellipsoid(light, 0, -0.032, 0.04, 0.079, 0.052, 0.178);
  ellipsoid(dark, 0, 0.037, 0.201, 0.066, 0.068, 0.082);
  ellipsoid(beak, 0, 0.032, 0.287, 0.029, 0.021, 0.082);
  for (const sign of [-1, 1]) ellipsoid(light, sign * 0.055, 0.05, 0.235, 0.01, 0.01, 0.01);
  const tail = ellipsoid(dark, 0, -0.013, -0.244, 0.11, 0.013, 0.151);
  const inner = new T.BufferGeometry();
  inner.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [
        0, 0, -0.14, 0, 0, 0.134, 0.35, 0.06, 0.12, 0, 0, -0.14, 0.35, 0.06, 0.12, 0.35, 0.06,
        -0.119,
      ],
      3,
    ),
  );
  inner.computeVertexNormals();
  const feathers = [];
  for (let i = 0; i < 12; i++) {
    const f = i / 11;
    const z = -0.119 + 0.239 * f;
    const span = 0.28 + 0.145 * f + 0.047 * Math.sin(Math.PI * f);
    const tip = z - 0.158 - 0.102 * f;
    const middle = tip * 0.75 + z * 0.25;
    const start = [0, 0, z - 0.012],
      end = [0, 0, z + 0.012];
    const down = -0.04 - 0.026 * Math.cos(f * Math.PI);
    const upper = [span * 0.71, down, middle + 0.02],
      lower = [span * 0.71, down, middle - 0.02];
    feathers.push(
      ...start,
      ...end,
      ...upper,
      ...start,
      ...upper,
      ...lower,
      ...lower,
      ...upper,
      span,
      down - 0.032,
      tip,
    );
  }
  const outer = new T.BufferGeometry();
  outer.setAttribute('position', new T.Float32BufferAttribute(feathers, 3));
  outer.computeVertexNormals();
  const wings = [-1, 1].map((sign) => {
    const shoulder = new T.Mesh(inner, dark),
      tip = new T.Mesh(outer, dark);
    shoulder.scale.x = sign;
    tip.position.set(0.35, 0.06, 0);
    shoulder.add(tip);
    root.add(shoulder);
    return { shoulder, tip, sign };
  });
  root.traverse((o) => {
    if (o.isMesh) o.receiveShadow = o.castShadow = true;
  });
  root.userData.collectible = { label: 'Lake bird', radius: 0.72, offset: 0 };
  return {
    root,
    hoverHeight: 1.85,
    animate(dt, t, { effort = 0, alert = 0 } = {}) {
      phase += dt * (6.4 + effort * 2.3 + alert * 2.8);
      tail.rotation.x = 0.15 * Math.cos(t * 1.9);
      for (const { shoulder, tip, sign } of wings) {
        shoulder.rotation.z = sign * (0.12 + 0.52 * Math.sin(phase));
        tip.rotation.z = -0.35 * Math.cos(phase - 0.25);
      }
    },
  };
}

// The outer group is controlled by the room or surface simulation. All joint
// rotations and foot placement remain local to the body inside that group.
export function passenger(label, seed = 1) {
  if (!passengerLabels.includes(label)) throw new RangeError('Unknown passenger ' + label);
  const root = new T.Group(),
    rand = random(seed);
  const shift = rand() * Math.PI * 2;
  let terrain;
  function H(x, z) {
    if (!terrain) return 0;
    const { position: p, rotation: r, scale: s } = root;
    const c = Math.cos(r.y),
      a = Math.sin(r.y);
    const px = p.x + c * x * s.x + a * z * s.z,
      pz = p.z - a * x * s.x + c * z * s.z;
    return (terrain(px, pz) - terrain(p.x, p.z)) / Math.max(0.001, s.y);
  }
  const rig = alienWorlds.has(label)
    ? singleAlien(label, rand, H)
    : label === 'Lake bird'
      ? lakeBird(shift)
      : singleJehol(label, rand, H);
  root.name = label;
  root.userData.collectible = rig.root.userData.collectible;
  delete rig.root.userData.collectible;
  root.add(rig.root);
  const hoverHeight = rig.hoverHeight;
  const airborne = hoverHeight > 0;
  function animate(
    dt,
    t,
    { speed = 0, alert = 0, effort = Math.min(1, speed / 4), day = 1, H } = {},
  ) {
    terrain = H;
    rig.animate(dt, t + shift, {
      speed: speed / Math.max(0.001, root.scale.x),
      alert,
      effort,
      day,
    });
  }
  animate(0, 0);
  const [radius, height] = footprint[label];
  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    root.removeFromParent();
    const resources = new Set();
    root.traverse((o) => {
      if (o.isMesh) {
        resources.add(o.geometry);
        resources.add(o.material);
      }
    });
    for (const resource of resources) resource.dispose();
    root.clear();
  }
  return { root, radius, height, airborne, hoverHeight, animate, dispose };
}
