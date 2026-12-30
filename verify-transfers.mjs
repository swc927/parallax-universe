import assert from 'node:assert/strict';
import { catalog } from './src/catalog.js';
import { bodies, V, lightAt, animateSystem } from './src/space.js';
import { transfer, nextStop } from './src/transfers.js';
const tour = new Set();
for (let b = bodies.earth; !tour.has(b); b = nextStop(b, bodies)) tour.add(b);
assert.equal(tour.size, catalog.length);
let count = 0,
  worst = 0;
for (const from of catalog)
  for (const to of catalog) {
    if (from === to) continue;
    const position = from.pos
        .clone()
        .addScaledVector(V(0.4, 0.3, 1).normalize(), (from.deep ? 7.6 : 3) * from.r),
      velocity = V();
    const route = transfer(from, to, position, 1, catalog);
    let frames = 0;
    for (; !route.done && frames < 450; frames++) {
      animateSystem(10, from, position);
      route.advance(1 / 30, position, velocity, lightAt(to));
      assert(Number.isFinite(velocity.length()));
      for (const body of catalog)
        if (!body.deep || body.id === 'sgr') {
          assert(
            position.distanceTo(body.pos) >= body.r * 1.005,
            from.id + ' to ' + to.id + ' crossed ' + body.id + ' at ' + route.fraction,
          );
        }
    }
    assert(route.done && velocity.length() === 0);
    assert(position.distanceTo(to.pos) < 8 * to.r);
    worst = Math.max(worst, frames / 30);
    count++;
  }
console.log(
  'PASS |',
  count,
  'guided routes, all arrivals at rest, maximum simulated seconds',
  worst,
);
