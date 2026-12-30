import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Keep thread direction and the wear on rigid panels attached to the moving
// part, even when it is borrowed for a lift. Procedural relief avoids loading a
// separate texture set for each passenger. Band-limit fine detail in flight.
function surface(kind, roughness, metalness) {
  const material = new T.MeshStandardMaterial({ roughness, metalness });
  const cloth = kind === 'cloth';
  const glass = kind === 'glass';
  const hardShell = kind === 'suit';

  const varyings = 'varying vec3 suitP, suitSize;\n';
  material.customProgramCacheKey = () => 'surface-person-2-' + kind;
  material.onBeforeCompile = (s) => {
    s.vertexShader =
      varyings +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      suitP = position;
      suitSize = vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
    `,
      );
    s.fragmentShader =
      varyings +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec3 q=suitP*suitSize;
      float coverage=1.-smoothstep(.002,.018,length(fwidth(q)));
      float grain=sin(745.*q.x+389.*q.z+2.*sin(86.*q.y))*cos(597.*q.y+208.*q.z);
      float finishGrain=coverage*grain;
      float relief=.07*finishGrain;
      float wear=0.;
      ${
        cloth
          ? `
      // Quilted sleeves, sewn side tapes, worn piping and a stitched hem.
      float fabric=smoothstep(.068,.152,suitSize.y);
      float v=suitP.y+.5;
      float fold=sin(37.*v+1.9*sin(suitP.z*7.+suitP.x*5.)+3.9*sin(7.*v));
      float bunch=smoothstep(.12,.44,abs(suitP.y));
      float wrinkle=fold*(.38+bunch*.75)*fabric;
      float scaleUV=clamp(fwidth(suitP.y),.004,.15);
      float seam=1.-smoothstep(.009,.021+scaleUV,abs(suitP.z-.046));
      float piping=1.-smoothstep(.005,.019+scaleUV,abs(abs(suitP.y)-.444));
      float thread=clamp(5.*sin(q.y*585.),0.,1.)*coverage;
      float w=sin(q.x*68.+q.z*7.)*sin(q.y*83.)*sin(q.z*51.);
      float edge=seam*(.22+thread*.26)+piping*.24;
      wear=smoothstep(.12,.47,-suitP.y)*(.18+.13*w);
      relief+=.16*wrinkle+.08*w-.18*edge;
      diffuseColor.rgb*=vec3(.985,.978,.96)*(.978+.1*finishGrain+.112*wrinkle+.053*w
           +fabric*(-edge+.12*thread*seam)-wear);
      `
          : glass
            ? `
        // Polarising strip at the top, fine abrasive wear near the seal.
        float rim=smoothstep(.06,.46,abs(suitP.y)+.28*abs(suitP.x));
        wear=.13*rim;
        diffuseColor.rgb*=mix(vec3(1.17,1.,.75),vec3(.19,.43,.73),smoothstep(.04,.41,suitP.y));
        relief*=.07;
      `
            : kind === 'panel'
              ? `
        float patina=sin(q.y*130.+sin(q.z*21.))*sin(q.x*94.+q.y*80.);
        vec3 edge=smoothstep(vec3(.36),vec3(.48),abs(suitP));
        float nick=clamp(edge.x+edge.y+edge.z-1.,0.,1.);
        wear=.12*patina+.19*nick;
        diffuseColor.rgb*=(.95+.071*patina+.13*finishGrain+.18*nick);
      `
              : hardShell
                ? `
        // Moulded ceramic shell. The two close latitude lines and
        // vertical inset are restricted to the helmet, clear of its seal.
        float shell=smoothstep(.41,.46,suitSize.y);
        float cheek=smoothstep(-.08,.16,-suitP.z);
        float eq=abs(suitP.y+.088);
        float groove=abs(abs(suitP.x)-.148);
        float shadow=1.-smoothstep(.002,.014,abs(eq-.021));
        float inset=1.-smoothstep(.002,.013,groove);
        float joint=clamp(shadow*cheek+inset*max(cheek,smoothstep(.29,.35,suitP.y)),0.,1.);
        diffuseColor.rgb*=(.95+.035*finishGrain-shell*.64*joint)*(.8+.2*smoothstep(-.48,.24,suitP.y));
        relief=relief*.57-.15*shell*joint;
      `
                : `
        relief*=.14;
        float tint=1.+.022*finishGrain;
        if(suitSize.y>.9){
          vec2 f=vec2(abs(q.x)-.041,q.y-.164);
          float orbit=exp(-dot(f*vec2(1100.,3000.),f));
          float cheek=exp(-dot(f+vec2(-.011,.04),f+vec2(-.011,.04))*1400.);
          diffuseColor.rgb*=1.-smoothstep(.06,.105,q.z)*(.39*orbit+vec3(0.,.168,.124)*cheek);
        }
        diffuseColor.rgb*=tint*(.88+.12*smoothstep(-.46,.2,suitP.y));
      `
      }
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
       #include <roughnessmap_fragment>
       roughnessFactor=clamp(roughnessFactor+wear*.5+relief*.24,.125,.98);
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
       #include <normal_fragment_maps>
       vec3 U=normalize(dFdx(-vViewPosition)),V=normalize(dFdy(-vViewPosition));
       vec3 crossX=cross(V,normal),crossY=cross(normal,U);
       float det=dot(U,crossX);
       vec3 textureSlope=sign(det)*(dFdx(relief)*crossX+dFdy(relief)*crossY);
       normal=normalize(max(.3,abs(det))*normal-.57*textureSlope);
    `,
        );
    if (glass)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      float edgeFilm=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
      outgoingLight+=vec3(.08,.39,.53)*edgeFilm;
      #include <opaque_fragment>
    `,
      );
  };
  return material;
}

// Continuous jaw and cheek contours avoid intersections across the face.
// Each ring gives height, half-width, forward and rearward extent in metres.
function face() {
  const rings = [
    [0.018, 0, 0.076, 0.076],
    [0.025, 0.041, 0.108, 0.037],
    [0.04, 0.059, 0.119, 0.011],
    [0.062, 0.071, 0.118, -0.019],
    [0.085, 0.079, 0.124, -0.05],
    [0.114, 0.093, 0.125, -0.078],
    [0.139, 0.102, 0.131, -0.096],
    [0.163, 0.105, 0.127, -0.104],
    [0.185, 0.106, 0.131, -0.108],
    [0.219, 0.104, 0.125, -0.105],
    [0.255, 0.086, 0.103, -0.09],
    [0.288, 0, 0.004, 0.004],
  ];
  const vertices = [],
    index = [],
    steps = 24;
  for (const [y, r, front, back] of rings) {
    for (let i = 0; i < steps; i++) {
      const a = (2 * Math.PI * i) / steps;
      const k = vertices.length / 3,
        n = i === steps - 1 ? k - i : k + 1;
      vertices.push(r * Math.sin(a), y, (front + back + (front - back) * Math.cos(a)) * 0.5);
      if (k >= steps) index.push(k - steps, n - steps, k, k, n - steps, n);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
export function suitKit(suited) {
  // A curved shoulder and tapered cuff with a soft ridge at each seam.
  const sleeve = new T.LatheGeometry(
    [
      [0, -0.5],
      [0.396, -0.5],
      [0.449, -0.475],
      [0.425, -0.42],
      [0.456, 0.076],
      [0.499, 0.295],
      [0.482, 0.405],
      [0.5, 0.47],
      [0, 0.5],
    ].map(([r, y]) => new T.Vector2(r, y)),
    12,
  );
  const rows = {
    ball: [
      new T.SphereGeometry(0.5, 12, 9),
      suited ? surface('suit', 0.43, 0.2) : surface('skin', 0.65, 0.04),
    ],
    tube: [sleeve, surface('cloth', 0.79, 0.035)],
    box: [new RoundedBoxGeometry(1, 1, 1, 1, 0.102), surface('panel', 0.46, 0.26)],
  };
  if (suited) {
    rows.visor = [new T.SphereGeometry(0.5, 28, 17), surface('glass', 0.155, 0.79)];
    rows.led = [new T.BoxGeometry(), new T.MeshBasicMaterial({ toneMapped: false })];
  } else rows.face = [face(), rows.ball[1]];
  return { rows, users: 0 };
}
