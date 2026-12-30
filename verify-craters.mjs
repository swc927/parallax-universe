import assert from 'node:assert/strict';
import * as T from 'three';
import { craterField } from './src/craters.js';
import { horizon } from './src/horizon.js';
import { proximityResponse } from './src/response.js';
import { groundTracks } from './src/tracks.js';
import { surfaceHit } from './src/targeting.js';

const b = { i: 0, site: 'Lakeshore' };
const base = (x, z) => (z < -32 ? -3 : z < -28 ? -0.88 : 0);
assert.equal(craterField({ giant: true }, null, false, base), null);
assert.equal(craterField(b, { water: true }, false, base), null);
const field = craterField(b, null, true, base),
  { H } = field;
const hit = (x, z, kind = 'ground') => field.impact({ point: new T.Vector3(x, H(x, z), z), kind });
assert(!hit(0, -36));
assert(!hit(0, 0, 'water'));
assert(!hit(0, 0, 'building'));
const scene = new T.Scene(),
  mat = new T.MeshStandardMaterial();
const tracks = groundTracks(b, null, true, H);
tracks.install(mat);
field.install(mat);
const shader = { ...T.ShaderLib.standard, uniforms: {} };
mat.onBeforeCompile(shader);
assert(shader.uniforms.scourMap && shader.uniforms.impactMap);
const move = horizon(scene, b, H, mat, true, null);
move(0, 0);
const closest = scene.children[0].geometry;
const centre = (closest.attributes.position.count - 1) / 2;
const rock = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshStandardMaterial(), 1);
rock.userData.response = 'rock';
rock.setMatrixAt(0, new T.Matrix4());
scene.add(rock);
field.installScene(scene);
const response = proximityResponse(scene);
const site = { b, H, isWater: () => false, clearance: () => 0, craft: new T.Group() };
response.update(0.04, site);
assert(hit(0, 0));
const depth = H(0, 0);
const fragments = scene.getObjectByName('Excavated fragments');
assert(fragments.visible && fragments.count > 40);
assert(depth < -0.9 && H(3.15, 0) > 0.12 && H(7, 0) === 0);
function verifyHeight() {
  move(0, 0);
  response.update(0.04, site);
  assert(Math.abs(closest.attributes.position.getY(centre) - H(0, 0)) < 1e-5);
  assert(Math.abs(rock.instanceMatrix.array[13] - H(0, 0)) < 1e-5);
  const down = surfaceHit(site, new T.Vector3(0, 9, 0), new T.Vector3(0, -1, 0));
  assert(Math.abs(down.point.y - H(0, 0)) < 0.002);
}
verifyHeight();
for (let i = 0; i < 14; i++) hit(0.1, 0.1);
// At the water table a repeated shot widens the scar without flooding it.
assert(H(0, 0) <= depth + 1e-6 && H(0, 0) > -1.15 && H(3.15, 0) < 0);
verifyHeight();
move(160, 140);
verifyHeight();
field.update(7);
assert.equal(shader.uniforms.impactTime.value, 7);
assert(hit(-5, -30, 'sand'));
assert(H(-5, -30) > -1.15 && H(-5, -30) < -0.88);
assert.equal(H(-5, -33), -3);
// Force every key into the same hash bucket. The oldest bowl is restored
// without moving the camera or disturbing any other landing height.
for (let j = 1; j <= 30; j++) hit(j * 512, 0);
verifyHeight();
hit(-512, 0);
verifyHeight();
assert.equal(H(0, 0), 0);
for (let j = 1; j <= 30; j++) assert(H(j * 512, 0) < -0.9);
const mars = craterField({ i: 4 }, null, false, () => -8);
assert(mars.impact({ kind: 'sand', point: new T.Vector3() }));
const first = mars.H(0, 0);
assert(first < -9);
mars.impact({ kind: 'sand', point: new T.Vector3() });
assert(mars.H(0, 0) < first);
let cleaned = false;
shader.uniforms.impactMap.value.addEventListener('dispose', () => (cleaned = true));
response.dispose();
tracks.dispose();
field.dispose();
mars.dispose();
assert(cleaned);
console.log(
  'PASS crater excavation, rim, shore, collisions, settling, stationary refresh, revisits, hash collisions and history eviction',
);
