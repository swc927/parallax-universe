import assert from 'node:assert/strict';
import { Scene, Vector3 } from 'three';
import { deepLife, incidentLight } from './src/deep-life.js';
import { oceanDrive } from './src/ocean-drive.js';
import { CHALLENGER } from './src/trench.js';

const scene = new Scene(),
  zero = new Vector3(),
  forward = new Vector3(0, 0, -1);
const floor = () => -CHALLENGER;
const beam = {
  origin: new Vector3(),
  direction: forward.clone(),
  angle: 0.46,
  range: 42,
  brightness: 0.82,
};
const target = new Vector3(0, 0, -6);
const lit = incidentLight(target, beam, floor);
assert(lit > 0.7);
assert.equal(incidentLight(target, null, floor), 0);
assert.equal(incidentLight(target, { ...beam, direction: new Vector3(0, 0, 1) }, floor), 0);
assert.equal(incidentLight(target, { ...beam, range: 5 }, floor), 0);
assert.equal(
  incidentLight(target, beam, (x, z) => (z > -4 && z < -2 ? 1 : -10)),
  0,
);
assert(incidentLight(target, { ...beam, brightness: 0.2 }, floor) < lit / 3);
const side = new Vector3(2, 0, -6);
assert(incidentLight(side, beam, floor) > 0.6);
assert.equal(incidentLight(side, { ...beam, angle: 0.18 }, floor), 0);

// Compare two matching individuals with and without a focused light.
// The illuminated one must actually change course, then settle again.
const litPod = deepLife(scene, floor);
const darkPod = deepLife(scene, floor);
const ship = new Vector3();
const subjects = {
  lanternfish: 105,
  angler: 530,
  jelly: 1360,
  squid: 730,
  cucumber: 4375,
  drifter: 6950,
  amphipod: 9300,
};
for (const [kind, depth] of Object.entries(subjects)) {
  ship.set(0, -depth, 0);
  for (const pod of [litPod, darkPod]) {
    pod.update(0, 0, ship);
    // A jump to a distant observation point resets the starting paths.
    assert(pod.animals.some((a) => a.kind === kind));
    assert(new Set(pod.animals.map((a) => a.kind)).size >= 2);
  }
  const a = litPod.animals.find((a) => a.kind === kind),
    b = darkPod.animals.find((a) => a.kind === kind);
  assert(a.position.distanceTo(b.position) < 1e-8);
  beam.origin.copy(ship);
  beam.origin.y -= 0.35;
  let peak = 0;
  for (let i = 1; i <= 60; i++) {
    beam.direction.subVectors(a.position, beam.origin).normalize();
    litPod.update(1 / 30, i / 30, ship, zero, forward, beam);
    darkPod.update(1 / 30, i / 30, ship);
    if (i === 1) assert(a.exposure > 0.5 && a.alert < 0.1, kind + ' delayed response');
    peak = Math.max(peak, a.speed);
    assert.equal(b.exposure, 0);
  }
  assert(
    a.alert > 0.72 && a.reaction !== b.reaction && peak > 1.3 * b.cruise,
    kind + ' light response',
  );
  assert(a.position.distanceTo(b.position) > 0.48, kind + ' changed its course');
  for (let i = 1; i <= 90; i++) litPod.update(1 / 30, 2 + i / 30, ship);
  assert(a.alert < 0.08 && a.reaction === a.calm && a.exposure === 0, kind + ' light recovery');
}
// Accelerated passage affects the apparent transit rate in the open
// column. The same individual must still cross the view at a visible
// speed, then resume ordinary world-relative motion during fine steering.
ship.set(0, -8150, 0);
darkPod.update(0, 0, ship);
const animal = darkPod.animals[0];
const velocity = new Vector3();
for (const v of [-540, -890, 650, 15, -4]) {
  const dt = 1 / 30;
  const before = animal.position.y - ship.y;
  velocity.y = v;
  ship.y += v * dt;
  darkPod.update(dt, dt, ship, velocity, forward);
  const relative = (before - (animal.position.y - ship.y)) / dt;
  assert(Math.abs(relative - Math.max(-22, Math.min(22, v))) < 0.6, 'vertical passing speed ' + v);
}
darkPod.dispose();
const roots = new Set();
let nearest = 0;
for (const fps of [15, 30, 60]) {
  const drive = oceanDrive(floor, litPod.shift, zero, true);
  drive.goDepth(CHALLENGER);
  let stopped = 0,
    frames = 0;
  for (let n = 1; n <= fps * 40; n++) {
    const dt = 1 / fps;
    drive.step(dt, 0, zero, true);
    if (drive.depth < 65) continue;
    frames++;
    const p = drive.position;
    beam.origin.copy(p);
    beam.origin.y -= 0.35;
    beam.direction.set(0, -1, drive.clearance < 4 ? -3.9 : -0.97).normalize();
    litPod.update(dt, n * dt, p, drive.velocity, forward, beam);
    assert(litPod.animals.length >= 5 && litPod.animals.length <= 12);
    if (drive.depth > 6500)
      assert(litPod.animals.every((a) => a.kind === 'drifter' || a.kind === 'amphipod'));
    for (const a of litPod.animals) {
      roots.add(a.root);
      assert(a.position.y >= floor() + a.radius - 1e-7);
      assert(a.position.distanceTo(p) > 2.39 + a.length * 0.5);
      assert(Number.isFinite(a.root.rotation.y) && a.root.visible);
    }
    nearest = Math.max(nearest, Math.min(...litPod.animals.map((a) => a.position.distanceTo(p))));
    if (drive.goal === null && ++stopped > fps * 0.4) break;
  }
  assert(frames > fps * 10 && stopped > 0 && drive.depth > 10933);
  const sediment = litPod.animals.filter((a) => a.benthic);
  assert(
    sediment.some((a) => a.exposure > 0.3 && a.alert > 0.3),
    'grazing beam at trench floor ' + fps,
  );
  const previous = litPod.animals.map((a) => a.position.clone());
  litPod.shift(-1024, 512);
  litPod.animals.forEach((a, i) =>
    assert(a.position.distanceTo(previous[i].add(new Vector3(-1024, 0, 512))) < 1e-6),
  );
}
assert(roots.size <= 25 && nearest < 27);
litPod.dispose();
assert.equal(scene.children.length, 0);
console.log(
  'PASS seven deep-sea models, light direction, coverage, intensity, shadows, motion, recovery, full depth at 15/30/60 Hz and grazing beam',
);
