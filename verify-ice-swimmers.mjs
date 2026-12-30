import assert from 'node:assert/strict';
import { Box3, Vector3, Scene } from 'three';
import { iceSwimmer } from './src/ice-swimmers.js';
import { alienSpecies } from './src/xeno.js';

function readMaterial(child) {
  if (child.isPoints) return child.material.uniforms;
  const shader = {
    uniforms: {},
    vertexShader: '#include <beginnormal_vertex>\n#include <begin_vertex>',
    fragmentShader: '#include <opaque_fragment>',
  };
  child.material.onBeforeCompile(shader);
  assert(shader.vertexShader.includes('stroke(position)'));
  assert(shader.fragmentShader.includes('pulse.w'));
  return shader.uniforms;
}
const scene = new Scene();
const checks = [];
for (const kind of ['veilray', 'glassfin', 'crown']) {
  const { length } = alienSpecies[kind];
  const one = iceSwimmer(kind, 13),
    two = iceSwimmer(kind, 15, length * 0.78);
  scene.add(one.root, two.root);
  assert.equal(one.length, length);
  assert.equal(two.length, length * 0.78);
  const size = new Box3().setFromObject(one.root, true).getSize(new Vector3());
  assert(size.z > length * 0.92 && size.z < length * 1.08);
  if (kind === 'veilray') assert(size.x > 1.2 * length);
  if (kind === 'crown') assert(size.y > 0.66 * length);
  const parts = one.root.children;
  assert(parts.length <= 3 && parts.at(-1).isPoints);
  const { pulse, mood, stripe } = readMaterial(parts[0]);
  let disposed = 0;
  for (let i = 0; i < parts.length; i++) {
    const m = parts[i],
      q = two.root.children[i];
    assert.equal(m.geometry, q.geometry);
    assert.notEqual(m.material, q.material);
    assert.equal(readMaterial(m).pulse, pulse);
    for (const attr of Object.values(m.geometry.attributes))
      assert(attr.array.every(Number.isFinite));
    m.geometry.addEventListener('dispose', () => disposed++);
  }
  const start = pulse.value.x;
  const neighbour = readMaterial(two.root.children[0]);
  assert.notEqual(stripe.value, neighbour.stripe.value);
  one.animate(0.1, 3, { speed: 1, turn: 0.81, exposure: 0.61, social: 0.97, alert: 0.7 });
  assert(pulse.value.x > start && pulse.value.z === 0.7 && pulse.value.w === 0.97);
  assert(mood.value.x === 0.81 && mood.value.y === 0.61);
  assert.equal(neighbour.pulse.value.w, 0);
  assert.equal(neighbour.mood.value.y, 0);
  one.animate(0.1, 3.1);
  assert.equal(pulse.value.w, 0);
  const count = parts.length;
  checks.push([kind, count, parts.at(-1).geometry.attributes.diameter.count]);
  one.dispose();
  one.dispose();
  assert.equal(disposed, 0);
  two.dispose();
  assert.equal(disposed, count);
  assert.equal(scene.children.length, 0);
}
assert.throws(() => iceSwimmer('unknown'));
console.log(
  'PASS ice sea swimmers, anatomy, shared geometry, independent pulses, light, social response and cleanup',
  checks,
);
