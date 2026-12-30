import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { Matrix4, Vector3 } from 'three';
import { AU, catalog } from './src/catalog.js';
import { makeEphemeris } from './src/ephemeris.js';

const astro = createRequire(import.meta.url)('astronomy-engine');
const solar = JSON.parse(readFileSync('src/solar.json', 'utf8'));
const epoch = Date.parse(solar.epoch);
const frame = new Matrix4().makeRotationY(0.79).multiply(new Matrix4().makeRotationX(1.2));
const home = new Vector3(21, 34, 55);
const bodies = Object.fromEntries(catalog.map(({ id }) => [id, { pos: home.clone() }]));
const refs = catalog.map(({ id }) => bodies[id].pos);
const update = makeEphemeris(solar, frame, bodies);
const toKm = ({ x, y, z }) => new Vector3(x, y, z).multiplyScalar(AU).applyMatrix4(frame);

let planetError = 0,
  moonError = 0;
for (const days of [0, 0.25, 1, 7, 30, -14, 90, 180, 365, 0]) {
  update(days);
  const date = new Date(epoch + days * 86400000);
  for (const { id, name, i } of catalog) {
    const p = bodies[id].pos;
    assert.equal(p, refs[i], id + ' position object replaced');
    if (i >= 10) {
      assert.deepEqual(p, home);
      continue;
    }
    if (!days) assert.deepEqual(p, new Vector3(...solar[id]).applyMatrix4(frame));
    if (id === 'sun') {
      assert.equal(p.length(), 0);
      continue;
    }
    if (id === 'moon') {
      const relative = p.clone().sub(bodies.earth.pos);
      const expected = toKm(astro.GeoMoon(date));
      moonError = Math.max(moonError, relative.distanceTo(expected) / expected.length());
    } else {
      const expected = toKm(astro.HelioVector(name, date));
      planetError = Math.max(planetError, p.distanceTo(expected) / expected.length());
    }
  }
}
console.log('Maximum sampled position errors as fractions of orbital radius', {
  planetError,
  moonError,
});
assert(planetError < 0.002);
assert(moonError < 0.1);
