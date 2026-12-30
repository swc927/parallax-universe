import { Vector4 } from 'three';

// Fixed simulation-time samples turn a curved flight into connected, swept
// bands of pressure. The head slides continuously while old samples stay
// in water coordinates. Interpolate across fast frames, never across jumps.
const samples = 20,
  stride = 0.36;
export const lifetime = samples * stride;

export function installWake(material, tile) {
  const history = Array.from({ length: samples + 1 }, () => new Vector4(0, 0, 1, 0));
  const head = history[0],
    previous = new Vector4(0, 0, 1, 0);
  const u = material.uniforms;
  u.washTile = { value: tile };
  u.washPath = { value: history };
  u.washAge = { value: 0 };
  u.washActive = { value: false };
  u.washTrail = { value: false };
  u.washBounds = { value: new Vector4() };

  material.fragmentShader =
    `
    uniform sampler2D washTile;
    uniform vec4 washPath[${samples + 1}], washBounds;
    uniform float washAge;
    uniform bool washTrail;
    // World-space sampling avoids texture stretch at the ends of the wake.
    float washNoise(vec2 q){return texture2D(washTile,q/128.).r;}
  ` +
    material.fragmentShader
      .replace(
        'vec3 diffuseLight = vec3(0.0);',
        `
    float bubbles=0.;
    float sprayGlare=0.;
    vec2 q=worldPosition.xz;
    if(washTrail && all(greaterThan(q,washBounds.xy)) && all(lessThan(q,washBounds.zw))){
      vec4 source=washPath[0];
      vec2 liveDrift=q-source.xy;
      float dist=length(liveDrift);
      vec2 radial=liveDrift/max(.05,dist);
      float age=0., pressure=0., radius=0., nearest=729.;
      vec2 normalOut=vec2(0.);
      float weight=0., r2=0.;
      // Estimate when the craft passed each point by projecting onto
      // the swept path. Prefer fresh crossings on a U-turn.
      for(int i=0;i<${samples};i++){
        vec4 a=washPath[i], b=washPath[i+1];
        if(a.w+b.w<.001)continue;
        vec2 edge=b.xy-a.xy;
        float span=dot(edge,edge);
        // A stationary source replenishes itself. Avoid summing many
        // seconds of superimposed foam as though it were a passing ship.
        if(i>0 && span<.00001 && source.w>.1)continue;
        vec2 delta=q-a.xy;
        float along=clamp(dot(delta,edge)/max(.00001,span),0.,1.);
        vec2 side=delta-edge*along;
        if(span<.00001 && b.w>a.w)along=1.;
        float ageHere=i==0?washAge*along:washAge+(float(i-1)+along)*${stride};
        float p=mix(a.w,b.w,along);
        if(p<.001)continue;
        float score=dot(side,side)+ageHere*.69+max(0.,1.-p)*3.;
        // Blend competing arms through tight bends, where a nearest-only
        // projection would cut a visible seam through the foam.
        float gain=1./(3.+score);
        gain*=gain;
        gain*=gain;
        weight+=gain;
        age+=ageHere*gain;
        pressure+=p*gain;
        radius+=mix(a.z,b.z,along)*gain;
        normalOut+=side*gain;
        if(score<nearest){ nearest=score; r2=dot(side,side); }
      }
      if(nearest<720. && weight>0.){
        age/=weight;
        pressure/=weight;
        radius/=weight;
        normalOut/=max(.05*weight,length(normalOut));
        float r=sqrt(r2);
        // Advection stretches patches along the outgoing air stream. Each
        // layer moves at a different scale, so foam breaks up as it ages.
        vec2 flow=q+vec2(.31,.08)*time;
        float large=washNoise(flow*.22)-.5;
        vec2 whorl=vec2(washNoise(flow*.57+large),washNoise(flow.yx*.76-large))-.5;
        vec2 drift=flow+whorl*.84;
        float fold=washNoise(drift*1.74+whorl*.37-time*.38)-.5;
        float fine=washNoise((drift+normalOut*fold*.4)*5.5-time*.75)-.5;
        float grains=washNoise(q*19.+time*.63)-.5;
        float delta=r+1.4*large+dot(whorl,normalOut)+.52*fold+.24*fine;
        float pathForce=pressure*(1.-smoothstep(.05,${lifetime - 0.45},age));
        float shoulder=delta-radius-4.8*age/(1.+age*.16);
        float front=exp(-abs(shoulder)/(.89+.22*age));
        float trail=(1.-smoothstep(1.6+age*.2,5.+age*.78,delta));
        float rolls=cos(shoulder*4.3+1.55*fold+age*1.72);
        float ribs=smoothstep(-.38,.21,fold+.68*fine+.38*grains+large*.63);
        float rising=smoothstep(.035,.41,age);
        vec2 deflect=pathForce*rising*(normalOut*front*(rolls*.33-.1)+whorl*trail*.65);
        float lace=.44+.45*ribs+.32*grains;
        // Shattered foam along both diverging arms and aerated water
        // lingering in the centre after the spray has settled.
        bubbles=pathForce*rising*(front*(.54+.41*rolls)+.47*trail)*lace;
        bubbles+=pathForce*rising*trail*smoothstep(.34,.57,fold+.77*fine+large)*.38;
        sprayGlare=pathForce*front*rising*.55;

        if(dist<26. && source.w>.001){
          float rad=source.z;
          vec2 sector=radial*(5.5+rad*.34)+whorl*.37;
          float jet=washNoise(sector+time*vec2(.62,-.36))-.5;
          float power=source.w*(1.-smoothstep(rad+2.,rad*2.5+10.,dist));
          float station=dist+1.56*large+.98*jet+dot(whorl,radial)+.53*fold+.28*fine;
          float inner=smoothstep(.11*rad,rad,station);
          float lip=inner*(1.-smoothstep(rad+.41,rad+3.1,station));
          float shaft=station/rad;
          float sheet=sin(4.3*station-time*11.3+jet*2.);
          float curl=sin(7.19*station-time*15.+fold);
          float strands=washNoise(sector*3.2+vec2(.37,-1.14)*time);
          float foam=smoothstep(-.29,.37,fold+.68*fine+grains*.37+jet*.38);
          float outflow=inner*(1.-smoothstep(1.2,3.4,shaft+jet));
          float jagged=pow(max(0.,sheet*.68+curl*.32),2.);
          deflect+=radial*power*(.16*sheet+.073*curl-.36*lip);
          deflect+=power*inner*(whorl+vec2(fine,fold))*.4;
          bubbles+=power*(lip*(.22+.74*foam)*lace+
            outflow*(strands*.26*foam+jagged*lace*.44)+.052*foam);
          sprayGlare+=power*outflow*.62;
        }
        surfaceNormal=normalize(surfaceNormal+vec3(deflect.x,0.,deflect.y));
      }
    }
    vec3 diffuseLight=vec3(0.0);`,
      )
      .replace(
        'gl_FragColor = vec4( outgoingLight, alpha );',
        `
     vec3 whitecap=vec3(.009,.022,.032)+sunColor*vec3(.79,.98,1.09)+
                      min(vec3(1.6),outgoingLight)*.32;
     outgoingLight=mix(outgoingLight,whitecap,clamp(bubbles,0.,.97));
     outgoingLight+=sprayGlare*(vec3(.004,.011,.013)+sunColor*vec3(.042,.12,.14)+min(specularLight,.63)*.32);
     gl_FragColor=vec4(outgoingLight,alpha);`,
      );

  let tick = 0,
    idle = lifetime + 1;
  return (dt, x, z, width, power) => {
    if ((idle >= lifetime && power > 0.001) || Math.hypot(x - head.x, z - head.y) > 15) {
      tick = 0;
      for (const p of history) p.set(x, z, width, 0);
      idle = lifetime + 1;
    }
    previous.copy(head);
    head.set(x, z, width, power);
    idle = power > 0.001 ? 0 : idle + dt;
    // Short-lived emitter and longer lived passive swell are independent.
    u.washActive.value = idle < 0.36;
    u.washTrail.value = idle < lifetime;
    if (!u.washTrail.value) return;
    tick += dt;
    while (tick >= stride) {
      tick -= stride;
      const oldest = history.pop();
      history.splice(1, 0, oldest.lerpVectors(head, previous, tick / Math.max(dt, 1e-6)));
    }
    u.washAge.value = tick;
    let x0 = x,
      z0 = z,
      x1 = x,
      z1 = z;
    for (const p of history) {
      if (p.w < 0.001) continue;
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
      z0 = Math.min(z0, p.y);
      z1 = Math.max(z1, p.y);
    }
    u.washBounds.value.set(x0 - 27, z0 - 27, x1 + 27, z1 + 27);
  };
}
