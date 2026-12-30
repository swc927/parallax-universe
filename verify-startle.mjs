import assert from 'node:assert/strict';
import { Group, Scene, SpotLight, Vector3 } from 'three';
import { runner, flyer, nearbyLight } from './src/startle.js';

const shore = (x, z) => (z < -9 ? -2 : 0);
const state = { craft: { position: new Vector3() }, local: { active: true, height: 5 } };
const ship = state.craft.position;
const origin = new Vector3(-0.38, 0, -6.55);

// Include the lower frame rates of the browser renderer.
for (const hz of [15, 30, 60])
  for (const large of [true, false]) {
    const dt = 1 / hz,
      root = new Group();
    root.position.copy(origin);
    root.rotation.y = -0.19;
    const safe = [];
    const drive = runner(root, shore, safe, large, 0);
    assert.equal(root.userData.collectible.label, large ? 'Yutyrannus' : 'Psittacosaurus');
    assert.equal(drive.area, safe[0], 'Use the same moving footprint for feet and clearance');
    ship.set(0, 130, 0);
    for (let i = 0; i < hz; i++) drive.step(dt, i * dt, state);
    assert.equal(drive.alert, 0, 'Craft too high to startle animals');
    ship.y = 6;
    let refuge;
    for (let i = 0; i < 25 * hz; i++) {
      if (i === 8 * hz) ship.y = 130;
      const prev = root.position.clone();
      drive.step(dt, i * dt, state);
      const p = root.position;
      if (i === 0) assert(drive.alert > 0 && drive.speed === 0, 'Recognise craft before moving');
      assert(p.z >= -9, 'Do not run into water');
      assert(p.distanceTo(prev) < 6.5 * dt, 'Avoid teleporting');
      assert.equal(safe[0].x, p.x);
      assert.equal(safe[0].z, p.z);
      if (i === 2 * hz) assert(p.distanceTo(origin) > 6, 'Animal did not start running');
      if (i === 6 * hz) refuge = p.clone();
      if (i === 8 * hz) {
        assert(p.distanceTo(origin) > 13, 'Did not reach refuge');
        assert(p.distanceTo(refuge) < 0.2, 'Stay away while ship hovers');
      }
    }
    assert(root.position.distanceTo(origin) < 0.35, 'Return when safe');
  }

const light = new SpotLight(0xffeeee, 900, 65, 0.18);
const scene = new Scene();
scene.add(light);
light.visible = false;
assert.equal(nearbyLight(scene), undefined);
light.visible = true;
light.position.set(-31, 5, 0);
light.target.position.set(0, 2, 0);
assert.equal(nearbyLight(scene), light);
for (const cause of ['descent', 'lamp', 'pulse']) {
  const root = new Group();
  const drive = runner(root, shore, [], true, 0);
  ship.set(0, 125, 0);
  state.local.active = false;
  if (cause === 'descent') ship.y = 17;
  if (cause === 'pulse') state.scare = { point: new Vector3(0, 2, 0), age: 0 };
  for (let i = 0; i < 60; i++) {
    drive.step(1 / 30, i / 30, state, cause === 'lamp' ? light : null);
    if (state.scare) {
      if (i === 0) assert.equal(drive.stagger, 1, 'Direct hit should startle');
      state.scare.age += 1 / 30;
    }
  }
  delete state.scare;
  assert(root.position.x > 4 && drive.stagger < 0.01, cause + ' should provoke escape');
}

for (const bird of [true, false]) {
  const root = new Group();
  const step = bird ? flyer(root, 0, shore) : runner(root, shore, [], false, 1).step;
  ship.set(0, 6, 0);
  state.local.active = true;
  for (let i = 0; i < 45; i++) step(1 / 30, i / 30, state);
  if (bird) {
    assert.equal(root.userData.collectible.label, 'Confuciusornis');
    assert(root.position.y > 10, 'Startled bird should climb');
    assert(Math.abs(root.rotation.z) > 0.1, 'Bird should pitch up');
    ship.y = 130;
    for (let i = 45; i < 450; i++) step(1 / 30, i / 30, state);
    assert(root.position.y < 6, 'Return to initial altitude');
  }
  root.userData.capturing = true;
  const p = root.position.clone(),
    q = root.quaternion.clone();
  for (let i = 0; i < 60; i++) step(1 / 30, i / 30, state);
  assert(p.equals(root.position) && q.equals(root.quaternion), 'Do not fight tractor motion');
  assert(root.visible);
  root.userData.captured = true;
  step(1 / 30, 17, state);
  assert(!root.visible && p.equals(root.position), 'Collected animal remained in scene');
}
console.log(
  'Jehol wildlife verified at 15, 30 and 60 fps, with shore avoidance, return, landing, light, pulse and capture checks.',
);
