import * as T from 'three';
import assert from 'node:assert/strict';
import { catalog } from './src/catalog.js';
import { passingField } from './src/navigation.js';
import { atmosphere, cycleWeather, conditions } from './src/atmosphere.js';

const scene = new T.Scene(),
  field = passingField(scene);
const v = new T.Vector3(),
  hull = new T.Vector3(0, -1, -8);
field.place(v, 1 / 30, 0, false, false, hull);
const dust = field.root.children.find((o) => o.isPoints);
const streaks = field.root.children.find((o) => o.isLineSegments);
assert(field.root.visible && dust.material.uniforms.gain.value > 0 && !streaks.visible);
const before = dust.material.uniforms.drift.value;
field.place(v, 1 / 30, 0, false, false, hull);
assert(dust.material.uniforms.drift.value > before);
field.place(v.set(0, 0, -37), 1 / 30, 0, false, false, hull);
assert(streaks.visible);
field.place(v, 1 / 30, 0, true, false, hull);
assert(!streaks.visible);
field.place(v, 1 / 30, 0, false, true, hull);
assert(!field.root.visible);
field.reset();
assert.equal(dust.material.uniforms.drift.value, 0);

let sites = 0;
for (const b of catalog.filter((b) => b.site)) {
  const vacuum = b.weather === 'Vacuum';
  const env = new T.Scene(),
    cam = new T.PerspectiveCamera();
  const site = {
    b,
    weather: false,
    snow: false,
    craft: new T.Group(),
    H: (x, z) => x + z,
    local: { active: false },
  };
  const water =
    b.i === 0
      ? { material: { uniforms: {}, fragmentShader: 'vec3 diffuseLight=vec3(0.0);' } }
      : null;
  const update = atmosphere(env, b, null, water);
  const m = env.getObjectByName('Local atmosphere'),
    u = m.material.uniforms;
  update(0.05, site, cam, 1);
  const t = u.time.value;
  update(0.05, site, cam, 1);
  assert(m.geometry.instanceCount > 0 && u.time.value > t && m.layers.test(cam.layers));
  assert.equal(u.power.value, 0);
  assert.equal(conditions(site), vacuum ? 'Airless' : 'Clear');
  site.local.active = true;
  site.craft.position.set(2, 3, -1);
  cycleWeather(site);
  update(0.1, site, cam, 0.5);
  assert.equal(u.power.value, 1);
  assert(u.hull.value.equals(site.craft.position));
  if (vacuum) {
    assert(!site.weather && u.mode.value === 3);
    const a = m.geometry.getAttribute('launch');
    for (let i = 0; i < a.count; i++)
      assert(Math.abs(a.getY(i) - site.H(a.getX(i), a.getZ(i))) < 1e-4);
  } else {
    assert.equal(conditions(site), b.i === 0 ? 'Rain' : b.weather);
    if (water) {
      assert(water.material.fragmentShader.includes('ripple'));
      assert.equal(water.material.uniforms.precipitation.value, 1);
      cycleWeather(site);
      update(0.1, site, cam, 0.5);
      assert.equal(conditions(site), 'Snow');
      assert.equal(u.mode.value, 2);
    }
    cycleWeather(site);
    assert(!site.weather && !site.snow);
  }
  m.geometry.dispose();
  m.material.dispose();
  sites++;
}
assert.equal(sites, 11);
console.log(
  'PASS drift at rest, motion trails, particles on all 11 worlds, weather cycle, terrain heights and water coupling',
);
