import { Group, Vector3, MathUtils } from 'three';
import { deepRig } from './deep-rigs.js';

const { abs, atan2, cos, hypot, max, min, sin, PI } = Math;
const { clamp, damp, lerp, smoothstep } = MathUtils;
const still = new Vector3(),
  north = new Vector3(0, 0, -1);
const wrap = (a) => atan2(sin(a), cos(a));

// Encounter bands and display lengths are adjusted for the flight simulator.
// Especially in the trench, distinguish the imagined drifter from real animals.
const profiles = {
  lanternfish: [
    'Lanternfish',
    1.24,
    0.57,
    3.48,
    'Swimming in formation',
    'Scattering from the light',
  ],
  jelly: ['Atolla jelly', 2.93, 0.22, 0.92, 'Pulsing in the current', 'Flashing alarm rings'],
  angler: ['Black seadevil', 2.13, 0.32, 1.57, 'Waving its lure', 'Turning from the glare'],
  squid: [
    'Vampire squid',
    2.3,
    0.44,
    2.85,
    'Drifting under its fins',
    'Jetting away from the beam',
  ],
  cucumber: ['Sea cucumber', 1.85, 0.27, 1.23, 'Swimming slowly', 'Rolling away from the light'],
  amphipod: ['Amphipod', 1.08, 0.51, 2.59, 'Searching for food', 'Darting out of the light'],
  drifter: [
    'Glow drifter',
    3.22,
    0.29,
    1.29,
    'Imagined life · Drifting',
    'Imagined life · Light display',
  ],
};
// First three individuals of each new layer pass above the nose, across
// the light cone and along the edge of the viewport. All then swim freely.
const stations = [
  [1.35, -1.1, 7.6],
  [-0.92, -5.86, 3.19],
  [0.78, -5.05, 9.13],
  [-5.48, 1.8, 9.4],
  [5.66, -1.75, 11.8],
  [-3.56, -2.1, 5.3],
  [1.63, -11.54, 8.96],
  [-7.6, -9.63, 11.4],
  [3.4, 4.5, 14.2],
  [-0.82, 2.2, 16],
  [-3.4, -16.3, 3.6],
  [7.32, -6.4, 5.17],
];

function population(depth) {
  return {
    lanternfish: depth < 1200 ? 4 : 0,
    angler: depth >= 420 && depth < 1930 ? 2 : 0,
    jelly: depth >= 500 && depth < 5000 ? 3 : 0,
    squid: depth >= 600 && depth < 960 ? 2 : 0,
    cucumber: depth >= 1800 && depth < 6300 ? 3 : 0,
    drifter: depth >= 5000 ? 4 : 0,
    amphipod: depth < 420 || depth >= 1300 ? 4 : depth >= 1200 ? 2 : 0,
  };
}

// Sample the actual beam in world coordinates, including its falloff and
// any ridges between the lens and the animal. No light passes behind the lamp.
export function incidentLight(position, beam, floor) {
  if (!beam || !(beam.brightness > 0 && beam.range > 0 && beam.angle > 0)) return 0;
  const { origin: o, direction: v, range, angle, brightness } = beam;
  const x = position.x - o.x,
    y = position.y - o.y,
    z = position.z - o.z;
  const distance = hypot(x, y, z);
  const along = x * v.x + y * v.y + z * v.z;
  if (along <= 0 || distance >= range) return 0;
  const edge = smoothstep(along / distance, cos(angle), cos(0.69 * angle));
  if (edge <= 0) return 0;
  const samples = Math.ceil(hypot(x, z) * 1.5);
  for (let i = 1; i < samples; i++) {
    const u = i / samples;
    if (o.y + y * u <= floor(o.x + x * u, o.z + z * u)) return 0;
  }
  return edge * clamp(brightness, 0, 1) * (1 - smoothstep(distance / range, 0.08, 1));
}

export function deepLife(scene, floor) {
  const group = new Group();
  group.name = 'Deep ocean encounters';
  scene.add(group);
  const rigs = new Map(),
    animals = [];
  const desired = new Vector3(),
    steering = new Vector3(),
    delta = new Vector3();
  const prior = new Vector3(),
    current = new Vector3();
  let started = false;

  function create(kind, i) {
    const [name, size, cruise, sprint, calm, response] = profiles[kind];
    const index = Object.keys(profiles).indexOf(kind) * 4 + i;
    const rig = deepRig(kind, 4147 + 281 * index);
    const root = rig.root;
    const phase = index * 2.39996 + 0.5;
    const benthic = kind === 'amphipod' && i >= 4;
    const length = (benthic ? 0.69 : size) * (1 + 0.136 * cos(phase));
    root.scale.setScalar(length);
    group.add(root);
    const upright = kind === 'jelly' || kind === 'drifter';
    return {
      kind,
      name,
      seed: 4147 + 281 * index,
      rig,
      root,
      benthic,
      position: root.position,
      phase,
      hand: index % 2 ? -1 : 1,
      length,
      cruise,
      sprint,
      calm,
      response,
      upright,
      radius: length * (upright ? 0.54 : kind === 'angler' ? 0.51 : 0.39) + 0.13,
      home: new Vector3(),
      generation: 0,
      avoid: new Vector3(),
    };
  }
  function populate(depth, clearance) {
    const counts = population(depth);
    // A pair of smaller amphipods forage on the sediment. Keep them
    // within reach of a grazing beam while the pilot is on the bottom.
    if (depth > 6000 && clearance < 22) counts.amphipod = 6;
    // Keep the same objects through an encounter, including a change of
    // depth within the species' range. Cache retired rigs for the ascent.
    for (let i = animals.length - 1; i >= 0; i--) {
      const a = animals[i];
      if (a.number >= counts[a.kind]) {
        a.root.visible = false;
        animals.splice(i, 1);
      }
    }
    for (let i = 0; i < 6; i++)
      for (const kind in counts) {
        if (counts[kind] <= i) continue;
        const id = kind + i;
        let a = rigs.get(id);
        if (!a) {
          a = create(kind, i);
          a.number = i;
          rigs.set(id, a);
        }
        if (!animals.includes(a)) {
          animals.push(a);
          a.root.visible = true;
          a.fresh = true;
        }
      }
  }

  function clear(a, ship) {
    const { position: p, radius: r } = a;
    const s = a.length * 0.4,
      x = sin(a.yaw) * s,
      z = cos(a.yaw) * s;
    const bottom = max(floor(p.x, p.z), floor(p.x + x, p.z + z), floor(p.x - x, p.z - z));
    p.y = clamp(p.y, bottom + r, a.benthic ? bottom + r + 0.18 : -r - 0.3);
    const gap = 2.44 + a.length * 0.52;
    const d = p.distanceTo(ship);
    if (d < gap) {
      // A rapid vertical pass can pin an animal between the hull and silt.
      // Slip to one side without sending it through either surface.
      delta.subVectors(p, ship);
      delta.y = 0;
      if (delta.lengthSq() < 0.01) delta.set(a.hand, 0, 0);
      delta.normalize().multiplyScalar(Math.sqrt(max(0, gap * gap - (p.y - ship.y) ** 2)));
      p.x = ship.x + delta.x;
      p.z = ship.z + delta.z;
      p.y = max(p.y, floor(p.x, p.z) + r);
    }
  }

  function place(a, index, ship, forward, velocity, initial) {
    const { position: p, phase, hand } = a;
    let [side, dy, ahead] = stations[index % stations.length];
    const angle = atan2(forward.x, forward.z);
    let heading = angle;
    const horizontal = hypot(velocity.x, velocity.z);
    if (initial && a.benthic) {
      side = hand * 1.05;
      ahead = a.number === 4 ? 3.65 : 5.3;
    }
    if (!initial) {
      const n = phase + ++a.generation * 2.87;
      if (abs(velocity.y) > horizontal) {
        // Recycle only outside the local volume. Preserve overshoot to
        // avoid matching the pilot's motion on very fast vertical passes.
        dy = p.y - ship.y;
        dy -= Math.floor((dy + 24) / 48) * 48;
        side += 1.84 * sin(n);
        ahead += 1.91 * cos(n);
      } else {
        heading = atan2(velocity.x, velocity.z);
        ahead = 26 + cos(n) * 4;
        dy += 2.3 * sin(n);
        side += 3.22 * sin(n * 1.37);
      }
    }
    p.set(
      ship.x + sin(heading) * ahead - cos(heading) * side,
      ship.y + dy,
      ship.z + cos(heading) * ahead + sin(heading) * side,
    );
    a.yaw = wrap(heading + hand * (PI * 0.58 + 0.31 * sin(phase)));
    a.pitch = a.turn = a.alert = a.exposure = a.charge = 0;
    a.reaction = a.calm;
    a.speed = a.cruise;
    clear(a, ship);
    a.home.copy(p);
    a.fresh = false;
  }

  function move(a, dt, t, ship, beam) {
    const { position: p, home, phase, hand, kind, upright } = a;
    a.exposure = incidentLight(p, beam, floor);
    // Integrate a brief light dose. A dim grazing flash and a sustained
    // spotlight produce different turn rates and afterglow durations.
    a.charge = damp(a.charge, a.exposure, 10, dt);
    const stimulus = smoothstep(a.charge, 0.055, 0.58);
    a.alert = damp(a.alert, stimulus, stimulus > a.alert ? 5.7 : 1.17, dt);
    a.reaction = a.alert > 0.3 ? a.response : a.calm;
    const urgency = smoothstep(a.alert, 0.05, 0.78);
    const drift = t * (upright ? 0.32 : 0.48) + phase;
    const radius = a.benthic ? 0.64 : upright ? 1.24 : kind === 'lanternfish' ? 3.73 : 2.53;
    const x = p.x - home.x,
      z = p.z - home.z;
    // A curved path around a small feeding territory with active vertical
    // strokes. Keep jelly bells upright instead of pitching like fish.
    const dist = max(0.01, hypot(x, z));
    const bias = clamp((dist - radius) * 0.85, -1, 1.7);
    desired.set(hand * z - bias * x, 0.01, -hand * x - bias * z);
    if (dist < 0.15) desired.set(sin(a.yaw), 0, cos(a.yaw));
    desired.normalize();
    const level = a.benthic ? p.y : home.y + (upright ? 1.15 : 0.61) * sin(drift);
    desired.y = clamp((level - p.y) * 0.73, -0.79, 0.79);
    let speed = (a.benthic ? 0.2 : a.cruise) * (1 + 0.18 * sin(drift * 3.4));
    if (a.encounter) {
      const { goal, speed: pace, message } = a.encounter;
      desired.subVectors(goal, p).normalize();
      speed = min(a.sprint, pace);
      if (urgency < 0.3) a.reaction = message;
    }
    if (urgency > 0) {
      steering.subVectors(p, beam?.origin || ship).normalize();
      // Clear the optical axis sideways, even directly underneath the lens.
      const lateral = kind === 'lanternfish' ? 1.5 : 0.78;
      const dx = steering.x,
        dz = steering.z;
      if (kind === 'drifter') steering.multiplyScalar(-0.73);
      steering.x += hand * (lateral * dz + 0.35);
      steering.z -= hand * lateral * dx;
      steering.y =
        kind === 'jelly'
          ? 0.9
          : kind === 'cucumber'
            ? 0.5
            : kind === 'squid'
              ? -0.64
              : kind === 'drifter'
                ? 0.37
                : -0.22;
      desired.lerp(steering.normalize(), urgency);
      speed = lerp(speed, a.sprint, urgency);
    }
    delta.subVectors(p, ship);
    const near = 1 - smoothstep(delta.length(), 2 + a.radius, 4.7 + a.radius);
    desired.addScaledVector(delta.normalize(), near * 2.7).add(a.avoid);
    speed = max(speed, a.sprint * 0.68 * near);
    const gap = atan2(desired.x, desired.z) - a.yaw;
    const rate = upright ? 1.35 : 2.7;
    const rotation = clamp(3.1 * wrap(gap), -rate, rate);
    a.turn = damp(a.turn, rotation / rate, 6, dt);
    a.yaw = wrap(a.yaw + rotation * dt);
    a.pitch = damp(a.pitch, clamp(desired.y, -0.76, 0.76), 3, dt);
    a.speed = damp(a.speed, speed, 4, dt);
    const step = dt * a.speed;
    p.x += step * sin(a.yaw) * cos(a.pitch);
    p.z += step * cos(a.yaw) * cos(a.pitch);
    p.y += step * sin(a.pitch);
    clear(a, ship);
    const roll = (kind === 'cucumber' ? 0.81 : 0.3) * a.turn;
    a.root.rotation.set(upright ? 0.12 * sin(drift) : -a.pitch, a.yaw, roll, 'YXZ');
  }

  function update(dt, t, ship, velocity = still, forward = north, beam = null) {
    populate(-ship.y, ship.y - floor(ship.x, ship.z));
    const initial = !started || ship.distanceToSquared(prior) > 110 ** 2;
    if (initial) {
      prior.copy(ship);
      started = true;
    }
    // Express the rapid depth transfer on a compressed vertical scale.
    // Preserve 22 m/s of passing motion, as well as every animal's own
    // strokes. The pilot, depth meter, terrain and all approach velocities
    // stay in real metres. Foraging amphipods remain tied to sediment.
    if (!initial && dt > 0 && abs(velocity.y) > 22) {
      const dy = ship.y - prior.y;
      const excess = dy - clamp(dy, -22 * dt, 22 * dt);
      prior.y += excess;
      for (const a of animals)
        if (!a.fresh && !a.benthic) {
          a.position.y += excess;
          a.home.y += excess;
        }
    }
    for (let i = 0; i < animals.length; i++) {
      const a = animals[i];
      if (initial || a.fresh) place(a, i, ship, forward, velocity, true);
      else if (
        abs(a.position.y - ship.y) > 24 ||
        hypot(a.position.x - ship.x, a.position.z - ship.z) > 39
      )
        place(a, i, ship, forward, velocity, false);
    }
    const steps = max(1, Math.ceil(dt * 25));
    for (let s = 0; s < steps; s++) {
      current.lerpVectors(prior, ship, (s + 1) / steps);
      for (const a of animals) a.avoid.setScalar(0);
      for (let i = 1; i < animals.length; i++)
        for (let j = 0; j < i; j++) {
          const a = animals[i],
            b = animals[j];
          delta.subVectors(a.position, b.position);
          const safe = 0.54 * (a.length + b.length);
          const d = delta.length();
          if (d >= safe + 1.8) continue;
          if (d < 0.01) delta.set(a.hand, 0, 0);
          delta.normalize();
          const force = 1.5 * (1 - smoothstep(d, safe, safe + 1.8));
          a.avoid.addScaledVector(delta, force);
          b.avoid.addScaledVector(delta, -force);
          if (d < safe) {
            a.position.addScaledVector(delta, (safe - d) * 0.5);
            b.position.addScaledVector(delta, -(safe - d) * 0.5);
          }
        }
      for (const a of animals) move(a, dt / steps, t - dt + ((s + 1) * dt) / steps, current, beam);
    }
    for (const a of animals)
      a.rig.animate(dt, t, a.encounter ? { ...a, exposure: max(a.exposure, 0.7 * a.social) } : a);
    prior.copy(ship);
  }

  return {
    animals,
    update,
    shift(dx, dz) {
      for (const a of animals)
        for (const v of [a.home, a.position]) {
          v.x += dx;
          v.z += dz;
        }
      prior.x += dx;
      prior.z += dz;
    },
    dispose() {
      for (const a of rigs.values()) a.rig.dispose();
      group.clear();
      group.removeFromParent();
      rigs.clear();
      animals.length = 0;
    },
  };
}
