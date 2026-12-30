import assert from 'node:assert/strict';
import * as T from 'three';
import { localPilot } from './src/lowflight.js';
import { catalog } from './src/catalog.js';
import { planetfall, descentCurve } from './src/planetfall.js';

let count = 0;
for (const b of catalog.filter((b) => b.site)) {
  for (const reduced of [false, true]) {
    for (const first of [false, true]) {
      for (const type of [
        'pad',
        'clear',
        ...(b.giant ? ['offDeck'] : ['obstacle']),
        ...(b.i === 0 ? ['water'] : []),
      ]) {
        const ship = new T.Object3D(),
          cam = new T.PerspectiveCamera(67, first ? 0.71 : 1.6, 0.045, 3600);
        const site = {
          b,
          env: new T.Scene(),
          eye: new T.Vector3(),
          prepare() {},
          H: () => (type === 'water' ? -5 : 0),
          isWater: () => type === 'water',
          clearance: () => (type === 'obstacle' ? 8 : 0),
        };
        site.env.fog = new T.FogExp2(0x99aabb, 0.0028);
        const pilot = (site.local = localPilot(site));
        const x = type === 'offDeck' ? 93 : type === 'pad' ? 0 : 3.5;
        const duration = reduced ? 1.4 : 5.90625;
        const flight = planetfall(site, x, 0, 0.63, type !== 'pad', reduced, duration);
        const safe = type === 'pad' || type === 'clear';
        assert.equal(flight.touchdown, safe);
        assert.equal(flight.water, type === 'water');
        assert(pilot.active);
        let previous = Infinity,
          speed = Infinity,
          gear = 0;
        for (let i = 0; i <= 90; i++) {
          const t = i / 90;
          flight.pose(
            t,
            ship,
            cam,
            (f) => {
              assert(f >= gear && f <= 1);
              gear = f;
            },
            first,
            1.07,
          );
          assert(flight.altitude < previous && flight.rate <= speed);
          assert.equal(pilot.anchor.distanceTo(ship.position), 0);
          assert(cam.position.toArray().every(Number.isFinite));
          if (!first) {
            const ndc = ship.position.clone();
            cam.updateMatrixWorld();
            ndc.project(cam);
            assert(Math.abs(ndc.x) < 0.99 && Math.abs(ndc.y) < 0.99);
          }
          previous = flight.altitude;
          speed = flight.rate;
        }
        assert.equal(speed, 0);
        assert.equal(gear, Number(safe));
        const view = flight.finish(first);
        assert.equal(pilot.active, !safe);
        assert.equal(pilot.anchor.x, x);
        assert.equal(pilot.height, previous);
        assert.equal(site.env.children.length, 0);
        assert(Number.isFinite(view.yaw + view.pitch));
        if (safe) assert.equal(pilot.anchor.y, 0.61);
        if (type === 'water') assert.equal(pilot.height, 3.8);
        count++;
      }
    }
  }
}
for (let t = 0.05; t < 1; t += 0.1) {
  const f = (s) => descentCurve(s, 520, 0, 6);
  assert(
    Math.abs((f(t - 0.00001).altitude - f(t + 0.00001).altitude) / 0.00012 - f(t).rate) < 0.001,
  );
}
assert.equal(count, 136);
console.log(
  'PASS',
  count,
  'approaches, gear, altitude, camera, cloud cleanup and safe hover on all 11 worlds',
);
