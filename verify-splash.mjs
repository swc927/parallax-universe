import assert from 'node:assert/strict';
import * as T from 'three';
import { Water } from 'three/addons/objects/Water.js';
import { downwash } from './src/downwash.js';
import { atmosphere } from './src/atmosphere.js';
import { waterImpacts } from './src/splash.js';

const b = { i: 0, weather: 'Showers' };
for (const hz of [15, 30, 60]) {
  const scene = new T.Scene(),
    water = new Water(new T.PlaneGeometry(300, 300));
  water.position.y = -1.15;
  const wash = downwash(scene, b, null, false, water);
  atmosphere(scene, b, null, water);
  const mat = water.material,
    original = mat.fragmentShader;
  assert.equal(waterImpacts(scene, null), null);
  const fx = waterImpacts(scene, water),
    mesh = scene.getObjectByName('Impact spray');
  const { splashCount, splashPoints } = mat.uniforms;
  assert.equal(mesh.visible, false);
  assert.equal(mesh.material.uniforms.splashPoints, splashPoints);
  for (const code of [
    'washPath',
    'precipitation==1.',
    'surfaceNormal+vec3(bend.x',
    'impactFoam,0.,.97',
  ])
    assert(mat.fragmentShader.includes(code), code);
  const site = { sun: new T.Vector3(1, 0, 0) };
  const point = new T.Vector3(26, -1.15, 15);
  fx.impact({ point });
  water.position.x = 300;
  point.set(51, -1.15, -4);
  function run(seconds) {
    for (let i = 0; i < seconds * hz; i++) fx.update(1 / hz, site, 0.8);
  }
  run(1);
  fx.impact({ point });
  run(2);
  assert(mesh.visible);
  assert.equal(mesh.geometry.instanceCount, 1);
  assert.equal(splashCount.value, 2);
  const [front, back] = splashPoints.value;
  assert.deepEqual([front.x, front.y, back.x, back.y], [51, -4, 26, 15]);
  assert(Math.abs(back.z - 3) < 1e-6);
  run(1);
  assert.equal(splashCount.value, 1);
  assert(!mesh.visible);
  run(1);
  assert.equal(splashCount.value, 0);
  for (let i = 0; i < 60; i++) fx.impact({ point: point.set(i, -1.15, 0) });
  assert.equal(splashCount.value, splashPoints.value.length);
  assert.equal(mesh.geometry.instanceCount, splashCount.value);
  assert.equal(splashPoints.value[0].x, 59);
  run(4);
  assert.equal(splashCount.value, 0);
  assert(!mesh.visible);
  fx.dispose();
  assert.equal(scene.getObjectByName('Impact spray'), undefined);
  assert.equal(mat.fragmentShader, original);
  assert(!mat.uniforms.splashPoints);
  wash.dispose();
  mat.dispose();
  water.geometry.dispose();
}
console.log(
  'PASS | Water impact shader composition, anchoring, overlapping hits, bounded spray, wave decay and cleanup at 15/30/60 Hz',
);
