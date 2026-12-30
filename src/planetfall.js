import * as T from 'three';
import { beginDescent } from './entry.js';

const { sin, cos, max, min } = Math;
const { smoothstep, lerp, clamp } = T.MathUtils;

// The camera and pilot follow the same trajectory. Ease out of fast descent
// before the gear deploys so the last metres can be seen from either seat.
export function descentCurve(t, firstHeight, finalHeight, seconds) {
  const left = clamp(1 - t, 0, 1);
  const span = firstHeight - finalHeight;
  const altitude = finalHeight + span * (0.982 * left ** 3.78 + 0.018 * left ** 1.62);
  const rate = (span * (0.982 * 3.78 * left ** 2.78 + 0.018 * 1.62 * left ** 0.62)) / seconds;
  return { altitude, rate };
}

// Thin broken layers anchored in the local air column. Fade on crossing
// instead of drawing a near-plane edge across the windshield.
function approachClouds(site, end, direction, start) {
  if (site.b.weather === 'Vacuum') return null;
  const uniforms = { sky: { value: new T.Color() }, time: { value: 0 }, opacity: { value: 0 } };
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms,
    vertexShader: `
    varying vec3 coord;
    void main(){
      vec4 p=modelMatrix*vec4(position,1.);
      coord=vec3(p.xz,abs(cameraPosition.y-p.y));
      gl_Position=projectionMatrix*viewMatrix*p;
    }`,
    fragmentShader: `
    varying vec3 coord;
    uniform vec3 sky;
    uniform float time,opacity;
    float h(vec2 p){
      vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
      q+=dot(q,q.yzx+19.19);
      return fract((q.x+q.y)*q.z);
    }
    float wispNoise(vec2 p){
      vec2 c=floor(p),f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(h(c),h(c+vec2(1,0)),f.x),mix(h(c+vec2(0,1)),h(c+1.),f.x),f.y);
    }
    void main(){
      vec2 p=(coord.xy+vec2(time*3.6,time*.82))*.016;
      float a=0.,amp=.54;
      for(int j=0;j<5;j++){
        a+=amp*wispNoise(p);
        p=mat2(1.69,-1.21,1.21,1.69)*p;
        amp*=.51;
      }
      float fog=smoothstep(.28,.8,a)*opacity*smoothstep(.9,10.,coord.z);
      gl_FragColor=vec4(sky*(.51+a*.85),fog);
      #include <colorspace_fragment>
    }`,
  });
  const geo = new T.PlaneGeometry(1700, 1700);
  const sheets = [0.24, 0.51].map((p, i) => {
    const sheet = new T.Mesh(geo, material);
    sheet.position.copy(end).addScaledVector(direction, p * 50);
    sheet.position.y += start * p;
    sheet.rotation.x = -Math.PI / 2;
    sheet.renderOrder = i;
    site.env.add(sheet);
    return sheet;
  });
  return {
    update(t) {
      uniforms.time.value = t * 6;
      uniforms.sky.value.copy(site.env.fog.color).lerp(new T.Color(0xe1e8f8), 0.24);
      uniforms.opacity.value = (1 - smoothstep(t, 0.34, 0.55)) * (site.b.i === 4 ? 0.29 : 0.61);
      for (const s of sheets) s.visible = t < 0.55;
    },
    dispose() {
      site.env.remove(...sheets);
      geo.dispose();
      material.dispose();
    },
  };
}

export function planetfall(site, x, z, heading, fromContact, reduced, seconds) {
  const pilot = site.local;
  const arrival = beginDescent(site, x, z, heading, reduced);
  // A mapped landing uses the designated, level pad. A free approach
  // retains the original safety check for water, slopes and obstructions.
  const touchdown = !fromContact || arrival.landing;
  const ground = site.b.giant
    ? 0
    : max(site.b.i === 0 || site.openWater ? -1.15 : -Infinity, site.H(x, z));
  const end = new T.Vector3(x, ground + 0.61, z);
  site.arrivalAnchor = end;
  const back = new T.Vector3(sin(heading), 0, cos(heading));
  const right = new T.Vector3(cos(heading), 0, -sin(heading));
  const initial = reduced ? 20 : site.b.giant ? 420 : site.b.weather === 'Vacuum' ? 340 : 520;
  const height = initial + site.clearance(x, z);
  const finalHeight = touchdown ? 0 : (arrival.water ? 3.8 : 5) + site.clearance(x, z);
  pilot.anchor.copy(end);
  const exit = touchdown ? pilot.exit() : heading;
  const eye = site.eye.clone();
  const clouds = reduced ? null : approachClouds(site, end, back, initial);
  pilot.settling = touchdown;
  const flight = {
    touchdown,
    water: arrival.water,
    exit,
    altitude: height,
    rate: 0,
    phase: 'Approach',
  };
  function move(t) {
    const { altitude, rate } = descentCurve(t, height, finalHeight, seconds);
    const glide = reduced ? 0 : (1 - t) ** 4;
    pilot.anchor
      .copy(end)
      .addScaledVector(back, glide * 110)
      .addScaledVector(right, -glide * 29);
    pilot.anchor.y += altitude;
    pilot.height = pilot.altitude = flight.altitude = altitude;
    pilot.speed = flight.rate = rate;
    flight.phase =
      t < 0.17
        ? site.b.weather === 'Vacuum'
          ? 'Orbital descent'
          : 'Atmospheric entry'
        : t < 0.51
          ? 'Braking'
          : t < 0.74
            ? 'Final approach'
            : touchdown
              ? t < 0.94
                ? 'Gear down'
                : 'Touchdown'
              : 'Hover hold';
    clouds?.update(t);
  }
  move(0);
  return Object.assign(flight, {
    pose(t, ship, cam, deploy, first, seatHeight) {
      move(t);
      const high = 1 - smoothstep(t, 0.14, 0.89),
        wide = cam.aspect < 0.88 ? 1.32 : 1;
      ship.position.copy(pilot.anchor);
      ship.rotation.set(
        reduced ? 0 : -0.15 * high,
        heading,
        reduced ? 0 : sin(t * 7.8) * high * 0.105,
        'YXZ',
      );
      deploy(touchdown ? smoothstep(t, 0.61, 0.86) : 0);
      if (first) {
        cam.position.copy(ship.position);
        cam.position.y += seatHeight - 0.61;
        cam.rotation.set(
          lerp(touchdown ? 0.03 : -0.2, reduced ? -0.33 : -1.16, high),
          heading,
          0,
          'YXZ',
        );
      } else {
        const elevation = reduced ? 0.34 : lerp(0.23, 1.29, high);
        const orbit = reduced ? 0 : high * (0.79 - 0.54 * t);
        const distance = (8.1 + 3.1 * high) * wide;
        cam.position
          .copy(ship.position)
          .addScaledVector(back, cos(orbit) * cos(elevation) * distance)
          .addScaledVector(right, sin(orbit) * cos(elevation) * distance);
        cam.position.y += sin(elevation) * distance;
        // End exactly where the on-foot camera will open.
        const blend = touchdown ? smoothstep(t, 0.74, 1) : 0;
        cam.position.lerp(eye, blend);
        const cx = cam.position.x,
          cz = cam.position.z;
        const floor = site.b.giant
          ? 0
          : max(site.b.i === 0 || site.openWater ? -1.15 : -Infinity, site.H(cx, cz));
        cam.position.y = max(cam.position.y, floor + site.clearance(cx, cz) + 0.55);
        cam.lookAt(ship.position.x, ship.position.y + 0.29, ship.position.z);
      }
    },
    finish(first) {
      clouds?.dispose();
      site.arrivalAnchor = null;
      pilot.anchor.copy(end);
      pilot.anchor.y += finalHeight;
      pilot.speed = 0;
      pilot.height = finalHeight;
      pilot.altitude = touchdown ? 0 : arrival.water ? 3.8 : 5;
      pilot.hdg = heading;
      pilot.active = !touchdown;
      pilot.settling = false;
      pilot.stop();
      return {
        yaw: first || !touchdown ? heading : exit,
        pitch: touchdown ? (first ? 0.03 : -0.12) : -0.2,
      };
    },
  });
}
