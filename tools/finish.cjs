// Optional rebuild of the single-channel, tileable surface relief. Requires sharp.
const sharp = require('sharp');
const n = 1536,
  pixels = new Float32Array(n * n);
let seed = 183877;
const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const wrap = (x) => ((x % n) + n) % n;
const at = (x, y) => wrap(y) * n + wrap(x);
for (let i = 0; i < pixels.length; i++) pixels[i] = 129 + 30 * (rnd() + rnd() - 1);
for (const size of [2, 4, 8, 16, 32, 64, 128, 256]) {
  const d = n / size,
    v = Float32Array.from({ length: d * d }, () => rnd() - 0.5);
  for (let y = 0; y < n; y++) {
    const j = Math.floor(y / size),
      b = y / size - j;
    for (let x = 0; x < n; x++) {
      const i = Math.floor(x / size),
        a = x / size - i;
      const k = (i + 1) % d,
        l = ((j + 1) % d) * d;
      const u = v[j * d + i] * (1 - a) + v[j * d + k] * a,
        w = v[l + i] * (1 - a) + v[l + k] * a;
      pixels[y * n + x] += (u * (1 - b) + w * b) * (size < 5 ? 26 : 12);
    }
  }
}
function dent(x, y, r, t) {
  for (let j = Math.floor(y - r); j <= y + r; j++)
    for (let i = Math.floor(x - r); i <= x + r; i++) {
      const delta = 1 - Math.hypot(i - x, j - y) / r;
      if (delta > 0) pixels[at(i, j)] -= delta * t;
    }
}
// Fine pinholes, clusters of chipped coating and a handful of long scuffs.
for (let k = 0; k < 3600; k++) {
  const x = rnd() * n,
    y = rnd() * n;
  for (let j = 0; j < 1 + rnd() * 5; j++)
    dent(x + rnd() * 15, y + rnd() * 15, 0.6 + Math.pow(rnd(), 4) * 3, 50 + rnd() * 126);
}
for (let k = 0; k < 465; k++) {
  const x = rnd() * n,
    y = rnd() * n,
    a = rnd() * Math.PI,
    ux = Math.cos(a),
    uy = Math.sin(a);
  const len = 4 + Math.pow(rnd(), 4) * 99;
  for (let j = 0; j < 1 + rnd() * 3; j++) {
    const offset = j * rnd() * 10,
      w = 0.67 + rnd() * 1.3,
      power = 24 + rnd() * 80;
    for (let t = 0; t < len; t += 0.72) {
      if (rnd() < 0.18) continue;
      const drift = offset + Math.sin(t * 0.16) * 0.47 + (0.006 * t * t) / len;
      const i = x + ux * t - uy * drift,
        h = y + uy * t + ux * drift;
      const depth = power * Math.sin((t / len) * Math.PI) * (0.35 + 0.75 * rnd());
      dent(i, h, w, depth);
      dent(i + uy * w, h - ux * w, w * 0.93, -depth * 0.5);
    }
  }
}
const data = Buffer.from(pixels.map((v) => Math.max(0, Math.min(v, 255))));
sharp(data, { raw: { width: n, height: n, channels: 1 } })
  .webp({ quality: 88 })
  .toFile('assets/finish.webp')
  .then((x) => console.log(x.size));
