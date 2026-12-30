import { createRequire } from 'node:module';
import { catalog, AU } from './src/catalog.js';
import { writeFileSync } from 'node:fs';
const astro = createRequire(import.meta.url)('astronomy-engine');
const epoch = '2027-01-02T12:00:00Z';
const date = new Date(epoch);
const data = { epoch };
const motion = {};
for (const { id, name } of catalog.slice(0, 10)) {
  // Keep the original rounded heliocentric J2000 positions in kilometres.
  const { x, y, z } = astro.HelioVector(name, date);
  data[id] = [x, y, z].map((n) => Math.round(n * AU));
  if (id === 'sun') continue;
  const lunar = id === 'moon';
  const { vx, vy, vz } = lunar ? astro.GeoMoonState(date) : astro.HelioState(name, date);
  // Astronomy Engine supplies velocity in AU/day and GM in AU³/day².
  // The Moon's mean period in days is from JPL, Earth row for satellite 301.
  // https://ssd.jpl.nasa.gov/sats/elem/
  motion[id] = {
    period: lunar ? 27.322 : astro.PlanetOrbitalPeriod(name),
    gm: (astro.MassProduct(lunar ? 'Earth' : 'Sun') + astro.MassProduct(name)) * AU ** 3,
    velocity: [vx, vy, vz].map((n) => Number((n * AU).toFixed(6))),
  };
}
data.motion = motion;
writeFileSync('src/solar.json', JSON.stringify(data, null, 2) + '\n');
