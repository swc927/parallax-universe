import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { cruiseSpeed, drive, orbitSpeed } from './src/drive.js';

const earth = { id: 'earth', r: 6371, pos: new Vector3() };
const near = (actual, expected, tolerance = 1e-8) =>
  assert(Math.abs(actual - expected) < tolerance, `${actual} should be near ${expected}`);

// Arrival speed triples, while the closest part of the approach retains fine control.
for (const r of [1737.4, earth.r, 69911]) {
  near(cruiseSpeed(1.55 * r, r), 3 * 0.26 * 1.55 * r);
  near(cruiseSpeed(0.4 * r, r), 2 * 0.26 * 0.4 * r);
  near(cruiseSpeed(0.15 * r, r), 0.26 * 0.15 * r);
  near(cruiseSpeed(0.024 * r, r), 0.036 * r);
}
near(orbitSpeed(new Vector3(3, 20, 4), earth), 5 * 0.133);

function departure(hz) {
  const flight = {
    position: new Vector3(-0.45, 0.071, 1).setLength(2.55 * earth.r),
    velocity: new Vector3(),
    direction: new Vector3(0, 0, -1),
    seconds: 1 / hz,
    body: earth,
    bodies: [earth],
    multiplier: 1,
  };
  for (let frame = 0; frame < hz; frame++) drive(flight);
  return flight;
}

const standard = departure(60);
const drop = 2.55 * earth.r - standard.position.length();
assert(drop > 4000);
for (const hz of [4, 5, 20, 30]) {
  const run = departure(hz);
  near(run.position.distanceTo(standard.position), 0);
  near(run.velocity.distanceTo(standard.velocity), 0);
}

// Pausing and releasing the throttle should respectively freeze and arrest motion.
const start = standard.position.clone();
const before = standard.velocity.length();
drive({ ...standard, seconds: 0 });
near(standard.position.distanceTo(start), 0);
near(standard.velocity.length(), before);
const idle = { ...standard, direction: new Vector3() };
drive({ ...idle, seconds: 0.25 });
assert(idle.velocity.length() < before * 0.02);
assert(idle.position.distanceTo(start) < before * 0.06);

// Hit the nearer of two small bodies, even when a high-speed step crosses both.
const moon = { id: 'moon', r: 10, pos: new Vector3(0, 0, 20000) };
const far = { id: 'other', r: 12, pos: new Vector3(0, 0, 19000) };
const crossing = {
  position: new Vector3(0, 0, 21000),
  velocity: new Vector3(0, 0, -300000),
  direction: new Vector3(0, 0, -1),
  seconds: 0.25,
  body: earth,
  bodies: [earth, far, moon],
  multiplier: 6 * 32 * 1.62,
};
assert.equal(drive(crossing), moon);
near(crossing.position.z, moon.pos.z + 1.024 * moon.r);
near(crossing.velocity.length(), 0);
drive({ ...crossing, body: moon, direction: new Vector3(0, 0, 1), multiplier: 1 });
assert(crossing.position.z > moon.pos.z + 1.024 * moon.r);
console.log(
  'PASS | 3× cruise, near-surface handling, braking, swept collisions and orbit speed.',
  Math.round(drop),
  'km altitude change in the first second at 4, 5, 20, 30 and 60 fps.',
);
