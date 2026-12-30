import * as T from 'three';

// A single rest-space skin drives the solid body, transparent membranes
// and light organs. The same motion function pins their halos to the skin.
const motion = `
  uniform vec4 beat;
  attribute vec3 organ;
  varying float lamp;
  vec3 swim(vec3 p){
    float t=beat.x, a=beat.y, s=beat.z;
    float phase=organ.y;
    float pulse=.55+.45*sin(phase*2.+t*.76);
    float flash=pow(.5+.5*sin(phase-t*1.7),6.);
    lamp=organ.x*(.47+.63*pulse+(1.8*a+2.1*beat.w)*(.3+flash*1.4));
    #if VARIETY==6
      lamp*=beat.w;
    #endif
    #if VARIETY==0 || VARIETY==1
      float k=smoothstep(-.04,.54,-p.z);
      p.x+=k*(.075+.035*s)*sin(t+p.z*5.2)+k*beat.y*.038;
      if(organ.z>0.) {
        p.x+=.031*sin(1.2*t)*organ.z;
        p.y+=.04*cos(t)*organ.z;
      }
    #elif VARIETY==2 || VARIETY==3
      float k=1.-smoothstep(-.42,.26,p.y);
      float stroke=sin(t+p.y*4.);
      p.xz*=1.+(.075+.05*a)*stroke*(.4+.6*k);
      p.y+=.023*cos(t+p.y*2.);
      p.x+=k*k*(.112*sin(t+p.y*7.+phase*.16)+.022*cos(t*2.));
      p.z-=k*k*(.12+.036*sin(t*.8+phase));
    #elif VARIETY==4
      float k=smoothstep(-.12,.46,-p.z);
      p.xy*=1.+k*(.28*sin(t+2.*p.z)+.32*a);
      p.y+=.05*k*sin(t+p.z*8.)+organ.z*.081*cos(t*1.7+abs(p.x)*5.);
      p.x+=k*k*.08*sin(t+p.z*5.);
    #elif VARIETY==5
      p.y+=.04*sin(t+5.*p.z)+organ.z*.08*sin(t*1.7+abs(p.x)*9.);
      p.x*=1.+.07*cos(1.3*t+p.z*5.);
    #else
      float k=smoothstep(.02,.56,-p.z);
      p.y+=.087*k*sin(t+p.z*5.)-.055*k*a;
      p.z+=.037*k*cos(t+p.z*5.)+.024*organ.z*sin(3.*t+p.z*18.);
      p.x+=.024*organ.z*cos(3.*t+p.z*18.);
    #endif
    return p;
  }
`;

export function deepSkin(type, beat, shell) {
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: shell ? 0.29 : 0.47,
    metalness: 0.043,
    transparent: shell,
    opacity: shell ? 0.53 : 1,
    depthWrite: !shell,
    forceSinglePass: true,
  });
  material.customProgramCacheKey = () => 'deep-skin-' + type + '-' + Number(shell);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.beat = beat;
    shader.vertexShader =
      '#define VARIETY ' +
      type +
      '\n' +
      motion +
      '\nvarying vec3 skin;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        'skin=position;vec3 transformed=swim(position);',
      );
    shader.fragmentShader =
      'varying float lamp;varying vec3 skin;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      float edge=pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),2.);
      float grain=dot(sin(skin*365.),cos(skin.yzx*228.));
      float mottled=dot(sin(skin*62.),cos(skin.yzx*37.));
      float textureMix=1.+.067*mottled+.083*grain*(1.-smoothstep(.002,.011,length(fwidth(skin))));
      outgoingLight*=textureMix;
      vec3 base=diffuseColor.rgb;
      outgoingLight+=base*(.108+edge*.46)*textureMix;
      outgoingLight+=vec3(.006,.029,.048)*edge;
      outgoingLight+=base*lamp;
      diffuseColor.a=mix(diffuseColor.a,.95,edge);
      #include <opaque_fragment>
    `,
      );
  };
  return material;
}

export function lightOrgans(type, beat) {
  return new T.ShaderMaterial({
    uniforms: { beat },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    toneMapped: false,
    vertexShader:
      '#define VARIETY ' +
      type +
      '\n' +
      motion +
      `
      attribute vec3 tint;
      attribute float diameter;
      varying vec3 dye;varying float dist;
      void main(){
        dye=tint;
        vec4 eye=modelViewMatrix*vec4(swim(position),1.);
        dist=-eye.z;
        eye.z+=diameter*length(modelMatrix[0].xyz)*.07;
        gl_Position=projectionMatrix*eye;
        float depthScale=projectionMatrix[3][3]==1.?1.:max(.1,dist);
        gl_PointSize=clamp(580.*diameter*length(modelMatrix[0].xyz)*projectionMatrix[1][1]/depthScale,3.,220.);
      }`,
    fragmentShader: `
      varying float lamp,dist;
      varying vec3 dye;
      void main(){
        vec2 d=gl_PointCoord-.5;
        float r=length(d)*2.;
        float a=pow(max(0.,1.-r),3.2)+1.23*exp(-110.*r*r);
        a*=exp(-.00126*dist*dist);
        gl_FragColor=vec4(pow(dye,vec3(.66)),a*min(1.96,lamp*.81));
      }`,
  });
}
