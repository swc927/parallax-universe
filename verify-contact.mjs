import assert from 'node:assert/strict';
import { Vector3, Object3D } from 'three';
import { drive } from './src/drive.js';
import { beginDescent, contactFrame, intersectsWorld } from './src/entry.js';
import { radial } from './src/sphereflight.js';
import { catalog } from './src/catalog.js';
import { localPilot } from './src/lowflight.js';

const unit = (x, y, z) => new Vector3(x, y, z);
const landable = catalog.filter((b) => b.site);
let n = 0;
for (const b of landable) {
  const body = { ...b, pos: unit(0, 0, 0), disk: new Object3D() };
  body.disk.rotation.set(0.09, 0.15 * b.i, -0.3);
  for (const speed of [1, 6, 192]) {
    for (const hz of [4, 30, 60]) {
      for (const offset of [0, 0.95]) {
        const p = unit(offset, 0, 2.55).multiplyScalar(b.r),
          velocity = unit(0, 0, 0);
        const direction = unit(0, 0, -1);
        assert(intersectsWorld(body, p, direction));
        let hit = 0;
        for (let frame = 0; frame < 40 * hz && !hit; frame++) {
          drive({
            position: p,
            velocity,
            body,
            bodies: [body],
            direction,
            seconds: 1 / hz,
            multiplier: speed,
            onContact(selected, travel) {
              assert.equal(selected, body);
              const direction = p.clone().normalize();
              const c = contactFrame(body, p, travel, unit(0, 1, 0), direction);
              assert(Math.abs(c.phase - 0.5) < 1e-6);
              const point = radial(c.frame).applyQuaternion(body.disk.quaternion);
              assert(point.distanceTo(direction) < 1e-7, 'surface coordinate');
              assert(Math.abs(p.length() / body.r - 1) < 1e-8, 'first physical contact');
              assert.equal(velocity.length(), 0);
              hit++;
            },
          });
        }
        assert.equal(hit, 1, body.name + ' at ' + speed + '×');
        n++;
      }
    }
  }
  const flyby = unit(1.01, 0, 0.2).multiplyScalar(b.r);
  assert(!intersectsWorld(body, flyby, unit(0, 0, -1)));
  drive({
    position: flyby,
    velocity: unit(0, 0, -b.r * 40),
    direction: unit(0, 0, -1),
    seconds: 0.25,
    multiplier: 1,
    body,
    bodies: [body],
    onContact() {
      assert.fail('Near miss entered a world');
    },
  });
  assert(flyby.z < 0);
  for (const type of [
    'clear',
    ...(!b.giant ? ['obstructed'] : []),
    ...(b.i === 0 ? ['sea'] : []),
  ]) {
    const site = {
      b: body,
      prepare() {},
      H: () => (type === 'sea' ? -12 : 0),
      isWater: () => type === 'sea',
      clearance: () => (type === 'obstructed' ? 4 : 0),
    };
    const local = (site.local = localPilot(site));
    const landing = beginDescent(site, 0, 0, 0.42, false);
    assert.equal(landing.landing, type === 'clear');
    for (let i = 0; i < 120; i++) local.step(0.04, 0.42, unit(0, 0, 0), false, 1);
    assert.equal(local.active, type !== 'clear');
    if (type === 'clear') assert(Math.abs(local.anchor.y - 0.61) < 0.001);
    if (type === 'sea') assert(Math.abs(local.height - 3.8) < 0.01);
  }
}
for (const body of catalog.filter((b) => b.star || b.id === 'sgr')) {
  const fixed = { ...body, pos: unit(0, 0, 0) },
    p = unit(0, 0, 2 * body.r);
  drive({
    position: p,
    velocity: unit(0, 0, -100 * body.r),
    direction: unit(0, 0, -1),
    seconds: 0.25,
    multiplier: 1,
    body: fixed,
    bodies: [fixed],
    onContact() {
      assert.fail('Tried to land at ' + body.name);
    },
  });
  assert(p.length() > body.r);
}
assert.equal(n, 198);
console.log(
  'PASS | ' +
    n +
    ' contact paths, near misses, dry land, hover, cloud decks and stellar exclusions',
);
