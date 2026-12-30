import { Group, Vector3, MathUtils } from 'three';
import { incidentLight } from './deep-life.js';
import { marineRig } from './marine-rigs.js';

const { sin, cos, hypot, abs, atan2, min, max, PI } = Math;
const { clamp, damp, smoothstep, lerp } = MathUtils;
const wrap = (a) => atan2(sin(a), cos(a));
const still = new Vector3();
const life = {
  shark: {
    name: 'Tiger shark',
    cruise: 1.22,
    sprint: 4.95,
    reach: 11,
    turn: 1.32,
    radius: 11,
    calm: 'Patrolling the reef',
    response: 'Banking away from the hull',
  },
  whale: {
    name: 'Humpback whale',
    cruise: 1.34,
    sprint: 4.36,
    reach: 18,
    turn: 0.52,
    radius: 23,
    calm: 'Gliding through open water',
    response: 'Diving clear of the ship',
  },
  turtle: {
    name: 'Green turtle',
    cruise: 0.4,
    sprint: 1.98,
    reach: 8.6,
    turn: 1.85,
    radius: 5,
    calm: 'Gliding between strokes',
    response: 'Paddling for cover',
  },
  dolphin: {
    name: 'Bottlenose dolphin',
    cruise: 2.08,
    sprint: 7.8,
    reach: 14,
    turn: 2.15,
    radius: 10,
    calm: 'Swimming with the pod',
    response: 'Circling at a safe distance',
  },
};

// Offset to starboard, depth, forward distance and initial course relative
// to the entry heading. The rest of the shoal is spread out behind the pilot.
const opening = [
  ['turtle', 3.9, 6.1, 6.7, -1.3],
  ['dolphin', -7.7, 3.4, 10.7, 1.39],
  ['dolphin', -10.2, 4.9, 13.9, 1.43],
  ['shark', 9.9, 7.15, 13.7, -1.72],
  ['whale', 6.3, 3.5, 21.3, -1.46],
  ['turtle', -5.6, 7.5, 6.8, 0.89],
  ['shark', -17, 8.5, -4, 0.52],
  ['turtle', -9, 5.6, -14, 1.52],
  ['dolphin', 14, 3.7, -17, -1.24],
  ['dolphin', 18, 4.1, -15, -1.08],
  ['shark', -6, 8.8, -30, 1.02],
  ['whale', 28, 11, 5, 0.23],
  ['shark', 21, 5.7, 27, -0.62],
  ['turtle', -21, 8.7, 20, 0.3],
  ['dolphin', -19, 3.9, 34, -0.84],
];

export function pelagic(scene, floor) {
  const pod = new Group();
  pod.name = 'Ocean wildlife';
  scene.add(pod);
  const animals = opening.map(([kind], i) => {
    const rig = marineRig(kind, 7403 + i * 137);
    const { root, length, height } = rig;
    pod.add(root);
    const spec = life[kind];
    return {
      kind,
      name: spec.name,
      seed: 7403 + i * 137,
      root,
      length,
      rig,
      spec,
      position: root.position,
      half: height * 0.5 + 0.16,
      span: length * 0.48,
      lag: 0,
      phase: i * 2.399963,
      hand: i % 2 === 0 ? -1 : 1,
      home: new Vector3(),
      tangent: new Vector3(),
      avoid: new Vector3(),
      alert: 0,
      turn: 0,
      speed: spec.cruise,
      reaction: spec.calm,
      generation: 0,
    };
  });
  const prior = new Vector3(),
    pilot = new Vector3(),
    course = new Vector3(),
    near = new Vector3();
  const ahead = new Vector3(),
    desired = new Vector3(),
    delta = new Vector3(),
    point = new Vector3();
  let started = false;

  // Bodies follow horizontal arcs with separate pitch and roll. Bound the
  // submerged volume, sampling along the back and out to the flukes.
  function clearBed(a) {
    const { position: p, tangent: v, half, span } = a;
    let h = floor(p.x, p.z);
    const x = v.x * span,
      z = v.z * span;
    h = max(h, floor(p.x + x, p.z + z), floor(p.x - x, p.z - z));
    if (a.kind !== 'turtle') {
      // Sample under the shoulders and flippers as well as the head and tail.
      h = max(
        h,
        floor(p.x + x * 0.75, p.z + z * 0.75),
        floor(p.x - x * 0.75, p.z - z * 0.75),
        floor(p.x + z * 0.59, p.z - x * 0.59),
        floor(p.x - z * 0.59, p.z + x * 0.59),
      );
    }
    const top = -half - 0.19,
      bottom = h + half + 0.31;
    const limit = clamp(((top - bottom) * 0.5) / span, 0, 0.55);
    a.pitch = clamp(a.pitch, -limit, limit);
    const reach = abs(sin(a.pitch)) * span;
    p.y = clamp(p.y, min(bottom + reach, top - reach), top - reach);
    v.set(sin(a.yaw) * cos(a.pitch), sin(a.pitch), cos(a.yaw) * cos(a.pitch));
    a.root.rotation.set(-a.pitch, a.yaw, -a.turn * (a.kind === 'whale' ? 0.19 : 0.34), 'YXZ');
  }

  function place(a, i, ship, heading, first) {
    const { spec, position: p, home, tangent } = a;
    let [, right, depth, forward, bearing] = opening[i];
    if (!first) {
      // Refill in the opaque water ahead. Independent phases and exit
      // distances stagger encounters on long straight runs and after turns.
      const phase = a.phase + ++a.generation * 4.715;
      forward = 54 + 3 * sin(phase * 1.63);
      right = (4 + 8 * abs(cos(phase))) * Math.sign(sin(phase));
      bearing = -Math.sign(right) * (0.89 + 0.76 * sin(phase * 2.03));
      depth = clamp(depth + 0.86 * (abs(ship.y) - 5) + 2.7 * sin(phase), a.half + 0.95, 90);
    }
    p.set(
      ship.x + sin(heading) * forward - cos(heading) * right,
      -depth,
      ship.z + cos(heading) * forward + sin(heading) * right,
    );
    a.yaw = wrap(heading - bearing);
    a.pitch = a.turn = a.alert = a.exposure = 0;
    if (!first) {
      for (let k = 0; k < 8; k++) {
        const crowded = animals.some(
          (b) => b !== a && p.distanceToSquared(b.position) < (a.half + b.half + 1.5) ** 2,
        );
        if (!crowded) break;
        p.x += 3.4 * sin(heading);
        p.z += 3.4 * cos(heading);
      }
    }
    a.speed = spec.cruise;
    a.reaction = spec.calm;
    tangent.set(sin(a.yaw), 0, cos(a.yaw));
    clearBed(a);
    home.set(p.x + a.hand * spec.radius * tangent.z, p.y, p.z - a.hand * spec.radius * tangent.x);
  }

  function project(a, p, out) {
    out.subVectors(p, a.position);
    const u = clamp(out.dot(a.tangent), -a.span, a.span);
    return out.copy(a.position).addScaledVector(a.tangent, u);
  }
  // Find the closest points along both body axes. A tail counts as a
  // neighbour even when the whale's head is several metres away.
  function pair(a, b, resolve) {
    const safety = a.half + b.half + 0.39;
    if (a.position.distanceToSquared(b.position) > (a.span + b.span + safety + 3) ** 2) return;
    project(a, b.position, point);
    project(b, point, near);
    project(a, near, point);
    delta.subVectors(point, near);
    const d = delta.length();
    if (d > safety + 3) return;
    if (d < 0.00001) delta.set(1, 0, 0);
    else delta.multiplyScalar(1 / d);
    const wa = b.length / (b.length + a.length);
    if (resolve) {
      if (d >= safety) return;
      a.position.addScaledVector(delta, (safety - d) * wa);
      b.position.addScaledVector(delta, -(safety - d) * (1 - wa));
    } else {
      const push = 3 * (1 - smoothstep(d, safety - 0.4, safety + 3));
      a.avoid.addScaledVector(delta, push * wa);
      b.avoid.addScaledVector(delta, -push * (1 - wa));
    }
  }
  function pairs(resolve) {
    for (let i = 0; i < animals.length; i++)
      for (let j = 0; j < i; j++) pair(animals[i], animals[j], resolve);
  }

  function move(a, dt, t, velocity) {
    const { kind, position: p, spec, phase, hand, home, half } = a;
    const shark = kind === 'shark',
      turtle = kind === 'turtle',
      whale = kind === 'whale',
      dolphin = kind === 'dolphin';
    const shipSpeed = velocity.length(),
      horizontal = hypot(velocity.x, velocity.z);
    project(a, pilot, near);
    const distance = near.distanceTo(pilot),
      safe = 2.36 + half;
    // Chase the predicted crossing rather than turning after a fast ship
    // has already passed. A stationary, hovering hull is still a stimulus.
    delta.subVectors(near, pilot);
    const lead = clamp(
      delta.dot(velocity) / max(0.001, shipSpeed * shipSpeed),
      0,
      whale ? 1.55 : 1.02,
    );
    ahead.copy(pilot).addScaledVector(velocity, lead);
    const corridor = near.distanceTo(ahead);
    const range = spec.reach + min(4, shipSpeed * 0.19);
    const threat = 1 - smoothstep(min(distance, corridor + lead * 2), safe + 0.8, range);
    a.alert = damp(a.alert, threat, threat > a.alert ? 5.6 : 0.78, dt);
    const alert = a.alert;
    const response = smoothstep(alert, 0.04, 0.67);
    const pacing =
      dolphin &&
      horizontal > 1.7 &&
      horizontal < 10.8 &&
      distance > safe + 1 &&
      corridor > safe * 0.94;
    a.reaction = alert > 0.3 ? (pacing ? 'Riding the bow wave' : spec.response) : spec.calm;

    // Return gradually to a free-swimming orbit after the encounter.
    const x = p.x - home.x,
      z = p.z - home.z,
      r = max(0.01, hypot(x, z));
    const correction = clamp((r / spec.radius - 1) * 1.9, -1.5, 1.5);
    desired.set((hand * z - correction * x) / r, 0, (-hand * x - correction * z) / r).normalize();
    let speed = spec.cruise * (0.94 + 0.14 * sin(phase + t * 0.93));
    let targetY =
      home.y + (dolphin ? 1.22 : turtle ? 0.65 : 0.91) * sin(phase + t * (dolphin ? 0.74 : 0.28));
    if (response > 0) {
      if (pacing) {
        const dx = velocity.x / horizontal,
          dz = velocity.z / horizontal;
        const side = (p.x - pilot.x) * dz - (p.z - pilot.z) * dx > 0 ? 1 : -1;
        const lateral = side * (4.15 + 0.6 * sin(phase + t * 1.13));
        const forward = 4.7 + 1.85 * cos(phase + t * 0.83);
        delta.set(
          pilot.x + dx * forward + dz * lateral - p.x,
          0,
          pilot.z + dz * forward - dx * lateral - p.z,
        );
        speed = lerp(
          speed,
          clamp(horizontal + 0.64 * (delta.x * dx + delta.z * dz), 2.5, spec.sprint),
          response,
        );
        delta.x += dx * 4;
        delta.z += dz * 4;
        targetY = lerp(targetY, min(-1.12, pilot.y + 1.27 * sin(phase + t * 1.9)), response);
      } else {
        delta.subVectors(near, ahead);
        delta.y = 0;
        if (delta.lengthSq() < 0.04) delta.set(hand * a.tangent.z, 0, -hand * a.tangent.x);
        delta.normalize();
        // A turtle makes a short accelerating retreat, a shark carves a
        // sideward arc and a dolphin loops around the disturbance.
        const side = (shark ? 0.88 : dolphin ? 1.85 : whale ? 0.42 : 0.28) * hand;
        const dx = delta.x;
        delta.x += side * delta.z;
        delta.z -= side * dx;
        speed = lerp(speed, spec.sprint * (dolphin ? 0.68 : 1), alert);
        const dive = whale ? 8.2 : turtle ? 3.9 : shark ? 2.1 : 1;
        const depth = dolphin
          ? pilot.y + 1.9 + sin(t * 2 + phase)
          : min(home.y - 1.3, pilot.y - dive);
        targetY = lerp(targetY, depth, response);
      }
      desired.lerp(delta.normalize(), response);
    }
    if (a.encounter) {
      const { goal, speed: pace, message } = a.encounter;
      const blend = smoothstep(distance, safe + 0.25, safe + 2.1);
      desired.lerp(delta.subVectors(goal, p).setY(0).normalize(), blend);
      targetY = lerp(targetY, goal.y, blend);
      speed = lerp(speed, pace, blend);
      if (blend > 0.55) a.reaction = message;
    }
    if (a.exposure > 0.04) {
      const alarm = smoothstep(a.exposure, 0.04, 0.7);
      // Turn across the cone first, then dive beneath it. Keep hull
      // clearance and the terrain checks active during the escape.
      delta.subVectors(p, pilot).setY(0).normalize();
      const lateral = delta.x;
      delta.x += hand * delta.z;
      delta.z -= hand * lateral;
      desired.lerp(delta.normalize(), alarm);
      targetY = lerp(targetY, p.y - (whale ? 3 : 1.4), alarm);
      speed = lerp(speed, spec.sprint * 0.77, alarm);
      if (a.exposure > 0.1) a.reaction = 'Turning from the beam';
    }
    // Body separation and clearance are resolved before the next stroke.
    const look = a.span + max(1, a.speed) * 1.15;
    const aheadBed = floor(p.x + a.tangent.x * look, p.z + a.tangent.z * look);
    targetY = clamp(max(targetY, aheadBed + half + 0.86), -110, -half - 0.32);
    desired.y = clamp((targetY - p.y) / max(1.8, a.speed * 1.28), -0.52, 0.47);
    desired.add(a.avoid);
    if (desired.lengthSq() < 0.01) desired.copy(a.tangent);
    const demand = wrap(atan2(desired.x, desired.z) - a.yaw);
    const limit = spec.turn * (0.68 + 0.62 * alert);
    const rotation = clamp(demand * 2.5, -limit, limit);
    a.turn = damp(a.turn, rotation / limit, 5.5, dt);
    a.yaw = wrap(a.yaw + rotation * dt);
    a.pitch = damp(a.pitch, clamp(desired.y, -0.55, 0.55), whale ? 1.35 : 2.75, dt);
    a.speed = damp(
      a.speed,
      speed * (1 - 0.29 * smoothstep(abs(demand), 0.85, 2.6)),
      whale ? 1.12 : 2.93,
      dt,
    );
    a.tangent.set(sin(a.yaw) * cos(a.pitch), sin(a.pitch), cos(a.yaw) * cos(a.pitch));
    p.addScaledVector(a.tangent, dt * a.speed);
  }

  function separateHull(a) {
    project(a, pilot, near);
    const clearance = 2.42 + a.half;
    const d = near.distanceToSquared(pilot);
    if (d >= clearance ** 2) return;
    delta.subVectors(near, pilot);
    // Fast passes can leave less than one stroke to turn. Keep the hull
    // clear even under compression between the ship and the seabed.
    if (delta.lengthSq() < 0.001) delta.set(a.hand * a.tangent.z, 0, -a.hand * a.tangent.x);
    a.position.addScaledVector(delta.normalize(), clearance - Math.sqrt(d));
    clearBed(a);
    // If the surface or a ridge blocked the vertical escape, slip sideways
    // along a horizontal normal to the spine instead.
    project(a, pilot, near);
    delta.subVectors(near, pilot);
    if (delta.lengthSq() >= clearance ** 2 - 0.001) return;
    const nx = cos(a.yaw),
      nz = -sin(a.yaw);
    const signed = nx * delta.x + nz * delta.z;
    const step =
      (signed < 0 ? -1 : 1) *
        Math.sqrt(max(0, clearance ** 2 - delta.lengthSq() + signed * signed)) -
      signed;
    a.position.x += nx * step;
    a.position.z += nz * step;
  }

  function update(dt, t, ship, velocity = still, forward, beam = null) {
    if (!started || ship.distanceToSquared(prior) > 120 ** 2) {
      const heading = forward ? atan2(forward.x, forward.z) : PI;
      animals.forEach((a, i) => place(a, i, ship, heading, true));
      prior.copy(ship);
      started = true;
    }
    course.subVectors(ship, prior);
    if (course.x ** 2 + course.z ** 2 < 1e-6) course.copy(velocity);
    const heading =
      course.x ** 2 + course.z ** 2 < 1e-6
        ? atan2(forward?.x ?? 0, forward?.z ?? -1)
        : atan2(course.x, course.z);
    for (const a of animals)
      a.exposure = damp(a.exposure, incidentLight(a.position, beam, floor), 6, dt);
    const steps = max(1, Math.ceil(dt * 24));
    for (let s = 0; s < steps; s++) {
      pilot.lerpVectors(prior, ship, (s + 1) / steps);
      for (const a of animals) a.avoid.setScalar(0);
      pairs(false);
      for (const a of animals) move(a, dt / steps, t - dt + ((s + 1) * dt) / steps, velocity);
      pairs(true);
      for (const a of animals) {
        separateHull(a);
        clearBed(a);
      }
    }
    prior.copy(ship);
    animals.forEach((a, i) => {
      if (
        hypot(a.position.x - ship.x, a.position.z - ship.z) >
        64 + 19 * (0.5 + 0.5 * cos(a.phase))
      )
        place(a, i, ship, heading, false);
      // Preserve stroke time on far silhouettes, without reskinning every
      // hidden vertex on every frame.
      const d = a.position.distanceTo(ship) - a.span;
      a.lag += dt;
      if (d < 23 || a.lag >= (d > 46 ? 0.35 : 0.063)) {
        a.rig.animate(a.lag, t, a);
        a.lag = 0;
      }
    });
  }

  return {
    animals,
    update,
    shift(dx, dz) {
      for (const a of animals) {
        a.position.x += dx;
        a.position.z += dz;
        a.home.x += dx;
        a.home.z += dz;
      }
      prior.x += dx;
      prior.z += dz;
    },
    dispose() {
      for (const a of animals) a.rig.dispose();
      pod.clear();
      pod.removeFromParent();
      animals.length = 0;
    },
  };
}
