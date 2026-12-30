import * as T from 'three';
import { passenger } from './passenger.js';

const { abs, atan2, cos, hypot, max, min, PI, sin } = Math;
const { clamp, damp, smoothstep } = T.MathUtils;
const turn = (a) => atan2(sin(a), cos(a));
const ground = (site, x, z) => (site.b.giant ? 0 : site.H(x, z));
const ring = Array.from({ length: 8 }, (_, i) => [sin((i * PI) / 4), cos((i * PI) / 4)]);
const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// A sample circle keeps the release footprint on a single walkable patch. Use
// the repeating station coordinates, since a giant has no surface between decks.
function foothold(site, x, z, r) {
  if (site.b.giant)
    return hypot(x - 480 * Math.round(x / 480), z - 480 * Math.round(z / 480)) < 26.1 - r;
  const h = site.H(x, z);
  if (!Number.isFinite(h) || site.isWater(x, z) || site.clearance(x, z) > 0.29) return false;
  for (const [a, b] of ring) {
    const u = x + a * r,
      v = z + b * r;
    if (site.isWater(u, v) || site.clearance(u, v) > 0.42 || abs(site.H(u, v) - h) > 0.3 + 0.33 * r)
      return false;
  }
  return true;
}

// Horizontal clearance around the feet. A tail can extend beyond this circle.
function walkingRadius(label) {
  return label === 'Yutyrannus'
    ? 1.65
    : label === 'Lake bird' || label === 'Confuciusornis'
      ? 0.48
      : 0.88;
}
function occupied(site, x, z, r, ignore) {
  // If another mobile object enters this footprint, allow steps away from it.
  const blocked = (p, d) => {
    const gap = hypot(p.x - x, p.z - z);
    return gap < d && (!ignore || gap <= hypot(p.x - ignore.position.x, p.z - ignore.position.z));
  };
  if (
    ignore &&
    site.local.anchor.y < ignore.position.y + 4.3 &&
    blocked(site.local.anchor, r + 2.1)
  )
    return true;
  if (site.wildlife?.visible && site.b.id !== 'earth') {
    for (const o of site.wildlife.children) {
      if (!o.visible || o.userData.captured || !o.userData.collectible) continue;
      const d = r + min(1.15, o.userData.collectible.radius * 0.54);
      if (blocked(o.position, d)) return true;
    }
  }
  for (const o of site.env.children) {
    if (o === ignore || !o.visible || o.userData.captured) continue;
    const slot = o.userData.releaseCentre;
    if (!slot) continue;
    const d = r + slot.radius;
    if (blocked(o.position, d) || (!ignore && hypot(x - slot.x, z - slot.z) < d + 0.9)) return true;
  }
  return false;
}

export function releaseSite(site, record) {
  const local = site.local;
  if (!local || local.settling) return { error: 'Wait for touchdown to release' };
  if (local.active && (local.height ?? local.altitude) > 35)
    return { error: 'Descend below 35 m to release' };
  const { x, z } = local.anchor;
  const r = walkingRadius(record.label);
  // Search in view first, then to the sides. Avoid transporting through walls.
  const origin = local.anchor.clone();
  origin.y += 0.3;
  const ray = new T.Vector3();
  let fallback = null;
  for (const offset of [0, 0.31, -0.31, 0.64, -0.64, 0.94, -0.94, 1.25, -1.25]) {
    const yaw = local.hdg + offset;
    for (const distance of [10.6, 8.7, 12.8, 7.2, 15.4]) {
      const u = x - sin(yaw) * distance,
        v = z - cos(yaw) * distance;
      if (!foothold(site, u, v, r) || occupied(site, u, v, r)) continue;
      const y = ground(site, u, v);
      ray.set(u, y + 0.9, v).sub(origin);
      const length = ray.length();
      if (site.buildingHit?.(origin, ray.normalize(), length)) continue;
      const result = { point: new T.Vector3(u, y, v) };
      // A clear spot can still be surrounded by boulders or dense vegetation.
      // Prefer one with space for the first steps and an unobstructed view.
      let room = 0;
      for (const [a, b] of ring) {
        const sx = u + a * 1.35,
          sz = v + b * 1.35;
        if (foothold(site, sx, sz, r) && !occupied(site, sx, sz, r)) room++;
      }
      if (room < 2) continue;
      let blocked = false;
      if (!site.b.giant) {
        for (let j = 2; j < 9; j++) {
          const sx = x + ((u - x) * j) / 10,
            sz = z + ((v - z) * j) / 10;
          if (site.clearance(sx, sz) > 2) {
            blocked = true;
            break;
          }
        }
      }
      if (!blocked && room >= 4) return result;
      if (!fallback || room > fallback.room) fallback = { ...result, room };
    }
  }
  if (fallback) return { point: fallback.point };
  return {
    error: site.b.giant
      ? 'Move towards the centre of a platform'
      : 'Face open, level ground to release',
  };
}

// Artistic responses, not survival predictions. The field supplies the native
// atmosphere. External gravity, cloud-deck motion and wind still affect gait.
const conditions = {
  earth: { pace: 1, urge: 0.1, action: 'Sampling the air' },
  moon: { pace: 0.75, urge: 0.15, action: 'Bounding in low gravity', hop: 0.68 },
  mercury: { pace: 0.83, urge: 0.4, action: 'Turning from the glare', hop: 0.25 },
  venus: { pace: 0.52, urge: 0.5, action: 'Slowing in the hot haze', turn: 0.75 },
  mars: { pace: 0.86, urge: 0.25, action: 'Testing the red dust', hop: 0.28 },
  jupiter: { pace: 0.46, urge: 0.57, action: 'Bracing against gravity' },
  saturn: { pace: 0.94, urge: 0.35, action: 'Leaning into the jet stream', wind: 0.54 },
  uranus: { pace: 0.75, urge: 0.44, action: 'Shivering in the haze', cold: 0.8 },
  neptune: { pace: 0.67, urge: 0.62, action: 'Buffeted by high winds', wind: 0.92 },
  proximab: { pace: 0.9, urge: 0.45, action: 'Scanning the red horizon', turn: 0.96 },
  trappiste: { pace: 0.63, urge: 0.46, action: 'Testing the ice', cold: 1 },
};

function response(site, native, airborne, day) {
  const id = site.b.id;
  const c = conditions[id] || conditions.earth;
  if (native)
    return {
      pace: 1,
      urge: 0.06,
      action: airborne ? 'Gliding in familiar air' : 'Exploring home ground',
    };
  if (id === 'earth' && site.weather)
    return site.snow
      ? { pace: 0.74, urge: 0.42, action: 'Shaking off snow', cold: 0.88 }
      : { pace: 0.86, urge: 0.34, action: 'Sheltering from rain', wind: 0.28 };
  if (id === 'mercury' && day < 0.25) return { ...c, action: 'Shivering in darkness', cold: 1 };
  if (id === 'mars' && site.weather)
    return { ...c, action: 'Turning from blowing dust', wind: 0.5 };
  if (id === 'jupiter' && site.weather) return { ...c, action: 'Startled by thunder', turn: 0.48 };
  if (id === 'earth' && day < 0.28) return { ...c, action: 'Listening in the dark', turn: 0.6 };
  if (airborne && c.hop) return { ...c, action: 'Testing low gravity' };
  return c;
}

function removeMesh(mesh) {
  if (!mesh) return;
  mesh.removeFromParent();
  mesh.geometry.dispose();
  mesh.material.dispose();
}

// A field with a thin grazing rim. It is independent of the rig to keep the
// tractor's lifted proxy free of transient atmosphere and transport effects.
function lifeSupport(site, animal) {
  const material = new T.ShaderMaterial({
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
    uniforms: { clock: { value: 0 }, strength: { value: 0 } },
    vertexShader: `
      varying vec3 vNormalView, vPosition;
      varying float level;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        vNormalView=normalMatrix*normal;
        vPosition=-p.xyz;
        level=position.y;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      varying vec3 vNormalView,vPosition;
      varying float level;
      uniform float clock,strength;
      void main(){
        float f=1.-max(0.,dot(normalize(vNormalView),normalize(vPosition)));
        float fringe=pow(f,3.3);
        float pulse=.5+.5*cos(5.*level-1.8*clock);
        vec3 hue=mix(vec3(.12,.73,.94),vec3(.6,1.,.81),pulse);
        float alpha=.008+(.37+.2*pulse)*fringe+.025*pow(pulse,24.);
        gl_FragColor=vec4(hue,alpha*strength);
      }`,
  });
  const shell = new T.Mesh(new T.SphereGeometry(1, 44, 30), material);
  const { height, radius, airborne } = animal;
  const h = height * 0.61 + 0.18;
  shell.name = 'Portable atmosphere';
  shell.scale.set(max(radius * (airborne ? 1.18 : 0.77), h * 0.82), h, radius * 1.12 + 0.22);
  shell.renderOrder = 3;
  site.env.add(shell);
  return shell;
}

// The flare follows a curved ribbon from the actual ship to the landing site.
function transit(site, point, radius) {
  const geo = new T.CylinderGeometry(1, 1, 1, 44, 28, true);
  const material = new T.ShaderMaterial({
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms: {
      source: { value: new T.Vector3() },
      target: { value: point },
      radius: { value: radius },
      progress: { value: 0 },
    },
    vertexShader: `
      uniform vec3 source,target;
      uniform float radius;
      varying vec2 q;
      void main(){
        float k=1.-uv.y;
        vec3 axis=normalize(target-source);
        vec3 side=normalize(cross(axis,vec3(0.,1.,.0001)));
        vec3 crossAxis=normalize(cross(side,axis));
        vec3 p=mix(source,target,k);
        p.y+=1.15*sin(3.14159265*k);
        vec3 ring=side*position.x+crossAxis*position.z;
        p+=ring*mix(.06,radius,k);
        q=vec2(uv.x,k);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec2 q;
      uniform float progress;
      void main(){
        float beat=pow(.5+.5*cos(27.*q.y-39.*progress),17.);
        float rays=pow(.5+.5*cos(6.2831853*(13.*q.x+q.y-progress)),16.);
        float flash=smoothstep(0.,.11,progress)*(1.-smoothstep(.61,1.,progress));
        float alpha=(.036+.16*beat+.16*rays+.15*beat*rays)*flash;
        gl_FragColor=vec4(.35+.55*beat,.96,1.,alpha);
      }`,
  });
  const beam = new T.Mesh(geo, material);
  beam.name = 'Return transport';
  beam.frustumCulled = false;
  beam.renderOrder = 4;
  site.env.add(beam);
  return beam;
}

export function reintroduction(site, record, position, animateArrival = true) {
  const animal = passenger(record.label, record.seed);
  const { root, height, airborne, radius } = animal;
  const area = walkingRadius(record.label);
  const centre = position.clone(),
    p = root.position;
  const native = record.origin === site.b.id;
  const shell = native ? null : lifeSupport(site, animal);
  const hover = airborne ? (animal.hoverHeight ?? height * 0.58 + 1.25) : 0;
  const source = site.local.anchor.clone();
  source.y -= 0.18;
  const target = centre.clone();
  target.y += airborne ? hover : height * 0.48;
  const time = reduced ? 0.65 : 2.55;
  const baseScale = root.scale.clone();
  const seed = ((Number(record.seed) || 1) % 997) * 0.017;
  const initial = atan2(source.x - centre.x, source.z - centre.z) + 0.95;
  let transport = animateArrival ? transit(site, target, clamp(radius * 0.9, 0.65, 2.7)) : null;
  let age = animateArrival ? -time : 3;
  let yaw = initial,
    pace = 0,
    panic = 0,
    away = 0,
    step = seed,
    hop = 0,
    alert = 0.65;
  let reaction = animateArrival ? 'Transporting' : response(site, native, airborne, 1).action;
  let disposed = false;
  root.userData.releaseCentre = { x: centre.x, z: centre.z, radius: area };
  root.userData.inTransit = animateArrival;
  site.env.add(root);
  p.copy(centre);
  p.y += hover;
  const motion = { speed: 0, alert, effort: 0, day: 1 };
  const floor = (x, z) => ground(site, x, z);
  const calmPeriod = 1.55;
  function stride(dt, day) {
    age += dt;
    const c = response(site, native, airborne, day);
    const craft = site.craft?.position ?? site.local.anchor;
    const shot = site.scare?.age < 0.85 && p.distanceTo(site.scare.point) < 24;
    const low = site.local.active && p.distanceTo(craft) < 7.6 && age > 1.8;
    if (shot || low) {
      const threat = shot ? site.scare.point : craft;
      away = atan2(p.x - threat.x, p.z - threat.z);
      panic = shot ? 2.6 : 1.25;
    } else panic = max(0, panic - dt);
    const alarm = smoothstep(panic, 0, 0.68);
    const activity = age < calmPeriod ? 0 : smoothstep(age, calmPeriod, calmPeriod + 0.92);
    const wind = (c.wind || 0) * (0.62 + 0.38 * sin(age * 2.55 + seed));
    const cold = (c.cold || 0) * smoothstep(sin(age * 2.4 + seed), 0.34, 0.86);
    const stop =
      (airborne ? 0 : smoothstep(cos(age * 0.97 + seed), 0.73, 0.93)) * smoothstep(age, 5, 6);
    const watch = max(stop, 1 - activity);
    const dx = centre.x - p.x,
      dz = centre.z - p.z;
    const distance = hypot(dx, dz);
    const orbit = atan2(dx, dz);
    const heading = distance < 0.12 ? initial : orbit;
    const loop = heading + PI * 0.5 + clamp((4.55 - distance) * 0.32, -1.12, 1.2);
    const scan = initial + 0.49 * sin(age * 3.45) + 0.24 * sin(age * 1.4);
    const bend = (c.turn || 0) * sin(age * 1.5);
    let desired = age < calmPeriod ? scan : loop + 0.17 * sin(age * 1.2) + bend + wind * 0.55;
    if (age < 2.7 && age >= calmPeriod) desired = initial + 0.13 * sin(age * 3);
    if (stop > 0.5) desired = yaw + sin(age * 3) * 0.47;
    if (panic > 0 && distance < 8.5) desired = away;
    if (distance > 9) desired = heading;
    const f = airborne ? 2.28 : clamp(radius * 0.46 + 0.52, 0.68, 1.9);
    let speed = f * c.pace * (0.9 + 0.15 * sin(age * 2 + seed)) * (1 - watch);
    if (panic > 0) speed = max(speed, f * 2.22 * alarm);
    // Sweep the body ahead of the feet and try both sides of an obstruction.
    const clear = (a, d) => {
      const x = p.x + d * sin(a),
        z = p.z + d * cos(a);
      return foothold(site, x, z, area) && !occupied(site, x, z, area, root);
    };
    const probe = 0.56 + speed * 0.29;
    if (speed > 0.02 && !clear(desired, probe)) {
      const alternate = [0.63, -0.63, 1.24, -1.24, 1.97, -1.97, PI].find((a) =>
        clear(desired + a, probe),
      );
      if (alternate === undefined) speed = 0;
      else desired += alternate;
    }
    const delta = turn(desired - yaw);
    const limit = dt * (airborne ? 3.2 : panic ? 4.4 : 2.35);
    yaw += clamp(delta, -limit, limit);
    pace = damp(pace, speed * max(0, cos(delta)), 5.6, dt);
    const move = dt * pace;
    if (move > 0 && clear(yaw, move)) {
      p.x += sin(yaw) * move;
      p.z += cos(yaw) * move;
    } else if (move > 0) pace = 0;
    step += dt * (0.88 + pace * 0.57);
    const jump = abs(sin(step * 2.2));
    hop = airborne ? 0 : (c.hop || 0) * jump * (2 - jump) * smoothstep(pace, 0.24, 0.75);
    const lift = airborne
      ? 0.28 * sin(step * 1.7) + 0.38 * wind * sin(step * 3) + alarm * 0.78
      : hop;
    p.y = ground(site, p.x, p.z) + hover + lift;
    alert = damp(alert, max(c.urge, watch * 0.84, alarm), 4, dt);
    root.rotation.set(
      0.035 * wind + 0.05 * alarm,
      yaw + cold * 0.033 * sin(age * 39),
      -(airborne ? 0.16 : 0.07) * wind -
        0.022 * cold * sin(age * 42) -
        (airborne ? 0.18 * clamp(delta, -1, 1) : 0),
      'YXZ',
    );
    reaction =
      panic > 0
        ? 'Fleeing a disturbance'
        : age < calmPeriod && !native
          ? 'Surveying the terrain'
          : c.action;
  }
  function update(dt, t, day = 1) {
    if (disposed) return;
    if (root.userData.captured) root.visible = false;
    if (root.userData.capturing || !root.visible) {
      if (shell) shell.visible = false;
      if (transport) transport.visible = false;
      return;
    }
    let left = clamp(dt, 0, 0.5);
    if (transport) {
      const used = min(left, -age);
      left -= used;
      age += used;
      const a = 1 + age / time;
      source.copy(site.local.anchor);
      source.y -= 0.18;
      const f = smoothstep(a, 0.03, 0.97);
      const s = max(0.002, smoothstep(a, 0.18, 0.87));
      root.scale.copy(baseScale).multiplyScalar(s);
      const u = transport.material.uniforms;
      u.source.value.copy(source);
      u.progress.value = a;
      p.lerpVectors(source, target, f);
      p.y += 1.15 * sin(f * PI) - (airborne ? 0 : height * 0.48 * s);
      root.rotation.y = initial - 0.86 * (1 - f);
      if (age >= -1e-7) {
        age = 0;
        removeMesh(transport);
        transport = null;
        root.userData.inTransit = false;
        root.scale.copy(baseScale);
        p.copy(centre);
        p.y += hover;
      }
    }
    if (!transport) {
      do {
        const h = min(left, 1 / 24);
        stride(h, day);
        left -= h;
      } while (left > 1e-7);
    }
    motion.speed = pace;
    motion.alert = alert;
    motion.effort = clamp(pace * 0.42, 0, 1);
    motion.day = day;
    motion.H = airborne || transport || hop > 0.002 ? undefined : floor;
    animal.animate(dt, t, motion);
    if (shell) {
      shell.visible = true;
      shell.position.copy(p);
      shell.position.y += airborne ? 0 : height * 0.47;
      shell.rotation.y = root.rotation.y;
      const u = shell.material.uniforms;
      u.clock.value = t;
      u.strength.value = (transport ? smoothstep(age, -0.66, 0) : 1) * (0.72 + 0.28 * alert);
    }
  }
  update(0, 0, 1);
  return {
    root,
    update,
    get arrived() {
      return !transport;
    },
    get reaction() {
      return reaction;
    },
    protected: !native,
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      removeMesh(shell);
      removeMesh(transport);
      animal.dispose();
    },
  };
}
