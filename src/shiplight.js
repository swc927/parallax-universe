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

// Match the physical spot, its visible shaft and the planet-view shader.
// The level is perceptual. Aperture changes coverage independently of the
// intensity on axis. The gimbal narrows the spill as it nears the horizon.
export function beamOptics(aim, distance = 11) {
  const brightness = MathUtilsClamp(aim?.brightness ?? 0.82, 0.05, 1);
  const size = MathUtilsClamp(aim?.size ?? 0.55, 0, 1);
  const cosine = MathUtilsClamp(-(aim?.y ?? -1), 0.22, 1);
  const gain = brightness ** 2.3;
  const tilt = 0.34 + 0.66 * Math.sqrt(cosine);
  const angle = Math.min(1.16, Math.atan(0.078 + 1.61 * size ** 1.45 + 0.13 / distance) * tilt);
  return { brightness, gain, size, angle };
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
  float soft=pow(facing,1.45);
  float nearLight=pow(max(0.,1.-path),6.);
  float finish=1.-smoothstep(mix(.18,.77,air),.995,path);
  float scatter=soft*(.57+1.55*nearLight)*finish;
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
  const earth = site.b.i === 0 || site.openWater;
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
      for (let j = 0; j < 8; j++) {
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
  const spot = new T.SpotLight(0xe4f6ff, 0, 200, 0.365, 0.94, 2);
  const bounce = new T.PointLight(0xbbe4ff, 0, 5, 2);
  const reflected = new T.PointLight(0xd3ebff, 0, 8, 2);
  let last,
    surge = 0;
  const temp = new T.Vector3();
  function detach() {
    last?.g.removeFromParent();
    lamp.removeFromParent();
    spot.removeFromParent();
    spot.target.removeFromParent();
    bounce.removeFromParent();
    reflected.removeFromParent();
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
    if (local && spot.parent !== scene) scene.add(spot, spot.target, bounce, reflected);
    surge += (power - surge) * (1 - Math.exp(-dt * 8.5));
    const f = surge * (boost ? 1.22 : 1);
    fx.g.visible = !first && surge > 0.008;
    fx.g.position.copy(ship.position);
    fx.g.quaternion.copy(ship.quaternion);
    fx.g.scale.copy(ship.scale);
    fx.update(f, reduced ? 0 : time, boost);
    const flicker = reduced ? 1 : 1 + 0.038 * Math.sin(time * 9.5);
    const level = beam ? MathUtilsClamp(aim.brightness ?? 0.82, 0.05, 1) : 0;
    for (const child of ship.children) {
      if (child.isSprite) {
        const base = (child.userData.rest ??= child.material.opacity);
        child.material.opacity = base * (1 + 1.15 * f * flicker);
      }
      const state = child.material?.userData?.drive;
      if (state) state.value.set(f, reduced ? 0 : time, level * 2.6, 1);
    }
    lamp.visible = beam;
    spot.intensity = bounce.intensity = reflected.intensity = 0;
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
    const trench = local?.trench || local?.tracking;
    // In deep water extinction, not the infinitely distant floor, sets
    // optical range. Use the same cone for the spotlight and wildlife.
    const distance = trench
      ? Math.min(42, reach(local, lamp.position, axis))
      : local
        ? reach(local, lamp.position, axis)
        : 11;
    const air = local && local.b.weather !== 'Vacuum';
    const range = local ? Math.min(900, 1.46 * distance + 0.25) : 11;
    const optics = beamOptics(aim, distance);
    const width = optics.angle;
    const spread = range * Math.tan(width);
    const glow = level * (0.86 + 0.36 * level);
    flash.material.opacity = 1.54 * glow;
    flash.scale.set(2.2 + 2.5 * level, 1.25 + 1.85 * level, 1);
    halo.material.opacity = 2.24 * glow;
    for (const item of [cone, core]) {
      const values = item.material.uniforms;
      values.range.value = range;
      values.spread.value = spread * (item === cone ? 1.015 : 0.48);
      values.alpha.value =
        glow * (trench ? 0.45 : air ? 1.16 : 0.68) * (item === cone ? 0.89 : 0.78);
      values.air.value = air ? 1 : 0;
    }
    if (local) {
      spot.position.copy(lamp.position);
      spot.target.position.copy(spot.position).addScaledVector(axis, distance);
      spot.angle = width;
      spot.distance = Math.max(5, range * 1.55);
      // Compensate for inverse-square loss as the ship climbs. Limit
      // output towards the horizon to keep details on nearer slopes.
      // Suspended particles scatter the searchlight in water.
      const gain = optics.gain * (local.b.weather === 'Sea' ? 0.083 : 1);
      const slope = 0.58 + 0.42 * T.MathUtils.smoothstep(-aim.y, 0.22, 0.98);
      spot.intensity = gain * Math.min(4e7, 14 + distance * distance * 238 * slope);
      if (trench) spot.intensity = optics.gain * Math.min(435, 28 + distance * distance * 11);
      bounce.position.copy(lamp.position).addScaledVector(axis, Math.min(distance * 0.27, 0.54));
      bounce.intensity = 6 * gain;

      // Approximate the return from the pool of light on the hull, dust
      // and objects just outside the beam. No extra render pass is needed.
      const radius = Math.min(distance * Math.tan(width), 14);
      const lift = Math.min(0.36 * distance, 0.3 + radius * 0.38);
      reflected.position.copy(spot.target.position);
      reflected.position.y += lift;
      reflected.distance = 1 + radius * 2.6;
      reflected.intensity = gain * (2.8 + radius * radius * 1.75);
      if (trench) reflected.intensity *= 0.12;
      return {
        origin: spot.position,
        direction: axis,
        range: trench ? Math.min(42, spot.distance) : distance,
        angle: width,
        brightness: level,
      };
    }
  }
  function conceal() {
    if (last) last.g.visible = false;
    lamp.visible = false;
  }
  return { draw, detach, conceal };
}
const MathUtilsClamp = T.MathUtils.clamp;
