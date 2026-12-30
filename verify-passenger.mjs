import assert from 'node:assert/strict';
import * as T from 'three';
import { passenger, passengerLabels, nativeWorld } from './src/passenger.js';
import { catalog } from './src/catalog.js';

assert.equal(new Set(passengerLabels).size, 14);
assert.equal(nativeWorld('Stone'), null);
assert.throws(() => passenger('Not an animal'), RangeError);
assert.equal(nativeWorld('Yutyrannus'), 'earth');
assert.equal(nativeWorld('Dune strider'), 'mars');
assert.deepEqual(
  new Set(passengerLabels.map(nativeWorld)),
  new Set(catalog.filter((b) => b.site).map((b) => b.id)),
);
for (const label of passengerLabels) {
  const model = passenger(label, 728);
  const { root, radius, height, airborne, hoverHeight } = model;
  assert(root.isGroup);
  assert(radius > 0 && height > 0);
  assert.equal(airborne, hoverHeight > 0);
  const subjects = [],
    parts = [],
    resources = new Map();
  root.traverse((o) => {
    if (o.userData.collectible) subjects.push(o);
    if (!o.isMesh) return;
    parts.push(o);
    for (const asset of [o.material, o.material.bumpMap, o.geometry]) {
      if (!asset || resources.has(asset)) continue;
      resources.set(asset, 0);
      asset.addEventListener('dispose', () => resources.set(asset, resources.get(asset) + 1));
    }
  });
  assert.equal(subjects.length, 1);
  assert.equal(subjects[0], root);
  assert.equal(root.userData.collectible.label, label);
  assert.equal(root.userData.collectible.offset === 0, airborne);
  assert(parts.length >= 3);
  const setup = parts.map((o) => o.matrixWorld.clone());
  root.position.y = hoverHeight;
  model.animate(0, 0);
  root.updateMatrixWorld();
  parts.forEach((o, i) => setup[i].copy(o.matrixWorld));
  const bounds = new T.Box3();
  for (let i = 0; i <= 48; i++) {
    const t = i / 12;
    model.animate(1 / 12, t, {
      speed: i < 6 ? 0 : 1.8,
      effort: i / 48,
      alert: 1 - i / 48,
      day: 0.4,
    });
    root.updateMatrixWorld();
    assert(
      parts.every((o) => o.matrixWorld.elements.every(Number.isFinite)),
      label,
    );
    const b = new T.Box3().setFromObject(root, true);
    bounds.union(b);
    if (!airborne)
      assert(b.min.y >= -0.1 && b.min.y <= 0.06, label + ' floating or underground, y=' + b.min.y);
    else assert(b.min.y > 0, label + ' clipped a wing or tentacle');
  }
  assert(
    parts.some((o, i) => !o.matrixWorld.equals(setup[i])),
    label + ' never moved',
  );
  assert(
    Math.max(bounds.max.x, bounds.max.z, -bounds.min.x, -bounds.min.z) <= radius,
    label + ' turning clearance',
  );
  assert((airborne ? bounds.max.y - bounds.min.y : bounds.max.y) <= height, label + ' headroom');
  // Simulate a reduced-scale cabin display moving onto uneven ground. The
  // caller must retain control of the outer transform through the transfer.
  root.position.set(15, 17.2, -829);
  root.scale.setScalar(0.36);
  root.rotation.set(0.14, 0.53, -0.02);
  root.updateMatrix();
  const resolved = root.matrix.clone();
  let samples = 0;
  model.animate(1 / 60, 4.1, {
    speed: 0.6,
    H: (x, z) => {
      samples++;
      return 0.12 * Math.sin(x) + 0.03 * z;
    },
  });
  root.updateMatrixWorld();
  assert(root.matrix.equals(resolved));
  if (!airborne) assert(samples > 2, label + ' terrain sampling');
  assert(parts.every((o) => o.matrixWorld.elements.every(Number.isFinite)));
  const parent = new T.Group();
  parent.add(root);
  model.dispose();
  model.dispose();
  assert(!parent.children.length);
  for (const count of resources.values()) assert.equal(count, 1, label + ' resource release');
}
console.log(
  'PASS 14 passenger rigs, native worlds, recapture tags, animated bounds, terrain contact, movement ownership and disposal',
);
