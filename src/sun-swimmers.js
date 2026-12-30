import * as T from 'three';

// Proxima's fictional reef. Model a unit-length animal nose first (+Z).
// Rigid plates and elastic sheets share a spine but flutter independently.
const { sin, cos, PI, max, pow } = Math;
const tau = 2 * PI;
const { lerp } = T.MathUtils;
const lengths = { sail: 4.4, ember: 3.6, orchid: 2.1 };
const forms = new Map();
const color = new T.Color();
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const col = (c) => color.set(c).toArray();
const profiles = {
  sail: [
    [0.01, 0.003, 0.004, 0.018],
    [0.09, 0.035, 0.035, 0.011],
    [0.15, 0.057, 0.055, 0.017],
    [0.22, 0.05, 0.054, 0.02],
    [0.32, 0.064, 0.083, 0.0],
    [0.43, 0.071, 0.097, -0.012],
    [0.51, 0.06, 0.081, -0.016],
    [0.67, 0.034, 0.047, -0.024],
    [0.76, 0.018, 0.024, -0.016],
    [0.825, 0.011, 0.017, 0.003],
    [0.884, 0.002, 0.003, 0.01],
  ],
  ember: [
    [0, 0.007, 0.01, -0.015],
    [0.028, 0.029, 0.026, -0.004],
    [0.077, 0.043, 0.044, 0.003],
    [0.15, 0.037, 0.034, 0.003],
    [0.32, 0.032, 0.033, -0.012],
    [0.58, 0.028, 0.029, 0.002],
    [0.83, 0.016, 0.017, 0.008],
    [1, 0.0003, 0.0003, 0.008],
  ],
  orchid: [
    [0, 0.006, 0.009, -0.01],
    [0.04, 0.048, 0.056, -0.01],
    [0.106, 0.074, 0.083, -0.004],
    [0.23, 0.082, 0.109, 0.008],
    [0.33, 0.064, 0.092, 0.019],
    [0.53, 0.043, 0.06, 0.013],
    [0.64, 0.026, 0.038, -0.004],
    [0.74, 0.015, 0.021, -0.01],
    [0.82, 0.002, 0.002, -0.013],
  ],
};
const colors = {
  sail: [0x152040, 0x038984, 0x8dfce1, 0xf7ad39, 0x88fff5],
  ember: [0x170c31, 0x8e1545, 0xf87626, 0xff5819, 0xfff398],
  orchid: [0x2e185b, 0x7f32de, 0xf591fd, 0x10e5ec, 0xffb6fa],
};
const bin = () => ({ position: [], color: [], organ: [], indices: [] });
function sculpt(kind) {
  const eel = kind === 'ember',
    sail = kind === 'sail';
  const [dark, mid, belly, rim, lamp] = colors[kind].map(col);
  const solid = bin(),
    veil = bin(),
    glints = bin();
  function vertex(bin, p, c, charge = 0, bend = 0, skin = 0, phase = 0) {
    bin.position.push(...p);
    bin.color.push(...c);
    bin.organ.push(charge, bend, skin, phase);
  }
  function panel(bin, n, m, at, ring = false) {
    const base = bin.position.length / 3,
      w = ring ? m : m + 1;
    for (let i = 0; i <= n; i++)
      for (let j = 0; j < w; j++) {
        vertex(bin, ...at(i / n, j / m));
        if (i === n || (!ring && j === m)) continue;
        const a = base + i * w + j,
          b = base + i * w + ((j + 1) % w);
        bin.indices.push(a, a + w, b, b, a + w, b + w);
      }
  }
  function oval(p, r, c, e = 0, bend = 0, n = 9) {
    panel(
      solid,
      n,
      n * 2,
      (u, v) => {
        const a = PI * u,
          b = tau * v;
        return [
          [p[0] + r[0] * sin(a) * cos(b), p[1] + r[1] * sin(a) * sin(b), p[2] + r[2] * cos(a)],
          c,
          e,
          bend,
        ];
      },
      true,
    );
  }
  function glow(p, r, c = lamp, bend = 0) {
    oval(p, [r, r, r], c, 1.7, bend, 4);
    vertex(glints, p, c, 1, bend, r * 17);
  }
  function thread(points, r, c, e = 0, bend = 0) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    const n = max(5, points.length * (r > 0.003 ? 5 : 2));
    const line = curve.getPoints(n),
      frames = curve.computeFrenetFrames(n, false);
    panel(
      solid,
      n,
      5,
      (u, v) => {
        const i = Math.round(u * n),
          size = r * (1 - 0.72 * u);
        const p = line[i]
          .clone()
          .addScaledVector(frames.normals[i], size * cos(tau * v))
          .addScaledVector(frames.binormals[i], size * sin(tau * v));
        return [p.toArray(), c, e, bend * u];
      },
      true,
    );
  }
  const curve = new T.CatmullRomCurve3(
    profiles[kind].map((a) => new T.Vector3(...a.slice(1))),
    false,
    'catmullrom',
    0.42,
  );
  const rows = profiles[kind];
  function cross(t) {
    const i = rows.findIndex((p) => p[0] >= t);
    if (i < 0) return rows.at(-1).slice(1);
    if (i === 0) return rows[0].slice(1);
    const u = (t - rows[i - 1][0]) / (rows[i][0] - rows[i - 1][0]);
    return curve.getPoint((i - 1 + u) / (rows.length - 1)).toArray();
  }
  function skin(t, a, expand = 1) {
    const [r, h, y] = cross(t);
    return [expand * r * cos(a), y + expand * h * sin(a), 0.5 - t];
  }
  const end = rows.at(-1)[0];
  panel(
    solid,
    96,
    34,
    (u, v) => {
      const a = tau * v,
        t = lerp(rows[0][0], end, u),
        h = sin(a);
      let base = mix(mid, h > 0 ? dark : belly, h > 0 ? h : -h);
      const band = pow(0.5 + 0.5 * cos(tau * (t * (eel ? 26 : sail ? 12 : 7) + h * 0.61)), 4);
      base = mix(base, dark, band * 0.6);
      return [skin(t, a), base, 0, 0, 1];
    },
    true,
  );
  // Pleated blade joining two curved edges. The rib spacing narrows
  // at its attachment, then spreads and tapers towards the free margin.
  function leaf(base, tips, ribs, baseInk, tipInk, bend = 1) {
    const line = (arr) =>
      new T.CatmullRomCurve3(
        arr.map((p) => new T.Vector3(...p)),
        false,
        'catmullrom',
        0.32,
      );
    const a = line(base),
      b = line(tips);
    function xy(u, v) {
      const p = a.getPoint(u).lerp(b.getPoint(u), v);
      p.x += 0.006 * sin(ribs * tau * u) * sin(PI * v);
      p.z += 0.015 * sin(v * PI) * sin(PI * u);
      return p.toArray();
    }
    panel(veil, ribs * 5, 10, (u, v) => {
      const stripe = pow(0.5 + 0.5 * cos(ribs * tau * u), 4);
      const hue = mix(baseInk, tipInk, (0.33 + 0.61 * v) * (0.69 + 0.31 * sin(PI * u)));
      const edge = pow(v, 9);
      return [
        xy(u, v),
        mix(hue, rim, 0.5 * stripe + 0.32 * edge),
        0.12 + 0.36 * edge,
        bend * v,
        2,
        u,
      ];
    });
    for (let j = 0; j <= ribs; j++) {
      const u = j / ribs;
      const points = Array.from({ length: 5 }, (_, i) => xy(u, i / 4));
      thread(points, 0.0025, mix(tipInk, rim, 0.8), 0.28, bend);
      if (j % 3 === 1) glow(points[4], 0.0039, lamp, bend);
    }
  }
  for (const side of [-1, 1]) {
    const p = (x, y, z) => [side * x, y, z],
      a = side === 1 ? 0 : PI;
    const sideAt = (t, b = 0, g = 1) => skin(t, a + b * side, g);
    const each = (pts) => pts.map((q) => p(...q));
    const face = eel ? 0.068 : sail ? 0.135 : 0.094;
    const [x, y, z] = sideAt(face, 0.18, 0.94);
    const size = eel ? 0.012 : sail ? 0.015 : 0.024;
    const center = (u, v, w) => [x + side * u * size, y + v * size, z + w * size];
    oval(center(0, 0, 0), [size * 0.52, size * 1.16, size * 1.56], dark);
    // A ring of fine radial pigment fibres surrounds each narrow pupil.
    panel(
      solid,
      5,
      60,
      (u, v) => {
        const a = tau * v;
        const r = 0.18 + 0.86 * u;
        const iris = mix(rim, lamp, 0.18 + 0.47 * pow(cos(13 * a), 2));
        const c = mix(iris, dark, 0.14 + 0.74 * pow(u, 9));
        return [center(0.63 - 0.43 * r * r, r * 0.91 * sin(a), r * 1.14 * cos(a)), c, 0.34];
      },
      true,
    );
    oval(center(0.499, 0, 0), [0.202 * size, size * 0.815, 0.46 * size], col(0x010311), 0, 0, 12);
    oval(
      center(0.692, 0.25, 0.053),
      [0.059 * size, size * 0.067, size * 0.115],
      col(0xdbfbff),
      0.81,
      0,
      5,
    );
    const ridge = [
      sideAt(face - 0.025, 0.22),
      center(0.18, 0.94, 0.81),
      center(0.34, 1.13, 0.04),
      center(0.18, 0.95, -0.94),
      sideAt(face + 0.052, 0.56),
    ];
    thread(ridge, 0.0029, mix(mid, lamp, 0.26), 0.11);
    const lip = Array.from({ length: 12 }, (_, j) =>
      sideAt(lerp(rows[0][0] + 0.003, face * 0.89, j / 11), -0.21 - (0.23 * j) / 11, 1.001),
    );
    thread(lip, 0.00152, col(0x090b19));
    thread(
      lip.map(([x, y, z]) => [x, y - 0.002, z]),
      0.00165,
      mix(mid, belly, 0.38),
    );
    for (let j = 0; j < 3; j++) {
      oval(
        sideAt(face * (0.48 + 0.091 * j), 0.32 + j * 0.088, 1.01),
        [size * 0.087, size * 0.13, size * 0.084],
        dark,
      );
      glow(sideAt(face * (0.68 + 0.117 * j), 0.91 + j * 0.071, 1.01), 0.0018, rim);
    }
    // Sensory gills behind the jaw and paired lateral light chains.
    for (let j = 0; j < 4; j++) {
      const t = face + 0.05 + j * 0.014;
      thread(
        [
          sideAt(t, 0.58),
          sideAt(t + 0.014, 0.21, 1.02),
          sideAt(t + 0.019, -0.24, 1.02),
          sideAt(t, -0.58),
        ],
        0.0028,
        mix(dark, rim, 0.45),
        0.32,
      );
    }
    const n = eel ? 30 : 14;
    for (let j = 0; j < n; j++) {
      const t = lerp(face + 0.135, end - 0.08, j / (n - 1));
      const angle = 0.22 * sin(15 * t) + 0.33;
      glow(sideAt(t, angle, 1.015), lerp(0.0053, 0.0026, j / n));
      if (j % 2 === 0) glow(sideAt(t, -0.47, 1.01), 0.0026, rim);
    }
    if (sail) {
      const horn = each([
        [0.032, 0.05, 0.36],
        [0.054, 0.108, 0.327],
        [0.076, 0.127, 0.272],
        [0.1, 0.161, 0.25],
      ]);
      thread(horn, 0.009, rim, 0.14, 0.5);
      glow(horn.at(-1), 0.008, lamp, 0.5);
      leaf(
        each([
          [0.043, 0.022, 0.237],
          [0.069, 0, 0.081],
          [0.05, -0.045, 0.02],
        ]),
        each([
          [0.048, 0.025, 0.25],
          [0.177, 0.076, 0.126],
          [0.291, 0.07, -0.046],
          [0.235, -0.01, -0.081],
          [0.122, -0.078, -0.093],
          [0.045, -0.039, 0.014],
        ]),
        10,
        dark,
        belly,
      );
      const barbel = each([
        [0.027, -0.02, 0.37],
        [0.053, -0.074, 0.321],
        [0.104, -0.116, 0.302],
        [0.158, -0.159, 0.203],
        [0.15, -0.183, 0.16],
      ]);
      thread(barbel, 0.0036, rim, 0.43, 1);
      glow(barbel.at(-1), 0.007, lamp, 1);
    } else if (eel) {
      const filament = each([
        [0.023, 0.031, 0.416],
        [0.062, 0.076, 0.364],
        [0.093, 0.098, 0.271],
        [0.145, 0.105, 0.22],
        [0.172, 0.143, 0.147],
      ]);
      thread(filament, 0.005, rim, 0.57, 1);
      glow(filament.at(-1), 0.008, lamp, 1);
      leaf(
        each([
          [0.035, 0.011, 0.347],
          [0.029, -0.015, 0.25],
        ]),
        each([
          [0.035, 0.014, 0.35],
          [0.112, 0.036, 0.313],
          [0.128, 0.025, 0.182],
          [0.061, -0.063, 0.194],
          [0.023, -0.016, 0.247],
        ]),
        7,
        mid,
        rim,
      );
      for (let j = 0; j < 6; j++) {
        const t = 0.23 + 0.092 * j;
        const points = [
          sideAt(t, -0.54),
          p(0.053, -0.055, 0.45 - t),
          p(0.061, -0.056 - 0.021 * sin(j), 0.38 - t),
        ];
        thread(points, 0.0032, rim, 0.65, 0.9);
        glow(points.at(-1), 0.0035, lamp, 0.9);
      }
    } else {
      // A rotating wreath of paired forked petals with contrasting tips.
      for (let j = 0; j < 4; j++) {
        const angle = -1.12 + j * 0.765;
        const radial = (r, l, h) =>
          p(cos(angle) * r - sin(angle) * h, sin(angle) * r + cos(angle) * h, l);
        const start = j % 2 ? 0.23 : 0.29;
        const r = [0.26, 0.335, 0.305, 0.24][j];
        leaf(
          [radial(0.055, start, 0.01), radial(0.04, start - 0.138, 0)],
          [
            radial(0.054, start, 0),
            radial(0.67 * r, start - 0.01, 0.056),
            radial(r, start - 0.14, 0.046),
            radial(r * 0.88, start - 0.15, 0),
            radial(r * 0.94, start - 0.192, -0.033),
            radial(0.5 * r, start - 0.196, -0.051),
            radial(0.036, start - 0.138, 0),
          ],
          7,
          j % 2 ? mid : dark,
          j % 2 ? belly : rim,
        );
        glow(radial(0.86 * r, start - 0.152, 0), 0.0065, lamp, 1);
      }
    }
  }
  if (sail) {
    leaf(
      [
        [0, 0.052, 0.34],
        [0, 0.068, 0.17],
        [0, 0.068, 0.047],
        [0, 0.012, -0.19],
        [0, 0.004, -0.297],
      ],
      [
        [0, 0.052, 0.34],
        [0, 0.193, 0.219],
        [0, 0.242, 0.082],
        [0, 0.217, 0.002],
        [0, 0.235, -0.057],
        [0, 0.129, -0.151],
        [0, 0.143, -0.199],
        [0, 0.035, -0.283],
        [0, 0.004, -0.297],
      ],
      19,
      mid,
      rim,
      0.51,
    );
    leaf(
      [
        [0, -0.064, 0.14],
        [0, -0.086, -0.02],
        [0, -0.022, -0.25],
      ],
      [
        [0, -0.064, 0.14],
        [0, -0.163, 0.054],
        [0, -0.147, -0.072],
        [0, -0.114, -0.16],
        [0, -0.022, -0.25],
      ],
      11,
      dark,
      belly,
      0.66,
    );
  }
  if (eel) {
    for (const s of [-1, 1]) {
      const base = [],
        tips = [];
      for (let i = 0; i <= 22; i++) {
        const t = 0.093 + i * 0.041;
        const [r, h, y] = cross(t);
        base.push([0, y + s * h * 0.89, 0.5 - t]);
        const f = sin((PI * i) / 22);
        tips.push([
          0.003 * sin(i),
          y +
            s *
              (h * 0.89 +
                pow(max(0, f), 0.35) * (0.034 + 0.022 * cos(i * 2.56) + 0.025 * (s > 0 ? 1 : 0))),
          0.5 - t - 0.035 * f,
        ]);
      }
      leaf(base, tips, 26, dark, rim, 0.63);
    }
  } else
    for (const s of [-1, 1]) {
      const z = sail ? -0.321 : -0.236,
        h = s * (sail ? 0.17 : 0.147);
      leaf(
        [
          [0, 0, z + 0.035],
          [0, 0, z - 0.052],
        ],
        [
          [0, 0, z + 0.035],
          [0, h * 0.51, z - 0.022],
          [0, h, -0.497],
          [0, h * 0.43, -0.448],
          [0, 0.009 * s, -0.449],
          [0, 0, z - 0.052],
        ],
        9,
        dark,
        sail ? belly : rim,
        0.96,
      );
    }
  const sections = [solid, veil, glints].map((bin) => {
    const g = new T.BufferGeometry();
    for (const k of ['position', 'color', 'organ'])
      g.setAttribute(k, new T.Float32BufferAttribute(bin[k], k === 'organ' ? 4 : 3));
    if (bin.indices.length) {
      g.setIndex(bin.indices);
      g.computeVertexNormals();
    }
    g.computeBoundingSphere();
    g.boundingSphere.radius += 0.15;
    return g;
  });
  return { sections, users: 0 };
}

// Axial wave crest propagates from the skull towards the caudal blades.
// All surfaces and lamps use the same wave in model space.
const flex = `
uniform vec4 cycle;
uniform vec2 mood;
attribute vec4 organ;
varying float glow;
vec3 flex(vec3 p){
  float u=.5-p.z;
  float t=cycle.x;
  float f=organ.y;
  float whorl=t+5.*p.z;
  #ifdef COIL
    float swing=.012+.066*smoothstep(.0,.55,u);
    p.y+=.052*smoothstep(.0,.52,u)*sin(t*.89+9.*p.z+.7);
    float phase=t+11.4*p.z;
  #else
    float swing=.008+.135*smoothstep(.34,1.,u);
    float phase=t+5.75*p.z;
  #endif
  float gain=.63+cycle.y*.37+cycle.z*.34;
  p.x+=swing*gain*sin(phase)-.117*u*u*cycle.w;
  p.y+=.010*sin(phase*.88)*u;
  p.y+=f*.045*sin(whorl+abs(p.x)*4.);
  p.x+=f*.031*cos(t*1.41+p.z*6.);
  p.z+=f*.012*sin(whorl*1.24+abs(p.x)*5.);
  float pulse=pow(.5+.5*sin(t*1.56+17.*p.z),4.);
  glow=organ.x*(.5+.68*pulse+(.51+1.95*pulse)*(mood.x+cycle.z*.66));
  return p;
}`;
function hull(kind, uniforms, sheet) {
  const m = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    transparent: sheet,
    roughness: sheet ? 0.3 : 0.41,
    metalness: sheet ? 0.12 : 0.18,
    opacity: sheet ? 0.82 : 1,
    depthWrite: !sheet,
    forceSinglePass: true,
  });
  m.customProgramCacheKey = () => kind + '-photoskin-' + Number(sheet);
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader =
      (kind === 'ember' ? '#define COIL\n' : '') +
      flex +
      'varying vec3 rest;varying vec3 region;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        'rest=position;region=organ.zwy;vec3 transformed=flex(position);',
      );
    shader.fragmentShader =
      'uniform vec2 mood;varying float glow;varying vec3 rest;varying vec3 region;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
    vec3 dye=diffuseColor.rgb;
    float viewEdge=pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),2.);
    float textureDetail=1.-smoothstep(.002,.009,length(fwidth(rest)));
    float glint=.5+.5*cos(85.*rest.z+71.*rest.y+7.*mood.y);
    vec3 iridescence=.5+.5*cos(vec3(1.,2.,4.)+12.*viewEdge+glint);
    float coat=.13;
    if(region.x>.5 && region.x<1.5){
      vec2 p=vec2(rest.z,atan(rest.y,abs(rest.x)+.001)*.059);
      p*=vec2(136.,123.);
      p.x+=step(.5,fract(p.y*.5))*.5;
      vec2 cell=fract(p)-.5;
      float scale=1.-smoothstep(.40,.51,length(cell));
      outgoingLight*=1.+(scale-.65)*.36*textureDetail;
      float tracery=sin(210.*rest.z+7.*sin(rest.y*31.)+mood.y*4.);
      float ridges=smoothstep(.83,.99,tracery)*smoothstep(.009,.073,rest.y);
      outgoingLight+=vec3(.17,.27,.23)*ridges;
      coat=.23+.093*glint;
      float fleck=fract(134.278*sin(dot(floor(p),vec2(2.491,5.972))+mood.y));
      outgoingLight+=mix(iridescence,dye,.31)*scale*(.039+.22*step(.928,fleck))*textureDetail;
    }else if(region.x>1.5){
      float rays=pow(.5+.5*sin(318.*region.y),4.);
      outgoingLight*=.72+.44*rays;
      vec2 lace=vec2(12.*region.y,6.*region.z);
      lace.x+=.27*sin(2.46*lace.y);
      float pearls=length(fract(lace)-.5);
      float trim=smoothstep(.22,.37,region.z)*smoothstep(.07,.23,abs(rest.y)+abs(rest.x));
      float ocellus=1.-smoothstep(.14,.22,pearls);
      outgoingLight=mix(outgoingLight,dye*.04,trim*ocellus*.58);
      outgoingLight+=trim*vec3(.36,.69,.7)*(1.-smoothstep(.022,.066,abs(pearls-.17)))*.65;
      coat=.34+.12*rays;
    }
    float marble=dot(sin(rest*146.),cos(rest.yzx*65.));
    outgoingLight*=1.+.072*marble;
    outgoingLight+=coat*dye+dye*glow+viewEdge*iridescence*(dye+.029)*1.35;
    #include <opaque_fragment>`,
      );
  };
  return m;
}
function lamps(kind, uniforms) {
  return new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    toneMapped: false,
    defines: kind === 'ember' ? { COIL: 1 } : {},
    vertexShader:
      flex +
      `
      attribute vec3 color;
      varying vec3 tint;
      varying float depth;
      void main(){
       vec4 pos=modelViewMatrix*vec4(flex(position),1.);
       float d=organ.z*length(modelMatrix[0].xyz);
       depth=-pos.z;
       pos.z+=.052*d;
       gl_Position=projectionMatrix*pos;
       gl_PointSize=clamp(410.*d*projectionMatrix[1][1]/max(.1,depth),2.,146.);
       tint=color;
      }`,
    fragmentShader: `
      varying float glow,depth;
      varying vec3 tint;
      void main(){
        float r=length(2.*gl_PointCoord-1.);
        float bloom=pow(max(0.,1.-r),3.9);
        gl_FragColor=vec4(pow(tint,vec3(.62)),bloom*min(1.28,glow*.66)*exp(-depth*depth*.0016));
      }`,
  });
}
export function sunSwimmer(kind, seed = 0, length = lengths[kind]) {
  if (!Object.hasOwn(lengths, kind)) throw Error('Unknown twilight swimmer');
  if (!forms.has(kind)) forms.set(kind, sculpt(kind));
  const model = forms.get(kind);
  model.users++;
  const variant = (seed * 0.6180339887) % 1;
  let phase = tau * variant,
    disposed = false;
  const cycle = { value: new T.Vector4(phase, 0, 0, 0) },
    mood = { value: new T.Vector2(0, variant) };
  const uniforms = { cycle, mood };
  const root = new T.Group();
  root.scale.setScalar(length);
  root.name = kind;
  for (const [i, g] of model.sections.entries()) {
    const o =
      i === 2
        ? new T.Points(g, lamps(kind, uniforms))
        : new T.Mesh(g, hull(kind, uniforms, i === 1));
    if (i === 2) o.raycast = () => {};
    root.add(o);
  }
  const rate = kind === 'ember' ? 2.65 : kind === 'sail' ? 1.49 : 3.62;
  return {
    root,
    length,
    animate(dt, t, { speed = 0, turn = 0, alert = 0, exposure = 0, social = 0 } = {}) {
      phase += dt * (rate * (0.92 + 0.23 * variant) + Math.min(4, speed) * 0.93 + 1.9 * alert);
      cycle.value.set(phase, Math.min(1, speed * 0.75), alert, turn);
      mood.value.x = Math.min(1.5, Math.max(0, social) + exposure * 0.67);
      for (const child of root.children) child.rotation.z = 0.043 * sin(0.74 * phase) + 0.16 * turn;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      for (const child of root.children) child.material.dispose();
      root.clear();
      if (!--model.users) {
        model.sections.forEach((g) => g.dispose());
        forms.delete(kind);
      }
    },
  };
}
