import assert from 'node:assert/strict';
import * as T from 'three';
import { seabed } from './src/seabed.js';

const scene = new T.Scene();
const bed = seabed(scene);
const root = scene.getObjectByName('Ocean shelf');
const meshes = root.children.slice();
const reef = meshes.filter((m) => m.isInstancedMesh);
const terrain = meshes.filter((m) => m.name === 'Seafloor');
const materials = new Set(meshes.map((m) => m.material));
const geometry = new Set(meshes.map((m) => m.geometry));
const ship = new T.Vector3();
const close = (a, b, tol = 0.00001) => assert(Math.abs(a - b) < tol, `${a} does not match ${b}`);

function checkTiles() {
  const cells = new Map(terrain.map((m) => [[m.userData.tileX, m.userData.tileZ].join(','), m]));
  assert.equal(cells.size, terrain.length);
  const edge = (a, i, b, j) => {
    const attrs = a.geometry.attributes,
      other = b.geometry.attributes;
    const p = attrs.position,
      q = other.position;
    close(p.getX(i) + a.position.x, q.getX(j) + b.position.x);
    close(p.getY(i), q.getY(j));
    close(p.getZ(i) + a.position.z, q.getZ(j) + b.position.z);
    for (const kind of ['normal', 'color'])
      for (let c = 0; c < 3; c++) {
        close(attrs[kind].array[i * 3 + c], other[kind].array[j * 3 + c]);
      }
    // The material tiles periodically. UV repeat counts may differ.
    for (const axis of ['getX', 'getY']) {
      const d = attrs.uv[axis](i) - other.uv[axis](j);
      close(d, Math.round(d));
    }
  };
  const span = Math.sqrt(terrain[0].geometry.attributes.position.count);
  let joins = 0;
  for (const m of terrain) {
    const { tileX: x, tileZ: z } = m.userData;
    const east = cells.get([x + 1, z].join(',')),
      south = cells.get([x, z + 1].join(','));
    joins += Number(!!east) + Number(!!south);
    for (let i = 0; i < span; i++) {
      if (east) edge(m, i * span + span - 1, east, i * span);
      if (south) edge(m, (span - 1) * span + i, south, i);
    }
  }
  const side = Math.sqrt(terrain.length);
  assert.equal(joins, side * (side - 1) * 2);
  for (const coord of ['x', 'z']) {
    const deltas = terrain.map((m) => m.position[coord] - ship[coord]);
    const halfWidth = terrain[0].geometry.parameters.width / 2;
    assert(Math.min(...deltas) - halfWidth <= -80 && Math.max(...deltas) + halfWidth >= 80);
  }
}
function checkBuffers() {
  assert.equal(root.children.length, meshes.length);
  root.children.forEach((m, i) => {
    assert.equal(m, meshes[i]);
    assert(materials.has(m.material));
    assert(geometry.has(m.geometry));
  });
  for (const m of reef) {
    assert(m.count < m.instanceMatrix.count);
    assert(m.instanceMatrix.array.subarray(0, m.count * 16).every(Number.isFinite));
    assert(m.instanceColor.array.subarray(0, m.count * 3).every(Number.isFinite));
  }
}
function sample() {
  return [0, -1.5, 1.75, -6.3, 7.92, 16.5].flatMap((x) =>
    [0, -8, -11, -13.3, -18, 7].map((z) => bed.floor(x + ship.x, z + ship.z)),
  );
}
assert(terrain.length > 0 && reef.length >= 8);
checkTiles();
checkBuffers();
for (let z = 0; z >= -15; z -= 0.25)
  for (let x = -2; x <= 2; x += 0.25) {
    const h = bed.floor(x, z);
    assert(h < -17 && h > -23, 'entry channel must stay clear');
  }
for (const side of [-1, 1]) {
  let crest = -Infinity;
  for (let z = -19; z < -8; z += 0.5)
    for (let x = 5; x <= 8; x += 0.5) {
      crest = Math.max(crest, bed.floor(x * side, z));
    }
  assert(crest >= -11.5 && crest <= -6.5);
}
// Confirm the continuous collision envelope clears major rock and coral
// crowns. Soft grass can move around the vehicle.
function inspectGarden() {
  const matrix = new T.Matrix4(),
    box = new T.Box3();
  let pinnacles = 0,
    sponges = 0,
    grass = 0;
  for (const m of reef) {
    m.geometry.computeBoundingBox();
    for (let i = 0; i < m.count; i++) {
      m.getMatrixAt(i, matrix);
      const [x, y, z] = matrix.elements.slice(12);
      if (Math.hypot(x - ship.x, z - ship.z) > 21) continue;
      if ('REEF_GRASS' in m.material.defines) {
        grass++;
        continue;
      }
      if ('REEF_SPONGE' in m.material.defines) sponges++;
      box.copy(m.geometry.boundingBox).applyMatrix4(matrix);
      if (box.max.y - y > 3 && 'REEF_ROCK' in m.material.defines) pinnacles++;
      assert(bed.floor(x, z) + 1.1 >= box.max.y, `${m.name} crown clearance at ${x}, ${z}`);
    }
  }
  return { pinnacles, sponges, grass };
}
const shallow = inspectGarden();
assert(shallow.grass > 0 && shallow.pinnacles === 0);
const start = sample();
const original = reef.map((m) => m.instanceMatrix.array.slice(0, m.count * 16));
for (const [dx, dz] of [
  [-1024, 1024],
  [512, 0],
  [512, -1024],
  [0.875, -0.25],
  [-0.875, 0.25],
]) {
  bed.shift(dx, dz);
  ship.x += dx;
  ship.z += dz;
  bed.update(1 / 60, 1, ship);
  checkTiles();
  sample().forEach((y, i) => close(y, start[i]));
  reef.forEach((m, i) => {
    const prev = original[i];
    assert.equal(m.count * 16, prev.length);
    for (let j = 0; j < prev.length; j++) {
      const v = prev[j] + (j % 16 === 12 ? ship.x : j % 16 === 14 ? ship.z : 0);
      close(m.instanceMatrix.array[j], v, 0.00015);
    }
  });
}
let deepest = 0;
for (let i = -120; i < 120; i++)
  for (let j = -20; j < 20; j++) {
    const x = i * 5,
      z = j * 5;
    const h = bed.floor(x, z);
    deepest = Math.min(deepest, h);
    assert(h >= -66 && h <= -6.5);
    close(h, bed.floor(x + 0.000001, z - 0.000001), 0.0001);
    close(h, bed.floor(x - 0.000001, z + 0.000001), 0.0001);
  }
assert(deepest < -57);
ship.set(768, -48, 0);
bed.update(0.05, 2, ship);
checkTiles();
checkBuffers();
const deep = inspectGarden();
assert(bed.floor(ship.x, ship.z) < -50);
assert(deep.grass === 0 && deep.pinnacles > 0 && deep.sponges > 5);
for (let k = 0; k < 72; k++) {
  ship.set(-k * 1.28, -6, k * 0.78);
  bed.update(0.05, k * 0.05, ship);
  if (k % 9 === 0) {
    checkBuffers();
    checkTiles();
  }
}
for (const [x, z] of [
  [16, -16],
  [-6791.2, -3701.45],
  [21_539_133.5, 22_797_595.65],
  [0, 0],
]) {
  ship.set(x, -6, z);
  bed.update(0.05, 7, ship);
  checkTiles();
  checkBuffers();
}
sample().forEach((v, i) => close(v, start[i]));
reef.forEach((m, i) =>
  assert.deepEqual(m.instanceMatrix.array.slice(0, m.count * 16), original[i]),
);
const released = new Set();
for (const resource of [...geometry, ...materials, ...reef]) {
  resource.addEventListener('dispose', () => released.add(resource));
}
bed.dispose();
assert.equal(scene.children.length, 0);
assert.equal(released.size, materials.size + geometry.size + reef.length);
console.log('Seabed streaming, normals, clearance, rebase, replay and disposal passed.', {
  tiles: terrain.length,
  instancedBatches: reef.length,
  deepest,
  shallow,
  deep,
});
