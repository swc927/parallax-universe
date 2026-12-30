import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { daylight, zone, STOPS, CHALLENGER } from './src/trench.js';
import { oceanDrive } from './src/ocean-drive.js';
import { hadal } from './src/hadal.js';
import { Group } from 'three';

let previous = 2;
for (let d = 0; d <= CHALLENGER; d++) {
  const light = daylight(d, 1);
  assert(d < 1000 ? light > 0 && light < previous : light === 0);
  assert(daylight(d, 0) <= light);
  previous = light;
}
assert.deepEqual(
  [0, 200, 1000, 4000, 6000].map(zone),
  STOPS.slice(0, 5).map((a) => a[0]),
);
const field = hadal(new Group());
const axes = new Vector3();
for (const fps of [12.5, 15, 30, 60]) {
  const drive = oceanDrive(field.floor, field.shift, undefined, true);
  const run = (n, fast = false) => {
    for (let i = 0; i < n; i++) {
      drive.step(1 / fps, 0, axes, fast);
      assert(drive.clearance >= 1.1199);
    }
  };
  drive.goDepth(CHALLENGER);
  run(3 * fps);
  drive.brake();
  const held = drive.depth;
  run(fps);
  assert.equal(held, drive.depth);
  assert(held > 6 && held < 1000);
  // A wildlife detour should rejoin the central sounding on command.
  axes.set(1, 0, 0);
  run(fps * 1.4);
  axes.setScalar(0);
  assert(drive.position.x > 8);
  for (const [, depth] of STOPS) {
    drive.goDepth(depth);
    for (let i = 0; i < fps * 47 && drive.goal !== null; i++) run(1);
    assert.equal(drive.goal, null);
    assert(Math.abs(drive.depth - Math.min(depth, 10933.88)) < 0.02);
  }
  assert(drive.onBed);
  assert(Math.abs(drive.depth + drive.clearance - CHALLENGER) < 0.01);
  drive.surface();
  run(22 * fps);
  assert(drive.surfaced);
  // Confirm full unassisted Q travel and manual E back to the surface.
  axes.y = -1;
  run(29 * fps, true);
  assert(drive.onBed);
  axes.y = 1;
  run(28 * fps, true);
  assert(drive.surfaced);
  axes.setScalar(0);
}
field.dispose();
console.log(
  'PASS all light zones and stops, manual and guided bottom contact, hold, recovery and ascent at 12.5, 15, 30, 60 Hz',
);
