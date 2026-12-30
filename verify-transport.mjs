import * as T from 'three';
import { localPilot } from './src/lowflight.js';
import { fieldLife } from './src/field-life.js';
import { lifeLedger } from './src/life-ledger.js';
import { passengerLabels } from './src/passenger.js';
import { catalog } from './src/catalog.js';
import { surfaceFrame } from './src/sphereflight.js';
import { tractorField } from './src/tractor.js';
import { galleryStep } from './src/habitat.js';
import assert from 'node:assert/strict';
const legacy = new Map([
  [
    'parallax-cargo-v1',
    JSON.stringify([
      ['Lake bird', 3],
      ['Stone', 3],
      ['bad data', 6],
    ]),
  ],
]);
const storage = { getItem: (k) => legacy.get(k), setItem: (k, v) => legacy.set(k, v) };
const before = lifeLedger(storage);
assert.equal(before.aboard.length, 3);
assert.equal(before.stones, 3);
assert.equal(new Set(before.aboard.map((r) => r.id)).size, 3);
assert.equal(lifeLedger(storage).aboard.length, 3);
const offline = lifeLedger({
  getItem: () => null,
  setItem: () => {
    throw Error('unavailable');
  },
});
offline.collect('Lake bird');
assert.equal(offline.aboard.length, 1);
assert(!offline.saved);
const pos = new T.Vector3(0, 1.66, 10.6);
for (let i = 0; i < 1500; i++) {
  galleryStep(pos, Math.atan2(pos.x, pos.z), Math.cos(i * 0.003), Math.sin(i * 0.042), 0.34);
  assert(Math.hypot(pos.x, pos.z) > 9.61 && Math.hypot(pos.x, pos.z) < 13.43);
  assert.equal(pos.y, 1.66);
}
let n = 0;
for (const b of catalog.filter((b) => b.site))
  for (const label of passengerLabels) {
    const store = new Map(),
      storage = { getItem: (id) => store.get(id), setItem: (id, v) => store.set(id, v) };
    const ledger = lifeLedger(storage);
    const r = ledger.collect(label);
    const env = new T.Scene(),
      craft = new T.Group();
    const tractor = tractorField(env);
    const site = {
      b,
      env,
      craft,
      tractor,
      registerSubject: (o) => tractor.register(o),
      unregisterSubject: (o) => tractor.unregister(o),
      era: 'lake',
      H: () => 0,
      isWater: () => false,
      clearance: () => 0,
    };
    const origin = surfaceFrame(b, 'lake');
    site.local = localPilot(site);
    site.local.start();
    site.local.anchor.y = 13;
    let field = fieldLife(site, origin, ledger);
    const { stage, point, error } = field.launch(r);
    assert(stage, error);
    assert(!field.launch(r).stage);
    const beam = {
      origin: site.local.anchor,
      direction: point.clone().sub(site.local.anchor).normalize(),
      angle: 0.4,
      range: 60,
    };
    const step = (dt, t) => {
      field.step(dt, t, 0.7);
      tractor.update(dt, site, beam);
    };
    step(0.02, 0.02);
    assert(!tractor.focus);
    for (let i = 1; i <= 32; i++) step(0.1, i * 0.1);
    assert(stage.arrived);
    field.dispose();
    const saved = lifeLedger(storage);
    field = fieldLife(site, origin, saved);
    step(0.1, 3.3);
    assert.equal(tractor.focus?.label, label);
    assert(tractor.absorb());
    for (let i = 1; i <= 28; i++) step(0.1, 3.3 + i * 0.1);
    const result = tractor.takePassenger();
    assert.equal(result?.id, r.id);
    const same = saved.collect(result.label, result.id);
    field.recall(same.id);
    assert.equal(same.origin, r.origin);
    assert.equal(same.id, r.id);
    assert(!saved.collect(result.label, result.id));
    assert.equal(saved.aboard.length, 1);
    assert.equal(saved.field.length, 0);
    field.dispose();
    tractor.dispose();
    assert.equal(env.children.length, 0);
    n++;
  }
console.log(
  'PASS',
  n,
  'all 14 labels and 11 worlds, original identity preserved, launch, no duplicates, save and restore, tractor recapture and cleanup.',
);
