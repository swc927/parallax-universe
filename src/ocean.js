import { alienSchool } from './alien-school.js';
import { encounters } from './encounters.js';
import { swimmer } from './tank-life.js';
import { seaTransfer } from './sea-transfer.js';
import { alienSea } from './other-seas.js';
import { deepLife } from './deep-life.js';
import { hadal } from './hadal.js';
import { daylight } from './trench.js';
import * as T from 'three';
import { seabed } from './seabed.js';
import { pelagic } from './pelagic.js';
import { oceanDrive } from './ocean-drive.js';
import { reefFish } from './reef-fish.js';
import { rippleMap, surfaceCode, caustics } from './reef-light.js';

const { max, sin, cos } = Math;
const { clamp, euclideanModulo: mod } = T.MathUtils;

// Flecks backscatter the beam, with occasional cyan pulses as the hull
// disturbs the water. Integrating the optical offset prevents flicker
// when an accelerated descent moves many metres per rendered frame.
function marineSnow(scene, uniforms, random) {
  const geo = new T.BufferGeometry();
  const offset = new T.Vector3(),
    previous = new T.Vector3(),
    step = new T.Vector3();
  geo.setAttribute(
    'position',
    new T.Float32BufferAttribute(Array.from({ length: 3 * 4600 }, random), 3),
  );
  const m = new T.ShaderMaterial({
    uniforms: { ...uniforms, waterShift: { value: offset } },
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
    toneMapped: false,
    vertexShader: `
     uniform vec3 waterShift,torch,gimbal,cone,pilot;
     uniform float tide,light,thrust;
     varying vec3 fleck;
     varying float strength;
     void main(){
       vec3 r=position;
       float phase=90.*r.z;
       vec3 loop=vec3(.37*sin(phase+.24*tide),-tide*(.053+.16*r.y),.24*cos(phase+tide*.33));
       vec3 p=mod(30.*r+loop-waterShift+15.,30.)-15.;
       vec3 view=p+pilot-cameraPosition;
       vec3 beamRay=pilot+p-torch;
       float range=length(beamRay);
       float lit=smoothstep(cone.x-.12,cone.x,dot(normalize(beamRay),gimbal))*cone.y;
       lit*=1.-smoothstep(.45*cone.z,cone.z+.001,range);
       float edge=1.-smoothstep(9.,15.,length(p));
       float excitation=.25+thrust*(1.-smoothstep(2.,6.,length(p)));
       float blink=pow(.5+.5*sin(phase+tide*(.6+r.x*.7)),8.);
       float sparkle=step(.88,r.z)*blink;
       fleck=mix(vec3(.25,.65,.96),vec3(.25,1.,.87),step(.88,r.z));
       fleck=mix(fleck,vec3(.89,.97,1.),lit);
       float radius=1.25+3.5*r.x*r.x+sparkle*6.;
       vec4 eye=vec4(mat3(viewMatrix)*view,1.);
       strength=edge*(.08+.22*r.y+1.9*lit+sparkle*excitation*4.);
       strength*=smoothstep(.5,1.5,-eye.z)*(.84-.5*light);
       gl_PointSize=clamp(radius*6./max(.15,-eye.z),1.,14.);
       gl_Position=projectionMatrix*eye;
     }`,
    fragmentShader: `varying vec3 fleck;varying float strength;
     void main(){
       vec2 p=gl_PointCoord-.5;
       float d=dot(p,p);
       gl_FragColor=vec4(fleck,clamp(strength*(.25*exp(-16.*d)+.88*exp(-110.*d)),0.,1.));
     }`,
  });
  const points = new T.Points(geo, m);
  points.frustumCulled = false;
  scene.add(points);
  let last = null;
  return {
    update(t, p) {
      step.subVectors(p, previous).clampLength(0, Math.max(0, t - (last ?? t)) * 17);
      offset.add(step);
      previous.copy(p);
      last = t;
    },
    dispose() {
      points.removeFromParent();
      geo.dispose();
      m.dispose();
    },
  };
}

function oceanLight(scene, trench) {
  let state = 50187;
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const sun = new T.DirectionalLight(0xe2fbff, 2.8);
  const sky = new T.HemisphereLight(0xa3eaff, 0x628ba0, 1.5);
  const rim = new T.DirectionalLight(0x7eeaff, 1.2);
  rim.position.set(2, 1, 3);
  scene.add(sun, sun.target, sky, rim);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, {
    left: -22,
    right: 22,
    bottom: -22,
    top: 22,
    near: 1,
    far: 105,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.00018;
  sun.shadow.normalBias = 0.027;
  const fog = (scene.fog = new T.FogExp2(0x056b92, 0.038));
  scene.background = fog.color;
  const lights = { waves: { value: rippleMap(random) }, tide: { value: 0 } };
  const used = new Set();
  scene.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material))
      if (m?.isMeshStandardMaterial && !used.has(m)) {
        used.add(m);
        caustics(m, lights);
      }
  });
  // A broken band of sky for chrome and glass under the rippled surface.
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d'),
    g = ctx.createLinearGradient(0, 0, 0, 256);
  for (const [s, c] of [
    [0, '#e7ffff'],
    [0.3, '#62c9de'],
    [0.48, '#02547b'],
    [0.55, '#052c45'],
    [1, '#0a1a27'],
  ])
    g.addColorStop(s, c);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 450; i++) {
    ctx.fillStyle = random() < 0.58 ? '#063e6844' : '#cbffff8a';
    ctx.fillRect(random() * 512, random() * 104, random() * 28, random() * 3);
  }
  const env = (scene.environment = new T.CanvasTexture(canvas));
  env.mapping = T.EquirectangularReflectionMapping;
  env.colorSpace = T.SRGBColorSpace;
  const uniforms = {
    ...lights,
    sea: { value: fog.color },
    light: { value: 1 },
    pilot: { value: new T.Vector3() },
    drift: { value: new T.Vector3() },
    thrust: { value: 0 },
    torch: { value: new T.Vector3() },
    gimbal: { value: new T.Vector3(0, -1, 0) },
    cone: { value: new T.Vector3(1, 0, 0) },
  };
  const snow = trench ? marineSnow(scene, uniforms, random) : null;
  // Intersect the view ray with the surface. An oblique ray travels
  // farther through the column so its surface image fades into the blue.
  const dome = new T.Mesh(
    new T.SphereGeometry(72, 32, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms,
      vertexShader: `varying vec3 ray;
 void main(){ray=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);}`,
      fragmentShader:
        surfaceCode +
        `
 uniform vec3 sea; uniform float light;varying vec3 ray;
 void main(){
 vec3 d=normalize(ray);
 float r= -cameraPosition.y/max(.001,d.y);
 vec2 p=(cameraPosition.xz+d.xz*r)*.068;
 vec2 s=texture2D(waves,p+tide*vec2(.007,.011)).rg;
 vec2 q=texture2D(waves,p.yx*1.62-.009*tide+.035*s.y).rg;
 float glitter=(s.y+q.y-.82);
 vec3 n=normalize(d+vec3(s.y-.4,glitter,q.y-.4)*.12);
 float glow=max(dot(n,normalize(vec3(-.38,1.,-.26))),.0);
 float rim=smoothstep(.51,.86,n.y);
 float a=exp(-max(r,0.)*.042)*smoothstep(.018,.34,d.y);
 vec3 water=vec3(.028,.42,.57)+rim*vec3(.19,.33,.28)+.36*glitter+vec3(.16,.31,.3)*(s.x*.54+q.x);
 water+=vec3(1.,1.2,1.1)*(pow(glow,19.)*.88+pow(glow,132.)*3.);
 vec3 c=mix(sea,water*light,a);
 float beam=pow(max(0.,dot(d,normalize(vec3(-.38,1.,-.26)))),3.);
 float fan=atan(d.z+.26*d.y,d.x+.38*d.y);
 c+=light*vec3(.03,.1,.11)*beam*(.53+.22*sin(32.*fan+tide*.42)+.22*cos(57.*fan-tide*.49));
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
    }),
  );
  dome.frustumCulled = false;
  dome.renderOrder = -50;
  const geo = new T.BufferGeometry();
  geo.setAttribute(
    'position',
    new T.Float32BufferAttribute(Array.from({ length: 3 * 2450 }, random), 3),
  );
  const motes = new T.Points(
    geo,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `uniform vec3 pilot,drift,torch,gimbal,cone; uniform float tide,thrust,light;
 varying float alpha,wake;
 void main(){
 vec3 p=position;
 wake=step(.9,p.x);
 float age=fract(tide*(.61+p.z*.28)+p.y);
 float theta=p.z*6.283;
 vec3 v=mod(p*32.-cameraPosition+vec3(.12,.054,.03)*tide,32.)-16.;
 alpha=.62*smoothstep(0.,.44,p.z)*(1.-smoothstep(5.,15.,length(v)))*(.36+.64*light);
 // Marine snow is brightest in the exact volume lit by the pilot.
 vec3 ray=cameraPosition+v-torch;
 float beam=smoothstep(cone.x-.09,cone.x,dot(normalize(ray),gimbal))*cone.y;
 beam*=1.-smoothstep(cone.z*.48,cone.z+.01,length(ray));
 alpha+=beam*.82*smoothstep(0.,.3,p.z)*(1.-smoothstep(10.,16.,length(v)));
 if(wake>.5){
   v=pilot-cameraPosition+vec3(cos(theta),0.,sin(theta))*(1.23+age*.88)-drift*age*.77;
   v.y+=age*(.42+p.x*1.5)+p.x-.85;
   alpha=thrust*.74*(1.-age);
 }
 vec4 eye=vec4(mat3(viewMatrix)*v,1.);
 gl_Position=projectionMatrix*eye;
 gl_PointSize=clamp((wake>.5?36.:12.)*(.5+p.y)/max(.4,-eye.z),1.,10.);
 }`,
      fragmentShader: `varying float alpha,wake;
 void main(){float d=length(gl_PointCoord-.5)*2.;
 float a=1.-smoothstep(.1,.99,d);
 if(wake>.5)a=(1.-smoothstep(.73,.98,d))*(.15+.85*smoothstep(.32,.72,d));
 gl_FragColor=vec4(.61,.92,1.,alpha*a);}`,
    }),
  );
  motes.frustumCulled = false;
  // Long slanted columns of scattered sunlight. Their bases are anchored
  // in world space and wrap beyond the fog, so the craft can fly through.
  const shafts = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      vertexShader: `varying vec2 st; varying float strength;
    uniform float tide;
    void main(){
      st=uv;
      vec3 origin=instanceMatrix[3].xyz;
      origin.xz=cameraPosition.xz+mod(origin.xz-cameraPosition.xz+36.,72.)-36.;
      float y=uv.y-1.;
      float wobble=.6*sin(tide*.41+instanceMatrix[0].x*13.);
      vec3 column=origin+vec3(-.38,1.,-.26)*y*36.;
      vec3 v=column+vec3(viewMatrix[0][0],0.,viewMatrix[2][0])*(position.x*instanceMatrix[0].x+wobble);
      vec4 eye=viewMatrix*vec4(v,1.);
      strength=(1.-smoothstep(12.,33.,-eye.z))*smoothstep(.75,6.,-eye.z);
      gl_Position=projectionMatrix*eye;
    }`,
      fragmentShader: `varying vec2 st;varying float strength;uniform float light;
    void main(){
      float band=pow(max(0.,sin(3.14159*st.x)),3.);
      gl_FragColor=vec4(.32,.79,1.,strength*light*band*st.y*st.y*.125);
    }`,
    }),
    165,
  );
  for (let i = 0; i < shafts.count; i++)
    shafts.setMatrixAt(
      i,
      new T.Matrix4()
        .makeScale(0.23 + random() ** 2 * 5, 1, 1)
        .setPosition(random() * 72, 0, random() * 72),
    );
  shafts.frustumCulled = false;
  scene.add(shafts);
  scene.add(dome, motes);
  const tint = new T.Color(0x075f87);
  const dark = new T.Color(0x010817);
  const abyss = new T.Color(0x000108);
  return {
    sun,
    sky,
    rim,
    dome,
    shafts,
    motes,
    uniforms,
    update(t, p, velocity, day, beam) {
      const light = trench ? daylight(-p.y, day) : (0.069 + 0.931 * day) * Math.exp(0.032 * p.y);
      fog.color.copy(tint).multiplyScalar(light);
      sun.intensity = 3.16 * light;
      sky.intensity = 0.45 + 1.28 * light;
      rim.intensity = 0.35 + 0.72 * light;
      sun.target.position.copy(p);
      sun.position.set(-19, 50, -13).add(p);
      scene.environmentIntensity = 0.28 + 0.77 * light;
      snow?.update(t, p);
      if (trench) {
        // Sky contribution is gone by 1,000 m. The remaining soft blue
        // fill represents reflected instrument light from the vessel.
        fog.color.add(dark.clone().lerp(abyss, clamp((-p.y - 950) / 9700, 0, 1)));
        fog.density = 0.036 + 0.004 * clamp(-p.y / 10500, 0, 1);
        sky.intensity = 0.045 + 1.58 * light;
        rim.intensity = 0.12 + 1.19 * light;
        scene.environmentIntensity = 0.055 + 0.98 * light;
        shafts.visible = p.y > -410;
        sun.castShadow = p.y > -950;
      }
      if (beam) {
        uniforms.torch.value.copy(beam.origin);
        uniforms.gimbal.value.copy(beam.direction);
        uniforms.cone.value.set(Math.cos(beam.angle), beam.brightness, beam.range);
      } else uniforms.cone.value.y = 0;
      scene.environmentRotation.y = 0.1 * sin(t * 0.39);
      uniforms.light.value = light;
      lights.tide.value = t;
      uniforms.pilot.value.copy(p);
      uniforms.drift.value.copy(velocity).clampLength(0, 20);
      uniforms.thrust.value = clamp(velocity.length() * 0.105, 0, 1);
    },
    dispose() {
      snow?.dispose();
      shafts.dispose();
      for (const obj of [dome, motes, shafts]) {
        obj.geometry.dispose();
        obj.material.dispose();
      }
      lights.waves.value.dispose();
      env.dispose();
      sun.shadow.dispose();
    },
  };
}

export function oceanWorld(initial, seed = 1, trench = false, trip = null) {
  const foreign = trip && trip.body.id !== 'earth';
  const scene = new T.Scene();
  const terrain = new T.Group(),
    surface = new T.Group();
  scene.add(surface);
  const bed = trench ? hadal(terrain, seed) : seabed(terrain, seed);
  if (!trench) scene.add(terrain);
  const wild = foreign
    ? alienSchool(surface, trip.body.id, bed.floor, swimmer)
    : pelagic(surface, bed.floor);
  const meetings = trip ? encounters(bed.floor) : null;
  const shoal = foreign ? null : reefFish(surface);
  const little = shoal?.fish || [];
  for (const fish of little) fish.scale.multiplyScalar(1.5);
  const small = trip
    ? little.map((root, i) => ({
        root,
        kind: root.userData.kind,
        name: root.name,
        length: root.scale.x,
        position: root.position,
        seed: 803 + i * 113,
        small: true,
        reaction: 'Swimming with the shoal',
        alert: 0,
      }))
    : [];
  const light = oceanLight(scene, trench);
  const alien = foreign ? alienSea(scene, trip.body.id, bed.floor, light) : null;
  if (trench) scene.add(terrain);
  let deep = null;
  const pelagicZone = new T.Group();
  if (trench) scene.add(pelagicZone);
  function shift(dx, dz) {
    bed.shift(dx, dz);
    deep?.shift(dx, dz);
    wild?.shift(dx, dz);
    world.transport?.shift(dx, dz);
    meetings?.shift(dx, dz);
  }
  const drive = oceanDrive(bed.floor, shift, initial, trench);
  const forward = new T.Vector3();
  const local = { trench, H: bed.floor, b: { weather: 'Sea', i: -1 } };
  const world = {
    scene,
    local,
    drive,
    shift,
    trench,
    get animals() {
      const local = deep && drive.depth >= 65 ? deep.animals : [...(wild?.animals || []), ...small];
      if (!world.transport) return local;
      return [...world.transport.guests, ...world.transport.showNative(local)];
    },
    zoom: 1,
    target: null,
    update(dt, t, yaw, day = 1, wake = true, beam = null) {
      const { position: p, velocity, offset } = drive;
      terrain.visible = !trench || p.y < -10600;
      if (terrain.visible) bed.update(dt, t, p);
      forward.set(-sin(yaw), 0, -cos(yaw));
      surface.visible = !trench || p.y > -65;
      if (surface.visible) wild.update(dt, t, p, velocity, forward, beam);
      if (surface.visible && !foreign) {
        shoal.update(dt, t);
        // Local schools circulate around fixed water columns. Recycle them
        // on the far side of the visibility radius as the ship travels.
        for (const [i, o] of little.entries()) {
          const v = o.position;
          v.x = p.x + mod(v.x * 4.6 + 22 - p.x - offset.x, 44) - 22;
          v.z = p.z + mod(v.z * 4.6 + 17 - p.z - offset.z, 44) - 22;
          const bottom = bed.floor(v.x, v.z);
          v.y = clamp(-11 + v.y * 2.3 + (i > 27 ? -4 : 0), bottom + 0.43, -0.36);
          const d = v.distanceTo(p);
          if (d < 4.7) {
            v.addScaledVector(v.clone().sub(p), ((4.7 - d) * 0.42) / max(d, 0.01));
            v.y = clamp(v.y, bottom + 0.23, -0.24);
          }
        }
      }
      if (trench) {
        pelagicZone.visible = !surface.visible;
        if (pelagicZone.visible) {
          deep ??= deepLife(pelagicZone, bed.floor);
          deep.update(dt, t, p, velocity, forward, beam);
        }
      }
      light.update(t, p, wake ? velocity : forward.setScalar(0), day, beam);
      alien?.update(dt, t, p, offset);
      world.transport?.update(dt, t, beam);
      const active = world.animals;
      meetings?.update(active, dt, p, world.target);
      if (world.target && !active.includes(world.target)) world.target = null;
      if (world.kind && !active.some((a) => a.kind === world.kind)) world.kind = null;
    },
    nearest(kind) {
      let best = Infinity,
        choice = null;
      for (const a of world.animals) {
        const d =
          a.position.distanceTo(drive.position) +
          (a.small && !kind ? 32 : 0) -
          (!kind && a.exposure > 0.045 ? Math.min(16, a.exposure * 48) : 0);
        if ((!kind || a.kind === kind) && d < best) {
          best = d;
          choice = a;
        }
      }
      return choice;
    },
    pick(cam, x, y) {
      const ray = new T.Raycaster();
      ray.setFromCamera(new T.Vector2((x / innerWidth) * 2 - 1, 1 - (2 * y) / innerHeight), cam);
      const hit = ray.intersectObjects(
        world.animals.filter((a) => !world.watch?.omitted?.has(a)).map((a) => a.root),
        true,
      )[0];
      if (!hit || hit.distance > 50) return null;
      for (let o = hit.object; o; o = o.parent) {
        const a = world.animals.find((a) => a.root === o);
        if (a) return a;
      }
    },
    dispose() {
      meetings?.dispose();
      world.transport?.dispose();
      alien?.dispose();
      light.dispose();
      wild?.dispose();
      deep?.dispose();
      shoal?.dispose();
      bed.dispose();
      scene.clear();
    },
  };
  if (trip) world.transport = seaTransfer(world, trip);
  return world;
}
