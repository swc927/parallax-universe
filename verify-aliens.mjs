import * as T from 'three';
import assert from 'node:assert/strict';
import { alienLife } from './src/aliens.js';
import { random } from './src/space.js';
import { catalog } from './src/catalog.js';

const names = new Set();
const profiles = new Set();
const paths = new Set();
const H = (x, z) => Math.sin(x * 0.31) * 0.12 + Math.cos(z * 0.29) * 0.09;
for (const b of catalog.filter((b) => b.site && b.i !== 0)) {
  const scene = new T.Scene();
  const { wildlife, fly, species } = alienLife(scene, b, H, random(34 + b.i));
  names.add(species);
  assert(wildlife.visible && wildlife.parent === scene && wildlife.children.length >= 4);
  assert.match(wildlife.name, /imagined/i);
  const [first, second] = wildlife.children;
  assert(
    first.position.z < 0 && second.position.z < 0 && first.position.x < 0 && second.position.x > 0,
  );
  const shapes = [];
  first.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry;
    assert(g.attributes.bio && g.attributes.color && g.attributes.normal);
    assert(g.attributes.position.array.every(Number.isFinite));
    assert(g.attributes.normal.array.every(Number.isFinite));
    assert(g.attributes.bio.array.some((x) => x > 0) || o.userData.part !== 0);
    shapes.push(g.attributes.position.count);
  });
  profiles.add(shapes.join(','));
  const before = first.position.clone();
  const trigger = { point: before.clone().addScalar(1), age: 0 };
  const state = { craft: new T.Group(), local: { active: true, hdg: 0 }, scare: trigger };
  state.craft.position.copy(trigger.point);
  for (let i = 0; i < 120; i++) {
    trigger.age = i / 60;
    fly(i / 60, 1 / 60, 0.4, state);
    scene.updateMatrixWorld();
    for (const o of wildlife.children) {
      assert(o.userData.collectible.radius > 0 && o.userData.collectible.label === species);
      assert(o.matrixWorld.elements.every(Number.isFinite));
    }
  }
  assert(first.position.distanceTo(trigger.point) > before.distanceTo(trigger.point) + 3);
  paths.add(first.position.distanceTo(before).toFixed(2));
  first.userData.captured = true;
  state.craft.position.set(300, 14, -321);
  const frozen = first.position.clone();
  fly(2.1, 0.05, 1, state);
  assert(!first.visible && frozen.equals(first.position));
  assert(second.position.distanceTo(state.craft.position) < 75);
  wildlife.visible = false;
  const hidden = second.position.clone();
  fly(3, 0.1, 1, state);
  assert(hidden.equals(second.position));
  scene.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
  });
}
assert.equal(names.size, 10);
assert.equal(profiles.size, 10);
assert(paths.size >= 2);
console.log(
  'PASS ten imagined species, distinct anatomy, creature IDs, alert movement, relocation, capture and visibility',
);
