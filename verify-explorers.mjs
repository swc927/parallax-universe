import assert from 'node:assert/strict';
import * as T from 'three';
import { catalog } from './src/catalog.js';
import { random, tex } from './src/space.js';
import { china, dynasties } from './src/dynasties.js';
import { expeditionCrew } from './src/explorers.js';
import { lifeLedger } from './src/life-ledger.js';
import { tractorField } from './src/tractor.js';

const all = (scene, accepts) => {
  const out = [];
  scene.traverse((o) => {
    if (accepts(o)) out.push(o);
  });
  return out;
};
const walkers = (scene) => all(scene, (o) => o.userData.collectible?.person);
const parked = (scene) =>
  all(scene, (o) => o.isInstancedMesh).reduce((n, mesh) => {
    for (let i = 0; i < mesh.count; i++) if (mesh.instanceMatrix.array[i * 16 + 13] < -9000) n++;
    return n;
  }, 0);

function sweep(scene, state, step, label) {
  const people = walkers(scene);
  assert(people.every((o) => o.visible && o.userData.collectible.label === label));
  const field = tractorField(scene);
  const beam = {
    origin: new T.Vector3(0, 19, -7),
    direction: new T.Vector3(0, -1, 0),
    angle: 0.45,
  };
  const start = parked(scene);
  for (const abort of [true, false]) {
    field.update(0, state, beam);
    assert(field.count >= people.length);
    assert(field.absorbAll());
    assert(people.every((o) => !o.visible));
    const lifts = scene.children.filter((o) => o.name === 'Tractor lift');
    assert(lifts.length >= people.length);
    const moments = lifts.map((o) => new T.Box3().setFromObject(o));
    for (const p of people) {
      const point = p.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, 0.7, 0));
      assert(
        moments.some(
          (box) =>
            box.containsPoint(point) && box.max.y - box.min.y > 1.3 && box.max.y - box.min.y < 2.4,
        ),
        'Pose missing from tractor',
      );
    }
    step();
    field.update(0.7, state, beam);
    assert(parked(scene) > start + people.length * 24);
    field.update(3, state, abort ? null : beam);
    if (abort) assert.equal(parked(scene), start, 'Restore immediately on cancellation');
    step();
    const cargo = field.takeGroup();
    if (abort) {
      assert.equal(parked(scene), start);
      assert.equal(cargo.length, 0);
      assert(people.every((o) => o.visible));
    } else {
      assert(parked(scene) > start + people.length * 24);
      assert(people.every((o) => !o.visible && o.userData.captured));
      const bytes = new Map();
      const storage = { getItem: (k) => bytes.get(k), setItem: (k, v) => bytes.set(k, v) };
      const ledger = lifeLedger(storage);
      ledger.collectMany(cargo);
      assert.deepEqual(lifeLedger(storage).crew, [[label, people.length]]);
      assert.equal(ledger.aboard.length, 0);
    }
  }
  field.dispose();
}

let total = 0;
for (const b of catalog.filter((q) => q.site)) {
  const scene = new T.Scene(),
    wildlife = new T.Group();
  scene.add(wildlife);
  const floor = b.giant ? () => 0 : (x, z) => 0.12 * Math.cos(z * 0.19) + 0.09 * Math.sin(x * 0.49);
  const update = expeditionCrew(scene, b, floor, { wildlife });
  const people = walkers(scene);
  const state = { craft: new T.Group(), local: { active: true }, H: floor, b, clearance: () => 0 };
  state.craft.position.set(0, 6, 0);
  assert.equal(people.length, 12);
  assert(all(scene, (o) => o.isInstancedMesh).length <= 5);
  const before = people.map((o) => o.position.clone());
  for (let i = 0; i < 95; i++) {
    update(1 / 30, i / 30, state);
    for (const p of people) {
      const { x, y, z } = p.position;
      assert.equal(y, floor(x, z));
      assert(p.visible && (!b.giant || Math.hypot(x, z) < 25.4));
      for (const q of people) if (q !== p) assert(p.position.distanceTo(q.position) > 0.8);
    }
  }
  assert(people.filter((o, i) => o.position.length() - before[i].length() > 2).length > 6);
  if (b.i) {
    wildlife.visible = false;
    const pose = people[0].position.clone();
    update(0.1, 4, state);
    assert(pose.equals(people[0].position));
    wildlife.visible = true;
  }
  sweep(scene, state, () => update(1 / 30, 5, state), b.i ? 'Explorer' : 'Visitor');
  update(1 / 30, 8, state);
  assert(people.every((p) => !p.visible));
  state.craft.position.x = b.giant ? 480 : 275;
  update(1 / 30, 9, state);
  assert(people.every((p) => p.visible && p.position.distanceTo(state.craft.position) < 80));
  total += people.length;
}
const earth = catalog[0];
for (const options of [{ early: true }, { openWater: true }, { city: true }, { era: 'jehol' }]) {
  const scene = new T.Scene();
  expeditionCrew(scene, earth, () => 0, options)(1 / 30, 0);
  assert.equal(walkers(scene).length, 0);
}
const shore = new T.Scene();
const water = (x, z) => (z < -7 ? -2 : 0);
const update = expeditionCrew(shore, earth, water, { region: { shore: true } });
for (let i = 0; i < 100; i++) {
  update(1 / 30, i / 30, { craft: { position: new T.Vector3(0, 2, 0) }, local: { active: true } });
  for (const q of walkers(shore)) if (q.visible) assert(q.position.y === 0);
}

// The scene only uses the canvas to draw a tree texture. Stand in for the
// browser for this CPU check of the real crowd and instanced city geometry.
for (const id of [
  'brick',
  'brickN',
  'wall',
  'wallN',
  'roof',
  'roofN',
  'paper',
  'door',
  'transom',
  'paving',
  'pavingN',
  'stone',
  'stoneN',
  'wood',
  'woodN',
  'glass',
  'night',
  'day',
])
  tex['city' + id] = new T.Texture();
const ctx = new Proxy({}, { get: () => () => {} });
globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
const counts = [];
for (const era of dynasties) {
  const scene = new T.Scene();
  const state = { craft: new T.Group(), local: { active: true }, b: earth, H: () => 0 };
  const city = china(scene, state.H, random(975), era.id);
  state.craft.position.set(0, 4, -8);
  const people = walkers(scene);
  counts.push(people.length);
  assert(people.length >= 16);
  sweep(
    scene,
    state,
    () => city.update(1 / 30, 1, 1, state),
    era.id === 'modern' ? 'Visitor' : 'Resident',
  );
  city.dispose();
}
delete globalThis.document;
console.log(
  'PASS',
  total,
  'expedition and lakeside walkers on 11 worlds, city counts',
  counts.join('/'),
  'walking, avoidance, capture poses, abort, cargo reload and fresh crews on distant patches',
);
