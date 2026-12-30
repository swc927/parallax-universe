import assert from 'node:assert/strict';
import { Group, PerspectiveCamera, Scene, Vector3 } from 'three';
import { alienSchool } from './src/alien-school.js';
import { oceanDrive } from './src/ocean-drive.js';
import { seabed } from './src/seabed.js';
import { alienSpecies } from './src/xeno.js';

const scene = new Scene();
const cam = new PerspectiveCamera(63, 1.6, 0.012, 130);
const pilot = new Group();
const still = new Vector3();
const north = new Vector3(0, 0, -1);
const dt = 1 / 25;

for (const [world, kinds] of Object.entries({
  trappiste: ['veilray', 'glassfin', 'crown'],
  proximab: ['sail', 'ember', 'orchid'],
})) {
  const bed = seabed(scene);
  const n = scene.children.length;
  let disposed = 0;
  // Inject a probe in place of the mesh so animation inputs and clearance
  // are checked at every frame, including the instant a slot is recycled.
  function rig({ kind, seed, length }) {
    return {
      root: new Group(),
      length,
      animate(dt, t, a) {
        assert(a.kind === kind && a.seed === seed && a.length === length);
        const { x, y, z } = a.position;
        assert(y + a.half < 0 && y - a.half > bed.floor(x, z), kind + ' inside water column');
        assert([a.speed, a.yaw, a.turn, a.alert, a.pitch, a.social].every(Number.isFinite));
        this.social = a.social;
      },
      dispose() {
        disposed++;
      },
    };
  }
  const school = alienSchool(scene, world, bed.floor, rig);
  const animals = school.animals;
  assert.equal(new Set(animals.map((a) => a.seed)).size, 12);
  for (const k of kinds) {
    assert.equal(animals.filter((a) => a.kind === k).length, 4);
    assert.equal(alienSpecies[k].world, world);
  }
  let wraps = 0;
  const drive = oceanDrive(bed.floor, (dx, dz) => {
    wraps++;
    const p = animals[0].position.clone();
    bed.shift(dx, dz);
    school.shift(dx, dz);
    assert.deepEqual(animals[0].position, p.add(new Vector3(dx, 0, dz)));
  });
  let time = 0;
  function step(axes = still, beam = null) {
    time += dt;
    drive.step(dt, 0, axes, true);
    drive.pose(pilot, cam, 0, -0.12, false, time, 0, dt);
    school.update(dt, time, drive.position, drive.velocity, north, beam);
  }
  for (let i = 0; i < 50; i++) step();
  cam.updateMatrixWorld();
  const front = kinds.map((kind) => animals.find((a) => a.kind === kind));
  for (const a of front) {
    const p = a.position.clone().project(cam);
    assert(
      p.z > 0 && p.z < 1 && Math.abs(p.x) < 0.82 && Math.abs(p.y) < 0.8,
      a.kind + ' visible at entry',
    );
    assert(Math.abs(Math.sin(a.yaw)) > 0.7 && a.alert < 0.3, a.kind + ' calm broadside');
  }
  const a = front[0],
    goal = a.position.clone().add(new Vector3(4, -2, -6));
  a.encounter = { goal, message: 'Approaching the visitor', intensity: 0.9, speed: 3 };
  for (let i = 0; i < 45; i++) {
    goal.z -= 0.005;
    step();
  }
  assert(a.position.distanceTo(goal) < 3 && a.speed > 2.8, a.kind + ' follows moving target');
  assert.equal(a.reaction, a.encounter.message);
  assert.equal(a.rig.social, 0.9);
  a.encounter = null;
  const beam = {
    origin: drive.position,
    direction: new Vector3(),
    brightness: 1,
    range: 50,
    angle: 0.52,
  };
  step();
  const reactions = front.map((a) => a.reaction);
  for (const fish of front) {
    for (let i = 0; i < 28; i++) {
      beam.direction.subVectors(fish.position, beam.origin).normalize();
      step(still, beam);
    }
    assert(
      fish.alert > 0.65 && fish.exposure > 0.35 && fish.reaction !== reactions[front.indexOf(fish)],
      fish.kind + ' responds to light',
    );
  }
  for (let i = 0; i < 160; i++) step();
  assert(front.every((fish) => fish.alert < 0.02 && fish.rig.social === 0));
  const ship = a.position.clone().add(new Vector3(2.8, 0, 0));
  for (let i = 0; i < 10; i++) school.update(dt, (time += dt), ship);
  assert(a.alert > 0.6 && a.position.distanceTo(ship) > 4, a.kind + ' avoids the hull');
  let seen = 0;
  for (let i = 0; i < 1300; i++) {
    step(north);
    if (
      animals.some(
        (a) => a.position.z < drive.position.z && a.position.distanceTo(drive.position) < 25,
      )
    )
      seen++;
  }
  assert(wraps > 0 && animals.every((a) => a.generation > 2), world + ' streams fresh swimmers');
  assert(seen > 800, world + ' regular encounters');
  school.dispose();
  assert.equal(disposed, 12);
  assert.equal(scene.children.length, n);
  bed.dispose();
  console.log(world, { wraps, seen });
}
