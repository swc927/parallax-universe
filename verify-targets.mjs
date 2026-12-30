import assert from 'node:assert/strict';
import { Group, Vector3 } from 'three';
import { surfaceHit, orbitHit, visibleTarget } from './src/targeting.js';
import { sentinel } from './src/sentinel.js';
import { pulseEffects } from './src/pulsefx.js';
const v = (x, y, z) => new Vector3(x, y, z);
const world = { b: { i: 0 }, H: () => 0, isWater: () => false, clearance: () => 0 };
const origin = v(0, 10, 0),
  ray = v(0, -1, -3).normalize();
const floor = surfaceHit(world, origin, ray);
assert.equal(floor.kind, 'ground');
assert(floor.point.distanceTo(v(0, 0, -30)) < 0.005);
assert.equal(surfaceHit(world, origin, v(0, 0, -1)), null);
assert.equal(surfaceHit({ ...world, regionName: 'Desert' }, origin, ray).kind, 'sand');
const pool = surfaceHit({ ...world, H: () => -50, isWater: () => true }, origin, ray);
assert.equal(pool.kind, 'water');
assert(Math.abs(pool.point.y + 1.15) < 0.005);
const wall = surfaceHit({ ...world, clearance: (x, z) => (z < -5 ? 12 : 0) }, origin, ray);
assert.equal(wall.kind, 'rock');
assert(Math.abs(wall.point.z + 5) < 0.005);
const station = { ...world, b: { giant: true }, local: { padDistance: Math.hypot } };
assert.equal(surfaceHit(station, origin, ray), null);
assert.equal(surfaceHit(station, origin, v(0, -1, 0)).kind, 'rock');
const make = (z) => ({
  disk: true,
  group3: { position: v(0, 0, z), scale: v(5, 5, 5), visible: true },
});
assert.equal(orbitHit(v(), v(0, 0, -1), [make(-60), make(-25)]).point.z, -20);
assert.equal(orbitHit(v(), v(0, 1, 0), [make(-35)]), null);
const live = { u: 34, v: 56, hp: 3, radius: 21, visible: true };
const focus = { x: 0, y: 0, range: 110 };
assert.equal(
  visibleTarget([{ ...live, hp: 0 }, { ...live, visible: false }, live], focus, false),
  live,
);
assert.equal(visibleTarget([live], focus, true), null);
assert.equal(visibleTarget([live], { x: 32, y: 50 }, true), live);
const effects = pulseEffects();
for (let round = 0; round < 3; round++) {
  const s = new Group(),
    t = sentinel();
  s.add(t.group);
  for (let i = 0; i < 92; i++) {
    t.update(i / 30, 1 - i / 92, i % 6 === 0 ? 0.4 : 0);
    if (i % 8 === 0) effects.shoot(s, v(0, 2, 0), v(0, 3, -30), 0.22, 0x64d8ff, round === 1);
    if (i % 8 === 5)
      effects.hit(s, v(0, 3, -30), v(0, 0, 1), i % 3 ? 'drone' : 'kill', 0x64d8ff, round === 1);
    effects.step(1 / 30);
  }
  effects.clear();
  t.group.removeFromParent();
  t.dispose();
  assert.equal(s.children.length, 0);
}
console.log(
  'PASS | Pulse impacts, occlusion, aim assist, false hits, shifting targets and resource cleanup',
);
