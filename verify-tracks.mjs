import assert from 'node:assert/strict';
import * as T from 'three';
import { groundTracks } from './src/tracks.js';

const earth = { i: 0 };
const terrain = (x, z) => (z > 30 ? -5 : 0);
assert.equal(groundTracks({ giant: true }, null, false, terrain), null);
assert.equal(groundTracks(earth, { water: true }, false, terrain), null);
const tracks = groundTracks(earth, { sand: true }, true, terrain);
const material = new T.MeshStandardMaterial();
let compiled = false,
  disposed = false;
material.onBeforeCompile = () => {
  compiled = true;
};
tracks.install(material);
const shader = { ...T.ShaderLib.standard, uniforms: {} };
material.onBeforeCompile(shader);
assert.ok(compiled);
assert.match(shader.fragmentShader, /roughnessFactor\*=/);
const map = shader.uniforms.scourMap.value;
const centre = shader.uniforms.scourCentre.value;
map.addEventListener('dispose', () => {
  disposed = true;
});
const paving = new T.MeshStandardMaterial();
paving.customProgramCacheKey = () => 'stone-slabpaving';
tracks.installPaving(new T.Mesh(new T.BoxGeometry(), paving));
assert.match(paving.customProgramCacheKey(), /scour/);
const { data, width } = map.image;
function strength(x, z) {
  const cx = Math.floor((x - centre.x) / 0.375) + width / 2;
  const cz = Math.floor((z - centre.y) / 0.375) + width / 2;
  const id = 2 * (cx + cz * width);
  return (data[id] * data[id + 1]) / (255 * 255);
}
function fly(x, z, y = 6, active = true, dt = 0.04) {
  tracks.update(dt, { craft: { position: { x, y: y + 0.61, z } }, local: { active, speed: 16 } });
}
fly(0, 0, 27);
fly(0, 0, 1, false);
fly(0, 45, 1);
assert.ok(!data.some(Boolean), 'High flight, inactive pilot or deep water left marks');
fly(0, 0);
fly(8, 0);
fly(8, -8);
assert.ok(strength(4, 0) > 0.7 && strength(8, -4) > 0.7, 'Missing swept path');
assert.equal(strength(1, -7), 0, 'Turn was cut');
fly(8, -8, 6, false, 12);
assert.ok(strength(4, 0) > 0.5 && strength(4, 0) < 0.8, 'Trail should fade after parking');
const original = strength(4, 0);
fly(54, -32);
assert.equal(strength(4, 0), original, 'Rebase moved the trail');
assert.equal(strength(26, -16), 0, 'Teleport painted a connection');
fly(2, 17);
assert.ok(strength(4, 0) > 0.5, 'Reverse rebase lost the trail');
fly(2, 17, 6, false, 180);
assert.equal(strength(4, 0), 0);
fly(65, 0, 2);
const low = strength(65, 0);
fly(73, 0, 12);
assert.ok(low > strength(73, 0) && strength(73, 0) > 0);
tracks.dispose();
assert.ok(disposed);
console.log(
  'PASS ground marks: exclusions, curved flight, altitude, parking, fade, rebase, pavement and disposal',
);
