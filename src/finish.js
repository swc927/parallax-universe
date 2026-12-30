import * as T from 'three';

let surface;
function wearTexture() {
  if (!surface) {
    surface = new T.TextureLoader().load(window.packed.finish);
    surface.wrapS = surface.wrapT = T.RepeatWrapping;
    surface.anisotropy = 8;
  }
  return surface;
}

// Triplanar coordinates stay attached to the assembled hull. This keeps the
// scale of a scratch consistent across an extruded wing and a lathed visor.
const coat = `
uniform sampler2D relief;
uniform float grain;
uniform vec3 lamp;
uniform float modelKind;
uniform vec4 flightPower;
varying vec3 shellPoint, shellNormal;
float reliefAt(vec3 p,vec3 w){
 return dot(w,vec3(texture2D(relief,p.yz).r,texture2D(relief,p.xz).r,texture2D(relief,p.xy).r));
}
float emitDistance(vec3 p) {
 float r=length(p.xz);
 if(modelKind<.5){
  return min(length(vec2(r-1.805,p.y-.017)),length(vec2(r-.842,p.y-.416)));
 }
 if(modelKind<1.5){
  vec3 t=vec3(abs(p.x),p.y,p.z);
  float engine=length(vec3(max(t.x-.37,0.),t.y-.034,t.z-1.39));
  float pod=length(vec3(max(abs(t.x-1.339)-.17,0.),t.y-.036,t.z-1.4));
  float edge=length(vec3(abs(t.x-.57*(t.z+1.89)),t.y-.02,max(abs(t.z-.44)-.77,0.)));
  return min(engine,min(pod,edge));
 }
 // Three separate rotor stators, then two families of annular exhausts.
 if(modelKind>2.5){
  vec3 q=vec3(abs(p.x),p.y,p.z);
  if(modelKind<3.5){
   float coil=min(length(q.xz-vec2(1.1345,.655)),length(q.xz-vec2(0.,-1.31)));
   return min(length(vec2(coil-.562,q.y)),length(vec2(r-.605,q.y-.272)));
  }
  if(modelKind<4.5){
   return min(length(vec2(length(q.xy-vec2(.57,.025))-.193,q.z-1.364)),
     length(vec3(q.x-1.833,q.y-.08,max(0.,abs(q.z-.68)-.33))));
  }
  return length(vec2(length(vec2(q.x-.98,abs(q.y)-.182))-.118,q.z-1.548));
 }
 return min(length(vec2(r-1.835,p.y)),length(vec2(r-.779,p.y-.042)));
}
`;
const micro = `
 vec3 localN=normalize(shellNormal);
 vec3 weights=pow(abs(localN),vec3(6.));
 weights/=max(.0001,weights.x+weights.y+weights.z);
 vec3 pHull=shellPoint+vec3(.42,.28,.61);
 float sampleA=reliefAt(pHull*.726,weights)-.50;
 float sampleB=reliefAt(pHull*.266+vec3(.31,.73,.18),weights)-.50;
 float fleck=grain*(.82*sampleA+.43*sampleB);
 float scuff=clamp(-fleck*3.55-.08,0.,1.);
 diffuseColor.rgb*=clamp(1.+fleck*1.3-scuff*.49,.16,1.8);
 float distanceLED=emitDistance(shellPoint);
 float occluded=1.-.45*exp(-distanceLED*26.);
 diffuseColor.rgb*=occluded;
`;
const glint = `
 // Soft cool edge reflections complement the camera-captured environment.
 vec3 dirR=reflect(-normalize(vViewPosition),normal);
 float rimTerm=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),3.);
 float exponent=mix(98.,6.,roughnessFactor);
 float softBox=pow(max(0.,dot(dirR,normalize(vec3(-.43,.84,-.34)))),exponent);
 float strip=pow(max(0.,1.-abs(dirR.y-.32)*.83),mix(70.,9.,roughnessFactor))*smoothstep(.48,.98,dirR.x);
 float second=pow(max(0.,dot(dirR,normalize(vec3(.17,.6,-.78)))),exponent*.6);
 float area=softBox*.33+strip*.19+.015*rimTerm+second*.077;
 float paint=clamp(1.-scuff*.92+fleck*1.5,.09,1.51);
 outgoingLight+=vec3(.54,.76,1.)*area*paint*occluded*(.26+metalnessFactor);
 // Area response of the recessed emitter bands on their adjacent lips.
 float spill=(.38*exp(-distanceLED*31.)+.021*exp(-distanceLED*7.3))*(.62+rimTerm)*paint;
 float azimuth=atan(shellPoint.x,shellPoint.z);
 float surge=flightPower.x*(.83+.17*cos(azimuth*5.-flightPower.y*2.7));
 float hotEdge=exp(-distanceLED*12.)*(.16+.44*rimTerm);
 float inner=exp(-distanceLED*4.3)*(.018+.056*metalnessFactor);
 outgoingLight+=lamp*(spill*(.67+surge*2.)+surge*(hotEdge+inner)*paint);
 float lensFalloff=1./(1.+8.*dot(shellPoint.xz,shellPoint.xz));
 outgoingLight+=vec3(.62,.82,1.)*flightPower.z*lensFalloff*max(0.,-localN.y+.14)*.66;
 // Fresnel pickup from the directional sources follows the actual view and
 // the changing planet light, including the glancing edge of the canopy.
 #if NUM_DIR_LIGHTS > 0
 for(int lightIndex=0;lightIndex<NUM_DIR_LIGHTS;lightIndex++){
   vec3 incoming=directionalLights[lightIndex].direction;
   float cone=pow(max(0.,dot(incoming,dirR)),mix(174.,14.,roughnessFactor));
   outgoingLight+=directionalLights[lightIndex].color*cone*paint*(.032+.075*rimTerm)*flightPower.w;
 }
 #endif
`;
export function armor(color, metalness, roughness, grain, kind, tint) {
  const m = new T.MeshStandardMaterial({
    color,
    metalness,
    roughness,
    side: T.DoubleSide,
    envMapIntensity: 1.36,
  });
  m.userData.drive = { value: new T.Vector4() };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.flightPower = m.userData.drive;
    shader.uniforms.relief = { value: wearTexture() };
    shader.uniforms.lamp = { value: tint };
    shader.uniforms.grain = { value: grain };
    shader.uniforms.modelKind = { value: kind };
    shader.vertexShader =
      'varying vec3 shellPoint, shellNormal;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
 #include <begin_vertex>
 shellPoint=position; shellNormal=normal;
 `,
      );
    shader.fragmentShader =
      coat +
      shader.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + micro)
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
 roughnessFactor=clamp(roughnessFactor-fleck*.34+scuff*.14,.072,.74);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
 vec3 dx=normalize(dFdx(-vViewPosition)),dy=normalize(dFdy(-vViewPosition));
 vec3 tangentX=cross(dy,normal),tangentY=cross(normal,dx);
 float detN=dot(dx,tangentX);
 vec3 bump=sign(detN)*(dFdx(fleck)*tangentX+dFdy(fleck)*tangentY);
 normal=normalize(max(.18,abs(detN))*normal-.32*bump);`,
        )
        .replace('#include <opaque_fragment>', glint + '\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'parallax-coating-4';
  return m;
}

// UVs on each curved or flat instrument panel are measured in diode pitches.
// Band-limit the grid at flight distance to avoid sparkling and moiré.
export function diodeMatrix(tint) {
  const matrix = new T.ShaderMaterial({
    uniforms: { lamp: { value: tint }, flightPower: { value: new T.Vector4() } },
    side: T.DoubleSide,
    vertexShader: `varying vec2 cell;
 void main(){ cell=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 cell; uniform vec3 lamp; uniform vec4 flightPower;
 void main(){
 vec2 q=abs(fract(cell)-.5);
 float d=max(q.x,q.y);
 vec2 f=fwidth(cell);
 float blur=max(f.x,f.y);
 float edge=clamp(blur*.34,.015,.2);
 float mask=1.-smoothstep(.345-edge,.345+edge,d);
 mask=mix(mask,.55,smoothstep(.41,1.08,blur));
 float v=fract(sin(dot(floor(cell),vec2(12.9,17.26)))*138.45);
 float luma=mix(.8+.2*v,.91,smoothstep(.29,.6,blur));
 vec3 field=lamp*(.16+mask*luma*1.57);
 field+=mix(lamp,vec3(1.),.47)*max(0.,.365-d)*1.85;
 float sweep=pow(.5+.5*cos(cell.x*.22-flightPower.y*4.4),6.);
 field+=flightPower.x*(lamp*.45+vec3(.94,.99,1.)*.37*sweep)*mask;
 gl_FragColor=vec4(field,1.);
 #include <colorspace_fragment>
 }`,
  });
  matrix.userData.drive = matrix.uniforms.flightPower;
  return matrix;
}
