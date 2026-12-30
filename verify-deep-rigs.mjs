import assert from 'node:assert/strict';
import * as T from 'three';
import { deepRig } from './src/deep-rigs.js';

const layer = new T.Group();
const kinds = ['lanternfish', 'angler', 'jelly', 'drifter', 'squid', 'cucumber', 'amphipod'];
const sizes = [];
for (const kind of kinds) {
  const a = deepRig(kind, 19),
    b = deepRig(kind, 64);
  layer.add(a.root, b.root);
  const [body, membrane, halo] = a.root.children;
  const organs = halo.geometry.attributes.position.count;
  assert(body.isMesh && membrane.material.transparent && halo.isPoints);
  assert(organs > 1 && organs < 60);
  assert.equal(a.root.children.length, 3);
  assert.equal(body.geometry, b.root.children[0].geometry);
  assert.notEqual(body.material, b.root.children[0].material);
  // The three passes use the same animation clock. A beam on one
  // individual cannot flash the lights on its neighbours.
  function compile(mesh) {
    const m = mesh.material;
    if (m.isShaderMaterial) return m.uniforms.beat.value;
    const shader = {
      uniforms: {},
      vertexShader: '#include <begin_vertex>',
      fragmentShader: '#include <opaque_fragment>',
    };
    m.onBeforeCompile(shader);
    assert(shader.vertexShader.includes('swim(position)'));
    assert(shader.fragmentShader.includes('base*lamp'));
    return shader.uniforms.beat.value;
  }
  const clock = compile(body);
  assert.equal(clock, compile(membrane));
  assert.equal(clock, compile(halo));
  const second = compile(b.root.children[0]);
  const old = clock.x;
  a.animate(1 / 30, 1, { speed: 1.2, turn: 0.85, exposure: 0.91, alert: 0.8 });
  b.animate(1 / 30, 1);
  assert(clock.x > old && clock.y === 0.8 && clock.w === 0.91);
  assert(second.y === 0 && second.w === 0 && clock !== second);
  assert.notEqual(a.root.children[0].rotation.z, b.root.children[0].rotation.z);
  const box = new T.Box3().setFromObject(a.root, true);
  const size = box.getSize(new T.Vector3());
  const longest = kind === 'jelly' || kind === 'drifter' ? size.y : size.z;
  sizes.push([kind, longest.toFixed(2), organs]);
  assert(longest > 0.73 && longest < 1.35);
  let released = 0,
    materials = 0;
  for (const o of a.root.children) {
    for (const attr of Object.values(o.geometry.attributes))
      assert(attr.array.every(Number.isFinite));
    o.geometry.addEventListener('dispose', () => released++);
    o.material.addEventListener('dispose', () => materials++);
  }
  a.dispose();
  a.dispose();
  assert.equal(released, 0);
  assert.equal(materials, 3);
  b.dispose();
  assert.equal(released, 3);
  assert.equal(layer.children.length, 0);
}
console.log(
  'PASS seven deep-sea rigs, shared geometry, independent response and light state, dimensions, disposal',
  sizes,
);
