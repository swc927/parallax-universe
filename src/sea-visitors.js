import { MathUtils, Vector3 } from 'three';
import { alienSpecies, homeSea } from './xeno.js';
import { incidentLight } from './deep-life.js';

const { sin, cos, atan2, min, max } = Math;
const { smoothstep, clamp, damp, lerp } = MathUtils;
const wrap = (angle) => atan2(sin(angle), cos(angle));

// Game responses, not observed off-world behaviour. Swimming speed, depth
// preference in cold water (+ is up), in warm water, then activity labels.
const behaviour = {
  veilray: [
    1.08,
    -2.4,
    -4.4,
    'Gliding under ice',
    'Seeking cooler depths',
    'Fanning luminous wings',
  ],
  glassfin: [
    1.47,
    2.6,
    -2.1,
    'Riding the cold front',
    'Avoiding warm shallows',
    'Rippling through the reef',
  ],
  crown: [
    0.72,
    3.2,
    -2.8,
    'Opening its crown',
    'Folding below the swell',
    'Turning in the current',
  ],
  sail: [
    1.34,
    -4.6,
    3.2,
    'Diving below the shelf',
    'Spreading solar fins',
    'Coasting on warm currents',
  ],
  ember: [
    0.94,
    -3.6,
    1.8,
    'Curling near the seabed',
    'Surfing a warm plume',
    'Undulating over the sand',
  ],
  orchid: [1.67, -2.5, 2.3, 'Hiding beneath ice', 'Flashing in the sun', 'Skimming the reef'],
  whale: [1.38, -5, 3.4, 'Sounding below the ice', 'Rising in warm water', 'Gliding in broad arcs'],
  dolphin: [
    2.15,
    3.8,
    -4,
    'Racing under the ice',
    'Diving through the swell',
    'Riding the current',
  ],
  shark: [
    1.3,
    -3.4,
    2.5,
    'Diving for darker water',
    'Following a warm front',
    'Patrolling the shelf',
  ],
  turtle: [
    0.46,
    2.4,
    -2.6,
    'Paddling up to the ice',
    'Seeking cooler water',
    'Coasting between strokes',
  ],
  jelly: [
    0.3,
    2.2,
    -2.2,
    'Flashing under the ice',
    'Sinking out of the glow',
    'Pulsing in the current',
  ],
  angler: [0.45, 1.9, -2.4, 'Luring near the ice', 'Hiding from the red sun', 'Waving its lure'],
  squid: [0.6, -2.8, 2.6, 'Jetting below the ice', 'Riding a thermal plume', 'Gliding on its fins'],
  lanternfish: [
    0.74,
    2.5,
    -3.1,
    'Flashing in cold water',
    'Darting out of the sun',
    'Twinkling in the dark',
  ],
  cucumber: [
    0.33,
    -1.6,
    1.9,
    'Rolling into cold water',
    'Buoyed by a warm plume',
    'Drifting with the tide',
  ],
  amphipod: [
    0.55,
    2,
    -2.4,
    'Darting up to the ice',
    'Diving out of the glare',
    'Searching for food',
  ],
  drifter: [
    0.34,
    -2,
    2.4,
    'Pulsing below the ice',
    'Flaring in the updraft',
    'Drifting in slow loops',
  ],
  clownfish: [
    0.37,
    -1.8,
    1.9,
    'Sheltering below the ice',
    'Darting into a warm eddy',
    'Seeking shelter',
  ],
  bluetang: [
    0.63,
    2.2,
    -2,
    'Climbing the ice shelf',
    'Diving under the swell',
    'Sweeping over the reef',
  ],
  butterflyfish: [
    0.46,
    -1.7,
    2.1,
    'Gliding below the ice',
    'Rising toward the light',
    'Picking through the reef',
  ],
  yellowtang: [
    0.57,
    2.4,
    -1.8,
    'Exploring the ice edge',
    'Turning from the glare',
    'Grazing along the reef',
  ],
  anthias: [
    0.51,
    -1.9,
    2,
    'Dipping below the ice',
    'Riding the warm updraft',
    'Hovering in the current',
  ],
};

const away = new Vector3(),
  course = new Vector3(),
  fromHome = new Vector3();

// Ellipsoid support along a contact normal. A whale needs much more
// clearance off its flukes than it does when swimming side by side.
function extent(a, n) {
  if (a.kind === 'jelly' || a.kind === 'drifter') return a.length * 0.49;
  const yaw = a.yaw ?? a.root.rotation.y;
  const pitch = a.pitch || 0;
  const dot = (n.x * sin(yaw) + n.z * cos(yaw)) * cos(pitch) + n.y * sin(pitch);
  if (a.kind === 'veilray') {
    const lateral = n.x * cos(yaw) - n.z * sin(yaw);
    return a.length * Math.sqrt(0.14 + 0.1 * dot * dot + 0.25 * lateral * lateral);
  }
  if (a.kind === 'crown' || a.kind === 'sail') return a.length * 0.44;
  const width = a.kind === 'whale' ? 0.17 : a.length > 2 ? 0.22 : 0.33;
  return a.length * Math.sqrt(width * width + (0.25 - width * width) * dot * dot);
}

function makeRoom(a, visitors, dt) {
  for (const b of visitors.values()) {
    if (b === a || !b.root.visible) continue;
    const critical = 1.7 + 0.5 * (a.length + b.length);
    const d2 = a.position.distanceToSquared(b.position);
    if (d2 >= critical * critical) continue;
    const d = Math.sqrt(d2);
    if (d < 0.001) away.set(a.id < b.id ? -1 : 1, 0, 0);
    else away.subVectors(a.position, b.position).divideScalar(d);
    const gap = extent(a, away) + extent(b, away) + 0.13;
    const influence = 1 - smoothstep(d, gap, gap + 1.5);
    // The smaller animal yields more. Limit corrections per frame so
    // meeting two neighbours does not launch the swimmer across the tank.
    const share = b.length / (a.length + b.length);
    course.addScaledVector(away, (0.8 + 2.2 * share) * influence);
    if (d < gap) a.position.addScaledVector(away, min(5 * dt, (gap - d) * share));
  }
}

export function visitorMotion(a, world, dt, t, ship, floor, beam, visitors) {
  const { kind, length, position: p, home } = a;
  const [cruise, cold, warm, iceAction, sunAction, settled] = behaviour[kind];
  const ice = world === 'trappiste',
    red = world === 'proximab';
  const alien = alienSpecies[kind],
    native = homeSea(a) === world;
  const upright = kind === 'jelly' || kind === 'drifter';
  const whale = kind === 'whale';
  const phase = a.seed * 2.39996;
  const hand = (sin(phase) < 0 ? -1 : 1) * (red ? -1 : 1);
  a.age += dt;
  const age = a.age;
  const inspect = 1 - smoothstep(age, 0.65, 1.55);
  const adapt = ice || red ? 1 - smoothstep(age, 7, 13) : 0;
  // Preserve orientation during the transfer out of the light column.
  a.yaw ??= a.root.rotation.y;
  const distance = away.subVectors(p, ship).length();
  away.normalize();
  const clearance = 2.32 + extent(a, away);
  // Follow sits 3.2 + 0.58 lengths behind the swimmer. Keep the pilot
  // outside its startle zone while coasting in that position.
  const near = 1 - smoothstep(distance, clearance, clearance + 0.86 + 0.17 * length);
  const light = incidentLight(p, beam, floor);
  a.exposure = damp(a.exposure || 0, light, 5, dt);
  const escape = max(near, smoothstep(a.exposure, 0.03, 0.66));
  const stress = max(escape, adapt * (0.78 - 0.25 * inspect), 0.52 * inspect);
  a.alert = damp(a.alert || 0, stress, stress > (a.alert || 0) ? 5 : 1.35, dt);
  a.reaction =
    near > 0.48
      ? 'Veering from the hull'
      : a.exposure > 0.1
        ? upright
          ? 'Flashing in the beam'
          : 'Turning from the beam'
        : age < 1.25
          ? ice
            ? 'Testing icy currents'
            : red
              ? 'Sensing a warm updraft'
              : alien
                ? 'Testing Earth currents'
                : 'Back in home waters'
          : adapt > 0.12
            ? ice
              ? iceAction
              : sunAction
            : settled;

  const meeting = a.encounter;
  const bond = meeting ? smoothstep(age, 0.65, 2.6) * (1 - escape) : 0;
  if (escape < 0.12) {
    if (age > 4 && meeting) a.reaction = meeting.message;
    else if (alien && native && age < 1.25) a.reaction = 'Back in home waters';
    else if (alien && world === 'earth' && age > 1.25 && age < 4)
      a.reaction = alien.world === 'trappiste' ? 'Diving for cool water' : 'Rising toward sunlight';
  }
  const drift = phase + age * (kind === 'dolphin' ? 1.3 : 0.63);
  const radius = clamp(2.3 + cruise * 2 + length * 0.48, 2.4, 9.7);
  const radial = fromHome.subVectors(p, home).setY(0).length();
  // Follow the tangent of a small territory. Fold back before reaching
  // the limit even if the beam is held continuously on one individual.
  const bias = clamp((radius - radial) * 0.6, -1.8, 0.8);
  if (radial < 0.25 || age < 1.7) course.set(sin(a.yaw), 0, cos(a.yaw));
  else
    course
      .set(hand * fromHome.z + bias * fromHome.x, 0, -hand * fromHome.x + bias * fromHome.z)
      .normalize();
  if (bond > 0) {
    course.lerp(fromHome.subVectors(meeting.goal, p).setY(0).normalize(), bond);
    fromHome.subVectors(p, home).setY(0);
  }
  if (escape > 0.01) {
    course.x += escape * (2.4 * away.x + hand * away.z);
    course.z += escape * (2.4 * away.z - hand * away.x);
  }
  if (visitors?.size > 1) makeRoom(a, visitors, dt);
  course.lerp(fromHome.normalize().negate(), smoothstep(radial, 10, 13.25));
  const demand = wrap(atan2(course.x, course.z) - a.yaw);
  const limit = (whale ? 0.55 : upright ? 1.24 : 2.15) * (1 + 0.35 * escape);
  const rate = clamp(demand * 2.75, -limit, limit);
  a.yaw = wrap(a.yaw + rate * dt);
  a.turn = damp(a.turn || 0, rate / limit, 5, dt);
  const adaptation = ice ? cold : red ? warm : 0;
  const earthDrift =
    world === 'earth' && alien
      ? (alien.world === 'trappiste' ? -3.7 : 2.4) * (1 - smoothstep(age, 5, 11))
      : 0;
  const wave = (kind === 'dolphin' ? 1.65 : upright ? 0.89 : 0.55) * sin(drift);
  const height = alien
    ? length * ({ veilray: 0.4, crown: 0.44, sail: 0.4 }[kind] ?? 0.32)
    : upright
      ? length * 0.55 + 0.14
      : whale
        ? 1.84
        : max(0.21, length * 0.245);
  const ahead = length * 0.5 + cruise * 1.3;
  const slope = floor(p.x + sin(a.yaw) * ahead, p.z + cos(a.yaw) * ahead);
  const targetY = max(
    slope + height + 0.4,
    lerp(home.y + earthDrift + adaptation * adapt + wave, meeting?.goal.y ?? p.y, bond * 0.9) +
      (upright ? 1 : -1) * escape +
      clamp(course.y, -1, 1),
  );
  const pitch = clamp(
    (targetY - p.y) / max(1.5, cruise * 1.2),
    whale ? -0.35 : -0.7,
    whale ? 0.35 : 0.7,
  );
  a.pitch = damp(a.pitch || 0, pitch * (1 - 0.6 * inspect), 2.5, dt);
  const advance = cruise * (1 + 0.16 * sin(drift * 2) + adapt * (red ? 1.08 : 0.65));
  const speed = lerp(
    lerp(advance * (1 - 0.62 * inspect), meeting?.speed ?? advance, bond),
    cruise * 2.55,
    escape,
  );
  a.speed = damp(a.speed || 0, speed, 2.6, dt);
  const step = dt * a.speed;
  const dx = sin(a.yaw),
    dz = cos(a.yaw);
  p.x += dx * cos(a.pitch) * step;
  p.z += dz * cos(a.pitch) * step;
  p.y += sin(a.pitch) * step;
  const gap = away.subVectors(p, ship).length();
  if (gap < clearance && gap > 0.001) p.addScaledVector(away, (clearance - gap) / gap);
  const offset = fromHome.subVectors(p, home).clampLength(0, 15.8);
  p.copy(home).add(offset);
  let ground = floor(p.x, p.z);
  if (length > 2.5) {
    // Sample the flukes and nose as well as the centre of long bodies.
    for (const f of whale ? [-0.48, -0.24, 0.24, 0.48] : [-0.43, 0.43]) {
      ground = max(ground, floor(p.x + dx * f * length, p.z + dz * f * length));
    }
  }
  if (kind === 'veilray') {
    for (const f of [-0.6, -0.3, 0.3, 0.6])
      ground = max(ground, floor(p.x + dz * f * length, p.z - dx * f * length));
  }
  const room = max(0, min(-height - p.y, p.y - ground - height));
  const tilt = Math.asin(min(1, room / (length * 0.5)));
  a.pitch = clamp(a.pitch, -tilt, tilt);
  p.y = clamp(p.y, ground + height, -height);
  const roll = kind === 'cucumber' ? 0.88 : upright ? 0.14 : 0.32;
  a.root.rotation.set(upright ? 0.1 * sin(drift) : -a.pitch, a.yaw, roll * a.turn, 'YXZ');
  if (meeting && ['jelly', 'lanternfish', 'squid', 'drifter', 'angler'].includes(kind)) {
    a.rig.animate(dt, t, { ...a, exposure: max(a.exposure, a.social * 0.7) });
  } else a.rig.animate(dt, t, a);
}
