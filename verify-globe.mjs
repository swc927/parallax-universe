import assert from 'node:assert/strict';
import { catalog } from './src/catalog.js';
import {
  surfaceFrame,
  offsetFrame,
  relativeFrame,
  radial,
  sphericalPilot,
} from './src/sphereflight.js';
const pi = Math.PI;
const near = (a, b, tol = 1e-7) => assert(Math.abs(a - b) < tol, a + ' differs from ' + b);
const all = catalog.filter((b) => b.site);
assert.equal(all.length, 11);
for (const b of all) {
  const a = surfaceFrame(b, 'lake');
  const c = radial(a);
  // Cross both poles, recross the starting longitude and loop as a strafing ship.
  for (const z of [-1, 1, 0]) {
    const pilot = sphericalPilot(a);
    for (let j = 0; j < 1200; j++) {
      pilot.step(1 / 30, { x: z ? 0 : 1, z });
      near(pilot.up.dot(pilot.nose), 0);
      near(pilot.up.lengthSq(), 1);
      near(pilot.right.lengthSq(), 1);
      if (j === 599) near(pilot.up.dot(c), -1);
    }
    near(pilot.distance, 2 * pi);
    near(pilot.up.distanceTo(c), 0);
    near(pilot.nose.distanceTo(sphericalPilot(a).nose), 0);
  }
  for (const target of [
    { lat: -a.lat, lon: a.lon + 180 },
    { lat: 49, lon: 179.99 },
    { lat: 90, lon: 0 },
    { lat: -89.99, lon: 0 },
  ]) {
    const p = sphericalPilot(a);
    for (const end of [target, a]) {
      p.flyTo(radial(end));
      for (let i = 0; i < 400 && p.target; i++) p.step(0.08);
      assert(!p.target);
      near(p.up.distanceTo(radial(end)), 0);
      near(p.speed, 0);
    }
  }
  for (const f of [a, { lat: 90, lon: 76, heading: 45 }, { lat: -85, lon: 179.99, heading: 306 }]) {
    for (const [x, z, yaw] of [
      [0, 0, 0],
      [0.5, -1, -2.7],
      [-2000, 8000, 0.25],
      [120000, 20000, 3.13],
      [0.7 * b.r * 1000, 2.9 * b.r * 1000, 0],
    ]) {
      const d = relativeFrame(b, f, offsetFrame(b, f, x, z, yaw));
      near(d.x, x, 1e-5);
      near(d.z, z, 1e-5);
      near(d.yaw, yaw);
    }
  }
}
console.log(
  'PASS | 11 globes, 33 full circuits, antipodes, targeting, poles and local coordinate round trips',
);
