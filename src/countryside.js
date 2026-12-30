import { demolition } from './collapse.js';
import * as T from 'three';
import { hash, noise, riverZ } from './horizon.js';
import { random, texture } from './space.js';

import { finishes } from './city-materials.js';
const { floor, abs, max, hypot } = Math;
const tile = 64;
const tileCount = 11;
const reach = (tileCount - 1) / 2;
const idx = (x, z) => x + ',' + z;

function houseRoof() {
  // Ridge-to-corner curves rather than a straight pyramid, with a tiled apron.
  const geo = new T.BufferGeometry(),
    pos = [],
    uv = [],
    indices = [];
  for (let k = 0; k < 4; k++) {
    const sign = k < 2 ? 1 : -1;
    for (let i = 0; i <= 3; i++)
      for (let j = 0; j <= 6; j++) {
        const u = j / 6,
          a = u * 2 - 1,
          t = i / 3;
        const x = sign * a * (0.5 - 0.22 * t),
          z = sign * (1 - t) * 0.5,
          h = t * (0.65 + 0.35 * t) + 0.2 * a ** 4 * (1 - t);
        pos.push(k % 2 ? z : x, h, k % 2 ? -x : z);
        uv.push(2.5 * u, t);
        if (i * j) {
          const e = pos.length / 3 - 1;
          indices.push(e - 8, e - 7, e, e - 8, e, e - 1);
        }
      }
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
// Dense city blocks and forests are deterministic functions of the tile address.
// Only the 11×11 patch around the camera and its collision bins remain resident.
export function countryside(env, b, H, era, pine, region) {
  const groups = new Map(),
    tiles = new Map(),
    bins = new Map(),
    dummy = new T.Object3D(),
    c = new T.Color();
  const earth = b.i === 0,
    city = !region && earth && era !== 'lake' && era !== 'jehol',
    modern = era === 'modern',
    broadleaf = region?.broadleaf;
  const structures = city ? demolition(env, modern) : null;
  const stone = new T.IcosahedronGeometry(1, 0);
  const p = stone.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const f = 0.63 + 0.63 * noise(p.getX(i) * 1.66, p.getZ(i) * 2.8);
    p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f);
  }
  stone.computeVertexNormals();
  function add(name, geo, mat, size, shadow = true) {
    const mesh = new T.InstancedMesh(geo, mat, size);
    mesh.name = 'Regional ' + name;
    mesh.userData.response = {
      outcrops: 'rock',
      trees: 'pine',
      trunks: 'pine',
      undergrowth: 'shrub',
      canopy: 'crown',
      thicket: 'crown',
      lanterns: 'swing',
    }[name];
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.count = 0;
    mesh.setColorAt(0, c);
    groups.set(name, mesh);
    env.add(mesh);
  }
  add(
    'outcrops',
    stone,
    new T.MeshStandardMaterial({ map: texture('scree_diff'), roughness: 0.92 }),
    2400,
  );
  let foliageMap,
    glass,
    daylight,
    materials = {};
  if (pine || broadleaf) {
    if (pine) add('trees', pine.geo, pine.mat, 4600);
    add(
      'trunks',
      new T.CylinderGeometry(0.006, 0.018, 0.78, 5).translate(0, 0.29, 0),
      new T.MeshLambertMaterial({ color: 0x493529 }),
      4600,
    );
    const s = new T.DodecahedronGeometry(0.64, 0);
    add('undergrowth', s, new T.MeshLambertMaterial(), 1100);
  }
  const box = city ? new T.BoxGeometry(1, 1, 1) : null;
  if (city) {
    daylight = finishes(
      (name, options) => (materials[name] = new T.MeshStandardMaterial(options)),
      modern,
    );
    add('road', box, materials.slab, 2400, false);
    add('bank', box, materials.brick, 1100);
  }
  if (city || broadleaf) {
    // Intersecting sprays of leaves give close riverbank trees depth and
    // perforated shadows from both street and aerial viewpoints.
    const sheet = document.createElement('canvas');
    sheet.width = sheet.height = 256;
    const ctx = sheet.getContext('2d'),
      rd = random(713);
    for (let i = 0; i < 4900; i++) {
      const a = rd() * Math.PI * 2,
        r = Math.sqrt(rd()) * (106 + 13 * Math.sin(a * 7));
      const x = 128 + Math.cos(a) * r,
        y = 128 + Math.sin(a) * r;
      const value = Math.floor(124 + 85 * rd() + 36 * (1 - y / 256));
      ctx.fillStyle = 'rgb(' + value + ',' + value + ',' + value + ')';
      ctx.beginPath();
      ctx.ellipse(x, y, 3 + rd() * 3, 1.8 + rd(), rd() * 6.28, 0, Math.PI * 2);
      ctx.fill();
    }
    foliageMap = new T.CanvasTexture(sheet);
    const crownMat = new T.MeshLambertMaterial({
      map: foliageMap,
      alphaTest: 0.45,
      side: T.DoubleSide,
    });
    const xyz = [],
      uv = [];
    for (let i = 0; i < 4; i++) {
      const plane = new T.PlaneGeometry(1.3, 1.24)
        .rotateX(i === 0 ? 1.35 : 0.21 * Math.cos(i))
        .rotateY(i * 1.047)
        .toNonIndexed();
      xyz.push(...plane.attributes.position.array);
      uv.push(...plane.attributes.uv.array);
      plane.dispose();
    }
    const crown = new T.BufferGeometry();
    crown.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
    crown.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    crown.computeVertexNormals();
    add('thicket', crown, crownMat, 6800);
    add('canopy', crown, crownMat, 4700);
  }
  if (city) {
    add('wall', box, materials.brick, 1300);
    add('timber', box, materials.wood, 13400);
    add('eaves', modern ? box : houseRoof(), modern ? materials.slab : materials.tile, 2400);
    if (modern) {
      add('office', box, materials.glass, 2800);
      add('crown', new T.CylinderGeometry(0.36, 0.43, 1, 12), materials.plaster, 250);
    } else {
      glass = materials.paper;
      add('plaster', box, materials.plaster, 1250);
      add('screens', box, materials.paper, 5600);
      add('doors', box, materials.door, 1150);
      add(
        'lanterns',
        new T.SphereGeometry(0.64, 6, 4),
        new T.MeshStandardMaterial({ emissive: 0x891b03, emissiveIntensity: 0.85 }),
        1050,
      );
    }
  }
  function create(ix, iz) {
    const seed = hash(ix + b.i * 128, iz + 911 + (region?.seed || 0));
    const rd = random(floor(seed * 4294967295));
    const x = ix * tile,
      z = iz * tile;
    const pieces = [],
      blocks = [];
    function place(name, color, x, y, z, w, h, d, angle = 0) {
      pieces.push({ name, color, x, y, z, w, h, d, angle });
    }
    function keep(x, z, w, d, h) {
      blocks.push({ x, z, w, d, h });
    }
    function grove(x, z, h) {
      const y = H(x, z);
      if (y < -0.21 || y > (broadleaf ? 65 : 15)) return;
      const tint = rd() < 0.42 ? 0x487342 : rd() < 0.76 ? 0x6b843c : 0x9b9454;
      place('trunks', 0x897257, x, y, z, h * 1.2, h, h * 1.2);
      place('canopy', tint, x, y + h * 0.68, z, h * 0.8, h * 0.54, h * 0.74, rd() * 6.28);
      for (let i = 0; i < 3; i++) {
        const v = rd() * Math.PI * 2;
        place(
          'thicket',
          tint,
          x + h * 0.23 * Math.cos(v),
          y + h * (0.51 + rd() * 0.27),
          z + h * 0.23 * Math.sin(v),
          h * 0.67,
          h * 0.47,
          h * 0.6,
          v,
        );
      }
      keep(x, z, 0.29 * h, 0.29 * h, h);
    }
    // Follow both shores with masonry courses, stepped landings, shade
    // trees and small rest platforms. Let some bends stay open and grassy.
    if (city && abs(x) >= 128 && abs(z + 36) < 145) {
      for (const side of [-1, 1]) {
        const quay = noise(x * 0.0041, 11 + side) > 0.27;
        for (let j = 0; j < 8; j++) {
          const u = x - 28 + j * 8;
          if (abs(u) < 115) continue;
          const bank = riverZ(u) + side * 19.65;
          if (Math.round(bank / tile) !== iz) continue;
          const slope = (riverZ(u + 4) - riverZ(u - 4)) * 0.125;
          const angle = -Math.atan(slope),
            len = 8.18 * hypot(1, slope);
          if (quay) {
            place('bank', 0x8c8a7f, u, -1.25, bank, len, 2.57, 1.54, angle);
            place(
              'road',
              modern ? 0x9a9898 : 0xada396,
              u,
              -0.036,
              bank + 1.95 * side,
              len + 0.16,
              0.186,
              4.85,
              angle,
            );
            if (j === 2 || j === 6) {
              for (let k = 0; k < 3; k++)
                place(
                  'bank',
                  0x8f8b81,
                  u,
                  -1.16 - 0.22 * k,
                  bank - (1.02 + k * 0.48) * side,
                  4,
                  2.08,
                  0.75,
                  angle,
                );
            }
            if (j % 3 === 0) {
              const height = 3.1 + rd() * 3.9;
              grove(u, bank + side * 4.9, height);
            } else if (rd() > 0.56) {
              for (const a of [-1, 1])
                place('timber', 0x6b5144, u + a * 0.9, 0.19, bank + 3.4 * side, 0.25, 0.5, 0.51);
              place('timber', 0x8e6d58, u, 0.48, bank + 3.4 * side, 2.45, 0.18, 0.59, angle);
            }
          } else if (rd() < 0.75) grove(u, bank + 3.2 * side, 4 + rd() * 5);
        }
      }
    }
    const district = city && noise(x * 0.0028, z * 0.0039 + 52) > 0.24;
    const suburb = district && abs(z + 32) < 290 && max(abs(x), abs(z)) >= 128 && H(x, z) < 1.2;
    if (suburb) {
      // Each block has setbacks and a shared street through the centre.
      const roadTint = modern ? 0x677788 : 0xad9984;
      const planar = (x, z) => abs(H(x, z)) < 0.025;
      if (planar(x, z) && planar(x - 32, z) && planar(x + 32, z) && Math.max(abs(x), abs(z)) >= 128)
        place('road', roadTint, x, -0.018, z, 64, 0.056, modern ? 7 : 3);
      if (planar(x, z) && planar(x, z - 32) && planar(x, z + 32))
        place('road', roadTint, x, -0.015, z, modern ? 6 : 3, 0.059, 64);
      const density = 0.35 + 0.64 * noise(x * 0.009, z * 0.013);
      const roofColor = {
        han: 0xa2968b,
        tang: 0x618288,
        song: 0x747d83,
        ming: 0x669196,
        qing: 0x538993,
      }[era];
      for (const a of [-1, 1])
        for (const side of [-1, 1]) {
          const px = x + 16 * a + rd() * 3 - 1.5,
            pz = z + 16 * side + rd() * 3 - 1.5;
          const h = H(px, pz);
          if (h < -0.06 || max(abs(px), abs(pz)) < 114) continue;
          if (rd() > density || abs(pz - riverZ(px)) < 37) {
            for (let k = 0; k < 4; k++)
              grove(px + rd() * 17 - 8, pz + rd() * 17 - 8, 3.8 + rd() * 7);
            continue;
          }
          if (
            [
              [-11, -10],
              [11, -10],
              [-11, 10],
              [11, 10],
            ].some(([u, v]) => abs(H(px + u, pz + v) - h) > 0.27)
          )
            continue;
          const w = 10 + rd() * 10,
            d = 8 + rd() * 11;
          for (let k = 0; k < 2; k++) {
            const u = px + (k === 0 ? -1 : 1) * (w / 2 + 1.9),
              v = pz + (k === 0 ? 1 : -1) * (d / 2 + 1.65);
            if (rd() < 0.66) grove(u, v, 3.4 + rd() * 5);
          }
          if (h < 0.01) {
            const pad = modern ? 0x939395 : 0xbab0a4;
            place('road', pad, px, -0.038, pz, w + 5, 0.136, d + 5);
            if (planar(x, pz)) {
              const len = abs(px - x) - w / 2;
              place('road', pad, x + (a * len) / 2, -0.032, pz, len, 0.146, modern ? 4 : 2.5);
            }
            if (planar(px, z)) {
              const len = abs(pz - z) - d / 2;
              place('road', pad, px, -0.032, z + (side * len) / 2, modern ? 4 : 2.5, 0.146, len);
            }
          }
          const firstPiece = pieces.length;
          if (modern) {
            const floors = 1 + floor(rd() ** 1.55 * (hypot(px, pz) < 192 ? 1.5 : 5));
            const tint = [0xf7feff, 0x8abcd9, 0xc9d8e2, 0xffe8cf][floor(rd() * 4)];
            place('wall', 0xb6aaa2, px, h + 1.9, pz, w + 2, 4.7, d + 2);
            for (let sign of [-1, 1]) {
              place('office', 0xbacfea, px, h + 2, pz + sign * (d / 2 + 1.05), w * 0.79, 3.7, 0.24);
              place(
                'eaves',
                0x616161,
                px,
                h + 3.87,
                pz + sign * (d / 2 + 1.28),
                w * 0.81,
                0.22,
                1.5,
              );
            }
            const height = 4 + floors * 14;
            const shoulder = rd();
            const panels = rd() > 0.3;
            if (panels)
              for (let a of [-1, 1])
                for (let q of [-1, 1])
                  place(
                    'eaves',
                    0x8493a2,
                    px + a * (w / 2 - 0.12),
                    h + 0.5 * height,
                    pz + q * (d / 2 - 0.12),
                    0.7,
                    height + 0.6,
                    0.77,
                  );
            for (let j = 0; j < floors; j++) {
              const taper = j === floors - 1 && !panels ? rd() * 2.6 : 0;
              place('office', tint, px, h + 11.2 + j * 14, pz, w - taper, 14, d - taper);
              place(
                'eaves',
                0xa7aeb6,
                px,
                h + 18.21 + j * 14,
                pz,
                w - taper + 0.28,
                0.35,
                d - taper + 0.28,
              );
            }
            place('wall', 0x62696d, px + 2, h + height + 1, pz, w * 0.45, 2.2, d * 0.43);
            place('timber', 0xbcc6cc, px - 2, h + height + 1.1, pz + 1, 0.2, 3, 0.2);
            if (shoulder > 0.57)
              place('crown', 0xb7c0c4, px - 2.55, h + height + 1.5, pz - 1, 4, 2.7, 4);
            keep(px, pz, w * 0.5 + 1, d * 0.5 + 2.2, height + 3.5);
          } else {
            const floors = rd() < 0.096 ? 4 : rd() < 0.11 ? 3 : rd() < 0.39 ? 2 : 1;
            const style = rd();
            const colour = style < 0.23 ? 0xbd8a47 : style < 0.49 ? 0x465765 : roofColor;
            const body = rd() > 0.37 ? 0xd7c3ad : 0xa89e90;
            for (let j = 0; j < floors; j++) {
              const y = h + j * 4.55,
                depth = d - j * 2,
                width = w - j * 2;
              place(style > 0.47 ? 'wall' : 'plaster', body, px, y + 1.56, pz, width, 4.16, depth);
              if (j === 0)
                place('wall', 0x9f9991, px, y + 0.12, pz, width + 0.84, 0.62, depth + 0.8);
              place('eaves', colour, px, y + 3.5, pz, width + 2.6, 2.2, depth + 2.6);
              place('timber', 0x5e4537, px, y + 5.74, pz, width * 0.67, 0.25, 0.29);
              for (let sign of [-1, 1]) {
                const f = pz + sign * (depth / 2 + 0.11);
                place('timber', 0x713724, px, y + 3.3, f, width + 0.5, 0.44, 0.27);
                place('timber', 0x6d3423, px, y + 0.35, f, width + 0.5, 0.32, 0.26);
                for (let k = -2; k <= 2; k++) {
                  const X = px + k * width * 0.24;
                  place('timber', 0x915137, X, y + 1.65, f, 0.27, 3.6, 0.34);
                  if (k !== 2) {
                    if (j === 0 && k === (sign === 1 ? 0 : -1))
                      place(
                        'doors',
                        0xffffff,
                        X + width * 0.12,
                        y + 1.51,
                        f,
                        width * 0.19,
                        2.93,
                        0.22,
                      );
                    else
                      place(
                        'screens',
                        0xf6dcc4,
                        X + width * 0.12,
                        y + 1.94,
                        f,
                        width * 0.187,
                        1.86,
                        0.12,
                      );
                  }
                  if (j === 0 && abs(k) === 2 && style > 0.44)
                    place('lanterns', 0xf16127, X, y + 2.99, f + sign * 0.51, 0.51, 0.88, 0.51);
                }
              }
            }
            keep(px, pz, w * 0.5 + 1.4, d * 0.5 + 1.4, 5.93 + (floors - 1) * 4.55);
          }
          const block = blocks.at(-1);
          const owner = structures.create(px, h, pz, 2 * block.w, 2 * block.d, block.h);
          block.owner = owner;
          for (let i = firstPiece; i < pieces.length; i++) pieces[i].owner = owner;
        }
    }
    const rocky =
      region?.tint ??
      (earth
        ? 0x9d9d9a
        : b.i === 4
          ? 0xb77049
          : b.i === 3
            ? 0xc48c58
            : b.i === 11
              ? 0xca8983
              : b.i === 14
                ? 0xc3eaff
                : 0xb2b1af);
    const density = noise(ix * 0.28 + 44, iz * 0.46 + ((region?.seed || 0) % 16384));
    if (!suburb) {
      for (let i = 0; i < (region?.sand || region?.ice ? 3 : 18); i++) {
        const px = x + (rd() - 0.5) * tile,
          pz = z + (rd() - 0.5) * tile;
        if (hypot(px, pz) < (city ? 151 : 95)) continue;
        const y = H(px, pz);
        if (earth && y < -0.82) continue;
        const size = 0.15 + rd() ** 5 * (0.51 + 3.32 * density);
        const h = size * (0.48 + rd() * 0.42),
          w = size * (0.79 + rd() * 0.33);
        place('outcrops', rocky, px, y - h * 0.29, pz, w, h, size, rd() * 3.14);
        if (size > 0.52) keep(px, pz, w * 0.89, size * 0.9, h);
      }
    }
    if (pine || broadleaf) {
      const count = suburb ? 34 : floor(40 * density + 2);
      for (let i = 0; i < count; i++) {
        const px = x + (rd() - 0.5) * tile,
          pz = z + (rd() - 0.5) * tile;
        if (city ? max(abs(px), abs(pz)) < 108 : hypot(px, pz) < (broadleaf ? 14 : 126)) continue;
        if (
          suburb &&
          ((abs(px - x) > 5 && abs(px - x) < 28 && abs(pz - z) > 6 && abs(pz - z) < 28) ||
            abs(pz - z) < 3.8 ||
            abs(px - x) < 3.8)
        )
          continue;
        const y = H(px, pz);
        if (y < -0.43 || y > 52 || (!suburb && noise(px * 0.018, pz * 0.018) < 0.34)) continue;
        if (broadleaf) {
          grove(px, pz, 6 + rd() * 11);
          continue;
        }
        if (city && y < 14 && rd() < 0.7) {
          grove(px, pz, 4 + rd() * 5);
          continue;
        }
        const height = (suburb ? 3 : 4) + rd() * (suburb ? 6 : 13),
          f = rd() * 3.141;
        const w = height * (0.7 + rd() * 0.67);
        place(
          'trees',
          rd() < 0.25 ? 0xf9ec9d : rd() < 0.55 ? 0xc5edae : 0xf5f3dd,
          px,
          y - 0.31,
          pz,
          w,
          height,
          w,
          f,
        );
        place('trunks', 0xffffff, px, y, pz, height, height, height, f);
        keep(px, pz, height * 0.14, height * 0.14, height);
        if (i % 3 === 0) place('undergrowth', 0x566c3d, px + 0.8, y + 0.3, pz, 1.7, 1, 1.5, f);
      }
    }
    return { pieces, blocks };
  }
  let cx = Infinity,
    cz = Infinity;
  function update(x, z, day) {
    if (daylight) daylight.value = day;
    if (glass) glass.emissiveIntensity = (1 - day) * (modern ? 0.74 : 0.94) + 0.023;
    const a = Math.round(x / tile),
      d = Math.round(z / tile);
    if (a === cx && d === cz) return;
    cx = a;
    cz = d;
    for (const [id, t] of tiles)
      if (abs(t.ix - a) > reach || abs(t.iz - d) > reach) tiles.delete(id);
    for (let i = a - reach; i <= a + reach; i++)
      for (let j = d - reach; j <= d + reach; j++) {
        const id = idx(i, j);
        if (!tiles.has(id)) tiles.set(id, { ix: i, iz: j, ...create(i, j) });
      }
    bins.clear();
    structures?.rebind();
    for (const group of groups.values()) group.count = 0;
    for (const t of tiles.values()) {
      const distance = hypot(t.ix - a, t.iz - d);
      for (const p of t.pieces) {
        // Keep silhouettes and facade sections, retiring individual fittings
        // and pebbles outside the visual range in which they can be resolved.
        if (distance > 2.9) {
          if (
            p.name === 'lanterns' ||
            p.name === 'thicket' ||
            p.name === 'undergrowth' ||
            (p.name === 'timber' && p.w < 0.8)
          )
            continue;
          if (p.name === 'outcrops' && p.h < 0.48) continue;
          if (
            distance > 4.5 &&
            (p.name === 'timber' ||
              p.name === 'screens' ||
              p.name === 'doors' ||
              p.name === 'trunks')
          )
            continue;
        }
        const group = groups.get(p.name);
        if (group.count >= group.instanceMatrix.count) continue;
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.angle, 0);
        dummy.scale.set(p.w, p.h, p.d);
        dummy.updateMatrix();
        group.setMatrixAt(group.count, dummy.matrix);
        group.setColorAt(group.count, c.setHex(p.color));
        if (p.owner) structures.bind(p.owner, group, group.count);
        group.count++;
      }
      for (const block of t.blocks) {
        const { x, z, w, d } = block;
        for (let i = floor((x - w) / 8); i <= floor((x + w) / 8); i++)
          for (let j = floor((z - d) / 8); j <= floor((z + d) / 8); j++) {
            const id = idx(i, j);
            if (!bins.has(id)) bins.set(id, []);
            bins.get(id).push(block);
          }
      }
    }
    for (const group of groups.values()) {
      group.instanceMatrix.needsUpdate = true;
      group.instanceColor.needsUpdate = true;
      group.boundingSphere = null;
    }
  }
  return {
    update,
    buildingHit: structures?.buildingHit,
    damage: structures?.damage,
    collapseStep: structures?.update,
    clearance(x, z, ignoreBuildings = false) {
      let high = 0;
      const nearby = bins.get(idx(floor(x / 8), floor(z / 8)));
      if (nearby)
        for (const p of nearby) {
          if (p.owner && ignoreBuildings) continue;
          if (abs(x - p.x) < p.w && abs(z - p.z) < p.d)
            high = max(high, p.owner ? Math.min(p.h, p.owner.remaining) : p.h);
        }
      return high;
    },
    dispose() {
      structures?.dispose();
      foliageMap?.dispose();
      for (const mat of Object.values(materials))
        if (![...groups.values()].some((m) => m.material === mat)) mat.dispose();
    },
  };
}
