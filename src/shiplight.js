import * as T from 'three';
import { flare, ships } from './craft.js';

// Coordinates are in each craft's local metres. Positive Z faces aft.
const ports = [
  [
    [-0.89, 0.025, 1.61, 0.12],
    [0.89, 0.025, 1.61, 0.12],
    [0, 0.023, 1.854, 0.155],
  ],
  [
    [0, 0.012, 1.52, 0.19],
    [-1.344, 0.049, 1.482, 0.11],
    [1.344, 0.049, 1.482, 0.11],
  ],
  [
    [-0.77, 0.02, 1.716, 0.14],
    [0.77, 0.02, 1.716, 0.14],
    [0, 0.015, 0.858, 0.14],
  ],
  [
    [-1.1345, 0.006, 1.273, 0.165],
    [1.1345, 0.006, 1.273, 0.165],
  ],
  [
    [-0.57, 0.025, 1.434, 0.225],
    [0.57, 0.025, 1.434, 0.225],
  ],
  [
    [-0.98, -0.182, 1.609, 0.132],
    [-0.98, 0.182, 1.609, 0.132],
    [0.98, -0.182, 1.609, 0.132],
    [0.98, 0.182, 1.609, 0.132],
  ],
];
const down = new T.Vector3(0, -1, 0),
  up = new T.Vector3(0, 1, 0);
const white = new T.Color(0xffffff);
function plasma(tint) {
  const material = new T.ShaderMaterial({
    uniforms: { hue: { value: tint }, clock: { value: 0 }, power: { value: 0 } },
    transparent: true,
    side: T.FrontSide,
    blending: T.AdditiveBlending,
    depthWrite: false,
    vertexShader: `varying vec3 eye,n;
 varying float v;
 void main(){
  vec4 p=modelViewMatrix*vec4(position,1.);
  v=uv.y;n=normalMatrix*normal;eye=-p.xyz;
  gl_Position=projectionMatrix*p;
 }`,
    fragmentShader: `varying vec3 eye,n;
 varying float v;
 uniform float clock,power;
 uniform vec3 hue;
 void main(){
  float face=abs(dot(normalize(eye),normalize(n)));
  float core=pow(max(0.,1.-v),2.1);
  float bands=.86+.14*sin(v*32.-clock*8.);
  vec3 col=mix(hue,vec3(.96,.99,1.),core*.86);
  gl_FragColor=vec4(col,power*pow(face,.64)*(1.-smoothstep(.02,.9,v))*bands*.95);
  #include <colorspace_fragment>
 }`,
  });
  return new T.Mesh(
    new T.CylinderGeometry(0.24, 1, 1, 32, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2),
    material,
  );
}
function thrusters(index) {
  const g = new T.Group();
  const color = new T.Color(ships[index][2]),
    hot = color.clone().lerp(white, 0.5);
  const nodes = ports[index].map(([x, y, z, r]) => {
    const size = 7 * r;
    const bloom = flare(color, size * 1.7, size);
    const lens = flare(hot, 3.2 * size, 0.22 * size);
    const heart = flare(hot, (index === 1 && x === 0 ? 6.4 : 3.4) * r, 2.95 * r);
    const jet = plasma(color);
    for (const obj of [bloom, lens, heart, jet]) {
      obj.position.set(x, y, z);
      obj.renderOrder = 4;
      g.add(obj);
    }
    const bell = [1, 4, 5].includes(index);
    return { bloom, lens, heart, jet, bell, r, size };
  });
  return {
    g,
    update(power, t, boost) {
      for (let i = 0; i < nodes.length; i++) {
        const { jet, heart, lens, bloom, r, bell, size } = nodes[i];
        const flicker = 1 + 0.043 * Math.sin(t * 15.6 + i) + 0.028 * Math.sin(t * 25.3 + i * 2);
        const f = power * flicker;
        lens.material.opacity = 0.66 * f;
        heart.material.opacity = 1.65 * f;
        bloom.material.opacity = (bell ? 0.85 : 0.62) * f;
        bloom.scale.set(size * (1.36 + power * 0.5), size * (0.95 + power * 0.32), 1);
        jet.visible = bell;
        jet.scale.set(r * 0.89, r * 0.84, r * (0.9 + f * (boost ? 11 : 6.8)));
        jet.material.uniforms.clock.value = t;
        jet.material.uniforms.power.value = f;
      }
    },
  };
}

// Soft-edged scattering shell. The optical axis and the physical spotlight
// use the same aim. Solid geometry cuts off the shell through the depth buffer.
function shaft() {
  const g = new T.CylinderGeometry(0.112, 1, 1, 80, 1, true).translate(0, -0.5, 0);
  const m = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.FrontSide,
    uniforms: {
      range: { value: 6 },
      spread: { value: 2 },
      alpha: { value: 0.4 },
      air: { value: 1 },
    },
    vertexShader: `uniform float range,spread;
 varying vec3 eye,radial;
 varying float path;
 void main(){
  vec3 p=position;path=-p.y;
  p.xz=normalize(p.xz)*(.112+path*spread);p.y*=range;
  vec4 view=modelViewMatrix*vec4(p,1.);
  eye=-view.xyz;radial=normalMatrix*vec3(normal.x,0.,normal.z);
  gl_Position=projectionMatrix*view;
 }`,
    fragmentShader: `varying vec3 eye,radial;varying float path;
 uniform float alpha,air;
 void main(){
  float facing=clamp(dot(normalize(eye),normalize(radial)),0.,1.);
  float soft=pow(facing,1.7);
  float nearLight=pow(1.-path,6.);
  float finish=1.-smoothstep(mix(.18,.77,air),.995,path);
  float scatter=soft*(.46+1.85*nearLight)*finish;
  vec3 col=mix(vec3(.44,.75,1.),vec3(.94,.99,1.),nearLight);
  gl_FragColor=vec4(col,min(.93,alpha*scatter));
  #include <colorspace_fragment>
 }`,
  });
  const o = new T.Mesh(g, m);
  o.frustumCulled = false;
  return o;
}
// The ground may rise or drop away as the beam swings out. Find its
// first terrain (or water) intersection for the range and exposure. Objects
// inside that distance are lit at their actual fragment positions by Three.
function reach(site, origin, axis) {
  const earth = site.b.i === 0;
  const ground = (r) =>
    site.b.giant
      ? 0
      : Math.max(earth ? -1.15 : -Infinity, site.H(origin.x + axis.x * r, origin.z + axis.z * r));
  const cosine = -axis.y;
  const height = Math.max(0.18, origin.y - ground(0));
  if (site.b.giant || cosine > 0.9999) return height / cosine;
  const step = MathUtilsClamp(height / (12 * cosine), 0.25, 16);
  let low = 0;
  for (let i = 1; i <= 40; i++) {
    let high = i * step;
    if (origin.y - high * cosine <= ground(high)) {
      for (let j = 0; j < 5; j++) {
        const middle = (low + high) / 2;
        if (origin.y - middle * cosine <= ground(middle)) high = middle;
        else low = middle;
      }
      return Math.max(0.18, high);
    }
    low = high;
  }
  return low;
}
export function lights() {
  const exhausts = [],
    lamp = new T.Group(),
    head = new T.Group();
  const cone = shaft(),
    core = shaft(),
    flash = flare(0xd5eeff, 2.8, 1.5, 0.98),
    halo = flare(0xffffff, 1.4, 0.78, 1.3);
  const ring = new T.Mesh(
    new T.TorusGeometry(0.182, 0.034, 12, 48).rotateX(Math.PI / 2),
    new T.MeshStandardMaterial({ metalness: 0.74, roughness: 0.28, color: 0x718493 }),
  );
  const bulb = new T.Mesh(
    new T.SphereGeometry(0.158, 32, 16).scale(1, 0.29, 1),
    new T.MeshBasicMaterial({ color: 0xf9ffff }),
  );
  head.add(ring, bulb, flash, halo);
  lamp.add(cone, core, head);
  flash.position.y = -0.102;
  halo.position.y = -0.054;
  const spot = new T.SpotLight(0xe4f6ff, 0, 200, 0.365, 0.68, 2);
  const bounce = new T.PointLight(0xbbe4ff, 0, 5, 2);
  let last,
    surge = 0;
  const temp = new T.Vector3();
  function detach() {
    last?.g.removeFromParent();
    lamp.removeFromParent();
    spot.removeFromParent();
    spot.target.removeFromParent();
    bounce.removeFromParent();
  }
  function draw({
    scene,
    ship,
    index,
    dt,
    time,
    power,
    beam,
    aim = down,
    local,
    first,
    boost,
    reduced,
  }) {
    const fx = (exhausts[index] ??= thrusters(index));
    if (last !== fx) {
      last?.g.removeFromParent();
      last = fx;
      surge = 0;
    }
    if (fx.g.parent !== scene) scene.add(fx.g, lamp);
    if (local && spot.parent !== scene) scene.add(spot, spot.target, bounce);
    surge += (power - surge) * (1 - Math.exp(-dt * 8.5));
    const f = surge * (boost ? 1.22 : 1);
    fx.g.visible = !first && surge > 0.008;
    fx.g.position.copy(ship.position);
    fx.g.quaternion.copy(ship.quaternion);
    fx.g.scale.copy(ship.scale);
    fx.update(f, reduced ? 0 : time, boost);
    const flicker = reduced ? 1 : 1 + 0.038 * Math.sin(time * 9.5);
    for (const child of ship.children) {
      if (child.isSprite) {
        const base = (child.userData.rest ??= child.material.opacity);
        child.material.opacity = base * (1 + 1.15 * f * flicker);
      }
      const state = child.material?.userData?.drive;
      if (state) state.value.set(f, reduced ? 0 : time, beam ? 1 : 0, 1);
    }
    lamp.visible = beam;
    spot.intensity = bounce.intensity = 0;
    if (!lamp.visible) return;
    const scale = ship.scale.x;
    lamp.position
      .set(0, [-0.348, -0.262, -0.29, -0.31, -0.307, -0.297][index], 0)
      .multiplyScalar(scale)
      .applyQuaternion(ship.quaternion)
      .add(ship.position);
    lamp.scale.copy(ship.scale);
    head.visible = !first;
    // The gimbal is stabilised against banks on a world. In free space
    // the complete attitude of the craft defines its local down and nose.
    const axis = temp.copy(aim);
    if (local) axis.applyAxisAngle(up, ship.rotation.y);
    else axis.applyQuaternion(ship.quaternion);
    lamp.quaternion.setFromUnitVectors(down, axis);
    const distance = local ? reach(local, lamp.position, axis) : 11;
    const air = local && local.b.weather !== 'Vacuum';
    const range = local ? Math.min(900, 1.46 * distance + 0.25) : 11;
    // Focus progressively tighter near the horizon to stop the far edge
    // from spilling into the sky or overexposing nearby terrain.
    const cosine = -aim.y;
    const width = local
      ? Math.min(0.36 + 1.2 / distance, 0.095 + 0.51 * cosine * cosine + 0.71 * cosine ** 18)
      : 0.27;
    const spread = range * Math.tan(width);
    for (const item of [cone, core]) {
      const values = item.material.uniforms;
      values.range.value = range;
      values.spread.value = spread * (item === cone ? 1.08 : 0.54);
      values.alpha.value = (air ? 0.77 : 0.36) * (item === cone ? 0.85 : 0.62);
      values.air.value = air ? 1 : 0;
    }
    if (local) {
      spot.position.copy(lamp.position);
      spot.target.position.copy(spot.position).addScaledVector(axis, distance);
      spot.angle = width;
      spot.distance = Math.max(5, range * 1.55);
      // Roll off the hotspot as the near edge crosses foreground objects.
      const output = 7.5 + 10.5 * T.MathUtils.smoothstep(cosine, 0.55, 1);
      spot.intensity = Math.min(1600000, 18 + (distance * distance * output) / Math.sqrt(cosine));
      bounce.position.copy(lamp.position).addScaledVector(axis, Math.min(distance * 0.27, 0.54));
      bounce.intensity = distance < 1 ? 2.9 : 1.9;
    }
  }
  function conceal() {
    if (last) last.g.visible = false;
    lamp.visible = false;
  }
  return { draw, detach, conceal };
}
const MathUtilsClamp = T.MathUtils.clamp;
