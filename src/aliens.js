import * as T from 'three';

const { cos, sin, atan2, hypot, PI, max, min, abs } = Math;
const TAU = PI * 2;
const V = (...p) => new T.Vector3(...p);
const sides = [-1, 1];

// Fictional field guide. Each body has its own silhouette, palette, gait,
// normal height above the ground (zero for walkers), and sensory markings.
const species = {
  moon: ['Pearlback mite', 'mite', 0x426285, 0xb9d5ed, 0x192d53, 0x69fbea, 0, 0.72, 1.42],
  mercury: ['Solar thorn', 'scale', 0x743e29, 0xedbc6e, 0x371932, 0xffbe4b, 0, 0.74, 1.61],
  venus: ['Veil bloom', 'flower', 0x8d275e, 0xff996d, 0x491340, 0xffef73, 2.46, 0, 1.46],
  mars: ['Dune strider', 'stilt', 0x476974, 0x7be5c0, 0x263349, 0xffbb54, 0, 1.61, 1.97],
  jupiter: ['Tempest ray', 'ray', 0x79374e, 0xfbc590, 0x321e45, 0xff9546, 2.92, 0, 2.34],
  saturn: ['Halo nautilus', 'halo', 0x993b28, 0xffb96d, 0x632744, 0x8beeff, 2.83, 0, 1.68],
  uranus: ['Prism moth', 'moth', 0x45438a, 0x8be8da, 0x242c63, 0xa2eefd, 2.44, 0, 1.75],
  neptune: ['Jetstream serpent', 'eel', 0x245488, 0x559cf9, 0x201641, 0x4df8f0, 2.64, 0, 1.68],
  proximab: ['Cinder prowler', 'ember', 0x462236, 0xa45047, 0x1a1524, 0xff7137, 0, 1, 1.78],
  trappiste: ['Frost crown', 'stag', 0x7093c9, 0xd9eef9, 0x344469, 0x72f6fb, 0, 1.27, 2.05],
};

// The pattern and luminous organs share a material. Positions are local to
// each joint, so skin details hold still as the animal walks or flies.
function skin(kind, glow) {
  const coat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: kind === 'stag' ? 0.78 : 0.44,
    metalness: kind === 'scale' ? 0.41 : 0.09,
    side: T.DoubleSide,
  });
  const light = { value: new T.Color(glow) };
  const breath = { value: 1 };
  coat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { bioColor: light, bioPulse: breath });
    s.vertexShader =
      'attribute float bio;varying float luminous;varying vec3 organ;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n luminous=bio;organ=position;',
      );
    s.fragmentShader =
      'varying float luminous;varying vec3 organ;uniform vec3 bioColor;uniform float bioPulse;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec3 v=organ*31.;
      v+=1.91*sin(v.zxy*.28+sin(v.yzx*.17));
      float mottle=sin(v.y*.3+v.x*.69+sin(v.z*.4))*cos(v.x*.44-v.z*.38+v.y*.55);
      float veins=sin(1.37*v.z+v.y*.39+sin(v.x*.71)+1.4*cos(v.y*.92));
      float grain=sin(v.x*2.9+v.z)*cos(v.y*3.7+sin(v.z*.61))+cos(v.y-v.x+v.z*4.);
      float fleck=.059*grain+.06*veins+.18*mottle;
      diffuseColor.rgb*=.94+fleck;
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+.32*fleck-.25*luminous,.12,.88);
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      float edge=1.-abs(dot(normal,normalize(vViewPosition)));
      outgoingLight+=bioColor*(luminous*bioPulse+(.016+.25*edge*edge*edge)*(.77+fleck));
      #include <opaque_fragment>`,
        );
  };
  return { coat, breath };
}

// Construct a small number of articulated parts. All the eyes, horns,
// scales, ribs and membranes on each part are merged into one draw.
function sculpt(coat) {
  const root = new T.Group(),
    actions = [],
    sections = [];
  const color = new T.Color();
  function joint(parent, x = 0, y = 0, z = 0, animate) {
    const mesh = new T.Mesh(new T.BufferGeometry(), coat);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.set(x, y, z);
    parent.add(mesh);
    const p = [],
      c = [],
      e = [],
      index = [];
    const id = sections.length;
    if (animate) actions.push([id, animate]);
    const point = (x, y, z, shade, lit = 0) => {
      p.push(x, y, z);
      color.set(shade);
      c.push(color.r, color.g, color.b);
      e.push(lit);
    };
    function rows(m, n, fn, loop = true) {
      const start = p.length / 3;
      for (let j = 0; j <= m; j++)
        for (let i = 0; i < n; i++) {
          fn(j / m, i / (loop ? n : n - 1), j, i);
          if (j === 0 || (!loop && i === n - 1)) continue;
          const a = start + (j - 1) * n + i,
            b = start + (j - 1) * n + ((i + 1) % n);
          index.push(a, b, a + n, b, b + n, a + n);
        }
    }
    function egg(x, y, z, w, h, d, shade, lit = 0, angle = 0, n = 14) {
      const sn = sin(angle),
        cs = cos(angle);
      rows(Math.floor(n * 0.6), n, (v, u) => {
        const a = TAU * u,
          b = (0.5 - v) * PI,
          r = cos(b),
          dx = w * r * cos(a),
          dy = h * sin(b);
        point(x + cs * dx - sn * dy, y + dx * sn + dy * cs, z + d * r * sin(a), shade, lit);
      });
    }
    function tube(path, shade, lit = 0, n = 8) {
      const last = path.length - 1;
      const tangent = V(),
        u = V(),
        v = V(),
        prev = V();
      rows(last, n, (_, f, j, i) => {
        const [x, y, z, r] = path[j];
        if (i === 0) {
          tangent
            .fromArray(path[min(j + 1, last)])
            .sub(prev.fromArray(path[max(0, j - 1)]))
            .normalize();
          if (j === 0) u.set(1, 0, 0);
          if (abs(tangent.dot(u)) > 0.97) u.set(0, 1, 0);
          v.crossVectors(tangent, u).normalize();
          u.crossVectors(v, tangent).normalize();
        }
        const a = f * TAU,
          A = r * cos(a),
          B = r * sin(a);
        point(x + A * u.x + B * v.x, y + A * u.y + B * v.y, z + A * u.z + B * v.z, shade, lit);
      });
    }
    const section = {
      egg,
      tube,
      rows,
      point,
      mesh,
      finish() {
        mesh.geometry.setAttribute('position', new T.Float32BufferAttribute(p, 3));
        mesh.geometry.setAttribute('color', new T.Float32BufferAttribute(c, 3));
        mesh.geometry.setAttribute('bio', new T.Float32BufferAttribute(e, 1));
        mesh.geometry.setIndex(index);
        mesh.geometry.computeVertexNormals();
        mesh.geometry.computeBoundingSphere();
        mesh.userData.part = id;
      },
    };
    sections.push(section);
    return section;
  }
  function complete() {
    for (const s of sections) s.finish();
    return () => {
      const animal = root.clone(),
        parts = [];
      animal.traverse((o) => {
        if (o.isMesh) parts[o.userData.part] = o;
      });
      return {
        animal,
        animate(ctx) {
          for (const [id, fn] of actions) fn(parts[id], ctx);
        },
      };
    };
  }
  return { root, joint, complete };
}

function anatomy(info, material) {
  const [, kind, base, pale, shadow, glow, air, height] = info;
  const { root, joint, complete } = sculpt(material);
  const mite = kind === 'mite',
    stilt = kind === 'stilt',
    scale = kind === 'scale',
    stag = kind === 'stag',
    ember = kind === 'ember';
  const body = joint(root, 0, height, 0, (o, { clock, pace, effort, stride }) => {
    o.position.y = height + 0.022 * sin(clock * 2) + stride * 0.047 * sin(pace * 2);
    o.rotation.x = air ? 0.051 * sin(clock * 2) : -0.08 * effort;
    o.rotation.z = air ? 0.087 * sin(clock * 1.1) : stride * 0.045 * cos(pace);
  });
  function eyes(b, x, y, z, r) {
    r *= 0.86;
    for (const s of sides) {
      b.egg(s * x, y, z, 1.29 * r, 1.06 * r, r, shadow);
      b.egg(s * x, y, z + r * 0.45, r, 0.78 * r, 0.79 * r, 0x0b1832);
      b.egg(s * (x + 0.32 * r), y, z + r * 0.72, 0.81 * r, 0.7 * r, 0.62 * r, glow, 0.62);
      b.egg(s * (x + 0.41 * r), y, z + r * 0.94, 0.41 * r, 0.58 * r, 0.51 * r, 0x040613);
      b.egg(
        s * (x + 0.41 * r) - 0.18 * r,
        y + 0.32 * r,
        z + 1.35 * r,
        0.14 * r,
        0.14 * r,
        0.12 * r,
        0xfcfffe,
        0.48,
        0,
        8,
      );
      b.egg(s * x, y + 0.82 * r, z, 1.5 * r, 0.42 * r, 0.84 * r, base, 0, s * 0.22);
    }
  }
  function spire(b, x, y, z, s, m = 1) {
    b.tube(
      [
        [x, y, z, 0.11 * m],
        [x + 0.19 * s * m, y + 0.17 * m, z - 0.23 * m, 0.081 * m],
        [x + 0.29 * s * m, y + 0.39 * m, z - 0.35 * m, 0.048 * m],
        [x + 0.31 * s * m, y + 0.59 * m, z - 0.3 * m, 0.002],
      ],
      pale,
      0.08,
    );
  }
  if (!air) {
    const width = mite ? 0.77 : scale ? 0.63 : stilt ? 0.37 : 0.49;
    const rise = mite ? 0.42 : scale ? 0.53 : stilt ? 0.43 : 0.51;
    const hip = mite ? 0.42 : scale ? 0.51 : stilt ? 0.47 : 0.57;
    body.egg(0, 0, 0, width, rise, 1.03, base, 0, 0, 24);
    body.egg(0, -0.16, 0.07, width * 0.84, rise * 0.74, 0.93, shadow);
    const head = joint(
      body.mesh,
      0,
      stag ? 0.84 : stilt ? 0.55 : ember ? 0.13 : 0.01,
      stag || stilt ? 1.13 : 0.97,
      (o, { clock, effort }) => {
        o.rotation.y = 0.24 * sin(clock * 0.72) * (1 - effort);
        o.rotation.x = 0.13 * sin(clock * 1.24) - 0.19 * effort;
      },
    );
    if (stag || stilt) {
      body.tube(
        [
          [0, 0.01, 0.37, 0.34],
          [0, 0.19, 0.69, 0.3],
          [0, 0.32, 0.81, 0.23],
          [0, stag ? 0.76 : 0.46, 1.03, 0.19],
          [0, stag ? 0.82 : 0.53, 1.14, 0.1],
        ],
        pale,
        0.014,
        13,
      );
    }
    const fw = mite ? 0.45 : stilt ? 0.34 : 0.37;
    head.egg(0, 0, 0.02, fw, 0.29, 0.36, pale);
    head.egg(0, -0.13, 0.23, 0.23, 0.14, 0.28, base);
    eyes(head, fw * 0.64, 0.024, 0.274, mite ? 0.127 : 0.103);
    if (mite) eyes(head, fw * 0.85, 0.103, 0.149, 0.066);
    if (ember) {
      head.egg(0, -0.095, 0.34, 0.203, 0.122, 0.288, base);
      head.egg(0, -0.078, 0.572, 0.148, 0.078, 0.078, shadow);
      head.egg(0, -0.209, 0.321, 0.166, 0.076, 0.213, shadow);
    }
    for (const s of sides) {
      if (stilt || stag || ember) {
        head.tube(
          [
            [0.24 * s, 0.04, -0.061, 0.079],
            [0.44 * s, 0.13, -0.23, 0.081],
            [0.57 * s, 0.23, -0.38, 0.001],
          ],
          base,
        );
        head.tube(
          [
            [0.18 * s, -0.11, 0.16, 0.066],
            [0.35 * s, 0.032, -0.085, 0.025],
            [0.54 * s, 0.21, -0.36, 0.001],
          ],
          glow,
          0.31,
        );
      }
      head.tube(
        [
          [0.14 * s, -0.093, 0.32, 0.065],
          [0.16 * s, -0.21, 0.46, 0.043],
          [0.1 * s, -0.31, 0.44, 0.001],
        ],
        shadow,
      );
      if (stag) {
        head.tube(
          [
            [0.16 * s, 0.16, -0.03, 0.086],
            [0.47 * s, 0.29, -0.17, 0.083],
            [0.78 * s, 0.57, -0.23, 0.058],
            [0.98 * s, 0.9, -0.2, 0.001],
          ],
          pale,
          0.12,
        );
        for (let j = 0; j < 3; j++) {
          const k = j * 0.145;
          head.tube(
            [
              [s * (0.41 + k), 0.29 + k, -0.17, 0.054],
              [s * (0.39 + k), 0.65 + k, -0.12, 0.036],
              [s * (0.45 + k), 1.03 - k * 0.58, -0.18, 0.001],
            ],
            glow,
            0.52,
          );
        }
      } else if (mite || stilt) {
        const t = joint(head.mesh, 0.23 * s, 0.1, 0, (o, ctx) => {
          o.rotation.x = sin(ctx.clock * 3 + s) * 0.2;
        });
        t.tube(
          [
            [0, 0, 0, 0.049],
            [0.14 * s, 0.25, 0.02, 0.036],
            [0.32 * s, 0.43, -0.11, 0.026],
            [0.51 * s, 0.57, -0.17, 0.013],
          ],
          base,
        );
        t.egg(0.51 * s, 0.57, -0.17, 0.064, 0.086, 0.06, glow, 0.91);
      } else spire(head, 0.21 * s, 0.13, -0.11, s, ember ? 1.4 : 0.75);
      for (let j = 0; j < 6; j++) {
        const f = j / 5,
          z = 0.66 - f * 1.38;
        body.egg(s * width * sqrtRounded(z), -0.02, z, 0.066, 0.037, 0.069, glow, 0.9, 0, 8);
      }
    }
    if (mite || scale) {
      for (let j = -3; j <= 3; j++) {
        const z = 0.239 * j,
          r = sqrtRounded(z);
        body.egg(0, 0.24 * r, z, width * r * 1.06, r * (scale ? 0.45 : 0.29), 0.264, pale);
        body.egg(0, 0.22 * r, z + 0.085, width * r * 1.09, 0.246 * r, 0.157, base);
        for (const s of sides) {
          if (scale) spire(body, 0.42 * s * r, 0.42 * r, z, s, 0.51 + 0.49 * r);
          else body.egg(0.49 * s * r, 0.43 * r, z, 0.094, 0.032, 0.065, glow, 0.66, 0.28 * -s, 10);
        }
      }
    } else if (stilt || ember) {
      for (let j = 0; j < 9; j++) {
        const z = 0.65 - j * 0.154;
        const size = (stilt ? 0.88 : 0.54) * sqrtRounded(z) * (0.76 + 0.24 * cos(j * 0.54));
        body.tube(
          [
            [0, 0.25, z, 0.142],
            [0, 0.51, z - 0.13, 0.093],
            [0, 0.45 + size, z - 0.35, 0.002],
          ],
          j % 2 ? base : pale,
          0.09,
        );
        body.tube(
          [
            [0, 0.35, z + 0.09, 0.023],
            [0, 0.49, z - 0.036, 0.021],
            [0, 0.43 + size, z - 0.33, 0.001],
          ],
          glow,
          0.67,
        );
      }
      for (const s of sides)
        for (let i = 0; i < 6; i++) {
          const z = 0.56 - 0.2 * i,
            x = width * sqrtRounded(z);
          body.tube(
            [
              [x * 0.58 * s, 0.34, z, 0.032],
              [x * s, 0.086, z - 0.083, 0.048],
              [x * s, -0.11, z - 0.17, 0.023],
              [x * 0.64 * s, -0.26, z - 0.33, 0.002],
            ],
            pale,
            ember ? 0.33 : 0.045,
          );
        }
    } else {
      for (let j = 0; j < 52; j++) {
        const f = j * 2.399,
          z = (j / 52 - 0.44) * 1.65,
          l = 0.5 * sqrtRounded(z),
          x = cos(f) * l,
          y = sin(f) * l;
        body.tube(
          [
            [x * 0.71, y * 0.81, z, 0.163],
            [x, y, z - 0.12, 0.11],
            [x * 1.23, y * 1.19 - 0.14, z - 0.37, 0.002],
          ],
          j % 2 ? pale : 0xabcbe5,
          0.014,
          6,
        );
      }
    }
    if (!mite) {
      let parent = body.mesh;
      for (let j = 0; j < 5; j++) {
        const l = stag ? 0.14 : 0.267,
          r = 0.179 - j * 0.028;
        const part = joint(parent, 0, 0, j ? -l : -0.72, (o, ctx) => {
          o.rotation.y = 0.22 * sin(ctx.clock * 1.85 - j * 0.57);
          // The low-slung Solar thorn needs less droop at each successive joint.
          o.rotation.x =
            (scale ? -0.046 : -0.12) + (scale ? 0.077 : 0.13) * sin(ctx.clock * 2.02 - j * 0.44);
        });
        part.tube(
          [
            [0, 0, 0.08, r],
            [0, 0, -l, r * 0.81],
          ],
          pale,
          0.04,
        );
        part.egg(
          0,
          0,
          -l,
          r * 0.84,
          r * 0.84,
          0.077,
          j === 4 ? glow : base,
          j === 4 ? 0.87 : 0,
          0,
          9,
        );
        parent = part.mesh;
      }
    }
    // Two-link inverse kinematics, solved per foot on the live height
    // field so the feet can follow a freshly excavated crater.
    const rows = mite || ember ? 3 : 2;
    for (const s of sides)
      for (let j = 0; j < rows; j++) {
        const layer = (j / (rows - 1)) * 2 - 1;
        const x = width * 0.71 * s,
          z = hip * layer;
        const spread = mite ? 0.93 : scale ? 0.32 : stilt ? 0.38 : 0.289;
        const len = hypot(spread, height) * 0.57;
        const phase = ((j % 2) + (s === 1 ? 0 : 1)) * PI;
        const widthLeg = mite ? 0.106 : stilt ? 0.095 : 0.14;
        let reach = 0;
        const upper = joint(root, x, height, z, (o, ctx) => {
          const { actor, pace, stride } = ctx;
          const a = pace + phase;
          const fz = z - 0.23 * stride * cos(a) + layer * 0.2;
          const fx = x + spread * s;
          const forward = fz - z;
          const yaw = actor.rotation.y,
            k = actor.scale.x;
          const px = actor.position.x + k * (cos(yaw) * fx + sin(yaw) * fz);
          const pz = actor.position.z + k * (cos(yaw) * fz - sin(yaw) * fx);
          const dy = (ctx.H(px, pz) - actor.position.y) / k;
          const drop = max(0.12, height - 0.066 - dy - 0.211 * stride * max(0, sin(a)));
          const distance = hypot(spread, drop);
          const ratio = hypot(distance, forward) / (2 * len);
          reach = Math.acos(min(1, ratio));
          o.scale.setScalar(max(1, ratio));
          const bend = layer > 0 ? 1 : -1;
          o.rotation.set(
            -atan2(forward, distance) - bend * reach,
            0,
            s * atan2(spread, drop),
            'ZXY',
          );
        });
        const lower = joint(upper.mesh, 0, -len, 0, (o) => {
          o.rotation.x = 2 * reach * (layer > 0 ? 1 : -1);
        });
        for (const [k, leg] of [upper, lower].entries()) {
          const thick = widthLeg * (k ? 0.75 : 1);
          leg.tube(
            [
              [0, 0, 0, thick * 0.83],
              [0, -len * 0.25, 0, thick * 1.3],
              [0, -len * 0.78, 0, thick * 0.81],
              [0, -len, 0, thick * 0.49],
            ],
            k ? shadow : base,
          );
          leg.egg(0, 0, 0, thick * 1.16, thick * 1.12, thick * 1.14, pale, 0, 0, 10);
          leg.egg(thick * 1.12 * s, 0, 0, 0.028, 0.049, 0.048, glow, 0.68, 0, 8);
        }
        lower.egg(0, -len, 0.034, 0.093, 0.07, 0.14, shadow, 0, 0, 10);
      }
  } else if (kind === 'flower' || kind === 'halo') {
    const halo = kind === 'halo';
    body.egg(0, 0.17, 0, 0.67, 0.58, 0.67, base, 0, 0, 22);
    body.egg(0, -0.195, 0, 0.42, 0.45, 0.42, shadow);
    eyes(body, 0.189, -0.33, 0.351, 0.104);
    for (let j = 0; j < 12; j++) {
      const a = (j * TAU) / 12;
      const petal = joint(body.mesh, 0, 0.02, 0, (o, ctx) => {
        o.rotation.set(halo ? 0.59 : 0.29 + 0.19 * sin(ctx.clock * 2 + j * 0.51), a, 0, 'YXZ');
      });
      if (!halo) {
        petal.rows(
          10,
          8,
          (t, f) => {
            const width = (f - 0.5) * sin(PI * t) ** 0.48;
            petal.point(
              0.72 * width,
              0.35 + 0.45 * sin(PI * t) - 0.58 * t ** 3 - 0.44 * width ** 2,
              0.08 + t * 1.22,
              f === 0 || f === 1 ? glow : j % 2 ? pale : base,
              abs(f - 0.5) > 0.46 ? 0.55 : 0.05,
            );
          },
          false,
        );
        petal.tube(
          [
            [0, 0.36, 0.04, 0.073],
            [0, 0.7, 0.48, 0.064],
            [0, 0.37, 0.96, 0.042],
            [0, -0.23, 1.3, 0.006],
          ],
          pale,
          0.2,
        );
      } else {
        petal.egg(0, 0.18, 0.54, 0.14, 0.61, 0.18, pale, 0, 0, 10);
        petal.egg(0, 0.74, 0.54, 0.074, 0.094, 0.076, glow, 0.53, 0, 8);
      }
      const l = 1.15 + 0.53 * sin(j * 2.4);
      petal.tube(
        [
          [0, -0.24, 0.223, 0.063],
          [0.063, -0.56, 0.33, 0.049],
          [-0.027, -l * 0.72 - 0.34, 0.43, 0.026],
          [0.066, -l - 0.38, 0.61, 0.003],
        ],
        j % 2 ? shadow : base,
        0.166,
      );
      petal.egg(0.066, -l - 0.38, 0.61, 0.04, 0.081, 0.044, glow, 0.94, 0, 8);
    }
    if (halo) {
      for (let i = 0; i < 2; i++) {
        const ring = joint(body.mesh, 0, 0.195, 0, (o, ctx) => {
          o.rotation.set(0.28 + 0.23 * i, ctx.clock * 0.44 * (i ? 1 : -1), 0.49 - 0.94 * i, 'YXZ');
        });
        const path = [];
        for (let j = 0; j <= 48; j++) {
          const a = (j * TAU) / 48,
            x = 1.46 * cos(a),
            z = 1.46 * sin(a);
          path.push([x, 0, z, 0.037]);
          if (j % 3 === 0) ring.egg(x, 0, z, 0.072, 0.072, 0.072, j % 2 ? pale : glow, 0.68, 0, 8);
        }
        ring.tube(path, pale, 0.2);
      }
    } else
      for (let j = 0; j < 10; j++) {
        const a = j * 2.4;
        body.egg(
          0.23 * sin(a),
          0.83 + 0.19 * cos(a * 5),
          0.23 * cos(a),
          0.128,
          0.35,
          0.138,
          pale,
          0.29,
          a * 0.12,
          11,
        );
      }
  } else {
    const ray = kind === 'ray',
      eel = kind === 'eel';
    body.egg(
      0,
      0,
      0.07,
      eel ? 0.41 : ray ? 0.72 : 0.26,
      ray ? 0.29 : 0.35,
      ray ? 1.22 : 0.79,
      base,
      0,
      0,
      22,
    );
    body.egg(0, -0.083, 0.59, ray ? 0.53 : 0.34, 0.296, ray ? 0.68 : 0.45, pale);
    eyes(body, ray ? 0.36 : 0.214, 0.008, ray ? 1.057 : 0.938, 0.106);
    for (const s of sides) {
      body.tube(
        [
          [0.18 * s, 0.075, 0.79, 0.067],
          [0.33 * s, 0.23, 0.88, 0.057],
          [0.56 * s, 0.46, 1.05, 0.026],
          [0.67 * s, 0.55, 1.22, 0.002],
        ],
        pale,
        0.49,
      );
      if (eel) spire(body, 0.22 * s, 0.13, 0.49, s);
      const span = eel ? 0.81 : ray ? 2.14 : 1.66;
      for (let k = 0; k < (kind === 'moth' ? 2 : 1); k++) {
        const wing = joint(body.mesh, s * (ray ? 0.42 : 0.16), 0, k ? -0.29 : 0.2, (o, ctx) => {
          const speed = kind === 'moth' ? 6.1 : 2.33;
          o.rotation.z =
            s *
            ((kind === 'moth' ? 0.54 : 0) +
              (k ? 0.42 : ray ? 0.34 : 0.61) *
                sin(ctx.clock * speed + ctx.effort * 0.56 - k * 0.44));
        });
        // Cambered membranes, with spars radiating from a shoulder socket.
        const pos = (t, f) => {
          const width = eel
            ? 0.56
            : ray
              ? 1.24 * (1 - t) ** 0.55 + 0.15
              : 0.03 + sqrtRounded(2 * t - 1) * 0.94;
          return [
            s * t * span * (k ? 0.67 : 1),
            0.216 * sin(PI * t) + 0.18 * f ** 2 + 0.081 * cos(f * 19) * sin(PI * t),
            (1 - f * 2) * width * 0.76 - t * (k ? 1.73 : ray ? 1.22 : 0.37) - 0.21 * t ** 4,
          ];
        };
        wing.rows(
          18,
          25,
          (t, f) => {
            const band = f < 0.068 || abs(t - 0.84) < 0.041;
            const edge = f > 0.91 || t > 0.94;
            wing.point(
              ...pos(t, f),
              band ? glow : edge ? shadow : sin(t * 18 + 9 * f) > 0.2 ? base : pale,
              band ? 0.66 : 0.022,
            );
          },
          false,
        );
        for (let i = 0; i < 6; i++) {
          const path = [];
          for (let j = 0; j < 8; j++) path.push([...pos(j / 7, i / 5), 0.037 * (1 - j / 8)]);
          wing.tube(path, i ? shadow : pale, 0.067, 5);
        }
      }
    }
    let parent = body.mesh;
    const count = eel ? 10 : 6;
    for (let j = 0; j < count; j++) {
      const u = j / count,
        l = eel ? 0.38 : 0.294,
        r = (eel ? 0.41 : 0.19) * (1 - u * 0.84);
      const segment = joint(parent, 0, 0, j ? -l : ray ? -0.8 : -0.57, (o, ctx) => {
        o.rotation.y = (eel ? 0.31 : 0.18) * sin(ctx.clock * 2.27 - j * 0.58);
        o.rotation.x = 0.149 * cos(ctx.clock * 2.33 - j * 0.56);
      });
      segment.egg(0, 0, -l * 0.43, r, r * 0.89, l * 1.08, j % 2 ? base : pale);
      for (const s of sides) {
        segment.egg(r * 0.88 * s, 0.03, -l * 0.43, r * 0.19, r * 0.25, 0.105, glow, 0.84, 0, 8);
        if (eel)
          segment.tube(
            [
              [s * r * 0.53, 0.067, 0, r * 0.33],
              [s * r, r, -0.12, r * 0.26],
              [s * r * 1.25, r * 1.45, -0.44, 0.001],
            ],
            pale,
            0.22,
          );
        if (j === count - 1)
          segment.tube(
            [
              [0, 0, -0.19, 0.068],
              [s * 0.15, 0.09, -0.34, 0.1],
              [s * 0.53, 0.17, -0.68, 0.003],
            ],
            glow,
            0.59,
          );
      }
      parent = segment.mesh;
    }
  }
  return complete();
}
function sqrtRounded(x) {
  return Math.sqrt(max(0, 1 - x * x));
}

export const alienWorlds = new Map(Object.entries(species).map(([id, [name]]) => [name, id]));

export function singleAlien(label, rand, H) {
  const info = Object.values(species).find(([name]) => name === label);
  const [, kind, , , , glow, air, offset, radius] = info;
  const { coat, breath } = skin(kind, glow);
  const { animal, animate } = anatomy(info, coat)();
  animal.userData.collectible = { label, radius, offset };
  let pace = rand() * TAU;
  return {
    root: animal,
    hoverHeight: air,
    animate(dt, t, { speed, alert, effort, day }) {
      breath.value = (0.83 + 0.15 * sin(2.25 * t)) * (1.19 - 0.39 * day + 0.3 * alert);
      pace += speed * dt * 5.95;
      // The leg solver works in the unscaled space of the parent here.
      animate({
        actor: animal,
        H,
        clock: t,
        effort: max(alert * 0.75, effort),
        pace,
        stride: min(1, speed * 1.4),
      });
    },
  };
}

export function alienLife(env, b, H, rand) {
  const info = species[b.id];
  if (!info) throw new Error('No imagined species for ' + b.id);
  const [name, kind, , , , glow, air, height, radius] = info;
  const wildlife = new T.Group();
  wildlife.name = 'Imagined life · ' + name;
  env.add(wildlife);
  // Keep one set of joint meshes per species. The three skin variants share
  // that geometry but pulse out of phase, like independent shoals at night.
  const coats = [0xffffff, 0xffdfbc, 0xb2e8ff].map((tint, i) => {
    const m = skin(kind, new T.Color(glow).offsetHSL(i === 1 ? -0.055 : i ? 0.07 : 0, 0, 0));
    m.coat.color.set(tint);
    return m;
  });
  const hatch = anatomy(info, coats[0].coat);
  const creatures = [
    [-4.53, -4.65],
    [3.65, -7.4],
    [1.4, -13.5],
    [12, -16],
    [-17, -19],
    [-11, 8],
    // The small alternating sizes flank an adult on each route.
    [-6.4, -15.2],
    [-2.9, -12.7],
    [-9.7, -18.4],
    [7.3, -22],
    [3.8, -20.2],
    [10.7, -24.8],
    [16.2, 1.1],
    [20.5, 3.4],
    [13.6, 4.6],
    [-21.5, 15.4],
    [-16.8, 16.5],
    [-25.1, 12.4],
  ].map(([x, z], i) => {
    const { animal, animate } = hatch(),
      size = i < 6 ? (i ? 0.68 + rand() * 0.4 : 1) : [1.07, 0.56, 0.79][i % 3] + rand() * 0.11;
    wildlife.add(animal);
    animal.name = name;
    animal.scale.setScalar(size);
    animal.userData.collectible = { label: name, radius: radius * size, offset: height * size };
    animal.position.set(x, (b.giant ? 0 : H(x, z)) + air, z);
    animal.rotation.y = atan2(-x, -z) + 0.18;
    if (i >= 6) {
      const material = coats[1 + (i % 2)].coat;
      animal.traverse((o) => {
        if (o.isMesh) o.material = material;
      });
    }
    return {
      animal,
      animate,
      i,
      x,
      z,
      seed: rand() * TAU,
      pace: rand() * TAU,
      speed: 0,
      alarm: 0,
    };
  });
  // Each group of three streams ahead on its own bearing when the visitor
  // leaves the area. Only the travelling groups are recycled after collection.
  // Keep the original six local specimens absent when the pilot comes back.
  function resettle(c, focus, state) {
    const i = c.i,
      bearing = (state.local?.hdg || 0) + [0.08, -0.44, 0.55, -0.81, 1, -0.16][Math.floor(i / 3)];
    const distance = 43 + (i % 3) * 4.4 + 5 * Math.floor(i / 3);
    for (let k = 0; k < 7; k++) {
      const a = bearing + [0, 0.083, -0.068][i % 3] + k * 0.24;
      const x = focus.x - distance * sin(a),
        z = focus.z - distance * cos(a);
      if (!air && state.clearance?.(x, z) > 0.2) continue;
      if (
        creatures.some(
          ({ animal }) =>
            animal !== c.animal &&
            animal.visible &&
            hypot(animal.position.x - x, animal.position.z - z) < 3.3,
        )
      )
        continue;
      c.x = x;
      c.z = z;
      c.speed = c.alarm = 0;
      c.animal.position.set(x, H(x, z) + air, z);
      c.animal.rotation.y = a;
      delete c.animal.userData.captured;
      c.animal.visible = true;
      return;
    }
  }
  function fly(t, dt = 0, day = 1, state = {}) {
    if (!wildlife.visible) return;
    coats.forEach(({ breath }, i) => {
      breath.value = (0.83 + 0.15 * sin(2.25 * t + i * 2.1)) * (1.19 - 0.39 * day);
    });
    const ship = state.craft?.position;
    const live = state.local?.active;
    // Keep the habitat at the selected landing site during the long glide.
    const focus = state.arrivalAnchor || (live ? ship : state.eye || ship);
    for (const c of creatures) {
      const { animal, seed, i } = c;
      if (animal.userData.capturing) continue;
      const p = animal.position;
      if (
        focus &&
        (i >= 6 || !animal.userData.captured) &&
        hypot(p.x - focus.x, p.z - focus.z) > 108
      )
        resettle(c, focus, state);
      if (animal.userData.captured) {
        animal.visible = false;
        continue;
      }
      const { x, z } = p;
      const threat = state.scare?.age < 1.8 ? state.scare.point : null;
      const danger =
        threat && threat.distanceTo(p) < 23
          ? threat
          : live && ship?.distanceTo(p) < 7.3
            ? ship
            : null;
      if (danger) {
        c.flee = atan2(x - danger.x, z - danger.z);
        c.alarm = threat ? 2.46 : 0.63;
      } else c.alarm = max(0, c.alarm - dt);
      const effort = min(1, c.alarm * 2);
      const clock = t + seed;
      // Shared drift keeps family members close while the lighter juveniles
      // dart ahead and pause. Short-range separation leaves room to turn.
      const family = Math.floor(i / 3);
      const drift = 0.28 * t + family * 1.59;
      let vx = c.x + cos(clock * 0.36) * (air ? 3.2 : 1.66) - x,
        vz = c.z + sin(clock * 0.42) * (air ? 2.7 : 1.72) - z;
      if (i >= 6) {
        vx += 2.9 * sin(drift);
        vz += 2.1 * cos(drift);
        for (const other of creatures) {
          if (other === c || !other.animal.visible) continue;
          const delta = other.animal.position;
          const dx = x - delta.x,
            dz = z - delta.z;
          if (abs(dx) > 3.7 || abs(dz) > 3.7) continue;
          const d = max(0.01, hypot(dx, dz));
          const space = (animal.scale.x + other.animal.scale.x) * radius * 0.8;
          if (d < space) {
            vx += (3.3 * (space - d) * dx) / d;
            vz += (3.3 * (space - d) * dz) / d;
          }
        }
      }
      const roaming = air || hypot(vx, vz) > (i >= 6 ? 1.26 : 2.04);
      const yaw = c.alarm
        ? c.flee
        : roaming
          ? atan2(vx, vz)
          : atan2(-x + c.x * 0.58, -z + c.z * 0.58);
      let turn = yaw - animal.rotation.y;
      turn = atan2(sin(turn), cos(turn));
      animal.rotation.y += turn * (1 - Math.exp(-dt * (c.alarm ? 5.5 : 2.2)));
      const cruise = (air ? 0.96 : 0.65) * (i < 6 ? 1 : 1.3 + 0.36 * sin(clock * 1.5));
      const target = (effort * (air ? 6.8 : 4.31) + (roaming ? cruise : 0)) * max(0, cos(turn));
      c.speed += (target - c.speed) * (1 - Math.exp(-dt * 6));
      c.pace += (c.speed * dt * 5.95) / animal.scale.x;
      p.x = x + dt * sin(animal.rotation.y) * c.speed;
      p.z = z + dt * cos(animal.rotation.y) * c.speed;
      p.y =
        (b.giant ? 0 : H(p.x, p.z)) +
        air +
        (air ? 0.38 * sin(clock * 1.35) + 0.96 * effort + (i < 6 ? 0 : 1.36 * (i % 3)) : 0);
      c.animate({ actor: animal, H, clock, effort, pace: c.pace, stride: min(1, c.speed * 1.4) });
    }
  }
  fly(0);
  return { wildlife, fly, species: name };
}
