import * as T from 'three';
import { random } from './space.js';

// Under continuous fire a pulse arrives every 290 ms. Keep its ripples after
// the ballistic spray has landed. Store metres in the world's XZ plane.
const capacity = 14,
  duration = 3.9,
  flight = 2.85;

function surface(material, events, count) {
  const original = material.fragmentShader;
  const uniforms = material.uniforms;
  uniforms.splashPoints = events;
  uniforms.splashCount = count;
  material.fragmentShader =
    `
    uniform int splashCount;
    uniform vec4 splashPoints[${capacity}];
  ` +
    original
      .replace(
        /vec3 diffuseLight\s*=\s*vec3\(0\.0\);/,
        `
    float impactFoam=0.;
    if(splashCount>0) {
      vec2 point=worldPosition.xz, bend=vec2(0.);
      // Shared surface noise already accounts for waves, wake and rain.
      float chop=dot(surfaceNormal.xz,vec2(.44,.33));
      for(int i=0;i<${capacity};i++){
        if(i>=splashCount)break;
        vec4 strike=splashPoints[i];
        vec2 delta=point-strike.xy;
        float age=strike.z;
        float front=.38+age*(6.6-.56*age);
        if(dot(delta,delta)>(front+1.6)*(front+1.6))continue;
        float r=length(delta);
        vec2 radial=delta/max(.01,r);
        float strength=(1.-smoothstep(.41,${duration},age))/(1.+.31*age);
        float offset=r-front+chop;
        float lip=exp(-abs(offset)*1.78);
        float wave=cos(offset*5.8);
        float follow=exp(-abs(offset+1.5+.37*age)*1.12);
        float pool=(1.-smoothstep(.7,3.5+age*.96,r))*(1.-smoothstep(.44,2.84,age));
        float inside=1.-smoothstep(.04,.38,offset);
        float crest=lip*(.66+.34*wave)+follow*.47*(.54+.46*wave);
        float grit=texture2D(normalSampler,(point+.62*radial*age)*.23).r-.5;
        float lace=clamp(.68+chop*1.6+grit*1.77,.14,1.34);
        impactFoam+=strength*(crest*lace+pool*inside*(.22+.8*lace));
        bend+=strength*(radial*((lip+.54*follow)*sin(offset*5.8)*.64-lip*.42)
          +surfaceNormal.xz*pool*inside*.51);
      }
      surfaceNormal=normalize(surfaceNormal+vec3(bend.x,0.,bend.y));
    }
    vec3 diffuseLight = vec3(0.0);`,
      )
      .replace(
        /gl_FragColor\s*=\s*vec4\(\s*outgoingLight,\s*alpha\s*\);/,
        `
    vec3 crests=vec3(.016,.029,.046)+sunColor*vec3(.79,1.,1.12)+clamp(outgoingLight,0.,1.)*.38;
    outgoingLight=mix(outgoingLight,crests,clamp(impactFoam,0.,.97));
    gl_FragColor=vec4(outgoingLight,alpha);`,
      );
  return () => {
    material.fragmentShader = original;
    delete uniforms.splashPoints;
    delete uniforms.splashCount;
  };
}

// A hollow flared crown, a later narrow jet from the cavity closing and
// several hundred independent drops. The same geometry is reused per shot.
function sprayGeometry() {
  const pos = [],
    seeds = [],
    idx = [],
    rand = random(93022);
  const fan = 72,
    bands = 7;
  for (let layer = 0; layer < 2; layer++) {
    for (let y = 0; y <= bands; y++)
      for (let x = 0; x <= fan; x++) {
        const v = pos.length / 3;
        pos.push(x / fan, y / bands, layer);
        seeds.push(0, 0, 0, 0);
        if (x < fan && y < bands) idx.push(v, v + 1, v + fan + 1, v + 1, v + fan + 2, v + fan + 1);
      }
  }
  for (let i = 0; i < 718; i++) {
    const v = pos.length / 3,
      layer = i < 366 ? 2 : i < 601 ? 3 : i < 651 ? 4 : 5;
    const a = rand(),
      b = rand(),
      c = rand(),
      d = rand();
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      pos.push(x, y, layer);
      seeds.push(a, b, c, d);
    }
    idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
  }
  const g = new T.InstancedBufferGeometry();
  g.setIndex(idx);
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('noiseSeed', new T.Float32BufferAttribute(seeds, 4));
  g.instanceCount = 0;
  return g;
}

const vertexShader = `
  uniform vec4 splashPoints[${capacity}];
  uniform vec3 sun;
  uniform float sea,day,wind;
  uniform vec4 lamp,axis;
  attribute vec4 noiseSeed;
  varying vec4 pigment;
  varying vec4 details;
  varying vec2 uv0;
  void main(){
    vec4 strike=splashPoints[gl_InstanceID];
    float type=position.z;
    bool sheet=type<1.5, fog=type>3.5, jet=type==1.||type==3.;
    float age=strike.z;
    float theta=(sheet?position.x:noiseSeed.x)*6.283185+strike.w;
    bool spindrift=type>4.5;
    vec2 dir=vec2(cos(theta),sin(theta));
    float flutes=.49+.23*sin(7.*theta+strike.w)+.17*cos(13.*theta)+.11*sin(22.*theta);
    float delay=(jet||spindrift)?.11:0.;
    float t=max(0.,age-delay);
    vec3 p=vec3(strike.x,sea,strike.y);
    vec2 scale=vec2(0.);
    float strength=1.,k=0.;
    vec2 along=vec2(1.,0.);
    uv0=position.xy;
    if(sheet){
      float u=position.y;
      float speed=jet?6.68+3.62*flutes:4.2+3.77*flutes;
      float top=max(0.,speed*t-4.905*t*t);
      float shear=smoothstep(.03,.47,t);
      float rim=jet?.41+1.15*t:.37+t*(3.54+flutes*.84);
      float r=rim*mix(jet?.83:.61,1.,u*u);
      float curl=sin(13.*u+8.*theta-1.64*t)+.7*sin(6.5*t+21.*theta);
      r*=.92+.115*curl;
      if(jet)r*=1.17-.21*u-.22*sin(u*3.45);
      p.xz+=dir*r*(.91+.15*flutes);
      p.y+=top*u;
      k=(jet?.69:.51)+.26*flutes-.28*u;
      strength=smoothstep(.002,.06,t)*smoothstep(.03,.55,top)
           *(1.-smoothstep(jet?.57:.46,jet?1.68:1.32,t));
      uv0=vec2(position.x*(jet?.6:1.),u*.22-.28*t);
      details=vec4(type,position.y,shear,flutes);
    }else{
      vec4 f=noiseSeed;
      t=max(0.,t-f.w*.13);
      float speed=jet?6.+6.75*f.z:2.7+6.*f.z;
      float outward=jet?.39+2.63*f.y:2.69+6.9*f.y;
      if(fog){outward=1.+5.*f.y;speed=1.4+3.*f.z;}
      if(spindrift){outward=.2+2.56*f.y;speed=6.2+4.4*f.z;}
      float drag=spindrift?.53:fog?1.64:.39;
      float fwd=(1.-exp(-drag*t))/drag;
      float h=fog&&!spindrift?fwd*speed:speed*t-4.905*t*t;
      p.xz+=dir*(.18+outward*fwd);
      p.xz+=vec2(1.,.26)*wind*(t-fwd)*(fog?.84:.24);
      p.y+=max(0.,h);
      float radius=.012+.033*f.w*f.w;
      float lift=fog&&!spindrift?speed*exp(-drag*t):speed-9.81*t;
      vec2 v=(mat3(viewMatrix)*vec3(dir.x*outward*exp(-drag*t),lift,dir.y*outward*exp(-drag*t))).xy;
      along=v/max(.001,length(v));
      scale=vec2(radius+min(.175,length(v)*(.009+.008*f.w)),radius);
      k=.82+.36*f.y;
      strength=smoothstep(.001,.055,t)*smoothstep(.02,.24,h);
      if(fog){
        scale=vec2(1.21,1.)*(.21+f.w*.49+.67*t);
        strength=.44*smoothstep(.02,.33,t)*(1.-smoothstep(.34,1.7+f.y,t));
        if(spindrift){
          scale=vec2(1.28,1.)*(.11+f.w*.37+.67*t);
          strength=.82*smoothstep(.02,.23,t)*smoothstep(.0,1.4,h)*(1.-smoothstep(.62,1.8,t));
          k=.51+.58*f.y;
        }
      }
      details=vec4(type,f.z,t,f.w);
    }
    vec4 mv=viewMatrix*vec4(p,1.);
    if(!sheet)mv.xy+=mat2(along,vec2(-along.y,along.x))*(uv0*scale);
    gl_Position=projectionMatrix*mv;
    vec3 ray=p-lamp.xyz;
    float torch=smoothstep(axis.w,min(1.,axis.w+.055),dot(ray,axis.xyz)/max(.03,length(ray)))
      *min(2.4,lamp.w/(1.+dot(ray,ray)));
    vec3 eye=normalize(cameraPosition-p);
    float glint=pow(max(0.,-dot(eye,sun)),4.);
    float side=clamp(dot(sun.xz,dir)*.5+.58,.18,1.);
    vec3 illumination=vec3(.036,.064,.092)
      +day*(vec3(.54,.72,.88)+side*vec3(.58,.51,.44)+glint*vec3(.58,.48,.31))
      +vec3(.83,.97,1.)*(torch+exp(-age*7.)*2.6);
    pigment=vec4(illumination*k,strength*smoothstep(.22,1.,-mv.z));
  }`;

const fragmentShader = `
  uniform sampler2D tile;
  varying vec4 pigment;
  varying vec4 details;
  varying vec2 uv0;
  float froth(vec2 uv){
    return texture2D(tile,uv).r+.51*texture2D(tile,uv*2.77).r+
      .33*texture2D(tile,uv*7.2).r;
  }
  void main(){
    float a=pigment.a;
    vec3 tint=pigment.rgb;
    if(a<.002)discard;
    if(details.x<1.5){
      float n=froth(uv0);
      float edge=details.y;
      float shear=details.z;
      float thin=1.-smoothstep(.32,.91,edge);
      float density=smoothstep(.34,.93,n+.21*thin-.58*shear*edge);
      float rim=smoothstep(.78,.99,edge);
      a*=min(1.,density*(.82+.18*thin)+rim*.25);
      tint*=.52+1.17*smoothstep(.49,1.47,n)+rim*.59;
    }else{
      float r=dot(uv0,uv0);
      if(r>1.)discard;
      if(details.x>3.5){
        float n=froth(uv0*.059+details.yw+details.z*vec2(.008,-.026));
        a*=smoothstep(.32,1.33,n)*(1.-r)*(1.-r);
      }else{
        a*=1.-smoothstep(.18,1.,r);
        tint*=.71+.85*pow(max(0.,1.-r),4.);
      }
    }
    gl_FragColor=vec4(tint,a);
    #include <colorspace_fragment>
  }`;

export function waterImpacts(env, water) {
  if (!water) return null;
  const material = water.material;
  const slots = Array.from({ length: capacity }, () => new T.Vector4());
  const events = { value: slots },
    count = { value: 0 };
  const restore = surface(material, events, count);
  const uniforms = {
    splashPoints: events,
    tile: material.uniforms.washTile || material.uniforms.normalSampler,
    sea: { value: water.position.y },
    sun: { value: new T.Vector3(0, 1, 0) },
    day: { value: 1 },
    wind: { value: 1 },
    lamp: { value: new T.Vector4(0, 0, 0, 0) },
    axis: { value: new T.Vector4(0, -1, 0, 0.9) },
  };
  const g = sprayGeometry();
  const mat = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
  });
  const mesh = new T.Mesh(g, mat);
  mesh.name = 'Impact spray';
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.onBeforeRender = () => {
    const light = env.children.find((o) => o.isSpotLight && o.visible && o.intensity > 0);
    if (light) {
      const a = light.position,
        b = light.target.position;
      uniforms.lamp.value.set(a.x, a.y, a.z, light.intensity * 0.18);
      uniforms.axis.value.set(b.x - a.x, b.y - a.y, b.z - a.z, 0).normalize();
      uniforms.axis.value.w = Math.cos(light.angle);
    } else uniforms.lamp.value.w = 0;
  };
  env.add(mesh);
  const rand = random(4389);
  function impact(hit) {
    const pulse = slots.pop();
    slots.unshift(pulse.set(hit.point.x, hit.point.z, 0, rand() * Math.PI * 2));
    count.value = Math.min(capacity, count.value + 1);
    g.instanceCount = Math.min(capacity, g.instanceCount + 1);
    mesh.visible = true;
  }
  function update(dt, state, day) {
    if (!count.value) return;
    if (state.sun) uniforms.sun.value.copy(state.sun);
    uniforms.day.value = day * (state.weather ? 0.65 : 1);
    uniforms.wind.value = state.weather ? 3.7 : 1.08;
    let falling = 0;
    for (let i = 0; i < count.value; i++) {
      const p = slots[i];
      p.z += dt;
      if (p.z >= duration) {
        count.value = i;
        break;
      }
      if (p.z < flight) falling++;
    }
    g.instanceCount = falling;
    mesh.visible = falling > 0;
  }
  return {
    impact,
    update,
    dispose() {
      env.remove(mesh);
      g.dispose();
      mat.dispose();
      restore();
    },
  };
}
