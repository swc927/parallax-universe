// Rolling square meshes. Every child ends at an even sample on the next
// level. The four possible hole offsets keep their shared edges coincident.
// A toroidal cache makes work proportional to new rows, not distance flown.
import * as T from 'three';
const { floor, abs, max, min, hypot, sin, cos } = Math;
const smooth = T.MathUtils.smoothstep;
export function hash(a, b) {
  let n = Math.imul(a, 1597334677) ^ Math.imul(b, 3812015801);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
export function noise(x, z) {
  const i = floor(x),
    j = floor(z),
    u = smooth(x - i, 0, 1),
    v = smooth(z - j, 0, 1);
  return (
    (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) +
    (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v
  );
}

export function riverZ(x) {
  return -36 - smooth(abs(x), 116, 460) * (45 * sin(x * 0.0061) + 13 * sin(0.0115 * x));
}
export function landscape(b, local, city) {
  const earth = b.i === 0,
    vacuum = b.i === 1 || b.i === 2;
  const seed = 21.4 * b.i;
  if (b.giant) return () => 0;
  return (x, z) => {
    const r = hypot(x, z);
    // The historical centre is a stable waterfront, with a gently winding
    // channel downstream. Fields and towns continue along both banks.
    if (city) {
      const river = abs(z - riverZ(x));
      const bed = -4.8 * (1 - smooth(river, 17.3, 20));
      if (max(abs(x), abs(z)) < 135) return bed;
      const plains = smooth(river, 158, 395) * smooth(max(abs(x), abs(z)), 135, 305);
      if (!plains) return bed;
      // Low urban terraces extending inland, with wooded round hills beyond.
      return (
        plains *
        (3.4 * noise(x * 0.004, z * 0.007) +
          smooth(river, 300, 610) *
            smooth(noise(x * 0.002, z * 0.003), 0.32, 0.69) *
            (95 * noise(x * 0.005, z * 0.004) + 5 * noise(x * 0.017, z * 0.009)))
      );
    }
    if (r < 114) return local(x, z);
    const a = x + seed * 1300;
    const continent = noise(a * 0.0015, z * 0.0016);
    const mountain = smooth(noise(a * 0.0025 + 14, z * 0.0024), 0.3, 0.76);
    const folds = noise(a * 0.005 + noise(z * 0.004, x * 0.004) * 0.45, z * 0.005);
    const grit = noise(a * 0.039, z * 0.039);
    const ridges = 1 - abs(folds * 2 - 1);
    let elevation =
      (continent - 0.38) * (earth ? 91 : 52) +
      mountain *
        ((0.24 * folds + 0.76 * ridges) * (earth ? 104 : vacuum ? 40 : 58) +
          4 * noise(a * 0.016, z * 0.018)) +
      (grit - 0.5) * 1.35 +
      (noise(a * 0.13, z * 0.13) - 0.5) * 0.22;
    if (earth) elevation -= 8;
    if (vacuum) {
      // Each field cell can host a crater entirely inside it.
      for (const span of [240, 62]) {
        const i = floor(a / span),
          j = floor(z / span);
        const rad = 0.06 + 0.29 * hash(i + 93, j + 3);
        const dx = a / span - i - 0.44 - hash(i, j) * 0.12,
          dz = z / span - j - 0.44 - hash(j + 17, i) * 0.12;
        const q = hypot(dx, dz) / rad;
        if (q < 1.25)
          elevation +=
            span * rad * (0.113 * Math.exp(-((q - 1) ** 2) * 50) - 0.24 * (1 - smooth(q, 0.21, 1)));
      }
    } else if (b.i === 4) {
      const channel = abs(sin(z * 0.008 + noise(x * 0.004, z * 0.003) * 1.7));
      elevation -= smooth(0.42 - channel, 0, 0.32) * 34;
    } else if (b.i === 3) elevation += 3 * sin(x * 0.072 + folds * 6) * (1 - mountain);
    else if (b.i === 14) elevation -= 7 * (1 - smooth(abs(folds - 0.39), 0, 0.031));
    if (r < 413) return T.MathUtils.lerp(local(x, z), elevation, smooth(r, 145, 413));
    return elevation;
  };
}

const radius = 32,
  width = 2 * radius + 1;
function grid(dx, dz, solid) {
  const elements = [];
  for (let z = -radius; z < radius; z++)
    for (let x = -radius; x < radius; x++) {
      if (
        !solid &&
        x >= dx - radius / 2 &&
        x < dx + radius / 2 &&
        z >= dz - radius / 2 &&
        z < dz + radius / 2
      )
        continue;
      const i = x + radius + (z + radius) * width;
      elements.push(i, i + width, i + 1, i + 1, i + width, i + width + 1);
    }
  return new Uint16Array(elements);
}
const grids = [
  grid(0, 0, false),
  grid(1, 0, false),
  grid(0, 1, false),
  grid(1, 1, false),
  grid(0, 0, true),
];
function level(env, b, H, mat, k, city, region) {
  const step = 0.5 * 2 ** k,
    n = width * width,
    span = width;
  const geo = new T.BufferGeometry();
  function attr(name, size) {
    const a = new T.BufferAttribute(new Float32Array(size * n), size);
    a.setUsage(T.DynamicDrawUsage);
    geo.setAttribute(name, a);
    return a;
  }
  const p = attr('position', 3),
    c = attr('color', 3),
    uv = attr('uv', 2);
  const ix = new T.BufferAttribute(grids[k ? 0 : 4].slice(), 1);
  geo.setIndex(ix);
  const land = new T.Mesh(geo, mat);
  land.receiveShadow = true;
  land.frustumCulled = false;
  env.add(land);
  const earth = b.i === 0;
  const scale = region?.sand ? 12 : earth ? 16 : 6;
  const tint = new T.Color(
    region?.tint ??
      (earth
        ? 0xb9c697
        : { 1: 0xb3bdd6, 2: 0xafa89d, 3: 0xffb353, 4: 0xff8b50, 11: 0xd3848d, 14: 0xbadfff }[b.i]),
  );
  const col = new T.Color(),
    basalt = new T.Color(0x92887c),
    beach = new T.Color(0xf9cf92),
    snow = new T.Color(0xf4faff),
    forest = new T.Color(0x729359);
  const cache = new Float32Array(n * 4);
  let oldX = Infinity,
    oldZ = Infinity,
    last = -1;
  // Invalidate only samples touched by an impact, including on the
  // perimeter of a parent level. This also refreshes a stationary camera.
  let dirty = false;
  H.onCrater?.((x, z, r) => {
    if (abs(x - oldX * step) > r + radius * step || abs(z - oldZ * step) > r + radius * step)
      return;
    const left = max(oldX - radius, Math.ceil((x - r) / step)),
      right = min(oldX + radius, floor((x + r) / step));
    const bottom = max(oldZ - radius, Math.ceil((z - r) / step)),
      top = min(oldZ + radius, floor((z + r) / step));
    for (let j = bottom; j <= top; j++)
      for (let i = left; i <= right; i++) {
        const row = ((j % span) + span) % span;
        cache[4 * (row * span + (((i % span) + span) % span))] = NaN;
        dirty = true;
      }
  });
  function update(x, z) {
    const i = floor(x / step),
      j = floor(z / step);
    const cx = i - (i & 1),
      cz = j - (j & 1);
    const which = k ? (i & 1) + 2 * (j & 1) : 4;
    if (which !== last) {
      ix.array.set(grids[which]);
      ix.needsUpdate = true;
      last = which;
    }
    if (cx === oldX && cz === oldZ && !dirty) return;
    dirty = false;
    for (let iz = 0, q = 0; iz < width; iz++) {
      const gz = cz + iz - radius,
        sz = (((gz % span) + span) % span) * span;
      for (let ax = 0; ax < width; ax++, q++) {
        const gx = cx + ax - radius,
          worldX = gx * step,
          worldZ = gz * step;
        const index = 4 * (sz + (((gx % span) + span) % span));
        if (abs(gz - oldZ) > radius || abs(gx - oldX) > radius || Number.isNaN(cache[index])) {
          const y = H(worldX, worldZ);
          const flicker = hash(floor(worldX * 2), floor(worldZ * 2));
          let f = 0.65 + 0.72 * noise(worldX * 0.12, worldZ * 0.12) + 0.23 * flicker;
          col.copy(tint);
          if (region) {
            if (region.trees) {
              col.lerp(forest, 0.3 + 0.53 * smooth(y, 2, 25)).lerp(basalt, smooth(y, 42, 77));
            }
            if (region.ice) col.lerp(snow, flicker * 0.31);
            if (region.shore && !region.ice) col.lerp(beach, 1 - smooth(y, -1, 2));
          } else if (earth) {
            const r = hypot(worldX, worldZ);
            col
              .lerp(basalt, smooth(r, 60, 250))
              .lerp(forest, smooth(r, 150, 360) * (1 - smooth(y, 8, 61)) * 0.72)
              .lerp(snow, smooth(y, 61 + flicker * 12, 89));
            if (city && y < 3) col.lerp(basalt, 0.43);
          }
          col.multiplyScalar((region?.gain ?? (earth ? 1.5 : b.i === 14 ? 4 : 2.3)) * f);
          cache[index] = y;
          cache[index + 1] = col.r;
          cache[index + 2] = col.g;
          cache[index + 3] = col.b;
        }
        p.setXYZ(q, worldX, cache[index], worldZ);
        c.setXYZ(q, cache[index + 1], cache[index + 2], cache[index + 3]);
        uv.setXY(q, worldX / scale, worldZ / scale);
      }
    }
    // Project odd samples onto the exact coarse perimeter to eliminate cracks.
    function seam(q, d) {
      p.setY(q, (p.getY(q - d) + p.getY(q + d)) * 0.5);
      for (let i = 0; i < 3; i++)
        c.array[q * 3 + i] = (c.array[(q - d) * 3 + i] + c.array[(q + d) * 3 + i]) * 0.5;
    }
    for (let i = 1; i < width; i += 2) {
      seam(i, 1);
      seam(n - width + i, 1);
      seam(i * width, width);
      seam((i + 1) * width - 1, width);
    }
    p.needsUpdate = c.needsUpdate = uv.needsUpdate = true;
    // Calculate the normals over the full grid even inside the moving hole.
    // Adjacent index variants then share the same lighting as the pilot moves.
    if (k) geo.index = full;
    geo.computeVertexNormals();
    if (k) geo.index = ix;
    oldX = cx;
    oldZ = cz;
  }
  const full = new T.BufferAttribute(grids[4], 1);
  return { land, update };
}
export function horizon(env, b, H, mat, city, region) {
  const levels = Array.from({ length: 8 }, (_, k) => level(env, b, H, mat, k, city, region));
  return (x, z) => {
    for (const l of levels) l.update(x, z);
  };
}
