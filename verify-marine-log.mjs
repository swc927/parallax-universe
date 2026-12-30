import assert from 'node:assert/strict';
import { Object3D, Scene, Vector3 } from 'three';
import { seaKey, marineLog } from './src/marine-log.js';
import { seaTransfer } from './src/sea-transfer.js';
import { swimmerKinds } from './src/tank-life.js';
const water = { world: 'earth', lat: 23, lon: 179.9999, depth: 6.5, trench: false, era: 'lake' };
const animal = { kind: 'whale', name: 'Humpback whale', seed: 329, length: 13 };
let saved,
  writes = 0;
const storage = {
  getItem(k) {
    assert.equal(k, seaKey);
    return saved;
  },
  setItem(k, data) {
    assert.equal(k, seaKey);
    writes++;
    saved = data;
  },
};
const world = {
  scene: new Scene(),
  trench: false,
  drive: { position: new Vector3(0, -6, 0), offset: new Vector3(), brake() {} },
  local: { H: () => -20 },
};
const log = marineLog(swimmerKinds, storage);
const setup = () =>
  seaTransfer(world, {
    body: { id: 'earth', i: 0, r: 6371 },
    frame: water,
    log,
    era: 'lake',
    notify() {},
    arrived(a) {
      world.target = a;
    },
    chosen(id) {
      assert(id > 0);
    },
  });
const transfer = setup();
const record = (id, x) => {
  const root = new Object3D();
  root.position.set(x, -6, 0);
  return { ...animal, seed: id, root, position: root.position };
};
const pack = [record(18, 16), record(42, -7), record(82, -60)];
Object.defineProperty(world, 'animals', {
  get() {
    return transfer.showNative(pack).concat(transfer.guests);
  },
});
world.nearest = () => world.animals[0];
assert.equal(transfer.nearby().length, 2);
transfer.absorb(true);
transfer.update(0.5, 0.5, null);
assert.equal(log.aboard.length, 0);
transfer.cancel();
assert(pack.every((a) => a.root.visible));
assert.equal(writes, 0);
transfer.absorb(true);
transfer.absorb(true);
transfer.update(3, 3, null);
assert.equal(writes, 1);
assert.equal(log.aboard.length, 2);
assert.equal(world.animals.length, 1);
assert(log.aboard.some((r) => r.source.lon < 0));
const first = log.aboard[0];
const reload = () => marineLog(swimmerKinds, storage);
assert.deepEqual(reload().aboard, log.aboard);
assert.equal(log.place([{ id: first.id, at: { ...water, world: 'mars' } }]).length, 0);
assert.equal(log.place([{ id: first.id, at: { ...water, depth: Infinity } }]).length, 0);
assert.equal(transfer.release([first, first], 0), '');
transfer.cancel();
assert.equal(writes, 1);
assert.equal(world.scene.children.length, 0);
assert.equal(transfer.release([first, first], 0), '');
transfer.update(3, 6, null);
assert.equal(writes, 2);
assert.equal(log.released.length, 1);
assert.equal(log.aboard.length, 1);
assert.equal(transfer.guests.length, 1);
assert.equal(world.target.id, first.id);
transfer.shift(-512, 0);
world.drive.position.x -= 512;
world.drive.offset.x += 512;
transfer.update(0.05, 6.05, null);
assert.equal(transfer.guests.length, 1);
transfer.absorb();
transfer.update(3, 9.05, null);
assert.equal(writes, 3);
assert.equal(log.released.length, 0);
assert.equal(transfer.guests.length, 0);
assert.deepEqual(
  reload().aboard.find((r) => r.id === first.id),
  first,
);
transfer.dispose();
assert.equal(world.scene.children.length, 0);
const blocked = marineLog(swimmerKinds, {
  getItem() {
    throw Error('disabled');
  },
  setItem() {
    throw Error('disabled');
  },
});
blocked.collect([{ animal, source: water }]);
assert.equal(blocked.saved, false);
assert.equal(blocked.aboard.length, 1);
saved = JSON.stringify([
  null,
  {},
  first,
  first,
  { ...first, id: 57, kind: 'unknown' },
  { ...first, id: 41, name: '<bad>' },
]);
assert.deepEqual(reload().aboard, [first]);
console.log(
  'PASS marine storage, cancelled and repeated transfers, IDs, geographic rebasing, invalid records and session fallback',
);
