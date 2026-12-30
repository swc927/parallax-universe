import * as T from 'three';

const { abs, cos, sin, exp, sqrt, min, max, PI } = Math;
const white = new T.Color(0xffffff);
const orange = new T.Color(0xff832e);
const blue = new T.Color(0x8be8ff);
const beige = new T.Color(0xe9b87d);
const up = new T.Vector3(0, 1, 0);
const right = new T.Vector3(1, 0, 0);
const fade = (t) => 1 - T.MathUtils.smoothstep(t, 0, 1);
const limit = 1024;

// One dynamic draw for the tracer, hot core, streaks, shock fronts and spray.
// A segment is expanded in the view plane, keeping its core visible even
// looking almost directly along it. The depth buffer still masks solid cover.
function plasma() {
  const g = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2, 2));
  const attributes = ['originRadius', 'otherKind', 'tintEnergy'].map((name) => {
    const a = new T.InstancedBufferAttribute(new Float32Array(limit * 4), 4);
    a.setUsage(T.DynamicDrawUsage);
    g.setAttribute(name, a);
    return a;
  });
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    // Emissive pixels add light. Dust attenuates the view behind it.
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    vertexShader: `
      attribute vec4 originRadius,otherKind,tintEnergy;
      varying vec2 q;
      varying vec4 tint;
      varying float shape;
      void main(){
        q=position.xy;
        shape=otherKind.w;
        tint=tintEnergy;
        vec3 a=originRadius.xyz;
        vec3 b=otherKind.xyz;
        vec3 v=(modelViewMatrix*vec4(a,1.)).xyz;
        float r=originRadius.w;
        if(shape<1.5){
          vec3 w=(modelViewMatrix*vec4(b,1.)).xyz;
          if(max(-v.z,-w.z)<.08){gl_Position=vec4(0.,0.,2.,1.);return;}
          if(v.z>-.08) v=mix(v,w,(v.z+.08)/(v.z-w.z));
          if(w.z>-.08) w=mix(w,v,(w.z+.08)/(w.z-v.z));
          vec2 axis=w.xy/(-w.z)-v.xy/(-v.z);
          float n=length(axis);
          axis=n<.00001?vec2(1.,0.):axis/n;
          float t=uv.y;
          v=mix(v,w,t);
          r=max(r,-v.z*(shape<.5?.009:.0023));
          v.xy+=vec2(-axis.y,axis.x)*q.x*r;
          q.y=t;
        }else if(shape<2.5){
          v.xy+=q*max(r,-v.z*.019);
        }else if(shape<3.5){
          vec3 x=normalize(cross(b,abs(b.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.)));
          vec3 y=cross(b,x);
          v+=mat3(modelViewMatrix)*(x*q.x+y*q.y)*r;
        }else{
          v.xy+=q*r;
        }
        tint.a*=smoothstep(.13,.88,-v.z);
        gl_Position=projectionMatrix*vec4(v,1.);
      }`,
    fragmentShader: `
      varying vec2 q;
      varying vec4 tint;
      varying float shape;
      float gauss(float x){return exp(-x*x);}
      void main(){
        vec3 color=tint.rgb;
        float alpha;
        if(shape<1.5){
          float d=abs(q.x);
          float core=gauss(d*(shape<.5?10.:2.25));
          float edge=gauss(d*2.05);
          color=mix(color,vec3(1.),core*.92);
          alpha=(core+.44*edge)*smoothstep(0.,.036,q.y);
          alpha*=shape<.5?.65+.35*q.y:.08+.92*q.y;
        }else{
          float d=length(q);
          if(d>1.)discard;
          if(shape<2.5){
            float core=gauss(d*12.);
            float streak=gauss(q.y*63.)*gauss(q.x*2.);
            color=mix(color,vec3(1.),min(1.,core+.55*streak));
            alpha=1.25*core+.63*gauss(5.*d)+.22*gauss(2.2*d)+.45*streak;
          }else if(shape<3.5){
            float delta=d-.84;
            if(shape>3.1)delta+=.019*sin(21.*q.y+32.*q.x)+.011*cos(48.*q.y-24.*q.x);
            alpha=gauss(delta*60.)+.27*gauss(delta*12.)+.31*gauss((d-.73)*87.);
            alpha*=.76+.24*sin(20.*q.y+14.*q.x);
          }else{
            alpha=gauss(d*2.55)*(1.-smoothstep(.72,1.,d));
          }
        }
        gl_FragColor=vec4(color,min(1.,alpha*tint.a));
        #include <colorspace_fragment>
        gl_FragColor.rgb*=gl_FragColor.a;
        if(shape<4.5)gl_FragColor.a=0.;
      }`,
  });
  const mesh = new T.Mesh(g, material);
  mesh.name = 'Pulse trails';
  mesh.visible = mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  let n = 0;
  return {
    mesh,
    add(kind, a, b, r, color, intensity) {
      if (n === limit || intensity < 0.008) return;
      attributes[0].setXYZW(n, a.x, a.y, a.z, r);
      attributes[1].setXYZW(n, b.x, b.y, b.z, kind);
      attributes[2].setXYZW(n, color.r, color.g, color.b, intensity);
      n++;
    },
    upload() {
      g.instanceCount = n;
      mesh.visible = n > 0;
      if (n)
        for (const a of attributes) {
          a.clearUpdateRanges();
          a.addUpdateRange(0, n * 4);
          a.needsUpdate = true;
        }
      n = 0;
    },
  };
}

// Reuse the two batches and a single light for the session. Clear detaches
// them before a world is disposed, including during an unfinished salvo.
export function pulseEffects() {
  const group = new T.Group();
  group.name = 'Plasma discharge';
  const streak = plasma();
  const lamp = new T.PointLight(0xffffff, 0, 10, 2);
  const debris = new T.InstancedMesh(new T.OctahedronGeometry(1), new T.MeshBasicMaterial(), 128);
  debris.name = 'Cooling fragments';
  debris.instanceMatrix.setUsage(T.DynamicDrawUsage);
  debris.frustumCulled = false;
  debris.count = 0;
  group.add(lamp, streak.mesh, debris);
  const shots = [],
    hits = [];
  let seed = 7419;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3();
  const tint = new T.Color(),
    piece = new T.Object3D();
  function clear() {
    group.removeFromParent();
    hits.length = shots.length = 0;
    debris.count = lamp.intensity = 0;
    debris.visible = false;
    group.visible = true;
    streak.upload();
  }
  function mount(scene) {
    if (group.parent === scene) return;
    clear();
    scene.add(group);
  }
  function shoot(scene, start, end, duration, color, reduced) {
    mount(scene);
    if (shots.length >= 24) shots.shift();
    shots.push({
      start: start.clone(),
      end: end.clone(),
      duration: max(0.015, duration),
      color: new T.Color(color),
      age: 0,
      reduced,
    });
  }
  function hit(scene, point, normal, kind, color, reduced) {
    mount(scene);
    if (hits.length >= 15) hits.shift();
    const axis = normal?.clone().normalize() || up.clone();
    if (!axis.lengthSq()) axis.copy(up);
    const x = new T.Vector3().crossVectors(abs(axis.y) < 0.95 ? up : right, axis).normalize();
    const y = new T.Vector3().crossVectors(axis, x);
    const spray = kind === 'water',
      sand = kind === 'sand',
      shield = kind === 'shield';
    const surface = spray || sand || kind === 'ground';
    const kill = kind === 'kill';
    const hue = new T.Color(color).lerp(
      spray ? blue : sand ? beige : kill ? orange : white,
      kill ? 0.71 : spray || sand ? 0.75 : 0.28,
    );
    const particles = [];
    const count = reduced ? 7 : kill ? 96 : shield ? 14 : surface ? 53 : 34;
    for (let i = 0; i < count; i++) {
      const phase = rand() * 2 * PI;
      const axial = kill ? 2 * rand() - 1 : surface ? 0.14 + 0.83 * rand() : 0.07 + 0.81 * rand();
      const spread = sqrt(1 - axial * axial);
      const velocity = x
        .clone()
        .multiplyScalar(cos(phase) * spread)
        .addScaledVector(y, sin(phase) * spread)
        .addScaledVector(axis, axial)
        .multiplyScalar((0.32 + rand() * 0.85) * (kill ? 27 : spray ? 10 : sand ? 8 : 16));
      const shard = kill && i % 3 === 0;
      const hot = shard || (!surface && !shield && i % 2 === 0);
      const shade = (hot ? orange : hue).clone().lerp(white, rand() * (sand ? 0.22 : 0.56));
      particles.push({
        velocity,
        shard,
        shade,
        phase,
        life: (kill ? 1.13 : spray ? 0.88 : 0.68) * (0.35 + rand() * 0.65),
        size: 0.36 + 0.77 * rand(),
      });
    }
    hits.push({
      p: point.clone().addScaledVector(axis, surface ? 0.14 : 0.07),
      axis,
      surface,
      spray,
      sand,
      shield,
      kill,
      hue,
      particles,
      age: 0,
      reduced,
    });
  }
  function glow(p, col, strength, distance) {
    if (strength <= lamp.intensity) return;
    lamp.position.copy(p);
    lamp.color.copy(col).lerp(white, 0.23);
    lamp.intensity = strength;
    lamp.distance = distance;
  }
  function step(dt) {
    if (!group.parent) return;
    lamp.intensity = 0;
    debris.count = 0;
    for (let j = shots.length - 1; j >= 0; j--) {
      const s = shots[j],
        age = (s.age += dt);
      const u = min(age / s.duration, 1);
      const fadeOut = fade((age - s.duration) / 0.14);
      if (!fadeOut) {
        shots.splice(j, 1);
        continue;
      }
      const intensity = (s.reduced ? 0.52 : 1) * fadeOut;
      b.lerpVectors(s.start, s.end, min(1, u + 0.025));
      a.lerpVectors(s.start, s.end, u * u * 0.72);
      streak.add(0, s.start, b, 0.155, s.color, intensity * 0.79);
      streak.add(0, a, b, 0.26, s.color, intensity * 1.15);
      streak.add(2, b, up, 0.81, s.color, 1.8 * intensity);
      const f = fade(age / 0.23) * intensity;
      streak.add(2, s.start, up, 0.72, s.color, 1.28 * f);
      glow(s.start, s.color, 17 * f, 5);
    }
    for (let j = hits.length - 1; j >= 0; j--) {
      const h = hits[j],
        t = (h.age += dt);
      const { p, axis, hue, surface, spray, sand, shield, kill, reduced } = h;
      const life = kill ? 1.24 : surface ? 1 : 0.72;
      if (t > life) {
        hits.splice(j, 1);
        continue;
      }
      const size = kill ? 2.45 : shield ? 1.46 : 1;
      const intensity = (reduced ? 0.39 : 1) * fade(t / life);
      const flash = intensity * exp(-t * (kill ? 5 : 10));
      const radius = size * (0.12 + 3.8 * (1 - exp(-t * 5)));
      a.copy(p).addScaledVector(axis, 0.44);
      glow(a, hue, (kill ? 265 : 64) * flash, kill ? 15 : 8);
      streak.add(2, a, up, size * (2.25 + t * 2.7), hue, flash * 2.5);
      streak.add(
        spray ? 3.25 : 3,
        p,
        axis,
        radius,
        hue,
        intensity * (spray ? 0.65 : 1.13) * fade(t / (kill ? 0.84 : 0.62)),
      );
      if (!reduced && (kill || spray || shield))
        streak.add(spray ? 3.25 : 3, p, axis, radius * 0.68, kill ? orange : hue, intensity * 0.63);
      const drag = surface ? 1.45 : 1.95;
      const flight = (1 - exp(-drag * t)) / drag;
      for (const f of h.particles) {
        if (t >= f.life) continue;
        const u = t / f.life;
        const k = f.size * intensity * fade(u);
        a.copy(p).addScaledVector(f.velocity, flight);
        if (surface) a.addScaledVector(axis, -4.9 * t * t);
        b.copy(a).addScaledVector(f.velocity, -min(t, 0.059) * (1 - u));
        if (surface) b.addScaledVector(axis, 9.8 * t * min(t, 0.059) * (1 - u));
        streak.add(1, b, a, (kill ? 0.064 : spray ? 0.052 : 0.042) * f.size, f.shade, k * 1.6);
        if (f.shard && debris.count < 128) {
          piece.position.copy(a);
          piece.rotation.set(f.phase + 12 * t, f.phase * 3 - 8 * t, 7 * t);
          piece.scale.set(0.31, 0.11, 0.15).multiplyScalar(f.size * fade(u));
          piece.updateMatrix();
          debris.setMatrixAt(debris.count, piece.matrix);
          tint
            .copy(f.shade)
            .lerp(orange, min(1, 2 * u))
            .multiplyScalar(0.09 + 1.1 * fade(u * 1.7));
          debris.setColorAt(debris.count++, tint);
        }
        if ((surface || kill) && f.phase < 3.2) {
          c.copy(a).lerp(p, sand ? 0.35 : 0.25);
          streak.add(
            sand ? 5 : 4,
            c,
            up,
            (kill ? 1.75 : sand ? 1.52 : 0.77) * (0.16 + sqrt(u)) * f.size,
            sand ? beige : f.shade,
            k * (sand ? 0.5 : 0.25),
          );
        }
      }
    }
    debris.visible = debris.count > 0;
    if (debris.count) {
      debris.instanceMatrix.needsUpdate = true;
      debris.instanceColor.needsUpdate = true;
    }
    streak.upload();
  }
  return {
    shoot,
    hit,
    step,
    clear,
    conceal(on) {
      group.visible = !on;
    },
  };
}
