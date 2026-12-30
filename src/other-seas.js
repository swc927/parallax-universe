import * as T from 'three';
import { hash } from './horizon.js';
import { surfaceCode } from './reef-light.js';
export { visitorMotion } from './sea-visitors.js';

// Both seas are fictional. A broken ice lid scatters light along its
// fissures. On the warm side, broad surface rolls refract a red star.
const ceiling =
  surfaceCode +
  `
uniform vec3 sea;
uniform float light;
varying vec3 ray;
void main(){
  vec3 d=normalize(ray);
  float r= -cameraPosition.y/max(.001,d.y);
  vec2 uv=(cameraPosition.xz+d.xz*r);
  float fade=exp(-max(r,0.)*.034)*smoothstep(.018,.34,d.y);
  vec3 sun=normalize(vec3(-.38,1.,-.26));
  float cosine=max(dot(d,sun),0.);
  vec3 c=sea;
#ifdef PACK_ICE
  vec2 s=texture2D(waves,uv/64.).rg;
  vec2 q=texture2D(waves,uv.yx/16.+.015*s.y).rg;
  vec2 n=texture2D(waves,uv/8.+.023*q.y).rg;
  vec3 lid=mix(vec3(.095,.18,.63),vec3(.026,.055,.26),s.y);
  lid*=.46+.46*q.y+.22*n.y;
  lid+=(.75*s.x+.21*q.x+.09*n.x)*vec3(.44,1.13,1.38);
  lid+=pow(cosine,11.)*vec3(.34,.95,1.12)*(.25+1.22*s.x+.34*q.y);
  c=mix(c,lid*light,fade);
  vec3 halo=vec3(.035,.092,.18);
#else
  vec2 s=texture2D(waves,uv/16.+tide*vec2(.006,.016)).rg;
  vec2 q=texture2D(waves,uv.yx/8.-tide*.013+.034*s.y).rg;
  vec3 wobble=normalize(d+.095*vec3(q.y-.4,s.y+q.y-.84,s.y-.4));
  float glow=max(dot(wobble,sun),0.);
  vec3 lid=mix(vec3(.32,.036,.051),vec3(1.2,.27,.06),smoothstep(.35,.84,wobble.y));
  lid*=.26+.58*s.y+.72*q.y+.35*s.x;
  lid+=vec3(1.,.56,.16)*(.68*pow(glow,11.)+4.*pow(glow,114.));
  c=mix(c,lid*light,fade);
  vec3 halo=vec3(.21,.067,.034);
#endif
  float fan=atan(d.z+.26*d.y,d.x+.38*d.y);
  c+=halo*light*pow(cosine,3.)*(.69+.12*sin(fan*27.+tide*.56)+.19*cos(fan*58.-tide*.4));
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// Filament fans on the cold shelf, luminous coiled fronds on the warm
// shelf. One instanced draw per garden with a small periodic light pulse.
function garden(scene, ice, floor, uniforms) {
  const xyz = [],
    indices = [],
    data = [];
  const strands = ice ? 13 : 9,
    steps = 16;
  for (let j = 0; j < strands; j++) {
    const base = xyz.length / 3;
    const angle = j * 2.39996;
    const length = 0.56 + 0.44 * hash(64, j);
    const radius = 0.17 + 0.29 * hash(19, j);
    for (let k = 0; k <= steps; k++) {
      const u = k / steps;
      const a = angle + (ice ? 0.2 : 2.9) * u;
      const dist = radius * (0.13 + u) * (ice ? 1 : 1 + 0.28 * Math.sin(u * 7));
      const width =
        (ice ? 0.039 : 0.073) * (0.13 + Math.sin(u * Math.PI) ** 0.5) +
        0.023 * Math.exp(-500 * (u - 0.92) ** 2);
      for (const side of [-1, 1]) {
        xyz.push(
          Math.cos(a) * dist - Math.sin(a) * width * side,
          length * u,
          Math.sin(a) * dist + Math.cos(a) * width * side,
        );
        data.push(u, side, j);
      }
      if (k > 0) {
        const i = base + 2 * k;
        indices.push(i - 2, i - 1, i, i, i - 1, i + 1);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('blade', new T.Float32BufferAttribute(data, 3));
  geo.setIndex(indices);
  const material = new T.ShaderMaterial({
    uniforms,
    defines: ice ? { PACK_ICE: 1 } : {},
    side: T.DoubleSide,
    vertexShader: `
    attribute vec3 blade;
    varying vec3 shape;
    varying float phase,dist;
    uniform float tide;
    uniform vec3 pilot;
    void main(){
      shape=blade;
      vec3 centre=instanceMatrix[3].xyz;
      phase=centre.x*.74+centre.z*.53+tide*1.5+blade.z*.35;
      vec3 pos=(instanceMatrix*vec4(position,1.)).xyz;
      pos.xz+=blade.x*blade.x*vec2(.21*sin(phase+blade.x),.14*cos(.74*phase+blade.x));
      vec3 scatter=centre-pilot;
      float pulse=(1.-smoothstep(1.,6.,length(scatter)))*blade.x;
      pos.xz+=scatter.xz*.42*pulse;
      pos.y-=pulse*1.2;
      vec4 view=viewMatrix*vec4(pos,1.);
      dist=length(view.xyz);
      gl_Position=projectionMatrix*view;
    }`,
    fragmentShader: `
    varying vec3 shape;
    varying float phase,dist;
    uniform vec3 sea;
    void main(){
      float u=shape.x;
      float edge=abs(shape.y);
      float dots=pow(.5+.5*cos(83.*u),7.)*(1.-smoothstep(.01,.29,edge));
      float tip=smoothstep(.8,.98,u);
      float ribs=.4*step(.84,edge)+dots+.2*pow(1.-edge,8.);
      float glow=.38+.62*pow(.5+.5*cos(phase-u*6.),2.);
      #ifdef PACK_ICE
        vec3 body=mix(vec3(.005,.009,.065),vec3(.15,.04,.44),u);
        vec3 tint=mix(vec3(.21,.08,.86),vec3(.11,1.,.89),u);
      #else
        vec3 body=mix(vec3(.07,.004,.008),vec3(.51,.015,.079),u);
        vec3 tint=mix(vec3(.88,.04,.26),vec3(1.,.65,.084),u);
      #endif
      vec3 c=body*(.54+.46*edge)+tint*(.77*ribs+tip*2.7)*glow;
      gl_FragColor=vec4(mix(c,sea,1.-exp(-.00148*dist*dist)),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const patch = new T.InstancedMesh(geo, material, 440);
  const transform = new T.Object3D();
  patch.name = ice ? 'Ice shelf filaments' : 'Thermal fronds';
  patch.frustumCulled = false;
  scene.add(patch);
  let key;
  return {
    update(p, offset) {
      const ox = offset?.x || 0,
        oz = offset?.z || 0;
      const cx = Math.floor((p.x + ox) / 6),
        cz = Math.floor((p.z + oz) / 6);
      const next = [cx, cz, ox, oz].join('/');
      if (key === next) return;
      key = next;
      patch.count = 0;
      for (let i = cx - 9; i <= cx + 9; i++)
        for (let j = cz - 9; j <= cz + 9; j++) {
          if (hash(i, j) < 0.36 && Math.abs(i + 0.5) > 1.5) continue;
          const x = 6 * (i + 0.18 + 0.64 * hash(i + 109, j)) - ox;
          const z = 6 * (j + 0.18 + 0.64 * hash(j + 53, i)) - oz;
          if (Math.abs(x + ox) < 3 && Math.abs(z + oz) < 22) continue;
          const size = 0.65 + hash(j + 70, i) * 2.7;
          const y = floor(x, z);
          transform.position.set(x, y - 0.31, z);
          transform.scale.set(size * 0.71, size, size * 0.71);
          transform.rotation.y = hash(i, j + 1234) * 6.28;
          transform.updateMatrix();
          patch.setMatrixAt(patch.count++, transform.matrix);
        }
      patch.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      patch.removeFromParent();
      patch.dispose();
      geo.dispose();
      material.dispose();
    },
  };
}

export function alienSea(scene, world, floor, light) {
  const { sun, sky, rim, dome, shafts, motes, uniforms } = light;
  const ice = world === 'trappiste';
  dome.material.fragmentShader = ceiling;
  dome.material.defines = ice ? { PACK_ICE: 1 } : {};
  dome.material.needsUpdate = true;
  const tint = new T.Color(ice ? 0x16467b : 0x99403d);
  const deep = new T.Color(ice ? 0x080e2a : 0x210928);
  const foliage = garden(scene, ice, floor, uniforms);
  sun.color.setHex(ice ? 0x91d9ff : 0xffb176);
  sky.color.setHex(ice ? 0xaeaaff : 0xffbcad);
  sky.groundColor.setHex(ice ? 0x477fd2 : 0xb27997);
  rim.color.setHex(ice ? 0x94faff : 0xf58744);
  if (!ice) {
    shafts.material.fragmentShader = shafts.material.fragmentShader.replace(
      '.32,.79,1.',
      '1.,.39,.11',
    );
    motes.material.fragmentShader = motes.material.fragmentShader.replace(
      '.61,.92,1.',
      '1.,.73,.42',
    );
    shafts.material.needsUpdate = motes.material.needsUpdate = true;
  }
  return {
    update(dt, t, p, offset) {
      foliage.update(p, offset);
      const amount = Math.max(uniforms.light.value, (ice ? 0.42 : 0.49) * Math.exp(0.041 * p.y));
      uniforms.light.value = amount;
      scene.fog.color.copy(tint).multiplyScalar(amount).add(deep);
      sun.intensity = (ice ? 2.35 : 3.42) * amount;
      sky.intensity = 0.59 + 1.22 * amount;
      rim.intensity = 0.61 + amount;
      scene.environmentIntensity = 0.29 + 0.51 * amount;
    },
    dispose: foliage.dispose,
  };
}
