import assert from 'node:assert/strict';
import * as T from 'three';
import { tractorField } from './src/tractor.js';
import { lifeLedger } from './src/life-ledger.js';

const env = new T.Scene(),
  local = { active: true };
const V = (...a) => new T.Vector3(...a);
const state = {
  local,
  H: (x, z) => (z > 11 && z < 14 ? 15 : 0),
  b: { i: 0 },
  buildingHit: (_p, n) => n.x < -0.88,
};
const beam = { origin: V(0, 6, 0), direction: V(0, -1, 0), range: 6, angle: 0.025 };
function actor(label, x, z, y = 1, flags = {}) {
  const o = new T.Group();
  o.userData.collectible = { label, radius: 0.41, offset: 0, ...flags };
  o.position.set(x, y, z);
  env.add(o);
  return o;
}
const oldData = new Map([
  [
    'parallax-life-v2',
    JSON.stringify({
      stones: 4,
      last: 1,
      entries: [
        {
          label: 'Dune strider',
          id: '001',
          seed: 22,
          place: { world: 'earth', era: 'lake', lat: 2, lon: 2 },
        },
      ],
    }),
  ],
]);
let writes = 0;
const storage = {
  getItem: (k) => oldData.get(k),
  setItem: (k, v) => {
    oldData.set(k, v);
    writes++;
  },
};
const ledger = lifeLedger(storage);
const returning = actor('Dune strider', -3, -9);
returning.userData.travellerId = '001';
const inRange = [
  returning,
  actor('Lake bird', 7, 1, 15),
  actor('Explorer', 7, 5, 1, { person: true }),
  actor('Survey probe', 57, 7, 1, { item: true }),
  actor('Lake bird', 8, 2, 14),
];
const excluded = [
  actor('Lake bird', 61, 0),
  actor('Lake bird', -32, 0),
  actor('Visitor', 0, 29),
  actor('Resident', 6, 2),
  actor('Lake bird', 2, 4),
];
excluded[3].visible = false;
excluded[4].userData.inTransit = true;
// Stress a larger pickup than the old stone cache could hold. The last two
// slots are a large fixed boulder and a loose stone submerged in water.
const n = 269;
const rocks = new T.InstancedMesh(new T.IcosahedronGeometry(), new T.MeshStandardMaterial(), n + 2);
rocks.userData.response = 'rock';
for (let i = 0; i < rocks.count; i++) {
  const size = i === n ? 2 : 0.2;
  rocks.setMatrixAt(
    i,
    new T.Matrix4()
      .makeScale(size, size, size)
      .setPosition(2 + (i % 19), i === n + 1 ? -2 : 0, -4 - Math.floor(i / 19)),
  );
  rocks.setColorAt(i, new T.Color(0.2, 0.4, 0.6));
}
env.add(rocks);
const field = tractorField(env);
const scan = () => field.update(0.04, state, beam);
const size = n + inRange.length;
scan();
assert.equal(field.count, size);
assert(!field.focus && !field.absorb());
assert(field.absorbAll());
assert(!field.absorbAll());
assert.equal(env.getObjectByName('Airborne stones').count, n);
field.update(2.5, state, beam);
assert(field.progress > 0.9 && field.progress < 1);
assert(inRange.every((o) => o.userData.capturing && !o.visible));
assert(excluded.every((o) => !o.userData.capturing));
assert(!field.takePassenger());
field.update(0, state, null);
const mask = rocks.geometry.getAttribute('extracted');
assert(mask.array.every((x) => x === 0));
assert(inRange.every((o) => o.visible && !o.userData.capturing));
assert(!field.busy && !field.takePassenger());
assert(!env.getObjectByName('Tractor sweep'));
assert(!env.getObjectByName('Airborne stones'));
scan();
assert(field.absorbAll());
const fresh = actor('Visitor', 1, 0);
field.register(fresh);
beam.origin.x = 2;
field.update(1.4, state, beam);
assert.equal(field.count, size);
field.update(1.4, state, beam);
assert(!field.busy);
assert(inRange.every((o) => o.userData.captured && !o.visible));
assert(excluded.every((o) => !o.userData.captured));
assert.equal(
  mask.array.reduce((a, b) => a + b, 0),
  n,
);
const result = field.takeGroup();
assert.equal(result.length, size);
assert(!field.takePassenger() && !field.takeGroup().length);
const { animals, total } = ledger.collectMany(result);
assert.equal(total, size);
assert.equal(writes, 1);
assert.equal(animals.length, 3);
const saved = lifeLedger(storage);
assert.equal(saved.stones, 4 + n);
assert.equal(saved.aboard.length, 3);
assert.equal(saved.aboard.find((r) => r.id === '001').seed, 22);
assert(!saved.field.length);
assert.deepEqual(saved.items, [['Survey probe', 1]]);
assert.deepEqual(saved.crew, [['Explorer', 1]]);
assert.equal(saved.collectMany([{ label: 'Dune strider', id: '001' }]).total, 0);
scan();
// The ship moved 2 m. The first excluded subject is now in range too.
assert.equal(field.count, 2);
assert(field.absorbAll());
field.dispose();
assert(fresh.visible && !fresh.userData.capturing);
assert(!rocks.geometry.getAttribute('extracted'));
console.log(
  'PASS',
  size,
  'simultaneous targets, obstacles, altitude, cancellation, mixed save, ID, late arrivals, masks and cleanup',
);
