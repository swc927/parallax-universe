import * as T from 'three';
import { noise, hash } from './horizon.js';

const { floor, min, hypot } = Math;
const smooth = T.MathUtils.smoothstep;
const limit = 32;
const width = 128,
  rows = 144;
const address = (x, z) => (x & 127) + ((z & 127) << 7);

// Share a 4 m spatial index between the CPU height query and the shader.
// Buckets wrap but centres are absolute. Extra rows hold chains for overlaps
// and distant collisions, plus a timestamp for each of the 32 retained bowls.
const lookup = `
uniform highp sampler2D impactMap;
uniform float impactTime;
uniform bool impactActive;
vec4 craterAt(vec2 p){
  vec4 best = vec4(0.);
  float nearest = 2.72;
  ivec2 cell = ivec2(floor(p*.25)) & ivec2(127);
  for(int i=0; i<32; i++){
    vec4 record = texelFetch(impactMap,cell,0);
    if(record.z==0.)break;
    vec2 offset = p-record.xy;
    float ratio=dot(offset,offset)/(record.z*record.z);
    if(ratio<nearest){nearest=ratio;best=record;}
    int next=int(record.w)>>5;
    if(next==0)break;
    cell=ivec2(next&127,next>>7);
  }
  return best;
}
// Distance between the nearest two fractured plates, jittered at two scales.
float fracture(vec2 point){
  vec2 cell=floor(point), p=fract(point);
  vec2 pair=vec2(4.);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 off=vec2(float(x),float(y));
    vec3 h=fract((cell+off).xyx*vec3(.1031,.103,.0973));
    h+=dot(h,h.yzx+33.33);
    vec2 drift=fract((h.xx+h.yz)*h.zy);
    vec2 q=off+.07+.86*drift-p;
    float d=dot(q,q);
    pair=vec2(min(pair.x,d),min(pair.y,max(pair.x,d)));
  }
  return pair.y-pair.x;
}
`;

// Preserve the underlying terrain grain. The exposed inner wall is darker
// and vitrified, the rim contains ash and the radial spray breaks into streaks.
const mineral = `
if(impactActive){
  vec4 hit=craterAt(impactPoint.xz);
  if(hit.z>0.){
    vec2 offset=impactPoint.xz-hit.xy;
    vec2 axis=offset/max(.001,length(offset));
    float angle=atan(offset.y,offset.x+.00001);
    float phase=dot(hit.xy,vec2(.09,.16));
    float radial=length(offset)/hit.z*(1.+.087*sin(5.*angle+phase)+.053*sin(9.*angle-phase));
    vec3 grain=texture2D(map,impactPoint.xz*.37).rgb;
    vec3 grit=texture2D(map,impactPoint.xz*1.38).rgb;
    float lumps=texture2D(map,axis*1.97+radial*.24).g;
    float g=clamp((dot(grain+grit,vec3(.45))+.19)*.9,.12,1.);
    float rays=sin(67.*axis.x+32.*axis.y+radial*2.)*.34+
               sin(139.*axis.y-73.*axis.x+radial*1.3)*.2;
    float r=radial
            +.15*(g-.47)+.23*(lumps-.18)+.1*rays;
    float ash=smoothstep(.58,.97,r)*(1.-smoothstep(1.,1.3,r));
    float dirt=(1.-smoothstep(.95,1.54,r-.13*rays))*(.42+.29*g+.24*rays);
    float bowl=1.-smoothstep(.64,1.01,r);
    float toe=smoothstep(.92,1.11,r)*(1.-smoothstep(1.12,1.49,r+.25*rays));
    diffuseColor.rgb*=1.-.75*dirt-.32*toe;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.26,.185,.13)*(.25+1.1*g),ash*.78);
    vec3 ore=vec3(.026,.017,.014)*(.31+g)*(1.+r*1.16);
    diffuseColor.rgb=mix(diffuseColor.rgb,ore+grit*.04,bowl);
    diffuseColor.rgb*=.51+.49*smoothstep(.47,.87,r);
    roughnessFactor=mix(roughnessFactor,.52+g*.33,bowl);
    float age=impactTime-texelFetch(impactMap,ivec2(int(hit.w)&31,143),0).x;
    float glow=1.-smoothstep(.06,4.7,age);
    if(r<1.36){
      vec2 p=offset*1.74+vec2(sin(offset.y*8.),sin(offset.x*6.))*.056;
      float fault=fracture(p+grain.rg*.11+grit.gr*.039);
      float divide=1.-smoothstep(.009,.067,fault);
      float pebble=1.-smoothstep(.009,.043,fracture(p*2.6+grit.rg*.16));
      float fissure=(divide+pebble*.44)*(.42+1.36*g);
      float shatter=max(bowl,ash);
      diffuseColor.rgb*=1.-shatter*min(.7,.44*fissure);
      float heat=glow*glow*bowl;
      float core=1.-smoothstep(.02,.52,r);
      totalEmissiveRadiance+=vec3(1.,.147,.011)*heat*
        ((1.32+1.62*core)*fissure+.059*core+.027);
    }
  }
}
`;

export function craterField(b, region, city, baseH) {
  if (b.giant || (region?.water && !region.shore)) return null;
  const earth = b.i === 0;
  let rocks;
  const chips = 108;
  const color = new T.Color(),
    matrix = new T.Object3D();
  const tint =
    region?.ice || b.i === 14
      ? 0x98abba
      : b.i === 4
        ? 0x9b6249
        : region?.sand
          ? 0xb8895b
          : 0x827265;
  const marks = [],
    listeners = [],
    changes = [];
  const data = new Float32Array(width * rows * 4);
  const map = new T.DataTexture(data, width, rows, T.RGBAFormat, T.FloatType);
  map.needsUpdate = true;
  const uniforms = {
    impactMap: { value: map },
    impactTime: { value: 0 },
    impactActive: { value: false },
  };
  function reindex() {
    data.fill(0);
    let free = width * width;
    for (let s = 0; s < marks.length; s++) {
      const { x, z, r, born } = marks[s];
      data[(width * (rows - 1) + s) * 4] = born;
      const span = r * 1.66;
      for (let j = floor((z - span) / 4); j <= floor((z + span) / 4); j++)
        for (let i = floor((x - span) / 4); i <= floor((x + span) / 4); i++) {
          const head = address(i, j) * 4;
          let next = 0;
          if (data[head + 2]) {
            next = free++;
            data.copyWithin(next * 4, head, head + 4);
          }
          data[head] = x;
          data[head + 1] = z;
          data[head + 2] = r;
          data[head + 3] = s + limit * next;
        }
    }
    map.needsUpdate = true;
    uniforms.impactActive.value = marks.length > 0;
  }
  function H(x, z) {
    const base = baseH(x, z);
    if (!marks.length || (earth && base <= -1.15)) return base;
    let k = address(floor(x / 4), floor(z / 4)) * 4;
    let index = 0,
      nearest = 2.72,
      r = 0;
    while (data[k + 2]) {
      const dx = x - data[k],
        dz = z - data[k + 1],
        size = data[k + 2];
      const metric = (dx * dx + dz * dz) / (size * size);
      if (metric < nearest) {
        index = k;
        nearest = metric;
        r = size;
      }
      k = 4 * (data[k + 3] >> 5);
      if (!k) break;
    }
    if (!r) return base;
    const variation = noise(x * 1.47, z * 1.47);
    const phase = data[index] * 0.09 + data[index + 1] * 0.16;
    const angle = Math.atan2(z - data[index + 1], x - data[index]);
    const warp = 1 + 0.087 * Math.sin(5 * angle + phase) + 0.053 * Math.sin(9 * angle - phase);
    const radial = Math.sqrt(nearest) * warp * (1 + 0.1 * (noise(x * 0.65, z * 0.65) - 0.5));
    const rim = smooth(radial, 0.64, 0.976) * (1 - smooth(radial, 0.976, 1.37));
    const recess = 1 - smooth(radial, 0.1, 0.92);
    const cut = r * (rim * (0.086 + 0.151 * variation) - recess * (0.336 + 0.037 * variation));
    // The lake is a plane under the entire map. Taper the excavation near
    // the shoreline to avoid creating isolated ponds and false water hits.
    return earth
      ? base + cut * smooth(base, -1.15, -0.15) * min(1, (base + 1.15) / (0.374 * r))
      : base + cut;
  }
  H.onCrater = (fn) => listeners.push(fn);
  H.revision = 0;
  H.shift = (x, z) =>
    data[address(floor(x / 4), floor(z / 4)) * 4 + 2] ? H(x, z) - baseH(x, z) : 0;
  // Rebuild only the fragments whose supporting ground changed. Sample the
  // two actual terrain triangles rather than a sharper continuous height.
  function scatter() {
    if (!rocks) return;
    let total = 0;
    for (const q of marks) {
      if (changes.some((m) => hypot(m.x - q.x, m.z - q.z) < 1.75 * (m.r + q.r))) {
        const seed = hash(floor(q.x * 8), floor(q.z * 8)) * 1e6;
        q.stones = [];
        for (let i = 0; i < chips; i++) {
          const a = hash(seed, i) * Math.PI * 2;
          const r = q.r * (0.78 + 0.58 * hash(i, seed + 2) + 0.34 * hash(seed, i + 931) ** 8);
          const x = q.x + Math.cos(a) * r,
            z = q.z + Math.sin(a) * r;
          const u = floor(x * 2) * 0.5,
            v = floor(z * 2) * 0.5;
          const dx = (x - u) * 2,
            dz = (z - v) * 2;
          const y1 = H(u + 0.5, v),
            y2 = H(u, v + 0.5);
          const y =
            dx + dz <= 1
              ? H(u, v) * (1 - dx - dz) + y1 * dx + y2 * dz
              : H(u + 0.5, v + 0.5) * (dx + dz - 1) + y1 * (1 - dz) + y2 * (1 - dx);
          if (earth && y < -1.15) continue;
          const size = ((0.041 + 0.255 * hash(seed + 7, i) ** 3) * q.r) / r;
          matrix.position.set(x, y - 0.08 * size, z);
          matrix.rotation.set(i * 3.13, a, i * 0.73);
          matrix.scale.set(
            size,
            size * (0.36 + 0.41 * hash(i, 10)),
            size * (0.51 + 0.65 * hash(i, 21)),
          );
          matrix.updateMatrix();
          q.stones.push([matrix.matrix.clone(), 0.21 + 1.16 * hash(seed + 121, i) ** 2]);
        }
      }
      for (const [pose, luminance] of q.stones) {
        rocks.setMatrixAt(total, pose);
        rocks.setColorAt(total++, color.setHex(tint).multiplyScalar(luminance));
      }
    }
    rocks.visible = !!total;
    rocks.count = total;
    rocks.instanceMatrix.needsUpdate = true;
    if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
    rocks.boundingSphere = null;
  }
  function impact(hit) {
    if (!hit?.point || (hit.kind !== 'ground' && hit.kind !== 'sand')) return false;
    const { x, z } = hit.point;
    if (!Number.isFinite(x + z) || (earth && baseH(x, z) <= -1.15)) return false;
    const old = marks.findIndex((q) => hypot(q.x - x, q.z - z) < q.r * 0.64);
    const prior = old >= 0 ? marks.splice(old, 1)[0] : null;
    if (marks.length === limit) changes.push(marks.shift());
    const r = prior
      ? min(5.1, prior.r + 0.51)
      : (hit.kind === 'sand' ? 3.63 : 3.19) + 0.32 * hash(floor(x * 5), floor(z * 5));
    const mark = { x: prior?.x ?? x, z: prior?.z ?? z, r, born: uniforms.impactTime.value };
    marks.push(mark);
    changes.push(mark);
    reindex();
    scatter();
    H.revision++;
    for (const changed of changes)
      for (const fn of listeners) fn(changed.x, changed.z, changed.r * 1.66);
    changes.length = 0;
    return true;
  }

  function install(material, kind = 'land') {
    const prior = material.onBeforeCompile;
    const key = material.customProgramCacheKey() + '-impact-' + kind;
    material.customProgramCacheKey = () => key;
    material.onBeforeCompile = function (shader, renderer) {
      prior.call(this, shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader =
        'varying vec3 impactPoint;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `#include <project_vertex>
        vec4 hitVertex=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          hitVertex=instanceMatrix*hitVertex;
        #endif
        impactPoint=(modelMatrix*hitVertex).xyz;`,
        );
      shader.fragmentShader = 'varying vec3 impactPoint;\n' + lookup + shader.fragmentShader;
      if (kind === 'cover') {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
          #include <color_fragment>
          if(impactActive){
            vec4 hit=craterAt(impactPoint.xz);
            if(hit.z>0.&&length(impactPoint.xz-hit.xy)<hit.z*1.16)discard;
          }`,
        );
        return;
      }
      const surface =
        kind === 'land'
          ? mineral
          : `
        if(impactPoint.y<.06 && impactPoint.y>-.15){
          if(impactActive){
            vec4 h=craterAt(impactPoint.xz);
            if(h.z>0. && length(impactPoint.xz-h.xy)<h.z*.84)discard;
          }
          ${mineral}
        }`;
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\n' + surface,
      );
    };
  }
  function installScene(env) {
    rocks = new T.InstancedMesh(
      new T.IcosahedronGeometry(1, 0),
      new T.MeshStandardMaterial({ flatShading: true, roughness: 0.9 }),
      chips * limit,
    );
    rocks.name = 'Excavated fragments';
    rocks.visible = false;
    rocks.castShadow = rocks.receiveShadow = true;
    env.add(rocks);
    const seen = new Set();
    env.traverse((mesh) => {
      const m = mesh.material;
      if (!m || seen.has(m)) return;
      if (city && m.isMeshStandardMaterial && m.customProgramCacheKey().startsWith('stone-slab')) {
        install(m, 'paving');
        seen.add(m);
      }
      if (['grass', 'fern'].includes(mesh.userData.response)) {
        install(m, 'cover');
        seen.add(m);
      }
    });
  }
  function dispose() {
    map.dispose();
    marks.length = listeners.length = 0;
  }
  return {
    H,
    impact,
    install,
    installScene,
    dispose,
    update(dt) {
      uniforms.impactTime.value += dt;
    },
  };
}
