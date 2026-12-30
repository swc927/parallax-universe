import { iceSwimmer } from './ice-swimmers.js';
import { sunSwimmer } from './sun-swimmers.js';
import { alienSpecies } from './xeno.js';
import { Vector3, MathUtils } from 'three';
import { marineRig } from './marine-rigs.js';
import { deepRig } from './deep-rigs.js';
import { reefKinds, reefRig } from './reef-fish.js';

const { sin, cos, atan2, abs, hypot, min, max, PI } = Math;
const { clamp, damp, smoothstep } = MathUtils;
const pelagicKinds = ['whale', 'dolphin', 'turtle', 'shark'];
const lengths = {
  lanternfish: 1.24,
  jelly: 2.93,
  angler: 2.13,
  squid: 2.3,
  cucumber: 1.85,
  amphipod: 1.08,
  drifter: 3.22,
};
export const swimmerKinds = [
  ...pelagicKinds,
  ...Object.keys(lengths),
  ...reefKinds,
  ...Object.keys(alienSpecies),
];

// Records carry the encounter's size and seed. Keep scale on the rig and
// orient all snouts along +Z so the same poses work on both sides of a release.
export function swimmer({ kind, seed = 0, length }) {
  if (Object.hasOwn(alienSpecies, kind)) {
    const spec = alienSpecies[kind];
    const build = spec.world === 'trappiste' ? iceSwimmer : sunSwimmer;
    return build(kind, seed, length ?? spec.length);
  }
  if (pelagicKinds.includes(kind)) {
    const rig = marineRig(kind, seed);
    if (length > 0 && length !== rig.length) {
      rig.root.scale.setScalar(length / rig.length);
      rig.length = length;
    }
    return rig;
  }
  if (reefKinds.includes(kind)) return reefRig(kind, seed, length);
  if (!Object.hasOwn(lengths, kind)) throw new Error('Unknown aquatic species');
  const rig = deepRig(kind, seed);
  rig.length = length ?? lengths[kind];
  rig.root.scale.setScalar(rig.length);
  return rig;
}

const cruise = {
  whale: 1.56,
  dolphin: 1.61,
  shark: 1.13,
  turtle: 0.47,
  jelly: 0.29,
  drifter: 0.35,
  angler: 0.34,
  cucumber: 0.29,
  amphipod: 0.52,
  squid: 0.55,
  lanternfish: 0.73,
};
const angleGap = (a) => atan2(sin(a), cos(a));
const limit = 18;

function occupant(record, scene) {
  const rig = swimmer(record),
    { root, length } = rig;
  scene.add(root);
  root.userData.id = record.id;
  const { id, kind, name, seed = 0 } = record;
  return {
    id,
    kind,
    name,
    seed,
    length,
    root,
    rig,
    position: root.position,
    upright: kind === 'jelly' || kind === 'drifter',
    phase: (seed * 2.39996) % (PI * 2),
    pace: alienSpecies[kind]?.pace ?? cruise[kind] ?? 0.12 + length * 0.43,
    angle: 0,
    speed: 0,
    yaw: 0,
    pitch: 0,
    turn: 0,
    lift: 0,
    start: new Vector3(),
    course: new Vector3(),
    elapsed: 0,
    duration: 0,
  };
}

// The glass is at z=0. Reserve extra space for turning fins and flukes.
// On selection, ease the existing swimmer onto a shorter circuit in front
// of the promenade. A change of selection never restarts the fin animation.
function lane(a, slot) {
  if (slot === a.slot) return;
  const first = a.slot === undefined;
  a.slot = slot;
  a.start.copy(a.position);
  a.lift = 0;
  const L = a.length,
    large = L > 7;
  const hand = slot % 2 ? -1 : 1;
  a.hand = hand;
  if (!slot) {
    a.radius = min(17, 0.96 + 2.05 * L);
    a.breadth = min(7.4, 0.46 + 0.78 * L);
    a.front = large ? 7.8 : a.kind === 'veilray' ? 5 : 2.06 + 0.25 * L;
    a.mid = 0;
    a.level = large ? 4.65 : 1.94 + 0.34 * L;
    a.angle = -0.14;
  } else {
    const row = (slot - 1) % 6;
    a.radius = large ? 16 : min(13, 2.7 + 2.3 * L + 0.7 * row);
    a.breadth = large ? 7 : 1.45 + min(4, L * 1.2);
    a.front = large ? 9.8 : 4.3 + ((slot * 7) % 5) * 1.19 + Math.floor((slot - 1) / 6) * 3.55;
    a.mid = hand * min((large ? 20 : 25) - a.radius, 2.5 + row * 2.7);
    a.level = large ? 8.6 : 2.6 + ((slot * 7) % 13) * 0.74;
    a.angle = hand * (0.18 + 0.62 * sin(slot * 3.76));
  }
  a.duration = first ? 0 : 2.3 + min(2.7, a.start.length() * 0.1);
  // Lead the crossing by the travel time so a fast dolphin still
  // arrives broadside in the clear opening between the two coral banks.
  if (!slot) a.angle -= (a.duration * a.pace) / a.radius;
  a.elapsed = 0;
}

function advance(a, dt, t) {
  const { radius, breadth, phase, length, hand } = a;
  const pulse = sin(t * 0.71 + phase);
  const pace = a.pace * (1 + 0.11 * pulse + 0.07 * cos(t * 1.5 + phase));
  const arc = hypot(radius * cos(a.angle), breadth * sin(a.angle));
  a.angle += (hand * dt * pace) / max(arc, 0.67 * radius);
  const u = sin(a.angle),
    v = cos(a.angle);
  const rise = min(0.68, 0.046 + 0.17 * length) * (a.upright ? 1.42 : 0.92);
  a.course.set(
    a.mid + radius * u,
    a.level + rise * (0.64 * pulse + 0.36 * sin(t * 0.39 + phase * 2)),
    -a.front - breadth * (1 - v),
  );
  if (a.elapsed < a.duration) {
    a.elapsed += dt;
    a.course.lerp(a.start, 1 - smoothstep(a.elapsed, 0, a.duration));
  }
  if (!a.ready) {
    a.yaw = atan2(hand * radius * v, -hand * breadth * u);
    a.position.copy(a.course);
    a.ready = true;
  }
}

function pose(a, others, index, dt, t) {
  const p = a.course,
    L = a.length;
  const margin = L > 7 ? 3.2 : L * 0.62;
  const bottom = 0.7 + margin,
    top = 15 - margin;
  // Give larger swimmers priority. Check the distance to a neighbour's
  // body axis rather than treating the whole whale as a sphere.
  let lift = 0;
  for (let i = 0; i < index; i++) {
    const b = others[i],
      q = b.position;
    const x = p.x - q.x,
      z = p.z - q.z;
    const sx = sin(b.yaw),
      sz = cos(b.yaw),
      reach = 0.4 * b.length;
    const along = clamp(x * sx + z * sz, -reach, reach);
    const distance = hypot(x - sx * along, z - sz * along);
    const gap = 0.24 + 0.47 * L + (b.upright ? 0.61 : 0.25) * b.length;
    if (distance >= gap + 0.9 || abs(p.y + lift - q.y) > gap) continue;
    const side = a.level < b.level ? -1 : 1;
    const safe = gap * (1 - smoothstep(distance, gap * 0.83, gap + 0.9));
    const offset = q.y + side * safe - p.y;
    if (side * offset > side * lift) lift = offset;
  }
  a.lift = damp(a.lift, lift, 3.2, dt);
  p.y = clamp(p.y + a.lift, bottom, top);
  const dx = p.x - a.position.x,
    dy = p.y - a.position.y,
    dz = p.z - a.position.z;
  const run = hypot(dx, dz);
  if (dt > 0 && run > 0.00001) {
    const rate = L > 7 ? 0.75 : a.upright ? 1.1 : 2.8;
    const spin = clamp(6 * angleGap(atan2(dx, dz) - a.yaw), -rate, rate);
    a.yaw = angleGap(a.yaw + spin * dt);
    a.pitch = damp(a.pitch, clamp(atan2(dy, run), -0.36, 0.36), 5, dt);
    a.turn = damp(a.turn, spin / rate, 4.1, dt);
    a.speed = damp(a.speed, min(2.8 * a.pace, hypot(run, dy) / dt), 4, dt);
  }
  a.position.copy(p);
  a.root.rotation.set(a.upright ? 0.09 * sin(t + a.phase) : -a.pitch, a.yaw, 0.17 * a.turn, 'YXZ');
  a.exposure = (a.slot ? 0.28 : 0.58) * (0.77 + 0.23 * sin(a.phase + t * 1.67));
  if (alienSpecies[a.kind])
    a.social = (a.slot === 0 ? 0.7 : 0.32) * (0.74 + 0.26 * sin(t * 2.65 + a.phase));
  a.rig.animate(dt, t, a);
}

export function tankLife(scene) {
  const animals = [];
  let roster = [],
    priority = [];
  function focus(id) {
    const index = roster.findIndex((r) => r.id === id);
    if (index < 0) return null;
    const visible = roster.slice(0, limit);
    if (index >= limit) visible[limit - 1] = roster[index];
    const keep = new Map(animals.map((a) => [a.id, a]));
    animals.length = 0;
    for (const r of visible) {
      animals.push(keep.get(r.id) || occupant(r, scene));
      keep.delete(r.id);
    }
    for (const old of keep.values()) old.rig.dispose();
    const selected = animals.find((a) => a.id === id);
    // Swap the two affected lanes. Leave other animals undisturbed when
    // browsing quickly or selecting someone in the overflow roster.
    const slots = new Set(Array.from({ length: limit - 1 }, (_, i) => i + 1));
    for (const a of animals) if (a !== selected && a.slot) slots.delete(a.slot);
    lane(selected, 0);
    const vacant = slots.values();
    for (const a of animals) if (a !== selected && !a.slot) lane(a, vacant.next().value);
    priority = animals.slice().sort((a, b) => b.length - a.length);
    update(0, clock);
    return selected;
  }
  let clock = 0;
  function update(dt, t) {
    clock = t;
    for (const a of animals) advance(a, dt, t);
    for (let i = 0; i < priority.length; i++) pose(priority[i], priority, i, dt, t);
  }
  function dispose() {
    for (const a of animals) a.rig.dispose();
    animals.length = priority.length = 0;
    roster = [];
  }
  return {
    animals,
    update,
    focus,
    dispose,
    set(records, selectedId) {
      if (!records.length) return dispose();
      roster = records.slice();
      return focus(roster.some((r) => r.id === selectedId) ? selectedId : roster[0].id);
    },
  };
}
