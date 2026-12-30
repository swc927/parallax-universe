import assert from 'node:assert/strict';
import * as T from 'three';
import { Gust, proximityResponse } from './src/response.js';

const scene = new T.Scene();
const state = { local: { active: true, speed: 0 }, craft: { position: new T.Vector3(0, 4, 0) } };
const matrices = new T.Matrix4();
function batch(type, size) {
  const mesh = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 2);
  mesh.userData.response = type;
  for (let i = 0; i < 2; i++) {
    matrices.makeScale(size, size, size).setPosition(4 + i * 45, 0, 0);
    mesh.setMatrixAt(i, matrices);
  }
  scene.add(mesh);
  return mesh;
}
const trees = batch('pine', 6),
  rocks = batch('rock', 0.13),
  house = batch(undefined, 20);
const rest = trees.instanceMatrix.array.slice(),
  solid = house.instanceMatrix.array.slice();
const response = proximityResponse(scene);
function advance(n) {
  for (let i = 0; i < n; i++) response.update(1 / 60, state);
}
advance(80);
const a = trees.instanceMatrix.array;
assert(a[4] > 0.075, 'outward canopy deflection');
assert.deepEqual(a.slice(12), rest.slice(12), 'anchored roots and distant trees');
assert.deepEqual(house.instanceMatrix.array, solid, 'static structures');
assert(rocks.instanceMatrix.array[13] > 0, 'loose stone vibration');
const first = a[4];
advance(15);
assert(Math.abs(a[4] - first) > 0.02, 'motion at idle');
state.craft.position.y = 30;
advance(1);
assert.notEqual(a[4], 0, 'spring inertia');
advance(160);
assert.deepEqual(a, rest, 'settled after departure');
state.craft.position.set(40, 4, 0);
matrices.makeScale(5, 5, 5).setPosition(43, 0, 0);
trees.setMatrixAt(0, matrices);
trees.instanceMatrix.needsUpdate = true;
advance(40);
assert(a[4] > 0);
state.local.active = false;
advance(180);
assert.equal(a[12], 43, 'streamed replacement kept its new position');
assert.equal(a[4], 0);
response.dispose();
for (const fps of [12, 30, 60, 120]) {
  const spring = new Gust();
  state.local.active = true;
  for (let i = 0; i < fps * 2; i++) spring.step(1 / fps, i / fps, state, 43, 3, 0, 33);
  assert(spring.x > 0 && spring.x < 2, 'stable at ' + fps + ' FPS');
}
console.log('Surface vibration, anchored roots, range, settling and tile refresh passed');
