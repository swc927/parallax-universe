import assert from 'node:assert/strict';
import { Group, Scene, Vector3 } from 'three';
import { lifeLedger } from './src/life-ledger.js';
import { fieldLife } from './src/field-life.js';
import { tractorField } from './src/tractor.js';
import { localPilot } from './src/lowflight.js';
import { surfaceFrame } from './src/sphereflight.js';
import { catalog } from './src/catalog.js';

const key = 'parallax-life-v2';
const old = JSON.stringify({
  counts: { Resident: 2, Explorer: 1, Visitor: 1, 'Sample flask': 4 },
  entries: [{ id: '024', seed: 123, label: 'Dune strider' }],
  stones: 5,
});
let disk = old,
  writes = 0,
  blocked = true;
const storage = {
  getItem: (k) => (k === key ? disk : null),
  setItem(k, value) {
    assert.equal(k, key);
    if (blocked) throw Error('Storage unavailable');
    disk = value;
    writes++;
  },
};
// A failed migration leaves the original intact. Reopening it gives the same identities.
const failed = lifeLedger(storage);
assert(!failed.saved && failed.passengers.length === 4);
assert.equal(disk, old);
blocked = false;
let ledger = lifeLedger(storage);
assert(ledger.saved);
assert.deepEqual(ledger.occupants, failed.occupants);
assert.deepEqual(ledger.crew, [
  ['Explorer', 1],
  ['Visitor', 1],
  ['Resident', 2],
]);
assert.equal(ledger.stones, 5);
assert.deepEqual(JSON.parse(disk).counts, { 'Sample flask': 4 });
assert.deepEqual(lifeLedger(storage).occupants, ledger.occupants);
assert.equal(writes, 1);
assert.equal(ledger.aboard[0].seed, 123);
assert(ledger.passengers.every((r) => r.person && +r.id > 24));
const look = 0xe27814 * 64 + 6;
const [resident] = ledger.collectMany([{ label: 'Resident', look }], 'earth', 'qing').passengers;
ledger.collectMany([{ label: 'Explorer', look: 0 }], 'mars');
const original = lifeLedger(storage).occupants;
assert.deepEqual(original, ledger.occupants);
assert.equal(new Set(original.map((r) => r.id)).size, 7);
assert.equal(original.at(-1).look, 0);
assert.equal(resident.era, 'qing');

// Reject the entire move if even the final row is stale, duplicated or invalid.
const place = { world: 'moon', era: '', lat: 1, lon: 2 };
const good = { record: resident, place };
const record = ledger.aboard[0];
for (const bad of [
  good,
  { record: { ...record }, place },
  { record, place: { ...place, lon: 181 } },
])
  assert(!ledger.moveMany([good, bad]));
assert(!ledger.moveMany([]));
assert.deepEqual(ledger.occupants, original);
assert.equal(writes, 3);

const b = catalog.find((body) => body.id === 'moon');
const env = new Scene(),
  tractor = tractorField(env);
const site = {
  b,
  env,
  tractor,
  craft: new Group(),
  H: () => 0,
  clearance: () => 0,
  isWater: () => false,
  registerSubject: tractor.register,
  unregisterSubject: tractor.unregister,
};
site.local = localPilot(site);
site.local.start();
site.local.anchor.y = 9;
const origin = surfaceFrame(b);
let field = fieldLife(site, origin, ledger);
const all = ledger.occupants;
const launch = field.launchAll(all);
assert.equal(launch.remaining, 0, launch.error);
assert.equal(writes, 4);
assert.equal(ledger.field.length, original.length);
assert(ledger.field.every((r) => r.place.world === b.id));
assert(field.launchAll(all).error);
for (let i = 1; i <= 50; i++) field.step(0.1, i / 10, 1);
assert(launch.group.every((row) => row.stage.arrived));
field.dispose();

// Replay the stored positions, including old people with no look or capture metadata.
ledger = lifeLedger(storage);
field = fieldLife(site, origin, ledger);
field.step(0, 0, 1);
assert.equal(site.released.size, original.length);
for (const r of original.filter((r) => r.person)) {
  const root = site.released.get(r.id).root;
  assert.equal(root.userData.travellerId, r.id);
  assert.equal(root.userData.collectible.look, r.look ?? r.seed % 12);
}
const beam = { origin: site.local.anchor, direction: new Vector3(0, -1, 0), angle: 0.4, range: 60 };
tractor.update(0.1, site, beam);
assert.equal(tractor.count, original.length);
assert(tractor.absorbAll());
for (let i = 0; i < 50; i++) tractor.update(0.1, site, beam);
const batch = tractor.takeGroup();
assert.equal(ledger.collectMany([{ id: resident.id, label: 'Explorer' }]).total, 0);
blocked = true;
const recovered = ledger.collectMany([...batch, ...batch], 'moon');
assert.equal(recovered.passengers.length, 6);
assert.equal(recovered.animals.length, 1);
assert.equal(ledger.collectMany(batch).total, 0);
assert.deepEqual(ledger.occupants, original);
assert(!ledger.saved);
assert.equal(lifeLedger(storage).field.length, original.length);
blocked = false;
ledger.collect('Stone');
assert(ledger.saved && writes === 5);
assert.deepEqual(lifeLedger(storage).occupants, original);
for (const r of ledger.occupants) field.recall(r.id);
field.step(0.1, 1, 1);
assert.equal(site.released.size, 0);
field.dispose();
tractor.dispose();
assert.equal(env.children.length, 0);
console.log(
  'PASS crew migration, atomic validation, mixed release, replay, recapture and save recovery',
);

const extra = lifeLedger(null);
assert.equal(extra.collectMany([null, { label: 'Explorer' }, null]).total, 1);
assert.equal(extra.moveMany([null]), false);
assert.equal(extra.passengers.length, 1);
