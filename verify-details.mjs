import assert from 'node:assert/strict';
import * as T from 'three';
import { displayItem, itemLabels } from './src/scattered.js';
const kinds = new Set();
let count = 0;
for (const name of [...itemLabels, 'Stone']) {
  const item = displayItem(name, 'mars');
  assert(item.isMesh && item.castShadow && item.receiveShadow);
  assert.equal(item.children.length, 0);
  const g = item.geometry,
    b = g.boundingBox;
  const center = b.getCenter(new T.Vector3());
  assert(Math.hypot(center.x, center.z, b.min.y) < 1e-6, name);
  assert(g.boundingSphere.radius > 0.17 && g.boundingSphere.radius < 1.5, name);
  assert(g.index.count > 200 && g.index.count < 170000, name);
  for (const key of ['position', 'color', 'uv', 'normal', 'finish']) {
    const a = g.getAttribute(key);
    assert.equal(a.count, g.attributes.position.count);
    assert(a.array.every(Number.isFinite));
  }
  const f = g.getAttribute('finish');
  assert.equal(f.itemSize, 4);
  for (let i = 0; i < f.count; i++) kinds.add(f.getW(i));
  const material = item.material;
  assert(material.isMeshStandardMaterial && material.vertexColors);
  const shader = { ...T.ShaderLib.standard };
  material.onBeforeCompile(shader);
  assert.match(shader.vertexShader, /partFinish=finish/);
  assert.match(shader.fragmentShader, /roughnessFactor=clamp\(gloss/);
  assert.match(shader.fragmentShader, /metalnessFactor=metallic/);
  assert.match(shader.fragmentShader, /dFdx\(bump\)/);
  item.geometry.dispose();
  material.dispose();
  count++;
}
assert.equal(kinds.size, 17);
assert.throws(() => displayItem('Unknown label'));
console.log(
  'PASS',
  count,
  'centered cargo displays with',
  kinds.size,
  'surface finishes, valid bounds, normals, UVs and PBR channels',
);
