import assert from 'node:assert/strict';
import * as T from 'three';
import { catalog } from './src/catalog.js';
import { expeditionCrew, personRig } from './src/explorers.js';

const batches = (root) => root.children.filter((o) => o.isInstancedMesh);
const colors = (root) => batches(root).map((o) => Array.from(o.instanceColor.array));
const matrices = (root) => batches(root).map((o) => o.instanceMatrix.array.slice());

// The outfit, trim and visor should match the person who actually boarded.
for (const origin of ['earth', 'mars']) {
  const b = catalog.find((b) => b.id === origin);
  const env = new T.Scene(),
    wildlife = new T.Group();
  env.add(wildlife);
  expeditionCrew(env, b, () => 0, { wildlife, region: { seed: 82 } });
  const locals = [];
  env.traverse((o) => {
    if (o.userData.collectible?.person) locals.push(o);
  });
  assert.equal(locals.length, 12);
  for (const [i, local] of locals.entries()) {
    const { look, label } = local.userData.collectible;
    assert.equal(look, i);
    const pose = local.clone(true);
    const actor = personRig({ id: i, look, label, origin, seed: i * 27 });
    assert.deepEqual(colors(actor.root), colors(pose));
    assert.equal(local.scale.x, actor.root.scale.x);
    actor.dispose();
  }
}
const gestures = ['', 'scan', 'shield', 'shiver', 'balance', 'brace', 'inspect', 'run'];
for (const [label, origin, look] of [
  ['Visitor', 'earth', 1],
  ['Resident', 'earth', 0x964e42 * 64 + 4],
  ['Explorer', 'mars', 3],
]) {
  const record = { id: '107', label, origin, look, era: 'ming', seed: 1994 };
  const actor = personRig(record),
    peer = personRig({ ...record, id: '156', seed: 8261 });
  const { root, height, radius } = actor;
  assert.equal(root.userData.collectible.look, look);
  assert(root.userData.collectible.person && !actor.airborne);
  assert.deepEqual(colors(root), colors(peer.root));
  const all = batches(root);
  assert.equal(all.length, label === 'Explorer' ? 5 : 4);
  if (label === 'Resident')
    assert(
      colors(root).some((c) =>
        c.some((value, i) => i % 3 === 0 && Math.abs(value - new T.Color(0x964e42).r) < 1e-5),
      ),
    );
  let freed = 0;
  for (const [i, mesh] of all.entries()) {
    assert.equal(mesh.geometry, batches(peer.root)[i].geometry);
    assert.equal(mesh.material, batches(peer.root)[i].material);
    assert.notEqual(mesh.instanceMatrix, batches(peer.root)[i].instanceMatrix);
    mesh.geometry.addEventListener('dispose', () => freed++);
    mesh.material.addEventListener('dispose', () => freed++);
  }
  const poses = [];
  for (const gesture of gestures) {
    actor.animate(0, 0.07, { gesture });
    const sample = matrices(root);
    for (const previous of poses)
      assert.notDeepEqual(sample, previous, label + ' repeated pose ' + gesture);
    poses.push(sample);
    for (let i = 0; i < 54; i++) {
      actor.animate(1 / 30, i / 30, {
        speed: gesture === 'run' ? 2.85 : 0.82,
        gesture,
        alert: 0.3,
        day: 0.7,
      });
      for (const mesh of all) {
        assert(mesh.instanceMatrix.array.every(Number.isFinite));
        mesh.computeBoundingBox();
      }
      const bounds = new T.Box3().setFromObject(root);
      assert(bounds.max.y <= height, label + ' headroom ' + gesture);
      assert(
        Math.max(bounds.max.x, bounds.max.z, -bounds.min.x, -bounds.min.z) <= radius,
        label + ' turning radius ' + gesture,
      );
      assert(
        bounds.min.y > -0.03 && bounds.min.y < (gesture === 'run' ? 0.1 : 0.015),
        label + ' ground contact ' + gesture,
      );
    }
    assert.notDeepEqual(matrices(root), sample);
  }
  const proxy = root.clone(true);
  assert.deepEqual(matrices(root), matrices(proxy));
  root.position.set(-1458, 117.2, -849);
  root.rotation.set(0.016, 0.7, -0.003);
  root.scale.setScalar(0.27);
  root.updateMatrix();
  const outer = root.matrix.clone();
  let samples = 0;
  actor.animate(0.05, 19, {
    ground: (x, z) => {
      samples++;
      return 117.2 + 0.1 * (x + 1458) - 0.05 * (z + 849);
    },
  });
  assert(samples >= 6);
  assert(root.matrix.equals(outer));
  assert.notDeepEqual(matrices(root), matrices(proxy));
  actor.dispose();
  actor.dispose();
  assert.equal(freed, 0);
  peer.animate(0.02, 20, { speed: 0.8 });
  peer.dispose();
  assert.equal(freed, all.length * 2);
}
console.log(
  'PASS 24 native outfits, 3 passenger styles, 8 poses, terrain contact, headroom, lift clones and shared resource lifetime',
);
