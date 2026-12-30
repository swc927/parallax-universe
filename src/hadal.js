import * as T from 'three';
import { CHALLENGER } from './trench.js';
import { hash, noise } from './horizon.js';

const { abs, floor, max, min, sin, cos, PI } = Math;
const { smoothstep: smooth, lerp } = T.MathUtils;
const DATUM = -CHALLENGER;
const TILE = 32,
  N = 64,
  STEP = TILE / N,
  SIDE = 5;
const CELL = 4;

// A compressed interpretation of a trench cross-section. The silt plain
// surrounds a sounding at (0, 0). Fine relief stays relative to the datum
// in GPU buffers, keeping even millimetre details stable at full depth.
function geology(seed) {
  const a = hash(711, seed) * 16384,
    b = hash(819, seed) * 16384;
  function height(x, z) {
    const r2 = x * x + z * z;
    const u = x + a,
      v = z + b;
    const crag = noise(u * 0.086, v * 0.061);
    const grooves = noise(u * 0.245 + 0.3 * crag, v * 0.173);
    const chips = noise(u * 0.6, v * 0.58);
    const ridges = (1 - smooth(abs(crag - 0.53), 0.02, 0.39)) * (0.39 + 0.6 * grooves);
    const rock = 1.7 * ridges + 1.24 * grooves + 0.41 * chips;
    const dust = 0.09 * grooves + 0.046 * chips;
    let near = 0;
    if (r2 < 2304) {
      const drift = smooth(abs(z), 6, 26) * (2.3 * sin(0.19 * z) + 1.85 * sin(0.42 * z));
      const cut = abs(x + drift);
      const bank = smooth(cut, 5.65, 12.8 + 2.3 * crag);
      const ledge = smooth(cut, 11, 23);
      near =
        smooth(cut, 3.2, 6.2) * dust +
        smooth(abs(z), 8, 29) * (0.1 + 0.55 * crag) +
        bank * (1.22 + rock * 1.96 + 2 * crag) +
        ledge * (7 + 4.5 * rock) +
        smooth(cut, 17, 35) * (14 + 18 * noise(u * 0.044, v * 0.051));
      if (r2 < 324) return near;
    }
    const plain = smooth(noise(u * 0.005, v * 0.004), 0.16, 0.84);
    const fault = abs(noise(u * 0.011 + crag * 0.06, v * 0.007) - 0.45);
    const scarp = smooth(fault, 0.065, 0.25);
    const bench = smooth(fault, 0.275, 0.41);
    const spur = noise(u * 0.031 + 0.16 * grooves, v * 0.024 + 0.22 * crag);
    const gully = smooth(spur, 0.31, 0.68);
    const far =
      1.2 +
      dust +
      plain * 87 +
      scarp * (20 + spur * 13) +
      bench * 21 +
      gully * (3 + 12 * plain) +
      (rock * 2.4 + crag * 2.14) * (0.19 + scarp + 0.6 * gully);
    return lerp(near, far, smooth(r2, 324, 2304));
  }
  return height;
}

// A tileable, packed grain field. Its red channel supplies relief while
// green and blue carry the coarser mineral mottling and sediment flecks.
function grains() {
  const width = 256;
  const pixels = new Uint8Array(width * width * 4);
  function patch(i, j, n) {
    const x = (i * n) / width,
      z = (j * n) / width,
      p = floor(x),
      q = floor(z);
    const a = hash(p, q),
      b = hash((p + 1) % n, q),
      c = hash(p, (q + 1) % n),
      d = hash((p + 1) % n, (q + 1) % n);
    const t = smooth(x - p, 0, 1);
    return lerp(lerp(a, b, t), lerp(c, d, t), smooth(z - q, 0, 1));
  }
  for (let j = 0; j < width; j++)
    for (let i = 0; i < width; i++) {
      const id = (j * width + i) * 4;
      const fine = hash(i + 1047, j);
      const aggregate = patch(i, j, 55);
      pixels[id] = 255 * (fine * 0.42 + 0.33 * aggregate + 0.25 * patch(i, j, 20));
      pixels[id + 1] = 255 * (0.23 * aggregate + 0.32 * patch(i, j, 18) + 0.45 * patch(i, j, 5));
      pixels[id + 2] = 255 * smooth(fine * 0.29 + 0.71 * aggregate, 0.57, 0.96);
      pixels[id + 3] = 255;
    }
  const map = new T.DataTexture(pixels, width, width);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}
function surface(map, stone = false) {
  const material = new T.MeshStandardMaterial({
    vertexColors: !stone,
    roughness: 0.94,
    map,
    bumpMap: map,
    bumpScale: stone ? 0.041 : 0.012,
  });
  material.name = stone ? 'Peridotite fracture' : 'Hadal silt';
  material.customProgramCacheKey = () => (stone ? 'hadal-boulder' : 'hadal-silt');
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
     vec3 gravel=texture2D(map,vMapUv).rgb;
     vec3 grit=texture2D(map,mat2(3.,-2.,2.,3.)*vMapUv).rgb;
     vec3 stains=texture2D(map,mat2(1.,1.,-1.,1.)*vMapUv*.5).rgb;
     float relief=.31+.62*gravel.g+.33*grit.r+.36*stains.g+.09*gravel.b-.23*grit.b;
     ${
       stone
         ? `float seam=abs(gravel.g+.22*grit.g-.54);
     relief*=.66+.59*stains.g+.49*grit.b-.48*(1.-smoothstep(.008,.079,seam))+.26*(1.-smoothstep(.001,.018,abs(seam-.135)));`
         : `float pits=smoothstep(.57,.81,gravel.r*.22+gravel.g*.78);
     float soot=smoothstep(.37,.71,gravel.g+.18*grit.r-.21*stains.g);
     float ridge=abs(stains.g+.19*gravel.g-.73);
     float scar=1.-smoothstep(.01,.064,ridge);
     relief*=.86-pits*.52+.19*soot-.18*scar;`
     }
     diffuseColor.rgb*=relief;
   `,
    );
  };
  return material;
}

// Build an extra ring of samples for seamless derivatives and cavity
// shading, even when adjacent tiles enter the pool on different frames.
function fillTile(tile, tx, tz, height, field) {
  const { position, normal, color } = tile.geometry.attributes;
  const pitch = N + 3;
  for (let j = -1; j <= N + 1; j++)
    for (let i = -1; i <= N + 1; i++) {
      field[(j + 1) * pitch + i + 1] = height(tx * TILE + i * STEP, tz * TILE + j * STEP);
    }
  for (let j = 0; j <= N; j++)
    for (let i = 0; i <= N; i++) {
      const k = (j + 1) * pitch + i + 1,
        id = j * (N + 1) + i;
      const y = field[k],
        l = field[k - 1],
        r = field[k + 1],
        b = field[k + pitch],
        t = field[k - pitch];
      const x = tx * TILE + i * STEP,
        z = tz * TILE + j * STEP;
      const nx = (l - r) / (2 * STEP),
        nz = (t - b) / (2 * STEP),
        up = 1 / Math.sqrt(nx * nx + nz * nz + 1);
      const shingle = smooth(1 - up, 0.004, 0.29),
        stain = noise(x * 0.37, z * 0.33);
      const cavity = smooth(l + r + b + t - 4 * y, 0.008, 1.26);
      const occlusion = (1 - 0.45 * cavity) * (0.74 + 0.48 * stain);
      position.setY(id, y);
      normal.setXYZ(id, nx * up, up, nz * up);
      color.setXYZ(
        id,
        lerp(0.328, 0.142, shingle) * occlusion,
        lerp(0.289, 0.197, shingle) * occlusion,
        lerp(0.25, 0.204, shingle) * occlusion,
      );
    }
  for (const attr of [position, normal, color]) attr.needsUpdate = true;
  tile.geometry.computeBoundingSphere();
  tile.userData.tx = tx;
  tile.userData.tz = tz;
}
function relief(root, mat, height) {
  const slots = [],
    field = new Float32Array((N + 3) ** 2);
  const rem = (i) => ((i % SIDE) + SIDE) % SIDE;
  const at = (tx, tz) => slots[rem(tz) * SIDE + rem(tx)];
  for (let k = 0; k < SIDE * SIDE; k++) {
    const geo = new T.PlaneGeometry(TILE, TILE, N, N).rotateX(-PI / 2);
    const { uv, position, normal } = geo.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 8, uv.getY(i) * 8);
    geo.setAttribute('color', new T.BufferAttribute(new Float32Array(position.count * 3), 3));
    for (const attr of [position, normal, geo.attributes.color]) attr.setUsage(T.DynamicDrawUsage);
    const tile = new T.Mesh(geo, mat);
    tile.receiveShadow = true;
    tile.name = 'Hadal plain';
    root.add(tile);
    slots.push(tile);
  }
  let oldX, oldZ, oldU, oldV;
  return {
    update(x, z, ox, oz) {
      const tx = floor(x / TILE),
        tz = floor(z / TILE);
      if (tx === oldX && tz === oldZ && oldU === ox && oldV === oz) return;
      oldX = tx;
      oldZ = tz;
      oldU = ox;
      oldV = oz;
      for (let j = tz - 2; j <= tz + 2; j++)
        for (let i = tx - 2; i <= tx + 2; i++) {
          const tile = at(i, j);
          if (tile.userData.tx !== i || tile.userData.tz !== j) fillTile(tile, i, j, height, field);
          tile.position.set((i + 0.5) * TILE - ox, 0, (j + 0.5) * TILE - oz);
        }
    },
    // Barycentric interpolation uses the same diagonal as PlaneGeometry.
    sample(x, z) {
      const tx = floor(x / TILE),
        tz = floor(z / TILE),
        tile = at(tx, tz);

      const u = (x - tx * TILE) / STEP,
        v = (z - tz * TILE) / STEP;
      // A tiny negative offset can round to N in a tile abutting zero.
      const i = min(N - 1, floor(u)),
        j = min(N - 1, floor(v)),
        index = i + j * (N + 1);
      const a = u - i,
        b = v - j;
      // A coordinate can be queried before the camera reaches its tile.
      // Reconstruct the same four float samples outside the loaded window.
      let A, B, C, D;
      if (tile.userData.tx !== tx || tile.userData.tz !== tz) {
        const px = tx * TILE + i * STEP,
          pz = tz * TILE + j * STEP;
        A = Math.fround(height(px, pz));
        B = Math.fround(height(px + STEP, pz));
        C = Math.fround(height(px, pz + STEP));
        D = Math.fround(height(px + STEP, pz + STEP));
      } else {
        const attr = tile.geometry.attributes.position;
        A = attr.getY(index);
        B = attr.getY(index + 1);
        C = attr.getY(index + N + 1);
        D = attr.getY(index + N + 2);
      }
      return a + b < 1
        ? A * (1 - a - b) + B * a + C * b
        : D * (a + b - 1) + B * (1 - b) + C * (1 - a);
    },
    dispose() {
      for (const tile of slots) tile.geometry.dispose();
    },
  };
}

// Split faces, flattened crowns and offset joints echo the angular
// boulders exposed on the slopes. The same local distortion is applied to
// each copy of a shared vertex, so the freshly cut faces have no cracks.
function block(style) {
  const geo = new T.DodecahedronGeometry(1, 0);
  const { position } = geo.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i);
    const twist = 0.124 * sin(x * 5 + y * 9 + style * 2.4 + z * 4);
    const px = x * (0.87 + twist) + 0.14 * y;
    const py = min(y * (1 + twist), 0.69 + 0.15 * x - 0.085 * z + style * 0.026);
    const pz = z * (0.89 - twist) + 0.053 * y;
    position.setXYZ(i, px, py, pz);
  }
  geo.computeVertexNormals();
  return geo;
}
function rockfall(root, mat, base, seed) {
  const rocks = [0, 1, 2].map((style) => {
    const mesh = new T.InstancedMesh(block(style), mat, 2600);
    mesh.name = 'Fractured peridotite';
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    root.add(mesh);
    return mesh;
  });
  const chips = new T.InstancedMesh(new T.DodecahedronGeometry(1), mat, 11000);
  chips.name = 'Buried gravel';
  chips.instanceMatrix.setUsage(T.DynamicDrawUsage);
  root.add(chips);
  const banks = [...rocks, chips],
    obj = new T.Object3D(),
    tint = new T.Color();
  const cache = new Map();
  // Coarse rocks have a contact envelope. Fine gravel is well below
  // vehicle clearance. All placements are reproducible from a cell index.
  function patch(i, j) {
    const key = i + ',' + j;
    const known = cache.get(key);
    if (known) return known;
    if (cache.size > 2900) cache.clear();
    const tag = (hash(i + seed, j) * 4294967296) | 0;
    const r = (k) => hash(tag, k);
    let x = (i + 0.21 + 0.58 * r(1)) * CELL;
    const z = (j + 0.21 + 0.58 * r(2)) * CELL;
    const channel = abs(i + 0.5) < 0.99 && abs(j) < 5;
    const lead = abs(i + 0.5) === 1.5 && abs(j) < 5;
    if (lead) x = Math.sign(x) * (5.9 + r(3) * 1.23);
    const density = noise(x * 0.074 + seed, z * 0.084);
    const active = lead || (!channel && r(4) < 0.064 + 0.65 * density * density);
    const radius = active ? (lead ? 0.82 + r(6) * 0.95 : 0.49 + r(6) * 1.46) : 0;
    const h = radius * (0.53 + 1.06 * r(7));
    const p = { tag, x, z, radius, h, density, y: active ? base(x, z) : 0 };
    cache.set(key, p);
    return p;
  }
  function contact(x, z) {
    let y = base(x, z);
    const i = floor(x / CELL),
      j = floor(z / CELL);
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        const p = patch(i + dx, j + dz);
        if (!p.radius) continue;
        const d = (x - p.x) ** 2 + (z - p.z) ** 2;
        if (d < 2.4 * p.radius * p.radius) {
          const high = p.y + p.h * 0.98;
          y = lerp(y, max(y, high), 1 - smooth(d / (p.radius * p.radius), 0.5, 2.4));
        }
      }
    return y;
  }
  let oldX, oldZ, oldU, oldV;
  function add(mesh, x, y, z, w, h, d, yaw, pale, scatter) {
    const id = mesh.count++;
    obj.position.set(x - oldU, y, z - oldV);
    obj.scale.set(w, h, d);
    obj.rotation.set(0.15 * scatter, yaw, 0.14 * scatter, 'YXZ');
    obj.updateMatrix();
    mesh.setMatrixAt(id, obj.matrix);
    const q = 0.082 + 0.34 * pale * pale;
    tint.setRGB(q * (0.83 + 0.19 * scatter), q * 1.02, q * (1 - 0.21 * scatter));
    mesh.setColorAt(id, tint);
  }
  function update(x, z, ox, oz) {
    const cx = floor(x / CELL),
      cz = floor(z / CELL);
    if (cx === oldX && cz === oldZ && ox === oldU && oz === oldV) return;
    oldX = cx;
    oldZ = cz;
    oldU = ox;
    oldV = oz;
    for (const mesh of banks) mesh.count = 0;
    for (let j = cz - 13; j <= cz + 13; j++)
      for (let i = cx - 13; i <= cx + 13; i++) {
        const p = patch(i, j);
        const r = (k) => hash(p.tag, k);
        const size = p.radius;
        if (size) {
          add(
            rocks[floor(3 * r(10))],
            p.x,
            p.y,
            p.z,
            size,
            p.h,
            size * (0.54 + 0.46 * r(11)),
            r(12) * 6.28,
            r(13),
            r(14) - 0.5,
          );
          for (let k = 0; k < 4; k++) {
            const a = 6.28 * r(41 + k),
              d = size * (0.74 + 0.81 * r(45 + k));
            const q = p.x + cos(a) * d,
              s = p.z + sin(a) * d;
            const radius = min(0.61, size * (0.15 + 0.29 * r(51 + k)));
            add(
              rocks[k % 3],
              q,
              base(q, s),
              s,
              radius,
              radius * (0.41 + 0.73 * r(k + 55)),
              radius * 0.67,
              a,
              r(k + 59),
              r(k + 65) - 0.5,
            );
          }
        }
        const channel = abs(i + 0.5) < 1 && abs(j) < 5;
        const count = floor(2 + p.density * 7 + (size ? 5 : 0)) + (channel ? 28 : 0);
        for (let k = 0; k < count; k++) {
          const q = (i + r(80 + k)) * CELL,
            s = (j + r(100 + k)) * CELL;
          const radius = 0.017 + (channel ? 0.225 : 0.133) * r(120 + k) ** 3;
          add(
            chips,
            q,
            base(q, s) + radius * 0.05,
            s,
            radius,
            radius * (0.31 + 0.49 * r(140 + k)),
            radius * 0.67,
            r(160 + k) * 6.28,
            r(180 + k),
            r(200 + k) - 0.5,
          );
        }
      }
    for (const mesh of banks) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }
  return {
    update,
    contact,
    dispose() {
      cache.clear();
      for (const mesh of banks) {
        mesh.dispose();
        mesh.geometry.dispose();
      }
    },
  };
}

export function hadal(scene, seed = 1) {
  const root = new T.Group();
  root.name = 'Challenger Deep';
  root.position.y = DATUM;
  scene.add(root);
  const map = grains();
  const silt = surface(map),
    stone = surface(map, true);
  const terrain = relief(root, silt, geology(seed));
  const crags = rockfall(root, stone, terrain.sample, seed);
  let ox = 0,
    oz = 0,
    x = 0,
    z = 0;
  function refresh() {
    terrain.update(x, z, ox, oz);
    crags.update(x, z, ox, oz);
  }
  refresh();
  return {
    floor(x, z) {
      return DATUM + crags.contact(x + ox, z + oz);
    },
    update(dt, t, p) {
      x = p.x + ox;
      z = p.z + oz;
      refresh();
    },
    shift(dx, dz) {
      ox -= dx;
      oz -= dz;
      refresh();
    },
    dispose() {
      root.removeFromParent();
      terrain.dispose();
      crags.dispose();
      root.clear();
      silt.dispose();
      stone.dispose();
      map.dispose();
    },
  };
}
