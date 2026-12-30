import { MeshStandardMaterial } from 'three';

// Each part of a merged model carries its own roughness, metallic fraction,
// light output and material family. Texture coordinates are object-space
// metres so scratches and glaze stay in place through a rotating tractor lift.
export const metal = [0.32, 0.78, 0, 1],
  paint = [0.46, 0.12, 0, 2],
  porcelain = [0.2, 0.07, 0, 3],
  timber = [0.68, 0, 0, 4],
  stone = [0.83, 0.03, 0, 5],
  quartz = [0.19, 0.24, 0.08, 6],
  resin = [0.27, 0.1, 0.12, 7],
  shell = [0.57, 0, 0, 8],
  skin = [0.42, 0, 0, 9],
  reed = [0.77, 0, 0, 10],
  canvas = [0.69, 0.01, 0, 11],
  cell = [0.17, 0.36, 0, 12],
  rubber = [0.81, 0.01, 0, 13],
  lens = [0.12, 0.4, 0.11, 14],
  bark = [0.78, 0, 0, 15],
  foil = [0.42, 0.58, 0, 16],
  lit = [0.19, 0.15, 1.8, 0];

const grain = `
varying vec4 partFinish;
varying vec3 grainPos;
varying vec2 faceUV;
float mineralHash(vec3 p){
  p=fract(p*vec3(.1031,.11369,.13787));
  p+=dot(p,p.yzx+19.19);
  return fract((p.x+p.y)*p.z);
}
float materialNoise(vec3 p){
  vec3 j=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  vec3 a=vec3(1.,0.,0.), b=a.zxy, c=a.yzx;
  vec4 lower=vec4(mineralHash(j),mineralHash(j+a),mineralHash(j+b),mineralHash(j+a+b));
  vec4 upper=vec4(mineralHash(j+c),mineralHash(j+a+c),mineralHash(j+b+c),mineralHash(j+a+b+c));
  vec4 l=mix(lower,upper,f.z);
  return mix(mix(l.x,l.y,f.x),mix(l.z,l.w,f.x),f.y);
}
// Analytic repeat marks with a pixel footprint keep the panel grid from
// flashing when the camera is high above the ground.
float fineLine(float phase, float width, float footprint){
  float edge=min(.41,max(.002,footprint));
  return (1.-smoothstep(width-edge,width+edge,abs(fract(phase+.5)-.5)))*(1.-smoothstep(.23,.48,footprint));
}
`;
const coating = `
  vec3 p=grainPos;
  int kind=int(partFinish.w+.5);
  float pixel=max(length(dFdx(p)),length(dFdy(p)));
  float closeDetail=1.-smoothstep(.002,.018,pixel);
  float cloud=materialNoise(p*9.3);
  float chip=materialNoise(p*51.);
  float dust=mix(.5,materialNoise(p*295.),closeDetail);
  float streak=materialNoise(p*vec3(9.,164.,12.)+cloud*.93);
  float wear=.11*(cloud-.5)+.18*(dust-.5)+.06*(chip-.5);
  float bump=.00022*(dust-.5);
  float gloss=partFinish.x+wear;
  float metallic=partFinish.y;
  float glow=partFinish.z;
  vec3 coat=diffuseColor.rgb;
  vec2 footprint=fwidth(faceUV);
  if(kind==1||kind==2||kind==13||kind==16){
    float brushed=mix(.5,streak,closeDetail);
    float nicks=smoothstep(.73,.86,chip*.71+dust*.29);
    float cut=smoothstep(.84,.93,brushed+.19*(dust-.5));
    float polish=kind==13 ? .2 : 1.;
    gloss+=.24*(brushed-.5)*polish+.22*nicks;
    coat*=.97+wear*1.8+.3*(brushed-.5)*polish-.51*nicks;
    bump+=.00032*(brushed-.5)-.00085*nicks;
    if(kind!=13){
      float exposed=max(cut*.65,nicks*.84);
      coat=mix(coat,vec3(.43,.46,.47),exposed);
      metallic=mix(metallic,.84,exposed);
    }
    if(kind==16){
      float d=fineLine((faceUV.x+faceUV.y*.27)*5.,.19,5.*max(footprint.x,footprint.y));
      coat=mix(coat,vec3(.022,.027,.029),d*.94);
    }
  } else if(kind==3){
    // Cobalt bands and underglaze lotus petals painted around a celadon jar.
    float y=p.y+.003*(chip-.5);
    float a=atan(p.z,p.x+.00001);
    float wave=cos(14.*a+.37*sin(a*7.));
    float petal=abs(y-.19-.09*wave);
    float arc=abs(y-.24-.095*wave);
    float cut=(1.-smoothstep(.003,.012,min(petal,arc)));
    float bloom=1.-smoothstep(.004,.013,abs(y-.573-.028*cos(a*18.)));
    float edge=1.-smoothstep(.004,.012,min(abs(y-.337),abs(y-.626)));
    coat=mix(coat,vec3(.016,.087,.117),max(cut,bloom)*.9);
    coat=mix(coat,vec3(.89,.77,.5),edge);
    coat*=.86+.24*cloud+.09*chip;
    gloss+=.04*chip;
    bump+=.00063*chip;
  } else if(kind==4||kind==15){
    // Growth rings, wavering fibres and weathered furrows in the bark.
    float angle=length(p.yz*vec2(1.,.77)+vec2(.32,.18)+.037*cloud);
    float fibre=materialNoise(p*vec3(4.,83.,91.)+cloud*1.8);
    float rings=.5+.5*sin(370.*angle+3.*fibre+7.*cloud);
    float groove=smoothstep(.68,.89,fibre)*.74+smoothstep(.91,.99,rings)*.21;
    coat*=.8+.37*cloud+.38*(fibre-.5)-groove+.21*(rings-.5)+wear;
    gloss+=.16*groove;
    bump+=(kind==15?.004:.0017)*(.27*rings-groove);
  } else if(kind==5){
    float fissure=1.-smoothstep(.003,.033,abs(.54-cloud*.8-chip*.2));
    float band=.5+.5*sin(115.*p.y+8.*cloud+3.*chip);
    coat*=.54+.65*chip+.39*band+wear-.36*fissure;
    coat+=vec3(.19,.13,.07)*smoothstep(.75,.94,dust);
    bump+=.0032*chip+.0016*dust-.002*fissure;
  } else if(kind==6||kind==7||kind==14){
    float angle=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),2.);
    float strata=materialNoise(p*vec3(13.,24.,15.)+cloud*2.);
    float fracture=1.-smoothstep(.005,.053,abs(strata-.52));
    if(kind==14){
      coat=mix(coat,vec3(.06,.38,.77),angle*.86);
      coat+=vec3(.28,.14,.48)*smoothstep(.53,.77,strata);
    } else {
      float grit=smoothstep(.68,.84,dust*.42+chip*.58);
      coat*=.38+.89*cloud+.58*strata;
      coat+=vec3(.55,.65,.6)*(.63*angle+.22*fracture);
      if(kind==7){
        coat*=vec3(1.,.58+.54*chip,.24+.7*cloud)*(1.-.91*grit);
        coat+=vec3(.4,.1,.013)*fracture;
      }
      glow+=.19*cloud+.12*angle;
      bump+=.00036*fracture;
    }
  } else if(kind==8||kind==9){
    float fleck=smoothstep(.68,.79,.54*chip+.26*dust+.2*cloud);
    coat*=.85+.32*cloud+wear;
    if(kind==8){
      coat=mix(coat,vec3(.125,.053,.021),fleck*.84);
      coat*=.88+.12*sin(faceUV.y*3.14159);
      bump+=.00024*fleck;
    } else {
      coat+=vec3(.6,.32,.085)*fleck;
      coat*=.8+.36*chip;
      bump+=.00084*dust;
    }
  } else if(kind==10||kind==11){
    float cord=sin((p.x+p.z)*707.+p.y*374.)*sin(p.y*831.+p.x*214.);
    coat*=.86+.2*cloud+.24*wear+.16*cord*closeDetail;
    bump+=.00032*cord*closeDetail;
    gloss+=.08*cord*closeDetail;
  } else if(kind==12){
    float grid=max(fineLine(faceUV.x*6.,.043,footprint.x*6.),fineLine(faceUV.y*12.,.035,footprint.y*12.));
    coat=mix(coat*vec3(.58+.37*cloud,.65,1.16),vec3(.48,.55,.71),.79*grid);
    gloss+=.17*grid;
  }
  diffuseColor.rgb=max(coat,vec3(.001));
  totalEmissiveRadiance+=diffuseColor.rgb*glow;
`;

export function finish() {
  const m = new MeshStandardMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.vertexShader =
      'attribute vec4 finish; varying vec4 partFinish; varying vec3 grainPos; varying vec2 faceUV;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n partFinish=finish; grainPos=position; faceUV=uv;',
      );
    s.fragmentShader =
      grain +
      s.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + coating)
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor=clamp(gloss,.12,.99);',
        )
        .replace(
          '#include <metalnessmap_fragment>',
          '#include <metalnessmap_fragment>\nmetalnessFactor=metallic;',
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        #include <normal_fragment_maps>
        vec3 vx=dFdx(-vViewPosition),vy=dFdy(-vViewPosition);
        vec3 sx=cross(vy,normal),sy=cross(normal,vx);
        float area=dot(vx,sx);
        vec3 slope=(sx*dFdx(bump)+sy*dFdy(bump))/max(1.e-9,abs(area));
        normal=normalize(normal-closeDetail*sign(area)*slope);
      `,
        );
  };
  m.customProgramCacheKey = () => 'Parallax item finishes';
  return m;
}
