import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { catalog, AU, sky } from './src/catalog.js';
const solar = JSON.parse(readFileSync('src/solar.json'));
assert.equal(catalog.length, new Set(catalog.map((b) => b.id)).size);
assert.equal(catalog.filter((b) => b.site).length, 11);
for (const b of catalog) {
  assert(b.r > 0 && (solar[b.id] || sky[b.id] || b.type === 'Exoplanet'));
  if (!b.deep) assert.equal(readFileSync('assets/' + b.map + '.webp').toString('ascii', 8, 12), 'WEBP');
}
const d = Math.hypot(...solar.earth.map((n, i) => n - solar.moon[i]));
assert(d > 354000 && d < 407000);
assert(Math.abs(1 - Math.hypot(...solar.earth) / AU) < 0.018);
console.log(catalog.length, 'destinations, 11 landing sites, Earth-Moon distance', Math.round(d), 'km');
