import * as T from 'three';
import { random } from './space.js';

export function conditions(site) {
  if (site.b.weather === 'Vacuum') return 'Airless';
  if (!site.weather) return 'Clear';
  if (site.b.i === 0) return site.snow ? 'Snow' : 'Rain';
  return site.b.weather;
}

export function cycleWeather(site) {
  if (site.b.weather === 'Vacuum') return;
  if (site.b.i === 0 && site.weather && !site.snow) site.snow = true;
  else {
    site.weather = !site.weather;
    site.snow = false;
  }
}

// A camera-centred window into moving world-space particles. Only the outer
// shell wraps, where the alpha has already fallen to zero. One draw per view.
export function atmosphere(env, b, region, water) {
  const vacuum = b.weather === 'Vacuum',
    earth = b.i === 0;
  const rand = random(2117 + b.i),
    max = 7800;
  const geo = new T.InstancedBufferGeometry();
  geo.setAttribute(
    'position',
    new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute(
    'seed',
    new T.InstancedBufferAttribute(Float32Array.from({ length: 4 * max }, rand), 4),
  );
  // Sample vacuum launch points only when the camera crosses a cell.
  // The same grain always takes off at the height of the local ground.
  const grains = 210;
  const launch = vacuum ? new T.InstancedBufferAttribute(new Float32Array(grains * 3), 3) : null;
  if (launch) geo.setAttribute('launch', launch);
  let centreX, centreZ;
  const u = {
    time: { value: 0 },
    mode: { value: 0 },
    light: { value: 1 },
    power: { value: 0 },
    hull: { value: new T.Vector3() },
    wind: { value: new T.Vector3() },
    beam: { value: new T.Vector4() },
    axis: { value: new T.Vector3() },
    angle: { value: 0 },
    tint: { value: new T.Color() },
    motion: { value: 1 },
  };
  if (water) {
    // Radial disturbances tilt the reflected image. Random phases and
    // different spacings break up repeating circles in the near field.
    const sea = water.material;
    sea.uniforms.precipitation = u.mode;
    sea.fragmentShader =
      `
      uniform float precipitation;
      vec2 drop(vec2 p,float tick){
        vec2 cell=floor(p);
        vec3 n=fract(vec3(cell.xyx)*vec3(.1031,.11369,.13787));
        n+=dot(n,n.yzx+19.19);
        n=fract((n.xxy+n.yzz)*n.zyx);
        float age=fract(tick+n.z);
        vec2 q=fract(p)-.5-(n.xy-.5)*.32;
        float d=length(q);
        float rim=(d-age*.33)*35.;
        return (q/max(d,.001))*rim*exp(-rim*rim*.55)*(1.-age);
      }
    ` +
      sea.fragmentShader.replace(
        /vec3 diffuseLight\s*=\s*vec3\(0\.0\);/,
        `
      if(precipitation==1.){
        float reach=1.-smoothstep(5.,25.,length(worldPosition.xyz-cameraPosition));
        if(reach>0.){
          vec2 v=worldPosition.xz;
          vec2 ripple=drop(v*1.65,time*1.82)+drop(v*2.41+7.4,time*2.16);
          surfaceNormal.xz+=ripple*.29*reach;
          surfaceNormal=normalize(surfaceNormal);
        }
      }
      vec3 diffuseLight = vec3(0.0);`,
      );
  }
  const mat = new T.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthWrite: false,
    side: T.FrontSide,
    vertexShader: `
      attribute vec4 seed;
      ${vacuum ? 'attribute vec3 launch;' : ''}

      uniform vec3 hull,wind,tint,axis;
      uniform vec4 beam;
      uniform float mode,time,light,power,angle,motion;
      varying vec2 q;
      varying vec4 shade;
      void main(){
        bool rain=mode==1., snow=mode==2., ejecta=mode==3.;
        float phase=seed.x*47.+seed.z*11.;
        float t=time*(.72+seed.w*.56);
        vec3 speed=wind;
        vec3 shift=t*speed;
        if(ejecta){
          // Sparse arcs of grains above the surface in vacuum.
          float life=fract(seed.y+t*.22);
          shift=vec3(.65*life*cos(phase),5.*life*(1.-life),.65*life*sin(phase));
        } else {
          float sway=time*.74+phase;
          shift.xz+=vec2(sin(sway)+.8*sin(.49*sway),cos(.81*sway))*(rain?.16:.89);
          if(!rain)shift.y+=sin(phase+t*1.1)*.32;
        }
        vec3 span=vec3(29.,19.,29.);
        vec3 p=mod(seed.xyz*span+shift-cameraPosition+.5*span,span)-.5*span;
        ${vacuum ? 'p=launch+shift-cameraPosition;' : ''}
        float fade=1.-smoothstep(.36,.5,max(abs(p.y)/span.y,max(abs(p.x),abs(p.z))/span.x));
        p+=cameraPosition;
        vec3 delta=p-hull;
        float pressure=power*(1.-smoothstep(1.,6.6,length(delta*vec3(1.,1.45,1.))));
        vec2 radial=normalize(delta.xz+vec2(.0001));
        vec2 force=(radial+.25*vec2(-radial.y,radial.x))*pressure;
        p.xz+=force*(1.6+.26*sin(time*5.+phase));
        p.y+=pressure*(.32*sin(phase+time*3.)-.35);
        speed.xz+=force*6.;
        vec4 v=viewMatrix*vec4(p,1.);
        float d=length(v.xyz);
        fade*=smoothstep(.5,1.6,d)*(1.-smoothstep(9.,17.,d));
        vec3 ray=p-beam.xyz;
        float lit=smoothstep(angle,min(1.,angle+.045),dot(normalize(ray),axis))
          *min(1.,beam.w/(.3+dot(ray,ray)));
        float glint=.63+.37*sin(phase+2.3*t);
        float radius=(.014+.019*seed.w*seed.w)*(snow?1.52:1.);
        float alpha=(snow?.95:rain?.52:.62)*(.57+.43*seed.z);
        if(mode==0.||ejecta)alpha*=.46+glint;
        if(ejecta)alpha*=sin(3.14159*fract(seed.y+t*.22));
        vec2 up=vec2(cos(phase+t),sin(phase+t));
        vec2 size=vec2(max(radius,d*.00245));
        if(rain){
          vec2 dir=(mat3(viewMatrix)*speed).xy;
          up=normalize(dir+vec2(.0001));
          size=vec2(max(.008,d*.0018),.016+length(dir)*(.006+seed.x*.009));
        }
        q=position.xy;
        v.xy+=mat2(up.y,-up.x,up.x,up.y)*(q*size);
        gl_Position=projectionMatrix*v;
        shade=vec4(tint*(.24+.91*light)+vec3(.87,.95,1.)*lit,
          min(1.,alpha*(1.+lit*1.4))*fade*motion);
      }`,
    fragmentShader: `
      varying vec2 q;
      varying vec4 shade;
      uniform float mode;
      void main(){
        float r=length(q);
        float f=1.-smoothstep(.18,1.,r);
        if(mode==1.)f=(1.-smoothstep(.1,1.,abs(q.x)))*(1.-q.y*q.y);
        if(mode==2.)f=(1.-smoothstep(.32,1.,r))*(.84+.16*cos(6.*atan(q.y,q.x+.0001)));
        gl_FragColor=vec4(shade.rgb,shade.a*f);
        #include <colorspace_fragment>
      }`,
  });
  const motes = new T.Mesh(geo, mat);
  motes.name = 'Local atmosphere';
  motes.frustumCulled = false;
  motes.renderOrder = 5;
  motes.layers.set(1);
  env.add(motes);
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  u.motion.value = reduced ? 0.53 : 1;
  motes.onBeforeRender = () => {
    const lamp = env.children.find((o) => o.isSpotLight && o.visible && o.intensity > 0);
    if (!lamp) {
      u.beam.value.w = 0;
      return;
    }
    const p = lamp.position;
    u.beam.value.set(p.x, p.y, p.z, lamp.intensity * 0.29);
    u.axis.value.subVectors(lamp.target.position, p).normalize();
    u.angle.value = Math.cos(lamp.angle);
  };
  const dry = b.i === 4 || b.i === 3 || b.i === 11 || region?.sand;
  const ambient = dry ? 0xffc18c : earth && !region?.water && !region?.ice ? 0xffe7a2 : 0xc9e2ff;
  return function update(dt, site, cam, day) {
    cam.layers.enable(1);
    if (launch) {
      const x = Math.floor(cam.position.x),
        z = Math.floor(cam.position.z);
      if (x !== centreX || z !== centreZ) {
        centreX = x;
        centreZ = z;
        const seeds = geo.getAttribute('seed');
        const wrap = (v, c) => v - 29 * Math.floor((v - c + 14.5) / 29);
        for (let i = 0; i < grains; i++) {
          const gx = wrap(29 * seeds.getX(i), x),
            gz = wrap(29 * seeds.getZ(i), z);
          launch.setXYZ(i, gx, site.H(gx, gz), gz);
        }
        launch.needsUpdate = true;
      }
    }
    const snow = site.weather && (b.i === 14 || (earth && site.snow));
    const rain = earth && site.weather && !snow;
    const blowing = site.weather && !rain && !snow;
    u.mode.value = vacuum ? 3 : rain ? 1 : snow ? 2 : 0;
    u.tint.value.set(rain ? 0xbad9f8 : snow ? 0xf3f8ff : ambient);
    u.time.value += dt * (reduced ? 0.4 : 1);
    u.light.value = day;
    u.hull.value.copy(site.craft.position);
    u.power.value = site.local?.active ? 1 : 0;
    u.wind.value.set(
      rain ? 3.4 : snow ? 1.05 : blowing ? 6.2 : 0.39,
      rain ? -14 : snow ? -1.38 : blowing ? -0.52 : -0.08,
      rain ? 0.86 : snow ? -0.52 : blowing ? 1.4 : 0.16,
    );
    geo.instanceCount = rain ? max : snow ? 5300 : blowing ? 2800 : vacuum ? grains : 1640;
  };
}
