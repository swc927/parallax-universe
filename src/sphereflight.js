import { Vector3, Quaternion, MathUtils } from 'three';
const { sin, cos, atan2, hypot, PI } = Math;
const degree = PI / 180;
const tau = 2 * PI;
const wrap = (degrees) => ((degrees % 360) + 360) % 360;
const V = (...xyz) => new Vector3(...xyz);

// The pads are illustrative reference points on the display maps. Longitudes
// increase eastward. The central meridian of a Three sphere points along +X.
export function surfaceFrame(b, era) {
  const [lat, lon] =
    b.i === 0
      ? era === 'jehol'
        ? [41.55, 120.4]
        : era === 'lake'
          ? [47.6, 8.1]
          : [31.2, 121.45]
      : {
          moon: [14.7, 20.6],
          mercury: [29.5, 162],
          venus: [-18, 91],
          mars: [-10, -67],
          jupiter: [-20, 122],
          saturn: [31, -42],
          uranus: [-33, -145],
          neptune: [5, 63],
          proximab: [-7, 91],
          trappiste: [33, -63],
        }[b.id] || [0, 0];
  return { lat, lon, heading: 0 };
}

export function radial({ lat, lon }) {
  const p = lat * degree,
    l = lon * degree;
  return V(cos(p) * cos(l), sin(p), -cos(p) * sin(l));
}
const easterly = (l) => V(-sin(l), 0, -cos(l));
function basis(frame) {
  const up = radial(frame);
  const east = easterly(frame.lon * degree);
  const nose = up
    .clone()
    .cross(east)
    .applyAxisAngle(up, -(frame.heading || 0) * degree);
  return { up, nose };
}

export function readFrame(up, nose) {
  const l = atan2(-up.z, up.x);
  const east = easterly(l);
  const north = up.clone().cross(east);
  return {
    lat: atan2(up.y, hypot(up.x, up.z)) / degree,
    lon: l / degree,
    heading: wrap(atan2(nose.dot(east), nose.dot(north)) / degree),
  };
}

// Follow the exponential map of the tangent plane at the site's origin.
// x and z are local metres. The yaw is relative to the transported heading.
export function offsetFrame(b, origin, x, z, yaw = 0) {
  const { up, nose } = basis(origin);
  const length = hypot(x, z);
  if (length) {
    const movement = nose.clone().cross(up).multiplyScalar(x).addScaledVector(nose, -z);
    const axis = up.clone().cross(movement).normalize();
    const q = new Quaternion().setFromAxisAngle(axis, length / (1000 * b.r));
    up.applyQuaternion(q);
    nose.applyQuaternion(q);
  }
  return readFrame(up, nose.applyAxisAngle(up, yaw));
}

// Inverse on the shortest arc. At an exact antipode many arcs are valid;
// choose the one continuing along the original heading.
export function relativeFrame(b, origin, location) {
  const { up, nose } = basis(origin),
    target = basis(location);
  const right = nose.clone().cross(up);
  const axis = up.clone().cross(target.up);
  const arc = atan2(axis.length(), up.dot(target.up));
  if (axis.lengthSq() < 1e-26) axis.crossVectors(up, nose);
  axis.normalize();
  const vector = axis
    .clone()
    .cross(up)
    .multiplyScalar(arc * 1000 * b.r);
  target.nose.applyAxisAngle(axis, -arc);
  return {
    x: vector.dot(right),
    z: -vector.dot(nose),
    yaw: atan2(-target.nose.dot(right), target.nose.dot(nose)),
  };
}

// The navigation state never passes through latitude/longitude during
// integration. Rotating both radius and tangent about one great-circle axis
// parallel transports the ship over the poles without reversing the controls.
export function sphericalPilot(frame) {
  const { up, nose } = basis(frame);
  const right = V(),
    move = V(),
    axis = V(),
    q = new Quaternion();
  const pilot = {
    up,
    nose,
    right,
    speed: 0,
    distance: 0,
    steering: 0,
    target: null,
    frame: () => readFrame(up, nose),
    stop() {
      pilot.speed = 0;
      pilot.target = null;
      pilot.steering = 0;
    },
    flyTo(point) {
      pilot.target = point.clone().normalize();
    },
    turn(angle) {
      if (!angle) return;
      pilot.target = null;
      nose.applyAxisAngle(up, angle).normalize();
      right.crossVectors(nose, up);
    },
    step(dt, { steer = 0, x = 0, z = 0, fast = false, gain = 1, brake = false } = {}) {
      if (!dt) return;
      if (brake) {
        pilot.stop();
        return;
      }
      pilot.turn(steer * dt * 1.35);
      const throttle = Math.min(1, hypot(x, z));
      if (throttle) pilot.target = null;
      const cruise = (tau / 40) * gain * (fast ? 3 : 1);
      let angle;
      if (pilot.target) {
        move.copy(pilot.target).addScaledVector(up, -up.dot(pilot.target));
        const remaining = atan2(move.length(), up.dot(pilot.target));
        if (remaining < 1e-9) {
          pilot.stop();
          return;
        }
        if (move.lengthSq() < 1e-26) move.copy(nose);
        move.normalize();
        const delta = atan2(move.dot(right), move.dot(nose));
        const turn = MathUtils.clamp(delta, -dt * 3.4, dt * 3.4);
        nose.applyAxisAngle(up, -turn);
        pilot.steering = turn / (dt * 3.4);
        angle = Math.min(
          remaining,
          dt * Math.min(cruise, Math.sqrt(remaining * cruise * 3)) * Math.max(0, cos(delta)),
        );
        pilot.speed = angle / dt;
        if (angle >= remaining) pilot.stop();
      } else {
        move.copy(right).multiplyScalar(x).addScaledVector(nose, -z).normalize();
        pilot.speed = throttle * cruise;
        pilot.steering = x - steer;
        angle = pilot.speed * dt;
      }
      if (angle > 0) {
        axis.crossVectors(up, move).normalize();
        q.setFromAxisAngle(axis, angle);
        up.applyQuaternion(q).normalize();
        nose.applyQuaternion(q);
        pilot.distance += angle;
      }
      right.crossVectors(nose, up).normalize();
      nose.crossVectors(up, right).normalize();
    },
  };
  right.crossVectors(nose, up);
  return pilot;
}
