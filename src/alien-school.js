import { Group, Vector3, MathUtils } from 'three';
import { incidentLight } from './deep-life.js';
import { alienSpecies } from './xeno.js';

const { atan2, cos, hypot, PI, sin, abs, min, max } = Math;
const { clamp, damp, smoothstep } = MathUtils;
const wrap = (a) => atan2(sin(a), cos(a));
const still = new Vector3();
const north = new Vector3(0, 0, -1);

// Initial transect in metres relative to the diving craft. The three
// foreground animals cross at different heights and in opposing directions.
// The rest cover the sides and the return leg of a dive.
const transect = [
  // starboard, depth, forward, direction along the shelf
  [-3.4, 3.1, 7.5, 1],
  [9.3, 5.7, 8.4, -1],
  [-8.7, 6.5, 10.3, 1],
  [7.4, 3.4, 18.8, -1],
  [-12.9, 4.3, 16.4, 1],
  [13.5, 8.2, -2.5, -1],
  [-18, 7.8, -4, 1],
  [6, 3.6, -14.1, -1],
  [-6.1, 4.8, -15.2, 1],
  [19, 12, -19, -1],
  [-21.3, 9, 27, 1],
  [1, 10.5, 27.7, -1],
];

// Resting behaviour, response to a directed beam, vertical escape sign,
// maximum fraction of body length occupied above or below the centre.
const strokes = {
  veilray: ['Gliding beneath the ice', 'Banking out of the beam', -1, 0.24],
  glassfin: ['Weaving through the shoal', 'Scattering from the light', -1, 0.27],
  crown: ['Drifting near the ice', 'Flashing its crown', 1, 0.39],
  sail: ['Sailing across the current', 'Flaring its sail', 1, 0.38],
  ember: ['Winding over the reef', 'Diving away from the light', -1, 0.18],
  orchid: ['Darting between fronds', 'Flashing and darting away', -1, 0.32],
};

export function alienSchool(scene, world, floor, makeRig) {
  const kinds = Object.keys(alienSpecies).filter((k) => alienSpecies[k].world === world);
  if (!kinds.length) throw new Error('No native alien school on this world');
  const group = new Group();
  group.name = 'Native swimmers';
  scene.add(group);
  const animals = transect.map((slot, i) => {
    const kind = kinds[i % kinds.length],
      species = alienSpecies[kind];
    const seed = (world === 'trappiste' ? 1537 : 10343) + i * 317;
    const length = species.length * (i < 3 ? 1 : 0.8 + 0.15 * sin(i * 2.4));
    const rig = makeRig({ kind, seed, length });
    const { root } = rig;
    group.add(root);
    return {
      kind,
      seed,
      name: species.name,
      rig,
      length,
      root,
      position: root.position,
      speed: species.pace,
      pace: species.pace,
      turn: 0,
      alert: 0,
      exposure: 0,
      social: 0,
      reaction: strokes[kind][0],
      encounter: null,
      generation: 0,
      phase: i * 2.399963,
      half: length * strokes[kind][3] + 0.11,
      span: length * 0.52,
      radius: 4.9 + species.pace * 2.4 + 1.8 * sin(i * 1.25),
      slot,
      home: new Vector3(),
      avoid: new Vector3(),
    };
  });
  const prior = new Vector3(),
    pilot = new Vector3(),
    delta = new Vector3(),
    away = new Vector3(),
    course = new Vector3();
  let started = false;

  // Clear both the forward tips and the swept wings. Include the vertical
  // component of the animal's pitch before constraining the centre height.
  function pose(a) {
    const { position: p, half, span } = a;
    const dx = sin(a.yaw) * span,
      dz = cos(a.yaw) * span;
    let bed = max(floor(p.x, p.z), floor(p.x + dx, p.z + dz), floor(p.x - dx, p.z - dz));
    if (a.kind === 'veilray' || a.kind === 'crown') {
      bed = max(bed, floor(p.x + dz, p.z - dx), floor(p.x - dz, p.z + dx));
    }
    const tilt = clamp((-bed * 0.5 - half - 0.18) / span, 0, 0.75);
    a.pitch = clamp(a.pitch, -tilt, tilt);
    const reach = half + span * abs(sin(a.pitch));
    p.y = clamp(p.y, bed + reach + 0.24, -reach - 0.13);
    const roll = a.kind === 'veilray' ? 0.46 : 0.29;
    a.root.rotation.set(-a.pitch, a.yaw, -a.turn * roll, 'YXZ');
  }

  function place(a, ship, heading, recycle) {
    let [right, depth, ahead, hand] = a.slot;
    if (recycle) {
      const index = a.phase + 4.117 * ++a.generation;
      hand = cos(index) < 0 ? 1 : -1;
      ahead = 46 + 8 * sin(1.57 * index);
      right = -hand * (3 + 12 * abs(cos(index * 2.8)));
      depth = max(2.3, -ship.y + 4 * sin(index));
    }
    const p = a.position;
    p.set(
      ship.x + sin(heading) * ahead - cos(heading) * right,
      -depth,
      ship.z + cos(heading) * ahead + sin(heading) * right,
    );
    a.hand = hand;
    a.yaw = wrap(heading - hand * PI * 0.5);
    a.pitch = a.turn = a.alert = a.exposure = a.social = 0;
    a.encounter = null;
    a.speed = a.pace;
    a.reaction = strokes[a.kind][0];
    pose(a);
    a.home.set(p.x + a.radius * hand * cos(a.yaw), p.y, p.z - a.radius * hand * sin(a.yaw));
  }

  // A hidden swimmer is in the tractor or already aboard. Its reserved
  // slot keeps moving until it can be reused outside the visible water.
  function separate() {
    for (const a of animals) a.avoid.setScalar(0);
    for (let i = 1; i < animals.length; i++) {
      const a = animals[i];
      if (!a.root.visible) continue;
      for (let j = 0; j < i; j++) {
        const b = animals[j];
        if (!b.root.visible) continue;
        const gap = (a.span + b.span) * 0.85;
        delta.subVectors(a.position, b.position);
        const dist = delta.length();
        if (dist >= gap + 1.8) continue;
        if (dist < 0.001) delta.set(1, 0, 0);
        else delta.divideScalar(dist);
        const push = 1 - smoothstep(dist, gap - 0.3, gap + 1.8);
        a.avoid.addScaledVector(delta, push);
        b.avoid.addScaledVector(delta, -push);
      }
    }
  }

  function swim(a, dt, t, velocity, beam) {
    const { kind, position: p, hand, phase, home, pace, encounter } = a;
    const [rest, flash, direction] = strokes[kind];
    away.subVectors(p, pilot);
    const distance = away.length(),
      clearance = 2.36 + a.span;
    const closing = clamp(away.dot(velocity) / max(0.001, distance), 0, 12);
    const startle = 1 - smoothstep(distance, clearance + 0.4, clearance + 2.7 + closing * 0.35);
    a.exposure = damp(a.exposure, incidentLight(p, beam, floor), 6, dt);
    const flee = max(startle, smoothstep(a.exposure, 0.045, 0.62));
    a.alert = damp(a.alert, flee, flee > a.alert ? 5.5 : 1.2, dt);
    a.social = encounter?.intensity ?? 0;
    const stimulus = max(flee, a.alert * 0.65);
    const evading = stimulus > 0.26;
    a.reaction =
      a.exposure > 0.095 ? flash : evading ? 'Veering from the hull' : encounter?.message || rest;

    // Travel along the tangent to a home circuit. During an encounter,
    // pursue the partner's moving rendezvous point instead. Keep the
    // requested pace, braking only on tight turns and at a stationary goal.
    const x = p.x - home.x,
      z = p.z - home.z;
    const radius = max(0.001, hypot(x, z));
    const error = clamp((radius - a.radius) * 0.48, -1.3, 1.3);
    course.set(hand * z - error * x, 0, -hand * x - error * z).normalize();
    const rhythm = phase + t * (kind === 'orchid' ? 2.3 : kind === 'ember' ? 1.55 : 0.71);
    let speed = pace * (1 + 0.17 * sin(rhythm));
    let height = home.y + 0.84 * sin(rhythm * 0.76);
    if (encounter) {
      course.subVectors(encounter.goal, p);
      const remaining = course.length();
      height = encounter.goal.y;
      course.y = 0;
      course.normalize();
      speed = min(encounter.speed, remaining * 3);
    }
    if (stimulus > 0.01) {
      away.y = 0;
      if (away.lengthSq() < 0.01) away.set(hand * cos(a.yaw), 0, -hand * sin(a.yaw));
      away.normalize();
      course.lerp(away, stimulus);
      height += direction * stimulus * (kind === 'ember' ? 4.8 : 2.6);
      speed += (pace * 2.5 + 1.1 - speed) * stimulus;
    }
    course.addScaledVector(a.avoid, encounter ? 0.68 : 1.35);
    if (course.lengthSq() < 0.001) course.set(sin(a.yaw), 0, cos(a.yaw));
    const demand = wrap(atan2(course.x, course.z) - a.yaw);
    const limit = (encounter ? 3.2 : 1.45) + stimulus;
    const spin = clamp(demand * (encounter ? 5 : 3), -limit, limit);
    a.yaw = wrap(a.yaw + spin * dt);
    a.turn = damp(a.turn, spin / limit, 5, dt);
    const dx = sin(a.yaw),
      dz = cos(a.yaw);
    const look = a.span + max(1, a.speed);
    const ridge = floor(p.x + dx * look, p.z + dz * look) + a.half + 0.68;
    height = max(ridge, height + course.y);
    const incline = atan2(height - p.y, max(1, a.speed));
    a.pitch = damp(a.pitch, clamp(incline, -0.72, 0.72), encounter ? 5 : 3, dt);
    a.speed = damp(
      a.speed,
      speed * (1 - 0.6 * smoothstep(abs(demand), 1, 2.85)),
      encounter ? 6 : 3.6,
      dt,
    );
    const stride = a.speed * dt;
    p.x += stride * dx * cos(a.pitch);
    p.y += stride * sin(a.pitch);
    p.z += stride * dz * cos(a.pitch);
    if (distance < clearance + stride + 1) {
      // When the craft overtakes a swimmer, slip past the hull sideways
      // rather than pinning it against the surface or the bottom.
      const x = p.x - pilot.x,
        z = p.z - pilot.z;
      const room = Math.sqrt(max(0, clearance ** 2 - (p.y - pilot.y) ** 2));
      const d = hypot(x, z);
      if (d < room) {
        p.x = pilot.x + room * (d > 0.001 ? x / d : hand);
        p.z = pilot.z + room * (d > 0.001 ? z / d : 0);
      }
    }
    pose(a);
  }

  function update(dt, t, ship, velocity = still, forward = north, beam = null) {
    if (!started || prior.distanceToSquared(ship) > 120 ** 2) {
      const heading = atan2(forward.x, forward.z);
      // A discontinuous jump starts another local transect. Mark the
      // replacement generation so old captures and contacts can detach.
      for (const a of animals) {
        if (started) a.generation++;
        place(a, ship, heading, false);
      }
      started = true;
      prior.copy(ship);
    }
    const heading =
      hypot(velocity.x, velocity.z) > 0.2
        ? atan2(velocity.x, velocity.z)
        : atan2(forward.x, forward.z);
    const steps = max(1, Math.ceil(dt * 24));
    for (let i = 1; i <= steps; i++) {
      pilot.lerpVectors(prior, ship, i / steps);
      separate();
      for (const a of animals) swim(a, dt / steps, t - dt * (1 - i / steps), velocity, beam);
    }
    prior.copy(ship);
    for (const a of animals) {
      if (a.position.distanceTo(ship) > 63 + 8 * sin(a.phase)) place(a, ship, heading, true);
      a.rig.animate(dt, t, a);
    }
  }
  return {
    animals,
    update,
    shift(dx, dz) {
      for (const a of animals)
        for (const p of [a.position, a.home]) {
          p.x += dx;
          p.z += dz;
        }
      prior.x += dx;
      prior.z += dz;
    },
    dispose() {
      for (const a of animals) a.rig.dispose();
      animals.length = 0;
      group.clear();
      group.removeFromParent();
    },
  };
}
