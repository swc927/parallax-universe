import assert from 'node:assert/strict';
import { Scene, Box3, Vector3 } from 'three';
import { tankLife, swimmer, swimmerKinds } from './src/tank-life.js';
import { reefKinds } from './src/reef-fish.js';

assert.equal(new Set(swimmerKinds).size, 16);
assert(reefKinds.every((k) => swimmerKinds.includes(k)));
assert.throws(() => swimmer({ kind: 'stone' }), /species/);
const records = swimmerKinds
  .filter((k) => !reefKinds.includes(k))
  .map((kind, i) => ({ id: 'a' + i, kind, seed: 1217 + 79 * i }));
records[5].length = 3.18;
const scene = new Scene();
const tank = tankLife(scene);
const first = tank.set(records, 'a0');
assert.equal(first.kind, 'whale');
assert(first.position.z > -8 && Math.abs(first.position.x) < 3);
assert.equal(tank.animals[5].length, 3.18);
const initial = tank.animals.map((a) => a.position.clone());
const box = new Box3(),
  size = new Vector3();
let time = 0;
const step = (frames) => {
  for (let i = 0; i < frames; i++) {
    time += 0.08;
    tank.update(0.08, time);
    for (const { root, position: p } of tank.animals) {
      assert(Math.abs(p.x) <= 28 && p.z <= -2 && p.z >= -33 && p.y >= 0.7 && p.y <= 15);
      assert(root.quaternion.toArray().every(Number.isFinite));
      if (i % 12 === 0) {
        box.setFromObject(root, true);
        assert(
          box.min.x >= -30 &&
            box.max.x <= 30 &&
            box.min.y >= 0 &&
            box.max.y <= 16 &&
            box.min.z >= -36 &&
            box.max.z <= -0.3,
          root.name + ' ' + JSON.stringify(box),
        );
        assert(box.getSize(size).length() > 0);
      }
    }
  }
};
step(150);
tank.animals.forEach((a, i) => assert(a.position.distanceTo(initial[i]) > 0.5));
const jelly = tank.animals[5];
const before = jelly.position.clone();
assert.equal(tank.focus(jelly.id), jelly);
assert(jelly.position.distanceTo(before) < 1e-5);
step(70);
assert(jelly.position.z > -4);
assert.equal(tank.focus('unavailable'), null);
const larger = Array.from({ length: 22 }, (_, i) => ({
  ...records[i % records.length],
  id: 'a' + i,
}));
tank.set(larger, 'a21');
assert.equal(tank.animals.length, 18);
assert(tank.animals.some((a) => a.id === 'a21'));
for (const r of larger) {
  assert.equal(tank.focus(r.id).id, r.id);
  step(3);
  assert.equal(scene.children.length, 18);
}
step(75);
tank.set([]);
assert.equal(tank.animals.length, 0);
assert.equal(scene.children.length, 0);
tank.dispose();
console.log(
  'PASS aquarium swim rigs, walk-side focus, animated turns, tank bounds, overflow selection and disposal',
);
