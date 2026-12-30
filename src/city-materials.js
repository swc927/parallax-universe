// Photographic details are sampled in local metres so a tall retaining wall
// and a low stair plinth have the same brick courses. See CREDITS.md.
import * as T from 'three';
import { texture } from './space.js';

export function finishes(material, modern) {
  const photo = (id) => texture('city' + id);
  const daylight = { value: 1 };
  function surface(tag, name, spacing, strength, roughness) {
    const m = material(tag, {
      map: photo(name),
      normalMap: texture('city' + name + 'N', true),
      normalScale: new T.Vector2(strength, strength),
      roughness,
    });
    if (tag === 'tile') m.side = T.DoubleSide;
    const size = spacing.toFixed(3);
    const roof = tag === 'tile';
    const wood = tag === 'wood';
    m.customProgramCacheKey = () => 'stone-' + tag + name;
    m.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
        #include <uv_vertex>
        vec3 dims=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        vec3 obj=position*dims;
        vec3 orientation=abs(normal);
        vec2 local=orientation.y>.72 ? obj.xz : (orientation.x>orientation.z ? vec2(-obj.z*sign(normal.x),obj.y) : vec2(obj.x*sign(normal.z),obj.y));
        ${roof ? 'local = vec2(uv.x * dims.x,uv.y*length(vec2(dims.y,dims.z*.5)));' : ''}
        ${wood ? 'if(dims.y>dims.x&&dims.y>dims.z)local=local.yx;' : ''}
        vec2 anchor=instanceMatrix[3].xz;
        local+=vec2(dot(anchor,vec2(.71,.13)),dot(anchor,vec2(.11,.72)));
        vMapUv=local / ${size};
        vNormalMapUv=vMapUv;
      `,
      );
    };
  }
  surface('tile', 'roof', 3, 0.65, 0.46);
  surface('wood', 'wood', 1.62, 0.34, 0.54);
  surface('brick', 'brick', 2, 0.59, 0.79);
  surface('slab', modern ? 'paving' : 'stone', modern ? 3.5 : 2.9, 0.43, modern ? 0.36 : 0.67);
  surface('plaster', 'wall', 2.6, 0.46, 0.85);
  const lattice = photo('paper');
  const paper = material('paper', { map: lattice, emissiveMap: lattice, emissive: 0xff912e });
  // Repeat the photographed bay in whole numbers and keep its borders aligned.
  paper.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `
      #include <uv_vertex>
      float bayCount=floor(.5+max(length(instanceMatrix[0].xyz),length(instanceMatrix[2].xyz)) / .77);
      vMapUv.x*=max(1.,bayCount);
      vEmissiveMapUv=vMapUv;
    `,
    );
  };
  material('door', { map: photo('door'), roughness: 0.47 });
  const transom = material('transom', { map: photo('transom') });
  transom.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `
      #include <uv_vertex>
      vMapUv.x*=max(1.,floor(.5+max(length(instanceMatrix[0].xyz),length(instanceMatrix[2].xyz)) / .6));
    `,
    );
  };
  material('gold', { metalness: 0.52, roughness: 0.39 });
  if (!modern) return daylight;
  // Office glazing combines local environment light with two photographed
  // skyline reflection strips, driven by the actual reflection direction.
  const sky = photo('day'),
    lamps = photo('night');
  material('rose', { metalness: 0.36, roughness: 0.24, emissive: 0xba1265 });
  material('ice', { metalness: 0.38, roughness: 0.36, emissive: 0x65cafa });
  const glass = material('glass', { map: photo('glass'), metalness: 0.41, roughness: 0.24 });
  glass.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      skyStrip: { value: sky },
      nightStrip: { value: lamps },
      daylight,
    });
    shader.vertexShader =
      'varying vec2 facadeSeed;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
       #include <uv_vertex>
       facadeSeed=floor(instanceMatrix[3].xz+instanceMatrix[3].y);
       vec3 bounds=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
       float w=abs(normal.x)>.5 ? bounds.z : bounds.x;
       vMapUv=uv*vec2(max(.25,floor(w/.94+.5)/12.),max(.25,floor(bounds.y/3.2+.5)/4.));
    `,
      );
    shader.fragmentShader =
      'varying vec2 facadeSeed;uniform sampler2D skyStrip,nightStrip; uniform float daylight;\n' +
      shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec3 viewDir=normalize(vViewPosition);
      vec3 r=inverseTransformDirection(reflect(-viewDir,normal),viewMatrix);
      vec2 facade=vMapUv*vec2(12.,4.);
      vec2 cell=floor(facade);
      vec2 seed=cell+facadeSeed;
      float id=fract(sin(dot(seed,vec2(12.9898,78.233)))*34721.213);
      float lit=step(.65,id);
      vec2 panel=fract(facade);
      float trim=max(step(.93,panel.x),step(.784,panel.y));
      float slats=step(.31,fract(panel.y*13.));
      float interiorDepth=1.-.65*step(fract(id*11.2),panel.x)*step(panel.y,.275);
      float point=abs(panel.y-.688);
      float fixture=(1.-smoothstep(.018,.058,point))*step(.08,panel.x)*step(panel.x,.85);
      float edge=1.-abs(dot(viewDir,normal));
      vec2 uvR=vec2(atan(r.z,r.x)/6.2831853+.5,clamp(.075+asin(clamp(r.y,-.995,.995))*.635+id*.006,.014,.98));
      vec3 reflections=mix(texture2D(nightStrip,uvR).rgb*.79,texture2D(skyStrip,uvR).rgb*.57,daylight);
      float spread=1.-smoothstep(25.,135.,length(vViewPosition));
      float blind=step(panel.y,.25+fract(id*4.7)*.52);
      float interior=lit*(.25+.46*blind+.09*slats+.44*fixture)*(1.-trim)*(.75+.25*spread)*interiorDepth;
      vec3 glow=mix(vec3(1.,.55,.21),vec3(.57,.82,1.),step(.91,id));
      outgoingLight=outgoingLight*vec3(.81,.95,1.12)+reflections*(.34+edge*.59)*(1.-.72*trim)
      +glow*interior*(1.-daylight)*.91;
      #include <opaque_fragment>
    `,
    );
  };
  return daylight;
}
