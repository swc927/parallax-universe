import assert from 'node:assert/strict';
import * as T from 'three';
import { hadal } from './src/hadal.js';

const scene = new T.Scene();
const bed = hadal(scene);
const root = scene.getObjectByName('Challenger Deep');
const terrain = root.children.filter((m) => !m.isInstancedMesh);
const rocks = root.children.filter((m) => m.isInstancedMesh);
const owned = new Set();
for (const mesh of root.children) {
  for (const item of [mesh.geometry, mesh.material, mesh.material.map]) owned.add(item);
  if (mesh.isInstancedMesh) owned.add(mesh);
}
const cleaned = new Set();
for (const item of owned) item.addEventListener('dispose', () => cleaned.add(item));
assert.equal(terrain.length, 25);
assert.equal(rocks.length, 4);
assert.equal(root.position.y, -10935);
assert(rocks.reduce((sum, m) => sum + m.count, 0) > 3000);
for (let i = 0; i < 16; i++) {
  const a = (i * Math.PI) / 8;
  assert.equal(bed.floor(1.86 * Math.sin(a), 1.86 * Math.cos(a)), -10935);
}
assert(bed.floor(17, 2) > -10929 && bed.floor(-17, 2) > -10929);
function inspect() {
  const tileMap = new Map(terrain.map((m) => [m.userData.tx + ',' + m.userData.tz, m]));
  assert.equal(tileMap.size, terrain.length);
  for (const mesh of terrain) {
    const { tx, tz } = mesh.userData;
    const east = tileMap.get(tx + 1 + ',' + tz),
      south = tileMap.get(tx + ',' + (tz + 1));
    const n = mesh.geometry.parameters.widthSegments + 1;
    assert(owned.has(mesh.geometry) && owned.has(mesh.material));
    const v = new T.Vector3(),
      w = new T.Vector3();
    for (let i = 0; i < n; i++) {
      for (const name of ['position', 'normal', 'color']) {
        const current = mesh.geometry.attributes[name];
        function compare(other, j, k) {
          if (!other) return;
          v.fromBufferAttribute(current, j);
          w.fromBufferAttribute(other.geometry.attributes[name], k);
          if (name === 'position') {
            v.add(mesh.position);
            w.add(other.position);
          }
          assert(v.distanceTo(w) < 0.00001, name + ' tile seam');
        }
        compare(east, (i + 1) * n - 1, i * n);
        compare(south, (n - 1) * n + i, i);
      }
    }
  }
  for (const mesh of rocks) {
    assert(mesh.count <= mesh.instanceMatrix.count);
    assert(Number.isFinite(mesh.boundingSphere.radius) && mesh.boundingSphere.radius > 0);
  }
}
inspect();
const p = new T.Vector3(0, -10930, 0);
let low = 0,
  high = -Infinity;
for (let i = -1200; i <= 1200; i++) {
  const x = 11.73 * i,
    z = 9.342 * i;
  const f = bed.floor(x, z);
  assert(Number.isFinite(f) && f >= -10935 && f <= -10715);
  low = Math.min(low, f);
  high = Math.max(high, f);
}
assert(high - low > 100 && low === -10935);
for (const [x, z] of [
  [-770.9, 1332.2],
  [0, 0],
  [1044.16, -890.1],
  [10820, -7207],
  [-9851, 9940],
]) {
  const expected = bed.floor(x, z);
  p.set(x, expected + 2, z);
  bed.update(0.05, 2, p);
  assert.equal(bed.floor(x, z), expected);
  const sx = -512 * Math.round(x / 512),
    sz = -512 * Math.round(z / 512);
  bed.shift(sx, sz);
  p.x += sx;
  p.z += sz;
  bed.update(0.03, 4, p);
  assert.equal(bed.floor(p.x, p.z), expected);
  inspect();
  bed.shift(-sx, -sz);
}
bed.update(0.01, 7, p.set(0, -10930, 0));
assert.equal(bed.floor(0, 0), -10935);
bed.dispose();
assert.equal(scene.children.length, 0);
assert.equal(cleaned.size, owned.size);
console.log(
  'PASS Challenger Deep sounding, terrain seams, coverage, origin shifts, distant queries, replay and disposal',
  { low, high },
);
