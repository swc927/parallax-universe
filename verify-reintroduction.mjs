import assert from 'node:assert/strict';
import { Scene, Group, Vector3 } from 'three';
import { catalog } from './src/catalog.js';
import { localPilot } from './src/lowflight.js';
import { nativeWorld, passengerLabels } from './src/passenger.js';
import { reintroduction, releaseSite } from './src/reintroduction.js';

const worlds = catalog.filter((b) => b.site);
const record = (label = 'Yutyrannus') => ({
  id: 'field-test',
  origin: nativeWorld(label),
  seed: 27,
  label,
});
function makeSite(id = 'earth') {
  const b = worlds.find((body) => body.id === id);
  const craft = new Group();
  const env = new Scene();
  env.add(craft);
  const site = {
    b,
    env,
    craft,
    H: (x, z) => Math.sin(z * 0.14 + x * 0.18) * 0.12,
    clearance: () => 0,
    isWater: () => false,
  };
  site.local = localPilot(site);
  craft.position.copy(site.local.anchor);
  return site;
}
let journeys = 0;
const reactions = new Set();
for (const body of worlds) {
  const site = makeSite(body.id);
  for (const label of passengerLabels) {
    const r = record(label);
    const { point, error } = releaseSite(site, r);
    assert(point, error);
    const stage = reintroduction(site, r, point);
    const { root } = stage;
    const outOfRange = body.id !== nativeWorld(label);
    assert(!stage.arrived && root.userData.inTransit);
    assert.equal(stage.protected, outOfRange);
    assert.equal(root.userData.collectible.label, label);
    assert.equal(root.parent, site.env);
    const dt = [0.25, 0.1, 1 / 30][journeys % 3];
    const poses = new Set();
    let far = 0;
    for (let n = 1; n * dt <= 13; n++) {
      const t = n * dt;
      stage.update(dt, t, 0.93);
      const p = root.position;
      assert(Number.isFinite(p.x + p.y + p.z + root.rotation.y), label);
      assert(p.y >= site.H(p.x, p.z) - 0.16);
      if (t > 3.2) {
        assert(stage.arrived && !root.userData.inTransit);
        poses.add(root.rotation.y.toFixed(2));
        if (body.giant) assert(site.local.padDistance(p.x, p.z) < 26.1);
        far = Math.max(far, p.distanceTo(point));
        if (t > 5 && label === 'Yutyrannus') reactions.add(stage.reaction);
      }
    }
    assert(poses.size > 12 && far > 1, label + ' on ' + body.id);
    assert(far < 12, label + ' roamed beyond area');
    const saved = root.position.clone();
    root.userData.capturing = true;
    stage.update(0.25, 14, 1);
    assert(saved.equals(root.position));
    root.userData.capturing = false;
    site.scare = { age: 0.17, point: saved.clone().add(new Vector3(0, 0, 2)) };
    stage.update(0.1, 14.1, 1);
    assert.match(stage.reaction, /flee/i);
    site.scare = null;
    root.userData.captured = true;
    stage.update(0.1, 14.2, 1);
    assert.equal(root.visible, false);
    stage.dispose();
    stage.dispose();
    assert.equal(site.env.children.length, 1);
    journeys++;
  }
}
assert.equal(reactions.size, worlds.length);
const s = makeSite();
s.isWater = () => true;
assert(releaseSite(s, record()).error);
s.isWater = (x, z) => z < -12;
s.clearance = () => 10;
assert(releaseSite(s, record()).error);
s.clearance = (x, z) => (x > 2 ? 9 : 0);
const first = releaseSite(s, record()).point;
const stage = reintroduction(s, record(), first, false);
assert(stage.arrived);
const second = releaseSite(s, record()).point;
assert(first.distanceTo(second) > 3);
for (let i = 1; i <= 240; i++) {
  stage.update(0.1, i * 0.1, 0.5);
  const { x, z } = stage.root.position;
  assert(!s.isWater(x, z) && !s.clearance(x, z));
}
stage.dispose();
s.local.active = true;
s.local.height = 60;
assert.match(releaseSite(s, record()).error, /35/);
const station = makeSite('jupiter');
station.local.anchor.x = 125;
assert(releaseSite(station, record()).error);
station.local.anchor.x = 480;
assert(releaseSite(station, record()).point);
const home = makeSite();
const animal = record('Frost crown');
const guest = reintroduction(home, animal, releaseSite(home, animal).point, false);
home.weather = true;
guest.update(0.1, 0.1, 0.85);
assert.match(guest.reaction, /rain/);
home.snow = true;
guest.update(0.1, 0.2, 0.4);
assert.match(guest.reaction, /snow/);
guest.dispose();
console.log(
  'PASS',
  journeys,
  'releases, distinct world responses, weather, threats, recapture, barriers, station edges and cleanup',
);
