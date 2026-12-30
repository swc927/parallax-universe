import * as T from 'three';
import assert from 'node:assert/strict';
import { demolition } from './src/collapse.js';

const v = (...a) => new T.Vector3(...a);
const pose = new T.Object3D();
for (const modern of [false, true]) {
  const env = new T.Scene(),
    city = demolition(env, modern);
  const batch = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshStandardMaterial(), 5);
  const x = 24,
    y = modern ? 8 : 0,
    h = modern ? 42 : 8;
  const near = city.create(x, y, -9, 8, 6, h);
  const far = city.create(x, y, -24, 8, 6, h);
  function draw(b, i) {
    pose.position.set(x, y + h / 2, b.z);
    pose.scale.set(b.w, h, b.d);
    pose.updateMatrix();
    batch.setMatrixAt(i, pose.matrix);
    batch.setColorAt(i, new T.Color(0x975132));
    city.bind(b, batch, i);
  }
  draw(far, 0);
  draw(near, 1);
  const fixed = batch.instanceMatrix.array.slice(0, 16);
  const origin = v(x, y + h / 2, 0),
    ray = v(0, 0, -1);
  assert.equal(city.buildingHit(origin, ray, 5.99), null);
  assert.equal(city.buildingHit(origin.clone().setX(x + 5), ray), null);
  const hit = city.buildingHit(origin, ray);
  assert.equal(hit.building, near);
  assert.equal(hit.kind, 'building');
  assert(hit.normal.dot(ray) < -0.99 && Math.abs(hit.point.z + 6) < 1e-6);
  assert.equal(city.damage({}), null);
  const impact = city.damage(hit);
  assert.equal(impact.modern, modern);
  assert.equal(impact.y, y);
  assert.equal(city.damage(hit), null, 'one collapse per building');
  assert.equal(city.buildingHit(origin, ray).building, far);
  city.update(0.5 * impact.duration);
  assert(near.remaining > 0 && near.remaining < h);
  assert.deepEqual(batch.instanceMatrix.array.slice(0, 16), fixed);
  const rubble = env.getObjectByName('Fractured masonry');
  assert(rubble.count > 3 && rubble.count <= 210);
  const snapshot = rubble.instanceMatrix.array.slice();
  city.update(impact.duration);
  assert.equal(near.remaining, 0);
  const settled = rubble.instanceMatrix.array.slice();
  assert.notDeepEqual(settled, snapshot);
  assert(settled.every(Number.isFinite));
  city.update(3);
  assert.deepEqual(rubble.instanceMatrix.array, settled);
  // District refresh repacks intact structures and changes slot indices.
  city.rebind();
  assert.equal(env.children.length, 0);
  const revisit = city.create(x, y, -9, 8, 6, h);
  draw(revisit, 3);
  draw(far, 2);
  city.update(0.1);
  assert.equal(revisit.remaining, 0);
  assert.equal(city.buildingHit(origin, ray).building, far);
  assert.equal(city.damage(hit), null);
  assert.deepEqual(batch.instanceMatrix.array.slice(32, 48), fixed);
  city.dispose();
  assert.equal(env.children.length, 0);
  batch.geometry.dispose();
  batch.material.dispose();
  batch.dispose();
}
console.log(
  'PASS facade range, first impact, neighbour isolation, falling geometry, debris, clearance, rebind and cleanup',
);
