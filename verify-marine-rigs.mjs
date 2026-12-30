import assert from 'node:assert/strict';
import { Scene, Box3, Vector3 } from 'three';
import { marineRig } from './src/marine-rigs.js';

const scene = new Scene();
const kinds = ['shark', 'dolphin', 'whale', 'turtle'];
const profiles = new Set();
for (const [i, kind] of kinds.entries()) {
  const actor = marineRig(kind, 9);
  const { root, length } = actor;
  assert.equal(length, [3.5, 2.7, 13, 1.15][i]);
  const clone = marineRig(kind, 9);
  scene.add(root, clone.root);
  const { geometry, material } = root;
  assert(geometry.isBufferGeometry && material.isMeshStandardMaterial);
  assert(root.castShadow && root.receiveShadow);
  const { marineMark, position, normal, color } = geometry.attributes;
  assert.equal(marineMark.itemSize, 4);
  for (const attr of [normal, marineMark, color]) {
    assert.equal(attr.count, position.count);
    assert(attr.array.every(Number.isFinite));
  }
  assert(geometry.index.array.every((j) => j < position.count));
  assert(geometry.index.count < 72000);
  profiles.add(material.customProgramCacheKey());
  const rest = clone.root.geometry.attributes.position.array.slice();
  assert.deepEqual(position.array, rest);
  const box = new Box3().setFromObject(root, true);
  const extent = box.getSize(new Vector3());
  assert(Math.abs(extent.z - length) < length * 0.07);
  assert(extent.y < actor.height + 0.07);
  const flap = kind === 'turtle' ? 5 : kind === 'shark' ? 4 : 6;
  let peakX = 0,
    peakY = 0;
  const testIndices = [];
  for (let j = 0; j < marineMark.count; j++) {
    if (
      marineMark.getZ(j) === flap &&
      marineMark.getW(j) > 0.9 &&
      (kind === 'turtle' || marineMark.getX(j) > 0.92)
    )
      testIndices.push(j);
  }
  assert(testIndices.length > 2);
  for (let step = 1; step <= 90; step++) {
    actor.animate(0.05, step * 0.05, { speed: length * 0.41, alert: step < 45 ? 0.2 : 1, turn: 0 });
    for (const j of testIndices) {
      peakX = Math.max(peakX, Math.abs(position.getX(j) - rest[3 * j]));
      peakY = Math.max(peakY, Math.abs(position.getY(j) - rest[3 * j + 1]));
    }
  }
  if (kind === 'shark') assert(peakX > 0.09 * length && peakY === 0);
  else if (kind === 'turtle') assert(peakY > 0.29 * length);
  else assert(peakY > 0.065 * length && peakX === 0);
  // Bending one animal must leave all its neighbours' buffers untouched.
  actor.animate(0.08, 4.58, { speed: 6, alert: 1, turn: -1 });
  assert(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite));
  assert.deepEqual(clone.root.geometry.attributes.position.array, rest);
  let free = 0;
  geometry.addEventListener('dispose', () => free++);
  material.addEventListener('dispose', () => free++);
  actor.dispose();
  actor.dispose();
  clone.dispose();
  assert.equal(free, 2);
  assert.equal(scene.children.length, 0);
}
assert.equal(profiles.size, 4);
console.log(
  'PASS four marine rigs, profiles, fins and flukes, independent strokes, banking, material variants and disposal',
);
