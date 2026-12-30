import { Vector3, Quaternion, MathUtils } from 'three';
const { clamp, smoothstep } = MathUtils;

// A pilot can select a different target at any time. The suggested tour
// continues past the Moon, then goes out through the planets and nearby stars.
const itinerary = [
  'earth',
  'moon',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
  'mercury',
  'venus',
  'sun',
  'proxima',
  'proximab',
  'sirius',
  'trappist',
  'trappiste',
  'orion',
  'sgr',
  'andromeda',
];
export function nextStop(from, bodies) {
  return bodies[itinerary[(itinerary.indexOf(from.id) + 1) % itinerary.length]];
}
export function flightTime(km, performance = 1) {
  return clamp(5.5 + 1.05 * Math.log10(1 + km / 360000), 5.5, 12.2) / Math.sqrt(performance);
}
function safePass(p, from, direction, body) {
  // Bend smoothly around solid bodies. Choose the near side using the
  // perpendicular from the centre to the nominal flight line.
  const radius = body.r * (body.id === 'sgr' ? 2 : 1.24);
  const v = p.clone().sub(body.pos);
  if (v.lengthSq() > 4 * radius * radius) return;
  const axial = v.dot(direction);
  const offset = v.clone().addScaledVector(direction, -axial);
  let length = offset.length();
  if (length >= radius || Math.abs(axial) >= radius * 1.65) return;
  if (length < 0.001) {
    offset.crossVectors(
      direction,
      Math.abs(direction.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0),
    );
  }
  const blend =
    (1 - smoothstep(Math.abs(axial), 0.6 * radius, 1.65 * radius)) *
    smoothstep(p.distanceTo(from), 0, radius * 0.55);
  p.addScaledVector(offset.normalize(), (radius - length) * blend);
}

// Account for the tremendous difference between the scale of a world and
// the empty space between planets. Interpolate in log-odds distance. Evaluate
// the final half relative to the moving target to retain local precision.
export function transfer(from, to, position, performance, sky) {
  const start = position.clone().sub(from.pos),
    initial = position.distanceTo(to.pos);
  const duration = flightTime(initial, performance);
  const shell = Math.min(
    to.r *
      (to.id === 'sgr' ? 7.6 : to.id === 'saturn' ? 4.6 : to.deep ? 3.4 : to.star ? 3.15 : 2.6),
    initial,
  );
  let elapsed = 0;
  const track = {
    to,
    from,
    duration,
    elapsed,
    fraction: 0,
    remaining: duration,
    done: false,
    advance(dt, position, velocity, sun, fast = false) {
      if (dt <= 0 || track.done) return;
      const factor = fast ? 2.25 : 1;
      elapsed = Math.min(duration, elapsed + dt * factor);
      const u = elapsed / duration;
      track.elapsed = elapsed;
      track.fraction = u;
      track.remaining = (duration - elapsed) / factor;
      const source = from.pos.clone().add(start);
      const vector = to.pos.clone().sub(source);
      const distance = vector.length();
      const dir = vector.normalize();
      const length = Math.max(0, distance - shell);
      const a = Math.max(1, Math.min(length * 0.2, Math.max(from.r, start.length() * 0.33)));
      const b = Math.max(1, Math.min(length * 0.2, shell * 0.48));
      const k = MathUtils.lerp(-Math.log1p(length / a), Math.log1p(length / b), u);
      const out = Math.max(0, (length + a + b) / (1 + Math.exp(-k)) - a);
      const left = Math.max(0, (length + a + b) / (1 + Math.exp(k)) - b);
      const previous = position.clone();
      if (k < 0) position.copy(source).addScaledVector(dir, out);
      else position.copy(to.pos).addScaledVector(dir, -(shell + left));
      // Curve onto the lit side as the planet grows in the windscreen.
      if (!to.deep && !to.star && left < 14 * shell) {
        const back = dir.clone().negate();
        const side = back.clone().addScaledVector(sun, -back.dot(sun));
        if (side.lengthSq() < 1e-9)
          side.crossVectors(
            sun,
            Math.abs(sun.y) < 0.8 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0),
          );
        const end = side.normalize().addScaledVector(sun, 0.58).normalize();
        const bend = new Quaternion().setFromUnitVectors(back, end);
        const weight =
          (1 - smoothstep(left / shell, 0, 14)) *
          smoothstep(out, 0, Math.min(length * 0.45, shell * 2));
        back.applyQuaternion(new Quaternion().slerp(bend, weight));
        position.copy(to.pos).addScaledVector(back, shell + left);
      }
      for (const body of sky) {
        if (body !== to && (!body.deep || body.id === 'sgr')) safePass(position, source, dir, body);
      }
      velocity.subVectors(position, previous).divideScalar(dt);
      if (u >= 1) {
        track.done = true;
        velocity.setScalar(0);
      }
    },
  };
  return track;
}
