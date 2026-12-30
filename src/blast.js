import * as T from 'three';
import { random } from './space.js';

const { min, max, exp, sin, cos, sqrt, PI } = Math;
const { smoothstep: smooth } = T.MathUtils;
const tau = PI * 2;
const DUST = 0,
  SMOKE = 1,
  FIRE = 2,
  BLAST = 3,
  EMBER = 4;
const gravity = [9.81, 1.62, 3.7, 8.87, 3.71];

// Sample different, continuously evolving slices through a small noise volume.
// A single sorted batch carries the hot core, rolling soot and settling dust.
function billows(rand) {
  const size = 48,
    limit = 980;
  const noise = new T.Data3DTexture(
    Uint8Array.from({ length: size ** 3 }, () => rand() * 256),
    size,
    size,
    size,
  );
  noise.format = T.RedFormat;
  noise.wrapS = noise.wrapT = noise.wrapR = T.RepeatWrapping;
  noise.minFilter = noise.magFilter = T.LinearFilter;
  noise.needsUpdate = true;
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  function channel(name) {
    const a = new T.InstancedBufferAttribute(new Float32Array(4 * limit), 4);
    a.setUsage(T.DynamicDrawUsage);
    geometry.setAttribute(name, a);
    return a;
  }
  const place = channel('place'),
    stage = channel('stage'),
    tint = channel('tint');
  const material = new T.ShaderMaterial({
    uniforms: { volume: { value: noise }, sun: { value: new T.Vector3() }, skyLight: { value: 1 } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec4 place,stage,tint;
      varying vec4 param,pigment;
      varying vec2 uvP;
      varying vec3 sunView;
      uniform vec3 sun;
      void main(){
        vec4 mv=viewMatrix*vec4(place.xyz,1.);
        uvP=position.xy;
        param=stage;
        pigment=tint;
        sunView=mat3(viewMatrix)*sun;
        pigment.a*=smoothstep(.08,.86,-mv.z/max(place.w,.1));
        mv.xy+=position.xy*place.w*vec2(1.,stage.w);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      uniform highp sampler3D volume;
      uniform float skyLight;
      varying vec4 param,pigment;
      varying vec2 uvP;
      varying vec3 sunView;
      float cloud(vec3 x){
        return texture(volume,x*(1./48.)).r;
      }
      void main(){
        vec2 q=uvP;
        float r2=dot(q,q);
        if(r2>=1.)discard;
        float kind=param.x,life=param.y,id=param.z;
        vec3 color;
        float alpha;
        if(kind>3.5){
          alpha=(1.-smoothstep(0.,.99,r2));
          color=mix(vec3(1.,.09,.001),vec3(1.6,1.,.3),alpha*alpha*(1.-life));
        } else {
          bool jet=kind>1.5 && kind<2.5;
          float hot=step(1.5,kind);
          float phase=life*(jet?4.:2.)+id;
          float c=cos(phase*.56),s=sin(phase*.56);
          if(jet){
            q.x+=.18*sin(3.*q.y+phase*2.)*(q.y+.68);
            q.x*=1.2+.51*q.y;
          }
          vec2 xy=mat2(c,s,-s,c)*q;
          vec3 p=vec3(xy, .77*sqrt(1.-r2)+phase)*2.13+vec3(id*2.6,id*7.,-id);
          p.y-=life*(jet?5.:1.8);
          float n=cloud(p)*.52+cloud(p.yzx*2.23)*.26+cloud(p.zxy*4.67)*.14+
            cloud(p*10.03)*.08;
          float roll=1.-dot(q,q)+1.45*(n-.5);
          float opacity=smoothstep(.01,.52,1.-r2);
          float depth=smoothstep(.025,.85,roll);
          float shade=clamp(.48+.39*dot(sunView,vec3(uvP,sqrt(1.-r2)))+.8*(n-.53),.04,1.);
          if(hot>.5){
            float heat=clamp(.73*roll+.7*(n-.47)-.72*life*life-(jet?.23*q.y:0.),0.,1.);
            vec3 ash=vec3(.021,.014,.012)*(.42+shade);
            vec3 red=mix(ash,vec3(.87,.04,.001),smoothstep(.02,.39,heat));
            vec3 gold=mix(red,vec3(1.25,.37,.009),smoothstep(.33,.65,heat));
            color=mix(gold,vec3(1.68,1.18,.54),smoothstep(.64,.95,heat));
            alpha=smoothstep(.08,.66,roll)*opacity*(jet?smoothstep(.0,.31,heat):1.);
          }else{
            float illumination=(.16+.91*skyLight)*(.21+shade);
            color=pigment.rgb*illumination*(.73+n*.52);
            if(kind>.5)color+=vec3(.18,.033,.005)*pow(max(0.,1.-life*3.),3.)*depth;
            alpha=depth*opacity*(.45+.7*n);
          }
        }
        gl_FragColor=vec4(color,min(1.,pigment.a*alpha));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.name = 'Fire, sparks and smoke';
  mesh.visible = false;
  const live = [];
  return {
    mesh,
    push(p) {
      if (live.length < limit) live.push(p);
    },
    draw(site, day, cam) {
      mesh.visible = live.length > 0;
      geometry.instanceCount = live.length;
      if (!mesh.visible) return;
      material.uniforms.sun.value.copy(site.sun);
      material.uniforms.skyLight.value = day;
      for (const p of live) p.depth = p.pos.distanceToSquared(cam.position);
      live.sort((a, b) => b.depth - a.depth);
      for (let i = 0; i < live.length; i++) {
        const p = live[i];
        place.setXYZW(i, p.pos.x, p.pos.y, p.pos.z, p.radius);
        stage.setXYZW(i, p.kind, p.progress, p.seed, p.stretch);
        tint.setXYZW(i, p.color.r, p.color.g, p.color.b, p.opacity);
      }
      for (const attribute of [place, stage, tint]) {
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, 4 * live.length);
        attribute.needsUpdate = true;
      }
      live.length = 0;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      noise.dispose();
    },
  };
}

export function blastField(env, b) {
  const rand = random(543003 + b.i);
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const vacuum = b.weather === 'Vacuum',
    g = gravity[b.i] ?? 9.81;
  const root = new T.Group();
  root.name = 'Impact effects';
  const particles = [],
    fragments = [],
    fires = [];
  const bright = new T.Color(0xffa850),
    soot = new T.Color(0x46413f);
  const soil = new T.Color(b.i === 4 ? 0xba6840 : b.i === 14 ? 0xbbc4d1 : 0x837465);
  const dust = new T.Color(0xb2a292);
  const light = new T.PointLight(0xff823d, 0, 40, 1.85);
  const part = new T.Object3D(),
    col = new T.Color();
  let haze,
    chips,
    clock = 0;
  function init() {
    if (haze) return;
    haze = billows(rand);
    chips = new T.InstancedMesh(
      new T.BoxGeometry(),
      new T.MeshStandardMaterial({ roughness: 0.84, metalness: 0.09 }),
      512,
    );
    chips.name = 'Impact fragments';
    chips.frustumCulled = false;
    chips.instanceMatrix.setUsage(T.DynamicDrawUsage);
    chips.castShadow = chips.receiveShadow = true;
    chips.count = 0;
    root.add(haze.mesh, chips);
    env.add(root);
  }
  function puff(kind, x, y, z, vx, vy, vz, size, life, opacity, delay = 0, color = bright) {
    if (particles.length >= 980) particles.shift();
    particles.push({
      kind,
      x,
      y,
      z,
      vx,
      vy,
      vz,
      size,
      life,
      alpha: opacity,
      start: clock + delay,
      seed: rand() * 99,
      stretch:
        kind === FIRE ? 1.55 + rand() * 0.68 : kind === EMBER ? 1.6 : kind === DUST ? 0.71 : 1.06,
      color,
      pos: new T.Vector3(),
    });
  }
  function debris(hit, scale, building, modern) {
    const p = hit.point,
      n = hit.normal;
    const count = (building ? 65 : 24) * (reduced ? 0.45 : 1);
    for (let i = 0; i < count; i++) {
      const a = i * 2.4 + rand() * 0.4;
      const v = (building ? 3 : 1.7) + rand() * (building ? 9 : 6);
      const outward = building ? v * 0.81 : 0;
      const w = (building ? 0.08 : 0.035) + (building ? 0.29 : 0.093) * rand() ** 2 * scale;
      if (fragments.length >= 512) fragments.shift();
      const color = building
        ? (modern
            ? [0x43505d, 0x99938c, 0xcac3b3, 0x224454]
            : [0x7a4332, 0x513c2d, 0x625a54, 0x90887e])[i % 4]
        : hit.kind === 'sand'
          ? 0xbb8052
          : soil;
      fragments.push({
        x: p.x + n.x * 0.25,
        y: p.y + 0.17 + n.y * 0.2,
        z: p.z + n.z * 0.25,
        vx: cos(a) * v + n.x * outward,
        vy: (building ? 3 : 2) + rand() * (building ? 11 : 6),
        vz: sin(a) * v + n.z * outward,
        w,
        ratio: building && i % 4 === 0 ? 4.65 : 1.14 + rand(),
        color,
        spin: rand() * 9 - 4.5,
        angle: a,
        age: 0,
        life: building ? 11 + rand() * 6 : 4 + rand() * 4,
        bounces: 0,
      });
    }
  }
  function bloom(x, y, z, r, delay) {
    for (let j = 0; j < 12; j++) {
      const a = j * 2.4,
        k = rand(),
        reach = r * (0.18 + 0.85 * k);
      puff(
        BLAST,
        x,
        y,
        z,
        cos(a) * reach * 3.3,
        (0.8 + rand() * 1.65) * r,
        sin(a) * reach * 3.3,
        r * (0.53 + rand() * 0.69),
        0.64 + rand() * 0.77,
        0.98,
        delay + rand() * 0.23,
      );
      if (j % 2 === 0)
        puff(
          SMOKE,
          x,
          y,
          z,
          cos(a) * reach * 3,
          1.4 + r * 0.8,
          sin(a) * reach * 3,
          r * (0.91 + rand() * 0.65),
          2.4 + rand() * 2.3,
          0.93,
          delay + 0.16 + rand() * 0.33,
          soot,
        );
    }
    for (let j = 0; j < (reduced ? 14 : 50); j++) {
      const a = j * 2.4,
        v = 4 + rand() * 11;
      puff(
        EMBER,
        x,
        y,
        z,
        cos(a) * v,
        2 + rand() * 14,
        sin(a) * v,
        0.029 + rand() * 0.054,
        0.57 + rand() * 1.37,
        1,
        delay + rand() * 0.18,
      );
    }
  }
  function explode(hit, structure) {
    init();
    if (!light.parent) root.add(light);
    const { x, y, z, w, d, h, duration = 2.6, modern } = structure;
    const r = min(6.6, max(1.34, sqrt(w * d) * 0.31 + h * 0.026));
    const p = hit.point;
    bloom(p.x + hit.normal.x * 0.37, p.y + 0.3, p.z + hit.normal.z * 0.37, r, 0);
    debris(hit, r * 0.41, true, modern);
    const contact = duration * 0.56;
    const burn = 10 + min(9, h * 0.23);
    if (fires.length === 5) fires.shift();
    const sources = [];
    for (let j = 0; j < 5; j++) {
      const a = j * 2.4,
        k = 0.14 + rand() * 0.29;
      const sx = x + cos(a) * w * k,
        sz = z + sin(a) * d * k;
      if (j < 2) bloom(sx, y + 0.45 + r * 0.18, sz, r * 0.73, contact * (0.57 + j * 0.59));
      sources.push({ x: sx, y: y + 0.29, z: sz, r: r * (0.54 + rand() * 0.57) });
    }
    fires.push({
      start: clock,
      x,
      y,
      z,
      origin: p.clone(),
      burn,
      contact,
      r,
      sources,
      next: contact * 0.45,
    });
    for (let j = 0; j < 28; j++) {
      const a = (tau * j) / 28,
        t = rand(),
        v = (2 + r * 0.97) * (1 + rand());
      puff(
        DUST,
        x + cos(a) * w * 0.35,
        y + 0.36,
        z + sin(a) * d * 0.35,
        cos(a) * v,
        0.52 + t * 1.28,
        sin(a) * v,
        1.65 + r * (0.44 + rand() * 0.72),
        2.8 + t * 2.56,
        0.86,
        contact * (0.69 + rand() * 0.57),
        dust,
      );
    }
  }
  function eject(hit) {
    init();
    const p = hit.point;
    debris(hit, 1, false);
    if (vacuum) return;
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4,
        v = 2 + rand() * 5;
      puff(
        DUST,
        p.x,
        p.y + 0.21,
        p.z,
        cos(a) * v,
        0.7 + rand() * (i < 4 ? 5.9 : 1.2),
        sin(a) * v,
        0.89 + rand() * 1.6,
        0.92 + rand() * 1.58,
        0.73,
        rand() * 0.1,
        hit.kind === 'sand' ? dust : soil,
      );
    }
  }
  function burning(dt) {
    light.intensity = 0;
    for (let i = fires.length - 1; i >= 0; i--) {
      const f = fires[i],
        t = clock - f.start;
      if (t > f.burn) {
        fires.splice(i, 1);
        continue;
      }
      const power = 1 - smooth(t, f.burn * 0.51, f.burn);
      const flash = exp(-t * 6) + 0.68 * exp(-Math.abs(t - f.contact) * 5);
      const flicker = 0.86 + 0.11 * sin(clock * 17 + i) + 0.09 * sin(clock * 31);
      const intensity = f.r ** 2 * (flash * (reduced ? 8 : 48) + power * flicker * 6.4);
      if (intensity > light.intensity) {
        light.intensity = intensity;
        light.distance = 16 + f.r * 5;
        if (t < 0.46) light.position.copy(f.origin);
        else light.position.set(f.x, f.y + 1.9 + f.r * 0.46, f.z);
      }
      if (t < f.next || !dt) continue;
      f.next = t + 0.109;
      for (const [j, s] of f.sources.entries()) {
        const r = s.r * power;
        if (r < 0.06) continue;
        const x = s.x + (rand() - 0.5) * r,
          z = s.z + (rand() - 0.5) * r;
        puff(
          FIRE,
          x,
          s.y + 0.19 * r,
          z,
          0.52 + sin(clock * 3 + j) * 0.63,
          r * (0.98 + rand() * 0.69),
          0.19,
          r * (0.34 + rand() * 0.39),
          0.62 + rand() * 0.54,
          1,
        );
        if (rand() < 0.41)
          puff(
            SMOKE,
            x,
            s.y + 0.7 * r,
            z,
            0.42,
            2.4 + rand() * 2.56,
            0.16,
            r * (0.86 + rand() * 0.79) + 0.8,
            4.9 + rand() * 2.18,
            0.88,
            0,
            soot,
          );
        if (rand() < 0.68)
          puff(
            EMBER,
            x,
            s.y + r,
            z,
            rand() * 2.4 - 1,
            2.4 + rand() * 5,
            rand() * 2 - 1,
            0.024 + rand() * 0.059,
            1.1 + rand() * 1.46,
            1,
          );
      }
    }
  }
  function update(dt, site, day, cam) {
    if (!haze) return;
    clock += dt;
    burning(dt);
    const wind = site.weather ? 2.38 : 1;
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i],
        t = clock - p.start,
        f = t / p.life;
      if (f >= 1) {
        particles.splice(i, 1);
        continue;
      }
      if (f < 0) continue;
      const ember = p.kind === EMBER,
        fire = p.kind === FIRE,
        burst = p.kind === BLAST;
      const smoke = p.kind === SMOKE;
      const drag = ember ? t : (1 - exp(-t * (burst ? 3 : 1.42))) / (burst ? 3 : 1.42);
      const drift = wind * (t - drag) * (0.84 + 0.48 * sin(p.seed));
      const up = smoke || ember || fire ? t : drag;
      p.pos.set(p.x + p.vx * drag + drift, p.y + p.vy * up, p.z + p.vz * drag + drift * 0.32);
      if (ember && p.life < 2) p.pos.y -= 0.5 * g * t * t;
      p.progress = f;
      const grow = burst ? 1 - exp(-f * 8) : fire ? 1 - 0.56 * f : ember ? 1 : 0.35 + f * 1.06;
      p.radius = p.size * grow;
      p.opacity =
        p.alpha *
        (1 - smooth(f, ember ? 0.58 : burst ? 0.51 : 0.38, 1)) *
        smooth(f, 0, burst ? 0.049 : 0.126);
      if (p.opacity > 0.005) haze.push(p);
    }
    haze.draw(site, day, cam);
    let count = 0;
    for (let i = fragments.length - 1; i >= 0; i--) {
      const p = fragments[i];
      p.age += dt;
      if (p.age >= p.life) {
        fragments.splice(i, 1);
        continue;
      }
      if (p.bounces < 3) {
        p.x += dt * p.vx;
        p.z += dt * p.vz;
        p.y += dt * (p.vy - g * dt * 0.5);
        p.vy -= g * dt;
        p.angle += dt * p.spin;
        if (p.vy < 0) {
          const y = site.H(p.x, p.z);
          if (p.y < y + p.w * 0.19) {
            if (site.isWater(p.x, p.z)) {
              fragments.splice(i, 1);
              continue;
            }
            p.y = y + p.w * 0.19;
            p.vy *= -0.26;
            p.vx *= 0.43;
            p.vz *= 0.43;
            p.spin *= 0.5;
            p.bounces += 1;
            if (p.vy < 0.4) p.bounces = 3;
          }
        }
      }
      part.position.set(p.x, p.y, p.z);
      part.rotation.set(p.bounces === 3 ? 0 : p.angle, p.spin, p.bounces === 3 ? 0 : p.angle * 0.6);
      const w = p.w * (1 - smooth(p.age, p.life - 0.9, p.life));
      part.scale.set(w * p.ratio, w * 0.52, w);
      part.updateMatrix();
      chips.setMatrixAt(count, part.matrix);
      chips.setColorAt(count++, col.set(p.color).multiplyScalar(0.6 + 0.31 * sin(p.spin)));
    }
    chips.count = count;
    chips.visible = !!count;
    if (count) chips.instanceMatrix.needsUpdate = chips.instanceColor.needsUpdate = true;
  }
  function dispose() {
    if (!haze) return;
    env.remove(root);
    haze.dispose();
    chips.dispose();
    chips.geometry.dispose();
    chips.material.dispose();
    fragments.length = particles.length = fires.length = 0;
  }
  return { explode, eject, update, dispose };
}
