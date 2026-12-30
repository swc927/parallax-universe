// Optional rebuild. Channels encode tileable linear scalar fields, not colour.
// Run node tools/planetDetail.cjs from the repository with Sharp installed.
const sharp = require('sharp');
const n = 1024,
  bits = n - 1;
const { cos, sin, exp, max, min, floor, hypot, abs, round } = Math;
let seed = 618829;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const grids = new Map();
function noise(x, y, m) {
  if (!grids.has(m))
    grids.set(
      m,
      Float32Array.from({ length: m * m }, () => random() - 0.5),
    );
  const grid = grids.get(m);
  const i = floor((x *= m)),
    j = floor((y *= m));
  const dx = x - i,
    dy = y - j;
  const u = dx * dx * (3 - 2 * dx),
    v = dy * dy * (3 - 2 * dy);
  const a = i & (m - 1),
    b = (i + 1) & (m - 1),
    c = (j & (m - 1)) * m,
    d = ((j + 1) & (m - 1)) * m;
  return (
    (grid[a + c] * (1 - u) + grid[b + c] * u) * (1 - v) +
    (grid[a + d] * (1 - u) + grid[b + d] * u) * v
  );
}
const bytes = Buffer.alloc(n * n * 3),
  crater = new Float32Array(n * n);
const norm = (x) => round(min(255, max(0, 255 * x)));
const at = (i, j) => (i & bits) + n * (j & bits);
const flowX = new Float32Array(n * n),
  flowY = new Float32Array(n * n);
for (let j = 0; j < n; j++) {
  for (let i = 0; i < n; i++) {
    const x = i / n,
      y = j / n,
      k = at(i, j);
    const u = x + 0.031 * noise(x, y, 8) + 0.011 * noise(x, y, 32) + 0.003 * noise(y, x, 128);
    const v = y + 0.031 * noise(y, x, 8) + 0.011 * noise(y, x, 32) + 0.003 * noise(x, y, 128);
    let ridge = 0,
      weight = 1;
    for (let o = 8; o <= 512; o *= 2) {
      const h = max(0, 0.74 - abs(noise(u, v, o)) * 1.84);
      ridge += weight * h * h;
      weight = weight * 0.45 + 0.25 * weight * h;
    }
    bytes[3 * k] = norm(0.09 + 0.78 * ridge + 0.07 * noise(x, y, 512));
    crater[k] = 0.57 + 0.22 * noise(u, v, 16) + 0.14 * noise(u, v, 64) + 0.12 * noise(u, v, 256);
    flowX[k] = x;
    flowY[k] = y;
  }
}
// Overlapping impact basins include a shallow floor, raised rim, ejecta
// and, for the larger diameters, a central peak. Later rims cut older ones.
for (let h = 0; h < 1480; h++) {
  const x = n * random(),
    y = n * random(),
    r = 3.1 + 49 / (1 + h * 0.058);
  const scale = 0.33 + 0.36 * random(),
    peak = r > 13 ? random() * 0.32 : 0;
  const maxDist = 1.52 * r;
  for (let j = floor(y - maxDist); j <= y + maxDist; j++) {
    for (let i = floor(x - maxDist); i <= x + maxDist; i++) {
      let d = hypot(i - x, j - y) / r;
      if (d > 1.52) continue;
      const k = at(i, j);
      d += 0.1 * (bytes[k * 3] / 255 - 0.48);
      const floorCut = -0.58 * min(1, max(0, (1 - d) * 2.4));
      const rim = 0.28 * exp(-(((d - 0.99) / 0.116) ** 2));
      const ring = 0.08 * exp(-(((d - 1.13) / 0.22) ** 2));
      const mound = peak * exp(-((d / 0.18) ** 2));
      crater[k] += scale * (floorCut + rim + ring + mound);
    }
  }
}
// Turbulent shear. Rotate the lookup field within periodic, nested eddies.
for (let h = 0; h < 640; h++) {
  const x = n * random(),
    y = n * random(),
    r = 7 + 206 / (1 + h * 0.05);
  const strength = (random() < 0.5 ? -1 : 1) * (1.3 + random() * 3.8);
  const aspect = 0.58 + 0.42 * random();
  for (let j = floor(y - r); j <= y + r; j++) {
    for (let i = floor(x - r); i <= x + r; i++) {
      let dx = i - x,
        dy = (j - y) / aspect,
        d2 = (dx * dx + dy * dy) / (r * r);
      if (d2 >= 1) continue;
      const k = at(i, j),
        phi = strength * (1 - d2) ** 3;
      const u = flowX[k] * n - i + dx,
        v = (flowY[k] * n - j) / aspect + dy;
      flowX[k] = (i + u * cos(phi) - v * sin(phi) - dx) / n;
      flowY[k] = (j + (v * cos(phi) + u * sin(phi) - dy) * aspect) / n;
    }
  }
}
for (let k = 0; k < n * n; k++) {
  const x = flowX[k],
    y = flowY[k];
  const a = x + 0.013 * noise(x, y, 8) + 0.004 * noise(x, y, 32);
  const b = y + 0.013 * noise(y, x, 8) + 0.004 * noise(y, x, 32);
  const f =
    0.47 * noise(a, b * 2, 8) +
    0.54 * noise(a, b * 4, 16) +
    0.28 * noise(a, b * 4, 32) +
    0.21 * noise(a, b * 4, 64) +
    0.09 * noise(a, b * 2, 256);
  bytes[3 * k + 1] = norm(crater[k]);
  bytes[3 * k + 2] = norm(0.5 + f);
}
// Trace sediment paths on a torus. Downslope transport carves branching
// gullies and deposits loose material in hollows and along valley floors.
const height = new Float32Array(n * n);
for (let k = 0; k < height.length; k++) height[k] = bytes[k * 3] / 255;
for (let drop = 0; drop < 255000; drop++) {
  let x = random() * n,
    y = random() * n,
    dx = 0,
    dy = 0,
    load = 0;
  for (let step = 0; step < 52; step++) {
    const i = floor(x),
      j = floor(y),
      u = x - i,
      v = y - j;
    const a = at(i, j),
      b = at(i + 1, j),
      c = at(i, j + 1),
      d = at(i + 1, j + 1);
    const h =
      (1 - v) * ((1 - u) * height[a] + u * height[b]) + v * ((1 - u) * height[c] + u * height[d]);
    dx = 0.28 * dx + (1 - v) * (height[a] - height[b]) + v * (height[c] - height[d]);
    dy = 0.28 * dy + (1 - u) * (height[a] - height[c]) + u * (height[b] - height[d]);
    const speed = hypot(dx, dy);
    if (speed < 0.00001) break;
    x += dx / speed;
    y += dy / speed;
    dx *= 0.092 / speed;
    dy *= 0.092 / speed;
    const r = floor(x),
      s = floor(y),
      f = x - r,
      g = y - s;
    const q =
      (1 - g) * ((1 - f) * height[at(r, s)] + f * height[at(r + 1, s)]) +
      g * ((1 - f) * height[at(r, s + 1)] + f * height[at(r + 1, s + 1)]);
    const cap = max(0, h - q) * 5 * (1 - step / 52);
    const change =
      cap > load
        ? min(0.016, (cap - load) * 0.14, (h - q) * 0.93)
        : -min(load, (load - cap) * 0.31);
    height[a] -= change * (1 - u) * (1 - v);
    height[b] -= change * u * (1 - v);
    height[c] -= change * (1 - u) * v;
    height[d] -= change * u * v;
    load += change;
    if (q - h > 0.082) break;
  }
}
for (let k = 0; k < height.length; k++) {
  const x = k & bits,
    y = floor(k / n);
  const smoothed =
    (crater[at(x - 1, y)] + crater[at(x + 1, y)] + crater[at(x, y - 1)] + crater[at(x, y + 1)]) *
    0.25;
  bytes[k * 3] = norm((height[k] - 0.36) * 1.27 + 0.36);
  bytes[k * 3 + 1] = norm(0.33 * smoothed + 0.67 * crater[k]);
}
sharp(bytes, { raw: { width: n, height: n, channels: 3 } })
  .webp({ lossless: true, effort: 6 })
  .toFile('assets/planetDetail.webp');
