// The large-scale water mask is the same blue channel used by the orbital
// shader. Below map resolution the landscape is synthetic and repeatable.
import { hash, noise, landscape } from './horizon.js';
import { MathUtils } from 'three';
const { abs, cos, sin, round, floor, hypot, max } = Math;
const { clamp, smoothstep, euclideanModulo } = MathUtils;
const radians = Math.PI / 180;

function sample(image, lat, lon) {
  if (!image?.width) return;
  const x = floor((euclideanModulo(lon + 180, 360) * image.width) / 360);
  const z = clamp(floor(((90 - lat) * image.height) / 180), 0, image.height - 1);
  const tile = document.createElement('canvas');
  tile.width = tile.height = 3;
  const ctx = tile.getContext('2d');
  for (let i = -1; i < 2; i++) {
    const u = euclideanModulo(x + i, image.width);
    for (let j = -1; j < 2; j++) {
      const v = clamp(z + j, 0, image.height - 1);
      ctx.drawImage(image, u, v, 1, 1, i + 1, j + 1, 1, 1);
    }
  }
  const data = ctx.getImageData(0, 0, 3, 3).data;
  return Array.from({ length: 9 }, (_, i) => data.subarray(i * 4, i * 4 + 3));
}

export function regionInfo(b, frame, tex) {
  const { lat, lon } = frame;
  const phi = lat * radians,
    lambda = lon * radians;
  const east = round(100000 * cos(phi) * sin(lambda));
  const pole = round(100000 * sin(phi));
  const meridian = round(100000 * cos(phi) * cos(lambda));
  const seed = floor(hash(east + b.i * 180001, pole + meridian * 3359) * 2147483646) + 1;
  const p = { seed, name: b.site, tint: null, gain: 2.3 };
  const tile = sample(tex[b.map]?.image, lat, lon);
  const [r, g, bl] = tile?.[4] || [88, 105, 75];
  if (b.giant) {
    p.name =
      abs(lat) > 62 ? 'Polar cloud deck' : abs(lat) < 17 ? 'Equatorial clouds' : 'Cloud bands';
    p.cloud = (r << 16) + (g << 8) + bl;
    return p;
  }
  if (frame.passage && ['trappiste', 'proximab'].includes(b.id)) {
    p.water = true;
    p.name = b.id === 'trappiste' ? 'Ice shelf · Imagined ocean' : 'Twilight sea · Imagined ocean';
    return p;
  }
  if (b.i !== 0) {
    const polar = b.i === 4 && abs(lat) > 72;
    const themes = {
      1: [r < 106 ? 'Lunar basin' : 'Crater highlands', r < 106 ? 0x9299a8 : 0xbfc5d2],
      2: ['Crater fields', 0xb4ae9e],
      3: ['Volcanic uplands', 0xffbc63],
      4: polar ? ['Polar cap', 0xfff4e5] : ['Rust plains', r > 170 ? 0xffaf6e : 0xd56d49],
      11: ['Twilight ridges', 0xcb7677],
      14: ['Glacial highlands', 0xbadfff],
    };
    [p.name, p.tint] = themes[b.i] || [b.site, 0xaaa8ab];
    p.gain = b.i === 14 || polar ? 3.9 : 1.42 + g / 130;
    p.ice = polar || b.i === 14;
    return p;
  }
  // A submerged crossing can outlast its original coastal tile.
  if (frame.passage) {
    p.water = true;
    p.name = 'Open water';
    return p;
  }
  const mask = sample(tex.relief?.image, lat, lon);
  const wet = mask
    ? mask.map((c) => c[2] > 127)
    : tile?.map((c) => c[2] > c[0] + 25 && c[2] > c[1] + 10);
  p.water = !!wet?.[4];
  if (wet) {
    let sx = 0,
      sz = 0;
    for (let i = 0; i < 9; i++)
      if (wet[i]) {
        sx += (i % 3) - 1;
        sz += floor(i / 3) - 1;
      }
    const d = hypot(sx, sz);
    if (d) p.shore = { x: sx / d, z: sz / d };
  }
  if (p.water && !p.shore) {
    p.name = 'Open water';
    return p;
  }
  if (abs(lat) > 71 || (bl > 159 && g > 170 && abs(lat) > 40)) {
    p.name = 'Ice field';
    p.tint = 0xe1f2ff;
    p.gain = 4.1;
    p.ice = true;
  } else if (r > g * 1.035 && r > 112 && abs(lat) < 48) {
    p.name = 'Dune field';
    p.tint = 0xffc278;
    p.gain = 3.33;
    p.sand = true;
  } else {
    p.broadleaf = abs(lat) < 41;
    p.name = p.broadleaf ? 'Forest hills' : 'Wooded hills';
    p.tint = 0xa5bc76;
    p.gain = 1.82;
    p.trees = true;
  }
  if (p.shore) p.name = 'Coast';
  return p;
}

// Use a bounded local tangent plane. Re-centre in a different part of the
// noise field for every chart, keeping GPU vertex positions near the origin.
export function regionTerrain(b, p) {
  if (b.giant) return () => 0;
  if (p.water && !p.shore) return () => -54;
  const dx = 360000 + hash(p.seed, 1) * 420000,
    dz = 360000 + hash(p.seed, 2) * 420000;
  const ground = landscape(b, () => 0, false);
  const height = (x, z) => {
    if (p.sand) {
      const w = 0.088 * z + 0.037 * x + 2.7 * noise(x * 0.008, z * 0.013);
      return (
        3.3 * sin(w) -
        0.75 * sin(2 * w) +
        0.55 * noise(x * 0.052, z * 0.064) +
        17 * noise(x * 0.002, z * 0.004)
      );
    }
    if (p.ice)
      return (
        18 * noise(0.004 * x, 0.007 * z) +
        2 * noise(0.025 * x, 0.04 * z) +
        0.32 * noise(0.18 * x, 0.11 * z)
      );
    return ground(x, z);
  };
  const base = height(dx, dz);
  return (x, z) => {
    const d = hypot(x, z),
      ramp = smoothstep(d, 5, 22);
    const lift = p.sand || p.ice ? smoothstep(d, 6, 84) * 8 : 0;
    const h = (height(dx + x, dz + z) - base) * ramp + lift;
    if (b.i !== 0) return h;
    const low = 1.3 * (noise((x + dx) * 0.04, (z + dz) * 0.04) - 0.5);
    if (p.shore) {
      const sea = x * p.shore.x + z * p.shore.z + (p.water ? 86 : -86);
      const bank = sea + 17 * (noise((x + dx) * 0.007, (z + dz) * 0.009) - 0.5);
      const coast = -1.15 - clamp(bank, -42, 90) * 0.12 + low;
      return coast + smoothstep(-bank, 20, 78) * (max(-0.6, h) - coast);
    }
    // Keep inland descents on dry land, grading the centre for touchdown.
    return max(h, (low - 0.14 + 3 * noise((x + dx) * 0.013, (z + dz) * 0.019)) * ramp);
  };
}
