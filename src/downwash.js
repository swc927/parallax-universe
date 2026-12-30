import * as T from 'three';
import { installWake } from './wake.js';
import { random } from './space.js';

const { smoothstep: smooth, clamp } = T.MathUtils;
const { sin, cos, exp, hypot, min, max } = Math;
const sea = -1.15;

// One tile for breaking up the foam, curling mist and floating grains.
// Sample at several scales on the GPU. The underlying noise is seamless.
function turbulence(rand) {
  const bytes = new Uint8Array(128 * 128);
  for (let n = 0; n < bytes.length; n++) bytes[n] = rand() * 256;
  const tex = new T.DataTexture(bytes, 128, 128, T.RedFormat);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.generateMipmaps = tex.needsUpdate = true;
  return tex;
}

// One instanced pass. The coarse particles expand as they entrain air;
// fine droplets and saltating sand streak along their actual motion.
function plume(tile, count) {
  const g = new T.InstancedBufferGeometry();
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const channel = (name) => {
    const a = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    a.setUsage(T.DynamicDrawUsage);
    g.setAttribute(name, a);
    return a;
  };
  const place = channel('place'),
    look = channel('look'),
    motion = channel('movement');
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.FrontSide,
    uniforms: {
      field: { value: tile },
      sun: { value: new T.Vector3() },
      light: { value: 1 },
      clock: { value: 0 },
      head: { value: new T.Vector4() },
      axis: { value: new T.Vector4() },
      tint: { value: new T.Color() },
    },
    vertexShader: `
      attribute vec4 place, look, movement;
      varying vec2 variedUV; varying vec4 shade; varying float puff; varying float seed;
      uniform vec3 sun;uniform float light;uniform vec4 head,axis;uniform vec3 tint;
      void main(){
        vec4 mv=viewMatrix*vec4(place.xyz,1.);
        vec2 corner=position.xy;
        puff=step(.1,place.w);
        seed=movement.w;
        vec2 vel=(mat3(viewMatrix)*movement.xyz).xy;
        vec2 tangent=vel/max(.001,length(vel));
        if (length(vel)<.001)tangent=vec2(1.,0.);
        float tail=min(.094,length(vel)*.009);
        vec2 stretch=vec2(place.w+(puff>.5?.54*place.w:tail),place.w);
        mv.xy+=mat2(tangent,vec2(-tangent.y,tangent.x))*(corner*stretch);
        gl_Position=projectionMatrix*mv;
        variedUV=corner;
        vec3 sight=normalize(cameraPosition-place.xyz);
        float glint=pow(max(0.,-dot(sight,sun)),4.);
        vec3 delta=place.xyz-head.xyz;
        float lamp=smoothstep(axis.w,min(axis.w+.045,1.001),dot(normalize(delta),axis.xyz))*
          min(3.,head.w/max(.3,dot(delta,delta)));
        vec3 illumination=light*mix(vec3(.83,.8,.77),vec3(1.73,1.4,1.2),glint)+
          vec3(.012,.019,.029)+vec3(.8,.94,1.)*lamp+tint*.045;
        shade=vec4(look.rgb*illumination,look.a*smoothstep(.5,1.6,-mv.z));
      }`,
    fragmentShader: `
      varying vec2 variedUV; varying vec4 shade; varying float puff; varying float seed;
      uniform sampler2D field;uniform float clock;
      void main(){
        float d=dot(variedUV,variedUV);
        if(d>1.)discard;
        float a=1.-d;
        if(puff>.5){
          vec2 q=variedUV*.042+seed;
          float n=texture2D(field,q+vec2(.007,-.016)*clock).r;
          n+=.52*texture2D(field,q*2.37+clock*.008).r;
          n+=.29*texture2D(field,q*6.1-clock*.013).r;
          a*=a*smoothstep(.35,1.26,n);
        }
        gl_FragColor=vec4(shade.rgb,a*shade.a);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(g, mat);
  mesh.name = 'Surface drift';
  mesh.frustumCulled = false;
  mesh.visible = false;
  g.instanceCount = 0;
  mesh.renderOrder = 3;
  mesh.onBeforeRender = (_, scene) => {
    const u = mat.uniforms;
    const lamp = scene.children.find((l) => l.isSpotLight && l.intensity > 0);
    if (lamp) {
      const p = lamp.position,
        d = lamp.target.position;
      u.head.value.set(p.x, p.y, p.z, lamp.intensity * 0.12);
      u.axis.value.set(d.x - p.x, d.y - p.y, d.z - p.z, 0).normalize();
      u.axis.value.w = cos(lamp.angle);
    } else {
      u.head.value.set(0, -10, 0, 0);
      u.axis.value.set(0, -1, 0, 0.9);
    }
  };
  return { mesh, place, look, motion, u: mat.uniforms };
}

export function downwash(env, b, region, city, water) {
  if (b.giant) return null;
  const rand = random(4732 + b.i),
    tile = turbulence(rand);
  const waterWake = water ? installWake(water.material, tile) : null;
  const count = water ? 3520 : 1850;
  const { mesh, place, look, motion, u } = plume(tile, count);
  env.add(mesh);
  const earth = b.i === 0,
    vacuum = b.weather === 'Vacuum';
  const dry = region?.sand || b.i === 4 || b.i === 3;
  const cold = region?.ice || b.i === 14;
  const earthDust = city ? 0.09 : region?.trees ? 0.28 : 0.49;
  const waterTint = new T.Color(0xd9f5ff);
  const snowTint = new T.Color(0xe1eeff);
  const mistTint = new T.Color(0xa8c1cf);
  const dustTint = new T.Color(
    cold
      ? 0xdce7fa
      : b.i === 4
        ? 0xd7966e
        : vacuum
          ? 0xb8b9bc
          : dry
            ? 0xffd091
            : earth
              ? 0xc3ac80
              : 0xc98d70,
  );
  const heap = Array.from({ length: count }, () => ({ life: 0 }));
  let next = 0,
    strength = 0,
    lastX = 0,
    lastZ = 0,
    clock = 0,
    debt = 0;
  function update(dt, site, day, shadeColor) {
    const body = site.craft.position,
      x = body.x,
      z = body.z;
    const terrain = site.H(x, z),
      wet = earth && terrain < sea;
    const clearance = body.y - (wet ? sea : terrain);
    const live = !!site.local?.active && clearance > 0;
    const speed = site.local?.speed || 0;
    const width = 1.6 + clamp(clearance, 0, 12) * 0.225;
    const power = live ? (1 - smooth(clearance, 3, vacuum ? 9 : 20)) ** 1.65 : 0;
    const distance = hypot(x - lastX, z - lastZ);
    if (distance > 12) strength = 0;
    strength += (power - strength) * (1 - exp(-dt * (power > strength ? 10 : 6)));
    if (strength < 0.001) strength = 0;
    clock += dt;
    const energy = strength * (1 - 0.24 * smooth(speed, 8, 47));
    waterWake?.(dt, x, z, width * 1.28, wet ? Math.sqrt(energy) : 0);
    if (!strength && !mesh.visible) {
      lastX = x;
      lastZ = z;
      return;
    }
    const v = site.local?.velocity;
    const wind = site.weather ? 4.6 : 0.84;
    const generate = wet ? 3260 : dry ? 1560 : vacuum ? 810 : earth ? 1250 * earthDust : 1050;
    debt += dt * generate * energy;
    // Birth positions interpolate along the swept path to leave a real trail,
    // rather than keeping an entire cloud rigidly attached to the vehicle.
    while (debt >= 1) {
      debt -= 1;
      const age = rand() * dt,
        f = dt && distance < 12 ? age / dt : 0;
      const angle = rand() * Math.PI * 2;
      const dx = cos(angle),
        dz = sin(angle);
      const r = width * (wet ? 0.62 + 0.96 * rand() : 0.31 + 0.81 * rand());
      const px = x + (lastX - x) * f + dx * r,
        pz = z + (lastZ - z) * f + dz * r;
      const ground = site.H(px, pz),
        spray = earth && ground < sea;
      if (absHeight(ground, spray, body.y) > 21) continue;
      const cloud = !vacuum && rand() < (spray ? 0.12 : 0.187);
      // Air shedding from different sectors breaks up the plume. The
      // phase advances slowly across the hull while eddies pass through.
      const eddy =
        0.34 +
        0.66 * smooth(sin(angle * 7 - clock * 1.4 + sin(angle * 4 + clock * 2.7)), -0.43, 0.68);
      const speedOut =
        (spray ? 4.6 + rand() * 9.6 : 3.2 + rand() * 7.6) *
        (0.57 + 0.43 * energy) *
        (cloud ? 0.62 + 0.42 * eddy : 1);
      const p = heap[next];
      next = (next + 1) % count;
      p.cloud = cloud;
      p.spray = spray;
      p.x = px;
      p.y = spray ? sea : ground;
      p.z = pz;
      p.vx = dx * speedOut - dz * 0.51 + clamp(v?.x || 0, -19, 19) * 0.11;
      p.vz = dz * speedOut + dx * 0.51 + clamp(v?.z || 0, -19, 19) * 0.11;
      p.vy =
        (cloud
          ? 0.67 + rand() * 1.45
          : vacuum
            ? 0.24 + rand() * 0.69
            : 0.42 + rand() ** 1.7 * (spray ? 5.41 : 2.47)) *
        (0.53 + 0.47 * energy);
      p.gravity = vacuum ? (b.i === 1 ? 1.62 : 3.7) : b.i === 4 ? 3.71 : 9.81;
      p.life = cloud ? (spray ? 0.75 : 0.96) * (0.86 + rand()) : (2 * p.vy) / p.gravity;
      p.age = age;
      p.opacity = cloud ? eddy * (spray ? 0.33 : 0.47) : 0.42 + rand() * 0.57;
      p.size = cloud
        ? 0.58 + rand() * 0.93
        : (spray ? 0.009 : 0.004) + rand() ** 2 * (spray ? 0.029 : 0.025);
      p.rand = rand();
      // Snow lifts as powder. Rain suppresses the fine, dry dust and
      // leaves a smaller amount of cool mist hovering over the soil.
      p.col = spray ? waterTint : dustTint;
      if (earth && site.weather && !spray) {
        p.col = site.snow ? snowTint : cloud ? mistTint : dustTint;
        p.opacity *= site.snow ? 0.84 : cloud ? 0.37 : 0.6;
        if (cloud && !site.snow) p.life *= 0.64;
      }
      p.brightness = cloud ? (spray ? 0.7 : 0.81) + rand() * 0.86 : rand() < 0.48 ? 0.18 : 1.66;
    }
    lastX = x;
    lastZ = z;
    let n = 0;
    for (const p of heap) {
      if (p.life <= 0) continue;
      const t = p.age;
      if (t >= p.life) {
        p.life = 0;
        continue;
      }
      const f = t / p.life;
      const dtDrag = p.cloud ? (1 - exp(-t * 1.7)) / 1.7 : t;
      const drift = p.cloud ? wind * (t - dtDrag) : 0;
      const px = p.x + p.vx * dtDrag + drift,
        pz = p.z + p.vz * dtDrag + drift * 0.26;
      let py = p.y + 0.045 + t * (p.vy - p.gravity * 0.5 * t);
      let opacity = p.opacity * (1 - smooth(f, 0.41, 1));
      if (p.cloud) {
        const ground = site.H(px, pz);
        py =
          (earth ? max(sea, ground) : ground) +
          0.09 +
          dtDrag * p.vy +
          0.17 * sin(f * 5 + p.rand * 8) * f;
        opacity *= smooth(f, 0, 0.22);
      }
      place.setXYZW(n, px, py, pz, p.size * (p.cloud ? 0.45 + 1.54 * f : 1));
      const m = p.brightness * (p.cloud ? 0.57 + 0.78 * f : 1);
      look.setXYZW(n, p.col.r * m, p.col.g * m, p.col.b * m, opacity);
      motion.setXYZW(n, p.vx, p.cloud ? 0.35 : p.vy - t * p.gravity, p.vz, p.rand);
      p.age += dt;
      n++;
    }
    mesh.visible = n > 0;
    if (n) {
      mesh.geometry.instanceCount = n;
      place.needsUpdate = look.needsUpdate = motion.needsUpdate = true;
      u.light.value = day * (site.weather ? 0.61 : 1);
      u.clock.value = clock;
      u.sun.value.copy(site.sun);
      u.tint.value.copy(shadeColor);
    }
  }
  return {
    update,
    dispose() {
      tile.dispose();
    },
  };
}
function absHeight(ground, spray, y) {
  return Math.abs(y - (spray ? sea : ground));
}
