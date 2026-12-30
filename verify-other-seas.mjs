// Rehearse the same releases on each world with a neutral, stationary ship.
import assert from 'node:assert/strict';
import { Object3D, Vector3 } from 'three';
import { oceanDrive } from './src/ocean-drive.js';
import { visitorMotion } from './src/other-seas.js';

const lengths = {
  veilray: 4.7,
  glassfin: 2.5,
  crown: 3.2,
  sail: 4.4,
  ember: 3.6,
  orchid: 2.1,
  whale: 13,
  dolphin: 2.7,
  turtle: 1.15,
  shark: 3.5,
  angler: 2.13,
  jelly: 2.93,
  squid: 2.3,
  cucumber: 1.85,
  drifter: 3.22,
  amphipod: 1.08,
  lanternfish: 1.24,
  clownfish: 0.3,
  bluetang: 0.43,
  yellowtang: 0.4,
  butterflyfish: 0.32,
  anthias: 0.28,
};

function watch(kind, world, fps = 30) {
  const root = new Object3D();
  const home = new Vector3(0, -12, -18);
  const ship = new Vector3(0, -6, 0);
  const floor = (x, z) => -23 + 3 * Math.cos(x * 0.31) + Math.sin(z * 0.44) * 2;
  let frames = 0;
  const a = {
    kind,
    length: lengths[kind],
    root,
    home,
    seed: 123,
    position: root.position.copy(home),
    age: 0,
    rig: {
      animate() {
        frames++;
      },
    },
  };
  const samples = [];
  const beam = { origin: ship, direction: new Vector3(), range: 80, angle: 0.6, brightness: 1 };
  for (let i = 1; i <= 24 * fps; i++) {
    beam.direction.subVectors(a.position, ship).normalize();
    visitorMotion(
      a,
      world,
      1 / fps,
      i / fps,
      ship,
      floor,
      i / fps > 16 && i / fps <= 18 ? beam : null,
    );
    assert.ok(a.position.y < 0 && a.position.y > floor(a.position.x, a.position.z));
    assert.ok(a.position.distanceTo(home) <= 16);
    assert.ok(a.speed > 0 && a.alert >= 0 && a.alert <= 1 && Number.isFinite(root.quaternion.w));
    assert.ok(a.reaction.length <= 26, a.reaction);
    if (i % fps === 0)
      samples.push({ position: a.position.clone(), text: a.reaction, alert: a.alert });
  }
  assert.equal(frames, 24 * fps);
  assert.ok(samples[5].position.distanceTo(home) > 0.4);
  assert.ok(samples[14].alert < 0.1);
  assert.ok(samples[17].alert > 0.6);
  assert.match(samples[17].text, /beam/);
  assert.ok(samples[23].alert < 0.1);
  assert.equal(samples[23].text, samples[14].text);
  return samples;
}
for (const kind in lengths) {
  const ice = watch(kind, 'trappiste'),
    warm = watch(kind, 'proximab'),
    earth = watch(kind, 'earth');
  assert.equal(new Set([ice[0].text, warm[0].text, earth[0].text]).size, 3);
  assert.equal(new Set([ice[4].text, warm[4].text, earth[4].text]).size, 3);
  assert.equal(ice[14].text, warm[14].text);
  assert.ok(Math.abs(ice[5].position.y - warm[5].position.y) > 1, kind);
  assert.ok(ice[5].position.distanceTo(earth[5].position) > 0.45, kind);
  const fast = watch(kind, 'proximab', 60);
  assert.ok(warm[5].position.distanceTo(fast[5].position) < 0.35, kind);
}
function visitor(kind, id, x = 0) {
  const length = lengths[kind];
  const root = new Object3D();
  root.rotation.y = Math.PI / 2;
  const home = new Vector3(x, -6.2, -6 - length * 0.55);
  return {
    kind,
    id,
    seed: 7403,
    length,
    position: root.position.copy(home),
    root,
    home,
    age: 0,
    rig: { animate() {} },
  };
}
const floor = () => -19;
const axes = new Vector3();
for (const kind in lengths) {
  const dive = oceanDrive(floor, () => {});
  dive.brake();
  dive.position.y = -5.6;
  const a = visitor(kind, 1);
  let yaw = 0,
    close = 0;
  for (let i = 0; i < 30 * 10; i++) {
    yaw = dive.step(1 / 30, yaw, axes, false, 1, a);
    visitorMotion(a, 'trappiste', 1 / 30, i / 30, dive.position, floor, null);
    if (a.reaction.includes('hull')) close++;
  }
  assert.ok(close < 150, kind + ' arrival hidden by Follow');
}
// Simulate two identical rigs on near-overlapping return routes.
const ship = new Vector3(0, -6, 8);
const guests = new Map([
  [1, visitor('turtle', 1, -0.1)],
  [2, visitor('turtle', 2, 0.1)],
]);
for (let i = 0; i < 120; i++) {
  for (const a of guests.values())
    visitorMotion(a, 'earth', 1 / 30, i / 30, ship, floor, null, guests);
  if (i > 10) assert.ok(guests.get(1).position.distanceTo(guests.get(2).position) > 0.78);
}
console.log(
  'PASS · 22 swimmers, 3 oceans, acclimation, beam recovery, automatic follow and separation',
);
