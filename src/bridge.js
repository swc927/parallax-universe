import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeStick } from './sidestick.js';
import { ships } from './craft.js';
import { display } from './instruments.js';

let finish;
const v = (...p) => new T.Vector3(...p);

// Keep the canopy and controls in their own metre-scale camera space. One unit
// here is one millimetre. Geometry in the astronomical scene uses kilometres.
export function buildBridge(model, aspect, compact, key, grip, monitor) {
  const scene = new T.Scene(),
    room = new T.Group();
  scene.add(room);
  const W = compact ? 720 : Math.max(1600, aspect * 830),
    H = W / aspect;
  const D = compact ? 1100 : 1640;
  const eye = new T.PerspectiveCamera(
    (2 * Math.atan(H / (2 * D)) * 180) / Math.PI,
    aspect,
    15,
    4500,
  );
  eye.position.set(0, H / 2, D);
  const accent = ships[model][2],
    t = new T.Color(accent);
  const zScale = (z) => 1 - z / D;
  const point = (x, y, z) => v(x * zScale(z), H / 2 + (y - H / 2) * zScale(z), z);
  // Share a relief texture with the exterior. Grain runs across plates, never
  // across the pixels of the electronic displays.
  if (!finish) {
    finish = new T.TextureLoader().load(window.packed.finish);
    finish.wrapS = finish.wrapT = T.RepeatWrapping;
    finish.anisotropy = 4;
  }
  function paint(color, metalness, roughness) {
    const m = new T.MeshStandardMaterial({ color, metalness, roughness });
    m.onBeforeCompile = (s) => {
      s.uniforms.relief = { value: finish };
      s.vertexShader =
        'varying vec3 panelPoint;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n panelPoint=position;',
        );
      s.fragmentShader =
        'varying vec3 panelPoint; uniform sampler2D relief;\n' +
        s.fragmentShader
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
        vec2 st=(panelPoint.xy+panelPoint.z*vec2(.37,-.55))*.00155;
        float film=texture2D(relief,st).r-.5;
        diffuseColor.rgb*=clamp(1.+film*1.65,.3,1.7);`,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            '#include <roughnessmap_fragment>\n roughnessFactor=clamp(roughnessFactor-film*.53,.12,.8);',
          );
    };
    m.customProgramCacheKey = () => 'brushed-deck';
    return m;
  }
  const lens = (color) => new T.MeshBasicMaterial({ color });
  const black = paint(0x070b11, 0.12, 0.59),
    edge = paint(0x8995a2, 0.78, 0.27),
    iron = paint(0x465060, 0.73, 0.32),
    body = paint([0x263140, 0x35343b, 0x333341, 0x1c393c, 0x273754, 0x463432][model], 0.57, 0.38),
    trim = paint([0x607886, 0xb78047, 0x837eaa, 0x44b698, 0x638cb9, 0xb77560][model], 0.74, 0.36),
    brass = paint(0xbf8c55, 0.68, 0.3),
    lamp = lens(t),
    pilot = lens(0xffb25b),
    ice = lens(t.clone().lerp(new T.Color('white'), 0.57));
  const batch = new Map();
  function add(m, g, holder = room) {
    if (!batch.has(holder)) batch.set(holder, new Map());
    const pile = batch.get(holder);
    if (!pile.has(m)) pile.set(m, []);
    pile.get(m).push(g.index ? g.toNonIndexed() : g);
  }
  function block(m, x, y, z, w, h, d, r = 0, p = room) {
    const g = r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d);
    add(m, g.translate(x, y, z), p);
  }
  function buttonhead(p, x, y, z, r = 5) {
    for (const [m, k, h, n] of [
      [black, 1.2, 0, 12],
      [edge, 0.86, 1, 10],
      [black, 0.49, 2, 6],
    ])
      add(
        m,
        new T.CylinderGeometry(k * r, k * r, 1.8, n).rotateX(Math.PI / 2).translate(x, y, z + h),
        p,
      );
  }
  function group(x, y, z, rx = 0, ry = 0, rz = 0) {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.rotation.set(rx, ry, rz, 'YXZ');
    room.add(g);
    return g;
  }

  // Swept, bevelled windscreen ribs. Inner and outer seals have different
  // depths. Trim, latch blocks and embedded light guides follow the same rail.
  function rib(coords, width, mirror, isRoof) {
    const guide = new T.CatmullRomCurve3(
      // Recess the compact rails behind the overhead controls on square displays.
      coords.map(([x, y, z]) => point(x * mirror, y, compact ? Math.min(-70, z - 120) : z)),
      false,
      'catmullrom',
      [0.5, 0.1, 0.52, 0.69, 0.16, 0.085][model],
    );
    const frame = (u) => {
      const tangent = guide.getTangentAt(u),
        across = v(tangent.y, -tangent.x, 0).normalize().multiplyScalar(mirror);
      const forward = v().crossVectors(across, tangent).multiplyScalar(mirror).normalize();
      return [guide.getPointAt(u), tangent, across, forward];
    };
    function strip(m, offset, depth, w, h, start = 0, end = 1) {
      const arr = [],
        idx = [],
        n = Math.max(4, Math.ceil((end - start) * 46));
      const a = w / 2,
        b = h / 2,
        k = Math.min(a * 0.52, b * 0.55, 5);
      const shape = [
        [-a, -b],
        [-a, b - k],
        [-a + k, b],
        [a - k, b],
        [a, b - k],
        [a, -b],
      ];
      for (let i = 0; i <= n; i++) {
        const [o, , r, f] = frame(start + ((end - start) * i) / n);
        for (let j = 0; j < 6; j++) {
          const [x, z] = shape[j];
          arr.push(
            ...o
              .clone()
              .addScaledVector(r, x + offset)
              .addScaledVector(f, z + depth)
              .toArray(),
          );
          if (!i) continue;
          const q = i * 6 + j,
            l = i * 6 + ((j + 1) % 6);
          if (mirror > 0) idx.push(q - 6, l - 6, l, q - 6, l, q);
          else idx.push(q - 6, l, l - 6, q - 6, q, l);
        }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(arr, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((arr.length / 3) * 2), 2));
      add(m, g);
    }
    strip(black, 0, -14, width + 17, 42);
    strip(iron, 0, 4, width, 30);
    strip(body, 0, 17, width - 10, 15);
    strip(edge, width * 0.46, 18, 3, 4);
    strip(black, -width * 0.26, 24, 12, 5);
    strip(trim, width * 0.23, 25, 5, 4);
    strip(lamp, -width * 0.26, 27, 4, 3, 0.11, 0.88);
    const bars = isRoof ? 4 : [4, 7, 8, 5, 3, 9][model];
    for (let i = 0; i < bars; i++) {
      const u = (i + 0.5) / bars;
      strip(black, 0, 18, width + 3, 22, u - 0.018, u + 0.018);
      strip(iron, 0, 25, width + 4, 16, u - 0.014, u + 0.014);
      const [o, , r, f] = frame(u);
      for (const k of [-1, 1]) {
        const q = o
          .clone()
          .addScaledVector(f, 33)
          .addScaledVector(r, width * 0.29 * k);
        buttonhead(room, q.x, q.y, q.z, width * 0.083);
      }
      if (!isRoof && i === bars - 2) {
        for (let k = 0; k < 5; k++)
          strip(k < 2 ? pilot : ice, 0, 25, 8, 3, u + 0.03 + k * 0.014, u + 0.039 + k * 0.014);
      }
    }
  }
  // Each pressure frame follows its hull rather than a common screen overlay.
  // Points are aperture fractions with a separate depth along the glazing.
  const style = [
    {
      rail: [
        [0.65, 1.06, -130],
        [0.82, 0.984, -66],
        [0.957, 0.84, 14],
        [0.989, 0.61, 75],
        [0.986, 0.26, 165],
        [1.06, -0.1, 215],
      ],
      width: 34,
      radius: 27,
      lift: 9,
      offset: 391,
      sweep: 0.06,
    },
    {
      rail: [
        [0.44, 1.07, -180],
        [0.67, 0.988, -130],
        [0.958, 0.815, -22],
        [0.987, 0.764, 15],
        [0.968, 0.27, 105],
        [1.03, -0.1, 155],
      ],
      width: 46,
      radius: 6,
      lift: 22,
      offset: 421,
      sweep: 0.092,
    },
    {
      rail: [
        [0.5, 1.09, -110],
        [0.762, 0.963, -40],
        [0.941, 0.815, 1],
        [1, 0.546, 82],
        [0.97, 0.271, 109],
        [0.83, -0.1, 142],
      ],
      width: 29,
      radius: 36,
      lift: 15,
      offset: 410,
      sweep: -0.04,
    },
    {
      rail: [
        [0.68, 1.09, -202],
        [0.91, 0.98, -116],
        [0.988, 0.824, -11],
        [0.972, 0.56, 73],
        [1.01, 0.223, 109],
        [1.07, -0.1, 152],
      ],
      width: 33,
      radius: 19,
      lift: 8,
      offset: 401,
      sweep: -0.025,
    },
    {
      rail: [
        [0.27, 1.12, -180],
        [0.637, 0.966, -105],
        [0.9, 0.913, -45],
        [0.996, 0.777, 63],
        [1.014, 0.54, 137],
        [0.962, -0.1, 142],
      ],
      width: 31,
      radius: 10,
      lift: 18,
      offset: 411,
      sweep: 0.112,
    },
    {
      rail: [
        [0.73, 1.07, -120],
        [0.801, 0.962, -50],
        [0.942, 0.89, -12],
        [0.98, 0.824, 55],
        [0.98, 0.28, 180],
        [0.98, -0.1, 220],
      ],
      width: 50,
      radius: 8,
      lift: 20,
      offset: 393,
      sweep: 0,
    },
  ][model];
  const w = W / 2;
  const bottom = compact ? Math.min(310, H * 0.345) : 190;
  function round(m, p, x, y, z, r, d, n = 44) {
    add(m, new T.CylinderGeometry(r, r, d, n).rotateX(Math.PI / 2).translate(x, y, z), p);
  }
  function halo(m, p, x, y, z, r, d, span = Math.PI * 2) {
    add(m, new T.TorusGeometry(r, d, 6, 64, span).translate(x, y, z), p);
  }
  // Crown, pressure seals and an optional outer hoop below the outer skin.
  for (const side of [-1, 1]) {
    const rail = style.rail.map(([x, y, z], i) => [
      w * (compact ? (i === 0 ? 0.73 : i === 1 ? 0.91 : Math.max(x, 0.996)) : x),
      H * y,
      z,
    ]);
    rib(rail, compact ? 18 : style.width, side, false);
    const ledge = [0.962, 0.977, 0.96, 0.976, 0.975, 0.956][model];
    rib(
      [
        [-8, H + 5, -70],
        [w * 0.46, H + 4, -65],
        [w * 0.74, H * ledge + 18, -45],
        [w * 0.91, H * (ledge - 0.036), -15],
        [w * 1.07, H * (model === 5 ? 0.83 : 0.73), 50],
      ],
      compact ? 28 : [39, 28, 38, 30, 26, 52][model],
      side,
      true,
    );
    if (!compact && (model === 2 || model === 4)) {
      const hoop = rail.map(([x, y, z]) => [x - (model === 2 ? 55 : 26), y, z - 116]);
      rib(hoop, 18, side, true);
    }
    if (!compact && model === 1) {
      // Reinforced Kestrel shoulder struts sweep back to the dash.
      rib(
        [
          [w * 1.06, H * 0.79, -123],
          [w * 0.963, H * 0.63, -86],
          [w * 0.907, H * 0.42, -31],
          [w * 0.835, H * 0.215, 24],
          [w * 0.78, 42, 65],
        ],
        25,
        side,
        false,
      );
    }
    if (!compact && model === 3) {
      const a = group(...point(side * w * 0.974, H * 0.566, 145).toArray(), 0, -side * 0.25);
      for (const [r, m, z] of [
        [35, black, 0],
        [32, trim, 6],
        [29, body, 10],
        [18, black, 15],
        [11, edge, 19],
        [9, black, 23],
        [5, ice, 26],
      ])
        round(m, a, 0, 0, z, r, 6);
      halo(lamp, a, 0, 0, 15, 24, 1.5);
      for (let i = 0; i < 6; i++)
        buttonhead(a, Math.sin((i * Math.PI) / 3) * 21, Math.cos((i * Math.PI) / 3) * 21, 17, 2.4);
    }
    if (!compact && model === 4) {
      // Thin double wing roots run along the edges of the spaceplane glass.
      rib(
        [
          [w * 0.402, H * 1.033, -160],
          [w * 0.718, H * 0.953, -102],
          [w * 0.86, H * 0.846, -46],
          [w * 1.063, H * 0.576, -19],
        ],
        21,
        side,
        false,
      );
    }
    if (!compact && model === 5) {
      const lock = group(...point(side * w * 0.965, H * 0.52, 240).toArray(), 0, -side * 0.25);
      block(black, 0, 0, 0, 52, 214, 37, 8, lock);
      for (const k of [-1, 1]) {
        block(trim, 0, 84 * k, 14, 54, 25, 32, 4, lock);
        buttonhead(lock, -13, 84 * k, 30, 5);
        buttonhead(lock, 13, 84 * k, 30, 5);
        for (let i = 0; i < 4; i++)
          block(i === 0 ? lamp : brass, 0, k * (55 - i * 10), 19, 27, 5, 4, 0, lock);
      }
      block(iron, 0, 0, 28, 16, 158, 14, 6, lock);
    }
  }
  // Recess the dash behind three independent display plinths. Leave the
  // optical centre, zenith and steep-banking views open.
  const base = new T.Shape();
  base.moveTo(-W, -180);
  base.lineTo(-W, H * 0.25);
  for (let i = -20; i <= 20; i++) {
    const x = i / 19;
    base.lineTo(
      x * w,
      (compact ? bottom * 0.62 : [119, 87, 78, 100, 82, 163][model]) +
        Math.pow(Math.abs(x), 7) * H * (compact ? 0.06 : 0.117),
    );
  }
  base.lineTo(W, H * 0.25);
  base.lineTo(W, -180);
  base.closePath();
  add(
    black,
    new T.ExtrudeGeometry(base, {
      depth: 49,
      bevelEnabled: true,
      bevelThickness: 8,
      bevelSize: 9,
      bevelSegments: 2,
    }).translate(0, 0, -97),
  );
  // Overhead keys have short travel. Their projection tracks head motion.
  const roof = compact ? 123 : 92;
  const lift = compact ? Math.max(48, H * 0.017 + 33) : 38 + Math.max(0, (H - 1000) * 0.01);
  const split = !compact && [1, 3, 4].includes(model);
  const keyOrder = ['hangar', 'skyrate', 'dim', 'audio', 'help'];
  for (const keys of split ? [keyOrder.slice(0, 3), keyOrder.slice(3)] : [keyOrder]) {
    const mid = split ? (keys.length === 3 ? -1 : 1) * (model === 3 ? 337 : 296) : 0;
    const ceiling = group(mid, H - lift, 0, 0.14, 0, split ? Math.sign(mid) * -0.042 : 0);
    const span = roof * keys.length;
    const radius = Math.min(style.radius, 17);
    block(black, 0, 16, -22, span + 49, lift + 53, 59, radius, ceiling);
    block(trim, 0, 16, -8, span + 38, lift + 47, 42, radius, ceiling);
    block(body, 0, 16, 6, span + 32, lift + 41, 22, radius, ceiling);
    for (const side of [-1, 1]) buttonhead(ceiling, (span / 2 + 6) * side, 0, 19, 5);
    keys.forEach((name, i) =>
      switchKey(
        ceiling,
        (i - (keys.length - 1) * 0.5) * roof,
        -2,
        16,
        roof - 8,
        compact ? 58 : 38,
        name,
      ),
    );
    block(lamp, 0, compact ? -34 : -27, 17, span * 0.48, 1.7, 2, 0, ceiling);
    if (!compact && !split)
      for (const side of [-1, 1]) {
        const a = group(side * (span / 2 + 90), H - 13, 0, 0.19, side * -0.19, side * -0.024);
        block(black, 0, 0, 0, 144, 49, 31, 8, a);
        block(iron, 0, 0, 10, 138, 40, 18, 6, a);
        block(black, 0, 0, 19, 117, 28, 6, 3, a);
        for (let k = 0; k < 15; k++)
          block(k === 1 ? pilot : k === 2 ? ice : body, (k - 7) * 7, 0, 23, 4, 17, 4, 0, a);
      }
  }
  function switchKey(p, x, y, z, w, h, name) {
    block(black, x, y, z, w + 5, h + 6, 12, 5, p);
    const cap = new T.Group();
    cap.position.set(x, y, z + 10);
    p.add(cap);
    block(iron, 0, 0, 0, w, h, 16, 5, cap);
    const d = display(w - 6, h - 6);
    d.mesh.position.z = 8.1;
    cap.add(d.mesh);
    key(name, d, cap);
  }

  function mfd(p, kind, x, y, w, h) {
    block(black, x, y, 0, w + 25, h + 18, 38, 8, p);
    block(iron, x, y, 15, w + 17, h + 14, 17, 6, p);
    block(black, x, y, 23, w + 10, h + 8, 12, 4, p);
    const d = display(w, h);
    d.mesh.position.set(x, y, 30);
    p.add(d.mesh);
    monitor(kind, d);
    if (!compact && y > 0) {
      const copy = new T.Mesh(
        new T.PlaneGeometry(w * 0.95, h * 0.41),
        new T.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
          uniforms: { screenMap: { value: d.mesh.material.map }, brightness: { value: 1 } },
          vertexShader: `varying vec2 st;
          void main(){st=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
          fragmentShader: `varying vec2 st; uniform sampler2D screenMap; uniform float brightness;
          void main(){
            vec2 uv=vec2(st.x+.02*st.y*st.y,1.-st.y);
            vec3 a=texture2D(screenMap,uv,2.4).rgb;
            gl_FragColor=vec4(a,.068*brightness*(1.-smoothstep(.06,.98,st.y)));
            #include <colorspace_fragment>
          }`,
        }),
      );
      copy.position.set(x, y + 100, -29);
      copy.rotation.x = -0.32;
      p.add(copy);
      reflected.push(copy.material);
    }
  }

  // The windscreen picks up a faint, foreshortened image of the live
  // instruments, strongest at the glass edge and almost absent dead ahead.
  const reflected = [];
  let control, lever;
  if (!compact) {
    const r = style.radius;
    function chassis(p, half, h) {
      block(black, 0, 0, -41, half * 2 + 29, h + 40, 79, r, p);
      block(trim, 0, 0, -19, half * 2 + 18, h + 32, 52, r * 0.93, p);
      block(body, 0, 0, -9, half * 2 + 12, h + 27, 37, r * 0.86, p);
      for (const side of [-1, 1]) {
        buttonhead(p, side * (half - 3), h / 2 - 2, 11, 4.4);
        buttonhead(p, side * (half - 3), -h / 2 + 4, 11, 4.4);
        for (let i = 0; i < 5; i++)
          block(i < 2 ? lamp : black, side * (half - 21 - i * 7), h / 2 + 5, 10, 4.6, 2, 3, 0, p);
      }
      block(black, 0, h / 2 + 5, 10, 95, 5, 3, 1, p);
      block(ice, 0, h / 2 + 5, 12, 69, 1.7, 1, 0, p);
    }
    // Aircraft have swept side bolsters. The survey vessels use segmented
    // cradles, and the hauler has broad, flush metal panels with hand rails.
    for (const side of [-1, 1]) {
      const tilt = side * style.sweep;
      const p = group(
        side * style.offset,
        100 + style.lift,
        -8,
        -0.135,
        side * [-0.16, -0.33, -0.215, -0.11, -0.29, -0.08][model],
        tilt,
      );
      chassis(p, 143, 157);
      const highSideKeys = model === 1 || model === 4;
      mfd(p, side < 0 ? 'engine' : 'bearing', 0, highSideKeys ? -26 : 28, 244, 92);
      const names = side < 0 ? ['boost', 'align', 'orbit'] : ['atlas', 'land', 'camera'];
      names.forEach((name, i) =>
        switchKey(p, (i - 1) * 83, highSideKeys ? 53 : -53, 13, 76, 42, name),
      );
      for (const k of [-1, 1]) {
        const f = group(side * style.offset + k * 152, 89 + style.lift, -99, -0.18, 0, tilt);
        block(iron, 0, -23, -12, 39, 172, 34, 9, f);
        block(black, 0, -16, 4, 33, 157, 8, 5, f);
        for (let i = 0; i < 15; i++)
          block(i < 11 ? body : i === 12 ? pilot : trim, 0, i * 9 - 81, 8, 32, 4, 6, 0, f);
      }
      if (model === 1 || model === 5)
        for (const k of [-1, 1]) {
          block(black, k * 132, -16, 12, 10, 72, 8, 3, p);
          for (let i = -4; i <= 4; i++)
            block(i % 2 === 0 ? brass : iron, k * 132, -16 + i * 7.4, 17, 7, 5, 3, 0, p);
        }
      if (model === 2 || model === 3)
        for (const k of [-1, 1]) {
          const x = 134 * k;
          round(black, p, x, 0, 12, 11, 8);
          round(trim, p, x, 0, 17, 8, 3);
          round(lamp, p, x, 0, 19, 4, 3);
        }
      const out = group((w + 538) * 0.5 * side, 85 + style.lift, -52, -0.12, -side * 0.25);
      block(black, 0, 0, -47, w - 492, 272, 112, r, out);
      block(body, 0, 0, -23, w - 504, 244, 71, r * 0.9, out);
      block(trim, 0, 106, 8, w - 552, 23, 11, 6, out);
      block(black, 0, 106, 14, w - 560, 18, 6, 4, out);
      for (let i = 0; i < 17; i++)
        block(i === 2 ? lamp : i === 3 ? pilot : iron, (i - 8) * 12, 106, 19, 8, 11, 6, 1, out);
      for (const k of [-1, 1]) {
        block(black, k * 92, -4, 10, 25, 182, 14, 6, out);
        for (let i = 0; i < 15; i++)
          block(i === 11 ? lamp : iron, k * 92, i * 11 - 80, 19, 17, 4, 4, 0, out);
      }
    }
    // Load-bearing lower sill. A separate extrusion and rubber gasket tie
    // the screens to the side consoles without boxing in the lower glass.
    for (const side of [-1, 1]) {
      const box = group((side * (w + 386)) / 2, 62, -33, -0.14, -side * 0.08);
      const span = w - 324;
      block(black, 0, -10, -18, span, 186, 62, 14, box);
      block(iron, 0, 8, -6, span - 10, 135, 47, 11, box);
      block(body, 0, 6, 4, span - 13, 126, 37, 10, box);
      block(trim, 0, 68, 19, span - 30, 9, 8, 4, box);
      block(black, 0, 51, 24, span - 38, 10, 7, 3, box);
      for (let i = -7; i <= 7; i++)
        block(i === 2 || i === -2 ? ice : lamp, i * 18, 51, 28, 14, 2.4, 2, 0, box);
      for (const x of [189, 210, 231, 252]) {
        const spine = group(side * x, 65, -22);
        block(black, 0, 2, -8, 14, 138, 17, 4, spine);
        for (let k = 0; k < 10; k++)
          block(k === 5 ? trim : iron, 0, k * 12 - 52, 2, 10, 5, 4, 1, spine);
      }
      const sidecar = group(side * 589, 79, -10, -0.22, -side * 0.12);
      block(iron, 0, 3, -15, 53, 179, 42, 9, sidecar);
      block(black, 0, 0, 7, 44, 145, 19, 6, sidecar);
      for (let i = -1; i <= 1; i++) {
        round(body, sidecar, 0, i * 45, 17, 17, 9);
        round(edge, sidecar, 0, i * 45, 22, 14, 9, 24);
        round(black, sidecar, 0, i * 45, 26, 11, 6);
        round(i === 1 ? lamp : i === 0 ? iron : pilot, sidecar, 0, i * 45, 30, 6, 3);
      }
    }
    const center = group(0, [109, 109, 125, 118, 112, 115][model], -9, -0.145);
    chassis(center, 200, 173);
    const highPilotKeys = model === 2 || model === 4;
    mfd(center, 'flight', 0, highPilotKeys ? -29 : 29, 358, 104);
    for (const [x, width, name] of [
      [-143, 44, 'minus'],
      [-56, 101, 'cruise'],
      [56, 101, 'brake'],
      [143, 44, 'plus'],
    ]) {
      switchKey(center, x, highPilotKeys ? 58 : -58, 16, width, 43, name);
    }
    // Violet ring drive and tri-rotor retain matching recessed indicators.
    if (model === 2)
      for (const side of [-1, 1]) {
        const g = group(side * 226, 97, -13, 0, 0.1 * side);
        for (const [radius, m, z] of [
          [40, black, 0],
          [37, trim, 5],
          [32, body, 12],
          [27, black, 18],
        ])
          round(m, g, 0, 0, z, radius, 9);
        for (const [radius, m] of [
          [24, edge],
          [21, lamp],
          [15, trim],
          [10, black],
        ])
          halo(m, g, 0, 0, 24, radius, 1.5);
        round(ice, g, 0, 0, 25, 5, 2);
      }
    if (model === 3)
      for (let i = -1; i <= 1; i++) {
        const g = group(i * 62, 229, -36);
        for (const [radius, m, z] of [
          [27, black, 0],
          [24, edge, 4],
          [21, body, 10],
        ])
          round(m, g, 0, 0, z, radius, 8);
        halo(lamp, g, 0, 0, 15, 15, 2);
        buttonhead(g, 0, 0, 15, 7);
      }
    if (model === 5)
      for (const side of [-1, 1]) {
        const g = group(side * 219, 109, 17);
        block(black, 0, 0, -16, 34, 186, 61, 8, g);
        for (const k of [-1, 1]) {
          block(iron, 0, 66 * k, 21, 32, 37, 42, 6, g);
          buttonhead(g, 0, 66 * k, 42, 6);
        }
        block(brass, 0, 0, 30, 16, 110, 23, 7, g);
        for (let j = -3; j <= 3; j++) block(black, 0, j * 14, 41, 17, 7, 6, 2, g);
      }
    // Inertia of the sidestick and power lever is driven by the same
    // normalised commands used by the flight integrator.
    const offset = 677 + (w - 800) * 0.48;
    control = makeStick(accent, model);
    room.add(control.root);
    control.root.position.copy(point(offset, 14, 174));
    control.root.rotation.y = -0.34;
    control.root.scale.setScalar([167, 180, 161, 153, 177, 184][model]);
    grip('steer', offset, 112, 125, 183, W, H);
    const plinth = group(...point(-offset, 112, 137).toArray(), -0.14, 0.36);
    plinth.scale.setScalar(0.69);
    block(black, 0, 0, -12, 150, 268, 38, 18, plinth);
    block(iron, 0, 0, 6, 131, 253, 15, 7, plinth);
    for (let i = -9; i <= 9; i++) {
      block(black, 0, i * 12, 15, 114, 6, 4, 0, plinth);
      block(i === 0 ? pilot : ice, -46, i * 12, 18, i % 3 === 0 ? 17 : 7, 2, 2, 0, plinth);
    }
    block(black, 0, 0, 19, 34, 231, 12, 6, plinth);
    block(edge, 0, 0, 26, 12, 228, 5, 2, plinth);
    lever = new T.Group();
    plinth.add(lever);
    block(iron, 0, 0, 39, 48, 44, 54, 7, lever);
    block(black, 0, 0, 62, 148, 70, 60, 19, lever);
    block(body, 0, 0, 75, 142, 61, 47, 14, lever);
    for (let j = -3; j <= 3; j++) block(black, 0, 6 * j, 98, 87, 4, 6, 1, lever);
    for (const side of [-1, 1]) {
      block(trim, side * 54, 0, 83, 15, 64, 41, 6, lever);
      block(lamp, side * 54, 0, 104, 5, 44, 4, 1, lever);
      buttonhead(lever, side * 36, 0, 102, 6);
    }
    grip('throttle', -offset, 110, 134, 192, W, H);
  } else {
    const s = bottom / 390,
      p = group(0, 24, 0, -0.055);
    p.scale.y = s;
    p.position.y = 28;
    p.position.z = -16;
    block(black, 0, 157, -36, 736, 460, 78, style.radius, p);
    block(iron, 0, 144, -16, 706, 461, 45, style.radius * 0.8, p);
    block(body, 0, 142, -1, 693, 454, 31, style.radius * 0.72, p);
    mfd(p, 'compact', 0, 261, 640, 171);
    const rows = [
      ['boost', 'align', 'orbit', 'atlas', 'land'],
      ['minus', 'cruise', 'brake', 'plus', 'camera'],
    ];
    rows.forEach((keys, j) =>
      keys.forEach((name, i) => switchKey(p, (i - 2) * 132, 118 - 78 * j, 14, 123, 71, name)),
    );
  }
  for (const [parent, table] of batch)
    for (const [m, arr] of table) {
      const geom = mergeGeometries(arr);
      parent.add(new T.Mesh(geom, m));
    }
  const sun = new T.DirectionalLight(0xfff3e1, 2.1),
    fill = new T.DirectionalLight(0xbcd8ff, 1.15),
    sky = new T.HemisphereLight(0xa6cfff, 0x6b7693, 1.1);
  fill.position.set(-1, 1, 1.6);
  scene.add(sun, fill, sky);
  const spill = new T.PointLight(t, 44000, 630, 1.75);
  spill.position.set(0, bottom + 38, 130);
  scene.add(spill);
  // A thin transparent film catches oblique light. Keep the optical centre clear.
  const film = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      finishMap: { value: finish },
      beam: { value: sun.position },
      led: { value: t },
      shade: { value: 1 },
    },
    vertexShader: `varying vec2 st;
      void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 st; uniform sampler2D finishMap;
      uniform vec3 beam, led; uniform float shade;
      void main(){
        vec2 q=(st-.5)*2.46;
        float r=length(q*vec2(.96,1.35));
        float edge=pow(smoothstep(.48,1.24,r),1.7);
        float scratch=texture2D(finishMap,st*1.9).r;
        float lobe=pow(max(0.,dot(normalize(vec3(q,-.85)),beam)),6.);
        float bar=exp(-abs(abs(q.x)-.93+.13*q.y*q.y)*25.);
        vec3 light=led*(.035*edge+.101*bar)+vec3(1.,.83,.65)*lobe*edge*.104;
        gl_FragColor=vec4(sqrt(light),shade*clamp(.115+.44*abs(scratch-.5),.12,.36));
        #include <colorspace_fragment>
      }`,
  });
  const glass = new T.Mesh(new T.PlaneGeometry(W * 1.5, H * 1.5), film);
  glass.position.set(0, H / 2, -365);
  room.add(glass);
  const graphics = new Set(),
    materials = new Set();
  room.traverse((o) => {
    if (o.isMesh) {
      graphics.add(o.geometry);
      materials.add(o.material);
    }
  });
  function dispose() {
    for (const g of graphics) g.dispose();
    for (const m of materials) {
      m.map?.dispose();
      m.dispose();
    }
  }
  return {
    scene,
    room,
    eye,
    H,
    D,
    film,
    reflected,
    sun,
    sky,
    fill,
    spill,
    control,
    lever,
    dispose,
  };
}
