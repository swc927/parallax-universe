import { Vector3, Quaternion, MathUtils } from 'three';
import { readFrame } from './sphereflight.js';

// A contact is measured on the rotating body, not on an axis fixed to
// the orbital scene. The sphere texture has its central meridian at +X.
export function contactFrame(body, position, direction, cameraUp, sunlight) {
  const inverse = body.disk.getWorldQuaternion(new Quaternion()).invert();
  const up = position.clone().sub(body.pos).normalize().applyQuaternion(inverse);
  const tangent = direction.clone().applyQuaternion(inverse).projectOnPlane(up);
  if (tangent.lengthSq() < 0.0025)
    tangent.copy(cameraUp).applyQuaternion(inverse).projectOnPlane(up);
  if (tangent.lengthSq() < 1e-10) {
    tangent.set(0, 1, 0).projectOnPlane(up);
    if (tangent.lengthSq() < 1e-10) tangent.set(1, 0, 0);
  }
  const frame = readFrame(up, tangent.normalize());
  const sun = sunlight.clone().normalize().applyQuaternion(inverse);
  const daylight = up.dot(sun);
  const arc = Math.acos(MathUtils.clamp(daylight, -1, 1)) / (2 * Math.PI);
  const morning = up.clone().cross(sun).y > 0;
  const phase = 0.5 + (morning ? -arc : arc);
  return { frame, phase: phase % 1, daylight };
}

// Prefer the collision course over automatic guidance to an object that
// happens to be visible beyond the target world.
export function intersectsWorld(body, position, direction) {
  if (!body.site) return false;
  const gap = body.pos.clone().sub(position);
  const along = gap.dot(direction);
  return along > 0 && gap.addScaledVector(direction, -along).lengthSq() <= body.r * body.r;
}

// Remain in flight if the approaching point is wet, occupied or too steep.
// Cloud platforms are centred under the approach. The surrounding surface
// is air, so local landing checks continue to reject off-platform landings.
export function beginDescent(site, x, z, heading, reduced) {
  const pilot = site.local;
  site.prepare(x, z);
  const water = site.isWater(x, z);
  const floor = site.b.giant
    ? 0
    : Math.max(site.b.i === 0 || site.openWater ? -1.15 : -Infinity, site.H(x, z));
  const height = (reduced ? 8 : 49) + site.clearance(x, z);
  pilot.anchor.set(x, floor + 0.61 + height, z);
  pilot.start();
  pilot.hdg = heading;
  pilot.height = height;
  pilot.altitude = water ? 3.8 : 5;
  const issue = water ? 'Water' : pilot.descend();
  return { water, landing: !issue, height };
}

export function throughView(cam) {
  return new Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
}
