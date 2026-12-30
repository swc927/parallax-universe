import { createRequire } from 'node:module';
import { catalog, AU } from './src/catalog.js';
import { writeFileSync } from 'node:fs';
const astro = createRequire(import.meta.url)('astronomy-engine');
const epoch = '2027-01-02T12:00:00Z';
const data = { epoch };
for (const body of catalog.slice(0, 10)) {
  const { x, y, z } = astro.HelioVector(body.name, new Date(epoch));
  data[body.id] = [x, y, z].map((n) => Math.round(n * AU));
}
writeFileSync('src/solar.json', JSON.stringify(data, null, 2) + '\n');
