import assert from 'node:assert/strict';
import * as T from 'three';
import { catalog } from './src/catalog.js';
import { itemLabels, scatterObjects } from './src/scattered.js';
import { tractorField } from './src/tractor.js';

const seen = new Set();
let sessions = 0;
function visit(b, options = {}) {
  const env = new T.Scene(),
    craft = new T.Group();
  craft.position.set(0, 11, 0);
  const H = (x, z) =>
    options.openWater ? -54 : b.giant ? 0 : 0.12 * Math.sin(x * 0.4) + 0.08 * Math.cos(z * 0.3);
  const state = {
    craft,
    local: { active: true },
    H,
    b,
    clearance: (x, z) => (x > 4 && x < 9 && z > -6 && z < -2 ? 4 : 0),
  };
  const update = scatterObjects(env, b, H, options);
  const beam = {
    origin: craft.position.clone(),
    direction: new T.Vector3(0, -1, 0),
    range: 60,
    angle: 0.45,
  };
  // Register first to also exercise a beam that starts before the terrain is ready.
  const field = tractorField(env);
  const objects = env.children.filter((m) => m.userData.collectible?.item);
  update(0.02, 0, state);
  const live = objects.filter((m) => m.visible);
  assert(live.length >= (b.giant ? 16 : 40), b.id);
  assert(live.filter((m) => m.position.length() < 23).length >= 12);
  const labels = new Set(live.map((m) => m.name));
  assert(labels.size >= 3, b.id);
  for (const m of live) {
    const { x, y, z } = m.position;
    if (b.giant) assert(Math.hypot(x, z) < 25.4);
    assert.equal(state.clearance(x, z), 0);
    if (options.openWater) assert(Math.abs(y + 1.15) < 0.15);
    else assert.equal(y, H(x, z));
    const { label, radius, offset } = m.userData.collectible;
    assert.equal(label, m.name);
    assert(itemLabels.includes(label) && radius > 0 && Number.isFinite(offset));
    if (options.early) assert(['Egg clutch', 'Amber', 'Conifer cone'].includes(label));
    if (options.city && options.era !== 'modern')
      assert(['Timber chest', 'Glazed jar', 'Market basket'].includes(label));
    if (!seen.has(label)) {
      seen.add(label);
      assert(m.geometry.index.count > 250);
      for (const name of ['position', 'normal', 'color', 'finish'])
        assert(m.geometry.attributes[name].array.every(Number.isFinite));
    }
  }
  const first = live[0],
    base = first.position.clone();
  update(0.05, 0.25, state);
  if (options.openWater) assert(first.position.y !== base.y);
  field.update(0.02, state, beam);
  const total = field.count;
  assert(total >= 14 && field.absorbAll());
  assert(first.userData.capturing && !first.visible);
  const atLift = first.position.clone();
  craft.position.x = 480;
  update(0.02, 0.3, state);
  assert(first.position.equals(atLift));
  field.update(0.4, state, null);
  assert(first.visible && !first.userData.capturing);
  craft.position.x = 0;
  update(0.01, 0.32, state);
  field.update(0.01, state, beam);
  assert.equal(field.count, total);
  assert(field.absorbAll());
  field.update(4, state, beam);
  assert.equal(field.takeGroup().length, total);
  update(0.01, 4.1, state);
  assert(!first.visible && first.userData.captured);
  craft.position.set(480, 12, -480);
  update(0.01, 4.2, state);
  const next = objects.filter((m) => m.visible);
  assert(next.length >= 16);
  for (const m of next) {
    assert(Math.hypot(m.position.x - 480, m.position.z + 480) < (b.giant ? 25.4 : 122));
    assert(!m.userData.captured);
  }
  craft.position.set(0, 11, 0);
  update(0.01, 4.3, state);
  field.update(0.01, state, beam);
  assert(!first.visible && !field.count, 'No double collection on returning to the same area');
  field.dispose();
  env.traverse((m) => {
    m.geometry?.dispose();
    m.material?.dispose();
  });
  sessions++;
}
for (const b of catalog.filter((b) => b.site)) visit(b);
for (const era of ['han', 'tang', 'song', 'ming', 'qing', 'modern'])
  visit(catalog[0], { city: true, era });
visit(catalog[0], { early: true, era: 'jehol' });
visit(catalog[0], { openWater: true });
assert.deepEqual([...seen].sort(), [...itemLabels].sort());
console.log(
  'PASS',
  seen.size,
  'loose items across',
  sessions,
  'sites and eras, ground contact, buoyancy, station bounds, sweep, cancellation, streaming and return',
);
