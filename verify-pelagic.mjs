import assert from 'node:assert/strict';
import { Group, Scene, PerspectiveCamera, Vector3 } from 'three';
import { oceanDrive } from './src/ocean-drive.js';
import { pelagic } from './src/pelagic.js';
import { seabed } from './src/seabed.js';
const species = ['turtle', 'dolphin', 'whale', 'shark'];
const zero = new Vector3();
const pilot = new Group();
const cam = new PerspectiveCamera(63, 1.6, 0.012, 130);
const scene = new Scene();
const bed = seabed(scene);
const n = scene.children.length;

// Reproduce the plunge and actually fly toward each animal. A label
// change alone cannot satisfy the gait, depth and clearance checks.
for (const kind of species) {
  const school = pelagic(scene, bed.floor);
  const target = school.animals.find((a) => a.kind === kind);
  const drive = oceanDrive(bed.floor, school.shift);
  const dt = 1 / 25;
  let yaw = 0,
    peak = 0,
    fastest = 0,
    deepest = 0,
    start;
  for (let i = 0; i < 175; i++) {
    const t = dt * (i + 1);
    yaw = drive.step(dt, yaw, zero, false, 1, i > 50 ? target : null);
    drive.pose(pilot, cam, yaw, -0.12, false, t, 0, dt);
    cam.updateMatrixWorld();
    school.update(dt, t, drive.position, drive.velocity);
    if (i === 50) {
      start = target.position.clone();
      const screen = start.clone().project(cam);
      assert(
        screen.z > 0 && screen.z < 1 && Math.abs(screen.x) < 0.85 && Math.abs(screen.y) < 0.75,
        kind + ' at entry',
      );
      assert(target.alert < 0.3, kind + ' initially calm');
    }
    peak = Math.max(peak, target.alert);
    deepest = Math.min(deepest, target.position.y);
    fastest = Math.max(fastest, target.speed);
    assert(target.position.y + target.half < 0);
    assert(target.position.y - target.half > bed.floor(target.position.x, target.position.z));
    assert(target.position.distanceTo(drive.position) >= 2 + target.half, kind + ' hull clearance');
  }
  assert(peak > 0.7 && fastest > 1.25 * target.spec.cruise, kind + ' accelerates in response');
  assert(start.distanceTo(target.position) > 2, kind + ' displacement');
  if (kind === 'whale') assert(deepest < start.y - 2, 'whale dives below approaching craft');
  assert.notEqual(target.reaction, target.spec.calm);
  const retired = target.position.clone().add(new Vector3(22, 0, 20));
  for (let k = 0; k < 65; k++) school.update(0.08, 7 + (k + 1) * 0.08, retired);
  assert(target.alert < 0.1 && target.reaction === target.spec.calm, kind + ' recovers');
  school.dispose();
  assert.equal(scene.children.length, n);
}
bed.dispose();
assert.equal(scene.children.length, 0);

// An unmoving hull should still elicit an evasive turn.
for (const kind of species) {
  const school = pelagic(scene, () => -32);
  const a = school.animals.find((a) => a.kind === kind);
  school.update(0, 0, zero);
  const hover = a.position.clone().add(new Vector3(-3.8, 0, 0));
  let peak = 0,
    bank = 0;
  for (let i = 1; i <= 36; i++) {
    school.update(1 / 20, i / 20, hover);
    peak = Math.max(peak, a.alert);
    bank = Math.max(bank, Math.abs(a.turn));
  }
  assert(peak > 0.65 && bank > 0.15, kind + ' reacts to hover');
  school.dispose();
}

// Fly long enough to stream fresh encounters, cross several floating
// origins and reverse direction. Check that the allocation stays bounded.
const world = new Vector3();
const floor = (x, z) => -19 + 2 * Math.sin((x + world.x) * 0.13) + Math.cos((z + world.z) * 0.24);
const school = pelagic(scene, floor);
const actors = school.animals.map((a) => a.root);
const away = new Vector3(0, 0, -1);
const close = new Set();
let shifts = 0,
  ride = false;
const drive = oceanDrive(floor, (dx, dz) => {
  const offset = new Vector3(dx, 0, dz);
  const old = school.animals.map((a) => a.position.clone().add(offset));
  world.sub(offset);
  school.shift(dx, dz);
  school.animals.forEach((a, i) => assert(a.position.distanceTo(old[i]) < 1e-6));
  shifts++;
});
for (let i = 0; i < 1720; i++) {
  const dt = 0.08;
  drive.step(dt, i < 1300 ? 0 : Math.PI, away, i > 150);
  school.update(dt, (i + 1) * dt, drive.position, drive.velocity);
  for (const [j, a] of school.animals.entries()) {
    assert.equal(a.root, actors[j]);
    const p = a.position,
      d = p.distanceTo(drive.position);
    assert(Number.isFinite(d) && d < 99, 'bounded streamed position');
    assert(p.y + a.half < 0 && p.y - a.half > floor(p.x, p.z), 'water volume');
    if (a.generation && a.alert > 0.3) close.add(a.kind);
    if (a.kind === 'dolphin' && a.reaction === 'Riding the bow wave') ride = true;
  }
}
assert.equal(close.size, 4);
assert(ride);
assert(shifts >= 2);
assert(school.animals.every((a) => a.generation > 2));
school.dispose();
assert.equal(scene.children.length, 0);
console.log(
  'PASS all four species in view, approach, dive, bow wave, hover, recovery,',
  Math.round(drive.range),
  'm of continuous encounters and',
  shifts,
  'origin shifts',
);
