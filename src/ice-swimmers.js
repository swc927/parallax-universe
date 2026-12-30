import * as T from 'three';

const { PI, sin, cos, pow, abs } = Math;
const tau = PI * 2;
const kinds = ['veilray', 'glassfin', 'crown'];
const sides = [-1, 1];
const aqua = 0x48f7f1,
  pearl = 0xc2fffa,
  lilac = 0xc67aff,
  indigo = 0x293184,
  plum = 0x692c88,
  ink = 0x070d2c;
const mixColor = (a, b, k) => new T.Color(a).lerp(new T.Color(b), k);
const models = new Map();

// Loft one seamless body and its appendages in nose-forward coordinates.
// Bones, eyes, filaments and skin share one deformation field. Luminous
// organs also emit a translucent halo that follows the same points.
function model(kind) {
  const batch = () => ({ xyz: [], colors: [], organs: [], triangles: [], sizes: [] });
  const shell = batch(),
    web = batch(),
    light = batch();
  const paint = new T.Color();
  function vertex(b, p, c, glow, texture) {
    b.xyz.push(...p);
    paint.set(c);
    b.colors.push(paint.r, paint.g, paint.b);
    b.organs.push(glow, texture);
  }
  function skin(b, n, m, fn, color, glow = 0, texture = 0, closed = false) {
    const start = b.xyz.length / 3,
      width = closed ? n : n + 1;
    for (let j = 0; j <= m; j++)
      for (let i = 0; i < width; i++) {
        const u = i / n,
          v = j / m;
        vertex(b, fn(u, v), typeof color === 'function' ? color(u, v) : color, glow, texture);
        if (j === m || i === n) continue;
        const a = start + i + j * width,
          k = start + ((i + 1) % width) + j * width;
        b.triangles.push(a, k, a + width, a + width, k, k + width);
      }
  }
  function oval([x, y, z], [w, h, d], c, g = 0, n = 10) {
    skin(
      shell,
      n,
      Math.max(5, n >> 1),
      (u, v) => {
        const a = u * tau,
          b = (v - 0.5) * PI;
        return [x + w * cos(a) * cos(b), y + h * sin(a) * cos(b), z + d * sin(b)];
      },
      c,
      g,
      0,
      true,
    );
  }
  function lamp(p, r, c, e = 1) {
    oval(p, [r, r, r], c, e * 1.7, 6);
    vertex(light, p, c, e, 0);
    light.sizes.push(r * 15);
  }
  function strand(at, width, color, emission = 0, taper = 0.22, n = 14) {
    let normal = new T.Vector3(0, 1, 0);
    const spine = Array.from({ length: n + 1 }, (_, i) => new T.Vector3(...at(i / n)));
    // Parallel transport a cross-section along each filament.
    const path = spine.map((p, i) => {
      const t = spine[Math.min(n, i + 1)]
        .clone()
        .sub(spine[Math.max(0, i - 1)])
        .normalize();
      if (abs(normal.dot(t)) > 0.995) normal.set(1, 0, 0);
      const side = normal.clone().cross(t).normalize();
      normal = t.clone().cross(side).normalize();
      return { p, side, normal };
    });
    skin(
      shell,
      5,
      n,
      (u, v) => {
        const { p, normal, side } = path[Math.round(v * n)];
        const r = width * (1 - v + taper * v);
        return p
          .clone()
          .addScaledVector(side, r * cos(u * tau))
          .addScaledVector(normal, r * sin(u * tau))
          .toArray();
      },
      color,
      emission,
      0,
      true,
    );
  }
  function eye(s, x, y, z, r, color) {
    oval([s * x, y, z], [r * 0.65, r, r * 1.15], ink, 0, 18);
    oval([s * (x + 0.2 * r), y, z + r * 0.11], [r * 0.56, r * 0.82, r * 0.87], color, 0.92, 18);
    oval([s * (x + 0.39 * r), y, z + r * 0.16], [r * 0.43, r * 0.63, r * 0.34], 0x05031b, 0, 16);
    oval(
      [s * (x + 0.78 * r), y + r * 0.23, z + r * 0.18],
      [r * 0.13, r * 0.13, r * 0.16],
      pearl,
      2.2,
    );
  }
  // Stations specify longitude, lateral and vertical radius, centre height.
  function body(rows, dorsal, belly) {
    const curve = new T.CatmullRomCurve3(
      rows.map(([, x, y, h]) => new T.Vector3(x, y, h)),
      false,
      'catmullrom',
      0.37,
    );
    const at = (a, t) => {
      const f = t * (rows.length - 1),
        i = Math.min(rows.length - 2, Math.floor(f));
      const { x, y, z } = curve.getPoint(t);
      return [
        Math.max(0, x) * cos(a),
        Math.max(0, y) * sin(a) + z,
        T.MathUtils.lerp(rows[i][0], rows[i + 1][0], f - i),
      ];
    };
    skin(
      shell,
      36,
      64,
      (u, v) => at(u * tau, v),
      (u, v) => {
        const y = sin(u * tau);
        const c = mixColor(dorsal, belly, 1 - T.MathUtils.smoothstep(y, -0.67, 0.17));
        return c.lerp(new T.Color(aqua), 0.28 * pow(0.5 + 0.5 * cos(33 * v + 3.4 * y), 6));
      },
      0,
      1,
      true,
    );
    for (const s of sides) {
      const side = (a, t) => {
        const p = at(a, t);
        p[0] *= s * 1.016;
        return p;
      };
      for (let i = 0; i < 12; i++) {
        const t = 0.18 + 0.047 * i;
        lamp(
          side(0.11 + 0.12 * sin(20 * t), t),
          0.0038 + 0.0022 * sin(PI * t),
          i % 3 ? pearl : aqua,
          0.8,
        );
      }
      for (let i = 0; i < 5; i++) {
        const mid = 0.57 - 0.023 * i;
        strand((t) => side(0.91 - t * 1.18, mid + t * 0.034), 0.0033, ink, 0, 0.3, 9);
        strand((t) => side(0.91 - t * 1.18, mid + t * 0.034 + 0.009), 0.0017, lilac, 0.58, 0.34, 9);
      }
    }
    return at;
  }
  function membrane(at, base, tip, n, spokes, energy = 0.56) {
    skin(
      web,
      n,
      13,
      at,
      (u, v) =>
        mixColor(base, tip, v * v).lerp(
          new T.Color(aqua),
          0.25 * pow(0.5 + 0.5 * cos(u * spokes * tau), 5),
        ),
      0.21,
      0.65,
    );
    for (let i = 0; i <= spokes; i++) {
      const u = i / spokes;
      strand((v) => at(u, v), 0.0022, i % 3 ? base : pearl, i % 3 ? 0.19 : 0.36, 0.35, 7);
    }
    strand((u) => at(u, 1), 0.0034, tip, energy, 0.66, n);
  }
  if (kind === 'veilray') {
    body(
      [
        [-0.25, 0.008, 0.009, -0.014],
        [-0.13, 0.055, 0.027, 0],
        [0.03, 0.095, 0.051, 0.004],
        [0.16, 0.128, 0.071, 0.01],
        [0.25, 0.136, 0.073, 0.009],
        [0.315, 0.124, 0.058, 0.007],
        [0.364, 0.101, 0.043, 0.01],
        [0.397, 0.065, 0.023, 0.008],
        [0.409, 0, 0, 0.009],
      ],
      0x214590,
      0x9bdce4,
    );
    for (const s of sides) {
      // A rigid leading edge and scalloped trailing membrane taper
      // together into a blade that curls above the back at rest.
      const wing = (u, v) => {
        const x = 0.046 + 0.588 * u;
        const z =
          0.303 -
          0.42 * u ** 1.48 -
          0.484 * (1 - u ** 1.12) ** 0.72 * (v + 0.036 * sin(tau * 6 * u) * v ** 5);
        const y =
          (0.024 - 0.068 * v + 0.023 * cos(PI * 3 * u) * v * v) *
            (0.34 + 0.66 * T.MathUtils.smoothstep(u, 0, 0.13)) +
          0.092 * u ** 3 +
          0.047 * sin(PI * u) * sin(PI * v);
        return [s * x, y, z];
      };
      skin(
        shell,
        54,
        24,
        wing,
        (u, v) =>
          mixColor(indigo, 0x35c2cd, 0.26 + 0.64 * sin(PI * v)).lerp(
            new T.Color(lilac),
            0.5 * u * u,
          ),
        0,
        1,
      );
      strand((u) => wing(u, 0), 0.017, 0x225482, 0.04, 0.16, 41);
      for (let i = 1; i < 12; i++) {
        const u = i / 12;
        strand((v) => wing(u - 0.03 * sin(PI * v), v), 0.0035, ink, 0, 0.54, 16);
        lamp(wing(u, 0.18 + 0.043 * sin(20 * u)), 0.009, aqua, 0.78);
        lamp(wing(u, 0.82), 0.005, lilac, 0.92);
      }
      strand((u) => wing(u, 0.985), 0.005, lilac, 0.84, 0.73, 42);
      strand((u) => wing(u, 0.07), 0.004, aqua, 0.92, 0.6, 42);
      for (let j = 0; j < 4; j++) {
        const frond = (t) => {
          const p = wing(0.19 + 0.167 * j, 1);
          return [
            p[0] + s * (0.023 * sin(4 * t) + 0.042 * t),
            p[1] - 0.11 * t + 0.043 * sin(5 * t),
            p[2] - (0.26 - 0.036 * j) * t,
          ];
        };
        strand(frond, 0.0046, 0x9672ef, 0.6, 0.18);
        lamp(frond(1), 0.006, lilac, 0.78);
      }
      eye(s, 0.115, 0.034, 0.31, 0.028, 0xedb85b);
      eye(s, 0.124, 0.032, 0.258, 0.014, aqua);
      const horn = (t) => [
        s * (0.079 + 0.059 * t - 0.038 * sin(4 * t)),
        0.009 + 0.064 * t * t - 0.021 * sin(5 * t),
        0.351 + 0.146 * t,
      ];
      strand(horn, 0.021, 0x5bdcde, 0.24, 0.15);
      lamp(horn(1), 0.009, pearl);
      const tail = (t) => [
        s * (0.027 + 0.022 * sin(5 * t) + 0.009 * t),
        -0.005 + 0.026 * sin(4 * t),
        -0.122 - 0.377 * t,
      ];
      strand(tail, 0.011, 0x456dbc, 0.19, 0.22, 21);
      for (let j = 1; j <= 6; j++) lamp(tail(j / 6), 0.006, j === 6 ? pearl : aqua, 0.82);
    }
    strand(
      (t) => [0.077 * (2 * t - 1), -0.012 + 0.005 * cos(t * tau), 0.377 + 0.025 * sin(PI * t)],
      0.004,
      ink,
      0,
      0.83,
      15,
    );
  } else if (kind === 'glassfin') {
    body(
      [
        [-0.316, 0.009, 0.022, 0.01],
        [-0.21, 0.026, 0.052, 0.01],
        [-0.05, 0.046, 0.08, 0],
        [0.16, 0.066, 0.085, 0.014],
        [0.27, 0.068, 0.083, 0.008],
        [0.372, 0.057, 0.054, 0.002],
        [0.427, 0.034, 0.031, -0.002],
        [0.458, 0, 0, 0.006],
      ],
      0x055882,
      0xa5e5ff,
    );
    strand(
      (t) => [0.025 * (2 * t - 1), -0.009 - 0.005 * cos(t * tau), 0.433 + 0.018 * sin(PI * t)],
      0.003,
      ink,
      0,
      0.83,
      12,
    );
    for (const s of sides) {
      eye(s, 0.058, 0.025, 0.326, 0.031, 0xf3d375);
      const sail = (u, v) => {
        const r = sin(PI * u);
        return [
          0.023 * v * sin(12 * u),
          s *
            (0.031 +
              0.028 * r +
              v * r ** 0.54 * (0.092 + 0.049 * sin(14 * u + 0.7) + 0.016 * cos(56 * u))) +
            0.006,
          0.292 - 0.574 * u - v * (0.169 - 0.06 * u),
        ];
      };
      membrane(sail, indigo, s > 0 ? 0xff83cf : 0x88efff, 42, 22);
      for (let i = 2; i <= 18; i += 2) lamp(sail(i / 20, 0.93), 0.006, i % 4 ? aqua : pearl, 0.83);
      const fluke = (u, v) => [
        0.022 * sin(PI * v) * s,
        0.015 + s * (u * (0.035 + 0.127 * v) + 0.023 * v),
        -0.237 - 0.093 * u - 0.167 * v * (0.74 + 0.26 * u),
      ];
      membrane(fluke, 0x549bd4, lilac, 24, 9);
      const fin = (u, v) => [
        s * (0.042 + v * (0.158 - 0.089 * u)),
        -0.009 - 0.024 * u + 0.035 * v * sin(PI * u) - 0.043 * v,
        0.244 - 0.135 * u - 0.202 * v,
      ];
      membrane(fin, indigo, aqua, 14, 7);
      for (let j = 0; j < 3; j++) {
        const whisk = (t) => [
          s * (0.025 + (0.065 + 0.03 * j) * sin(PI * t * 0.76)),
          -0.019 - (0.16 - 0.038 * j) * t + 0.024 * sin(5 * t),
          0.401 + 0.09 * sin(3.3 * t) - 0.123 * t,
        ];
        strand(whisk, 0.003, 0xffb4bd, 0.51);
        lamp(whisk(1), 0.007, lilac);
      }
    }
  } else {
    body(
      [
        [-0.345, 0.001, 0.002, 0],
        [-0.21, 0.049, 0.05, 0.009],
        [-0.09, 0.105, 0.097, 0.012],
        [0.071, 0.141, 0.146, 0.014],
        [0.201, 0.139, 0.147, 0.013],
        [0.323, 0.106, 0.101, 0.007],
        [0.421, 0.061, 0.044, 0.014],
        [0.487, 0, 0, 0.025],
      ],
      0x622270,
      0xfa96a6,
    );
    strand(
      (t) => [0.042 * (2 * t - 1), -0.014 - 0.011 * cos(t * tau), 0.409 + 0.046 * sin(PI * t)],
      0.0048,
      ink,
      0,
      0.83,
      15,
    );
    for (const s of sides) {
      eye(s, 0.107, 0.035, 0.307, 0.039, aqua);
      eye(s, 0.115, -0.026, 0.288, 0.021, 0xffbd78);
      const proboscis = (t) => [
        s * (0.029 + 0.037 * t),
        0.01 - 0.098 * t + 0.02 * sin(t * PI),
        0.382 + 0.117 * t,
      ];
      strand(proboscis, 0.014, plum, 0.16, 0.3);
      lamp(proboscis(1), 0.006, pearl, 0.75);
    }
    // Radial frills split into independent petals and a second collar.
    for (let i = 0; i < 14; i++) {
      const a = (i * tau) / 14;
      const petal = (u, v) => {
        const angle = a + 0.29 * (2 * u - 1) * (0.61 + 0.49 * sin(PI * v)) + 0.24 * v * v;
        const r = 0.114 + v * (0.205 + 0.072 * sin(PI * u) + 0.033 * cos(6 * a));
        return [
          cos(angle) * r,
          sin(angle) * r + 0.013,
          0.201 -
            0.239 * v * v +
            0.071 * sin(PI * v) +
            0.051 * v * sin(5 * a) +
            0.016 * sin(u * tau) * v,
        ];
      };
      membrane(petal, i % 2 ? plum : indigo, i % 2 ? 0xffae5a : lilac, 10, 4, 0.73);
      strand((v) => petal(0.5, v), 0.006, 0xffc89c, 0.51, 0.56, 11);
      lamp(petal(0.5, 1), 0.01, i % 2 ? 0xff8b5d : pearl, 1.16);
      if (i % 2 === 0) {
        const leg = (t) => {
          const r = 0.054 + 0.111 * t + 0.036 * sin(t * tau);
          return [r * cos(a - 0.66 * t), r * sin(a - 0.66 * t), -0.092 - 0.401 * t];
        };
        strand(leg, 0.016, 0x8750cd, 0.27, 0.16, 17);
        for (let j = 4; j <= 7; j++) lamp(leg(j / 7), 0.006, aqua, 0.74);
      }
    }
  }
  return [shell, web, light].map((b, i) => {
    if (!b.xyz.length) return null;
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(b.xyz, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(b.colors, 3));
    g.setAttribute('organ', new T.Float32BufferAttribute(b.organs, 2));
    if (i === 2) g.setAttribute('diameter', new T.Float32BufferAttribute(b.sizes, 1));
    else {
      g.setIndex(b.triangles);
      g.computeVertexNormals();
    }
    g.computeBoundingSphere();
    g.boundingSphere.radius += 0.21;
    return g;
  });
}

// Wavelength and direction differ between the broad ray stroke, the
// running wave of a ribbon fish and the alternating radial gills.
const bend = `
 uniform vec4 pulse;
 uniform vec2 mood;
 attribute vec2 organ;
 varying float lamp;
 vec3 stroke(vec3 p){
   float phase=pulse.x+6.*p.z;
   float tail=smoothstep(-.16,.5,-p.z);
   float effort=.83+.18*pulse.y+.25*pulse.z;
   #if FORM == 0
    float d=max(0.,abs(p.x)-.115);
    float f=(1.-exp(-5.2*d));
    float a=.63*effort*sin(pulse.x+3.2*p.z-2.7*d)*f;
    p.y+=sin(a)*d+.067*tail*sin(phase);
    p.x-=sign(p.x)*d*(1.-cos(a));
    p.x+=tail*.069*sin(phase+.7);
   #elif FORM == 1
    p.x+=.134*effort*tail*sin(pulse.x+8.8*p.z)+.02*sin(phase);
    p.y+=.019*tail*sin(phase);
    p.x+=max(0.,abs(p.y)-.055)*.34*cos(2.*pulse.x+16.*p.z);
   #else
    float r=length(p.xy);
    float edge=smoothstep(.14,.32,r)*smoothstep(-.21,-.09,p.z);
    float angle=atan(p.x,p.y+.00001);
    float open=cos(1.45*pulse.x+5.*angle+.6*sin(phase));
    p.xy*=1.+edge*(.072*open+.085*pulse.w)+.15*tail*sin(phase);
    p.z+=edge*.071*open;
    p.xy+=tail*.049*vec2(sin(phase+angle*2.),cos(phase+angle*2.));
   #endif
   p.x-=.112*tail*mood.x;
   return p;
 }
 float emit(vec3 p){
   float band=.5+.5*sin(2.5*pulse.x+18.*p.z+6.*abs(p.x));
   return organ.x*(.48+.47*band+(.45+band*band)*(1.38*pulse.w+1.6*mood.y+.85*pulse.z));
 }
`;
function finish(type, uniforms, film) {
  const m = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: film ? 0.29 : 0.38,
    metalness: 0.19,
    transparent: film,
    depthWrite: !film,
    opacity: film ? 0.72 : 1,
    forceSinglePass: true,
  });
  m.customProgramCacheKey = () => 'ice-swimmer-' + type + '-' + Number(film);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader =
      '#define FORM ' +
      type +
      '\n' +
      bend +
      '\nvarying vec3 skin; varying float scales;\n' +
      s.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
     vec3 n=normalize(normal);
     vec3 a=normalize(cross(n, abs(n.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.)));
     vec3 b=cross(n,a);
     vec3 anchor=stroke(position);
     vec3 objectNormal=normalize(cross(stroke(position+.001*a)-anchor,stroke(position+.001*b)-anchor));
   `,
        )
        .replace(
          '#include <begin_vertex>',
          `
     vec3 transformed=anchor;
     lamp=emit(position); scales=organ.y; skin=position;
   `,
        );
    s.fragmentShader =
      'uniform vec4 pulse;uniform float stripe; varying vec3 skin; varying float lamp,scales;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
     float edge=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),2.);
     float arc=(142.+44.*stripe)*skin.z+7.*sin(skin.y*17.+abs(skin.x)*15.+stripe*2.)+13.*abs(skin.x);
     float bars=pow(.5+.5*cos(arc),7.);
     vec2 tiled=vec2(skin.z,skin.x+skin.y)*vec2(112.,86.);
     tiled.x+=.5*mod(floor(tiled.y),2.);
     float bead=pow(max(0.,1.-length(fract(tiled)-.5)*2.),3.);
     float nearMask=1.-smoothstep(.002,.014,length(fwidth(skin)));
     float grain=dot(sin(318.*skin),cos(286.*skin.zxy));
     float detail=1.+scales*(nearMask*(.12*grain+.48*bead)-bars*.29);
     outgoingLight*=detail*mix(vec3(1.),vec3(1.08+.46*stripe,1.12-.29*stripe,1.08),scales);
     vec3 base=diffuseColor.rgb;
     vec3 sheen=mix(vec3(.038,.28,.52),vec3(.61,.12,.62),.5+.5*sin(arc*.24+edge*4.));
     outgoingLight+=base*(.16+.37*edge)*detail+sheen*scales*(.05+.34*edge+.09*bars);
     outgoingLight+=mix(base,vec3(.65,1.,.98),.42*pulse.w)*lamp;
     diffuseColor.a=mix(diffuseColor.a,.97,edge);
     #include <opaque_fragment>
   `,
      );
  };
  return m;
}
function halos(type, uniforms) {
  return new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexColors: true,
    vertexShader:
      '#define FORM ' +
      type +
      '\n' +
      bend +
      `
    attribute float diameter;
    varying vec3 hue;
    varying float zEye;
    void main(){
      float scale=length(modelMatrix[0].xyz);
      vec4 p=modelViewMatrix*vec4(stroke(position),1.);
      p.z+=diameter*scale*.081;
      zEye=-p.z;
      hue=color;
      lamp=emit(position);
      gl_Position=projectionMatrix*p;
      gl_PointSize=clamp(477.*diameter*scale*projectionMatrix[1][1]/max(.1,zEye),2.,135.);
    }`,
    fragmentShader: `
    varying vec3 hue;
    varying float lamp,zEye;
    void main(){
      float r=length(gl_PointCoord-.5)*2.;
      float halo=pow(max(0.,1.-r),3.)+.78*exp(-127.*r*r);
      gl_FragColor=vec4(pow(hue,vec3(.61)),halo*min(lamp*.83,1.98)*exp(-.00124*zEye*zEye));
    }`,
  });
}
export function iceSwimmer(kind, seed = 0, length) {
  const type = kinds.indexOf(kind);
  if (type < 0) throw new RangeError('Unknown ice swimmer');
  length ??= [4.7, 2.5, 3.2][type];
  if (!models.has(kind)) models.set(kind, { users: 0, parts: model(kind) });
  const entry = models.get(kind);
  entry.users++;
  const root = new T.Group();
  root.scale.setScalar(length);
  root.name = kind;
  const variation = (seed * 0.61803399) % 1;
  let phase = tau * variation,
    closed = false;
  const uniforms = {
    stripe: { value: variation },
    pulse: { value: new T.Vector4(phase, 0, 0, 0) },
    mood: { value: new T.Vector2(0, 0) },
  };
  entry.parts.forEach((g, i) => {
    if (!g) return;
    const mesh =
      i === 2
        ? new T.Points(g, halos(type, uniforms))
        : new T.Mesh(g, finish(type, uniforms, i === 1));
    if (i === 2) mesh.raycast = () => {};
    mesh.name = kind + [' mantle', ' veil', ' lanterns'][i];
    root.add(mesh);
  });
  return {
    root,
    length,
    animate(dt, t, { speed = 0, turn = 0, alert = 0, exposure = 0, social = 0 } = {}) {
      const stroke = Math.min(1, speed * 0.35);
      phase +=
        dt *
        ([1.87, 3.25, 1.44][type] * (0.88 + 0.25 * variation) +
          1.62 * stroke +
          1.75 * alert +
          0.44 * social);
      uniforms.pulse.value.set(phase, stroke, alert, social);
      uniforms.mood.value.set(turn, exposure);
      for (const o of root.children) o.rotation.z = 0.034 * sin(0.77 * phase) + turn * 0.09;
    },
    dispose() {
      if (closed) return;
      closed = true;
      root.removeFromParent();
      for (const o of root.children) o.material.dispose();
      root.clear();
      if (!--entry.users) {
        for (const g of entry.parts) g?.dispose();
        models.delete(kind);
      }
    },
  };
}
