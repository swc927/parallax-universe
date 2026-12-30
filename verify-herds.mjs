import assert from 'node:assert/strict';
import { Group, Scene, Vector3 } from 'three';
import { alienLife } from './src/aliens.js';
import { catalog } from './src/catalog.js';
import { cretaceous } from './src/cretaceous.js';
import { random } from './src/space.js';
import { tractorField } from './src/tractor.js';

// Only the conifer needle texture needs a canvas in the headless motion test.
globalThis.document = {
  createElement(type) {
    assert.equal(type, 'canvas');
    return { getContext: () => ({ beginPath() {}, moveTo() {}, lineTo() {}, stroke() {} }) };
  },
};
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
let total = 0;
for (const b of catalog.filter((world) => world.site)) {
  const env = new Scene();
  const earth = b.id === 'earth';
  const craft = new Group();
  const origin = craft.position.set(0, 31, 0);
  const H = (x, z) => {
    if (b.giant) return 0;
    if (earth && x > 160 && x < 355) return -3;
    return 0.12 * Math.sin(0.5 * x) * Math.cos(0.13 * z);
  };
  const state = { b, H, craft, local: { active: true, hdg: 0 } };
  const { fly, update, clearance } = earth
    ? cretaceous(env, H, random(830))
    : alienLife(env, b, H, random(103 + b.i));
  state.clearance = clearance || (() => 0);
  const animate = (t, dt = 1 / 30) => (earth ? update(dt, t, 1, state) : fly(t, dt, 1, state));
  const animals = [];
  env.traverse((o) => {
    if (o.userData.collectible) animals.push(o);
  });
  const count = earth ? 39 : 18;
  assert.equal(animals.length, count, b.id);
  if (earth) {
    for (const [label, n] of [
      ['Yutyrannus', 1],
      ['Psittacosaurus', 20],
      ['Confuciusornis', 18],
    ]) {
      assert.equal(animals.filter((o) => o.userData.collectible.label === label).length, n);
    }
  } else {
    assert.equal(new Set(animals.map((o) => o.children[0].geometry)).size, 1);
    assert.equal(new Set(animals.map((o) => o.children[0].material)).size, 3);
  }
  const initial = animals.map((o) => o.position.clone());
  // The overhead approach starts far from the fixed landing coordinates.
  state.arrivalAnchor = origin.clone();
  origin.set(-260, 358, 260);
  for (let i = 1; i <= 60; i++) animate(i / 30);
  assert(animals.every((o) => distance(o.position, state.arrivalAnchor) < 42));
  assert(animals.filter((o, i) => distance(o.position, initial[i]) > 0.15).length >= count / 2);
  origin.copy(state.arrivalAnchor);
  delete state.arrivalAnchor;
  const beam = { origin, direction: new Vector3(0, -1, 0), range: 60, angle: 0.32 };
  const field = tractorField(env);
  field.update(0, state, beam);
  assert.equal(field.count, count, b.id);
  assert(field.absorbAll());
  const locked = animals.map((o) => o.position.clone());
  origin.set(430, 130, 0);
  animate(2.8);
  assert(animals.every((o, i) => !o.visible && o.position.equals(locked[i])));
  field.update(0.1, state, null);
  assert(animals.every((o) => o.visible && !o.userData.captured));
  assert.equal(field.takeGroup().length, 0);
  origin.set(0, 31, 0);
  field.update(0, state, beam);
  assert(field.absorbAll());
  for (let i = 0; i < 100; i++) {
    animate(3 + i / 30);
    field.update(1 / 30, state, beam);
  }
  assert.equal(field.takeGroup().length, count);
  total += count;
  assert(animals.every((o) => !o.visible && o.userData.captured));
  assert.equal(field.count, 0);
  assert(!field.absorbAll());
  origin.set(0, 120, 0);
  animate(8);
  assert(
    animals.every((o) => !o.visible),
    'Ascending in place must not generate a new group',
  );
  if (earth) {
    origin.set(250, 30, 0);
    animate(9);
    assert(animals.every((o) => !o.visible || o.userData.collectible.label === 'Confuciusornis'));
  }
  origin.set(600, 12, 34);
  animate(10);
  animate(11);
  const advanced = animals.filter((o) => o.visible);
  assert.equal(advanced.length, earth ? 21 : 12, b.id);
  for (const o of advanced) {
    assert(distance(o.position, origin) < 90);
    assert(distance(o.position, origin) > 24);
    assert(o.position.y > -0.5);
    assert(!o.userData.captured);
  }
  field.dispose();
}
console.log(
  'PASS',
  total,
  'moving animals across 11 sites, group lift, cancellation, dry land and repopulation after travel',
);
