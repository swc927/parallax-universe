import { Vector3, MathUtils } from 'three';
const { sin, cos, atan2, hypot, min, max, abs, PI } = Math;
const { clamp, damp } = MathUtils;
const up = new Vector3(0, 1, 0);
const hull = Array.from({ length: 8 }, (_, i) => [
  sin((i * PI) / 4) * 1.86,
  cos((i * PI) / 4) * 1.86,
]);

// Local coordinates stay small enough for single-precision mesh and shadow
// transforms. Keep total displacement in JS doubles for the surface chart.
export function oceanDrive(floor, shift, initial = new Vector3()) {
  const position = new Vector3(0, -0.38, 0);
  const offset = new Vector3(),
    velocity = initial.clone(),
    command = new Vector3(),
    desired = new Vector3();
  velocity.y = -3.3;
  let chase = 0;
  let dive = true,
    ascending = false,
    path = 0;
  const pilot = {
    position,
    offset,
    velocity,
    command,
    get range() {
      return path;
    },
    get ascending() {
      return ascending;
    },
    get surfaced() {
      return position.y >= 0.18;
    },
    get depth() {
      return max(0, -position.y);
    },
    get speed() {
      return velocity.length();
    },
    get clearance() {
      return position.y - floor(position.x, position.z);
    },
    surface() {
      ascending = true;
      dive = false;
    },
    brake() {
      velocity.setScalar(0);
      command.setScalar(0);
      dive = ascending = false;
    },
    step(seconds, yaw, axes, fast, gain = 1, track = null) {
      if (!seconds) return yaw;
      const pace = (fast ? 23 : 8.6) * gain;
      // Preserve manual steering while adjusting depth. A tap on the dive
      // control continues below the prop wash, then engages depth hold.
      if (axes.y > 0) dive = false;
      if (axes.y < 0) ascending = false;
      if (position.y < -5.1) dive = false;
      command.copy(axes).clampLength(0, 1);
      desired.copy(command).multiplyScalar(pace).applyAxisAngle(up, yaw);
      desired.y *= 0.58;
      if (track && !ascending) {
        const delta = track.root.position.clone().sub(position);
        const goal = atan2(-delta.x, -delta.z);
        yaw += clamp(atan2(sin(goal - yaw), cos(goal - yaw)), -1.9 * seconds, 1.9 * seconds);
        const dist = hypot(delta.x, delta.z),
          trail = track.length * 0.58 + 3.2;
        const paceTo = clamp((dist - trail) * 1.55, 0, pace);
        desired.set(
          (delta.x / max(0.01, dist)) * paceTo,
          clamp((delta.y + 0.55) * 1.25, -5, 5),
          (delta.z / max(0.01, dist)) * paceTo,
        );
        command.z = -paceTo / pace;
      }
      if (ascending) desired.y = clamp(3 - position.y, 3.9, 13);
      if (dive) desired.y = min(desired.y, -4.45);
      const n = max(1, Math.ceil((max(velocity.length(), desired.length()) * seconds) / 0.5));
      const dt = seconds / n;
      for (let k = 0; k < n; k++) {
        velocity.lerp(desired, 1 - Math.exp(-dt * 5.6));
        const dx = velocity.x * dt,
          dz = velocity.z * dt;
        const x = position.x + dx,
          z = position.z + dz;
        let bottom = floor(x, z);
        for (const [a, b] of hull) bottom = max(bottom, floor(x + a, z + b));
        const rise = bottom + 1.12;
        const target = position.y + velocity.y * dt;
        if (target < rise) velocity.y = max(0, velocity.y);
        position.y = min(0.23, max(target, rise));
        position.x = x;
        position.z = z;
        path += hypot(dx, dz);
        if (abs(x) > 1024 || abs(z) > 1024) {
          const sx = -Math.round(x / 512) * 512,
            sz = -Math.round(z / 512) * 512;
          shift(sx, sz);
          position.x += sx;
          position.z += sz;
          offset.x -= sx;
          offset.z -= sz;
        }
      }
      if (velocity.lengthSq() < 0.0001) velocity.setScalar(0);
      return yaw;
    },
    pose(ship, cam, yaw, pitch, first, t, model, dt, zoom = 1, track = null) {
      const p = position;
      ship.position.copy(p);
      ship.rotation.set(
        command.z * 0.088 - clamp(velocity.y * 0.024, -0.23, 0.23),
        yaw,
        -0.175 * command.x,
        'YXZ',
      );
      ship.visible = !first;
      chase = damp(chase, track ? 1 : 0, 4.6, dt);
      cam.rotation.set(pitch, yaw, 0, 'YXZ');
      if (first) {
        cam.position.copy(p);
        cam.position.y += 0.44;
      } else {
        const back = (cam.aspect < 0.93 ? 9.55 : 7.2) * zoom;
        const aim = new Vector3(0, 0.68, -5.2).applyQuaternion(cam.quaternion).add(p);
        cam.position.set(0, 1.56, back).applyQuaternion(cam.quaternion).add(p);
        // Shift to one side so that a slower animal remains visible
        // above the rim of the saucer as the gap closes.
        if (chase > 0.001) {
          const side = new Vector3(
            (cam.aspect < 0.9 ? 1.6 : 3.4) * chase,
            2.1 * chase,
            0,
          ).applyAxisAngle(up, yaw);
          cam.position.add(side);
          aim.y += chase * 0.32;
          if (track) aim.lerp(track.position, chase * 0.65);
        }
        // Shorten the chase boom when a reef crest lies between eye and hull.
        for (let i = 1; i <= 14; i++) {
          const u = i / 14;
          const x = p.x + (cam.position.x - p.x) * u,
            z = p.z + (cam.position.z - p.z) * u;
          const top = floor(x, z) + 0.55;
          if (p.y + (cam.position.y - p.y) * u < top)
            cam.position.y = max(cam.position.y, p.y + (top - p.y) / u);
        }
        cam.position.y = min(-0.18, cam.position.y);
        if (cam.position.distanceToSquared(p) < 8.5) {
          cam.position.x += sin(yaw) * 2.2;
          cam.position.z += cos(yaw) * 2.2;
        }
        cam.lookAt(aim);
      }
      cam.position.y = min(-0.13, cam.position.y);
      const goal = (cam.aspect < 0.87 ? 76 : 63) + min(6, velocity.length() * 0.21);
      cam.fov = damp(cam.fov, goal, 5.5, dt);
      cam.updateProjectionMatrix();
    },
  };
  return pilot;
}
