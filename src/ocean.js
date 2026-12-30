import * as T from 'three';
import { seabed } from './seabed.js';
import { pelagic } from './pelagic.js';
import { oceanDrive } from './ocean-drive.js';
import { reefFish } from './reef-fish.js';
import { rippleMap, surfaceCode, caustics } from './reef-light.js';

const { max, sin, cos } = Math;
const { clamp, euclideanModulo: mod } = T.MathUtils;

function oceanLight(scene) {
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
  };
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
      vertexShader: `uniform vec3 pilot,drift; uniform float tide,thrust,light;
 varying float alpha,wake;
 void main(){
 vec3 p=position;
 wake=step(.9,p.x);
 float age=fract(tide*(.61+p.z*.28)+p.y);
 float theta=p.z*6.283;
 vec3 v=mod(p*32.-cameraPosition+vec3(.12,.054,.03)*tide,32.)-16.;
 alpha=.62*smoothstep(0.,.44,p.z)*(1.-smoothstep(5.,15.,length(v)))*(.36+.64*light);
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
  return {
    update(t, p, velocity, day) {
      const light = (0.069 + 0.931 * day) * Math.exp(0.032 * p.y);
      fog.color.copy(tint).multiplyScalar(light);
      sun.intensity = 3.16 * light;
      sky.intensity = 0.45 + 1.28 * light;
      rim.intensity = 0.35 + 0.72 * light;
      sun.target.position.copy(p);
      sun.position.set(-19, 50, -13).add(p);
      scene.environmentIntensity = 0.28 + 0.77 * light;
      scene.environmentRotation.y = 0.1 * sin(t * 0.39);
      uniforms.light.value = light;
      lights.tide.value = t;
      uniforms.pilot.value.copy(p);
      uniforms.drift.value.copy(velocity);
      uniforms.thrust.value = clamp(velocity.length() * 0.105, 0, 1);
    },
    dispose() {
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

export function oceanWorld(initial, seed = 1) {
  const scene = new T.Scene();
  const bed = seabed(scene, seed),
    wild = pelagic(scene, bed.floor);
  const shoal = reefFish(scene);
  const little = shoal.fish;
  for (const fish of little) fish.scale.multiplyScalar(1.5);
  const light = oceanLight(scene);
  function shift(dx, dz) {
    bed.shift(dx, dz);
    wild.shift(dx, dz);
  }
  const drive = oceanDrive(bed.floor, shift, initial);
  const forward = new T.Vector3();
  const local = { H: bed.floor, b: { weather: 'Sea', i: -1 } };
  const world = {
    scene,
    local,
    drive,
    shift,
    animals: wild.animals,
    zoom: 1,
    target: null,
    update(dt, t, yaw, day = 1, wake = true) {
      const { position: p, velocity, offset } = drive;
      bed.update(dt, t, p);
      forward.set(-sin(yaw), 0, -cos(yaw));
      wild.update(dt, t, p, velocity, forward);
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
      light.update(t, p, wake ? velocity : forward.setScalar(0), day);
    },
    nearest(kind) {
      let best = Infinity,
        choice = null;
      for (const a of wild.animals) {
        const d = a.position.distanceTo(drive.position);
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
        wild.animals.map((a) => a.root),
        true,
      )[0];
      if (!hit || hit.distance > 50) return null;
      for (let o = hit.object; o; o = o.parent) {
        const a = wild.animals.find((a) => a.root === o);
        if (a) return a;
      }
    },
    dispose() {
      light.dispose();
      wild.dispose();
      shoal.dispose();
      bed.dispose();
      scene.clear();
    },
  };
  return world;
}
