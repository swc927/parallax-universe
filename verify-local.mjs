import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { localPilot } from './src/lowflight.js';
import { closestCourse, systemOf } from './src/navigation.js';
import { bodies, V } from './src/space.js';
import { ships } from './src/craft.js';
import { eras } from './src/eras.js';
import { cityHeight } from './src/dynasties.js';

assert.equal(ships.length, 6);
assert.equal(new Set(eras.map((e) => e.id)).size, 8);
const pos = bodies.earth.pos.clone().add(V(0, 0, 15000));
const back = V(0, 0, 1);
assert.equal(closestCourse(pos, back.clone().negate()).body.id, 'earth');
const backwards = closestCourse(pos, back, bodies.earth);
assert(!backwards.intersects && backwards.angle === Math.PI);
assert.equal(systemOf(bodies.trappiste), 'TRAPPIST-1 system');
assert.equal(systemOf(bodies.proximab), 'Proxima Centauri');
for (const b of Object.values(bodies)) {
  const heading = b.pos.clone().sub(pos).normalize();
  assert(closestCourse(pos, heading, b).angle < 0.000001);
}

function testSite(b, H, clearance = () => 0) {
  const sim = localPilot({ b, city: false, H, clearance, eye: new Vector3() });
  const drive = (seconds, x = 0, y = 0, z = 0) => {
    for (let i = 0; i < seconds * 60; i++) sim.step(1 / 60, 0, V(x, y, z), false, 1);
  };
  sim.start();
  drive(1);
  assert(sim.anchor.y > 6);
  drive(1, 0, 0, -1);
  assert(sim.anchor.z < -9, 'travel across local scene');
  sim.stop();
  return { sim, drive };
}
for (const b of Object.values(bodies).filter((b) => b.site)) {
  const { sim, drive } = testSite(b, () => 0);
  const spot = sim.anchor.clone();
  assert.equal(sim.descend(), '');
  for (let i = 0; sim.active && i < 130; i++) drive(1 / 60);
  assert(!sim.active);
  assert.equal(sim.anchor.y, 0.61);
  assert.equal(sim.anchor.z, spot.z);
  sim.home();
  sim.start();
  drive(26, 1);
  assert(sim.bounded);
  assert.equal(sim.speed, 0, 'speed at a boundary with continued thrust');
  assert(Math.hypot(sim.anchor.x, sim.anchor.z) <= 266);
  if (b.giant) assert.match(sim.descend(), /platform/);
  sim.home();
  assert.equal(sim.anchor.distanceTo(V(0, 0.61, 0)), 0);
}
const urban = cityHeight(() => 0);
const { sim, drive } = testSite(bodies.earth, urban);
drive(1, 0, 0, -1);
assert.match(sim.descend(), /ground/, 'water is not a landing pad');
const block = testSite(
  bodies.mars,
  () => 0,
  (x, z) => (z < -19 ? 33 : 0),
);
for (let i = 0; i < 180; i++) {
  block.drive(1 / 60, 0, 0, -1);
  if (block.sim.anchor.z < -19) assert(block.sim.anchor.y > 33);
}
assert.match(block.sim.descend(), /ground/);
const ridge = testSite(bodies.earth, (_, z) => (Math.abs(z + 28) < 0.5 ? 25 : 0));
ridge.sim.power = 2;
for (let i = 0; i < 32; i++) {
  ridge.sim.step(0.08, 0, V(0, 0, -1), true, 1.62);
  if (ridge.sim.anchor.z < -25.6 && ridge.sim.anchor.z > -30) assert(ridge.sim.anchor.y > 25);
}
assert(ridge.sim.anchor.z < -30, 'cleared narrow ridge at full boost');
console.log(
  'PASS | Navigation, six ships, eight eras, eleven surface flights, return, water, platform and obstacle checks',
);
