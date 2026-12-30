import { makeEphemeris } from './ephemeris.js';
import { nearbySpace } from './companions.js';
import * as T from 'three';
import { catalog, sky, LY, AU } from './catalog.js';
import solar from './solar.json' with { type: 'json' };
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
    b.pos = V(Math.cos(a) * Math.cos(d), Math.sin(a) * Math.cos(d), Math.sin(d)).multiplyScalar(
      l * LY,
    );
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
 uniform sampler2D dayTex,nightTex,cloudTex,ringTex,reliefTex,terrainTex; uniform vec4 occluders[4];
 uniform vec3 sunDir,atmo,axis; uniform float t;uniform int idx; uniform bool star;
 // The meridional tangent is computed after the body's axial tilt and spin.
 // Suppress the derivative at the poles instead of normalising a zero vector.
 vec3 slopeNormal(vec3 n,vec2 slope){
   vec3 east=cross(axis,n);
   east/=max(.05,length(east));
   return normalize(n+east*slope.x+cross(n,east)*slope.y);
 }
 float heightAt(vec2 p){
   return sqrt(max(.00001,dot(texture2D(dayTex,p).rgb,vec3(.31,.56,.13))));
 }
 vec2 gradient(vec2 uv){
   vec2 delta=1.25/vec2(textureSize(dayTex,0));
   return vec2(heightAt(uv-vec2(delta.x,0))-heightAt(uv+vec2(delta.x,0)),
     heightAt(uv-vec2(0,delta.y))-heightAt(uv+vec2(0,delta.y)));
 }

 // Rock ridges, impact bowls and turbulent clouds occupy separate linear
 // channels. Projection in the spinning globe's local frame avoids a seam
 // at 180 degrees and keeps the size of craters stable near the poles.
 vec3 field(vec3 p) {
   vec3 w=p*p;
   w=w*w*w; w/=dot(w,vec3(1.));
   return w.x*texture2D(terrainTex,p.zy).rgb
         +w.y*texture2D(terrainTex,p.xz).rgb
         +w.z*texture2D(terrainTex,p.xy).rgb;
 }
 // Surface gradient of a scalar height field. Differentiating in the tangent
 // plane keeps the relief lit from the star as the ship and planet turn.
 vec3 reliefNormal(vec3 n,float elevation) {
   vec3 a=dFdx(n),b=dFdy(n);
   vec3 x=cross(b,n),y=cross(n,a);
   float det=dot(a,x);
   vec3 slope=sign(det)*(dFdx(elevation)*x+dFdy(elevation)*y)/max(abs(det),1.e-17);
   return normalize(n-slope*inversesqrt(1.+dot(slope,slope)*1.4));
 }
 // The phase oscillates rather than running linearly so the field stays
 // coherent even at a fast sky-clock rate.
 float wind(vec2 coord,float clock){
   vec2 twist=vec2(.004*sin(clock*.04+coord.y*7.),.003*cos(clock*.036+coord.x*6.283185));
   return texture2D(terrainTex,coord+twist).b-.5;
 }
 void main(){
 vec3 n=normalize(norm),v=normalize(cameraPosition-wp),L=sunDir;
 float h=dot(n,L),face=max(0.,dot(v,n)),edge=pow(1.-face,2.6);
 vec2 surfaceUV=vUv;
 // Slowly shear the gas bands in alternating directions at different latitudes.
 if(idx==5||idx==6||idx==7||idx==8||idx==3){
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

 float polar=1.-smoothstep(.87,1.,abs(dot(n,axis)));
 float distanceR=length(cameraPosition-wp)/max(.00001,length(norm));
 float approaching=1.-smoothstep(.025,1.36,distanceR);
 float low=1.-smoothstep(.006,.12,distanceR);
 float finer=1.-smoothstep(.0002,.018,distanceR);
 // Rotate projection axes at each step to avoid reinforcing grid lines.
 const mat3 tilt=mat3(.36,.48,-.8,-.8,.60,0.,.48,.64,.60);
 vec3 local=tilt*normalize(lp);
 vec3 middle=tilt*local;
 vec3 fine=tilt*middle;
 vec3 last=tilt*fine;

 if(idx==11)col=raw.bgr*vec3(.9,.65,.78)+raw.r*.19;
 if(idx==14)col=raw*vec3(.8,1.35,2.)+vec3(.01,.1,.16);
 if(idx==0){
   vec3 east=normalize(cross(axis,n)+vec3(.0000001));
   vec3 north=cross(n,east);
   vec2 uv=vUv+vec2(t*.00017+.003*sin(vUv.y*24.+t*.026),.0014*sin(vUv.x*11.+t*.045));
   // Cloud parallax, projected shadow and small-scale banks of cumulus.
   uv+=polar*vec2(.5*dot(v,east),dot(v,north))*.00053/max(.23,face);
   vec2 shift=vec2(.5*dot(L,east),dot(L,north))*.00068/max(.22,h);
   float mask=texture2D(cloudTex,uv).r;
   float shadow=texture2D(cloudTex,uv+shift).r;
   vec3 relief=texture2D(reliefTex,vUv).rgb;
   vec3 terrain=field(local*4.7)-vec3(.36,.54,.5);
   vec3 close=field(middle*24.3)-vec3(.36,.54,.5);
   vec3 micro=field(fine*147.)-vec3(.36,.54,.5);
   vec3 drift=field(last*947.)-vec3(.36,.54,.5);
   float sea=smoothstep(.21,.81,relief.b);
   float coast=sea*(1.-sea)*4.;
   float broken=terrain.r*.29+close.r*.23+micro.b*.085;
   sea=clamp(sea+broken*coast*1.5,0.,1.);
   vec2 reliefXY=relief.rg*2.-vec2(256./255.);
   float deposit=terrain.r+.55*close.r+.27*micro.r+.095*drift.r;
   float uplift=smoothstep(-.44,.41,deposit);
   float rocks=.00112*terrain.r*(1.-.90*low)+.000237*close.r*(1.-.85*finer)
               +.000038*micro.r+.0000056*drift.r;
   vec3 reliefN=reliefNormal(n,rocks);
   float hills=clamp(.24+uplift*.7+length(reliefXY)*2.,.24,1.05);
   vec3 landNormal=slopeNormal(normalize(n+(reliefN-n)*hills),clamp(reliefXY*1.12,vec2(-.55),vec2(.55))*polar);
   float reliefLight=max(0.,dot(landNormal,L));
   vec2 wave=(vec2(terrain.b,close.b)*.13+vec2(micro.b,micro.r)*.18)*polar;
   vec3 waterNormal=slopeNormal(n,wave);
   float spec=max(0.,dot(reflect(-L,waterNormal),v));
   float fresnel=.035+.7*pow(1.-face,5.);
   float shine=(pow(spec,39.)*.42+pow(spec,164.)*1.8)*sea*(.48+fresnel*6.)*smoothstep(0.,.24,h);
   vec2 cloudUV=uv*vec2(21.,12.);
   float roll=wind(cloudUV,t);
   float billow=texture2D(terrainTex,cloudUV*4.+roll*.02).r-.36;
   float tuft=texture2D(terrainTex,cloudUV*34.+billow*.017).r-.36;
   float cloud=clamp(mask+min(mask,1.-mask)*(.98*roll+.69*billow+.81*tuft),0.,1.);
   float bodyShade=clamp(1.+(reliefLight-max(0.,h))*1.92,.35,1.62);
   vec3 deep=vec3(.0028,.033,.115)+raw*.36;
   deep+=vec3(.006,.118,.078)*coast*(.52+terrain.b);
   deep*=1.+.11*terrain.b+.098*close.b;
   col=mix(raw*vec3(.95,.99,.96),deep,sea);
   float soil=1.+(.48+.52*approaching)*(deposit*(.16+.25*hills)+.12*micro.r+.10*drift.r);
   float valleys=smoothstep(-.16,-.04,-abs(deposit+.16));
   soil*=1.-.13*valleys*approaching;
   soil=clamp(soil,.65,1.45);
   col*=mix(bodyShade*soil,1.,sea)*(1.-.66*shadow);
   col+=vec3(1.,.94,.78)*shine;
   float cloudEdge=clamp(cloud-shadow,-.4,.4);
   float softness=clamp(.97+.68*cloudEdge+.25*roll+.22*billow+.17*tuft,.44,1.38);
   col=mix(col,vec3(1.14,1.17,1.26)*softness,pow(cloud,.89));
   vec3 dark=vec3(.0009,.0025,.008)+raw*.017;
   vec3 cities=texture2D(nightTex,vUv).rgb;
   dark+=cities*vec3(2.8,1.75,1.04)*(1.-cloud*.63);
   col=mix(dark,col*(d*1.12+.07)+vec3(.006,.03,.096)*(1.-face),daylight);
   col+=vec3(.18,.055,.012)*exp(-abs(h)*14.)*edge;
 } else{
 bool gas=idx==3||idx==5||idx==6||idx==7||idx==8;
 if(gas){
    // Mixed scales of zonal jets and vortices advect the finer condensate.
    // Integer longitude frequencies match across the texture seam.
    float v0=surfaceUV.y;
    float lat=sin(v0*121.+.6*sin(v0*67.));
    float current=.012*lat*sin(t*.034+v0*11.);
    vec2 advect=surfaceUV+vec2(current,0.);
    float front=wind(advect*vec2(3.,3.),t);
    vec2 curl=vec2(front*.046,front*.012)*polar;
    float cyclone=wind(advect*vec2(11.,10.)+curl,t);
    vec2 storm=advect*vec2(47.,53.)+curl*6.+cyclone*.024;
    float wisps=wind(storm,t);
    float strands=wind(storm*5.+wisps*.021,t);
    float ice=wind(storm*24.+wisps*.04,t);
    float weight=idx==5?.98:idx==8?.87:idx==6?.44:idx==7?.36:.66;
    float layers=front*.54+cyclone*.55+wisps*.32+strands*.25+ice*.17;
    float zone=sin(540.*v0+front*1.3+cyclone*.31);
    float jet=smoothstep(.25,.78,front+cyclone*.69+lat*.27+wisps*.31);
    float structure=(.18+.82*polar)*weight*(.69+.31*approaching);
    vec3 foam=idx==5||idx==6?vec3(1.,.84,.71):idx==3?vec3(1.,.87,.65):vec3(.72,.92,1.);
    col*=max(.38,1.+structure*(layers+.081*zone+.047*lat));
    float lightEdge=wind(storm+vec2(.0019,-.0011),t)-wisps;
    col*=1.+structure*(.33*lightEdge+.18*strands+.14*ice);
    col+=foam*jet*structure*(idx==8?.62:.27);
    col+=atmo*pow(max(0.,dot(reflect(-L,n),v)),9.)*.037;
 }else{
    // Photometric relief proxy for rocky worlds without a height map.
    // Broad craters, erosion and grit resolve successively during approach.
    float basalt=idx==1||idx==2?1.:idx==14?.33:.09;
    vec3 p=local*4.2;
    vec3 a=field(p)-vec3(.36,.54,.5);
    vec3 b=field(middle*24.6)-vec3(.36,.54,.5);
    vec3 c=field(fine*147.)-vec3(.36,.54,.5);
    vec3 f=field(last*947.)-vec3(.36,.54,.5);
    vec3 channels=mix(vec3(2.12,.74,.024),vec3(.27,.98,.022),basalt);
    float height=dot(channels,
      .00063*(1.-.95*low)*a+.000131*(1.-.90*finer)*b+.000021*c+.000003*f);
    float relief=dot(vec4(a.r,b.r,c.r,f.r),vec4(.65,.39,.24,.105));
    height*=mix(.42+smoothstep(-.27,.24,relief)*.71,1.,basalt);
    vec3 slope=reliefNormal(n,height);
    vec2 xy=clamp(gradient(surfaceUV)*1.55,vec2(-.4),vec2(.4));
    vec3 roughN=slopeNormal(slope,xy*polar);
    float light=dot(roughN,L);
    d*=clamp(1.+(light-h)*2.08,.20,1.84);
    float stone=dot(channels,.31*a+.21*b+.17*c+.09*f);
    col*=clamp(1.+stone*(.44+.56*approaching),.52,1.49);
    col+=vec3(.044,.042,.041)*pow(max(0.,dot(reflect(-L,roughN),v)),12.);
    if(idx==4||idx==11){
      col+=vec3(.066,.038,.021)*max(.0,relief);
      // Exposed strata along the more deeply eroded slopes.
      float band=sin((a.r+.2*b.r+.047*c.r)*34.);
      col*=1.+band*smoothstep(.03,.32,relief)*.13*approaching;
    }
    if(idx==14)col+=vec3(.15,.22,.24)*max(0.,a.r+b.r*.6);
 }
 if(idx==6){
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
const shellFrag = `uniform mat4 modelMatrix; uniform vec3 atmo,sunDir; uniform float width;
 void main(){vec3 v=normalize(cameraPosition-wp),n=normalize(norm);
 float q=dot(n,v);float b=(1.-sqrt(max(0.,1.-q*q)))*(1.+width)/width;
 float d=smoothstep(-.24,.48,dot(n,sunDir));
 // Inside the shell, rays looking away from the planet cannot form a second horizon.
 float a=pow(clamp(b,0.,1.),5.)*(d+.024)*smoothstep(-.1,.12,dot(normalize(cameraPosition-modelMatrix[3].xyz),v));
 gl_FragColor=vec4(atmo*1.7,a);`;
const ringFrag = `uniform mat4 modelMatrix; uniform sampler2D rings; uniform vec3 L,axis;
 void main(){
 float r=length(lp);vec4 c=texture2D(rings,vec2((r-1.14)/1.22,.5));
 vec3 w=normalize(wp-(modelMatrix[3].xyz))*r;
 float lit=mix(.055,1.,smoothstep(.96,1.01,length(w-L*min(dot(w,L),0.))));
 float side=dot(cameraPosition-wp,axis)*dot(L,axis)>0.?1.:.27;
 gl_FragColor=vec4(c.rgb*lit*side*1.8,c.a);`;
const sphere = new T.SphereGeometry(1, 192, 112);
export function globe(b) {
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
        reliefTex: texture('relief', true),
        terrainTex: texture('planetDetail', true),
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
  if (galaxy)
    for (let i = 0; i < p.count; i++) p.setZ(i, (p.getX(i) * 0.84 + p.getY(i) * 0.545) * 1.4);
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
function blackHole(body = bodies.sgr) {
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
  body.disk = d;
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
export const distantModel = (b) => (b.id === 'sgr' ? blackHole(b) : cluster(b));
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
