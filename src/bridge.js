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
      model % 3 === 1 ? 0.16 : 0.5,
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
    const bars = isRoof ? 4 : model % 3 === 2 ? 8 : 5;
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
  const w = W / 2;
  const bottom = compact ? Math.min(390, H * 0.43) : 300;
  for (const side of [-1, 1]) {
    const slope = [0.6, 0.45, 0.73, 0.51, 0.53, 0.69][model];
    const width = compact ? 28 : model % 3 === 1 ? 70 : 56;
    const coords = [
      [w * slope, H * 1.1, -120],
      [w * (slope + 0.095), H * 0.94, -58],
      [w * (model % 3 === 1 ? 0.72 : 0.84), H * (model % 3 === 1 ? 0.72 : 0.8), 20],
      [w * 0.91, H * 0.61, 70],
      [w * 0.94, bottom * 0.83, 188],
      [w * 1.03, -60, 220],
    ];
    if (compact) {
      coords[2][0] = w * 0.955;
      coords[3][0] = w * 0.98;
      coords[4] = [w * 1.04, bottom, -49];
      coords[5] = [w * 1.19, 10, -110];
    }
    rib(coords, width, side, false);
    rib(
      [
        [-20, H + 1, -40],
        [w * 0.41, H + 6, -32],
        [w * 0.65, H * 0.974, -15],
        [w * 0.85, H * 0.897, 45],
        [w * 1.12, H * 0.65, 125],
      ],
      compact ? 54 : 84,
      side,
      true,
    );
    if (model % 3 === 2 && !compact)
      rib(
        [
          [w * 0.56, H * 1.1, -170],
          [w * 0.74, H * 0.93, -148],
          [w * 0.94, H * 0.8, -100],
          [w * 1.1, H * 0.48, -40],
        ],
        24,
        side,
        true,
      );
  }
  const shade = group(0, 0, 0);
  const base = new T.Shape();
  base.moveTo(-W, -300);
  base.lineTo(-W, H * 0.52);
  for (let i = -18; i <= 18; i++) {
    const x = i / 17;
    base.lineTo(x * w, (compact ? bottom * 0.81 : 263) + Math.pow(Math.abs(x), 5) * H * 0.211);
  }
  base.lineTo(W, H * 0.52);
  base.lineTo(W, -300);
  base.closePath();
  add(
    black,
    new T.ExtrudeGeometry(base, {
      depth: 93,
      bevelEnabled: true,
      bevelThickness: 15,
      bevelSize: 17,
      bevelSegments: 3,
    }).translate(0, 0, -146),
    shade,
  );

  // Pull the upper switch panel into the roof, above the flight path.
  const ceiling = group(0, H - (compact ? 60 : 46), 0, 0.22);
  const cw = compact ? 612 : 620;
  block(black, 0, 25, -32, cw + 80, 159, 95, 30, ceiling);
  block(iron, 0, 19, -15, cw + 51, 138, 71, 22, ceiling);
  block(body, 0, 19, 10, cw + 41, 129, 31, 14, ceiling);
  for (const side of [-1, 1]) {
    buttonhead(ceiling, (cw / 2 + 5) * side, -22, 26, 7);
    if (!compact) {
      const panel = group(side * 438, H - 8, 13, 0.22, side * -0.25, side * -0.12);
      block(black, 0, 10, -18, 199, 99, 51, 15, panel);
      block(iron, 0, 10, 3, 192, 82, 23, 10, panel);
      block(black, 0, 1, 14, 166, 38, 13, 6, panel);
      for (let i = 0; i < 17; i++)
        block(i === 1 ? pilot : i === 2 ? ice : body, i * 9 - 72, 1, 23, 5, 27, 8, 0, panel);
    }
  }
  for (const [i, name] of ['hangar', 'skyrate', 'dim', 'audio', 'help'].entries())
    switchKey(ceiling, (i - 2) * 117, -8, 27, 109, 54, name);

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
    block(black, x, y, 0, w + 32, h + 32, 38, 11, p);
    block(iron, x, y, 15, w + 22, h + 22, 17, 7, p);
    block(black, x, y, 23, w + 14, h + 14, 12, 6, p);
    const d = display(w, h);
    d.mesh.position.set(x, y, 30);
    p.add(d.mesh);
    monitor(kind, d);
    if (!compact) {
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
            gl_FragColor=vec4(a,.122*brightness*(1.-smoothstep(.06,.98,st.y)));
            #include <colorspace_fragment>
          }`,
        }),
      );
      copy.position.set(x, y + 151, -29);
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
    for (const side of [-1, 1]) {
      const turret = group(378 * side, 174, 4, -0.205, -side * 0.225);
      block(black, 0, -28, -73, 336, 382, 146, 28, turret);
      block(trim, 0, -26, -29, 324, 368, 55, 17, turret);
      block(body, 0, -26, -19, 318, 364, 57, 15, turret);
      mfd(turret, side < 0 ? 'drive' : 'navigation', 0, 44, 266, 166);
      const names = side < 0 ? ['boost', 'align', 'orbit'] : ['atlas', 'land', 'camera'];
      names.forEach((name, i) => switchKey(turret, (i - 1) * 97, -85, 13, 90, 63, name));
      for (const k of [-1, 1]) {
        buttonhead(turret, k * 142, 139, 11, 5);
        buttonhead(turret, k * 142, -137, 11, 5);
        for (let i = 0; i < 6; i++)
          block(i < 2 ? lamp : black, k * (22 + i * 10), 140, 12, 7, 4, 3, 0, turret);
      }
      block(black, 0, -136, 12, 242, 9, 5, 1, turret);
      for (let j = -11; j <= 11; j++) block(iron, 10 * j, -136, 15, 3, 9, 3, 0, turret);
      // Lateral consoles continue into the peripheral windows.
      const out = group((550 + (w - 550) / 2) * side, 166, 4, -0.19, -side * 0.32);
      block(black, 0, -12, -52, w - 478, 379, 106, 30, out);
      block(body, 0, -9, -12, w - 496, 352, 41, 18, out);
      block(iron, 0, 145, 7, w - 543, 33, 18, 9, out);
      block(black, 0, 145, 14, w - 552, 25, 13, 6, out);
      for (let j = 0; j < 15; j++)
        block(
          j % 7 === 0 ? pilot : j % 7 === 1 ? lamp : iron,
          (j - 7) * 14,
          144,
          23,
          9,
          15,
          6,
          0,
          out,
        );
      for (const k of [-1, 1]) {
        block(black, k * 95, -6, 9, 29, 224, 15, 5, out);
        for (let i = 0; i < 17; i++)
          block(i === 14 ? lamp : iron, k * 95, i * 12 - 104, 18, 20, 4, 5, 0, out);
      }
      for (let i = 0; i < 2; i++) buttonhead(out, (i ? 1 : -1) * 109, 144, 19, 6);
    }
    const p = group(0, 186, 8, -0.18);
    block(black, 0, -23, -66, 447, 437, 124, 37, p);
    block(iron, 0, -21, -20, 420, 420, 68, 26, p);
    block(body, 0, -21, 0, 409, 412, 39, 19, p);
    for (const k of [-1, 1]) {
      buttonhead(p, 185 * k, 150, 21, 6);
      buttonhead(p, 185 * k, -132, 21, 6);
      for (let j = 0; j < 5; j++)
        block(j < 2 ? lamp : black, k * (108 + j * 10), 157, 22, 6, 6, 4, 0, p);
    }
    block(black, 0, 157, 21, 172, 13, 8, 4, p);
    block(lamp, 0, 157, 25, 156, 3, 3, 0, p);
    mfd(p, 'pilot', 0, 38, 352, 178);
    const bank = [
      [-153, 60, 'minus'],
      [-61, 110, 'cruise'],
      [61, 110, 'brake'],
      [153, 60, 'plus'],
    ];
    for (const [x, width, name] of bank) switchKey(p, x, -107, 20, width, 69, name);
    for (let j = -6; j <= 6; j++) block(iron, 22 * j, -165, 20, 14, 7, 5, 0, p);
    // Inertia of the sidestick and power lever is driven by the same
    // normalised commands used by the flight integrator.
    const offset = 674 + (w - 800) * 0.45;
    control = makeStick(accent);
    room.add(control.root);
    control.root.position.copy(point(offset, 13, 190));
    control.root.rotation.y = -0.34;
    control.root.scale.setScalar(242);
    grip('steer', offset, 165, 154, 265, W, H);
    const plinth = group(...point(-offset, 157, 147).toArray(), -0.14, 0.36);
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
    grip('throttle', -offset, 155, 182, 275, W, H);
  } else {
    const s = bottom / 390,
      p = group(0, 24, 0, -0.055);
    p.scale.y = s;
    block(black, 0, 157, -36, 736, 460, 78, 32, p);
    block(iron, 0, 144, -16, 706, 461, 45, 21, p);
    block(body, 0, 142, -1, 693, 454, 31, 12, p);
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
