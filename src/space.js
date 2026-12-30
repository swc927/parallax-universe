import { makeEphemeris } from './ephemeris.js';
import { nearbySpace } from './companions.js';
import * as T from 'three';
import { catalog, sky, LY, AU } from './catalog.js';
import solar from './solar.json';
import { flare } from './craft.js';
export const V = (...p) => new T.Vector3(...p);
export const clamp = T.MathUtils.clamp,
  pi = Math.PI;
export function random(seed) {
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export const bodies = Object.fromEntries(catalog.map((b) => [b.id, b]));
export const distLabel = (n) =>
  n >= LY * 0.1
    ? (n / LY).toLocaleString('en-US', { maximumFractionDigits: 3 }) + ' ly'
    : n > AU * 0.1
      ? (n / AU).toFixed(2) + ' AU'
      : Math.round(n).toLocaleString('en-US') + ' km';
export const date = solar.epoch;
const vec = (id) => V(...solar[id]),
  sun = vec('earth').negate().normalize(),
  moon = vec('moon').sub(vec('earth')).normalize();
const basis = (x, z) => {
  let y = z.clone().cross(x).normalize();
  return new T.Matrix4().makeBasis(x, y, x.clone().cross(y));
};
// Rotate the whole J2000 snapshot together to compose a useful initial view.
const transform = basis(V(-0.85, 0.48, -0.235).normalize(), V(-0.232, 0.206, -1)).multiply(
  basis(sun, moon).invert(),
);
for (const b of catalog) {
  if (solar[b.id]) b.pos = vec(b.id);
  else if (sky[b.id]) {
    let [a, d, l] = sky[b.id];
    a *= pi / 12;
    d *= pi / 180;
    b.pos = V(Math.cos(a) * Math.cos(d), Math.sin(a) * Math.cos(d), Math.sin(d)).multiplyScalar(l * LY);
  } else continue;
  b.pos.applyMatrix4(transform);
}
bodies.proximab.pos = bodies.proxima.pos.clone().add(
  V(0.82, -0.5, -0.27)
    .normalize()
    .multiplyScalar(0.04856 * AU),
);
bodies.trappiste.pos = bodies.trappist.pos.clone().add(
  V(0.77, -0.5, -0.32)
    .normalize()
    .multiplyScalar(0.02925 * AU),
);
// Days since the starting snapshot. Translation follows the selected body's
// frame, so accelerating the sky clock never drags the planet away from the pilot.
const updateOrbit = makeEphemeris(solar, transform, bodies);
const spinDays = [
  0.99726968, 27.322, 58.6462, -243.018, 1.02595676, 0.41354, 0.44401, -0.71833, 0.67125, 25.4, 83,
  11.186, 5.5, 3.3, 6.1,
];
const offsets = ['proximab', 'trappiste'].map((id, j) => {
  const planet = bodies[id],
    star = j === 0 ? bodies.proxima : bodies.trappist;
  return { planet, star, vector: planet.pos.clone().sub(star.pos) };
});
const anchor = V();
let days = 0;
const rotationAxis = V(0, 1, 0);
export function animateSystem(seconds, body, position) {
  if (!seconds) return;
  anchor.copy(body.pos);
  days += seconds / 86400;
  updateOrbit(days);
  for (const { planet, star, vector } of offsets) {
    planet.pos
      .copy(vector)
      .applyAxisAngle(rotationAxis, (days * pi * 2) / spinDays[planet.i])
      .add(star.pos);
  }
  position.add(anchor.sub(body.pos).negate());
}
export function simulationDate() {
  return new Date(Date.parse(date) + days * 86400000);
}
export function lightAt(b) {
  if (b.star || b.deep) return V(-0.77, 0.5, 0.26).normalize();
  return (b.i === 11 ? bodies.proxima : b.i === 14 ? bodies.trappist : bodies.sun).pos
    .clone()
    .sub(b.pos)
    .normalize();
}
export const tex = {};
export function texture(name, linear = false) {
  if (!tex[name]) {
    const t = new T.TextureLoader().load(window.packed[name]);
    tex[name] = t;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 4;
    if (!linear) t.colorSpace = T.SRGBColorSpace;
  }
  return tex[name];
}
export const vert = `
 varying vec2 vUv; varying vec3 norm; varying vec3 wp; varying vec3 lp;
 void main(){vUv=uv;lp=position;wp=(modelMatrix*vec4(position,1.)).xyz;
 norm=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`;
export function shader(uniforms, frag, params = {}) {
  return new T.ShaderMaterial({
    uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])),
    vertexShader: vert,
    fragmentShader:
      'varying vec2 vUv; varying vec3 norm; varying vec3 wp; varying vec3 lp;\n' +
      frag +
      '\n#include <colorspace_fragment>\n}',
    ...params,
  });
}
const planetFrag = `
 uniform sampler2D dayTex,nightTex,cloudTex,ringTex; uniform vec4 occluders[4];
 uniform vec3 sunDir,atmo,axis; uniform float t;uniform int idx; uniform bool star;
 void main(){
 vec3 n=normalize(norm),v=normalize(cameraPosition-wp),L=sunDir;
 float h=dot(n,L),face=max(0.,dot(v,n)),edge=pow(1.-face,2.6);
 vec2 surfaceUV=vUv;
 // Slowly shear the gas bands in alternating directions at different latitudes.
 if(idx==5||idx==6||idx==8||idx==3){
 float bands=sin(36.*vUv.y)+.46*sin(74.*vUv.y);
 surfaceUV.x+=.009*bands*sin(t*.037+vUv.y*7.);
 }
 vec3 raw=texture2D(dayTex,surfaceUV).rgb;
 if(star){
 float spots=dot(raw,vec3(.72,.27,.01));
 spots*=.9+.19*texture2D(dayTex,vUv*2.2+vec2(.006*t,.001*t)).r;
 spots+=.135*pow(max(0.,sin(t*.23+lp.y*17.+lp.x*13.)),4.)*pow(face,.35);
 gl_FragColor=vec4((.33+spots*2.5)*mix(atmo,vec3(1.,.82,.49),.21)*mix(.62,1.13,pow(face,.44)),1.); }
 else{
 float daylight=smoothstep(-.1,.19,h),d=pow(max(.0,h),.67);
 vec3 col=raw*1.15;
 if(idx==11)col=raw.bgr*vec3(.9,.65,.78)+raw.r*.19;
 if(idx==14)col=raw*vec3(.8,1.35,2.)+vec3(.01,.1,.16);
 if(idx==0){
 vec2 uv=vUv+vec2(t*.00017+.003*sin(vUv.y*24.+t*.026),.0014*sin(vUv.x*11.+t*.045));
 float cloud=texture2D(cloudTex,uv).r;
 float shadow=texture2D(cloudTex,uv+vec2(.00075,.00032)).r;
 float sea=smoothstep(.018,.077,raw.b-raw.r)*smoothstep(.006,.06,raw.b-raw.g);
 col=mix(raw*vec3(.95,.99,.96),vec3(.003,.036,.134)+raw*.36,sea);
 col*=1.-.54*shadow;
 float shine=pow(max(0.,dot(reflect(-L,n),v)),33.)*sea;
 col+=vec3(.85,.92,1.)*shine*.67;
 col=mix(col,vec3(1.12,1.17,1.26),pow(cloud,.9));
 vec3 dark=vec3(.0009,.0025,.008)+raw*.017;
 vec3 cities=texture2D(nightTex,vUv).rgb;
 dark+=cities*vec3(2.8,1.75,1.04)*(1.-cloud*.63);
 col=mix(dark,col*(d*1.12+.07)+vec3(.006,.03,.096)*(1.-face),daylight);
 col+=vec3(.18,.055,.012)*exp(-abs(h)*14.)*edge;
 } else{
 if(idx==6){
 vec3 p=normalize(mat3(viewMatrix)*n);
 float s=dot(L,axis); float u=-dot(n,axis)/(abs(s)<.0001?.001:s);
 float rad=length(n+L*u);
 if(u>0. && rad>1.14 && rad<2.36)d*=1.-.78*texture2D(ringTex,vec2((rad-1.14)/1.22,.5)).a;
 }
 col*=.007+1.16*d+daylight*.08;
 }
 // Shadow cones are approximated as cylinders in the local planetary frame.
 for(int j=0;j<4;j++){
 vec4 moon=occluders[j];
 if(moon.w>0.){
 vec3 path=moon.xyz-n;
 float depth=dot(path,L);
 float penumbra=max(.0006,moon.w*.24);
 if(depth>0.)col*=mix(.16,1.,smoothstep(moon.w-penumbra,moon.w+penumbra,length(path-L*depth)));
 }
 }
 col+=atmo*edge*(.013+daylight*.67);
 col+=atmo*pow(1.-face,7.)*(.02+daylight*.8);
 gl_FragColor=vec4(col,1.);
 }`;
const shellFrag = `uniform vec3 atmo,sunDir; uniform float width;
 void main(){vec3 v=normalize(cameraPosition-wp),n=normalize(norm);
 float q=dot(n,v);float b=(1.-sqrt(max(0.,1.-q*q)))*(1.+width)/width;
 float d=smoothstep(-.24,.48,dot(n,sunDir));
 float a=pow(clamp(b,0.,1.),5.)*(d+.024);
 gl_FragColor=vec4(atmo*1.7,a);`;
const ringFrag = `uniform mat4 modelMatrix; uniform sampler2D rings; uniform vec3 L,axis;
 void main(){
 float r=length(lp);vec4 c=texture2D(rings,vec2((r-1.14)/1.22,.5));
 vec3 w=normalize(wp-(modelMatrix[3].xyz))*r;
 float lit=mix(.055,1.,smoothstep(.96,1.01,length(w-L*min(dot(w,L),0.))));
 float side=dot(cameraPosition-wp,axis)*dot(L,axis)>0.?1.:.27;
 gl_FragColor=vec4(c.rgb*lit*side*1.8,c.a);`;
const sphere = new T.SphereGeometry(1, 192, 112);
function globe(b) {
  const g = new T.Group(),
    m = shader(
      {
        idx: b.i,
        occluders: Array.from({ length: 4 }, () => new T.Vector4(0, 0, 0, 0)),
        star: b.star,
        dayTex: texture(b.map),
        nightTex: texture('night'),
        cloudTex: texture('clouds', true),
        ringTex: texture('ring'),
        atmo: new T.Color(b.air),
        sunDir: lightAt(b),
        axis: V(),
        t: 0,
      },
      planetFrag,
    );
  b.disk = new T.Mesh(sphere, m);
  g.add(b.disk);
  g.rotation.z = [-0.29, -0.02, 0.05, -0.02, -0.38, 0.09, -0.36, 1.68, -0.48][b.i] || 0;
  if (b.i === 6) g.rotation.x = 0.37;
  b.disk.rotation.y = b.i === 0 ? -3.26 : b.i * 0.8;
  const axis = V(0, 1, 0).applyQuaternion(g.quaternion);
  m.uniforms.axis.value = axis;
  if (b.i === 6) {
    const rings = new T.Mesh(
      new T.RingGeometry(1.14, 2.36, 384),
      shader({ rings: texture('ring'), axis, L: m.uniforms.sunDir.value }, ringFrag, {
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
      }),
    );
    rings.rotation.x = -pi / 2;
    g.add(rings);
  }
  if (!b.star && b.air !== '#000000') {
    const width = b.i === 0 ? 0.039 : 0.026;
    const haze = new T.Mesh(
      sphere,
      shader({ width, atmo: new T.Color(b.air), sunDir: m.uniforms.sunDir.value }, shellFrag, {
        transparent: true,
        depthWrite: false,
        side: T.BackSide,
        blending: T.AdditiveBlending,
      }),
    );
    haze.scale.setScalar(1 + width);
    g.add(haze);
  }
  if (b.star) {
    for (const [w, h, k] of [
      [5, 5, 0.7],
      [10, 10, 0.32],
      [14, 0.074, 0.42],
      [2.7, 2.7, 0.71],
    ])
      g.add(flare(b.air, w, h, k));
  }
  return g;
}
function cluster(b) {
  // Distribute photographic emission across depth layers, with independent
  // star positions so that inside views retain parallax. Depth is illustrative.
  const g = new T.Group(),
    galaxy = b.id === 'andromeda',
    rand = random(19);
  const map = texture(b.id);
  const geometry = new T.PlaneGeometry(2.65, 2.65, 32, 32),
    p = geometry.attributes.position;
  if (galaxy) for (let i = 0; i < p.count; i++) p.setZ(i, (p.getX(i) * 0.84 + p.getY(i) * 0.545) * 1.4);
  for (let i = -4; i <= 4; i++) {
    const m = shader(
      { map, slice: i, galaxy },
      `uniform sampler2D map; uniform float slice; uniform bool galaxy;
 void main(){
 vec2 v=vUv-.5;
 vec3 color=texture2D(map,vUv).rgb;
 float f=1.-smoothstep(.31,.51,length(v));
 float depth=sin(v.x*13.+sin(v.y*19.))+cos(v.y*21.+v.x*11.)+.6*sin(v.y*62.);
 float weight=exp(-pow(abs(slice-depth*.82),2.)*.61)*.43;
 if(galaxy){
 f=1.-smoothstep(.35,.51,max(abs(v.x),abs(v.y)));
 f*=1.-smoothstep(.105,.186,abs(dot(v,vec2(.84,.545))));
 weight=exp(-pow(abs(slice-depth*.32),2.)*.55)*.42;
 color=pow(color,vec3(.695))*1.55;
 }
 gl_FragColor=vec4(color,weight*f);`,
      { transparent: true, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending },
    );
    const layer = new T.Mesh(geometry, m);
    layer.position.z = i * (galaxy ? 0.029 : 0.105);
    g.add(layer);
  }
  const pts = [],
    colors = [];
  for (let i = 0; i < 13200; i++) {
    const r = rand(),
      a = rand() * pi * 2;
    let x = Math.cos(a) * r,
      y = Math.sin(a) * r * (galaxy ? 0.32 : 0.78),
      z = (rand() + rand() - 1) * (galaxy ? 0.095 : 0.85);
    if (galaxy) {
      z += y * 1.4;
      const t = x;
      x = x * 0.545 + y * 0.84;
      y = -t * 0.84 + y * 0.545;
    }
    pts.push(x, y, z);
    const c = new T.Color(rand() < 0.6 ? 0xa5ceff : 0xffcfb4).multiplyScalar(rand() ** 4);
    colors.push(...c.toArray());
  }
  const geom = new T.BufferGeometry();
  geom.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  geom.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.add(
    new T.Points(
      geom,
      new T.PointsMaterial({
        size: 1.15,
        vertexColors: true,
        sizeAttenuation: false,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    ),
  );
  if (galaxy) g.add(flare('#ffd8a8', 0.84, 0.84, 0.74));
  g.rotation.set(-0.06, -0.421, galaxy ? 0.32 : 0, 'YXZ');
  return g;
}
function blackHole() {
  const g = new T.Group();
  g.add(new T.Mesh(sphere, new T.MeshBasicMaterial({ color: 0x000000 })));
  const d = new T.Mesh(
    new T.RingGeometry(1.23, 4.8, 220),
    shader(
      { t: 0 },
      `uniform float t;
 void main(){float r=length(lp);float a=atan(lp.x,lp.y);
 float p=.62+.27*sin(122.*r+sin(a*6.+t-r*9.)*1.8)+.11*cos(172.*r+t);
 vec3 c=mix(vec3(2.,1.42,.62),vec3(.88,.13,.02),smoothstep(1.2,3.4,r));
 gl_FragColor=vec4(c*p,(1.-smoothstep(1.45,4.8,r)));`,
      { side: T.DoubleSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending },
    ),
  );
  d.rotation.x = -1.29;
  g.add(d);
  bodies.sgr.disk = d;
  for (let j = 0; j < 8; j++)
    g.add(
      new T.Mesh(
        new T.TorusGeometry(1.02 + j * 0.033, 0.022, 6, 128),
        new T.MeshBasicMaterial({
          color: j === 0 ? 0xfffdd2 : 0xff790e,
          transparent: true,
          opacity: Math.exp(-j * 0.5),
          blending: T.AdditiveBlending,
        }),
      ),
    );
  g.add(flare('#f94b19', 8, 8, 0.42));
  g.rotation.z = -0.18;
  return g;
}
export function skyMesh() {
  const s = new T.Mesh(
    new T.SphereGeometry(1, 60, 48),
    shader(
      { stars: texture('stars', true) },
      `uniform sampler2D stars;
 void main(){
 vec3 a=texture2D(stars,vUv).rgb;
 vec3 col=vec3(.001,.002,.005)+pow(a,vec3(1.58))*vec3(.54,.85,1.44);
 gl_FragColor=vec4(col,1.);`,
      { depthWrite: false, side: T.BackSide },
    ),
  );
  s.rotation.order = 'ZXY';
  s.rotation.set(-0.15, -1.12, 0.57);
  s.renderOrder = -5;
  s.scale.setScalar(210000);
  return s;
}
export function spaceScene() {
  const scene = new T.Scene();
  scene.background = new T.Color(0x030609);
  scene.add(skyMesh());
  const rand = random(41),
    p = [],
    col = [];
  for (let i = 0; i < 18200; i++) {
    const d = V().setFromSphericalCoords(189000, Math.acos(rand() * 2 - 1), rand() * pi * 2);
    p.push(...d.toArray());
    const c = new T.Color([0xc1e4ff, 0xffffff, 0xffdea9, 0xb8c9ff][i % 4]).multiplyScalar(
      0.28 + rand() * 0.95,
    );
    col.push(...c.toArray());
    if (i < 58) {
      let w = 850 + rand() * 4900;
      let s = flare(c, w, w, 0.86);
      s.position.copy(d);
      scene.add(s);
      if (i % 4 === 1) {
        for (let [x, y] of [
          [1, 0.046],
          [0.042, 0.84],
        ]) {
          let r = flare(c, w * x * 2, w * y * 2, 0.75);
          r.position.copy(d);
          scene.add(r);
        }
      }
    }
  }
  let gg = new T.BufferGeometry();
  gg.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  gg.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  scene.add(
    new T.Points(
      gg,
      new T.ShaderMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        vertexShader: `varying vec3 c;void main(){c=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=1.+pow(fract(position.x*.237),12.)*3.;}`,
        fragmentShader: `varying vec3 c;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(c,pow(1.-smoothstep(0.,.55,d),2.)*.85);}`,
      }),
    ),
  );
  scene.userData.nearby = nearbySpace(scene, texture);
  return scene;
}
export function compose(scene, pos, active) {
  const t = days * 288;
  for (let b of catalog) {
    const vec = b.pos.clone().sub(pos),
      length = vec.length(),
      ratio = b.r / length;
    const threshold = b.deep ? 0.05 : 0.00016;
    if (!b.group3 && ratio > threshold) {
      b.group3 = b.deep ? (b.id === 'sgr' ? blackHole() : cluster(b)) : globe(b);
      scene.add(b.group3);
    }
    if (!b.group3) continue;
    const s = b.group3;
    s.visible = ratio > threshold * 0.85;
    if (!s.visible) continue;
    // Preserve angular size and place distant bodies behind nearby worlds.
    const depth = b.deep
      ? Math.min(78000, 46000 / ratio)
      : 80000 + Math.min(82000, Math.max(0, Math.log10(length / 40000)) * 20000);
    s.scale.setScalar(depth * ratio);
    s.position.copy(vec).setLength(depth);
    if (b.disk) {
      b.disk.material.uniforms.t.value = t;
      if (!b.deep) {
        const data = b.disk.material.uniforms;
        data.sunDir.value.copy(lightAt(b));
        for (const p of data.occluders.value) p.w = 0;
        if (b.id === 'earth' || b.id === 'moon') {
          const other = b.id === 'earth' ? bodies.moon : bodies.earth;
          const gap = other.pos.clone().sub(b.pos).divideScalar(b.r);
          data.occluders.value[0].set(gap.x, gap.y, gap.z, other.r / b.r);
        }
        b.disk.rotation.y = (b.i === 0 ? -3.26 : b.i * 0.8) + (days * 2 * pi) / spinDays[b.i];
      }
    }
  }
  scene.userData.nearby(active, pos, days);
}

// A camera-relative streak field gives scale cues only during projected travel.
export function transitField() {
  const points = [],
    seed = [],
    rand = random(1082);
  for (let i = 0; i < 900; i++) {
    const r = 1.5 + rand() * 15,
      a = rand() * pi * 2,
      phase = rand();
    for (let end = 0; end < 2; end++) {
      points.push(r * Math.cos(a), r * Math.sin(a), end);
      seed.push(phase);
    }
  }
  const geom = new T.BufferGeometry();
  geom.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geom.setAttribute('phase', new T.Float32BufferAttribute(seed, 1));
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { power: { value: 0 }, time: { value: 0 } },
    vertexShader: `attribute float phase;uniform float time,power;varying float a;
 void main(){
 float f=fract(time+phase);
 vec3 p=vec3(position.xy,-1.-(1.-f)*55.-position.z*power*11.);
 a=power*pow(1.-position.z*.8,2.)*smoothstep(.0,.3,f)*(.45+phase*.55);
 gl_Position=projectionMatrix*vec4(p,1.);
 }`,
    fragmentShader: `varying float a;void main(){gl_FragColor=vec4(.49,.815,1.,a);}`,
  });
  const group = new T.LineSegments(geom, mat);
  group.frustumCulled = false;
  group.renderOrder = 10;
  return group;
}
