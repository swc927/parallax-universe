import * as T from 'three';
import { personRig } from './explorers.js';
import { displayItem } from './scattered.js';
const { sin, cos, min, max, PI, hypot } = Math;

// Alternating directions on three loops. Gait and gaze vary independently,
// but the speed changes average out, keeping neighbours a stride apart.
export function promenade(scene, list, index) {
  const actors = [];
  const n = min(list.length, 12);
  for (let i = 0; i < n; i++) {
    const lane = i % 3,
      count = Math.ceil((n - lane) / 3);
    const rig = personRig(list[(index + i) % list.length]);
    scene.add(rig.root);
    const radius = 6.75 - 2.28 * lane;
    const phase = (Math.floor(i / 3) * 2 * PI) / count + [0.08, -0.4, 0.54][lane];
    const direction = lane === 1 ? 1 : -1;
    const pace = 1.01 - 0.09 * lane;
    rig.walk = (dt, t) => {
      const a = phase + (direction * (t * pace + 0.32 * sin(1.13 * t + i))) / radius;
      const speed = pace + 0.3616 * cos(1.13 * t + i);
      rig.root.position.set(radius * sin(a), 0, radius * cos(a));
      rig.root.rotation.y = a + (direction * PI) / 2;
      rig.animate(dt, t, { speed, gesture: sin(t * 0.63 + i) > 0.79 ? 'scan' : 'walk' });
    };
    actors.push(rig);
  }
  return actors;
}

export function stepInside(position, yaw, x, z, distance, actors) {
  position.x += (cos(yaw) * x + sin(yaw) * z) * distance;
  position.z += (-sin(yaw) * x + cos(yaw) * z) * distance;
  for (const { root } of actors) {
    const dx = position.x - root.position.x,
      dz = position.z - root.position.z;
    const gap = hypot(dx, dz);
    if (gap < 0.72) {
      position.x = root.position.x + (gap ? dx / gap : 0) * 0.72;
      position.z = root.position.z + (gap ? dz / gap : 1) * 0.72;
    }
  }
  const r = hypot(position.x, position.z);
  const f = min(1, 13.4 / max(0.001, r));
  position.x *= f;
  position.z *= f;
  position.y = 1.66 + 0.13 * (1 - T.MathUtils.smoothstep(Math.abs(r - 8.95), 0.09, 0.46));
}

// The display stand normalises specimens to a common inspection size.
// Stack counts predate origin tracking, so show one example per item type.
export function showcase(scene, label, tint) {
  const root = new T.Group();
  const sample = displayItem(label);
  const size = sample.geometry.boundingBox.getSize(new T.Vector3());
  const factor = 1.42 / max(size.x, size.z, size.y);
  const height = size.y * factor;
  const base = 1.16 - height * 0.46;
  sample.scale.setScalar(factor);
  sample.position.y = base;
  const shell = new T.MeshStandardMaterial({ color: 0x475669, metalness: 0.78, roughness: 0.31 });
  const insert = new T.MeshStandardMaterial({ color: 0x142334, metalness: 0.45, roughness: 0.56 });
  const light = new T.MeshBasicMaterial({ color: tint });
  function ring(top, bottom, h, y, material) {
    const mesh = new T.Mesh(new T.CylinderGeometry(top, bottom, h, 96), material);
    mesh.position.y = y;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  ring(0.68, 0.83, 0.09, 0.045, shell);
  ring(0.43, 0.6, base - 0.18, base * 0.5, insert);
  ring(0.86, 0.72, 0.08, base - 0.091, shell);
  ring(0.86, 0.86, 0.012, base - 0.045, light);
  ring(0.82, 0.86, 0.039, base - 0.0195, insert);
  const halo = new T.PointLight(tint, 1.3, 2.6);
  halo.position.set(-0.9, base + 0.6, -0.65);
  root.add(halo, sample);
  scene.add(root);
  return {
    root,
    sample,
    height: base + height * 0.48,
    dispose() {
      root.removeFromParent();
      root.traverse((o) => o.geometry?.dispose());
      for (const mat of [shell, insert, light, sample.material]) mat.dispose();
    },
  };
}
