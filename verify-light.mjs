import assert from 'node:assert/strict';
import * as T from 'three';
import { beamOptics, lights } from './src/shiplight.js';

// The flare sprite normally receives a canvas gradient in the browser.
// This test exercises the same scene and lights without rasterising it.
globalThis.document = {
  createElement: () => ({
    getContext: () => ({
      createRadialGradient: () => ({ addColorStop() {} }),
      fillRect() {},
    }),
  }),
};
const scene = new T.Scene();
const ship = new T.Group();
const lamps = lights();
const local = { b: { i: 0 }, H: () => 0 };
let count = 0;
for (let index = 0; index < 6; index++) {
  for (const height of [0.61, 3, 30, 145]) {
    ship.position.y = height;
    for (const angle of [0, 50, 76]) {
      const theta = T.MathUtils.degToRad(angle);
      const aim = { x: 0, y: -Math.cos(theta), z: -Math.sin(theta) };
      const settings = {
        scene,
        ship,
        index,
        aim,
        local,
        dt: 1 / 30,
        time: 0.5,
        power: 0.3,
        beam: true,
      };
      let previous = 0;
      let fixed;
      for (const brightness of [0.05, 0.25, 0.82, 1]) {
        let angleBefore = 0;
        aim.brightness = brightness;
        let output;
        for (const size of [0, 0.55, 1]) {
          aim.size = size;
          lamps.draw(settings);
          const spot = scene.children.find((o) => o.isSpotLight);
          assert(spot.angle > angleBefore && spot.angle < Math.PI / 2, 'Independent aperture');
          angleBefore = spot.angle;
          assert(Math.abs(spot.target.position.y) < 0.15, 'Targeting the ground');
          if (output !== undefined) assert.equal(spot.intensity, output, 'Invariant peak power');
          output = spot.intensity;
          assert(Number.isFinite(output) && output > 0);
          if (height === 145 && angle === 0 && brightness === 1) assert(output > 4e6);
          count++;
        }
        if (fixed !== undefined) assert.equal(angleBefore, fixed, 'Invariant coverage');
        fixed = angleBefore;
        assert(output > previous, 'More power is brighter');
        previous = output;
      }
      settings.beam = false;
      lamps.draw(settings);
      assert(scene.children.filter((o) => o.isLight).every((o) => o.intensity === 0));
    }
  }
}
lamps.detach();
assert.equal(scene.children.length, 0);
assert.equal(beamOptics().brightness, 0.82);
assert.equal(beamOptics().size, 0.55);
console.log(
  'PASS |',
  count,
  'beam settings across six vehicles, four heights, three tilts, extinction and removal',
);
