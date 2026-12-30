import assert from 'node:assert/strict';
import { Vector3, PerspectiveCamera, Group } from 'three';
import { oceanDrive } from './src/ocean-drive.js';

for (const rate of [15, 30, 60]) {
  const shift = new Vector3();
  const floor = (x, z) => -22 + 8 * Math.sin((z - shift.z) / 24) + 5 * Math.cos((x - shift.x) / 16);
  const drive = oceanDrive(floor, (x, z) => {
    shift.x += x;
    shift.z += z;
  });
  const input = new Vector3();
  for (let i = 0; i < 2 * rate; i++) drive.step(1 / rate, 0, input, false);
  assert(drive.depth > 5 && drive.depth < 7);
  const first = drive.position.clone();
  const ship = new Group(),
    cam = new PerspectiveCamera();
  input.set(0.5, -0.2, -0.7).normalize();
  for (let i = 0; i < 460 * rate; i++) {
    drive.step(1 / rate, 0, input, true, 1.84);
    assert(drive.clearance >= 1.119);
    assert(Math.abs(drive.position.z) < 1025);
    if (i % rate === 0) {
      drive.pose(ship, cam, 0.4, -0.2, false, i / rate, 0, 1 / rate);
      assert(cam.position.y < 0 && Number.isFinite(cam.position.x));
    }
  }
  assert(drive.offset.equals(shift.clone().negate()));
  assert(drive.range > 18000);
  assert(first.distanceTo(drive.position.clone().add(drive.offset)) > 18000);
  drive.brake();
  drive.step(0.05, 0, input.setScalar(0), false);
  assert.equal(drive.speed, 0);
  drive.surface();
  for (let i = 0; i < rate * 8 && !drive.surfaced; i++) drive.step(1 / rate, 0, input, false);
  assert(drive.surfaced);
}
console.log(
  'PASS continuous submerged travel over 18 km, multi-axis rebasing, swept clearance, braking, surfacing at 15/30/60 Hz',
);
