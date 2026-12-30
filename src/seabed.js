import * as T from 'three';
import { hash, noise } from './horizon.js';
import { reefCoral } from './reef-coral.js';
import { texture } from './space.js';

const { abs, min, max, sin, cos, floor, PI } = Math;
const { smoothstep: smooth, lerp } = T.MathUtils;
const TILE = 32,
  N = 40,
  STEP = TILE / N,
  RANGE = 3;
const CELL = 5,
  BANK = 11;

// Sample in the same global coordinates for every mesh. The narrow channel
// starts between two spurs of reef before it meets the deeper shelf.
function geology(seed) {
  const a = hash(seed, 1087) * 32768,
    b = hash(seed, 2167) * 32768;
  function elevation(x, z) {
    const u = x + a,
      v = z + b;
    const n = noise(u * 0.046, v * 0.046),
      ridge = noise(u * 0.128, v * 0.128);
    const sand = 0.18 * noise(u * 0.46, v * 0.46) + 0.06 * noise(u * 1.22, v * 1.22);
    const distance = x * x + z * z;
    let shelf = 0;
    if (distance < 3600) {
      const spur = abs(x + 0.68 * sin(z * 0.29) + 0.42 * sin(z * 1.17));
      const banks =
        smooth(spur, 1.95, 8.7 + 1.6 * sin(v * 0.64 + u * 0.5)) * (1 - smooth(spur, 10, 25));
      const shoulder =
        smooth(-z + (x < 0 ? 3 : -1), 0.15, 9.4) * (1 - smooth(-z, x < 0 ? 12 : 19, 34));
      const coast = shoulder * banks;
      const headland = smooth(-z, 18, 31) * smooth(x, 1, 13) * (1 - smooth(x, 17, 34));
      const ridgelets =
        1.4 * sin(v * 0.93 + u * 0.61) +
        0.84 * sin(v * 1.97 + u * 1.08) +
        1.8 * noise(x * 0.69, z * 0.69);
      shelf = min(
        -9.55,
        -20.45 +
          coast * (7.63 + 2.58 * ridge + ridgelets) +
          headland * (6 + ridgelets) +
          (1.25 + 2.1 * coast) * (n - 0.5) +
          0.29 * sin(u * 0.87 + v * 0.36) +
          sand,
      );
      if (distance < 400) return shelf;
    }
    const deep = smooth(noise(u * 0.0064 + n * 0.36, v * 0.0064), 0.27, 0.72);
    const knoll = smooth(noise(u * 0.025 + 0.23 * ridge, v * 0.025 + 0.27 * n), 0.32, 0.84);
    const crag = (1 - smooth(abs(ridge - 0.54), 0.05, 0.39)) * noise(v * 0.35, u * 0.35);
    // Submerged ribs break up the slopes where a plateau drops away.
    // In the basins they form taller ridges separated by narrow channels.
    const fault = abs(noise(0.021 * u + 0.21 * ridge, 0.015 * v + 0.24 * n) - 0.48);
    const wall = (1 - smooth(fault, 0.034, 0.18)) * smooth(knoll, 0.18, 0.78);
    const gully = smooth(fault, 0.24, 0.44) * (1 - knoll);
    const remote =
      -23.6 -
      37.5 * deep +
      11.9 * knoll +
      (n - 0.48) * 6 +
      crag * 2.8 +
      ridge * 1.4 +
      sand +
      (2.7 + 7.8 * deep) * wall -
      5.2 * gully;
    return max(-66, min(-9.2, lerp(shelf, remote, smooth(distance, 400, 3600))));
  }
  const cache = new Map();
  function patch(i, j) {
    const key = i + ',' + j;
    const known = cache.get(key);
    if (known) return known;
    // The cache holds only nearby evaluations. Each site can be rebuilt
    // directly from its own lattice address, even after a long jump.
    if (cache.size > 3200) cache.clear();
    const tag = (hash(i + seed, j) * 4294967296) | 0;
    const rand = (k) => hash(tag, k);
    let x = (i + 0.23 + rand(1) * 0.54) * CELL;
    const z = (j + 0.22 + rand(2) * 0.56) * CELL;
    const lead = abs(i + 0.5) === 1.5 && j >= -4 && j <= -2;
    if (lead) x = Math.sign(x) * (6.82 + rand(1) * 1.85);
    const y = elevation(x, z);
    const reef = smooth(y, -46, -14);
    const clear = abs(x) < 4 && z > -21 && z < 6;
    // Deeper water has open silt plains interspersed with darker
    // pinnacles and occasional sponge gardens instead of shallow grass.
    const clusters = smooth(noise(x * 0.057, z * 0.057), 0.22, 0.61);
    const cold = smooth(-y, 37, 53) * clusters;
    const active = !clear && (lead || rand(4) < 0.15 + 0.64 * reef * clusters + 0.47 * cold);
    const r = active
      ? min((-6.5 - y) / 1.62, lead ? 1.75 + rand(5) * 0.43 : 0.55 + rand(5) * 1.48)
      : 0;
    const pinnacle = cold * rand(8);
    const h = active ? r * (0.43 + 0.36 * rand(7) + 2.07 * pinnacle) : 0;
    const crown = active && (lead || rand(6) < reef * 0.85 + 0.05 + 0.61 * cold);
    const wall = [],
      spurs = [];
    if (active)
      for (let k = 0; k < 2; k++) {
        const a = rand(20 + k) * PI * 2,
          rx = x + cos(a) * r * 0.94,
          rz = z + sin(a) * r * 0.94;
        const size = r * (0.34 + 0.21 * rand(24 + k));
        const height = h * (0.54 + 0.27 * cold * rand(605 + k));
        spurs.push({ rx, rz, size, height, base: elevation(rx, rz) - 0.11 });
      }
    if (crown && cold < 0.34) {
      for (let k = 0; k < (lead ? 32 : 3); k++) {
        const angle = rand(184 + k) * PI * 2;
        const gx = lead ? Math.sign(x) * (3.5 + rand(256 + k) * 7.8) : x + r * cos(angle) * 0.9;
        const gz = lead ? z + (rand(287 + k) - 0.52) * 5.4 : z + r * sin(angle) * 0.85;
        const gy = elevation(gx, gz);
        const size = 0.45 + 1.04 * rand(323 + k);
        const height = size * (0.24 + 0.41 * rand(410 + k));
        const base = gy + (k % 2 === 0 ? height - 0.12 : -0.08);
        wall.push({ gx, gz, gy, angle, size, base, height });
      }
    }
    const site = { x, y, z, r, h, rand, reef, crown, lead, wall, cold, spurs };
    cache.set(key, site);
    return site;
  }
  function contact(x, z) {
    let high = elevation(x, z);
    const ix = floor(x / CELL),
      iz = floor(z / CELL);
    for (let j = iz - 1; j <= iz + 1; j++)
      for (let i = ix - 1; i <= ix + 1; i++) {
        const p = patch(i, j);
        if (!p.r) continue;
        const d = (x - p.x) ** 2 + (z - p.z) ** 2;
        const q = d / (p.r * p.r);
        if (q < 2.25) {
          const rock = p.h * (1 - smooth(q, 0, 1.22));
          const crest = p.crown ? (0.79 + 0.19 * p.cold) * p.r * (1 - smooth(q, 0.05, 0.65)) : 0;
          high = lerp(high, max(high, p.y + rock + crest), 1 - smooth(q, 0.21, 2.25));
        }
        for (const s of p.spurs) {
          const dist = (x - s.rx) ** 2 + (z - s.rz) ** 2;
          const scale = s.size * s.size;
          if (dist > scale * 3.2) continue;
          high = lerp(high, max(high, s.base + s.height), 1 - smooth(dist / scale, 0.15, 3.2));
        }
        // Use the deterministic placements, independent of what is rendered.
        // The shelf lips taper to zero to avoid a step in the flight controls.
        for (const c of p.wall) {
          const dist = (x - c.gx) ** 2 + (z - c.gz) ** 2;
          if (dist > 2 * c.size * c.size) continue;
          const height = c.base + 0.61 * c.size;
          high = lerp(high, max(high, height), 1 - smooth(dist / (c.size * c.size), 0.24, 2));
        }
      }
    return min(-6.5, high);
  }
  return { elevation, patch, contact };
}

// UVs advance one period every 32 m tile. Both UV domains are periodic,
// so even a large floating-origin correction preserves the fine ridges.
function sediment() {
  const maps = !!globalThis.window?.packed?.scree_diff;
  const mat = new T.MeshStandardMaterial({
    name: 'Fluted sand and reef limestone',
    vertexColors: true,
    roughness: 0.96,
    map: maps ? texture('scree_diff') : null,
    normalMap: maps ? texture('scree_nor_gl', true) : null,
  });
  mat.normalScale.setScalar(0.42);
  mat.customProgramCacheKey = () => 'sea-shelf-v1';
  mat.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 sandUv;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      sandUv=vec3(uv*1.5707963,position.y);`,
      );
    s.fragmentShader =
      'varying vec3 sandUv;\n' +
      s.fragmentShader
        .replace('#include <map_fragment>', '')
        .replace(
          '#include <color_fragment>',
          `
     #include <color_fragment>
     float rocky=diffuseColor.r;
     float stained=diffuseColor.g;
     float shade=diffuseColor.b;
     vec2 shelfUv=sandUv.xy;
     float wave=dot(shelfUv,vec2(18.,75.))+3.2*sin(dot(shelfUv,vec2(-6.,2.)))+4.4*cos(4.*shelfUv.x+shelfUv.y)+1.7*sin(dot(shelfUv,vec2(8.,9.)));
     float stria=sin(wave)+.23*sin(2.*wave-.7);
     float resolve=1.-smoothstep(.76,3.05,fwidth(wave));
     vec3 grains=vec3(.25);
     vec3 bedrock=vec3(.35);
     #ifdef USE_MAP
       grains=texture2D(map,vMapUv*4.).rgb;
       vec2 turned=mat2(1.,-1.,1.,1.)*vMapUv;
       bedrock=texture2D(map,turned+vec2(.21,-.17)*sandUv.z).rgb;
     #endif
     float fines=dot(grains,vec3(.32,.44,.24));
     float grit=dot(bedrock,vec3(.33));
     float outcrop=smoothstep(.19,.72,rocky+.42*(grit-.19));
     vec3 sand=mix(vec3(.73,.60,.38),vec3(.37,.405,.303),stained);
     sand*=.86+.48*fines+.34*grit+(.088*stria+.034*cos(2.*wave))*resolve;
     vec3 rock=mix(vec3(.52,.267,.248),vec3(.16,.242,.104),smoothstep(.23,.73,stained+.64*(grit-.19)));
     rock*=.25+1.8*grit+.48*fines;
     diffuseColor.rgb=mix(sand,rock,outcrop)*shade;
     float basin=1.-smoothstep(-58.,-31.,sandUv.z);
     diffuseColor.rgb*=mix(vec3(1.),vec3(.46,.64,.72),basin);
     float duneRelief=.0125*resolve*stria*(1.-outcrop)*(1.-.77*basin);
   `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
     vec3 grainNormal=normal;
     #include <normal_fragment_maps>
     normal=normalize(mix(grainNormal,normal,.1+.9*outcrop));
     vec3 bx=dFdx(-vViewPosition),by=dFdy(-vViewPosition);
     vec3 pu=cross(by,normal),pv=cross(normal,bx);
     float jac=dot(bx,pu);
     vec3 sl=(pu*dFdx(duneRelief)+pv*dFdy(duneRelief))/max(abs(jac),1.e-8);
     normal=normalize(normal-sign(jac)*sl);
   `,
        );
  };
  return mat;
}

// One extra sample around each tile makes the edge normals match exactly.
function fillTile(mesh, tx, tz, elevation, field) {
  const geo = mesh.geometry;
  const { position, normal, color } = geo.attributes;
  const span = N + 3;
  for (let j = -1; j <= N + 1; j++)
    for (let i = -1; i <= N + 1; i++)
      field[(j + 1) * span + i + 1] = elevation((tx * N + i) * STEP, (tz * N + j) * STEP);
  for (let j = 0; j <= N; j++)
    for (let i = 0; i <= N; i++) {
      const k = (j + 1) * span + i + 1,
        index = j * (N + 1) + i;
      const x = (tx * N + i) * STEP,
        z = (tz * N + j) * STEP;
      const y = field[k],
        w = field[k - 1],
        e = field[k + 1],
        s = field[k + span],
        n = field[k - span];
      const dx = (w - e) / (2 * STEP),
        dz = (n - s) / (2 * STEP),
        v = 1 / Math.sqrt(1 + dx * dx + dz * dz);
      const detail = noise(x * 0.43, z * 0.43),
        algae = noise(z * 0.22, x * 0.22);
      const rock = smooth(1 - v, 0.035, 0.36) * 0.88 + 0.43 * detail + 0.15 * algae;
      const cavity = smooth(w + e + s + n - 4 * y, 0, 1.2);
      const occlusion =
        (0.82 + 0.18 * detail - 0.28 * cavity) * (0.67 + 0.33 * smooth(y, -62, -20));
      position.setY(index, y);
      normal.setXYZ(index, v * dx, v, v * dz);
      color.setXYZ(index, rock, algae, occlusion);
    }
  position.needsUpdate = normal.needsUpdate = color.needsUpdate = true;
  geo.computeBoundingSphere();
  mesh.userData.tileX = tx;
  mesh.userData.tileZ = tz;
}
function terrain(scene, elevation) {
  const material = sediment();
  const field = new Float32Array((N + 3) ** 2);
  const pool = [],
    side = 2 * RANGE + 1;
  for (let i = 0; i < side * side; i++) {
    const geo = new T.PlaneGeometry(TILE, TILE, N, N).rotateX(-PI / 2);
    const { uv, position, normal } = geo.attributes;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 4, (1 - uv.getY(k)) * 4);
    geo.setAttribute('color', new T.BufferAttribute(new Float32Array(position.count * 3), 3));
    for (const attr of [position, normal, geo.attributes.color]) attr.setUsage(T.DynamicDrawUsage);
    const mesh = new T.Mesh(geo, material);
    mesh.name = 'Seafloor';
    mesh.receiveShadow = true;
    scene.add(mesh);
    pool.push(mesh);
  }
  const wrap = (x) => ((x % side) + side) % side;
  let oldX, oldZ, offsetX, offsetZ;
  return {
    update(x, z, ox, oz) {
      // Defer tile swaps until 16 m into the dive. Even at the boundary
      // the closest edge is 80 m away, beyond the fog.
      const cx = floor(x / TILE + 0.5),
        cz = floor(z / TILE + 0.5);
      if (cx === oldX && cz === oldZ && ox === offsetX && oz === offsetZ) return;
      for (let j = cz - RANGE; j <= cz + RANGE; j++)
        for (let i = cx - RANGE; i <= cx + RANGE; i++) {
          const mesh = pool[wrap(j) * side + wrap(i)];
          if (mesh.userData.tileX !== i || mesh.userData.tileZ !== j)
            fillTile(mesh, i, j, elevation, field);
          mesh.position.set((i + 0.5) * TILE - ox, 0, (j + 0.5) * TILE - oz);
        }
      oldX = cx;
      oldZ = cz;
      offsetX = ox;
      offsetZ = oz;
    },
    dispose() {
      material.dispose();
      for (const mesh of pool) mesh.geometry.dispose();
    },
  };
}

// Thin, scalloped shelves growing outwards from the reef wall. A light
// lip and darker base define the overlapping layers at grazing angles.
function terrace() {
  const xyz = [],
    rgb = [],
    triangles = [];
  const steps = 13;
  for (let k = 0; k < 7; k++) {
    const a = k * 2.4,
      cx = sin(a) * 0.42,
      cz = cos(a) * 0.39,
      cy = 0.058 * k;
    const base = xyz.length / 3;
    const r = 0.42 + 0.21 * hash(k, 41);
    xyz.push(cx, cy - 0.13, cz);
    rgb.push(0.127, 0.071, 0.048);
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < steps; i++) {
        const theta = (2 * PI * i) / steps;
        const l =
          r * [0.58, 0.93, 1][j] * (0.84 + 0.2 * hash(k, i) + 0.086 * cos(theta * 3 + 0.83 * k));
        const t = j === 2 ? 1 : 0.26 + 0.18 * j + 0.24 * hash(i, k);
        const y = cy + j * 0.052 + l * (0.083 * sin(theta * 4 + a) + 0.13 * cos(theta + a));
        xyz.push(cx + cos(theta) * l, y, cz + sin(theta) * l);
        rgb.push(t, t * (j === 2 ? 0.96 : 0.78), t * (j === 2 ? 0.84 : 0.56));
        const cur = base + 1 + j * steps + i,
          next = cur - i + ((i + 1) % steps);
        if (!j) triangles.push(base, next, cur);
        else triangles.push(cur - steps, next - steps, cur, cur, next - steps, next);
      }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  g.setIndex(triangles);
  g.computeVertexNormals();
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, side: T.DoubleSide });
  m.defines = { ...m.defines, REEF_LEDGE: 1 };
  const mesh = new T.InstancedMesh(g, m, 1);
  mesh.name = 'Foliose coral';
  return mesh;
}

// Use the same growth forms and tissue shaders as the close-up reef.
// The rolling field has its own batches so every growth form costs one draw.
function colonies(scene, patch, elevation) {
  const library = new T.Group(),
    assets = reefCoral(library);
  const banks = new Map();
  const tint = new T.Color();
  const pose = new T.Object3D();
  const current = { value: 0 },
    pilot = { value: new T.Vector2() };
  const ledges = terrace();
  library.add(ledges);
  const stone = new T.IcosahedronGeometry(1, 1);
  const positions = stone.attributes.position;
  const colors = new T.BufferAttribute(new Float32Array(positions.count * 3), 3);
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      y = positions.getY(i),
      z = positions.getZ(i);
    const r =
      1 + 0.13 * sin(4 * x + 2 * z) + 0.09 * cos(4 * z + 7 * y) + 0.036 * sin(21 * x - 19 * z);
    positions.setXYZ(
      i,
      x * r * (1 + 0.28 * abs(y)),
      y < 0 ? y * 2.56 : y ** 0.76 + 0.095 * cos(x * 8 + y * 7),
      z * r,
    );

    const ao = 0.32 + 0.22 * y + 0.02 * r;
    colors.setXYZ(i, 0.62 * ao, 0.55 * ao, 0.43 * ao);
  }
  stone.setAttribute('color', colors);
  stone.computeVertexNormals();
  library.traverse((o) => {
    if (!o.isInstancedMesh) return;
    const kind = Object.keys(o.material.defines)
      .find((key) => key.startsWith('REEF_'))
      .slice(5)
      .toLowerCase();
    const rock = kind === 'rock',
      grass = kind === 'grass',
      ledge = kind === 'ledge';
    const capacity = rock ? 2600 : ledge ? 1240 : grass ? 500 : 240;
    const material = o.material;
    const prepare = material.onBeforeCompile,
      cacheKey = material.customProgramCacheKey();
    const extension = grass ? 0.14 : kind === 'fan' || kind === 'soft' ? 0.049 : 0;
    const near = rock ? 33 : ledge ? 24 : grass ? 15 : 18,
      far = rock ? 44 : ledge ? 37 : grass ? 24 : 27;
    material.customProgramCacheKey = () => cacheKey + '-current';
    material.onBeforeCompile = function (shader, renderer) {
      prepare.call(this, shader, renderer);
      shader.uniforms.bedTime = current;
      shader.uniforms.bedPilot = pilot;
      shader.vertexShader =
        'uniform float bedTime;uniform vec2 bedPilot;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          vec2 centreXZ=instanceMatrix[3].xz;
          float lifeDist=length(centreXZ-bedPilot);
          float growth=1.-smoothstep(${near}.,${far}.,lifeDist);
          #ifdef REEF_ROCK
            if(length(instanceMatrix[0].xyz)<.4)growth=1.-smoothstep(15.,23.,lifeDist);
          #endif
          transformed*=growth;
          transformed.x+=${extension.toFixed(4)}*max(0.,transformed.y)*sin(bedTime*1.25+centreXZ.x*.46+.31*centreXZ.y);
        `,
        );
    };
    const mesh = new T.InstancedMesh(rock ? stone : o.geometry, material, capacity);
    mesh.count = 0;
    mesh.name = 'Shelf · ' + o.name;
    mesh.receiveShadow = true;
    mesh.castShadow = rock;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.setColorAt(0, tint);
    mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    scene.add(mesh);
    banks.set(kind, mesh);
  });
  let offsetX = 0,
    offsetZ = 0;
  function plant(kind, x, y, z, sx, sy, sz, orientation, r, g, b) {
    const mesh = banks.get(kind),
      id = mesh.count;
    if (id >= mesh.instanceMatrix.count) return;
    pose.position.set(x - offsetX, y, z - offsetZ);
    pose.scale.set(sx, sy, sz);
    pose.rotation.y = orientation;
    pose.updateMatrix();
    mesh.setMatrixAt(id, pose.matrix);
    mesh.setColorAt(id, tint.setRGB(r, g, b));
    mesh.count++;
  }
  function stoneAt(x, y, z, r, h, angle, hue) {
    const warmth = smooth(y, -58, -32);
    plant(
      'rock',
      x,
      y,
      z,
      r,
      h,
      r * 0.85,
      angle,
      (0.75 + 0.47 * hue) * (0.36 + 0.64 * warmth),
      (0.89 + 0.15 * hue) * (0.45 + 0.55 * warmth),
      (1.1 - 0.3 * hue) * (0.71 + 0.29 * warmth),
    );
  }
  const growths = [
    'plate',
    'brain',
    'horn',
    'sponge',
    'soft',
    'fan',
    'brain',
    'horn',
    'sponge',
    'plate',
  ];
  const shades = [
    [1, 0.86, 0.58],
    [0.6, 0.83, 1.45],
    [1.05, 0.52, 1.67],
    [0.87, 1.18, 0.72],
    [0.94, 0.74, 0.97],
  ];
  const spongeColors = [
    [1.02, 1.83, 2.85],
    [1.62, 1.81, 1.11],
    [1.54, 0.68, 1.93],
    [1.09, 2.16, 2.87],
  ];
  const ledgeColors = [
    [0.68, 0.48, 0.25],
    [1, 0.55, 0.36],
    [0.65, 0.84, 0.3],
    [0.84, 0.35, 0.27],
    [0.89, 0.55, 0.51],
    [0.48, 0.62, 0.36],
    [0.55, 0.49, 0.93],
  ];
  function wall(p, x, z) {
    const rand = p.rand;
    for (const [k, c] of p.wall.entries()) {
      const { gx, gz, gy, size, angle, base: top, height } = c;
      const hue = ledgeColors[floor(rand(364 + k) * ledgeColors.length)];
      if (k % 2 === 0) stoneAt(gx, gy - 0.14, gz, size * 1.22, height * 1.41, angle, rand(449 + k));
      if (p.lead && k % 7 === 0) {
        if ((gx - x) ** 2 + (gz - z) ** 2 > 30 ** 2) continue;
        const kind = ['horn', 'sponge', 'soft', 'brain', 'plate'][k / 7];
        plant(kind, gx, top, gz, size, size * 0.93, size, angle, ...shades[k / 7]);
      } else plant('ledge', gx, top, gz, size, size * 1.21, size, angle, ...hue);
    }
  }
  // Sponge colonies share roots and branch out around a taller tube.
  // At depth these replace the flat terraces of the sunlit reef.
  function garden(p) {
    const { x, z, r, h, rand } = p;
    const y = p.y + h * 0.64;
    const kind = rand(42) < 0.79 ? 'sponge' : 'soft';
    const n = p.cold > 0.67 ? 3 : 1;
    for (let k = 0; k < n; k++) {
      const angle = rand(62) * 2 * PI + k * 2.43;
      const radius = k === 0 ? 0 : r * 0.49;
      const size = r * (k === 0 ? 1.32 : 0.83);
      const hue = spongeColors[floor(rand(500 + k) * spongeColors.length)];
      const gx = x + radius * cos(angle),
        gz = z + radius * sin(angle);
      const gy = y - (k === 0 ? 0 : 0.22 * h);
      plant(
        k === 0 ? kind : 'sponge',
        gx,
        gy,
        gz,
        size,
        size * (1.04 + 0.42 * rand(530 + k)),
        size,
        angle,
        ...hue,
      );
    }
  }
  function arrange(x, z, ox, oz) {
    offsetX = ox;
    offsetZ = oz;
    for (const mesh of banks.values()) mesh.count = 0;
    const cx = floor(x / CELL),
      cz = floor(z / CELL);
    for (let v = cz - BANK; v <= cz + BANK; v++)
      for (let u = cx - BANK; u <= cx + BANK; u++) {
        const p = patch(u, v),
          rand = p.rand;
        const dx = p.x - x,
          dz = p.z - z,
          d2 = dx * dx + dz * dz;
        if (d2 > 53 * 53) continue;
        if (p.r) {
          stoneAt(p.x, p.y - 0.23 * p.h, p.z, p.r, p.h, rand(12) * PI, rand(13));
          for (const [k, s] of p.spurs.entries()) {
            stoneAt(s.rx, s.base, s.rz, s.size, s.height, rand(27 + k) * PI, rand(31 + k));
          }
          if (p.crown) wall(p, x, z);
          if (p.crown && d2 < 32 * 32 && p.cold > 0.34) garden(p);
          else if (p.crown && d2 < 32 * 32) {
            const count = p.lead ? 4 : 1;
            for (let k = 0; k < count; k++) {
              const a = k * 2.4 + rand(14) * 2 * PI;
              const type =
                p.lead && k === 0
                  ? ['fan', 'horn', 'plate', 'sponge', 'soft', 'fan'][v + 4 + (u < 0 ? 0 : 3)]
                  : growths[floor(rand(41 + k) * growths.length)];
              const span = k === 0 ? 0 : 0.51 * p.r;
              const gx = p.x + span * cos(a),
                gz = p.z + span * sin(a);
              const gy = p.y + p.h * (k === 0 ? 0.63 : 0.42);
              const size =
                p.r *
                (k === 0 ? 1.02 : 0.67) *
                (0.91 + 0.2 * rand(51 + k)) *
                (type === 'brain' ? 0.58 : 1);
              const hue = shades[floor(rand(61 + k) * shades.length)];
              plant(
                type,
                gx,
                gy,
                gz,
                size,
                size * (0.91 + 0.27 * rand(71 + k)),
                size,
                type === 'fan' ? (rand(77 + k) - 0.5) * 1.65 : a,
                ...hue,
              );
            }
          }
        }
        if (d2 < 30 * 30) {
          const count = 2 + floor(4 * rand(82));
          const grass = p.reef > 0.18 && rand(84) < 0.61;
          for (let k = 0; k < count; k++) {
            const gx = p.x + (rand(91 + k) - 0.5) * CELL,
              gz = p.z + (rand(101 + k) - 0.5) * CELL;
            const gy = elevation(gx, gz),
              size = 0.055 + 0.29 * rand(111 + k) ** 3;
            stoneAt(gx, gy - 0.05, gz, size, size * 0.78, rand(116 + k) * PI, rand(126 + k));
            if (grass && k < 2) {
              const scale = 0.58 + 1.16 * rand(145 + k);
              plant(
                'grass',
                gx + 0.13,
                gy - 0.054,
                gz,
                scale,
                scale * 1.29,
                scale,
                k,
                0.58,
                1.12,
                1.08,
              );
            }
          }
        }
      }
    for (const mesh of banks.values()) {
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }
  let lastX = Infinity,
    lastZ = Infinity;
  return {
    update(t, x, z, ox, oz) {
      current.value = t + ((ox * 0.46 + oz * 0.31) % (PI * 2)) / 1.25;
      pilot.value.set(x - ox, z - oz);
      if ((lastX - x) ** 2 + (lastZ - z) ** 2 < 4 && ox === offsetX && oz === offsetZ) return;
      lastX = x;
      lastZ = z;
      arrange(x, z, ox, oz);
    },
    dispose() {
      for (const mesh of banks.values()) mesh.dispose();
      stone.dispose();
      ledges.geometry.dispose();
      ledges.material.dispose();
      ledges.dispose();
      assets.dispose();
    },
  };
}

// The flight model uses local metres. Keep generation coordinates in
// doubles and subtract the cumulative rebase only for render transforms.
export function seabed(scene, seed = 1) {
  const root = new T.Group();
  root.name = 'Ocean shelf';
  scene.add(root);
  const { elevation, patch, contact } = geology(seed);
  const tiles = terrain(root, elevation);
  const life = colonies(root, patch, elevation);
  let ox = 0,
    oz = 0,
    x = 0,
    z = 0,
    time = 0;
  function refresh() {
    tiles.update(x, z, ox, oz);
    life.update(time, x, z, ox, oz);
  }
  refresh();
  return {
    floor(x, z) {
      return contact(x + ox, z + oz);
    },
    update(dt, t, shipPosition) {
      x = shipPosition.x + ox;
      z = shipPosition.z + oz;
      time = t;
      refresh();
    },
    shift(dx, dz) {
      ox -= dx;
      oz -= dz;
      refresh();
    },
    dispose() {
      root.removeFromParent();
      tiles.dispose();
      life.dispose();
      root.clear();
    },
  };
}
