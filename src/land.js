import { shallows } from './shallows.js';
import { expeditionCrew } from './explorers.js';
import { scatterObjects } from './scattered.js';
import { alienLife } from './aliens.js';
import { tractorField } from './tractor.js';
import { craterField } from './craters.js';
import { waterImpacts } from './splash.js';
import { blastField } from './blast.js';
import { atmosphere } from './atmosphere.js';
import { groundTracks } from './tracks.js';
import { proximityResponse } from './response.js';
import { downwash } from './downwash.js';
import { beamOptics } from './shiplight.js';
import { horizon, landscape, noise } from './horizon.js';
import { regionInfo, regionTerrain } from './region.js';
import { countryside } from './countryside.js';
import { china } from './dynasties.js';
import { cretaceous } from './cretaceous.js';
import * as T from 'three';
import { Water } from 'three/addons/objects/Water.js';
import { V, texture, tex, random, shader, clamp, pi } from './space.js';
import { flare, ships } from './craft.js';

const { sin, cos, pow, abs, hypot, floor } = Math;
const smooth = (x, a, b) => T.MathUtils.smoothstep(x, a, b);
function heightMap(b) {
  const earth = b.i === 0,
    offset = 317 * b.i + 8;
  return function (x, z) {
    if (b.giant) return 0;
    let r = hypot(x, z),
      a = offset + x * 0.006,
      d = z * 0.006,
      y = 0,
      f = 0.55;
    for (let j = 0; j < 8; j++) {
      y += f * (1 - abs(noise(a, d) * 2 - 1));
      let q = a;
      a = 1.66 * a + 1.23 * d + 8.8;
      d = -1.23 * q + 1.66 * d - 3;
      f *= 0.5;
    }
    let ridge = smooth(r, 65, 380),
      dist = earth ? 114 : b.i === 4 ? 69 : 83;
    let h =
      (y - 0.505) * (1.45 + smooth(r, 5, 55) * 16) +
      (y - 0.28) * ridge * dist +
      sin(x * 0.08 + sin(z * 0.23)) * 0.28;
    if (earth)
      h -= smooth(-z + 0.43 * x, 6, 32) * (8 + 7 * sin(x * 0.015)) * (1 - smooth(r, 190, 320));
    if (b.i === 1 || b.i === 2) {
      for (let [dx, dz, rad] of [
        [-11, -25, 12],
        [24, 8, 8],
        [62, -95, 72],
        [-156, 4, 89],
      ]) {
        const q = hypot(x - dx, z - dz) / rad;
        h += rad * (0.12 * Math.exp(-((q - 1) ** 2) * 43) - 0.23 * (1 - smooth(q, 0.14, 1)));
      }
    }
    return h * smooth(r, 4, 12);
  };
}
const cloudNoise = `
 float h(vec2 x){vec3 v=fract(vec3(x.xyx)*.1031);v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
 float noise(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
 float fbm(vec2 p){float x=0.,a=.52;for(int i=0;i<6;i++){x+=noise(p)*a;p=mat2(1.66,1.21,-1.21,1.66)*p;a*=.5;}return x;}
`;
function skyDome(b) {
  return new T.Mesh(
    new T.SphereGeometry(1750, 48, 32),
    shader(
      {
        sun: V(),
        high: new T.Color(),
        low: new T.Color(),
        light: 1,
        overcast: 0,
        stars: texture('stars', true),
        time: 0,
        airless: b.weather === 'Vacuum',
        giant: b.giant,
      },
      cloudNoise +
        `uniform float light,overcast,time;uniform bool airless,giant;uniform vec3 high,low,sun; uniform sampler2D stars;
 void main(){
 vec3 d=normalize(lp);
 float dp=max(0.,dot(d,sun)),s=max(0.,d.y);
 vec3 sky=mix(low,high,pow(s,.46));
 if(!airless){
 vec2 p=d.xz/(.07+abs(d.y))*1.6+vec2(time*.006,.4);
 float f=fbm(p);float c=smoothstep(.43,.78,f+overcast*.2);
 vec3 cloud=mix(vec3(.25,.31,.39),vec3(1.5),1.-smoothstep(.41,.73,f))*(.035+light);
 sky=mix(sky,cloud,c*smoothstep(.015,.28,s)*.86);
 sky+=vec3(.75,.47,.2)*pow(dp,18.)*light;
 if(giant && d.y<0.) {
 float v=fbm(p*.61+f*.92);
 sky=mix(low,mix(high*.71,low*1.6,pow(v,2.)*1.75),smoothstep(0.,.14,-d.y));
 }}
 vec3 starsCol=texture2D(stars,vUv).rgb*max(0.,.7-light);
 sky+=starsCol+vec3(1.,.84,.53)*(smoothstep(.9997,.99987,dp)*5.+pow(dp,440.)*.65+pow(dp,58.)*.18)*(1.-overcast*.75);
 gl_FragColor=vec4(sky,1.);`,
      { side: T.BackSide, depthWrite: false },
    ),
  );
}
// Roll off only the brightest diffuse highlights on detailed ground and
// masonry. The polished specular cores stay white under the searchlight.
function keepSurfaceDetail(scene) {
  const seen = new Set();
  scene.traverse(({ material }) => {
    if (!material?.isMeshStandardMaterial || !material.normalMap || seen.has(material)) return;
    seen.add(material);
    const prior = material.onBeforeCompile;
    const key = material.customProgramCacheKey() + '-highlight';
    material.customProgramCacheKey = () => key;
    material.onBeforeCompile = (shader, renderer) => {
      prior.call(material, shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `vec3 glare = max(vec3(0.),reflectedLight.directDiffuse-.4);
         outgoingLight += glare*(.68/(glare+.92)-1.);
         #include <opaque_fragment>`,
      );
    };
  });
}
function surface(b, H, env, rand, city, remember, region, tracks, craters) {
  const earth = b.i === 0;
  const name = earth && (!region || region.trees) ? 'meadow' : 'scree';
  const mat = new T.MeshStandardMaterial({
    map: texture(name + '_diff'),
    normalMap: texture(name + '_nor_gl', true),
    vertexColors: true,
    roughness: 0.92,
  });
  mat.normalScale.setScalar(region?.sand ? 0.24 : region?.ice ? 0.36 : earth ? 0.91 : 1.08);
  if (region?.sand) mat.defines.DUNES = 1;
  if (region?.ice) mat.defines.ICE = 1;
  mat.onBeforeCompile = (s) => {
    s.uniforms.gravel = { value: texture('scree_diff') };
    s.fragmentShader =
      'uniform sampler2D gravel;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
 vec3 tex=texture2D(map,vMapUv).rgb;float distanceM=length(vViewPosition);
 vec2 rot=mat2(.8,-.6,.6,.8)*vMapUv;
 vec3 fleck=texture2D(map,rot*3.56).rgb;
 vec3 wide=texture2D(gravel,rot*.23).rgb;
 tex*=mix(vec3(1.),.64+1.36*fleck,1.-smoothstep(4.,33.,distanceM));
 tex=mix(tex,wide,.24*smoothstep(.05,.32,wide.g));
 tex=mix(tex,wide,smoothstep(22.,115.,distanceM));
 tex=mix(tex,texture2D(gravel,vMapUv*.043).rgb,smoothstep(115.,420.,distanceM));
 tex=mix(tex,vec3(dot(tex,vec3(.333))),.31);
 #ifdef DUNES
   vec2 dune = vMapUv*12.;
   float ripples = sin(dot(dune,vec2(10.,24.))+2.8*sin(dune.x*1.7)+sin(dune.y*.32));
   tex = mix(tex, vec3(.207 + .017*ripples*(1.-smoothstep(4.,22.,distanceM))),.79);
 #endif
 #ifdef ICE
   tex = mix(tex,vec3(.156,.169,.195),.62);
 #endif
 diffuseColor.rgb*=tex;`,
      );
  };
  tracks?.install(mat);
  craters?.install(mat);
  const move = horizon(env, b, H, mat, city, region);
  // Keep the original seed sequence for the lakeshore plants and rocks.
  for (let i = 0; i < 273 * 273 * (earth ? 2 : 1); i++) rand();
  if (city) return move;
  const rocks = new T.IcosahedronGeometry(1, 2),
    rp = rocks.attributes.position;
  for (let i = 0; i < rp.count; i++) {
    const v = V()
      .fromBufferAttribute(rp, i)
      .multiplyScalar(0.65 + noise(rp.getX(i) * 2, rp.getZ(i) * 2) * 0.6);
    rp.setXYZ(i, v.x, v.y, v.z);
  }
  rocks.computeVertexNormals();
  const rockMat = new T.MeshStandardMaterial({
    map: texture('scree_diff'),
    normalMap: texture('scree_nor_gl', true),
    roughness: 0.83,
  });
  rockMat.normalScale.setScalar(0.86);
  const stones = new T.InstancedMesh(rocks, rockMat, 1700),
    dummy = new T.Object3D();
  for (let i = 0; i < stones.count; i++) {
    let a = rand() * 2 * pi,
      r = 5 + rand() ** 2 * 104,
      x = cos(a) * r,
      z = sin(a) * r,
      size =
        (0.025 + rand() ** 6 * (earth ? 0.9 : 0.64)) *
        (0.55 + r * 0.047) *
        (region?.sand ? 0.12 : region?.ice ? 0.32 : 1);
    dummy.position.set(x, H(x, z) - size * 0.14, z);
    dummy.scale.set(size * (0.75 + rand()), size * (0.4 + rand() * 0.53), size);
    if (size > 0.42) remember(x, z, Math.max(size, dummy.scale.x) * 0.9, dummy.scale.y);
    dummy.rotation.set(rand() * 0.3, a, rand() * 0.4);
    dummy.updateMatrix();
    stones.setMatrixAt(i, dummy.matrix);
    stones.setColorAt(
      i,
      new T.Color(
        region?.tint ?? (b.i === 4 ? 0xe79770 : b.i === 3 ? 0xc8945c : 0xc0c8d4),
      ).multiplyScalar(0.48 + rand() * 1.33),
    );
  }
  stones.castShadow = stones.receiveShadow = true;
  stones.userData.response = 'rock';
  env.add(stones);
  return move;
}
function plants(env, H, rand, remember, local) {
  // Four intersecting foliage fans per spruce share one procedural needle texture.
  const sheet = document.createElement('canvas');
  sheet.width = 384;
  sheet.height = 768;
  const ctx = sheet.getContext('2d');
  function line(x, y, x2, y2, w, col) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = col;
    ctx.lineWidth = w;
    ctx.stroke();
  }
  const leaves = random(211);
  for (let i = 0; i < 230; i++) {
    const h = 1 - i / 230,
      y = 18 + h * 665,
      sign = leaves() < 0.5 ? 1 : -1;
    const length = (6 + 162 * Math.pow(h, 0.73)) * (0.27 + 0.73 * leaves());
    const drop = (leaves() * 0.58 + 0.14) * length;
    const tint = 20 + leaves() * 65 + (1 - h) * 37;
    line(192, y, 192 + length * sign, y + drop, 3, '#28412b');
    for (let n = 0; n < 56; n++) {
      const t = n / 56,
        x1 = 192 + length * sign * t,
        y1 = y + drop * t;
      const width = (5 + leaves() * 28) * (0.5 + 0.7 * h);
      const endX = x1 + width * sign * 0.72,
        endY = y1 + width * (leaves() * 2.3 - 1.6);
      const green = tint * (0.64 + leaves() * 0.72);
      const color = 'rgb(' + green * 0.51 + ',' + green + ',' + green * 0.59 + ')';
      line(x1, y1, endX, endY, 2.8, color);
      for (let k = 0; k < 4; k++)
        line(endX, endY, endX + leaves() * 21 - 10, endY + leaves() * 25 - 15, 1.7, color);
    }
  }
  const pineTex = new T.CanvasTexture(sheet);
  pineTex.colorSpace = T.SRGBColorSpace;
  const v = [],
    uv = [];
  for (let i = 0; i < 4; i++) {
    let a = (i * pi) / 4,
      x = 0.205 * cos(a),
      z = 0.205 * sin(a);
    v.push(-x, 0, -z, x, 0, z, x, 1, z, -x, 0, -z, x, 1, z, -x, 1, -z);
    uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  }
  // Drooping bough whorls keep crowns full when viewed from a steep dive.
  for (let j = 0; j < 4; j++) {
    const h = 0.19 + j * 0.192,
      r = 0.186 - j * 0.035;
    for (let i = 0; i < 6; i++) {
      const a = (i * pi) / 3 + j * 1.2,
        b = a + pi / 3;
      v.push(0, h + 0.24, 0, r * cos(b), h, r * sin(b), r * cos(a), h + 0.03, r * sin(a));
      uv.push(0.49, 0.68, 0.03, 0.22, 0.94, 0.22);
    }
  }
  const pine = new T.BufferGeometry();
  pine.setAttribute('position', new T.Float32BufferAttribute(v, 3));
  pine.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  pine.computeVertexNormals();
  const mat = new T.MeshLambertMaterial({
    map: pineTex,
    alphaTest: 0.37,
    side: T.DoubleSide,
    color: new T.Color(1.63, 1.62, 1.38),
  });
  const foliage = { geo: pine, mat, pineTex };
  if (!local) return foliage;
  const trees = new T.InstancedMesh(pine, mat, 470);
  const trunks = new T.InstancedMesh(
    new T.CylinderGeometry(0.006, 0.022, 0.85, 6).translate(0, 0.36, 0),
    new T.MeshLambertMaterial({ color: 0x412718 }),
    470,
  );
  const dummy = new T.Object3D();
  let count = 0;
  for (let i = 0; i < 1300 && count < trees.count; i++) {
    let a = rand() * 2 * pi,
      r = 15 + rand() * 148,
      x = cos(a) * r,
      z = sin(a) * r,
      y = H(x, z);
    if (y < -0.64 || noise(x * 0.036, z * 0.036) < 0.32) continue;
    const size = 3 + rand() * 11;
    remember(x, z, size * 0.105, size);
    dummy.position.set(x, y - 0.1, z);
    dummy.rotation.set(0, a, 0);
    dummy.scale.set(size, size, size);
    dummy.updateMatrix();
    trees.setMatrixAt(count, dummy.matrix);
    trunks.setMatrixAt(count++, dummy.matrix);
  }
  trees.count = trunks.count = count;
  trees.castShadow = trees.receiveShadow = trunks.castShadow = true;
  trees.userData.response = trunks.userData.response = 'pine';
  env.add(trees, trunks);
  groundCover(env, H, rand);
  return foliage;
}
function groundCover(env, H, rand) {
  let blades = [],
    c = [];
  for (let i = 0; i < 36000; i++) {
    const x = (rand() - 0.5) * 47,
      z = (rand() - 0.5) * 47,
      y = H(x, z);
    if (y < -1 || hypot(x, z) < 2.3) continue;
    const h = (0.03 + rand() * 0.19) * (0.3 + noise(x, z)),
      u = rand() * 0.03;
    blades.push(x - u, y - 0.02, z, x + u, y - 0.02, z + 0.02, x + 0.08, y + h, z + 0.05);
    const s = 0.47 + rand();
    c.push(0.07, 0.1, 0.03, 0.14, 0.19, 0.04, 0.41 * s, 0.53 * s, 0.117 * s);
  }
  const grass = new T.BufferGeometry();
  grass.setAttribute('position', new T.Float32BufferAttribute(blades, 3));
  grass.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  grass.computeVertexNormals();
  const field = new T.Mesh(
    grass,
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
  );
  field.receiveShadow = true;
  field.userData.response = 'grass';
  env.add(field);
  // Close clumps have arched leaves, tapering tips and a darker fleshy midrib.
  const verts = [],
    tints = [],
    fern = random(45);
  for (let n = 0; n < 330; n++) {
    let a = fern() * pi * 2,
      r = 3.6 + fern() * 20;
    const x = cos(a) * r,
      z = sin(a) * r,
      y = H(x, z);
    if (y < -0.92) continue;
    const h = 0.17 + fern() * 0.43;
    for (let j = 0; j < 10; j++) {
      const theta = j * 2.4 + a,
        c = cos(theta),
        s = sin(theta),
        d = h * (0.42 + fern() * 0.66);
      const pt = (u, k) => [
        x + c * d * u * u - s * k * d * 0.08 * sin(pi * u),
        y - 0.04 + d * (1.86 * u - 1.13 * u * u) + 0.011 * (k === 0),
        z + s * d * u * u + c * k * d * 0.08 * sin(pi * u),
      ];
      for (let k of [-1, 1])
        for (let m = 0; m < 4; m++) {
          const u = m * 0.25,
            r = u + 0.25;
          for (const [i, l] of [
            [u, 0],
            [r, 0],
            [u, k],
            [u, k],
            [r, 0],
            [r, k],
          ]) {
            verts.push(...pt(i, l));
            const f = (0.12 + 0.83 * i) * (l === 0 ? 1 : 0.71);
            tints.push(0.19 * f, 0.36 * f, 0.062 * f);
          }
        }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(tints, 3));
  geo.computeVertexNormals();
  const clumps = new T.Mesh(
    geo,
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
  );
  clumps.receiveShadow = true;
  clumps.userData.response = 'fern';
  env.add(clumps);
}
function billows(scene, b, rand, region) {
  const c = document.createElement('canvas');
  c.width = c.height = 384;
  const ctx = c.getContext('2d'),
    pixels = ctx.createImageData(384, 384);
  function density(x, y) {
    let n = 0,
      f = 0.9;
    for (let k = 0; k < 7; k++) {
      n += (noise(x, y) - 0.45) * f;
      f *= 0.56;
      x = 2.065 * x + 3;
      y = 2.065 * y + 12;
    }
    return n;
  }
  for (let j = 0; j < 384; j++)
    for (let i = 0; i < 384; i++) {
      const x = i / 192 - 1,
        y = j / 192 - 1,
        r = hypot(x, y);
      const d = density(2.8 * x + 2, 2.8 * y - 2);
      const light = (d - 0.3 * y) * 0.46 + 0.53;
      const k = 4 * (i + 384 * j);
      pixels.data[k] = 215 * light;
      pixels.data[k + 1] = 226 * light;
      pixels.data[k + 2] = 246 * light;
      pixels.data[k + 3] = 255 * smooth(0.74 - r + d * 0.44, -0.2, 0.35) * (1 - smooth(r, 0.84, 1));
    }
  ctx.putImageData(pixels, 0, 0);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  const layers = [];
  for (let i = 0; i < 74; i++) {
    const a = i * 2.3999,
      r = 96 + rand() * 200;
    const mat = new T.SpriteMaterial({
      map,
      transparent: true,
      depthWrite: false,
      rotation: rand() * 0.7 - 0.35,
    });
    const s = new T.Sprite(mat);
    s.position.set(cos(a) * r, rand() * 58 - 45, sin(a) * r);
    s.scale.set(76 + rand() * 135, 52 + rand() * 84, 1);
    scene.add(s);
    layers.push(s);
  }
  let color = new T.Color(b.air).lerp(new T.Color(0xffffff), 0.48);
  if (region) color.lerp(new T.Color(region.cloud), 0.42);
  return {
    map,
    update(t, day, weather, pulse, cam) {
      layers.forEach((s, i) => {
        const a = i * 2.3999;

        s.material.color
          .copy(color)
          .multiplyScalar((0.12 + day * 0.99) * (1 + sin(a) * 0.17 - weather * 0.22) + pulse * 1.6);
        // Recycle distant billows in world space behind the haze.
        const dx = T.MathUtils.euclideanModulo(s.position.x - cam.position.x + 330, 660) - 330;
        const dz = T.MathUtils.euclideanModulo(s.position.z - cam.position.z + 330, 660) - 330;
        s.position.x = cam.position.x + dx;
        s.position.z = cam.position.z + dz;
        s.material.opacity = (0.68 + 0.19 * weather) * (1 - smooth(hypot(dx, dz), 240, 320));
        s.position.y = -16 + sin(t * 0.036 + i * 4.27) * 28 + cos(a * 3) * 13;
        s.material.rotation = 0.16 * sin(i + t * 0.064);
      });
    },
  };
}
function platform(env) {
  for (let i = 0; i < 3; i++) {
    const p = new T.Mesh(
      new T.CylinderGeometry(28 - i * 3, 26 - i * 3, 1, 72),
      new T.MeshStandardMaterial({ metalness: 0.46, roughness: 0.37, color: 0x475566 }),
    );
    p.position.y = -0.5 - i;
    p.receiveShadow = true;
    env.add(p);
  }
  for (const r of [4.8, 5.2, 14, 24, 27.4]) {
    const o = new T.Mesh(
      new T.TorusGeometry(r, 0.052, 5, 144),
      new T.MeshBasicMaterial({ color: r < 10 ? 0x9beaff : 0xced7d9 }),
    );
    o.rotation.x = pi / 2;
    env.add(o);
  }
  for (let i = 0; i < 36; i++) {
    const a = (2 * pi * i) / 36;
    let rail = new T.Mesh(
      new T.CylinderGeometry(0.068, 0.097, 1.14, 8),
      new T.MeshStandardMaterial({ color: 0xb0c4d6 }),
    );
    rail.position.set(26.9 * cos(a), 0.55, 26.9 * sin(a));
    rail.castShadow = true;
    env.add(rail);
    let s = flare('#ffbd65', 1, 1);
    s.position.copy(rail.position);
    s.position.y = 1.15;
    env.add(s);
  }
  const rail = new T.Mesh(
    new T.TorusGeometry(26.9, 0.054, 6, 144),
    new T.MeshStandardMaterial({ color: 0x99aab9 }),
  );
  rail.position.y = 1.11;
  rail.rotation.x = pi / 2;
  env.add(rail);
}
function stations(env) {
  const base = new T.Group();
  env.add(base);
  platform(base);
  // The local station retains its railings, lamps and pad markings.
  // The surrounding stations are instanced out to the horizon.
  const deck = new T.InstancedMesh(
    new T.CylinderGeometry(28, 22, 3, 48),
    new T.MeshStandardMaterial({ color: 0x48586b, metalness: 0.5, roughness: 0.37 }),
    8,
  );
  const markers = new T.InstancedMesh(
    new T.TorusGeometry(27, 0.43, 5, 48),
    new T.MeshBasicMaterial({ color: 0x9beaff }),
    8,
  );
  env.add(deck, markers);
  let cx, cz;
  const transform = new T.Object3D();
  return (x, z) => {
    const i = Math.round(x / 480),
      j = Math.round(z / 480);
    if (i === cx && j === cz) return;
    cx = i;
    cz = j;
    base.position.set(480 * i, 0, 480 * j);
    let n = 0;
    for (let a = i - 1; a <= i + 1; a++)
      for (let d = j - 1; d <= j + 1; d++) {
        if (a === i && d === j) continue;
        transform.position.set(a * 480, -1.5, d * 480);
        transform.rotation.x = 0;
        transform.updateMatrix();
        deck.setMatrixAt(n, transform.matrix);
        transform.position.y = 0.4;
        transform.rotation.x = Math.PI / 2;
        transform.updateMatrix();
        markers.setMatrixAt(n++, transform.matrix);
      }
    deck.instanceMatrix.needsUpdate = markers.instanceMatrix.needsUpdate = true;
    deck.boundingSphere = markers.boundingSphere = null;
  };
}
function birds(env) {
  const wildlife = new T.Group();
  env.add(wildlife);
  const flock = [];
  for (let i = 0; i < 13; i++) {
    const group = new T.Group(),
      mat = new T.MeshLambertMaterial({ color: 0x28323c, side: T.DoubleSide });
    group.userData.collectible = { label: 'Lake bird', radius: 0.72, offset: 0 };
    const core = new T.Mesh(new T.SphereGeometry(0.1, 12, 8), mat);
    core.scale.set(1, 0.75, 2.6);
    group.add(core);
    for (let sign of [-1, 1]) {
      const wing = new T.BufferGeometry();
      wing.setAttribute(
        'position',
        new T.Float32BufferAttribute(
          [
            0,
            0,
            -0.15,
            sign * 0.82,
            0.1,
            0.15,
            sign * 0.33,
            0,
            0.14,
            0,
            0,
            -0.15,
            sign * 0.33,
            0,
            0.14,
            0,
            0,
            0.12,
          ],
          3,
        ),
      );
      wing.computeVertexNormals();
      group.add(new T.Mesh(wing, mat));
    }
    wildlife.add(group);
    flock.push(group);
  }
  return {
    wildlife,
    fly(t) {
      flock.forEach((g, i) => {
        if (g.userData.captured || g.userData.capturing) return;
        const a = t * 0.14 + i * 0.29;
        g.position.set(20 * cos(a) + i - 6, 13 + 3 * sin(a * 2.3) + i * 0.5, 16 * sin(a) - 12);
        g.rotation.y = -a;
        g.children[1].rotation.z = 0.46 * sin(t * 5 + i);
        g.children[2].rotation.z = -g.children[1].rotation.z;
      });
    },
  };
}
export function siteScene(b, ship, era = 'lake', frame = null) {
  const region = frame ? regionInfo(b, frame, tex) : null;
  const openWater = region?.water && !region.shore;
  const city = !region && b.i === 0 && era !== 'lake' && era !== 'jehol';
  const early = !region && b.i === 0 && era === 'jehol';
  const bins = new Map();
  function remember(x, z, r, h) {
    for (let i = Math.floor((x - r) / 8); i <= Math.floor((x + r) / 8); i++)
      for (let j = Math.floor((z - r) / 8); j <= Math.floor((z + r) / 8); j++) {
        const id = i * 1024 + j;
        if (!bins.has(id)) bins.set(id, []);
        bins.get(id).push([x, z, r * r, h]);
      }
  }
  const earth = b.i === 0,
    empty = b.weather === 'Vacuum',
    rand = random(region?.seed ?? 37 + b.i),
    baseH = region ? regionTerrain(b, region) : landscape(b, heightMap(b), city);
  const craters = craterField(b, region, city, baseH);
  const H = craters?.H ?? baseH;
  const env = new T.Scene(),
    sky = skyDome(b),
    amb = new T.HemisphereLight(0xd1dfff, 0x8e776e, 1),
    key = new T.DirectionalLight(0xffefd2, 2.6);
  env.add(sky, amb, key, key.target);
  env.fog = new T.FogExp2(0xc5d6e8, 0.0028);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  Object.assign(key.shadow.camera, {
    left: -32,
    right: 32,
    top: 32,
    bottom: -32,
    near: 2,
    far: 720,
  });
  key.shadow.normalBias = 0.018;
  key.shadow.bias = -0.00017;
  const tracks = b.giant || openWater ? null : groundTracks(b, region, city, H);
  const move = b.giant
    ? stations(env)
    : openWater
      ? () => {}
      : surface(b, H, env, rand, city, remember, region, tracks, craters);
  move(0, 0);
  let water, normals, foliage;
  const bank = b.giant ? billows(env, b, rand, region) : null;
  if (earth || openWater) {
    if (region?.broadleaf) groundCover(env, H, rand);
    else if (!region || region.trees) foliage = plants(env, H, rand, remember, !city && !early);
    const buf = new Uint8Array(256 * 256 * 4);
    for (let i = 0; i < buf.length; i += 4) {
      const x = (((i / 4) % 256) * pi) / 128,
        z = (Math.floor(i / 1024) * pi) / 128;
      buf[i] =
        127 + 21 * sin(13 * x + 4 * z + 2 * sin(3 * z)) + 8 * cos(31 * z + 53 * x) + rand() * 9 - 4;
      buf[i + 1] =
        127 + 18 * cos(17 * z + 6 * x + 3 * sin(6 * x)) + 9 * cos(29 * x - 44 * z) + rand() * 9 - 4;
      buf[i + 2] = 242;
      buf[i + 3] = 255;
    }
    normals = new T.DataTexture(buf, 256, 256);
    normals.wrapS = normals.wrapT = T.RepeatWrapping;
    normals.minFilter = normals.magFilter = T.LinearFilter;
    normals.needsUpdate = true;
    water = new Water(new T.PlaneGeometry(4200, 4200), {
      textureWidth: 512,
      textureHeight: 512,
      waterNormals: normals,
      sunColor: 0xfff9dc,
      waterColor: 0x164753,
      distortionScale: 1.65,
      fog: true,
    });
    if (openWater || region?.shore) {
      // Two travelling swell directions break up the repeated normal tile.
      water.material.fragmentShader = water.material.fragmentShader
        .replace(
          'vec4 noise = getNoise( worldPosition.xz * size );',
          `vec2 sea = worldPosition.xz;
        vec2 chop = texture2D(normalSampler, sea*.009+time*.003).xy-.5;
        vec2 warp = texture2D(washTile,sea*.0045+time*vec2(.0008,-.0013)).rr;
        warp.y = texture2D(washTile,sea.yx*.017+time*vec2(-.006,.002)).r;
        vec2 flow = sea + 3.*chop + vec2(sin(.38*sea.y), cos(.51*sea.x)) + 1.32*warp;
        vec2 swell = vec2(sin(dot(flow,vec2(.33,.71))-time*1.8),
                          sin(dot(flow,vec2(-.87,.18))-time*2.3));
        vec4 noise = getNoise(sea*2.8+swell*.49);
        noise.xy += swell*.022+(warp-.5)*.047;`,
        )
        .replace('float rf0 = 0.3;', 'float rf0 = .067;')
        .replace(
          'vec3 outgoingLight = albedo;',
          `vec3 outgoingLight = albedo;
         vec3 depth = waterColor*(.17+.49*theta);
         outgoingLight = mix(outgoingLight,depth,.48*smoothstep(.03,.35,theta));
         float foam = smoothstep(2.03,2.55,swell.x+swell.y+noise.r*4.+chop.x*2.);
         outgoingLight += sunColor*(.26*foam + .11*specularLight);`,
        );
    }
    // Water's stock material responds only to the Sun. Add the moving
    // searchlight in the same view space as Three's spot-light uniforms.
    water.material.fragmentShader = water.material.fragmentShader.replace(
      'vec3 outgoingLight = albedo;',
      `vec3 outgoingLight = albedo;
       #if NUM_SPOT_LIGHTS > 0
         vec3 posView = (viewMatrix * worldPosition).xyz;
         vec3 normView = mat3(viewMatrix) * surfaceNormal;
         vec3 viewDir = normalize(-posView);
         for (int i=0; i<NUM_SPOT_LIGHTS; i++) {
           IncidentLight beam;
           getSpotLightInfo(spotLights[i],posView,beam);
           float incidence = max(0., dot(beam.direction,normView));
           float spec = pow(max(0.,dot(reflect(-beam.direction,normView), viewDir)),65.);
           vec3 scatter = beam.color*incidence*vec3(.011,.036,.052);
           outgoingLight += scatter/(1.+1.6*scatter)+beam.color*incidence*.34*spec;
         }
       #endif`,
    );
    water.rotation.x = -pi / 2;
    water.position.y = -1.15;
    env.add(water);
  }
  const wash = downwash(env, b, region, city, water);
  const regions = b.giant || openWater ? null : countryside(env, b, baseH, era, foliage, region);
  regions?.update(0, 0, 1);
  const experience = city
    ? china(env, H, random(975), era)
    : early
      ? cretaceous(env, H, random(830))
      : null;
  const { wildlife, fly, species } =
    !earth && !openWater
      ? alienLife(env, b, H, rand)
      : early || region
        ? { wildlife: new T.Group(), fly: () => {} }
        : birds(env);
  const air = atmosphere(env, b, region, water);
  const splashes = water ? waterImpacts(env, water) : null;
  const shelf =
    earth && water && (openWater || region?.shore) && abs(frame.lat) <= 30
      ? shallows(env, water, H)
      : null;
  const blasts = blastField(env, b);
  // A pair of lights illuminates the real landing surface below the emitters.
  const spill = [-1, 1].map(() => new T.PointLight(0xffffff, 2.45, 4.3, 2));
  env.add(...spill);
  const torch = new T.SpotLight(0xfff4e5, 0, 96, 0.34, 0.9, 1.35);
  const handSpill = new T.PointLight(0xffeddc, 0, 7);
  env.add(torch, torch.target, handSpill);
  const globe =
    b.i === 1 && (!frame || abs(frame.lon) < 90)
      ? new T.Mesh(
          new T.SphereGeometry(24, 64, 32),
          new T.MeshBasicMaterial({ map: texture('earth') }),
        )
      : null;
  if (globe) {
    globe.position.set(130, 127, -470);
    env.add(globe);
  }
  // Bound the city probe before roughness filtering. Non-finite highlights
  // from a single nearby facade can otherwise darken the whole sky lookup.
  const localMap = new T.WebGLCubeRenderTarget(96, {
    type: city ? T.UnsignedByteType : T.HalfFloatType,
  });
  const eyeProbe = new T.CubeCamera(0.09, 2300, localMap);
  const lake = new T.MeshBasicMaterial({ color: 0x21435c });
  const rotation = new T.Quaternion();
  let probeTime = -Infinity,
    elapsed = 0;
  let previous = -1,
    weatherAt = null;
  const subjects = [];
  const state = {
    species,
    registerSubject(root) {
      subjects.push(root);
      state.tractor.register(root);
    },
    unregisterSubject(root) {
      const i = subjects.indexOf(root);
      if (i >= 0) subjects.splice(i, 1);
      state.tractor.unregister(root);
    },
    scare: null,
    // Coarse body volumes are used for the sight line only. Shots startle
    // wildlife and stop here without digging up the ground behind it.
    creatureHit(origin, ray, limit) {
      const trace = new T.Ray(origin, ray),
        sphere = new T.Sphere(),
        point = V();
      let hit = null;
      for (const actor of subjects) {
        if (actor.userData.inTransit || actor.userData.captured || actor.userData.capturing)
          continue;
        let visible = true;
        for (let p = actor; p; p = p.parent)
          if (!p.visible) {
            visible = false;
            break;
          }
        if (!visible) continue;
        const body = actor.userData.collectible;
        actor.getWorldPosition(sphere.center);
        sphere.center.y += body.offset ?? 0;
        sphere.radius = body.radius ?? 0.8;
        if (!trace.intersectSphere(sphere, point)) continue;
        const d = origin.distanceTo(point);
        if (d >= limit) continue;
        limit = d;
        hit = {
          kind: 'creature',
          point: point.clone(),
          normal: point.clone().sub(sphere.center).normalize(),
        };
      }
      return hit;
    },
    city,
    era,
    regionName: region?.name,
    openWater,
    isWater: (x, z) => (earth || openWater) && H(x, z) < -1.15,
    prepare(x, z) {
      move(x, z);
      regions?.update(x, z, 1);
    },
    buildingHit(origin, ray, limit) {
      const centre = experience?.buildingHit?.(origin, ray, limit);
      const range = centre ? centre.point.distanceTo(origin) : limit;
      const remote = regions?.buildingHit?.(origin, ray, range);
      if (remote) remote.district = true;
      return remote || centre || null;
    },
    // Called at pulse arrival. The same site owns the altered terrain,
    // structural clearance and lingering effects after the cannon cools.
    impact(hit) {
      state.scare = { point: hit.point.clone(), age: 0 };
      if (hit.kind === 'creature') return true;
      if (hit.kind === 'water') {
        splashes?.impact(hit);
      } else if (hit.kind === 'building') {
        const source = hit.district ? regions : experience;
        const structure = source?.damage?.(hit);
        if (!structure) return false;
        blasts.explode(hit, structure);
      } else if (hit.kind === 'ground' || hit.kind === 'sand') {
        if (!craters?.impact(hit)) return false;
        blasts.eject(hit);
      } else return false;
      return true;
    },
    clearance(x, z, ignoreBuildings = false) {
      let high = regions?.clearance(x, z, ignoreBuildings) || 0;
      if (abs(x) > 180 || abs(z) > 180) return high;
      high = Math.max(high, experience?.clearance(x, z, ignoreBuildings) || 0);
      const near = bins.get(Math.floor(x / 8) * 1024 + Math.floor(z / 8));
      if (near)
        for (const [a, c, r, h] of near)
          if ((a - x) ** 2 + (c - z) ** 2 < r) high = Math.max(high, h);
      return high;
    },
    craft: ship,
    setCraft(index, current) {
      state.craft = current;
      for (const lamp of spill) lamp.color.set(ships[index][2]);
      spill.forEach((l, j) =>
        l.position.set((j ? 1 : -1) * (index === 1 ? 1.04 : 0.87), 0.37, index === 1 ? 1.14 : 0.38),
      );
      previous = -1;
    },
    reflect(renderer, current) {
      // Glossy hulls turn in the last captured surroundings every frame.
      // Refresh that illumination when the craft moves into a different view.
      const age = elapsed - probeTime;
      const distance = eyeProbe.position.distanceTo(current.position);
      const relocated =
        distance > 140 ||
        (age > 0.45 && (distance > 4 || rotation.angleTo(current.quaternion) > 0.44)) ||
        (age > 1.1 && distance > 0.65);
      if (
        previous >= 0 &&
        !relocated &&
        Math.abs(state.phase - previous) < 0.012 &&
        state.weather === weatherAt
      )
        return;
      const visible = current.visible;
      const auto = renderer.shadowMap.autoUpdate;
      const material = water?.material,
        drawWater = water?.onBeforeRender;
      try {
        // Do not reflect the previous orbital cube, self, or another live water pass.
        current.visible = false;
        env.environment = null;
        if (water) {
          water.material = lake;
          water.onBeforeRender = () => {};
        }
        renderer.shadowMap.autoUpdate = false;
        eyeProbe.position.copy(current.position);
        eyeProbe.update(renderer, env);
        previous = state.phase;
        probeTime = elapsed;
        rotation.copy(current.quaternion);
        weatherAt = state.weather;
      } finally {
        current.visible = visible;
        env.environment = localMap.texture;
        if (water) {
          water.material = material;
          water.onBeforeRender = drawWater;
        }
        renderer.shadowMap.autoUpdate = auto;
      }
    },
    env,
    b,
    H,
    wildlife,
    weather: !earth && !empty,
    snow: false,
    phase: earth ? 0.36 : 0.36,
    auto: true,
    eye: V(0, 1.7, 7),
    torch: false,
  };
  const tone = new T.Color(b.air),
    u = sky.material.uniforms;
  state.update = (dt, t, cam) => {
    elapsed += dt;
    if (state.auto) state.phase = (state.phase + dt / 330) % 1;
    const a = (state.phase - 0.25) * 2 * pi,
      sun = V(-cos(a), sin(a), -0.73).normalize(),
      day = smooth(sun.y, -0.19, 0.19),
      stormy = state.weather ? 1 : 0;
    const sunset = 1 - smooth(abs(sun.y), 0, 0.35),
      pulse = b.giant && stormy ? Math.pow(Math.max(0, cos(t * 0.71)), 150) * 0.48 : 0;
    // Widen the shadow frustum with altitude. Aim it at the ground below
    // the pilot; aiming at the airborne camera loses all surface shadows.
    const below = b.giant
      ? 0
      : Math.max(earth || openWater ? -1.15 : -Infinity, H(cam.position.x, cam.position.z));
    const altitude = Math.max(0, cam.position.y - below);
    const extent = altitude > 70 ? 157 : altitude > 32 ? 106 : altitude > 9 ? 68 : 32;
    if (key.shadow.camera.right !== extent) {
      Object.assign(key.shadow.camera, {
        left: -extent,
        right: extent,
        top: extent,
        bottom: -extent,
        far: 720,
      });
      key.shadow.camera.updateProjectionMatrix();
      key.shadow.normalBias = extent * 0.00065;
    }
    key.target.position.set(cam.position.x, below, cam.position.z);
    key.position.copy(key.target.position).addScaledVector(sun, extent > 32 ? 315 : 100);
    key.intensity = day * (empty ? 3.85 : 2.68) * (1 - 0.48 * stormy);
    key.color.set(0xfff1dc).lerp(new T.Color(0xff9042), sunset * 0.88);
    amb.intensity = (empty ? 0.24 : 1.04) * (0.09 + day) + pulse;
    // A small lateral offset keeps the handheld light anchored below eye
    // height. The spot follows the camera and throws a pool onto the path.
    torch.intensity = handSpill.intensity = 0;
    if (state.torch && !state.local?.active && state.torchSettings !== null) {
      const { gain, size } = beamOptics(state.torchSettings);
      torch.position.set(0.18, -0.25, -0.16).applyQuaternion(cam.quaternion).add(cam.position);
      torch.target.position.set(0, -0.11, -1).applyQuaternion(cam.quaternion).add(torch.position);
      torch.angle = 0.078 + size * 0.84;
      torch.intensity = 1640 * gain;
      handSpill.position.copy(torch.position);
      handSpill.intensity = 17 * gain;
    }
    const high = u.high.value,
      low = u.low.value;
    high
      .copy(tone)
      .multiplyScalar(0.46 * day)
      .add(new T.Color(0x040814));
    low
      .copy(tone)
      .lerp(new T.Color(0xffffff), 0.61)
      .lerp(new T.Color(0xff8341), sunset * 0.78)
      .multiplyScalar(0.011 + day * 0.9);
    high.lerp(new T.Color(0x222c43), stormy * 0.51 * day);
    low.multiplyScalar(1 - stormy * 0.34);
    if (empty) {
      high.set(0x000000);
      low.set(0x000000);
    }
    if (pulse) low.addScalar(pulse);
    sky.position.copy(cam.position);
    u.light.value = day;
    u.time.value = t;
    u.sun.value.copy(sun);
    state.sun = sun;
    u.overcast.value = stormy;
    env.fog.color.copy(low);
    env.fog.density = empty
      ? 0.00018
      : (b.i === 3 ? 0.018 : 0.0032) + stormy * (b.i === 4 ? 0.0045 : 0.003);
    env.environmentIntensity = 0.21 + 0.46 * day;
    for (const [j, light] of spill.entries()) {
      const f = state.craft,
        a = f.rotation.y,
        x = (j ? 1 : -1) * (f.name === 'Kestrel' ? 1.04 : 0.87),
        z = f.name === 'Kestrel' ? 1.14 : 0.38;
      light.position.set(
        f.position.x + cos(a) * x + sin(a) * z,
        f.position.y - 0.24,
        f.position.z + cos(a) * z - sin(a) * x,
      );
    }
    move(cam.position.x, cam.position.z);
    regions?.update(cam.position.x, cam.position.z, day);
    if (globe) globe.position.copy(cam.position).add(V(130, 127, -470));
    experience?.update(dt, t, day, state);
    wash?.update(dt, state, day, spill[0].color);
    tracks?.update(dt, state);
    craters?.update(dt);
    splashes?.update(dt, state, day);
    blasts.update(dt, state, day, cam);
    if (water) {
      water.position.x = cam.position.x;
      water.position.z = cam.position.z;
      const m = water.material.uniforms;
      shelf?.update(dt, t, cam, day);
      m.time.value = t;
      m.sunDirection.value.copy(sun);
      m.waterColor.value
        .set(!earth ? (b.i === 11 ? 0xa34539 : 0x298ab0) : openWater ? 0x08597e : 0x0f7392)
        .multiplyScalar(0.03 + day);
      m.sunColor.value.copy(key.color).multiplyScalar(day);
    }
    air(dt, state, cam, day);
    bank?.update(t, day, stormy, pulse, cam);
    fly(t, dt, day, state);
    updateObjects(dt, t, state);
    updatePeople(dt, t, state);
    state.field?.step(dt, t, day);
    if (state.scare && (state.scare.age += dt) > 4) state.scare = null;
    response.update(dt, state);
    regions?.collapseStep?.(dt);
  };
  state.dispose = () => {
    state.field?.dispose();
    state.tractor.dispose();
    env.remove(state.craft);
    experience?.dispose?.();
    wash?.dispose();
    tracks?.dispose();
    craters?.dispose();
    shelf?.dispose();
    splashes?.dispose();
    blasts.dispose();
    response.dispose();
    key.shadow.dispose();
    localMap.dispose();
    lake.dispose();
    normals?.dispose();
    regions?.dispose();
    foliage?.pineTex.dispose();
    bank?.map.dispose();
    const mats = new Set(),
      geos = new Set();
    env.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (o.geometry && !o.isSprite) geos.add(o.geometry);
      if (o.material) mats.add(o.material);
    });
    mats.forEach((m) => m.dispose());
    geos.forEach((g) => g.dispose());
    water?.material.uniforms.mirrorSampler.value?.renderTarget?.dispose();
  };
  tracks?.installPaving(env);
  craters?.installScene(env);
  keepSurfaceDetail(env);
  const response = proximityResponse(env);
  // Populate once before registration so steering, aiming and the sweep see
  // the same actors. Loose props do not intercept shots intended for terrain.
  const context = { era, region, city, early, openWater, wildlife };
  const updateObjects = scatterObjects(env, b, H, context);
  updateObjects(0, 0, state);
  const updatePeople = expeditionCrew(env, b, H, context);
  updatePeople(0, 0, state);
  env.traverse((o) => {
    if (o.userData.collectible && !o.userData.collectible.item) subjects.push(o);
  });
  state.subjects = subjects;
  state.tractor = tractorField(env);
  env.add(ship);
  return state;
}
