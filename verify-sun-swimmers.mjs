import assert from 'node:assert/strict';
import * as T from 'three';
import { sunSwimmer } from './src/sun-swimmers.js';

for (const [kind, length] of Object.entries({ sail: 4.4, ember: 3.6, orchid: 2.1 })) {
  const a = sunSwimmer(kind, 4);
  const b = sunSwimmer(kind, 5, 1.4);
  const scene = new T.Scene();
  scene.add(a.root, b.root);
  assert.equal(a.length, length);
  assert.equal(b.length, 1.4);
  for (const rig of [a, b]) {
    const size = new T.Box3().setFromObject(rig.root, true).getSize(new T.Vector3());
    assert.ok(Math.abs(size.z / rig.length - 1) < 0.02);
    assert.equal(rig.root.children.length, 3);
  }
  const { cycle, mood } = a.root.children[2].material.uniforms;
  const peer = b.root.children[2].material.uniforms;
  assert.notEqual(cycle.value.x, peer.cycle.value.x);
  let freed = 0;
  for (const [i, child] of a.root.children.entries()) {
    const { geometry, material } = child;
    assert.equal(geometry, b.root.children[i].geometry);
    assert.notEqual(material, b.root.children[i].material);
    for (const attribute of Object.values(geometry.attributes)) {
      assert.ok(attribute.array.every(Number.isFinite));
      assert.equal(attribute.count, geometry.attributes.position.count);
    }
    geometry.addEventListener('dispose', () => freed++);
    if (child.isMesh) {
      const shader = {
        uniforms: {},
        vertexShader: T.ShaderLib.standard.vertexShader,
        fragmentShader: T.ShaderLib.standard.fragmentShader,
      };
      material.onBeforeCompile(shader);
      assert.equal(shader.uniforms.cycle, cycle);
      assert.equal(shader.uniforms.mood, mood);
      assert.match(shader.vertexShader, /transformed=flex\(position\)/);
      assert.match(shader.fragmentShader, /dye\*glow/);
    }
  }
  const phase = cycle.value.x;
  a.animate(0.1, 0.1, { speed: 1, turn: 0.57, alert: 0.75, social: 0.8 });
  b.animate(0.1, 0.1);
  assert.ok(cycle.value.x > phase);
  assert.equal(cycle.value.z, 0.75);
  assert.equal(cycle.value.w, 0.57);
  assert.equal(mood.value.x, 0.8);
  assert.equal(peer.mood.value.x, 0);
  b.animate(0.1, 0.2, { exposure: 1 });
  assert.ok(peer.mood.value.x > 0);
  a.dispose();
  a.dispose();
  assert.equal(freed, 0);
  assert.equal(scene.children.length, 1);
  b.dispose();
  assert.equal(freed, 3);
  assert.equal(scene.children.length, 0);
  console.log(kind, 'passed geometry, animation, social glow and disposal checks');
}
