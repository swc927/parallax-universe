// Imagined waterfronts. The landform and camera are shared for comparison.
// Dates refer to the era represented, not the founding dates of the buildings.
// See CREDITS.md for the museum models, paintings and architectural references.
import * as T from 'three';

export const dynasties = [
  [
    'han',
    'Eastern Han',
    '東漢',
    'c. 150 CE',
    'Watchtowers guard timber granaries and a small river landing.',
  ],
  [
    'tang',
    'Tang',
    '唐朝',
    'c. 750 CE',
    'A brick pagoda rises above walled temple courtyards and trading stalls.',
  ],
  [
    'song',
    'Northern Song',
    '北宋',
    'c. 1100 CE',
    'Walk along the busy trading quay and watch cargo boats pass under a timber arch.',
  ],
  [
    'ming',
    'Ming',
    '明朝',
    'c. 1500 CE',
    'Aligned halls and a gatehouse form the central axis of a walled imperial compound.',
  ],
  [
    'qing',
    'Qing',
    '清朝',
    'c. 1770 CE',
    'A lakeside garden links a terraced pavilion, arched bridge and covered walks.',
  ],
  [
    'modern',
    'Modern China',
    '當代中國',
    '21st century',
    'Glass towers and passenger ferries overlook a paved riverside promenade.',
  ],
].map(([id, name, zh, dates, note]) => ({ id, name, zh, dates, note }));

const { sin, cos, PI, abs, max, min, hypot } = Math;
const smooth = T.MathUtils.smoothstep;
export function cityHeight(baseH) {
  return (x, z) => {
    const radius = max(abs(x), abs(z));
    if (radius > 168) return baseH(x, z);
    const bed = -4.8 * (1 - smooth(abs(z + 36), 17.3, 20));
    return T.MathUtils.lerp(bed, baseH(x, z), smooth(radius, 116, 168));
  };
}

// A side of a curved hip roof with a flared corner. Keep the tile pitches
// in the sloping plane, including the narrow side triangular end caps.
function tileShell(fine, curve) {
  const xyz = [],
    uv = [],
    indices = [],
    cols = fine ? 10 : 4,
    rows = fine ? 4 : 2;
  for (let side = 0; side < 4; side++) {
    const first = xyz.length / 3,
      sg = side < 2 ? 1 : -1;
    for (let j = 0; j <= rows; j++) {
      const v = j / rows,
        hw = 0.5 - 0.31 * v,
        depth = 0.5 * (1 - v);
      for (let i = 0; i <= cols; i++) {
        const u = i / cols,
          s = 2 * u - 1;
        const x = (side % 2 === 0 ? s * hw : hw) * sg;
        const z = (side % 2 === 0 ? depth : -s * depth) * sg;
        const eave = curve * (side % 2 === 0 ? abs(s) ** 4 : abs(s) ** 3) * (1 - v) ** 2;
        xyz.push(x, 0.62 * v + 0.38 * v * v + eave, z);
        uv.push(0.5 + s * (side % 2 === 0 ? hw : depth), v);
        if (i && j) {
          const q = first + j * (cols + 1) + i;
          indices.push(q - cols - 2, q - cols - 1, q, q - cols - 2, q, q - 1);
        }
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function china(env, H, rand, id) {
  const era = dynasties.findIndex((d) => d.id === id);
  if (era < 0) throw Error('Unknown Chinese era ' + id);
  const modern = era === 5,
    garden = era === 4;
  const pole = [0x753d2a, 0xa03220, 0x6c3928, 0xa32e1d, 0x9c261e, 0x495466][era];
  const roofTone = [0x63574b, 0x416060, 0x51575b, 0x626665, 0x4b5359, 0x455266][era];
  const gold = 0xe6ac59,
    ink = 0x272733,
    wood = 0x74422c,
    bronze = 0x365e5a;
  const lightStone = 0xccc1aa,
    tiles = era === 0 ? 0xac8866 : 0xb7b5ad;
  const pick = (a) => a[Math.floor(rand() * a.length)];
  const textures = [],
    materials = {},
    meshes = [],
    blocks = [],
    movers = [],
    dynamic = [];
  function map(name, draw) {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const ctx = c.getContext('2d');
    draw(ctx);
    const tex = new T.CanvasTexture(c);
    tex.name = name;
    tex.anisotropy = 4;
    tex.colorSpace = T.SRGBColorSpace;
    textures.push(tex);
    return tex;
  }
  function distress(ctx, amount) {
    const img = ctx.getImageData(0, 0, 512, 512),
      d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = amount * (rand() - 0.53);
      for (let k = 0; k < 3; k++) d[i + k] += v;
    }
    ctx.putImageData(img, 0, 0);
  }
  function masonry(nx, ny) {
    return map('stone', (c) => {
      c.fillStyle = '#635e55';
      c.fillRect(0, 0, 512, 512);
      const w = 512 / nx,
        h = 512 / ny;
      for (let j = 0; j < ny; j++) {
        for (let i = -1; i < nx; i++) {
          const x = (i + 0.5 * (j % 2)) * w,
            y = j * h;
          const l = 62 + rand() * 19;
          c.fillStyle = 'hsl(32,8%,' + l + '%)';
          c.fillRect(x + 1, y + 1, w - 1.5, h - 1.5);
          c.fillStyle = '#ffffff56';
          c.fillRect(x + 1, y + 1, w - 2, 1.5);
          c.fillStyle = '#05091819';
          c.fillRect(x + 2, y + h - 4, w - 3, 3);
          for (let k = 0; k < 11; k++) {
            c.fillStyle = 'rgba(22,20,15,' + rand() * 0.12 + ')';
            c.fillRect(x + rand() * w, y + rand() * h, w * 0.14, rand() * 3);
          }
        }
      }
      distress(c, 47);
    });
  }
  const roofTex = map('roof', (c) => {
    for (let i = 0; i < 32; i++) {
      const x = i * 16;
      const g = c.createLinearGradient(x, 0, x + 16, 0);
      for (const [r, k] of [
        [0, '#444449'],
        [0.13, '#bebfc0'],
        [0.27, '#ffffff'],
        [0.42, '#949393'],
        [0.57, '#646464'],
        [1, '#cacacb'],
      ])
        g.addColorStop(r, k);
      c.fillStyle = g;
      c.fillRect(x, 0, 16, 512);
      for (let j = 0; j < 16; j++) {
        c.fillStyle = '#171c2b77';
        c.fillRect(x, j * 32, 16, 3);
        c.fillStyle = '#fafafa60';
        c.fillRect(x, j * 32 + 30, 16, 2);
      }
    }
    distress(c, 17);
  });
  const grain = map('wood', (c) => {
    c.fillStyle = '#efdcbf';
    c.fillRect(0, 0, 512, 512);
    for (let j = 0; j < 820; j++) {
      const y = rand() * 512;
      c.beginPath();
      c.moveTo(0, y);
      c.bezierCurveTo(185, y + rand() * 25, 292, y - rand() * 10, 512, y);
      c.strokeStyle = 'rgba(32,18,8,' + rand() * 0.22 + ')';
      c.lineWidth = rand() * 2;
      c.stroke();
    }
    distress(c, 29);
  });
  const roomTex = map('screens', (c) => {
    c.fillStyle = '#3b2720';
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 12; i++)
      for (let j = 0; j < 6; j++) {
        const x = (i * 512) / 12,
          y = (j * 512) / 6;
        const g = c.createLinearGradient(x, y, x, y + 85);
        g.addColorStop(0, '#9d754b');
        g.addColorStop(1, '#f3dcaf');
        c.fillStyle = g;
        c.fillRect(x + 2, y + 2, 38, 81);
        c.strokeStyle = '#392622';
        c.lineWidth = 3;
        c.strokeRect(x + 8, y + 9, 25, 68);
      }
    distress(c, 28);
  });
  function material(tag, settings = {}) {
    const m = new T.MeshStandardMaterial({ roughness: 0.8, ...settings });
    materials[tag] = m;
    return m;
  }
  material('matte');
  material('tile', {
    map: roofTex,
    bumpMap: roofTex,
    bumpScale: 0.055,
    side: T.DoubleSide,
    roughness: 0.46,
  });
  material('wood', { map: grain });
  material('brick', { map: masonry(10, 10) });
  material('slab', { map: masonry(8, 16) });
  material('paper', { map: roomTex, emissiveMap: roomTex, emissive: 0xff8135 });
  material('lamp', { emissive: 0xff5622 });
  material('light', { emissive: 0xffd284 });
  material('metal', { metalness: 0.58, roughness: 0.31 });
  if (modern) {
    const offices = map('glass', (c) => {
      c.fillStyle = '#404e5b';
      c.fillRect(0, 0, 512, 512);
      for (let j = 0; j < 18; j++)
        for (let i = 0; i < 10; i++) {
          c.fillStyle = pick(['#526577', '#8096a0', '#789bad', '#90aebc', '#637a8b']);
          if (rand() < 0.13) c.fillStyle = '#ffdeb5';
          c.fillRect(i * 51.2 + 2, j * 28.45 + 1, 48, 24);
          c.fillStyle = '#e2faff55';
          c.fillRect(i * 51.2, j * 28.45, 51, 1);
        }
    });
    material('glass', {
      map: offices,
      metalness: 0.46,
      roughness: 0.22,
      emissiveMap: offices,
      emissive: 0xb1c8ff,
    });
  }
  // Thousands of individual leaves are drawn once on this cutout atlas.
  // Intersecting, nonparallel sprays retain a crown in the aerial view.
  const leafMap = map('canopy', (ctx) => {
    for (let spray = 0; spray < 45; spray++) {
      const a = rand() * PI * 2,
        r = 44 + Math.sqrt(rand()) * 143;
      const x = 256 + cos(a) * r,
        y = 256 + sin(a) * r;
      ctx.strokeStyle = '#777064';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(256, 256);
      ctx.quadraticCurveTo(x, 290, x, y);
      ctx.stroke();
      for (let i = 0; i < 106; i++) {
        const q = rand() * PI * 2,
          l = rand() * 66;
        const px = x + cos(q) * l,
          py = y + sin(q) * l;
        const lum = 42 + (1 - py / 512) * 28 + rand() * 32;
        ctx.fillStyle = 'hsl(68,8%,' + lum + '%)';
        ctx.beginPath();
        ctx.ellipse(px, py, 7 + rand() * 7, 2 + rand() * 5, q, 0, 2 * PI);
        ctx.fill();
      }
    }
  });
  material('foliage', { map: leafMap, alphaTest: 0.47, side: T.DoubleSide, roughness: 0.9 });
  const curve = [0.12, 0.19, 0.26, 0.28, 0.39, 0.24][era];
  const shapes = {
    box: new T.BoxGeometry(),
    rod: new T.CylinderGeometry(0.5, 0.5, 1, 10),
    ball: new T.SphereGeometry(0.5, 10, 7),
    cone: new T.CylinderGeometry(0.04, 0.5, 1, 12),
    robe: new T.CylinderGeometry(0.32, 0.5, 1, 8),
    tile: tileShell(false, curve),
    fine: tileShell(true, curve),
    leaves: new T.PlaneGeometry(1, 1),
  };
  const rows = new Map(),
    tmp = new T.Object3D(),
    up = new T.Vector3(0, 1, 0),
    dir = new T.Vector3();
  let carrier = null;
  function piece(shape, mat, c, x, y, z, w, h, d, rotation = null) {
    const code = shape + '/' + mat;
    if (!rows.has(code)) rows.set(code, { g: shapes[shape], m: materials[mat], records: [] });
    tmp.position.set(x, y, z);
    tmp.scale.set(w, h, d);
    if (rotation?.isQuaternion) tmp.quaternion.copy(rotation);
    else tmp.rotation.set(...(rotation || [0, 0, 0]));
    tmp.updateMatrix();
    const rec = { matrix: tmp.matrix.clone(), color: new T.Color(c), carrier };
    rows.get(code).records.push(rec);
    return rec;
  }
  const box = (c, x, y, z, w, h, d, m = 'matte', rot) => piece('box', m, c, x, y, z, w, h, d, rot);
  const cylinder = (c, x, y, z, w, h, m = 'matte') => piece('rod', m, c, x, y, z, w, h, w);
  const ell = (c, x, y, z, w, h, d, m = 'matte') => piece('ball', m, c, x, y, z, w, h, d);
  function beam(c, a, b, r, m = 'wood', shape = 'rod') {
    const [x, y, z] = a,
      [p, q, s] = b;
    dir.set(p - x, q - y, s - z);
    const len = dir.length(),
      rot = new T.Quaternion().setFromUnitVectors(up, dir.normalize());
    return piece(shape, m, c, (x + p) / 2, (y + q) / 2, (z + s) / 2, r, len, r, rot);
  }
  function solid(x, z, w, d, h) {
    blocks.push({ x, z, rx: w / 2, rz: d / 2, h });
  }
  function pavement(x, z, w, d, y = 0) {
    const nx = Math.ceil(w / 8),
      nz = Math.ceil(d / 8);
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++)
        box(
          tiles,
          x - w / 2 + ((i + 0.5) * w) / nx,
          y - 0.055,
          z - d / 2 + ((j + 0.5) * d) / nz,
          w / nx,
          0.15,
          d / nz,
          'slab',
        );
  }
  function roof(x, y, z, w, d, h, c, detail) {
    piece(detail ? 'fine' : 'tile', 'tile', c, x, y, z, w, h, d);
    box(c, x, y + h + 0.02, z, w * 0.4, 0.13, 0.16);
    if (!detail) return;
    for (const a of [-1, 1]) {
      ell(gold, x + a * w * 0.195, y + h + 0.13, z, 0.14, 0.22, 0.14, 'metal');
      for (const b of [-1, 1]) {
        let last;
        for (let k = 0; k <= 7; k++) {
          const v = k / 7;
          const now = [
            x + a * w * (0.5 - v * 0.31),
            y + h * (0.62 * v + 0.38 * v * v + curve * (1 - v) ** 2),
            z + b * d * 0.5 * (1 - v),
          ];
          if (last) beam(c, last, now, 0.125, 'matte');
          if (!k)
            beam(gold, now, [now[0] + a * 0.13, now[1] + 0.2, now[2] + b * 0.13], 0.082, 'metal');
          last = now;
        }
        let prior;
        for (let k = -6; k <= 6; k++) {
          const u = k / 6;
          const v = [
            x + (a === 1 ? w * 0.5 * u : b * w * 0.5),
            y + h * curve * abs(u) ** 4 - 0.044,
            z + (a === 1 ? b * d * 0.5 : d * 0.5 * u),
          ];
          if (prior) beam(c, prior, v, 0.115, 'matte');
          prior = v;
        }
      }
    }
  }
  function lantern(x, y, z, k = 1) {
    cylinder(ink, x, y + 0.29 * k, z, 0.035, 0.26 * k);
    ell(0xe04023, x, y, z, 0.43 * k, 0.53 * k, 0.43 * k, 'lamp');
    for (const s of [-1, 1])
      cylinder(0xe09935, x, y + s * 0.241 * k, z, 0.26 * k, 0.06 * k, 'metal');
    cylinder(0xdb4527, x, y - 0.357 * k, z, 0.071 * k, 0.16 * k);
  }
  // Storeys are modular so the same set of posts, screens and roof tiles
  // makes a watchtower, a pavilion, an eaves gallery or a street frontage.
  function hall(x, z, w, d, levels, opt = {}) {
    const {
      focus = false,
      tile = roofTone,
      base = 0,
      plaster = 0xe1cdad,
      rise = 3.05,
      shrink = 0.94,
    } = opt;
    const top = base + levels * rise + 1.1;
    solid(x, z, w + 1.26, d + 1.26, top);
    if (base > 0 && !opt.supported)
      box(lightStone, x, base / 2, z, w + 0.32, base, d + 0.32, 'brick');
    for (let i = 0; i < levels; i++) {
      const a = w * shrink ** i,
        b = d * shrink ** i,
        y = base + i * rise;
      const roofY = y + rise * 0.83;
      const roofH = min(b * 0.27, rise * 0.54);
      box(lightStone, x, y + 0.14, z, a, 0.28, b, 'brick');
      box(
        plaster,
        x,
        y + rise * 0.44,
        z,
        a * 0.83,
        rise * 0.81,
        b * 0.81,
        era === 0 ? 'brick' : 'matte',
      );
      box(pole, x, roofY - 0.26, z, a * 0.98, 0.32, b * 0.98, 'wood');
      box(era === 0 ? wood : bronze, x, roofY - 0.08, z, a * 1.04, 0.135, b * 1.04, 'wood');
      for (const s of [-1, 1]) {
        box(0x927553, x, y + rise * 0.49, z + s * b * 0.41, a * 0.77, rise * 0.37, 0.08, 'paper');
        box(0x927553, x + s * a * 0.416, y + rise * 0.49, z, 0.08, rise * 0.37, b * 0.74, 'paper');
      }
      if (focus) {
        const cols = Math.ceil(a / 2.4);
        for (let j = 0; j <= cols; j++) {
          const px = x + a * 0.91 * (j / cols - 0.5);
          for (const s of [-1, 1]) {
            const pz = z + s * b * 0.453;
            cylinder(pole, px, y + rise * 0.426, pz, 0.218, rise * 0.79);
            cylinder(lightStone, px, y + 0.32, pz, 0.34, 0.18);
            for (let k = 0; k < 3; k++)
              box(
                k === 1 ? gold : bronze,
                px,
                roofY - 0.47 + k * 0.139,
                pz,
                0.36 + k * 0.2,
                0.14,
                0.45 + k * 0.14,
              );
          }
        }
        for (let k = 1; k < 4; k++)
          for (const s of [-1, 1])
            cylinder(
              pole,
              x + s * a * 0.455,
              y + rise * 0.45,
              z + b * 0.91 * (k / 4 - 0.5),
              0.2,
              rise * 0.74,
            );
        if (!i) {
          box(pole, x, y + 1.25, z + 0.411 * b + 0.056, 1.65, 2.13, 0.11, 'wood');
          for (const s of [-1, 1])
            ell(gold, x + s * 0.179, y + 1.25, z + 0.411 * b + 0.132, 0.094, 0.094, 0.06, 'metal');
        }
        if (era > 0 && i === 0)
          for (const s of [-1, 1]) lantern(x + s * a * 0.32, roofY - 0.75, z + b * 0.49);
        if (i > 0)
          for (const s of [-1, 1]) {
            box(wood, x, y + 1, z + s * b * 0.5, a, 0.104, 0.12, 'wood');
            for (let j = 0; j <= 8; j++)
              box(pole, x + a * (j / 8 - 0.5), y + 0.575, z + s * b * 0.5, 0.06, 0.85, 0.06);
          }
      }
      roof(x, roofY, z, a + 1.48, b + 1.45, roofH, tile, focus);
    }
  }
  for (const z of [-16, -56])
    for (let j = -11; j <= 11; j++) {
      box(0xa39e91, j * 9, -1.25, z, 9, 2.7, 0.56, 'brick');
      box(lightStone, j * 9, 0.14, z, 9, 0.15, 0.77, 'slab');
    }
  pavement(0, -12, 170, 8);
  pavement(0, -59, 170, 6);
  pavement(0, 5, 17, 26);
  pavement(0, 35, 8, 34);
  function railing(x, z, n, col, stone = false) {
    for (let i = 0; i <= n; i++) {
      const p = x + i * 1.8;
      box(col, p, 0.51, z, 0.155, 1.03, 0.155);
      ell(stone ? lightStone : gold, p, 1.045, z, 0.2, 0.19, 0.2);
      if (i < n) for (const h of [0.32, 0.89]) box(col, p + 0.9, h, z, 1.8, 0.095, 0.095);
    }
    solid(x + n * 0.9, z, n * 1.8, 0.22, 1.08);
  }
  if (era !== 2) railing(-25.2, -15.2, garden ? 25 : 28, era >= 3 ? lightStone : wood, era >= 3);
  if (!modern) {
    for (const side of [-1, 1]) {
      const w = era === 2 ? 6.6 : 8.2;
      hall(side * 10.6, era === 2 ? -4 : -3, w, 7, era === 0 ? 1 : era === 2 ? 2 : 1, {
        focus: true,
        tile: era === 3 ? 0xd3983a : roofTone,
      });
      hall(side * 11.5, 7.8, 8.9, 8.1, era === 0 ? 1 : 2, { focus: true });
      if (era === 0)
        hall(side * 10.3, -11.5, 5.6, 5.6, 3, { focus: true, plaster: 0xab7552, rise: 2.63 });
      for (let j = 0; j < 7; j++) {
        const radius = 22 + j * 12;
        if (era === 0 && j % 2) continue;
        hall(side * radius, -2, 9 + rand() * 1.8, 9.3, 1 + (rand() > 0.56 ? 1 : 0));
        for (let k = 0; k < (era === 0 ? 2 : 4); k++) {
          if (garden && j % 2) continue;
          hall(side * radius, 16 + k * 15, 8 + rand() * 2.1, 9, 1 + (rand() > 0.65 ? 1 : 0));
        }
      }
    }
    for (let j = -8; j <= 8; j++) {
      if (era === 0 && j % 2) continue;
      for (let k = 0; k < 3; k++) {
        if (abs(j) < (era === 3 ? 4 : garden ? 3 : 2) && k < 2) continue;
        hall(j * 12, -68 - k * 17, 9.4, 9, 1 + Math.floor(rand() * (era === 2 ? 3 : 2)));
      }
    }
  }
  if (era === 0) {
    for (const side of [-1, 1]) {
      hall(side * 8, -65, 7.8, 7, 4, { focus: true, base: 1.4, plaster: 0xc99763 });
      box(0xc99d72, side * 50, 1.72, -61.4, 75, 3.44, 1.3, 'brick');
      solid(side * 50, -61.4, 75, 1.3, 3.44);
    }
    hall(0, -75, 15, 9, 2, { focus: true });
  }
  if (era === 1) {
    // Tapered square brick storeys with recessed arched openings.
    let top = 0;
    for (let j = 0; j < 7; j++) {
      const w = 13 - j * 1.24,
        h = 5.12 - j * 0.385;
      box(0xd1ae83, 0, top + h / 2, -72, w, h, w, 'brick');
      for (let i = 0; i < 3; i++)
        box(
          i === 0 ? 0xb19571 : 0xa7835b,
          0,
          top + h - 0.45 + i * 0.22,
          -72,
          w + 0.34 + i * 0.47,
          0.19,
          w + 0.34 + i * 0.47,
        );
      for (const s of [-1, 1]) {
        const z = -72 + s * w * 0.504;
        box(ink, 0, top + h * 0.41, z, 1.18, h * 0.46, 0.18);
        ell(ink, 0, top + h * 0.645, z, 1.18, 1.16, 0.18);
        for (let k = -2; k <= 2; k++)
          box(0xb1875e, k * w * 0.222, top + h / 2, z, 0.21, h * 0.83, 0.25);
        box(ink, s * w * 0.504, top + h * 0.43, -72, 0.18, h * 0.46, 1.18);
      }
      top += h;
    }
    piece('cone', 'metal', gold, 0, top + 1.6, -72, 1, 3.2, 1);
    solid(0, -72, 14, 14, top + 3.3);
    for (const s of [-1, 1]) hall(s * 13, -66, 10, 7, 1, { base: 1, focus: true });
  }
  function bridge(x1, x2, y, stone) {
    const width = stone ? 4.5 : 6.4;
    const samples = 32,
      dx = x2 - x1;
    const axis = (k, s = 0) => [x1 + dx * k + s, y * sin(k * PI), -15 - 42 * k];
    for (let j = 0; j < samples; j++) {
      const [x, yy, z] = axis(j / samples),
        [u, v, w] = axis((j + 1) / samples);
      const xrot = Math.atan2(v - yy, hypot(u - x, w - z));
      const yaw = Math.atan2(x - u, z - w);
      const q = new T.Quaternion().setFromEuler(new T.Euler(xrot, yaw, 0, 'YXZ'));
      const mid = (yy + v) / 2;
      box(
        stone ? lightStone : wood,
        (x + u) / 2,
        mid - 0.13,
        (w + z) / 2,
        width,
        0.32,
        hypot(u - x, w - z, v - yy) + 0.1,
        stone ? 'brick' : 'wood',
        q,
      );
      for (const s of [-1, 1]) {
        const nx = s * width * 0.49 * cos(yaw),
          nz = -s * width * 0.49 * sin(yaw);
        const col = stone ? lightStone : pole;
        box(col, x + nx, yy + 0.5, z + nz, 0.12, 1.12, 0.12);
        for (const h of [0.41, 0.98])
          beam(col, [x + nx, yy + h, z + nz], [u + nx, v + h, w + nz], 0.112, 'matte');
        if (!stone && j % 2 === 0) {
          const k = min(1, (j + 5) / samples),
            [a, b, c] = axis(k);
          beam(wood, [x + nx, yy - 0.33, z + nz], [a + nx, b - 0.33, c + nz], 0.37);
          beam(wood, [x + nx, yy - 0.93, z + nz], [a + nx, b - 0.3, c + nz], 0.23);
        }
        if (!stone && j % 4 === 2) {
          cylinder(pole, x + nx, yy + 1.32, z + nz, 0.085, 2.61);
          box(wood, x + nx, yy + 2.58, z + nz, 0.75, 0.068, 0.087);
          lantern(x + nx + s * 0.29, yy + 2.18, z + nz, 0.97);
        }
        if (stone && j % 4 === 0) {
          box(lightStone, x + nx, yy + 0.52, z + nz, 0.25, 1.25, 0.25);
          ell(lightStone, x + nx, yy + 1.22, z + nz, 0.29, 0.29, 0.29);
        }
      }
      blocks.push({
        x: (x + u) / 2,
        z: (z + w) / 2,
        rx: width * 0.6,
        rz: 2.3,
        h: mid + (stone ? 1.5 : 2.68),
      });
    }
    if (stone) {
      for (const s of [-1, 1]) {
        for (let i = 0; i < 16; i++) {
          // Extend the pale stone cheeks below the deck at each abutment.
          const v = (i + 0.5) / 16;
          if (v > 0.2 && v < 0.8) continue;
          const [x, y, z] = axis(v);
          const yaw = Math.atan2(-dx, 42);
          const width = 2.06 * s;
          const depth = 3 + (1 - Math.sin(PI * v));
          box(
            lightStone,
            x + cos(yaw) * width,
            y - depth * 0.5 - 0.12,
            z - sin(yaw) * width,
            0.38,
            depth,
            2.91,
            'brick',
            [0, yaw, 0],
          );
        }
      }
    }
    return axis;
  }
  let span;
  if (era === 2) {
    span = bridge(-23, 14, 6.35, false);
    hall(-1, -69, 13, 10, 3, { base: 0.86, focus: true });
    for (const side of [-1, 1]) hall(side * 12, -68, 8, 8, 2, { focus: true });
  }
  if (era === 3) {
    box(0x993022, 0, 3.08, -65, 79, 6.16, 6, 'brick');
    solid(0, -65, 79, 6, 6.16);
    for (let j = -7; j <= 7; j++) box(0xdeac53, j * 5.3, 6.1, -65, 5.36, 0.32, 6.8);
    for (let j = -2; j <= 2; j++) {
      const x = j * 5.6;
      box(0x331c1b, x, 1.49, -61.89, 3, 3, 0.35);
      ell(0x331c1b, x, 3, -61.89, 3, 3, 0.35);
    }
    hall(0, -64, 29, 10, 2, {
      focus: true,
      base: 6.29,
      supported: true,
      tile: 0xe5a630,
      plaster: 0xbe2f19,
      rise: 4,
    });
    for (const s of [-1, 1])
      hall(31 * s, -65, 9, 7, 1, { focus: true, base: 6.29, supported: true, tile: 0xe5a630 });
    hall(0, -86, 29, 16, 2, { tile: 0xe3a33c, base: 5 });
    for (const s of [-1, 1]) {
      const x = s * 5.73;
      for (let j = 0; j < 3; j++)
        box(lightStone, x, 0.2 * j + 0.115, -10, 1.6 - 0.24 * j, 0.23, 1.6 - 0.24 * j, 'slab');
      cylinder(0xdfd6bf, x, 3.2, -10, 0.49, 5.5);
      for (let j = 0; j <= 16; j++) cylinder(lightStone, x, 1 + j * 0.28, -10, 0.542, 0.071);
      box(lightStone, x, 5.43, -10, 2.43, 0.38, 0.49);
      for (const k of [-1, 1]) ell(lightStone, x + k, 5.52, -10, 0.6, 0.63, 0.5);
      cylinder(lightStone, x, 6, -10, 0.83, 0.21);
      ell(lightStone, x, 6.39, -10, 0.55, 0.73, 0.55);
      solid(x, -10, 1.7, 1.7, 6.78);
    }
  }
  if (garden) {
    span = bridge(24, 9, 4.35, true);
    for (let i = 0; i < 8; i++) {
      box(
        i % 3 === 0 ? 0xb6ac91 : 0x828961,
        -5,
        1 + i * 1.64,
        -76,
        36 - 2.64 * i,
        2.2,
        27 - i * 1.86,
        'brick',
      );
      solid(-5, -76, 36 - 2.64 * i, 27 - i * 1.86, 2.1 + 1.64 * i);
    }
    for (let i = 0; i < 39; i++) {
      const y = i * 0.345;
      box(0xd5c8b2, -5, y, -59.9 - i * 0.244, 4.2, 0.38, 0.44, 'brick');
      for (const s of [-1, 1])
        box(lightStone, -5 + 2.29 * s, y + 0.18, -59.9 - i * 0.244, 0.366, 0.77, 0.47);
    }
    hall(-5, -76, 12, 11, 3, {
      focus: true,
      base: 13.5,
      supported: true,
      rise: 4.25,
      tile: 0xe5a432,
      shrink: 0.9,
      plaster: 0xc73829,
    });
    for (const side of [-1, 1])
      hall(-5 + side * 10, -62, 11, 5.6, 1, { focus: true, base: 1.3, tile: 0x769479 });
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++)
        hall(-5 + s * (21 + 10 * i), -62, 8, 4.1, 1, { rise: 2.6, plaster: 0x9a4e33 });
  }
  if (modern) {
    function tower(x, z, w, h, d, accent) {
      solid(x, z, w, d, h + 1);
      box(0xc5d3e2, x, h * 0.5, z, w, h, d, 'glass');
      for (const s of [-1, 1])
        for (const r of [-1, 1])
          box(0xb5c7d6, x + s * w * 0.497, h * 0.5, z + r * d * 0.496, 0.49, h, 0.49, 'metal');
      box(0x8fa3ac, x, h, z, w + 1, 0.45, d + 0.9, 'metal');
      box(0x60717d, x, h + 0.61, z, w * 0.61, 1.22, d * 0.74);
      if (accent) {
        for (let k = 1; k < h / 3; k++)
          box(0x7897aa, x, k * 3, z, w + 0.18, 0.11, d + 0.18, 'metal');
        box(0xaebacb, x, h - 1, z, w + 0.3, 0.25, d + 0.3, 'light');
      }
    }
    for (let i = -6; i <= 6; i++) {
      const x = i * 16;
      const h = 12 + rand() * 27;
      if (i !== 0) tower(x, -68, 9 + 4 * rand(), h, 12, true);
      if (abs(i) > 1) tower(x + rand() * 3, -87, 14, h + rand() * 28, 12, false);
      for (let j = 0; j < 3; j++) {
        if (abs(i) > 1 || j > 0) tower(x, 22 + j * 22, 11, h * 0.54 + rand() * 12, 13, false);
      }
      if (abs(i) > 1) tower(x, -1, 12, h * 0.46, 14, true);
    }
    const x = -1,
      z = -87;
    for (let j = 0; j < 3; j++) {
      const a = (j * PI * 2) / 3;
      cylinder(0xced9e0, x + 2 * sin(a), 16, z + 2 * cos(a), 1.22, 32, 'metal');
      beam(0xb7c1c6, [x + 6 * sin(a), 0, z + 6 * cos(a)], [x, 14, z], 1.62, 'metal');
    }
    for (const [y, d] of [
      [9, 9],
      [30, 7],
      [37, 3.7],
    ]) {
      ell(0xb13960, x, y, z, d, d, d, 'metal');
      for (let j = -2; j <= 2; j++)
        cylinder(
          j === 0 ? 0xbcdcee : 0x7d567f,
          x,
          y + j * d * 0.095,
          z,
          d * (1.02 - j * j * 0.018),
          j === 0 ? 0.37 : 0.103,
          j === 0 ? 'light' : 'metal',
        );
    }
    cylinder(0xe9dedc, x, 35, z, 0.93, 11, 'metal');
    cylinder(0xe9dedc, x, 42, z, 0.24, 8, 'metal');
    ell(0xff4921, x, 46, z, 0.27, 0.27, 0.27, 'lamp');
    solid(x, z, 11, 11, 46);
    for (const s of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const px = s * (14 + 9 * j);
        cylinder(ink, px, 2.57, -13.6, 0.13, 5.14, 'metal');
        box(ink, px, 5.12, -13, 0.44, 0.12, 1.58, 'metal');
        box(0xe3e7dd, px, 5.04, -12.78, 0.38, 0.073, 1.22, 'light');
        solid(px, -13.6, 0.2, 0.2, 5.25);
        for (const k of [-1, 1]) box(ink, px + k * 0.85, 0.29, -6, 0.14, 0.58, 0.5, 'metal');
        for (let k = -2; k <= 2; k++)
          box(0xb87540, px, 0.6, -6 + k * 0.15, 2.2, 0.074, 0.125, 'wood');
      }
      box(0x5c626c, 57 * s, 3, -36, 6, 0.91, 57);
      cylinder(0xd5ced2, 57 * s, 9, -36, 0.97, 20);
      for (let k = 0; k < 10; k++)
        for (const side of [-1, 1])
          beam(
            0xe2d9cf,
            [57 * s, 18 - k * 0.96, -36],
            [57 * s, 3, -36 + side * (26 - 2 * k)],
            0.1,
            'metal',
          );
      solid(s * 57, -36, 6, 58, 20);
    }
  }
  // A few column-mounted signboards, using only local type and short trade names.
  function sign(text, x, y, z) {
    const tex = map('sign', (c) => {
      c.fillStyle = '#1e3233';
      c.fillRect(0, 0, 512, 512);
      c.strokeStyle = '#d8b26f';
      c.lineWidth = 7;
      c.strokeRect(13, 13, 486, 486);
      c.scale(1, 1 / text.length);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#f4d68d';
      c.font = 'bold 354px "Songti SC","SimSun",serif';
      [...text].forEach((ch, j) => c.fillText(ch, 256, 512 * j + 256));
    });
    const type = 'sign' + textures.length;
    material(type, { map: tex, emissiveMap: tex, emissive: 0x281702 });
    box(0xffffff, x, y, z, 0.54, 1.36, 0.081, type);
  }
  function stall(x, z, fabric, tag) {
    for (const dx of [-1, 1])
      for (const dz of [-1, 1]) cylinder(wood, x + dx * 1.39, 1.25, z + dz * 0.72, 0.093, 2.5);
    box(wood, x, 0.7, z, 3, 0.85, 1.54, 'wood');
    box(0xbe905a, x, 1.17, z, 3.35, 0.12, 1.84, 'wood');
    for (const s of [-1, 1])
      box(fabric, x, 2.65, z + s * 0.54, 3.67, 0.07, 1.27, 'matte', [s * 0.39, 0, 0]);
    box(fabric, x, 2.34, z + 1.09, 3.67, 0.26, 0.061);
    for (const s of [-1, 1])
      beam(wood, [x + s * 1.38, 2.46, z + 1.15], [x + s * 1.38, 2.94, z], 0.09);
    if (era > 0) {
      sign(tag, x + 1.39, 1.66, z + 1.12);
      lantern(x - 1.29, 1.95, z + 1.18, 0.76);
    }
    for (let i = -1; i < 2; i++) {
      const px = x + i * 0.82;
      cylinder(0xb27b40, px, 1.3, z + 0.3, 0.68, 0.21);
      cylinder(0xcc9b55, px, 1.39, z + 0.3, 0.71, 0.034);
      for (let k = 0; k < 11; k++)
        ell(
          [0xe59622, 0x87a439, 0x993c2f][i + 1],
          px + sin(k * 2.4) * k * 0.022,
          1.57 - k * 0.013,
          z + 0.3 + cos(k * 2.4) * k * 0.023,
          0.119,
          0.114,
          0.119,
        );
    }
    solid(x, z, 3.58, 2.16, 2.97);
  }
  if (era <= 3) {
    for (const s of [-1, 1]) {
      stall(5.4 * s, -6.86, s === 1 ? 0x994b38 : 0xb88b57, s === 1 ? '茶坊' : '酒肆');
      if (era === 2)
        for (let j = 0; j < 4; j++)
          stall(
            (10 + j * 4.5) * s,
            -8.3,
            pick([0x986328, 0x654936, 0x535f60]),
            j % 2 ? '香藥' : '布帛',
          );
    }
  }
  // Garden trees, planters and trailing willow sprays built from clustered branchlets.
  function tree(x, z, scale, blossom = false) {
    const y = H(x, z);
    const palette = blossom
      ? [0xb76373, 0xd78d8f, 0xeeada4, 0xffdfc9]
      : [0x3d572b, 0x677c35, 0x597239, 0x405d32];
    const h = scale * 3.9;
    beam(0x5f4235, [x, y - 0.12, z], [x + 0.27, y + h, z], 0.29 * scale);
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4,
        px = x + cos(a) * (1.8 - i * 0.15) * scale,
        pz = z + sin(a) * (1.8 - i * 0.15) * scale,
        py = y + h + i * 0.258 * scale;
      beam(0x563629, [x + 0.14, y + h * 0.55, z], [px, py, pz], 0.113 * scale);
      for (let j = 0; j < 4; j++) {
        const r = scale * (2.5 + rand() * 0.8);
        piece(
          'leaves',
          'foliage',
          pick(palette),
          px + rand() * 0.46 - 0.23,
          py + rand() * 0.4 - 0.2,
          pz + rand() * 0.46 - 0.23,
          r * 1.06,
          r * 0.84,
          1,
          [j === 0 ? -PI / 2 : rand() * 0.66 - 0.3, j * 1.05 + a, 0.54 * rand() - 0.27],
        );
      }
    }
    solid(x, z, 3.2 * scale, 3.2 * scale, y + scale * 6.8);
  }
  for (let i = 0; i < 40; i++) {
    const s = i % 2 === 0 ? 1 : -1;
    tree(s * (11 + Math.floor(i / 2) * 4.5), -59.5, 0.65 + rand() * 0.51, garden && i % 3 === 0);
  }
  const pools = [];
  for (const s of [-1, 1]) {
    if (era !== 0) tree(s * (era < 4 ? 13.3 : 8.4), -14, 1.14, garden);
    if (garden)
      for (let i = 0; i < 6; i++) {
        const x = -5 + s * (16.1 - i * 1.5),
          z = -63 - i * 0.95;
        const y = i * 1.64 + 1.95;
        for (let k = 0; k < 8; k++) {
          piece(
            'leaves',
            'foliage',
            pick([0x637840, 0x888542, 0x4f6632]),
            x + sin(k) * 2,
            y,
            z,
            5,
            4,
            1,
            [rand() * 0.82 - 0.4, k, rand()],
          );
        }
      }
    tree(s * 5.84, 3.6, 0.88, garden);
    const px = s * 5.26,
      pz = -2.18;
    if (!modern) {
      const h = garden ? 1.6 : 2.6;
      box(0xb7afa0, px, 0.24, pz, 0.64, 0.48, 0.64, 'brick');
      cylinder(era === 0 ? wood : pole, px, h / 2, pz, 0.11, h);
      for (const dh of [0.083, 0.241, 0.443])
        box(lightStone, px, dh, pz, 0.74 - dh * 0.5, 0.063, 0.74 - dh * 0.5);
      box(wood, px - s * 0.23, h, pz, 0.91, 0.073, 0.09, 'wood');
      beam(wood, [px, h - 0.47, pz], [px - s * 0.445, h, pz], 0.074);
      if (era > 0) lantern(px - s * 0.544, h - 0.451, pz, 1.11);
      else {
        box(0x90341c, px - s * 0.39, h - 0.67, pz, 0.56, 1.27, 0.046);
        for (let j = 0; j < 3; j++)
          box(gold, px - s * 0.39, h - 1.07 - j * 0.061, pz, 0.552, 0.027, 0.066);
      }
      solid(px, pz, 0.7, 0.7, h + 0.1);
    } else {
      box(0xd8d7d0, px, 0.24, pz, 1.83, 0.5, 1.62, 'slab');
      box(0x433823, px, 0.49, pz, 1.59, 0.05, 1.37);
      tree(px, pz, 0.72);
      solid(px, pz, 1.83, 1.62, 0.56);
    }
    const pool = new T.PointLight(modern ? 0xc6dcff : 0xff8842, 0, 10, 1.65);
    pool.position.set(px - s * 0.54, 2.41, pz);
    env.add(pool);
    pools.push(pool);
    for (let j = 0; j < 10; j++)
      tree((29 + j * 6.2) * s, -14, 0.7 + rand() * 0.55, garden && j % 2 === 0);
  }
  // Place moving parts in the same instance batches as static trim. Only
  // updated matrices are recomputed, including the feet and sleeves.
  function moving(fn) {
    const node = new T.Object3D();
    movers.push((t) => {
      fn(node, t);
      node.updateMatrix();
    });
    carrier = node;
    return node;
  }
  function traveller(i, count, onBridge) {
    const period = (onBridge ? 57 : 48) * (1 + 0.13 * sin(i * 6.79));
    const progress = (i + 0.12 + 0.74 * rand()) / count,
      side = i % 2 ? -1 : 1;
    const scale = 0.91 + 0.18 * rand(),
      stride = (onBridge ? 46 : 48) / period;
    const fabric = pick(
      modern
        ? [0x8cabb8, 0x343d4c, 0xcbb6a5, 0x7d8f98]
        : [0x635448, 0x92827b, 0x815343, 0x304d58, 0x58665d, 0x8a6139, 0xb49372],
    );
    let pace = 0;
    const torso = moving((o, t) => {
      const v = (progress + t / period) % 1;
      pace = t * stride * 5.8 + i * 3;
      if (onBridge) {
        const a = span(side === 1 ? v : 1 - v, side * 0.87);
        o.position.set(...a);
        o.rotation.y = Math.atan2(span(1)[0] - span(0)[0], -42) + (side === 1 ? 0 : PI);
      } else {
        o.position.set(side * (48 * v - 24), 0.019, -11.64 + side * 0.78 + sin(i * 3.49) * 0.47);
        o.rotation.y = (side * PI) / 2;
      }
      o.position.y += 0.025 * abs(sin(pace));
      o.scale.setScalar(scale);
    });
    piece('robe', 'matte', fabric, 0, 1, 0, 0.48, 0.73, 0.38);
    if (!modern) piece('robe', 'matte', fabric, 0, 0.69, 0, 0.5, 0.66, 0.39);
    cylinder(0x46332b, 0, 0.948, 0, 0.426, 0.081);
    cylinder(0xac7956, 0, 1.405, 0, 0.144, 0.124);
    ell(0xc08b63, 0, 1.551, 0.022, 0.254, 0.309, 0.265);
    ell(0x231e20, 0, 1.643, -0.018, 0.28, 0.205, 0.281);
    for (const u of [-1, 1]) ell(0x352523, u * 0.052, 1.567, 0.14, 0.023, 0.014, 0.009);
    if (!modern) {
      if (i % 3 === 1) piece('cone', 'wood', 0xc7944a, 0, 1.8, 0, 0.66, 0.208, 0.66);
      else ell(0x261c1a, 0, 1.747, -0.04, 0.137, 0.105, 0.13);
      beam(0xd6c59f, [-0.13, 1.343, 0.061], [0.11, 1.081, 0.171], 0.043, 'matte');
    }
    for (const s of [-1, 1]) {
      moving((o) => {
        o.position.copy(torso.position);
        o.rotation.copy(torso.rotation);
        o.scale.copy(torso.scale);
        o.translateY(0.73 * scale);
        o.rotateX(-s * 0.34 * sin(pace));
      });
      cylinder(ink, s * 0.111, -0.326, 0, 0.132, 0.652);
      ell(0x2d2620, s * 0.111, -0.659, 0.052, 0.141, 0.116, 0.253);
      moving((o) => {
        o.position.copy(torso.position);
        o.rotation.copy(torso.rotation);
        o.scale.copy(torso.scale);
        o.translateY(1.28 * scale);
        o.rotateX(s * 0.37 * sin(pace));
      });
      beam(fabric, [s * 0.167, 0.02, 0], [s * 0.26, -0.493, 0.053], modern ? 0.14 : 0.187, 'matte');
      ell(0xbd8f6c, s * 0.26, -0.506, 0.058, 0.1, 0.144, 0.118);
    }
    carrier = null;
  }
  const pedestrians = era === 0 ? 8 : era === 2 ? 21 : 13;
  for (let i = 0; i < pedestrians; i++) traveller(i, pedestrians, false);
  if (span) for (let i = 0; i < 10; i++) traveller(i, 10, true);
  // Boats stay in the deep channel. Compact canopies pass below the bridges.
  const fleet = [];
  for (let j = 0; j < (era === 2 ? 8 : 5); j++) {
    const lane = [-31, -41, -28, -44, -36][j % 5],
      sign = (j % 5) % 2 ? -1 : 1;
    const speed = (modern ? 3.1 : 1.2) + 0.11 * (j % 5);
    const length = modern ? 11 : 6 + rand() * 2,
      sail = era < 2 || era === 3;
    const node = moving((o, t) => {
      const progress = ((t * speed) / 170 + 0.414 + 0.186 * (j % 5) + (j >= 5 ? 0.5 : 0)) % 1;
      o.position.set((progress - 0.5) * 170 * sign, -1.12 + 0.029 * sin(t * 1.78 + j), lane);
      o.rotation.y = sign < 0 ? PI : 0;
      o.rotation.x = 0.022 * cos(t * 1.15 + j);
    });
    fleet.push({ node, length, height: sail ? 5 : modern ? 2.4 : 1.93 });
    const c = modern ? 0xeeeeeb : 0x573623;
    box(c, 0, 0.14, 0, length - 0.92, 0.65, 2.02, modern ? 'metal' : 'wood');
    for (const k of [-1, 1]) {
      box(c, k * (length / 2 - 0.56), 0.32, 0, 1.39, 0.54, 1.9, modern ? 'metal' : 'wood', [
        0,
        0,
        k * 0.29,
      ]);
      box(0xb47742, 0, 0.533, k * 0.98, length - 0.4, 0.14, 0.09, 'wood');
    }
    if (modern) {
      box(0xe3dfd7, -0.55, 1.08, 0, 6.88, 1.3, 1.9, 'metal');
      box(0x477ba3, -0.55, 1.24, 0, 6.95, 0.66, 1.99, 'glass');
      box(0xe5e6da, -0.55, 1.74, 0, 7.17, 0.17, 2.21);
      box(0xd34124, 0, 0.19, 0, length - 0.87, 0.17, 2.06);
      box(0xffffff, 0.95, 1.06, 1.04, 0.31, 0.11, 0.11, 'light');
    } else {
      piece('rod', 'wood', 0x986640, -1, 1, 0, 1.98, 2.77, 1.73, [0, 0, PI / 2]);
      box(0x593d30, -1, 0.74, 0, 3.01, 0.56, 1.77, 'wood');
      for (const k of [-1, 1]) cylinder(0xb6894c, 1, 0.846, k * 0.55, 0.69, 0.63, 'wood');
      if (sail) {
        cylinder(wood, 0.27, 2.67, 0, 0.1, 5.22);
        const sailTone = j % 2 ? 0xa55837 : 0xdac299;
        box(sailTone, 1.3, 3.53, 0.023, 2.02, 2.94, 0.088);
        for (let i = 0; i < 7; i++) box(wood, 1.3, 2.1 + i * 0.47, 0, 2.21, 0.056, 0.12, 'wood');
        beam(wood, [0.27, 5.21, 0], [-2.63, 0.67, 0], 0.021);
      }
      lantern(-2.45, 1, 0, 0.67);
    }
    carrier = null;
  }

  for (const { g, m, records } of rows.values()) {
    const mesh = new T.InstancedMesh(g, m, records.length);
    mesh.castShadow = mesh.receiveShadow = true;
    const changing = [];
    records.forEach((r, i) => {
      mesh.setMatrixAt(i, r.matrix);
      mesh.setColorAt(i, r.color);
      if (r.carrier) changing.push({ ...r, i });
    });
    if (changing.length) {
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      dynamic.push({ mesh, changing });
    }
    meshes.push(mesh);
    env.add(mesh);
  }
  const pose = new T.Matrix4();
  function update(dt, t, day) {
    for (const fn of movers) fn(t);
    for (const { mesh, changing } of dynamic) {
      for (const { i, matrix, carrier } of changing)
        mesh.setMatrixAt(i, pose.multiplyMatrices(carrier.matrix, matrix));
      const first = changing[0].i;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(first * 16, (mesh.count - first) * 16);
      mesh.instanceMatrix.needsUpdate = true;
    }
    const night = 1 - day;
    for (const pool of pools) pool.intensity = night * (modern ? 7 : 5.2);
    materials.lamp.emissiveIntensity = 0.051 + 1.74 * night;
    materials.light.emissiveIntensity = 0.12 + 1.66 * night;
    materials.paper.emissiveIntensity = 0.041 + 0.91 * night;
    if (materials.glass) materials.glass.emissiveIntensity = 0.05 + 0.52 * night;
  }
  update(0, 0, 1);
  return {
    update,
    clearance(x, z) {
      let height = -Infinity;
      for (const q of blocks)
        if (abs(x - q.x) <= q.rx && abs(z - q.z) <= q.rz) height = max(height, q.h);
      for (const { node, length, height: h } of fleet) {
        if (abs(x - node.position.x) < length / 2 + 0.15 && abs(z - node.position.z) < 1.1)
          height = max(height, node.position.y + h);
      }
      return max(0, height - max(-1.15, H(x, z)));
    },
    dispose() {
      for (const tex of textures) tex.dispose();
      for (const mesh of meshes) mesh.dispose();
    },
  };
}
