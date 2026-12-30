import * as T from 'three';

const { sin, cos, PI, pow } = Math;
const TAU = 2 * PI;
const V = (x, y, z) => new T.Vector3(x, y, z);
const C = (color) => new T.Color(color);
function sequence(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// Coordinates are local metres. Texture and relief follow each coral as the
// current bends it. The two crests have different growth patterns and tint.
function tissue(kind) {
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.72,
    side: T.DoubleSide,
  });
  material.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 colonyPoint;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ncolonyPoint=position;',
      );
    s.fragmentShader =
      `
      varying vec3 colonyPoint;
      float reefRand(vec3 p) {
        p=fract(p*vec3(.1031,.11369,.13787));
        p+=dot(p,p.yzx+19.19);
        return fract((p.x+p.y)*p.z);
      }
      float reefNoise(vec3 p){
        vec3 j=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        vec3 a=vec3(1.,0.,0.), b=a.zxy, c=a.yzx;
        vec4 lower=vec4(reefRand(j),reefRand(j+a),reefRand(j+b),reefRand(j+a+b));
        vec4 upper=vec4(reefRand(j+c),reefRand(j+a+c),reefRand(j+b+c),reefRand(j+a+b+c));
        vec4 l=mix(lower,upper,f.z);
        return mix(mix(l.x,l.y,f.x),mix(l.z,l.w,f.x),f.y);
      }
      ` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        vec3 rPos=colonyPoint;
        float rPixel=max(length(dFdx(rPos)),length(dFdy(rPos)));
        float rDetail=1.-smoothstep(.006,.027,rPixel);
        float rHue=reefNoise(rPos*12.);
        float rGrit=reefNoise(rPos*96.);
        float relief=.00069*rGrit;
        #if defined(REEF_ROCK)
          float rPatch=reefNoise(rPos*4.3);
          float pits=smoothstep(.59,.88,reefNoise(rPos*23.+rHue*2.5));
          float algae=smoothstep(.53,.72,rPatch*.43+rHue*.41+rGrit*.16);
          vec3 crust=mix(vec3(.32,.102,.133),vec3(.135,.177,.052),smoothstep(.36,.68,rPatch));
          diffuseColor.rgb=mix(diffuseColor.rgb,crust,algae*.86);
          diffuseColor.rgb*=max(.1,.24+.87*rHue+.58*rGrit-.97*pits);
          relief=.026*rHue+.004*rGrit-.029*pits;
        #elif defined(REEF_BRAIN)
          // Curl the contours in a continuously varying field so the grooves
          // wrap around the dome, including its crown and its shaded side.
          float meander=reefNoise(rPos*4.7+vec3(.5,.31,.18)*rHue);
          float azimuth=16.*meander+2.3*rHue+4.2*rPos.y;
          float wave=sin(azimuth*3.14159);
          float ridge=smoothstep(.13,.87,abs(wave));
          float groove=1.-smoothstep(.03,.22,abs(wave));
          float striae=sin(720.*rPos.y+64.*rPos.z+95.*meander);
          float contrast=1.-smoothstep(.54,1.8,fwidth(azimuth));
          vec3 fold=mix(vec3(.024,.109,.088),diffuseColor.rgb,ridge);
          fold*=.84+.31*rGrit+.19*striae*rDetail-.46*groove;
          diffuseColor.rgb=mix(diffuseColor.rgb*.62,fold,contrast);
          relief+=.009*ridge*contrast;
        #else
          float polyps=smoothstep(.58,.77,rGrit);
          float pore=smoothstep(.74,.88,rGrit);
          diffuseColor.rgb*=.7+.53*rHue+(.62*polyps-.93*pore)*rDetail;
          relief+=.0013*(polyps-1.5*pore);
        #endif
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        #include <normal_fragment_maps>
        vec3 dxReef=dFdx(-vViewPosition),dyReef=dFdy(-vViewPosition);
        vec3 rxReef=cross(dyReef,normal),ryReef=cross(normal,dxReef);
        float detReef=dot(dxReef,rxReef);
        vec3 slopeReef=(rxReef*dFdx(relief)+ryReef*dFdy(relief))/max(1.e-8,abs(detReef));
        normal=normalize(normal-rDetail*sign(detReef)*slopeReef);
      `,
        );
  };
  material.defines = { ...material.defines, ['REEF_' + kind.toUpperCase()]: 1 };
  material.customProgramCacheKey = () => 'Reef relief ' + kind;
  return material;
}

function grow(kind, seed) {
  const rand = sequence(seed),
    turn = () => rand() * TAU;
  const xyz = [],
    rgb = [],
    indices = [];
  function vertex(pos, col, ao = 1) {
    xyz.push(pos.x, pos.y, pos.z);
    rgb.push(col.r * ao, col.g * ao, col.b * ao);
  }
  function strip(rows, sides, point, flip = false) {
    const base = xyz.length / 3;
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j < sides; j++) {
        point(i / rows, (j * TAU) / sides, i, j);
        if (i === rows) continue;
        const a = base + i * sides + j,
          b = base + i * sides + ((j + 1) % sides);
        if (flip) indices.push(a, b, a + sides, a + sides, b, b + sides);
        else indices.push(a, a + sides, b, b, a + sides, b + sides);
      }
  }
  // Extrude around a centre line. End rings have a small nonzero radius to
  // keep tip normals finite on fine branches and the sponge's recessed lip.
  function limb(points, radii, colors, segments = 6, wrinkle = 0) {
    let right, across;
    const aim = points.at(-1).clone().sub(points[0]).normalize();
    const ref = Math.abs(aim.z) < 0.92 ? V(0, 0, 1) : V(1, 0, 0);
    strip(points.length - 1, segments, (t, a, i, j) => {
      if (!j) {
        const d = points[Math.min(points.length - 1, i + 1)]
          .clone()
          .sub(points[Math.max(0, i - 1)])
          .normalize();
        right = V().crossVectors(d, ref).normalize();
        across = V().crossVectors(right, d);
      }
      const r = radii[i] * (1 + wrinkle * sin(3 * a + i * 0.32) + 0.6 * wrinkle * cos(7 * a + i));
      const p = points[i]
        .clone()
        .addScaledVector(right, cos(a) * r)
        .addScaledVector(across, sin(a) * r);
      vertex(p, colors[i], 0.9 + 0.15 * rand());
    });
  }
  function twig(a, b, width, tip, col, light, segs) {
    limb([a, b], [width, tip], [col, light], segs);
  }
  if (kind === 'rock' || kind === 'brain') {
    const brain = kind === 'brain';
    const stone = C(brain ? 0xe1d17e : 0xa48e77);
    strip(brain ? 17 : 8, brain ? 39 : 23, (h, a) => {
      const v = h * (PI / 2 + 0.19) - 0.19;
      const relief = brain ? 0.042 : 0.148;
      const r =
        (1 +
          relief *
            (sin(3 * a + seed) + 0.48 * cos(7 * a) + 0.94 * sin(2 * a + v * 6) + rand() * 0.62)) *
        cos(v);
      const y = sin(v) + (brain ? 0.041 : 0.096) * ((sin(7 * a + v) + rand() * 0.66) * cos(v));
      vertex(
        V(cos(a) * r, y, sin(a) * r * 0.91),
        stone,
        (brain ? 0.6 : 0.32) + 0.59 * y + 0.25 * rand(),
      );
    });
  } else if (kind === 'fan') {
    // A flat gorgonian frond. Leading branches diverge from a thick stem,
    // split twice and rejoin through cross-links in the finer outer mesh.
    const dark = C(0xa23a2d),
      mid = C(0xfe7541),
      edge = C(0xffb473);
    const frond = (s, t) => {
      const theta = s * (1.18 + 0.085 * cos(t * 18 + s * 13));
      const reach = t * (0.838 + 0.061 * sin(19 * s + seed) + 0.046 * cos(29 * s));
      return V(
        0.77 * reach * sin(theta),
        0.082 + reach * cos(theta),
        0.088 * reach * sin(8 * s + 1) + 0.042 * sin(theta * 3.4 + t * 5) * t,
      );
    };
    twig(V(0, -0.025, 0), V(0, 0.089, 0), 0.039, 0.022, dark, dark, 8);
    let last = [V(0, 0.075, 0)];
    for (let i = 1; i <= 15; i++) {
      const row = [],
        n = i < 3 ? 5 : i < 5 ? 11 : i < 8 ? 29 : 50;
      for (let j = 0; j < n; j++) {
        const s = (2 * (j + 0.58 * rand())) / (n - 1) - 1;
        const p = frond(s, (i - 0.59 * rand()) / 15);
        row.push(p);
        const old = last[Math.round((j * (last.length - 1)) / (n - 1))];
        const thickness = 0.0041 + 0.011 * pow(1 - i / 16, 3);
        const c = dark.clone().lerp(mid, i / 12);
        const end = mid.clone().lerp(edge, pow(i / 15, 4));
        twig(old, p, thickness, thickness * 0.85, c, end, 4);
        if (i >= 4 && j > 0 && rand() < 0.84)
          twig(p, row[j - 1], thickness * 0.62, thickness * 0.43, c, end, 3);
        if (i > 7 && j > 0 && rand() < 0.72) {
          const other = last[Math.round(((j - 1) * (last.length - 1)) / (n - 1))];
          twig(p, other, 0.0023, 0.0025, mid, end, 3);
        }
      }
      last = row;
    }
  } else if (kind === 'horn') {
    const base = C(0x995934),
      middle = C(0xdd9962),
      tips = C(0xfff6d9);
    for (let i = 0; i < 11; i++) {
      const a = turn(),
        r = 0.18 + rand() * 0.36;
      const p = V(0.08 * cos(a), -0.012, 0.08 * sin(a));
      const q = V(r * 0.6 * cos(a), 0.139 + 0.072 * rand(), r * 0.6 * sin(a));
      const end = V(r * cos(a), 0.28 + 0.38 * rand(), r * sin(a));
      limb(
        [p, q, end, end.clone().add(V(0.008, 0.057, 0.002)), end.clone().add(V(0.011, 0.078, 0))],
        [0.049, 0.034, 0.018, 0.014, 0.003],
        [base, base, middle, tips, tips],
        7,
        0.089,
      );
      for (let j = 0; j < 5; j++) {
        const u = (j + 0.36 * rand()) / 5,
          b = turn();
        const start = q.clone().lerp(end, u);
        const fork = start.clone().add(V(0.152 * sin(b), 0.057 + 0.08 * rand(), 0.152 * cos(b)));
        const high = fork.clone().add(V(0.065 * cos(b), 0.062 + 0.108 * rand(), 0.038 * sin(b)));
        const crown = high.clone().add(V(0.004, 0.027, 0));
        limb(
          [start, fork, high, crown, crown.clone().add(V(0, 0.012, 0))],
          [0.024, 0.018, 0.015, 0.01, 0.002],
          [base, middle, middle, tips, tips],
          6,
          0.07,
        );
        if (j % 2 === 0)
          limb(
            [
              fork.clone().lerp(high, 0.23),
              high.clone().add(V(0.055, 0, -0.028)),
              high.clone().add(V(0.059, 0.028, -0.031)),
            ],
            [0.015, 0.011, 0.002],
            [middle, middle, tips],
            5,
          );
      }
    }
  } else if (kind === 'soft') {
    // Carnation coral. Each soft stem forks into short translucent-looking
    // lobes carrying bunches of lighter, irregularly spaced polyp heads.
    const foot = C(0x762445),
      limbColor = C(0xee687f),
      crown = C(0xff9a93),
      tip = C(0xffdbc1);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4,
        r = 0.136 + 0.102 * rand(),
        h = 0.24 + rand() * 0.27;
      const stalk = V(r * cos(a), h, r * sin(a));
      const elbow = V(r * 0.61 * cos(a), h * 0.45, r * 0.61 * sin(a));
      limb(
        [V(0, -0.045, 0), elbow, stalk],
        [0.062, 0.042, 0.021],
        [foot, limbColor, crown],
        6,
        0.11,
      );
      for (let j = 0; j < 5; j++) {
        const turn = a + 1.7 * j;
        const bud = stalk
          .clone()
          .add(V(0.09 * cos(turn), 0.052 + rand() * 0.085, 0.093 * sin(turn)));
        twig(elbow.clone().lerp(stalk, 0.64), bud, 0.019, 0.027, limbColor, crown, 5);
        for (let k = 0; k < 4; k++) {
          const line = turn + k * 1.87,
            w = 0.026 + 0.013 * rand();
          const high = bud
            .clone()
            .add(V(0.032 * cos(line), 0.022 + 0.029 * rand(), 0.031 * sin(line)));
          const end = high.clone().add(V(0.003, w * 0.92, -0.003));
          limb([bud, high, end], [w * 0.48, w, w * 0.117], [limbColor, crown, tip], 5, 0.16);
        }
      }
    }
  } else if (kind === 'plate') {
    const leaf = C(0xb3ac59),
      pale = C(0xffebb9),
      stalk = C(0x67552b);
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4,
        phase = turn(),
        size = 0.23 + 0.17 * rand();
      const x = 0.284 * sin(a) * (1 - i / 17),
        z = 0.284 * cos(a) * (1 - i / 17);
      const y = 0.065 + i * 0.045;
      strip(
        5,
        29,
        (t, b, j) => {
          const wide = j === 5 ? 0.989 : (t * 5) / 4;
          const r =
            size *
            wide *
            (1 + 0.091 * sin(6 * b + phase) + 0.062 * cos(11 * b) + 0.048 * sin(17 * b));
          const wave = 0.029 * sin(5 * b + phase) + 0.014 * sin(9 * b) + 0.01 * sin(15 * b);
          const height = y + wide * (0.057 + wave + 0.036 * cos(a - b)) - (j === 5 ? 0.017 : 0);
          const color = j === 4 ? pale : j === 5 ? leaf : stalk.clone().lerp(leaf, 0.31 + t * 0.75);
          vertex(V(x + r * cos(b), height, z + r * sin(b)), color, 0.66 + 0.29 * t + 0.1 * rand());
        },
        true,
      );
    }
    twig(V(0, -0.05, 0), V(0, 0.526, 0), 0.145, 0.062, stalk, leaf, 8);
  } else if (kind === 'sponge') {
    const base = C(0x852728),
      orange = C(0xe7602a),
      rim = C(0xffb150),
      shade = C(0x331327);
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4,
        r = 0.092 * Math.sqrt(i);
      const h = 0.27 + 0.37 * rand(),
        w = 0.054 + 0.039 * rand();
      const point = (hPart) =>
        V(r * (0.58 + 0.69 * hPart) * sin(a), h * hPart, r * (0.58 + 0.69 * hPart) * cos(a));
      // Trace the inside wall explicitly, so a swimmer can look down the tube.
      const axis = point(1).sub(point(0)).normalize();
      const side = V()
          .crossVectors(axis, V(0, 0, 1))
          .normalize(),
        across = V().crossVectors(side, axis);
      const profile = [
        [0, 1.21, base],
        [0.3, 0.91, base],
        [0.63, 0.98, orange],
        [0.88, 1.07, orange],
        [0.974, 1.074, orange],
        [1, 0.97, rim],
        [0.994, 0.77, rim],
        [0.94, 0.694, base],
        [0.72, 0.63, shade],
        [0.464, 0.2, shade],
        [0.447, 0, shade],
      ];
      strip(profile.length - 1, 14, (t, b, j) => {
        const [v, s, c] = profile[j];
        const width = w * s * (1 + 0.068 * cos(5 * b + v) + 0.022 * rand());
        const p = point(v + 0.012 * sin(4 * b + 0.7));
        p.addScaledVector(side, width * cos(b)).addScaledVector(across, width * sin(b));
        vertex(p, c, 0.89 + 0.18 * rand());
      });
    }
  } else {
    const base = C(0x64582e),
      tip = C(0xc1d574);
    for (let i = 0; i < 18; i++) {
      const a = turn(),
        w = 0.014 + 0.016 * rand(),
        h = 0.13 + 0.31 * rand(),
        x = 0.117 * sin(a),
        z = 0.134 * cos(a);
      const bend = 0.109 * rand();
      strip(5, 3, (t, b) => {
        const width = w * (1.02 - t * t);
        vertex(
          V(
            x * (1 + t * 0.92) + sin(a) * bend * t * t + width * cos(b),
            t * h,
            z * (1 + t * 0.78) + bend * t * t + width * 0.35 * sin(b),
          ),
          base.clone().lerp(tip, t),
        );
      });
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

const colonies = {
  fan: ['Sea fan', 'Fine branches form a living net that filters plankton from the current.'],
  horn: [
    'Staghorn coral',
    'Pale growing tips extend the branching skeleton and shelter small fish.',
  ],
  brain: ['Brain coral', 'Small coral polyps line the winding valleys of a shared limestone dome.'],
  sponge: [
    'Tube sponge',
    'Water enters tiny pores in the walls and flows out through the open tubes.',
  ],
  plate: ['Plate coral', 'Thin overlapping shelves spread toward the light.'],
};

export function reefCoral(scene) {
  const group = new T.Group(),
    rand = sequence(730),
    targets = [],
    batches = new Map();
  group.name = 'Reef crests';
  scene.add(group);
  function place(kind, x, y, z, sx, sy, sz, angle, color, feature = false) {
    if (!batches.has(kind)) batches.set(kind, { geo: grow(kind, 137 + batches.size), rows: [] });
    const { geo, rows } = batches.get(kind);
    const m = new T.Object3D();
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.rotation.set(0, angle, 0, 'YXZ');
    m.updateMatrix();
    if (kind === 'brain' && z > 1.5) color = C(0xffdd9b);
    if (kind === 'horn' && feature) color = C(0xffedcb);
    if (kind === 'sponge' && feature) color = C(0xffe6b4);
    rows.push({ m, color, phase: rand() * TAU });
    if (feature) {
      const root = new T.Object3D(),
        [name, detail] = colonies[kind];
      const size = geo.boundingBox.getSize(V()).multiply(m.scale);
      root.name = name;
      root.position.copy(geo.boundingBox.getCenter(V()).applyMatrix4(m.matrix));
      group.add(root);
      targets.push({ root, name, detail, length: Math.max(size.x, size.y, size.z) });
    }
  }
  const tones = {
    horn: [C(0xffeda7), C(0xb0a7ff).multiply(new T.Color(1, 1, 2.2)), C(0xfff2f0)],
    fan: [C(0xff714e), C(0xff76fe).multiply(new T.Color(1, 1, 2.8)), C(0xffd48b)],
    sponge: [C(0xffdebb), C(0xff978c)],
    brain: [C(0xacfacc), C(0xfff4de)],
    plate: [C(0xcbffb2), C(0xffcfb2)],
  };
  function colony(kind, x, y, z, r, feature = false) {
    const a = (rand() - 0.5) * (kind === 'fan' ? 1 : TAU),
      tints = tones[kind];
    place(
      kind,
      x,
      y,
      z,
      r,
      r * (0.86 + 0.28 * rand()),
      r,
      a,
      tints[Math.floor(rand() * tints.length)],
      feature,
    );
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = side * (1.82 + rand() * 0.61 + (i === 3 ? 0.62 : 0)),
        z = 1.6 + i * 0.39;
      const h = 0.18 + rand() * 0.26;
      place('rock', x, -0.028, z, 0.49, h, 0.52, TAU * rand(), C(0xe8ddcf));
      if (i !== 2)
        colony(
          side > 0
            ? ['plate', 'brain', 'sponge', 'horn'][i]
            : ['sponge', 'plate', 'horn', 'brain'][i],
          x,
          h - 0.107,
          z,
          i === 1 && side > 0 ? 0.34 : 0.51,
          i === 1 && side < 0,
        );
      place('grass', x - 0.34 * side, 0.015, z, 0.83, 0.81, 0.73, TAU * rand(), C(0xedffed));
    }
    for (let j = 0; j < 8; j++) {
      const z = 0.64 - j * 1.51 + (side === 1 ? -0.31 : 0) + 0.21 * sin(j * 3.8 + side);
      const h = j === 0 ? 0.55 : 0.36 + 0.25 * rand(),
        x = side * (2.55 + (j < 2 ? 0.09 : 0.48) * rand());
      for (let k = 0; k < 2; k++) {
        const far = k === 1;
        const u = x + side * k * 1.56,
          v = z - 0.34 * k,
          y = h + 0.22 * k;
        place(
          'rock',
          u,
          -0.038,
          v,
          0.995,
          y,
          1.02,
          rand() * TAU,
          C(0xffe9d0).multiplyScalar(0.52 + rand() * 0.5),
        );
        if (far) {
          colony(j % 3 === 0 ? 'fan' : 'horn', u, y - 0.12, v - 0.39, 0.68 + rand() * 0.24);
          colony(j % 2 === 0 ? 'plate' : 'sponge', u - side * 0.49, y * 0.66, v + 0.45, 0.85);
          continue;
        }
        const primary =
          side < 0 ? ['fan', 'plate', 'sponge', 'horn'] : ['horn', 'fan', 'plate', 'brain'];
        const type = primary[j % 4];
        colony(
          type,
          u,
          y - 0.115,
          v - 0.19,
          type === 'brain' ? 0.49 : 1.007 + rand() * 0.14,
          j === 0,
        );
        const close = side < 0 ? ['brain', 'horn', 'plate'] : ['sponge', 'brain', 'horn'];
        const secondary = close[j % 3];
        place(
          'rock',
          side * (1.97 + 0.17 * sin(1.62 * j) ** 2),
          -0.02,
          v + 0.35,
          0.595,
          0.313,
          0.607,
          rand() * TAU,
          C(0xbbbfaf),
        );
        colony(
          secondary,
          side * (1.97 + 0.17 * sin(1.62 * j) ** 2),
          0.232,
          v + 0.39,
          secondary === 'brain' ? 0.416 : 0.68,
          j === 0,
        );
        if (j < 4) colony(j % 2 ? 'sponge' : 'plate', u + side * 0.3, y * 0.69, v + 0.52, 0.63);
      }
      for (let k = 0; k < 4; k++) {
        const p = side * (1.443 + 0.32 * rand()),
          q = z - 0.93 + rand() * 1.72,
          r = 0.078 + 0.184 * rand();
        place(
          'rock',
          p,
          -0.015,
          q,
          r,
          r * (0.36 + 0.34 * rand()),
          r * 0.92,
          TAU * rand(),
          C(0xcbc9ad),
        );
        if (k % 2 === 0)
          place('grass', p, 0, q, 0.63, 0.53 + 0.59 * rand(), 0.63, TAU * rand(), C(0xd6efbd));
      }
    }
  }
  // The tall lee face rises to one side of the shoal, then breaks up into
  // less regular spurs that taper off among the sand channels.
  const rose = new T.Color(1, 0.65, 1.42),
    amber = new T.Color(1, 1.7, 0.25),
    orchid = new T.Color(0.73, 0.75, 1.73);
  function spur(x, z, w, h, d, angle = 0) {
    place('rock', x, -0.047, z, w, h, d, angle, C(0xd3b89d).multiplyScalar(0.64 + rand() * 0.46));
  }
  function tuft(x, y, z, r, color) {
    place('soft', x, y, z, r * (0.91 + 0.38 * rand()), r, r, rand() * TAU, color);
  }
  spur(-3.54, -1.43, 1.29, 1.28, 1.12, 0.38);
  spur(-2.92, -1.93, 0.93, 1.01, 1.17, 0.56);
  spur(-3.7, -0.59, 0.78, 1.09, 0.59, -0.32);
  place('fan', -3.47, 1.16, -1.42, 1.55, 1.28, 1.41, -0.49, rose);
  place('fan', -3.03, 0.88, -2.16, 0.97, 0.99, 0.96, 0.54, amber);
  tuft(-3.18, 1.02, -1.01, 1.14, orchid);
  tuft(-2.68, 0.76, -1.46, 0.81, rose);
  tuft(-3.6, 0.89, -0.42, 0.86, amber);
  tuft(-3.01, 0.54, -0.38, 0.74, rose);
  tuft(-2.27, 0.32, -0.11, 0.55, amber);
  tuft(1.85, 0.34, -0.72, 0.84, orchid);
  tuft(2.86, 0.38, 0.91, 0.76, rose);
  // Leave a clear passage up to the camera and a narrower centre farther
  // into the reef. The shoals swim above the low outcrops.
  spur(0.97, -3.04, 0.385, 0.343, 0.73, 0.08);
  spur(1.28, -2.33, 0.47, 0.53, 0.49, -0.31);
  spur(1.53, -2.94, 0.65, 0.58, 0.82, -0.41);
  place('fan', 0.87, 0.19, -3.12, 0.52, 0.54, 0.53, 0.36, rose);
  tuft(1.25, 0.4, -2.34, 0.68, amber);
  colony('horn', 1.59, 0.47, -3.06, 0.74);
  colony('plate', 1.78, 0.32, -2.28, 0.51);
  spur(-1.33, -4.51, 0.71, 0.91, 1.18, 0.09);
  spur(-0.91, -5.12, 0.31, 0.47, 0.62, -0.18);
  spur(-1.18, -5.63, 0.49, 0.61, 0.86, 0.17);
  colony('sponge', -0.88, 0.36, -5.17, 0.75);
  colony('plate', -1.27, 0.75, -4.58, 0.77);
  tuft(-1.31, 0.62, -4.05, 0.67, rose);
  tuft(-1.03, 0.35, -5.94, 0.64, orchid);
  spur(1.39, -7.4, 0.68, 0.59, 1.27, 0.18);
  colony('brain', 1.37, 0.48, -7.39, 0.57);
  place('fan', 1.61, 0.37, -7.96, 1.04, 0.96, 0.85, 0.53, amber);
  spur(-1.48, -9.13, 0.71, 0.54, 0.83, 0.61);
  tuft(-1.43, 0.42, -9.06, 1.29, amber);
  for (const [x, z] of [
    [0.91, -2.07],
    [-1.23, -3.97],
    [0.82, -7.28],
    [-1.53, -0.25],
    [1.79, 1.54],
  ]) {
    for (let i = 0; i < 7; i++) {
      const angle = TAU * rand(),
        radius = 0.43 * rand();
      const u = Math.sign(x) * Math.max(z < -1.6 ? 0.68 : 1.42, Math.abs(x) + radius * cos(angle));
      const v = z + radius * sin(angle),
        r = 0.045 + 0.127 * rand();
      spur(u, v, r, r * 0.77, r * 0.94, angle);
      if (i % 3 === 0)
        place('grass', u, 0.003, v, 0.58, 0.34 + 0.5 * rand(), 0.6, angle, C(0xe2d8a2));
    }
  }
  const waving = [];
  for (const [kind, batch] of batches) {
    const { geo, rows } = batch;
    const mesh = new T.InstancedMesh(geo, tissue(kind), rows.length);
    mesh.name = colonies[kind]?.[0] || kind;
    mesh.receiveShadow = true;
    mesh.castShadow = kind !== 'grass';
    rows.forEach(({ m, color }, i) => {
      mesh.setMatrixAt(i, m.matrix);
      mesh.setColorAt(i, color);
    });
    group.add(mesh);
    batch.mesh = mesh;
    if (kind === 'grass' || kind === 'fan' || kind === 'soft') {
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      waving.push({ ...batch, amplitude: kind === 'grass' ? 0.135 : 0.032 });
    }
  }
  return {
    targets,
    update(dt, clock) {
      for (const { mesh, rows, amplitude } of waving) {
        rows.forEach(({ m, phase }, i) => {
          m.rotation.z =
            amplitude *
            (sin(clock * 0.93 + m.position.z * 0.67) + 0.32 * sin(clock * 1.44 + phase));
          m.updateMatrix();
          mesh.setMatrixAt(i, m.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      group.removeFromParent();
      for (const { mesh } of batches.values()) {
        mesh.geometry.dispose();
        mesh.material.dispose();
        mesh.dispose();
      }
      group.clear();
    },
  };
}
