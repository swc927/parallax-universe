import assert from 'node:assert/strict';
import * as T from 'three';
import { blastField } from './src/blast.js';
import { surfaceHit, floorAt } from './src/targeting.js';
const v = (...a) => new T.Vector3(...a);
const site = {
  b: { i: 0 },
  H: () => 0,
  isWater: () => false,
  sun: v(-1, 1, -0.5).normalize(),
  clearance: (x, z, skip) => (!skip && z < -3 ? 11 : 0),
  buildingHit: () => ({ point: v(0, 8, -6), normal: v(0, 0, 1), kind: 'building' }),
};
const hit = surfaceHit(site, v(0, 8, 0), v(0, 0, -1));
assert.equal(hit.kind, 'building');
assert.equal(floorAt(site, 0, -5), 11);
const ridge = { ...site, H: (x, z) => (z < -2.5 ? 12 : 0) };
const blocked = surfaceHit(ridge, v(0, 8, 0), v(0, 0, -1));
assert.equal(blocked.kind, 'ground');
assert(Math.abs(blocked.point.z + 2.5) < 0.01);
const cam = new T.PerspectiveCamera();
const structure = { x: 0, y: 0, z: -10, w: 12, d: 8, h: 18, duration: 3, modern: true };
for (const hz of [15, 30, 60]) {
  const env = new T.Scene(),
    field = blastField(env, site.b);
  const run = (seconds) => {
    for (let i = 0; i < hz * seconds; i++) field.update(1 / hz, site, 0.75, cam);
  };
  field.explode(hit, structure);
  run(0.4);
  const plume = env.getObjectByName('Fire, sparks and smoke');
  const fragments = env.getObjectByName('Impact fragments');
  const light = env.getObjectByProperty('isPointLight', true);
  const has = (kind) => {
    const type = plume.geometry.getAttribute('stage');
    for (let i = 0; i < plume.geometry.instanceCount; i++) if (type.getX(i) === kind) return true;
    return false;
  };
  assert(has(3) && has(4) && light.intensity > 0 && fragments.count > 4);
  run(3);
  assert(has(1) && has(2) && !has(3), 'lingering smoke and fire');
  for (let i = 0; i < 18; i++) field.explode(hit, structure);
  field.eject({ kind: 'sand', point: v(), normal: v(0, 1, 0) });
  run(0.25);
  assert(fragments.count <= 512 && plume.geometry.instanceCount <= 980);
  assert([...fragments.instanceMatrix.array].every(Number.isFinite));
  run(30);
  assert.equal(fragments.count, 0);
  assert.equal(light.intensity, 0);
  assert(!plume.visible);
  field.dispose();
  assert.equal(env.children.length, 0);
}
const moon = new T.Scene(),
  dust = blastField(moon, { i: 1, weather: 'Vacuum' });
dust.eject({ kind: 'ground', point: v(), normal: v(0, 1, 0) });
dust.update(0.06, site, 0.6, cam);
assert(!moon.getObjectByName('Fire, sparks and smoke').visible);
assert(moon.getObjectByName('Impact fragments').visible);
dust.dispose();
console.log(
  'PASS structures, sight lines, ember and flame lifetime, vacuum, bounded debris and disposal at 15/30/60 Hz',
);
