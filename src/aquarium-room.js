import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { caustics, rippleMap, surfaceCode } from './reef-light.js';
import { reefCoral } from './reef-coral.js';

const { PI, cos, sin } = Math;

// Replant the reef's eight colony batches along the glass and on the far
// escarpment. Keep all high ridges outside the animals' swimming volume.
function garden(group, random) {
  const reef = reefCoral(group),
    beds = group.children.at(-1);
  const batches = new Map();
  for (const mesh of beds.children)
    if (mesh.isInstancedMesh) {
      batches.set(mesh.name, mesh);
      mesh.count = 0;
      mesh.castShadow = false;
    }
  const moving = [];
  function plant(name, x, y, z, w, h, d, colour, angle = 0) {
    const o = batches.get(name);
    if (o.count >= o.instanceMatrix.count) return;
    const m = new T.Object3D();
    m.position.set(x, y, z);
    m.rotation.set(0, angle, 0, 'YXZ');
    m.scale.set(w, h, d);
    m.updateMatrix();
    const i = o.count++;
    o.setMatrixAt(i, m.matrix);
    o.setColorAt(i, new T.Color(colour));
    if (['Sea fan', 'soft', 'grass'].includes(name)) moving.push({ o, i, m });
  }
  for (let i = 0; i < 40; i++) {
    const x = i < 20 ? i * 3.2 - 30 : i % 2 ? 30.5 : -30.5;
    const z = i < 20 ? -36.75 : -5.95 - 3.31 * ((i - 20) >> 1);
    const h = 4 + 7 * random() + 3 * sin(x * 0.39);
    plant('rock', x, -2.95, z, i < 20 ? 5 : 1.5, h, i < 20 ? 2.1 : 5, 0x487b88);
    plant('rock', x, -3, z, i < 20 ? 2.7 : 1.6, h * 0.63, i < 20 ? 2.3 : 3.1, 0x5a8395);
  }
  for (const [j, x] of [-26, -19, -16, -10, -6.3, -4.8, 5.35, 7.9, 12.5, 18, 20, 26].entries()) {
    const h = [1.4, 0.74, 1.24, 0.24, 1.36, 0.24, 0.66, 1.5, 0.76, 0.24, 1.37, 0.43][j];
    const z = -1;
    plant('rock', x, -3, z, 1.7, 3 + h, 0.78, 0x707583);
    plant(
      'Sea fan',
      x,
      h - 0.42,
      z - 0.41,
      2.36,
      0.95 + h * 0.7 + random(),
      1.3,
      [0xff5487, 0xff8cec, 0xffb042, 0xffae61, 0xd68cff][j % 5],
      0.27 * random() - 0.14,
    );
    for (let i = -1; i <= 1; i++) {
      const p = x + i * 1.33;
      const y = i === 0 ? h - 0.38 : h * (0.08 + 0.25 * random()) - 0.21;
      plant('rock', p, -2.66, z + 0.29, 1.08, 2.66 + y, 0.51, 0x80717f);
      plant(
        ['Plate coral', 'Staghorn coral', 'Tube sponge'][(i + 1 + j) % 3],
        p,
        y - 0.19,
        z,
        1.24,
        1.3,
        1.28,
        i ? 0xffcfc0 : 0xccbcff,
      );
      plant('grass', p - 0.53, y - 0.22, z + 0.53, 0.84, 1, 0.68, 0x8affc3);
      if (i === 0 && j !== 11) plant('soft', p + 0.56, y - 0.1, z + 0.48, 1, 1.74, 1, 0xff95ec);
    }
    plant('Brain coral', x - 1.73, -0.24, z + 0.49, 0.45, 0.49, 0.45, 0xffd762);
  }
  for (let i = 0; i < 24; i++) {
    const x = (random() - 0.5) * 54,
      z = -6 - 26 * random();
    plant('rock', x, -3, z, 2 + random() * 3, 1.1 + random() * 2, 3, 0x527d96);
  }
  return {
    dispose: reef.dispose,
    update(t) {
      for (const { m, o, i } of moving) {
        m.rotation.z = (o.name === 'grass' ? 0.14 : 0.039) * sin(t * 0.94 + m.position.x);
        m.updateMatrix();
        o.setMatrixAt(i, m.matrix);
      }
      for (const o of batches.values())
        if (o.instanceMatrix.usage === T.DynamicDrawUsage) o.instanceMatrix.needsUpdate = true;
    },
  };
}

// Real planar reflections softened by the microtexture of the deck.
function walkway() {
  const base = Reflector.ReflectorShader;
  const mirror = new Reflector(new T.PlaneGeometry(62, 12), {
    textureWidth: 448,
    textureHeight: 288,
    multisample: 0,
    shader: {
      ...base,
      vertexShader: base.vertexShader.replace(
        'void main() {',
        'varying vec2 floorUv; void main() { floorUv=position.xy;',
      ),
      fragmentShader: `
    varying vec4 vUv;
    varying vec2 floorUv;
    uniform sampler2D tDiffuse;
    void main(){
      vec2 uv=vUv.xy/vUv.w;
      float grain=fract(sin(dot(floor(floorUv*vec2(143.,324.)),vec2(42.318,11.67)))*45292.);
      vec3 light=vec3(0.);
      for(int i=0;i<9;i++){
        float a=2.4*float(i)+grain;
        vec2 d=vec2(cos(a)*.0028,sin(a)*.009)*sqrt(float(i));
        light+=min(texture2D(tDiffuse,uv+d).rgb,vec3(1.7))*.111;
      }
      vec2 seam=abs(fract(floorUv*.5)-.5);
      float line=smoothstep(.002,.007,min(seam.x,seam.y));
      vec3 albedo=vec3(.007,.016,.028)*(.84+.3*grain);
      float dist=length(cameraPosition.xz-vec2(floorUv.x,6.-floorUv.y));
      float sheen=.08+.32*smoothstep(.5,9.,dist);
      gl_FragColor=vec4((albedo+light*sheen*(.89+.21*grain))*(.32+.68*line),1.);
      #include <colorspace_fragment>
    }`,
    },
  });
  mirror.rotation.x = -PI / 2;
  mirror.position.set(0, 0, 6);
  return mirror;
}

function mural(draw, w = 1024, h = 256) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const m = new T.CanvasTexture(c);
  m.colorSpace = T.SRGBColorSpace;
  m.anisotropy = 4;
  return m;
}

function promenade(group, maps) {
  const materials = [
    ...[0x182735, 0x3c5367, 0x8293a1, 0xb0946a].map(
      (color) =>
        new T.MeshStandardMaterial({ color, metalness: 0.55, roughness: 0.28, fog: false }),
    ),
    ...[0x74efff, 0xfcbb62, 0xebfaff].map(
      (color) => new T.MeshBasicMaterial({ color, fog: false }),
    ),
  ];
  const [black, steel, trim, brass, blue, gold, white] = materials;
  const batches = new Map();
  const part = (mat, x, y, z, w, h, d, tilt = 0, round = false) => {
    const key = materials.indexOf(mat) + (round ? 10 : 0);
    if (!batches.has(key)) batches.set(key, []);
    const o = new T.Object3D();
    o.position.set(x, y, z);
    o.scale.set(w, h, d);
    o.rotation.x = tilt;
    o.updateMatrix();
    batches.get(key).push(o.matrix);
  };
  part(black, 0, 8, 12.26, 62, 19, 0.65);
  part(steel, 0, 17.22, 6, 62, 0.42, 12);
  for (const x of [-30.7, 30.7]) {
    part(black, x, 8.1, 6, 0.63, 18, 13);
    for (let i = 0; i < 5; i++) {
      part(steel, x * 0.988, 6, 1.3 + i * 2.37, 0.34, 12, 2.3, 0, true);
      part(blue, x * 0.981, 4, 1.3 + i * 2.37, 0.03, 6, 0.037);
    }
  }
  // Low pressure footing. The glass stays uninterrupted above knee height.
  part(black, 0, 0.065, 0.09, 62, 0.28, 0.53);
  part(trim, 0, 0.172, 0.18, 62, 0.023, 0.43);
  part(blue, 0, 0.13, 0.36, 62, 0.016, 0.022);
  part(brass, 0, 0.036, 0.39, 62, 0.07, 0.082, -0.3);
  for (const z of [0.84, 10.88]) {
    part(black, 0, 0.002, z, 62, 0.004, 0.29);
    part(trim, 0, 0.005, z - 0.091, 62, 0.006, 0.022);
    part(blue, 0, 0.005, z, 62, 0.006, 0.015);
    for (let i = -120; i < 120; i++)
      part(i % 8 ? steel : gold, i * 0.25, 0.005, z + 0.086, 0.036, 0.008, i % 8 ? 0.036 : 0.09);
  }
  part(steel, 0, 7.8, 0.36, 62, 0.83, 0.72, 0, true);
  part(black, 0, 7.44, 0.53, 62, 0.14, 0.78);
  part(blue, 0, 7.38, 0.4, 62, 0.033, 0.055);
  for (let i = 0; i < 10; i++) {
    const x = (i - 4.5) * 6;
    part(steel, x, 2.8, 11.83, 5.76, 5.5, 0.47, 0, true);
    part(black, x, 2.86, 11.54, 5.4, 3.75, 0.22, 0, true);
    part(steel, x, 6.51, 10.81, 5.7, 3, 0.71, -0.67, true);
    part(trim, x, 5.7, 11.13, 5.7, 0.12, 0.71);
    part(white, x, 5.39, 11.41, 4.87, 0.07, 0.3);
    part(black, x, 7.65, 5.11, 5.83, 0.36, 10.16, 0, true);
    part(steel, x, 7.35, 6.01, 5.65, 0.26, 7.95, 0, true);
    part(blue, x, 7.26, 2.11, 5.51, 0.058, 0.053);
    for (const z of [3.68, 8.56]) part(white, x, 7.21, z, 4.72, 0.04, 0.36);
    for (const [height, mat] of [
      [0.18, blue],
      [0.34, trim],
      [0.85, brass],
      [4.74, steel],
    ]) {
      part(mat, x, height, 11.37, 5.34, 0.04, 0.083);
    }
    for (const s of [-1, 1]) {
      part(steel, x + s * 2.8, 3.35, 11.27, 0.3, 6.88, 0.68, 0.06, true);
      part(trim, x + s * 2.8, 2.4, 10.99, 0.32, 4.75, 0.33, 0.06, true);
      part(gold, x + s * 2.72, 2.45, 10.78, 0.017, 1.84, 0.036, 0.06);
      for (let k = 0; k < 7; k++)
        part(k === 2 ? blue : steel, x + s * 2.28, 0.68 + k * 0.107, 11.33, 0.4, 0.045, 0.027);
    }
  }
  for (const [k, matrices] of batches) {
    const geo = k >= 10 ? new RoundedBoxGeometry(1, 1, 1, 1, 0.09) : new T.BoxGeometry();
    const parts = new T.InstancedMesh(geo, materials[k % 10], matrices.length);
    matrices.forEach((m, i) => parts.setMatrixAt(i, m));
    group.add(parts);
  }
  // Alternate identity plaques and depth-profile displays on the bulkhead.
  const label = mural((c) => {
    c.fillStyle = '#07111e';
    c.fillRect(0, 0, 1024, 256);
    c.fillStyle = '#71edf8';
    c.font = 'bold 27px sans-serif';
    c.fillText('P A R A L L A X      /      M A R I N E    D E C K', 65, 72);
    c.fillStyle = '#e9faff';
    c.font = 'bold 87px sans-serif';
    c.fillText('AQUARIUM', 57, 186);
    c.strokeStyle = '#7de5f2';
    c.lineWidth = 4;
    for (let j = 0; j < 7; j++) {
      c.beginPath();
      for (let i = 0; i <= 260; i++)
        c.lineTo(686 + i, 100 + 13 * j + sin(i * 0.033 - 0.45 * j) * 28);
      c.stroke();
    }
  });
  maps.push(label);
  const profile = mural((c) => {
    c.fillStyle = '#07111e';
    c.fillRect(0, 0, 1024, 256);
    c.fillStyle = '#71edf8';
    c.font = 'bold 24px sans-serif';
    c.fillText('P E L A G I C    Z O N E S     /    m', 38, 45);
    for (let i = 0; i <= 4; i++) {
      const x = 42 + 194 * i;
      c.fillStyle = '#bfdce7';
      c.font = 'bold 19px sans-serif';
      c.fillText(['Sunlight', 'Twilight', 'Midnight', 'Abyssal', 'Hadal'][i], x, 96);
      c.fillStyle = ['#62eeff', '#239bc3', '#246da8', '#385384', '#55426c'][i];
      for (let k = 0; k < 13; k++) {
        const n = 13 * i + k;
        c.fillRect(x + k * 14, 124, 11, 8 + n * 1.02 + 5 * sin(n * 1.5));
      }
      c.fillStyle = '#74cbde';
      c.fillText(['0', '200', '1,000', '4,000', '6,000+'][i], x, 231);
    }
  });
  maps.push(profile);
  for (const [j, map] of [label, profile].entries()) {
    const nameplate = new T.InstancedMesh(
      new T.PlaneGeometry(4.9, 1.225),
      new T.MeshBasicMaterial({ map, fog: false }),
      5,
    );
    for (let i = 0; i < 5; i++)
      nameplate.setMatrixAt(
        i,
        new T.Matrix4().makeRotationY(PI).setPosition((i * 2 + j - 4.5) * 6, 2.53, 11.41),
      );
    group.add(nameplate);
  }
  group.add(walkway());
}

// The rear and side liners are backlit. Rippling ceiling lights project
// through the water as overlapping inclined curtains of variable width.
function column(group, uniforms, rand) {
  const vertexShader = `varying vec3 p;
 void main(){p=(modelMatrix*vec4(position,1.)).xyz;
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
  const background = new T.ShaderMaterial({
    uniforms,
    side: T.DoubleSide,
    vertexShader,
    fragmentShader:
      surfaceCode +
      `
 varying vec3 p; uniform float day;
 void main(){
  float h=smoothstep(-2.,17.,p.y);
  float u=p.x+.28*p.y+.63*p.z;
  vec3 c=mix(vec3(.001,.019,.066),vec3(.005,.32,.51),h);
  float beams=texture2D(waves,vec2(.021*u,tide*.019)).g;
  c*=.82+.31*beams+.19*cos(.47*u);
  c+=vec3(.01,.095,.17)*exp(-abs(p.x)*.08);
  if(p.y>16.99){
   vec2 wave=p.xz*.075;
   float detail=texture2D(waves,wave+tide*.015).g;
   float glitter=lightNet(wave+detail*.05);
   float fade=smoothstep(0.,14.,min(31.-abs(p.x),38.+p.z));
   c+=fade*(vec3(.06,.31,.34)*glitter+vec3(.03,.17,.19)*detail);
  }else if(p.y< -2.99){
   float fine=texture2D(waves,p.xz*.39).b;
   float ripples=sin(p.z*18.+sin(p.x*2.)+fine*.4);
   c+=vec3(.05,.115,.116)*(.78+.12*ripples+.37*fine+lightNet(projected(p))*.73);
  }
  gl_FragColor=vec4(c*mix(vec3(.014,.019,.051),vec3(1.),day),1.);
  #include <colorspace_fragment>
 }`,
  });
  const wall = new T.Mesh(new T.BoxGeometry(62, 20, 38), background);
  // Open front, no tank wall between the viewer and the swimming volume.
  wall.geometry.setIndex([...wall.geometry.index.array].filter((_, i) => i < 24 || i >= 30));
  wall.geometry.clearGroups();
  wall.position.set(0, 7, -19);
  group.add(wall);
  const rays = new T.InstancedMesh(
    new T.PlaneGeometry(1, 22),
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader: `
 varying vec2 v; varying float k;
 void main(){v=uv; k=instanceMatrix[3].x;
 gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
      fragmentShader: `
 varying vec2 v; varying float k; uniform float tide,day;
 void main(){
  float x=2.*v.x-1.+.18*sin(tide*.59+v.y*2.+k);
  float a=pow(max(0.,1.-x*x),3.)*smoothstep(.08,.95,v.y);
  gl_FragColor=vec4(.29,.91,1.,a*(.08+.92*day)*(.091+.04*cos(k*8.+tide*.8)));
 }`,
    }),
    125,
  );
  const dummy = new T.Object3D();
  for (let i = 0; i < rays.count; i++) {
    dummy.position.set((rand() - 0.5) * 55, 7, -4 - 28 * rand());
    dummy.rotation.z = 0.31 + 0.055 * rand();
    dummy.scale.x = 0.21 + 5 * rand() ** 2;
    dummy.updateMatrix();
    rays.setMatrixAt(i, dummy.matrix);
  }
  group.add(rays);
  // A reflected image of rear service lights travelling over the pane.
  const glass = new T.Mesh(
    new T.PlaneGeometry(62, 17),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader,
      fragmentShader: `
 varying vec3 p;
 void main(){
   vec3 d=normalize(p-cameraPosition);
   vec2 wall=p.xy+d.xy*(11.4/max(.025,-d.z));
   float x=abs(mod(wall.x+3.,6.)-3.);
   float glint=exp(-x*19.)*smoothstep(.2,.6,wall.y)*(1.-smoothstep(4.,4.5,wall.y));
   glint+=exp(-abs(wall.y-5.39)*18.)*smoothstep(.44,.71,x);
   float fresnel=pow(1.-abs(d.z),4.);
   float butt=1.-smoothstep(.002,.022,abs(mod(p.x,12.)-6.));
   gl_FragColor=vec4(.43,.82,.98,.012+.24*fresnel+.068*glint+.13*butt);
 }`,
    }),
  );
  glass.position.y = 8.5;
  glass.renderOrder = 5;
  group.add(glass);
  const motes = new T.BufferGeometry();
  motes.setAttribute(
    'position',
    new T.Float32BufferAttribute(Array.from({ length: 4500 * 3 }, rand), 3),
  );
  const particles = new T.Points(
    motes,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `uniform float tide,day; varying float a;
 void main(){
  float bubble=step(.82,fract(position.y*5.1));
  vec3 p=position*vec3(55.,19.,-33.)+vec3(-27.5,-1.,-1.);
  p.x=mix(p.x,(floor((p.x+4.)/10.)-.4)*10.+.56*position.y,bubble);
  p.x+=.26*sin(tide*1.55+position.z*53.);
  p.y=mod(p.y+tide*(.084+.69*bubble)*(.87+position.z),18.)-1.;
  vec4 mv=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*mv;
  gl_PointSize=clamp((19.+46.*bubble)/max(1.,-mv.z),1.,8.);
  a=(.32+.68*day)*(.18+.39*bubble)*smoothstep(-43.,-7.,mv.z);
 }`,
      fragmentShader: `varying float a;
 void main(){
  float r=length(gl_PointCoord-.5);
  gl_FragColor=vec4(.56,.91,1.,a*(1.-smoothstep(.29,.49,r))*(.29+.71*smoothstep(.02,.3,r)));
 }`,
    }),
  );
  particles.frustumCulled = false;
  group.add(particles);
}

export function aquariumRoom(scene) {
  let seed = 7751;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const group = new T.Group(),
    maps = [];
  const uniforms = { waves: { value: rippleMap(rand) }, tide: { value: 0 }, day: { value: 1 } };
  const env = mural((ctx, w, h) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    for (const [k, c] of [
      [0, '#c8faff'],
      [0.29, '#4085b0'],
      [0.42, '#135179'],
      [0.61, '#071723'],
      [1, '#163448'],
    ])
      gradient.addColorStop(k, c);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 13; i++) {
      ctx.fillStyle = i % 2 ? '#e1f8ff' : '#41edff';
      ctx.fillRect(i * 38, 33, 29, 8);
      ctx.fillRect(i * 38, 101, 3, 33);
    }
  }, 512);
  env.mapping = T.EquirectangularReflectionMapping;
  const original = {
    background: scene.background,
    fog: scene.fog,
    environment: scene.environment,
    environmentIntensity: scene.environmentIntensity,
  };
  scene.background = new T.Color(0x02152c);
  scene.fog = new T.FogExp2(0x03416e, 0.032);
  scene.environment = env;
  maps.push(env, uniforms.waves.value);
  scene.add(group);
  const decorated = new WeakSet();
  function illuminate(root) {
    root.traverse((o) => {
      for (const mat of [].concat(o.material))
        if (mat?.isMeshStandardMaterial && !decorated.has(mat)) {
          caustics(mat, uniforms);
          mat.needsUpdate = true;
          decorated.add(mat);
        }
    });
  }
  const plants = garden(group, rand);
  illuminate(group);
  const key = new T.DirectionalLight(0xfff2dd, 2.35),
    rim = new T.DirectionalLight(0x54eaff, 1.89);
  key.position.set(-4, 10, 3);
  rim.position.set(4, 5, -7);
  const fill = new T.HemisphereLight(0x9af4ff, 0x386d93, 1.25);
  const pale = scene.fog.color.clone(),
    dark = new T.Color(0x031127);
  group.add(key, rim, fill);
  promenade(group, maps);
  column(group, uniforms, rand);
  return {
    illuminate,
    update(dt, t, eye, night = false) {
      uniforms.tide.value = t;
      plants.update(t);
      // Keep the emergency light strips and photophores on independent circuits.
      const day = (uniforms.day.value = T.MathUtils.damp(
        uniforms.day.value,
        night ? 0 : 1,
        4.4,
        dt,
      ));
      key.intensity = (2.34 + 0.16 * cos(t * 0.31)) * (0.025 + 0.975 * day);
      rim.intensity = 0.26 + 1.63 * day;
      fill.intensity = 0.066 + 1.184 * day;
      scene.fog.color.lerpColors(dark, pale, day);
      scene.environmentIntensity = 0.048 + 0.952 * day;
    },
    dispose() {
      plants.dispose();
      group.traverse((o) => {
        if (o.isInstancedMesh || o.isReflector) o.dispose();
        if (!o.isReflector) o.material?.dispose();
        o.geometry?.dispose();
      });
      for (const map of maps) map.dispose();
      group.removeFromParent();
      group.clear();
      Object.assign(scene, original);
    },
  };
}
