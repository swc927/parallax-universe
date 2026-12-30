import * as T from 'three';
import { downwash } from './src/downwash.js';
import { catalog } from './src/catalog.js';
import assert from 'node:assert/strict';
let checked = 0,
  giants = 0;
for (const b of catalog.filter((b) => b.site)) {
  for (const hz of [15, 30, 60])
    for (const ground of b.i === 0 ? [-2, 0] : [0]) {
      const env = new T.Scene(),
        craft = new T.Group();
      const local = { active: true, speed: 0, velocity: new T.Vector3() };
      const H = (x, z) => ground + 0.16 * Math.sin(x + z);
      const sea = ground === -2;
      const site = { craft, H, local, weather: false, sun: new T.Vector3(0, 1, 0) };
      const water = b.i === 0 ? { material: { uniforms: {}, fragmentShader: '' } } : null;
      const field = downwash(env, b, { sand: !sea }, false, water);
      if (b.giant) {
        assert.equal(field, null);
        giants++;
        continue;
      }
      const mesh = env.getObjectByName('Surface drift'),
        attr = mesh.geometry.attributes;
      const tint = new T.Color(0x77eaff);
      const frames = (dt) => {
        for (let j = 0; j < hz * dt; j++) {
          craft.position.addScaledVector(local.velocity, 1 / hz);
          field.update(1 / hz, site, 1, tint);
        }
      };
      craft.position.y = 100;
      frames(1);
      assert.equal(mesh.visible, false);
      craft.position.y = ground + 3;
      frames(2);
      assert.equal(mesh.visible, true);
      assert.equal(!!water?.material.uniforms.washActive.value, sea);
      for (let i = 0; i < mesh.geometry.instanceCount; i++) {
        assert(Number.isFinite(attr.place.getX(i) + attr.place.getY(i) + attr.place.getZ(i)));
        if (b.weather === 'Vacuum') assert(attr.place.getW(i) < 0.1);
      }
      local.velocity.x = 10;
      local.speed = 10;
      frames(1);
      const positions = Array.from({ length: mesh.geometry.instanceCount }, (_, i) =>
        attr.place.getX(i),
      );
      assert(Math.min(...positions) < craft.position.x - 3);
      local.active = false;
      frames(4);
      assert.equal(mesh.visible, false);
      assert(!water?.material.uniforms.washActive.value);
      field.dispose();
      checked++;
    }
}
console.log(
  'PASS |',
  checked,
  'surface/airless tests for launch, translation, decay at 15/30/60Hz +',
  giants,
  'cloud platform exclusions',
);
