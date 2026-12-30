import { MathUtils, Vector3 } from 'three';

// Distances are kilometres in the current body's reference frame.
export const ORBIT_RATE = 0.133;
export function orbitSpeed(position, body) {
  return Math.hypot(position.x - body.pos.x, position.z - body.pos.z) * ORBIT_RATE;
}

export function cruiseSpeed(altitude, radius) {
  const base = MathUtils.clamp(altitude * 0.26, radius * 0.036, radius * 1e7);
  // Preserve the original docking speed. Reach full cruise well before the arrival view.
  const cruise = MathUtils.smoothstep(altitude / radius, 0.15, 0.65);
  return base * (1 + 2 * cruise);
}

const target = new Vector3();
const path = new Vector3();
const toward = new Vector3();

function sweep(position, velocity, bodies, touch) {
  let hit;
  let remaining = path.length();
  if (!remaining) return;
  path.divideScalar(remaining);
  for (const body of bodies) {
    if (body.id === 'orion' || body.id === 'andromeda') continue;
    const clearance = body.r * (body.id === 'sgr' ? 1.7 : touch && body.site ? 1 : 1.024);
    const along = toward.subVectors(body.pos, position).dot(path);
    if (along <= 0 || along > remaining + clearance) continue;
    // A segment can cross an entire moon in a single boosted step.
    const lateralSq = toward.addScaledVector(path, -along).lengthSq();
    if (lateralSq >= clearance * clearance) continue;
    const entry = along - Math.sqrt(clearance * clearance - lateralSq);
    if (entry <= remaining) {
      hit = body;
      remaining = Math.max(0, entry);
      velocity.setScalar(0);
    }
  }
  position.addScaledVector(path, remaining);
  return hit;
}

function nearby(position, current, bodies) {
  let nearest = current;
  let rangeSq = position.distanceToSquared(current.pos);
  for (const body of bodies) {
    if (body === current) continue;
    const d = position.distanceToSquared(body.pos);
    if (d < rangeSq && d < 16 * body.r * body.r) {
      nearest = body;
      rangeSq = d;
    }
  }
  return nearest;
}

// Keep elapsed travel time on slower displays. Recheck altitude and collision clearance
// every 1/60 s or less, without rendering extra frames.
export function drive({
  position,
  velocity,
  direction,
  seconds,
  body,
  bodies,
  multiplier,
  onContact,
}) {
  const elapsed = MathUtils.clamp(seconds, 0, 0.25);
  if (!elapsed) return body;
  const steps = Math.ceil(elapsed * 60);
  const dt = elapsed / steps;
  const active = direction.lengthSq() > 0;
  for (let i = 0; i < steps; i++) {
    const altitude = position.distanceTo(body.pos) - body.r;
    target.copy(direction).multiplyScalar(cruiseSpeed(altitude, body.r) * multiplier);
    // Integrate the exponential throttle response over this step, braking faster on release.
    const response = active && target.lengthSq() >= velocity.lengthSq() ? 9 : 18;
    const blend = -Math.expm1(-response * dt);
    path
      .subVectors(velocity, target)
      .multiplyScalar(blend / response)
      .addScaledVector(target, dt);
    velocity.lerp(target, blend);
    if (velocity.lengthSq() < 0.01) velocity.setScalar(0);
    const hit = sweep(position, velocity, bodies, onContact);
    if (hit) {
      if (hit.site && onContact) onContact(hit, path.clone());
      return hit;
    }
    body = nearby(position, body, bodies);
    if (!active && !velocity.lengthSq()) break;
  }
  return body;
}
