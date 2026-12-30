import assert from 'node:assert/strict';
import { Scene, Group, Vector3 } from 'three';
import { catalog } from './src/catalog.js';
import { localPilot } from './src/lowflight.js';
import { reintroduction, releaseGroup } from './src/reintroduction.js';
import { tractorField } from './src/tractor.js';

const worlds = catalog.filter((b) => b.site);
const passengers = Array.from({ length: 55 }, (_, i) => ({
  id: String(i + 1),
  label: i < 12 ? ['Resident', 'Explorer', 'Visitor'][i % 3] : 'Dune strider',
  seed: 1 + i * 1039,
  person: i < 12,
  look: i % 12,
  origin: 'mars',
  era: 'qing',
}));
function makeSite(id) {
  const b = worlds.find((w) => w.id === id),
    craft = new Group(),
    env = new Scene();
  env.add(craft);
  const site = { b, craft, env, H: () => 0, clearance: () => 0, isWater: () => false };
  site.local = localPilot(site);
  craft.position.copy(site.local.anchor);
  return site;
}
const gestures = {
  earth: 'scan',
  moon: 'balance',
  mercury: 'shield',
  mars: 'inspect',
  venus: 'inspect',
  jupiter: 'brace',
  saturn: 'balance',
  uranus: 'shiver',
  neptune: 'brace',
  proximab: 'scan',
  trappiste: 'balance',
};
const responses = new Set();
for (const { id, giant } of worlds) {
  const site = makeSite(id);
  const { placements } = releaseGroup(site, passengers);
  assert.equal(placements.length, 55, id);
  assert(placements[0].point.z < 0);
  for (const [i, { point }] of placements.entries()) {
    assert(point.length() < 31.001);
    if (giant) assert(site.local.padDistance(point.x, point.z) < 26);
    for (let j = 0; j < i; j++) assert(placements[j].point.distanceTo(point) > 1.16);
  }
  for (const { point, record } of placements.slice(0, 3)) {
    const stage = reintroduction(site, record, point),
      { root } = stage;
    assert.equal(stage.protected, id !== 'earth');
    assert.equal(root.userData.collectible.label, record.label);
    let height = 0,
      dist = 0;
    for (let i = 1; i <= 110; i++) {
      stage.update(0.1, i * 0.1, 0.9);
      if (i === 31) {
        assert.equal(stage.gesture, gestures[id], id);
        responses.add(stage.reaction);
      }
      if (i < 31) continue;
      const p = root.position;
      assert(Number.isFinite(p.x + p.y + p.z + root.rotation.y));
      assert(p.y >= 0);
      height = Math.max(height, p.y);
      dist = Math.max(dist, p.distanceTo(point));
    }
    assert(dist > 0.5, id);
    if (id === 'moon') assert(height > 0.22);
    if (id === 'earth') assert.equal(height, 0);
    site.scare = { point: root.position.clone(), age: 0.1 };
    stage.update(0.1, 11.1);
    assert.equal(stage.gesture, 'run');
    site.scare = null;
    stage.dispose();
  }
  assert.equal(site.env.children.length, 1);
}
assert.equal(responses.size, worlds.length);
for (const [id, day, snow, gesture, reaction] of [
  ['earth', 1, false, 'shield', /rain/],
  ['earth', 1, true, 'shiver', /snow/],
  ['mercury', 0.1, false, 'shiver', /night/],
  ['mars', 1, false, 'shield', /dust/],
  ['jupiter', 1, false, 'brace', /thunder/],
]) {
  const site = makeSite(id);
  site.weather = true;
  site.snow = snow;
  const stage = reintroduction(site, passengers[0], new Vector3(0, 0, -10));
  for (let i = 1; i <= 30; i++) stage.update(0.1, i * 0.1, day);
  assert.equal(stage.gesture, gesture);
  assert.match(stage.reaction, reaction);
  stage.dispose();
}

const s = makeSite('earth');
s.isWater = () => true;
assert(releaseGroup(s, passengers).error);
s.isWater = (x, z) => Math.hypot(x, z + 10) > 4;
const partial = releaseGroup(s, passengers).placements;
assert(partial.length > 0 && partial.length < 12);
assert(partial.every(({ point }) => !s.isWater(point.x, point.z)));
s.isWater = () => false;
s.buildingHit = () => true;
assert(releaseGroup(s, passengers).error);
s.buildingHit = (_, dir) => dir.z < 0;
assert(releaseGroup(s, passengers).placements.every(({ point }) => point.z > 0));
s.local.active = true;
s.local.height = 40;
assert.match(releaseGroup(s, passengers).error, /35/);
const giant = makeSite('neptune');
giant.local.anchor.x = 125;
assert(releaseGroup(giant, passengers).error);
giant.local.anchor.x = 480;
assert.equal(releaseGroup(giant, passengers).placements.length, 55);

const site = makeSite('moon');
site.local.active = true;
site.local.anchor.y = 6;
site.craft.position.copy(site.local.anchor);
const manifest = passengers.slice(0, 30);
const { placements } = releaseGroup(site, [
  ...manifest,
  manifest[0],
  { ...passengers[52], place: {} },
]);
assert.equal(placements.length, 30);
const group = placements.map(({ record, point }, i) => {
  const stage = reintroduction(site, record, point, true, i * 0.045);
  stage.root.userData.travellerId = record.id;
  return stage;
});
const count = (name) => site.env.children.filter((o) => o.name === name).length;
assert.equal(count('Portable atmosphere'), 1);
assert.equal(count('Return transport'), 1);
assert(!group.at(-1).root.visible);
const field = tractorField(site.env);
const beam = { origin: site.local.anchor, direction: new Vector3(0, -1, 0), angle: 0.4, range: 60 };
for (let i = 1; i <= 50; i++) {
  for (const stage of group) stage.update(0.1, i * 0.1);
  site.env.updateMatrixWorld();
  field.update(0.1, site, beam);
  if (i === 14) assert.equal(field.count, 0);
  if (i === 28) assert(group[0].arrived && !group.at(-1).arrived);
}
assert(group.every((s) => s.arrived && s.root.visible));
assert.equal(count('Return transport'), 0);
assert.equal(field.count, group.length);
assert(field.absorbAll());
field.update(0.1, site, null);
assert(group.every((s) => s.root.visible));
field.update(0.1, site, beam);
assert(field.absorbAll());
for (let i = 0; i < 50; i++) field.update(0.1, site, beam);
assert.deepEqual(new Set(field.takeGroup().map((r) => r.id)), new Set(manifest.map((r) => r.id)));
field.dispose();
for (const stage of group) stage.dispose();
assert.equal(site.env.children.length, 1);
console.log(
  'PASS',
  worlds.length,
  'worlds with human reactions, group placement, staggered arrivals and mixed recapture',
);
