import assert from 'node:assert/strict';
import { pedestrians } from './src/crowd.js';

const { abs, sin, PI, hypot } = Math;
const craft = { position: { x: 0, y: 5, z: -9 } };
const state = { craft, local: { active: true } };
const obstacles = [
  { x: -7, z: -13, rx: 0.38, rz: 0.72, h: 5 },
  { x: 16, z: -11, rx: 0.55, rz: 0.7, h: 4 },
  { x: 2, z: -15.2, rx: 32, rz: 0.11, h: 1.08 },
];
for (const stone of [false, true]) {
  const span = (u) =>
    stone
      ? [24 - 15 * u, 4.35 * sin(PI * u), -15 - 42 * u]
      : [-23 + 37 * u, 6.35 * sin(PI * u), -15 - 42 * u];
  const crowd = pedestrians(obstacles, span, stone);
  for (const bridge of [false, true]) {
    const count = bridge ? 10 : 21;
    for (let i = 0; i < count; i++)
      crowd.add(i, count, bridge, (i + 0.5) / count, 0.94 + 0.08 * Math.cos(i * 1.7));
  }
  const { people } = crowd;
  const mean = () => people.reduce((n, p) => n + hypot(p.x, p.z + 9), 0) / people.length;
  const start = mean();
  let peak = 0;
  craft.position.y = 5;
  const seen = new Set();
  for (let j = 0; j < 360; j++) {
    if (j === 140) craft.position.y = 130;
    const before = people.map((p) => [p.x, p.z]);
    crowd.update(1 / 30, state);
    for (const p of people) {
      if (p.run > 0.65) seen.add(p.id);
      const [x, z] = before[p.id];
      assert(hypot(p.x - x, p.z - z) < 0.17, 'No pose teleport');
      assert(Number.isFinite(p.y + p.phase + p.glance + p.yaw + p.duck), 'Invalid rig transform');
      if (p.path.length) {
        assert(p.u >= 0 && p.u <= p.path.length && abs(p.v) < (stone ? 1.7 : 2.5));
        assert(abs(p.y - span(p.u / p.path.length)[1] - 0.036) < 1e-7);
      } else {
        assert(p.z > -15 && p.z < -9.6);
        for (const b of obstacles)
          assert(abs(p.x - b.x) > b.rx + 0.3 || abs(p.z - b.z) > b.rz + 0.3);
      }
      for (const q of people)
        if (q.id < p.id && q.path === p.path) assert(hypot(p.x - q.x, p.z - q.z) > 0.63);
    }
    peak = Math.max(peak, mean());
  }
  assert(seen.size > 20, 'Visible pedestrians should flee');
  assert(peak > start + 7, 'People should move away');
  assert(
    people.every((p) => !p.alarm && !p.fleeing && p.run < 0.01),
    'Recovery',
  );
}
// A wall hides a craft even if the person and vehicle are close together.
const wall = pedestrians([{ x: 0, z: -6, rx: 20, rz: 1, h: 8 }]);
const witness = wall.add(0, 1, false, 0.48, 1);
state.local.active = false;
craft.position = { x: 0, y: 0.61, z: -2 };
wall.update(1, state);
assert(!witness.alarm);
craft.position.z = -9;
wall.update(1, state);
assert(witness.fleeing && witness.speed > 2);
const pause = JSON.stringify(witness);
wall.update(0, state);
assert.equal(JSON.stringify(witness), pause);
console.log(
  'PASS | Crowd sight lines, fleeing, retreat distance, bridge confinement, obstacle clearance, separation and recovery',
);
