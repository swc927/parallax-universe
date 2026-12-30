import * as T from 'three';

const { sin, cos, PI, abs, max, min, atan2 } = Math;
const tau = PI * 2;
// Each cross-section gives distance from the snout, upper and lower
// silhouettes and half thickness, in units of total fish length.
const reef = [
  {
    name: 'Ocellaris clownfish',
    detail:
      'Black seams border three white bars. Watch the broad pectoral fins fan out as it turns.',
    length: 0.23,
    colors: ['#b93908', '#ff7a08', '#ff9c15'],
    eye: [0.113, 0.046, 0.042],
    shape: [
      [0, 0, -0.019, 0.005],
      [0.035, 0.056, -0.061, 0.044],
      [0.11, 0.12, -0.116, 0.077],
      [0.24, 0.161, -0.154, 0.093],
      [0.39, 0.169, -0.15, 0.088],
      [0.57, 0.14, -0.107, 0.065],
      [0.71, 0.079, -0.057, 0.04],
      [0.8, 0.055, -0.047, 0.024],
      [0.846, 0.051, -0.041, 0.01],
    ],
    fins: [0.212, 0.744, 0.094, 0.43],
    tail: [0.125, -0.082],
    pec: [0.268, -0.012, 0.185, 0.103],
  },
  {
    name: 'Blue tang',
    detail: 'Look for the black palette shape on the flank and the bright yellow caudal fin.',
    length: 0.37,
    colors: ['#15328d', '#1465ff', '#6aa5fc'],
    eye: [0.122, 0.083, 0.036],
    shape: [
      [0, -0.024, -0.044, 0.004],
      [0.036, 0.042, -0.091, 0.035],
      [0.12, 0.135, -0.148, 0.064],
      [0.28, 0.207, -0.181, 0.077],
      [0.44, 0.21, -0.16, 0.071],
      [0.61, 0.142, -0.106, 0.053],
      [0.76, 0.061, -0.055, 0.032],
      [0.826, 0.047, -0.04, 0.016],
    ],
    fins: [0.166, 0.791, 0.062, 0.38],
    tail: [0.151, 0.069],
    pec: [0.258, -0.024, 0.184, 0.083],
  },
  {
    name: 'Copperband butterflyfish',
    detail:
      'The long snout reaches into coral crevices. The dark spot on the dorsal fin resembles an extra eye.',
    length: 0.34,
    colors: ['#d5d6c8', '#f4f6ef', '#fff7e4'],
    eye: [0.228, 0.025, 0.036],
    shape: [
      [0, -0.021, -0.042, 0.006],
      [0.061, -0.012, -0.052, 0.014],
      [0.124, 0.006, -0.063, 0.021],
      [0.201, 0.082, -0.127, 0.039],
      [0.3, 0.179, -0.209, 0.056],
      [0.45, 0.243, -0.24, 0.066],
      [0.62, 0.228, -0.22, 0.056],
      [0.707, 0.166, -0.163, 0.038],
      [0.812, 0.056, -0.063, 0.021],
      [0.85, 0.045, -0.04, 0.014],
    ],
    fins: [0.292, 0.784, 0.12, 0.425],
    tail: [0.111, -0.033],
    pec: [0.346, -0.033, 0.153, 0.074],
  },
  {
    name: 'Yellow tang',
    detail: 'A pale spine sits just before the tail. The narrow mouth can graze between rocks.',
    length: 0.3,
    colors: ['#e39103', '#ffda06', '#fff538'],
    eye: [0.146, 0.052, 0.036],
    shape: [
      [0, -0.062, -0.086, 0.005],
      [0.086, 0.021, -0.112, 0.022],
      [0.16, 0.101, -0.164, 0.051],
      [0.306, 0.198, -0.208, 0.074],
      [0.466, 0.21, -0.196, 0.07],
      [0.65, 0.124, -0.123, 0.05],
      [0.76, 0.05, -0.056, 0.026],
      [0.829, 0.042, -0.043, 0.014],
    ],
    fins: [0.195, 0.789, 0.125, 0.357],
    tail: [0.145, 0.033],
    pec: [0.283, -0.048, 0.149, 0.071],
  },
  {
    name: 'Lyretail anthias',
    detail:
      'Watch the forked tail and the violet line below the eye as it keeps pace with the shoal.',
    length: 0.17,
    colors: ['#ae274d', '#ff8542', '#ffdb9c'],
    eye: [0.113, 0.029, 0.04],
    shape: [
      [0, 0, -0.017, 0.004],
      [0.045, 0.039, -0.056, 0.028],
      [0.16, 0.095, -0.095, 0.058],
      [0.319, 0.129, -0.114, 0.072],
      [0.51, 0.094, -0.075, 0.056],
      [0.68, 0.048, -0.041, 0.03],
      [0.786, 0.038, -0.032, 0.019],
    ],
    fins: [0.189, 0.719, 0.065, 0.497],
    tail: [0.157, 0.115],
    pec: [0.25, -0.016, 0.157, 0.08],
  },
];

function paint(species, index) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  const orange = index === 0,
    blue = index === 1,
    copper = index === 2,
    yellow = index === 3;
  const ink = '#10121f',
    milk = '#fffef7',
    gold = '#ffbc0b';
  const [shade, base, light] = species.colors;
  const gradient = (x, y, u, v, ...stops) => {
    const g = ctx.createLinearGradient(x, y, u, v);
    stops.forEach((color, i) => g.addColorStop(i / (stops.length - 1), color));
    return g;
  };
  function curve(path, fill, stroke, width = 1) {
    const p = new Path2D(path);
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke(p);
    }
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill(p);
    }
  }
  function spot(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, tau);
    ctx.fill();
  }
  ctx.fillStyle = gradient(0, 147, 0, 610, shade, base, base, light);
  ctx.fillRect(0, 0, 1024, 768);
  if (orange) {
    curve('M149 75 Q238 315 150 606 L247 606 Q318 332 254 75Z', milk, ink, 18);
    curve(
      'M418 111 C501 303 274 291 421 384 Q465 403 448 601 L548 605 Q508 341 515 109Z',
      milk,
      ink,
      20,
    );
    curve('M660 211 Q754 366 667 542 L761 545 Q794 403 765 211Z', milk, ink, 17);
  } else if (blue) {
    curve(
      'M80 331 C183 83 576 90 810 293 L894 302 L881 344 Q761 335 689 380 Q755 411 870 443 L852 491 Q698 468 614 418 C510 354 461 345 347 328 Q220 302 116 299Z',
      ink,
    );
    curve(
      'M237 263 C354 208 503 210 546 263 Q559 290 522 303 C447 324 303 252 237 263Z',
      '#2380ff',
    );
    curve('M731 372 L855 334 L866 439 Z', gold);
    curve('M79 338 Q167 434 317 546', null, '#1849be', 6);
  } else if (copper) {
    for (const [x, w] of [
      [188, 70],
      [357, 91],
      [536, 91],
      [706, 111],
    ]) {
      const fill = gradient(
        x - 5,
        380,
        x + w,
        380,
        '#a54410',
        '#f89318',
        '#ffb128',
        '#d8751a',
        '#90320c',
      );
      curve('M' + x + ' 76 q-16 273 7 603 l' + w + ' 0 q-34 -298 4 -603Z', fill, '#522718', 6);
    }
    curve('M818 211 Q766 370 808 529', null, '#372934', 10);
    spot(656, 226, 53, 54, milk);
    spot(656, 226, 44, 44, ink);
  } else if (yellow) {
    curve('M103 433 Q384 385 760 375 Q482 390 103 433Z', '#ffe030');
    spot(753, 383, 45, 14, '#ffa007');
    spot(756, 382, 41, 9, milk);
  } else {
    curve('M91 389 Q159 409 298 463', null, '#ce3576', 18);
    curve('M91 389 Q159 409 298 463', null, '#d894ff', 7);
    curve('M250 258 Q457 224 833 362', null, '#f1a63a', 8);
  }
  // Scales follow the curved flank and tighten near the caudal peduncle.
  ctx.lineWidth = 1.25;
  let seed = 1387;
  const rand = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296;
  const relief = document.createElement('canvas');
  relief.width = relief.height = 1024;
  const emboss = relief.getContext('2d');
  emboss.fillStyle = '#808080';
  emboss.fillRect(0, 0, 1024, 1024);
  emboss.strokeStyle = '#121212';
  emboss.lineWidth = 1.7;
  for (let j = -22; j <= 22; j++) {
    for (let x = 215 + (j & 1) * 6; x < 900; x += 12) {
      const y = 375 + j * 12 * (1 - 0.49 * (x / 900) ** 3) + 0.00027 * (x - 427) ** 2 - 18;
      emboss.beginPath();
      emboss.moveTo(x, y - 6);
      emboss.quadraticCurveTo(x + 9, y, x, y + 6);
      emboss.stroke();
      ctx.strokeStyle = 'rgba(20,10,31,' + (0.05 + rand() * 0.155) + ')';
      ctx.beginPath();
      ctx.moveTo(x, y - 6);
      ctx.quadraticCurveTo(x + 9, y, x, y + 6);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,239,' + (0.021 + rand() * 0.19) + ')';
      ctx.beginPath();
      ctx.moveTo(x - 1, y - 5);
      ctx.lineTo(x + 2, y - 1);
      ctx.stroke();
    }
  }
  // Fine flecks on the cheek and pinpricks of iridescence on the scales.
  for (let i = 0; i < 4600; i++) {
    const x = 65 + rand() * 745,
      y = 145 + rand() * 460;
    ctx.fillStyle = rand() > 0.34 ? 'rgba(255,255,229,.22)' : 'rgba(43,14,8,.2)';
    ctx.fillRect(x, y, rand() * 3, rand() * 2.4);
  }
  const [eyeX, eyeY] = species.eye;
  spot(eyeX * 1024 - 59, 397 - 742 * eyeY, 4.5, 2.4, 'rgba(30,19,8,.5)');
  const mouth = orange ? 397 : blue ? 413 : copper ? 414 : yellow ? 459 : 392;
  curve('M0 ' + mouth + ' q30 6 68 0', null, 'rgba(54,23,17,.75)', 5);
  curve('M0 ' + (mouth + 6) + ' q29 5 60 -1', null, 'rgba(255,254,229,.62)', 3);
  const cheek = species.pec[0] * 1024;
  curve('M' + (cheek - 34) + ' 302 q52 119 -14 163', null, 'rgba(64,26,16,.47)', 6);
  curve('M' + (cheek - 30) + ' 307 q52 119 -14 163', null, 'rgba(255,254,229,.42)', 4);
  // Three fin swatches run from base to edge. The fourth holds a radial iris.
  for (let j = 0; j < 3; j++) {
    ctx.save();
    ctx.translate(j * 256, 768);
    ctx.fillStyle = gradient(
      0,
      0,
      0,
      256,
      ...(orange
        ? [shade, base, base, ink, ink]
        : blue
          ? [j ? gold : ink, j ? '#fff431' : '#1430ae', j ? '#ffd226' : ink]
          : copper
            ? [j ? '#f0ded1' : gold, j ? '#f6c35b' : '#fda42d', '#fffedd']
            : yellow
              ? [gold, '#ffe30a', '#fff358']
              : [shade, '#ed6971', '#ffd693']),
    );
    ctx.fillRect(0, 0, 256, 256);
    if (blue && j === 1) {
      curve('M0 0 L58 0 Q33 140 28 270 L0 270 Z M256 0 L198 0 Q223 140 228 270 L256 270 Z', ink);
    }
    for (let x = 0; x < 256; x += j === 0 ? 10 : 16) {
      ctx.fillStyle = 'rgba(55,17,19,.22)';
      ctx.fillRect(x, 0, 2.4, 256);
      ctx.fillStyle = 'rgba(255,252,226,.38)';
      ctx.fillRect(x + 2.8, 0, 1.8, 256);
    }
    if (orange) {
      ctx.fillStyle = '#fff1c3';
      ctx.fillRect(0, 242, 256, 14);
    }
    ctx.restore();
  }
  ctx.save();
  ctx.translate(896, 896);
  ctx.fillStyle = ink;
  ctx.fillRect(-128, -128, 256, 256);
  spot(0, 0, 109, 109, gradient(0, -109, 0, 109, '#402311', blue ? '#8c8aff' : gold, '#693d21'));
  for (let i = 0; i < 66; i++) {
    ctx.rotate(tau / 66);
    ctx.fillStyle = 'rgba(40,13,8,.38)';
    ctx.fillRect(0, 59, 2.5, 20 + rand() * 27);
  }
  spot(0, 0, 82, 82, '#080e17');
  spot(-26, -42, 23, 15, 'rgba(243,251,255,.92)');
  spot(41, -28, 9, 7, '#bdfbff');
  ctx.restore();
  const bumpMap = new T.CanvasTexture(relief);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return new T.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.00145,
    side: T.DoubleSide,
    roughness: 0.385,
    metalness: 0.037,
  });
}

// One indexed mesh includes the curved flanks, both eyes and seven fins.
// Sweep the body through the species profiles instead of stretching a sphere.
function model(species, index, low = false) {
  const pos = [],
    uv = [],
    faces = [],
    flutter = [];
  const { shape, tail, pec, fins, eye } = species;
  const end = shape.at(-1)[0];
  const profile = (s) => {
    if (s >= end) return shape.at(-1).slice(1);
    const i = shape.findIndex((a) => a[0] > s),
      a = shape[i - 1],
      b = shape[i],
      t = (s - a[0]) / (b[0] - a[0]);
    return [1, 2, 3].map((k) => {
      const prev = shape[max(i - 2, 0)],
        next = shape[min(i + 1, shape.length - 1)];
      const l = (b[k] - prev[k]) / (b[0] - prev[0]),
        r = (next[k] - a[k]) / (next[0] - a[0]);
      return (
        a[k] +
        (b[k] - a[k]) * t * t * (3 - 2 * t) +
        (b[0] - a[0]) * t * (1 - t) * ((1 - t) * l - t * r)
      );
    });
  };
  const skin = (s, y) => {
    const [top, bottom, w] = profile(s);
    return w * Math.sqrt(max(0, 1 - ((2 * y - top - bottom) / (top - bottom)) ** 2));
  };
  function grid(m, n, sample, invert = false) {
    for (let i = 0; i <= m; i++)
      for (let j = 0; j <= n; j++) {
        const [s, y, z, xTex, yTex, f = 0] = sample(i / m, j / n);
        const v = pos.length / 3;
        pos.push(0.5 - s, y, z);
        uv.push(xTex / 1024, 1 - yTex / 1024);
        flutter.push(f);
        if (i < m && j < n) {
          const a = v + 1,
            b = v + n + 1,
            c = b + 1;
          if (invert) faces.push(v, b, a, a, b, c);
          else faces.push(v, a, b, a, c, b);
        }
      }
  }
  grid(low ? 20 : 62, low ? 12 : 32, (f, v) => {
    const s = end * f,
      [top, bottom, w] = profile(s);
    const h = (top + bottom) / 2,
      taper = f === 0 || f === 1 ? 0.025 : 1;
    const y = h + (top - bottom) * 0.5 * sin(v * tau) * taper;
    return [s, y, w * cos(v * tau) * taper, s * 1024, y * -1024 + 384];
  });
  for (const side of [-1, 1]) {
    grid(
      low ? 2 : 6,
      low ? 12 : 32,
      (f, v) => {
        const x = f * cos(tau * v),
          h = f * sin(tau * v),
          s = eye[0] + eye[2] * x,
          y = eye[1] + eye[2] * h;
        return [
          s,
          y,
          side * (skin(s, y) + 0.003 + eye[2] * 0.39 * (1 - f * f)),
          896 + 120 * x,
          896 - 120 * h,
        ];
      },
      side > 0,
    );
    // Dorsal and anal fins. Their rear rays angle back from the body.
    grid(low ? 18 : 64, low ? 3 : 8, (f, v) => {
      const k = side > 0 ? fins[0] : fins[3],
        s = k + (fins[1] - k) * f;
      const [top, bottom] = profile(s);
      const h = fins[2] * (side > 0 ? 1 : 0.78) * (index === 2 || index === 3 ? 0.7 + 0.6 * f : 1);
      const wave = index === 0 && side > 0 ? 1 - 0.45 * Math.exp(-((f - 0.54) ** 2) / 0.004) : 1;
      const ext =
        h * Math.pow(max(0, sin(PI * f)), 0.46) * wave * (0.97 + 0.03 * cos(25 * tau * f));
      const y = (side > 0 ? top : bottom) + side * (ext * v - 0.012 * (1 - v));
      return [
        s + v * (0.036 + 0.057 * f),
        y,
        0.005 * sin(25 * tau * f) * v,
        3 + 250 * f,
        771 + 249 * v,
      ];
    });
    // Paired pectoral fins sweep away from the flank during each power stroke.
    grid(low ? 9 : 28, low ? 4 : 10, (f, v) => {
      const s = pec[0] + v * pec[2] * (0.68 + 0.31 * Math.pow(max(0, sin(f * PI)), 0.52));
      const y = pec[1] + pec[3] * ((f - 0.5) * (0.39 + 0.6 * v) - 0.48 * v * v);
      const z = skin(pec[0], pec[1]) - 0.005 + 0.087 * v + 0.017 * sin(v * PI);
      return [s, y, side * z, 515 + 250 * f, 771 + 249 * v, side * v * v * 0.068];
    });
    grid(6, 4, (f, v) => {
      const s = pec[0] + 0.015 + 0.062 * f,
        [, bottom, w] = profile(s);
      return [
        s + v * (0.139 - 0.061 * f),
        bottom + 0.023 - v * (0.068 - 0.03 * f + 0.018 * sin(f * PI)),
        side * (w * 0.27 + 0.026 * v),
        514 + 252 * f,
        771 + 249 * v,
      ];
    });
  }
  grid(low ? 16 : 44, low ? 4 : 12, (f, v) => {
    const h = f * 2 - 1,
      tip =
        1 -
        (tail[1] < 0
          ? -tail[1] * (1 - Math.sqrt(max(0, 1 - h * h)))
          : tail[1] * (1 - abs(h) ** 2.7));
    const s = end - 0.038 + (tip - end + 0.038) * v;
    const y = h * ((1 - v) * 0.039 + v * tail[0]);
    return [s, y, 0.004 * sin(f * tau * 17) * v, 258 + 252 * f, 771 + 249 * v];
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  const { position, normal } = geo.attributes;
  position.setUsage(T.DynamicDrawUsage);
  normal.setUsage(T.DynamicDrawUsage);
  const reference = normal.array.slice();
  // Bake the amplitude and phase lag into two travelling-wave components.
  // The derivative turns the normals with the fins, keeping highlights mobile.
  const bend = new Float32Array(flutter.length * 4);
  for (let i = 0; i < flutter.length; i++) {
    const f = 0.5 - pos[3 * i],
      a = 0.012 + 0.115 * f * f * f,
      b = 0.345 * f * f,
      lag = 5.3 * f;
    const d = sin(lag),
      c = cos(lag);
    bend.set([a * c, a * d, b * c - a * d * 5.3, b * d + a * c * 5.3], 4 * i);
  }
  const base = new Float32Array(pos);
  function flex(phase) {
    const s = sin(phase),
      c = cos(phase),
      p = sin(phase * 1.34);
    const a = position.array,
      n = normal.array;
    for (let i = 0, j = 0, k = 0; i < flutter.length; i++, j += 3, k += 4) {
      const sl = bend[k + 2] * s - bend[k + 3] * c;
      a[j + 2] = base[j + 2] + bend[k] * s - bend[k + 1] * c + flutter[i] * p;
      n[j] = reference[j] + reference[j + 2] * sl;
    }
    normal.needsUpdate = position.needsUpdate = true;
  }
  return { geo, flex };
}

export const reefKinds = ['clownfish', 'bluetang', 'butterflyfish', 'yellowtang', 'anthias'];

// In the aquarium and at a release site, each fish needs its own fin motion.
// Keep the painted scales and relief maps shared across members of a species.
const skins = new Map();
export function reefRig(kind, seed = 0, length) {
  const i = reefKinds.indexOf(kind);
  if (i < 0) throw new Error('Unknown reef fish');
  const spec = reef[i];
  length ??= spec.length;
  if (!skins.has(i)) skins.set(i, { material: paint(spec, i), users: 0 });
  const skin = skins.get(i);
  skin.users++;
  const { geo, flex } = model(spec, i);
  const root = new T.Group();
  // Keep each scene’s caustic uniforms separate from the cached textures.
  const body = new T.Mesh(geo, skin.material.clone());
  body.castShadow = body.receiveShadow = true;
  body.rotation.y = -PI * 0.5; // Turn the reef's +X snout onto the flight rigs' +Z axis.
  root.add(body);
  root.scale.setScalar(length);
  root.name = spec.name;
  let phase = (seed * 2.39996) % tau,
    disposed = false;
  flex(phase);
  return {
    root,
    length,
    animate(dt, t, { speed = 0, alert = 0 } = {}) {
      phase += dt * (5.2 + 0.43 * i + 4 * min(2, speed / length) + 3 * alert);
      flex(phase);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      geo.dispose();
      body.material.dispose();
      if (!--skin.users) {
        skin.material.map.dispose();
        skin.material.bumpMap.dispose();
        skin.material.dispose();
        skins.delete(i);
      }
    },
  };
}

export function reefFish(scene) {
  const group = new T.Group(),
    targets = [],
    tracks = [],
    swimmers = [];
  group.name = 'Reef fish';
  scene.add(group);
  const materials = reef.map(paint);
  function add(i, body, x, y, z, rx, rz, angle, speed, length, featured) {
    const species = reef[i];
    const root = new T.Mesh(body.geo, materials[i]);
    root.name = species.name;
    root.userData.kind = reefKinds[i];
    root.castShadow = featured;
    root.receiveShadow = true;
    root.scale.setScalar(length);
    group.add(root);
    if (featured) targets.push({ root, name: species.name, detail: species.detail, length });
    const phase = tracks.length * 2.39996;
    // Vary depth when a neighbour on the path draws close. Each earlier
    // lane has priority, so the correction cannot oscillate between pairs.
    let offset = 0;
    const slot = tracks.length;
    tracks.push((t, dt) => {
      const a = angle + speed * t + 0.073 * sin(0.82 * t + phase);
      const dx = rx * cos(a),
        dz = -rz * sin(a);
      const rise = 0.082 * sin(t * 0.78 + phase) + 0.048 * sin(t * 0.46 + phase);
      const px = x + rx * sin(a),
        py = y + rise,
        pz = z + rz * cos(a);
      let desired = 0;
      for (let j = 0; j < slot; j++) {
        const other = group.children[j];
        const safe = 0.67 * (length + other.scale.x);
        const gap = (px - other.position.x) ** 2 + (pz - other.position.z) ** 2;
        if (gap >= safe * safe) continue;
        const dy = py - other.position.y;
        if (abs(dy) > 0.56 * safe) continue;
        const side = y >= other.position.y ? 1 : -1;
        const correction = side * 0.56 * Math.sqrt(safe * safe - gap) - dy;
        if (side * correction > 0 && abs(correction) > abs(desired)) desired = correction;
      }
      offset = T.MathUtils.damp(offset, desired, 5, dt);
      root.position.set(px, py + offset, pz);
      root.rotation.set(
        -0.12 * sin(0.75 * t + phase),
        atan2(-dz, dx),
        0.121 * cos(t * 0.78 + phase),
        'YXZ',
      );
    });
  }
  // Front channel, with distinct depth and height lanes for the five leads.
  const lanes = [
    [-0.1, 1.15, 2.67, 0.63, 0.49, -0.39, 0.267],
    [0.03, 1.44, 3.04, 0.78, 0.39, PI - 0.35, 0.224],
    [-0.16, 1.38, 1.75, 0.84, 0.49, -0.64, 0.207],
    [0.05, 1.02, 2.46, 0.83, 0.56, PI - 0.97, 0.24],
    [0.24, 1.71, 2.35, 0.68, 0.46, -0.54, 0.372],
  ];
  reef.forEach((spec, i) => {
    const body = model(spec, i);
    swimmers.push(body);
    add(i, body, ...lanes[i], spec.length, true);
  });
  for (const [i, n, x, y, z, rx, rz, rate] of [
    [4, 23, 0, 2.08, -1.65, 1.8, 1.14, 0.196],
    [1, 5, -1.55, 2.6, -4.7, 2.38, 1.35, 0.149],
    [3, 6, 1.45, 1.92, -2.77, 1.32, 1.1, 0.156],
    [0, 3, -1.52, 1.79, 0.87, 0.57, 0.47, 0.229],
    [2, 2, 1.56, 1.86, 0.07, 0.68, 0.46, 0.184],
  ]) {
    const shoal = Array.from({ length: min(n, 3) }, () => model(reef[i], i, true));
    swimmers.push(...shoal);
    for (let j = 0; j < n; j++) {
      const a = j * 2.4 + i;
      add(
        i,
        shoal[j % shoal.length],
        x + 0.32 * cos(a),
        y + 0.27 * sin(a),
        z + 0.53 * sin(a * 1.7),
        rx,
        rz,
        i * 0.82 + j * 0.23,
        rate,
        reef[i].length * (0.62 + 0.21 * sin(1.1 + a)),
        false,
      );
    }
  }
  function update(dt, clock, camera) {
    for (const track of tracks) track(clock, dt);
    for (let i = 0; i < swimmers.length; i++)
      swimmers[i].flex(clock * (7.2 + 2.7 * sin(i + 1.6)) + i * 3.16);
  }
  update(0, 0);
  return {
    targets,
    fish: group.children,
    update,
    dispose() {
      group.removeFromParent();
      for (const { geo } of swimmers) geo.dispose();
      for (const mat of materials) {
        mat.map.dispose();
        mat.bumpMap.dispose();
        mat.dispose();
      }
    },
  };
}
