import assert from 'node:assert/strict';
import { installWake, lifetime } from './src/wake.js';

const near = (a, b) => assert(Math.abs(a - b) < 1e-6, `${a} != ${b}`);
for (const hz of [15, 30, 60]) {
  const step = 1 / hz;
  const water = { uniforms: {}, fragmentShader: '' };
  const update = installWake(water, null),
    u = water.uniforms;
  const path = u.washPath.value,
    period = lifetime / (path.length - 1);
  update(step, 3, 4, 4, 0.9);
  assert(path.every((p) => p.x === 3 && p.y === 4));
  for (const speed of [12, 29]) {
    const x = 2200,
      z = -4300;
    for (let i = 0; i <= 4 * hz; i++) update(step, x + i * speed * step, z, 4, 0.9);
    const here = x + 4 * speed;
    near(path[0].x, here);
    assert(u.washActive.value && u.washTrail.value);
    for (let i = 1; i <= 10; i++) {
      near(path[i].x, here - speed * (u.washAge.value + (i - 1) * period));
      near(path[i].y, z);
      near(path[i].w, 0.9);
    }
    // Turn right and leave the water. The original run stays put.
    const pinned = path[4].clone();
    for (let i = 1; i <= 2 * hz; i++) update(step, here, z + i * speed * step, 4, i < hz ? 0.9 : 0);
    assert(path.some((p) => p.equals(pinned)));
    assert(path.some((p) => p.y > z + 2 && p.w > 0.5));
    assert(!u.washActive.value && u.washTrail.value);
    assert(u.washBounds.value.x < pinned.x && u.washBounds.value.y < pinned.y);
    for (let i = 0; i < hz * lifetime; i++) update(step, here, z + 2 * speed, 4, 0);
    assert(!u.washTrail.value);
    update(step, here + 3, z + 2 * speed, 4, 1);
    assert(path.every((p) => p.x === here + 3));
    update(step, 0, 0, 4, 1);
    assert(path.every((p) => p.x === 0 && p.y === 0));
  }
}
console.log(
  'PASS | 15/30/60 Hz, cruise and boost, bends, leaving water, wake decay, restart and teleport',
);
