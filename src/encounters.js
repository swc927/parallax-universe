import { Vector3, MathUtils } from 'three';
import { alienSpecies, homeSea } from './xeno.js';
const { sin, cos, min, max, abs } = Math;
const { clamp, smoothstep } = MathUtils;
const direction = new Vector3(),
  across = new Vector3(),
  apart = new Vector3(),
  center = new Vector3();
function contact(other) {
  return {
    other,
    goal: new Vector3(),
    message: 'Turning to investigate',
    intensity: 0.3,
    speed: 1,
  };
}
function begin(a, b) {
  // Put the Earth swimmer first irrespective of which animal was transported.
  if (homeSea(a) !== 'earth' && (homeSea(b) === 'earth' || a.length < b.length)) [a, b] = [b, a];
  const signal = ['angler', 'jelly', 'lanternfish', 'squid', 'drifter'].includes(a.kind);
  const mode =
    a.kind === 'shark'
      ? 'flight'
      : a.kind === 'whale'
        ? 'wake'
        : a.kind === 'dolphin'
          ? 'escort'
          : signal
            ? 'pulse'
            : 'orbit';
  const cyan = homeSea(b) === 'trappiste';
  const pair = {
    a,
    b,
    mode,
    age: 0,
    joined: 0,
    hand: cyan ? 1 : -1,
    genA: a.generation,
    genB: b.generation,
    label: 'First contact',
    verb: 'Approaching',
    gap: 0,
  };
  a.encounter = contact(b);
  b.encounter = contact(a);
  a.encounter.pair = b.encounter.pair = pair;
  return pair;
}
function clear(pair) {
  for (const a of [pair.a, pair.b])
    if (a.encounter?.pair === pair) {
      a.encounter = null;
      a.social = 0;
    }
}
function guide(a, goal, pace, message, signal, ship, floor) {
  const e = a.encounter;
  const h = max(0.6, a.length * (a.kind === 'whale' ? 0.17 : 0.31));
  const side = direction.subVectors(goal, ship).setY(0);
  // Keep a route around the ship. The individual controllers still check
  // actual hull clearance and the terrain under noses and tails.
  const d = side.length(),
    radius = 3.2 + h;
  if (d < radius) {
    if (d < 1e-6) side.subVectors(a.position, ship).setY(0);
    if (side.lengthSq() < 1e-12) side.set(1, 0, 0);
    goal.addScaledVector(side.normalize(), radius - d);
  }
  goal.y = clamp(goal.y, floor(goal.x, goal.z) + h + 0.25, -h);
  e.speed = pace;
  e.message = message;
  e.intensity = a.social = signal;
}
function steer(pair, dt, ship, floor) {
  const { a, b, mode, hand } = pair;
  const x = a.position,
    y = b.position,
    A = a.encounter.goal,
    B = b.encounter.goal;
  const gap = (pair.gap = x.distanceTo(y));
  const spacing = 1.55 + 0.26 * (a.length + b.length) + (b.kind === 'veilray' ? 1 : 0);
  pair.age += dt;
  apart.subVectors(y, x).setY(0);
  if (apart.lengthSq() < 0.0001) apart.set(1, 0, 0);
  apart.normalize();
  center.lerpVectors(x, y, 0.5);
  const inReach = gap < spacing + 3.1;
  // A new encounter needs real proximity before a display or escape.
  if (inReach || (pair.joined && gap < spacing + 6.5)) pair.joined += dt;
  else if (gap > spacing + 7) pair.joined = 0;
  const beat = pair.joined;
  const facing = a.yaw ?? a.root.rotation.y;
  const fast = a.kind === 'dolphin' || a.kind === 'shark';
  const cruise =
    a.spec?.cruise ??
    a.cruise ??
    (a.length > 5 ? 1.46 : fast ? 2.04 : a.length < 0.65 ? 0.45 : 0.87);
  const pace = alienSpecies[b.kind]?.pace || 1;
  let first = 'Investigating',
    second = 'Closing the distance';
  let sa = cruise,
    sb = pace;
  let flash = 0.38 + 0.17 * sin(pair.age * 3.7);
  let alternate = 0.46;
  if (!beat) {
    pair.label = 'First contact';
    pair.verb = 'Turning to meet';
    A.copy(y).addScaledVector(apart, -spacing * 0.55);
    B.copy(x).addScaledVector(apart, spacing * 0.55);
    sa = min(cruise * 1.46, 0.65 + gap * 0.19);
    sb = min(4.35, pace + 0.55 * gap);
    if (a.kind === 'whale') A.y = x.y - 0.7;
  } else if (mode === 'flight') {
    const fleeing = beat % 8 < 3.9;
    pair.label = fleeing ? 'Evasive turn' : 'Regrouping';
    pair.verb = fleeing ? 'Flash and scatter' : 'Shark banks away';
    first = fleeing ? 'Following the flash' : 'Banking away';
    second = fleeing ? 'Flaring and darting clear' : 'Watching the shark';
    across.set(-apart.z * hand, 0, apart.x * hand);
    A.copy(y)
      .addScaledVector(apart, -spacing * 0.78)
      .addScaledVector(across, fleeing ? 0.6 : -5);
    B.copy(y)
      .addScaledVector(apart, fleeing ? 5 : -1)
      .addScaledVector(across, fleeing ? 2.6 : 4.3);
    B.y += fleeing ? -1.8 : 1.3;
    sa = fleeing ? 2.17 : 1.1;
    sb = fleeing ? 3.85 : 1.07;
    alternate = fleeing ? 0.92 + 0.08 * sin(beat * 17) : 0.18;
  } else if (mode === 'escort' || mode === 'wake') {
    const whale = mode === 'wake';
    const overtake = sin(beat * 0.94);
    pair.label = whale ? 'Wake riding' : 'Swimming together';
    pair.verb = whale
      ? 'Following the flukes'
      : overtake > 0
        ? 'Trading the lead'
        : 'Matching speed';
    first = whale ? 'Gliding with a companion' : 'Pacing the visitor';
    second = whale ? 'Riding the wake' : overtake > 0 ? 'Swimming ahead' : 'Matching the dolphin';
    const heading = facing + hand * (0.28 + 0.14 * sin(beat * 0.67));
    const nose = direction.set(sin(heading), 0, cos(heading));
    across.set(nose.z, 0, -nose.x);
    pair.lane ??= Math.sign(apart.dot(across)) || hand;
    A.copy(x)
      .addScaledVector(nose, 5)
      .addScaledVector(apart, clamp(gap - spacing, -1, 2) * 0.38);
    A.y += clamp(y.y - x.y, -1, 1) * 0.45;
    B.copy(x)
      .addScaledVector(across, pair.lane * spacing)
      .addScaledVector(nose, whale ? -2.4 + sin(beat) : 2.8 + overtake * 2.6);
    B.y += 0.82 * sin(beat * 1.43);
    sa = whale ? 1.5 : 2.16 + 0.36 * overtake;
    sb = clamp(0.44 * B.distanceTo(y) + 0.65, 1, 4);
    alternate = 0.61 + 0.36 * sin(beat * 3.6);
  } else {
    const echo = mode === 'pulse';
    pair.label = echo ? 'Light exchange' : 'Curious orbit';
    pair.verb = echo
      ? sin(beat * 3) > 0
        ? 'Sending a pulse'
        : 'Answering glow'
      : 'Circling each other';
    first = echo ? 'Pulsing in reply' : 'Turning to inspect';
    second = echo ? 'Echoing the glow' : 'Circling the visitor';
    // Opposing tangents around a common moving centre. The smaller
    // Earth animal can turn on a tighter path as its companion circles.
    across.set(-apart.z * hand, 0, apart.x * hand);
    const orbit = clamp((gap - spacing) * 0.82, -1.1, 2.7);
    A.copy(x).addScaledVector(across, -1.6).addScaledVector(apart, orbit);
    B.copy(y).addScaledVector(across, 2.3).addScaledVector(apart, -orbit);
    A.y = center.y + sin(beat * 0.92) * 0.64;
    B.y = center.y - sin(beat * 0.92) * 0.89;
    sa = min(1.55, cruise * 1.32);
    sb = min(2.8, pace + 0.38 + max(0, orbit) * 0.6);
    flash = 0.54 + 0.45 * sin(beat * 3);
    alternate = echo ? 1 - flash : 0.66 + 0.25 * sin(beat * 2);
  }
  if (max(a.exposure || 0, b.exposure || 0) > 0.18) {
    pair.label = 'Searchlight';
    pair.verb = 'Breaking formation';
    alternate = 1;
    A.addScaledVector(apart, -3);
    B.addScaledVector(apart, 3);
  }
  const tooClose = smoothstep(spacing - gap, 0, 0.7 * spacing);
  if (tooClose) {
    A.addScaledVector(apart, -tooClose * 6);
    B.addScaledVector(apart, tooClose * 6);
    B.y += tooClose * (x.y < y.y ? 2 : -2);
  }
  guide(a, A, sa, first, flash, ship, floor);
  guide(b, B, sb, second, alternate, ship, floor);
}

// Match each swimmer only once. Pairs live only while both individuals
// are present, in clear water and within range. No references enter saves.
export function encounters(floor) {
  let pairs = [];
  function clearPath(a, b) {
    for (let i = 1; i < 8; i++) {
      const q = center.lerpVectors(a.position, b.position, i / 8);
      if (q.y < floor(q.x, q.z) + 0.15) return false;
    }
    return true;
  }
  function valid(a, b, reach) {
    return a.position.distanceToSquared(b.position) < reach * reach && clearPath(a, b);
  }
  return {
    get pairs() {
      return pairs;
    },
    update(active, dt, ship, target) {
      // The small Earth reef fish return to their lanes after a visitor
      // passes. They scatter as a school instead of forming fixed pairs.
      const arrivals = active.filter((a) => a.id && alienSpecies[a.kind]);
      for (const fish of active) {
        if (!fish.small || (!arrivals.length && !fish.scatter)) continue;
        const p = fish.position;
        let amount = 0;
        for (const visitor of arrivals) {
          const reach = visitor.length * 0.65 + 3.2;
          const d2 = p.distanceToSquared(visitor.position);
          if (d2 >= reach * reach) continue;
          const intensity = 1 - smoothstep(Math.sqrt(d2), reach * 0.26, reach);
          if (intensity > amount) {
            amount = intensity;
            apart.subVectors(p, visitor.position).normalize();
          }
        }
        if (amount) fish.scatter ??= new Vector3();
        if (!fish.scatter) continue;
        const drift = fish.scatter;
        if (amount) drift.lerp(apart.multiplyScalar(amount * 3.35), 1 - Math.exp(-4 * dt));
        else drift.multiplyScalar(Math.exp(-1.35 * dt));
        fish.alert = clamp(drift.length() * 0.45, 0, 1);
        fish.reaction = fish.alert > 0.18 ? 'Scattering around visitor' : 'Swimming with the shoal';
        if (drift.lengthSq() < 1e-5) {
          fish.scatter = null;
          continue;
        }
        p.add(drift);
        p.y = clamp(p.y, floor(p.x, p.z) + 0.34, -0.27);
        const turn = Math.atan2(-drift.z, drift.x) - fish.root.rotation.y;
        fish.root.rotation.y += Math.atan2(sin(turn), cos(turn)) * min(fish.alert, amount);
      }
      const live = new Set(active);
      pairs = pairs.filter((pair) => {
        const { a, b } = pair;
        if (
          live.has(a) &&
          live.has(b) &&
          a.generation === pair.genA &&
          b.generation === pair.genB &&
          a.encounter &&
          b.encounter &&
          valid(a, b, 32) &&
          a.position.distanceToSquared(ship) < 3600
        )
          return true;
        clear(pair);
        return false;
      });
      const guests = active.filter(
        (a) => a.id && !a.encounter && a.position.distanceToSquared(ship) < 40 ** 2,
      );
      guests.sort((a, b) => (a === target ? -1 : b === target ? 1 : b.length - a.length));
      for (const guest of guests) {
        if (guest.encounter) continue;
        let candidate = null,
          best = Infinity;
        for (const other of active) {
          if (other.encounter || other.small || other.benthic || homeSea(guest) === homeSea(other))
            continue;
          const distance = guest.position.distanceTo(other.position);
          const cost =
            distance +
            0.32 * abs(guest.length - other.length) +
            (other.id ? 3 : 0) -
            (other === target ? 6 : 0);
          if (cost >= best || !valid(guest, other, 24)) continue;
          best = cost;
          candidate = other;
        }
        if (candidate) pairs.push(begin(guest, candidate));
      }
      for (const pair of pairs) steer(pair, dt, ship, floor);
    },
    shift(dx, dz) {
      for (const { a, b } of pairs)
        for (const animal of [a, b]) {
          animal.encounter.goal.x += dx;
          animal.encounter.goal.z += dz;
        }
    },
    dispose() {
      pairs.forEach(clear);
      pairs = [];
    },
  };
}
