import * as T from 'three';

// Skin patterns use undeformed coordinates from the loft. A single
// standard material keeps the shading in the same daylight and torch
// pipeline as the seafloor, including shadows and the moving caustics.
const shared = `
  uniform float skinVariant;
  varying vec4 markings;
  float spots(vec2 p){
    vec3 f=fract(vec3(p.xyx)*vec3(.1023,.1033,.0971));
    f+=dot(f,f.yzx+33.33);
    return fract((f.x+f.y)*f.z);
  }
  float marineNoise(vec2 p){
    vec2 q=floor(p),a=fract(p);a=a*a*(3.-2.*a);
    return mix(mix(spots(q),spots(q+vec2(1.,0.)),a.x),
      mix(spots(q+vec2(0.,1.)),spots(q+1.),a.x),a.y);
  }
  vec3 marinePattern(vec3 base,out float relief){
    float u=markings.x, v=markings.y,w=markings.w;
    int part=int(markings.z+.5);
    float ang=atan(abs(v)+1.e-7,w);
    vec2 st=vec2(u,ang*.069);
    if(part>=4)st=vec2(u,w*.18+v*.02);
    float fade=1.-smoothstep(.0004,.005,length(fwidth(st)));
    float grit=(marineNoise(st*840.)-.47)*fade;
    relief=0.;
    if(part==0)return base;
    float p=skinVariant*8.96;
    float freckles=marineNoise(st*31.+p);
    float mottling=.55*freckles+.28*marineNoise(st*97.-p)+.17*marineNoise(st*222.);
    vec3 dye=base;
    relief=.035*grit;
`;
const patterns = {
  shark: `
    dye=vec3(.18,.23,.245)*(.82+.41*mottling);
    if(part==1){
      // Uneven vertical bars split and break into spots along the flank.
      float column=24.*u+.32*freckles+.31*sin(ang*1.53+u*51.)+.21*mottling;
      float mask=1.-smoothstep(.018,.18,abs(fract(column)-.5));
      float second=1.-smoothstep(.027,.165,abs(fract(column*1.71+.31*mottling)-.5));
      float bar=smoothstep(.05,.27,u)*(1.-smoothstep(.65,.85,u));
      float reach=spots(vec2(floor(column),p));
      float flank=1.-smoothstep(1.12+reach*.29,1.62+.38*reach,ang);
      float ends=smoothstep(.47,.68,mottling)*smoothstep(.49,1.62,ang);
      dye*=1.-bar*(.45*mask*flank+.26*second*flank+.23*ends);
      float pale=smoothstep(1.62,2.34,ang+.47*(freckles-.5)+.12*cos(u*18.));
      dye=mix(dye,vec3(.82,.811,.724),pale);
      float line=abs(ang-1.4-.047*sin(9.*u));
      dye*=1.-.14*(1.-smoothstep(.0,.029,line))*smoothstep(.28,.41,u);
    } else {
      float edge=smoothstep(.62,.98,w);
      dye*=1.-.39*edge-.35*pow(v,4.);
      dye+=.07*(1.-smoothstep(.0,.06,v));
    }
    dye*=.92+.12*freckles+.13*grit;
 `,
  dolphin: `
    dye=vec3(.081,.134,.171)*(.91+.17*mottling);
    if(part==1) {
      float cape=1.12-.25*sin(u*7.3)+.21*sin(14.*u)+.074*freckles;
      float side=smoothstep(cape-.36,cape+.38,ang);
      float pale=smoothstep(1.91,2.53,ang+.32*sin(9.*u-.2));
      dye=mix(dye,vec3(.33,.44,.51),side);
      dye=mix(dye,vec3(.766,.79,.747),pale);
      float rim=length(vec2((u-.135)*28.,(ang-1.79)*4.));
      dye*=1.-.66*(1.-smoothstep(.12,1.18,rim));
      float jaw=1.-smoothstep(.05,.16,u);
      dye=mix(dye,vec3(.81,.733,.67),jaw*smoothstep(1.83,2.09,ang));
      float streak=abs(ang-1.58-.31*sin(6.*u+1.4));
      dye*=1.-.115*(1.-smoothstep(.01,.27,streak))*smoothstep(.22,.47,u);
    } else dye*=1.2-.45*v;
    dye*=.945+.091*mottling+.065*grit;
 `,
  whale: `
    dye=vec3(.026,.045,.063)*(.59+.82*mottling);
    if(part==8)return vec3(.052,.073,.091);
    float freckle=marineNoise(st*141.+p);
    float flecks=smoothstep(.61,.81,mottling*.6+freckle*.4);
    if(part==1) {
      float white=smoothstep(1.86,2.54,ang+.53*(mottling-.4)+.26*sin(10.*u+1.));
      white*=1.-smoothstep(.39,.69,u);
      dye=mix(dye,vec3(.74,.761,.731)*(.68+.37*mottling),white);
      float pleats=smoothstep(1.56,2.24,ang)*(1.-smoothstep(.42,.616,u));
      float groove=ang*62.+1.81*sin(10.*u)+.38*freckles;
      float crease=pow(.5+.5*sin(groove),4.)*(1.-smoothstep(.96,3.6,fwidth(ang)*62.));
      dye*=1.-.56*crease*pleats;
      relief-=crease*pleats*.16;
      dye+=.15*flecks*max(white,.16);
      float jaw=abs(ang-1.61+.22*sin(15.2*u));
      dye+=.19*(1.-smoothstep(.15,.23,u))*(1.-smoothstep(.03,.13,jaw))*mottling;
    }
    if(part==5){
      float margin=smoothstep(.03,.21,w+.07*freckles);
      dye=mix(dye,vec3(.76,.77,.72)*(.81+.31*freckles),margin);
      dye*=1.-.71*flecks;
      dye*=1.-.38*smoothstep(.68,.96,v);
    }
    if(part==6){
      dye+=.26*smoothstep(.55,.76,mottling)*smoothstep(.22,.91,w);
      dye+=.28*smoothstep(.94,.994,v);
    }
    dye*=.91+.32*freckles+.2*grit;
 `,
  turtle: `
    if(part==2) {
      // Staggered vertebral and costal scutes, framed with a row of
      // smaller marginal plates. Radial fibres grow towards each seam.
      float ring=ang+.027*(freckles-.5);
      float scallop=abs(fract((u-.213)*6.3)-.5);
      float mid=.315+.27*scallop;
      float far=1.12+.16*scallop;
      float count=ring>far?10.:ring>mid?4.:5.;
      float cell=(u-.213)/.793*count+(ring>mid&&ring<far?.47:0.);
      cell+=.029*(mottling-.5)+.067*cos(ring*4.);
      float edge=min(abs(ring-mid),abs(ring-far));
      edge=min(edge,abs(ring-1.5));
      float seam=min(edge,min(fract(cell),1.-fract(cell))*.88);
      float y=ring<mid?ring:ring<far?(ring-.762)*1.12:(ring-1.35)*2.24;
      vec2 ps=vec2(fract(cell)-.47,y)*1.2;
      float a=atan(ps.y+1.e-7,ps.x);
      float r=length(ps);
      float vein=marineNoise(vec2(31.*a+8.*r,1.76*r+freckles));
      float rings=sin(r*52.+10.*freckles+5.*mottling);
      float amber=clamp(.5*vein+.64*mottling+.09*rings+.16*freckles-.16,0.,1.);
      dye=mix(vec3(.042,.042,.009),vec3(.422,.237,.052),pow(amber,2.));
      float rim=1.-smoothstep(.014,.066,seam);
      dye=mix(dye,vec3(.69,.51,.215),rim*.62);
      dye*=.18+.82*smoothstep(.004,.014,seam);
      relief+=min(.4,.32*smoothstep(0.,.057,seam))+.025*vein;
      float belly=smoothstep(1.53,1.7,ang);
      dye=mix(dye,vec3(.77,.653,.343)*(.76+.43*mottling),belly);
    } else {
      vec2 face=part==3 ? vec2(u*26.,ang*1.72):vec2(u*39.,w*(part==5?18.:9.));
      face.x+=.13*freckles;
      float a=6.,b=6.,id=0.;
      for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
        vec2 d=vec2(float(i),float(j));
        float n=spots(floor(face)+d);
        vec2 q=d+.25+vec2(n,spots(floor(face)+d+11.))*.51-fract(face);
        float gap=dot(q,q);
        if(gap<a){b=a;a=gap;id=n;}
        else b=min(gap,b);
      }
      float plate=smoothstep(.043,.173,sqrt(b)-sqrt(a));
      dye=mix(vec3(.721,.658,.377),vec3(.071,.069,.016)*(.67+2.83*id),plate);
      relief+=.22*plate;
      if(part==3){
        float bill=1.-smoothstep(.012,.03,u);
        dye=mix(dye,vec3(.44,.35,.16),bill);
        dye=mix(dye,vec3(.745,.64,.362),smoothstep(1.72,2.24,ang)*.94);
      }
    }
    dye*=.87+.23*freckles+.1*grit;
 `,
};

export function marineSkin(kind, seed) {
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: kind === 'turtle' ? 0.54 : 0.4,
  });
  material.customProgramCacheKey = () => 'marine-anatomy-' + kind;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.skinVariant = { value: (Math.abs(seed) % 101) / 101 };
    shader.vertexShader =
      'attribute vec4 marineMark; varying vec4 markings;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nmarkings=marineMark;',
      );
    shader.fragmentShader =
      shared +
      patterns[kind] +
      `return dye;
    }
   ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
    #include <color_fragment>
    float skinRelief=0.;
    diffuseColor.rgb=marinePattern(diffuseColor.rgb,skinRelief);
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      vec3 across=dFdx(-vViewPosition),down=dFdy(-vViewPosition);
      vec3 U=cross(down,normal),V=cross(normal,across);
      float det=dot(across,U);
      vec3 perturb=(U*dFdx(skinRelief)+V*dFdy(skinRelief))/max(abs(det),1.e-8);
      normal=normalize(normal-${kind === 'whale' ? '0.067' : kind === 'turtle' ? '0.006' : '0.008'}*sign(det)*perturb);
    `,
        );
  };
  return material;
}
