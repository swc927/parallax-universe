import { Vector3, MathUtils } from 'three';
const up = new Vector3(0, 1, 0),
  { clamp } = MathUtils;
const compass = Array.from({ length: 8 }, (_, i) => [
  Math.cos((i * Math.PI) / 4),
  Math.sin((i * Math.PI) / 4),
]);

// Local metres, distinct from interplanetary kilometres. The same anchor
// persists across landing, walking, boarding and changing vehicles.
export function localPilot(site) {
  const anchor = new Vector3(0, 0.61, 0),
    velocity = new Vector3(),
    command = new Vector3();
  const range = site.city ? 108 : site.b.giant ? 180 : 265;
  const floor = (x, z) =>
    site.b.giant ? 0 : Math.max(site.b.i === 0 ? -1.15 : -Infinity, site.H(x, z));
  const roof = (x, z) => floor(x, z) + site.clearance(x, z);
  const prior = new Vector3();
  const airborne = {
    active: false,
    speed: 0,
    height: 0,
    anchor,
    velocity,
    command,
    altitude: 0,
    hdg: 0.15,
    power: 1,
    bounded: false,
    settling: false,
    start() {
      airborne.active = true;
      airborne.altitude = Math.max(airborne.altitude, 6);
      airborne.bounded = airborne.settling = false;
      velocity.setScalar(0);
    },
    stop() {
      velocity.setScalar(0);
      command.setScalar(0);
      airborne.speed = 0;
    },
    home() {
      anchor.set(0, 0.61, 0);
      airborne.height = airborne.altitude = 0;
      airborne.hdg = 0.15;
      airborne.active = airborne.bounded = airborne.settling = false;
      airborne.stop();
    },
    canStand(x, z) {
      return (
        Math.hypot(x, z) < (site.b.giant ? 26.4 : site.city ? 110 : 315) &&
        !(site.b.i === 0 && site.H(x, z) < -1.3) &&
        site.clearance(x, z) < 0.62
      );
    },
    exit() {
      let best;
      for (const r of [7, 4.5, 3.2, 2.5]) {
        for (const k of [0, 1, -1, 2, -2, 3, -3, 4]) {
          const angle = airborne.hdg + (k * Math.PI) / 4;
          const x = anchor.x + Math.sin(angle) * r,
            z = anchor.z + Math.cos(angle) * r;
          if (!airborne.canStand(x, z)) continue;
          const y = floor(x, z) + 1.67;
          best = { x, z, y, angle };
          if (Math.abs(y - anchor.y - 1.06) < 0.95) break;
        }
        if (best) break;
      }
      const { x, y, z, angle } = best || { x: 0, y: 1.7, z: 7, angle: 0 };
      site.eye.set(x, y, z);
      return angle;
    },
    descend() {
      const { x, z } = anchor;
      if (site.b.giant && Math.hypot(x, z) > 24.1)
        return 'Return above the platform · R for the pad';
      for (const [a, b] of [[0, 0], ...compass]) {
        const q = x + a * 2.1,
          r = z + b * 2.1;
        if (
          site.clearance(q, r) > 0.28 ||
          Math.abs(floor(q, r) - floor(x, z)) > 0.43 ||
          (site.b.i === 0 && site.H(q, r) < -0.98)
        )
          return 'Find clear, level ground · R for the pad';
      }
      airborne.stop();
      airborne.settling = true;
      return '';
    },
    step(dt, yaw, axes, fast, speed) {
      if (!dt) return;
      prior.copy(anchor);
      // Check the swept path even during a boosted pass on a slow GPU.
      const limit = Math.max(velocity.length(), (fast ? 32 : 12) * speed * airborne.power);
      const n = Math.max(1, Math.ceil((dt * limit) / 0.72));
      for (let i = 0; i < n && airborne.active; i++)
        airborne.advance(dt / n, yaw, axes, fast, speed);
      airborne.speed = airborne.active ? anchor.distanceTo(prior) / dt : 0;
    },
    advance(dt, yaw, axes, fast, speed) {
      const { x, z } = anchor;
      const pace = fast ? 32 : 12;
      command.copy(axes).clampLength(0, 1);
      if (airborne.settling) command.setScalar(0);
      const target = command
        .clone()
        .multiplyScalar(pace * speed * airborne.power)
        .applyAxisAngle(up, yaw);
      velocity.lerp(target, 1 - Math.exp(-dt * 6));
      if (velocity.lengthSq() < 0.0001) velocity.setScalar(0);
      const proposed = anchor.clone().addScaledVector(velocity, dt);
      let radius = Math.hypot(proposed.x, proposed.z);
      airborne.bounded = radius >= range;
      if (airborne.bounded) {
        proposed.x *= range / radius;
        proposed.z *= range / radius;
      }
      // Look ahead across the hull footprint. Climb over canopies, masonry
      // and ridges without snapping the camera onto a roof.
      let height = floor(proposed.x, proposed.z);
      if (!airborne.settling) {
        airborne.altitude = clamp(airborne.altitude + velocity.y * dt * 0.55, 1.8, 145);
        let safe = roof(proposed.x, proposed.z);
        for (const [a, b] of compass)
          safe = Math.max(safe, roof(proposed.x + 2.4 * a, proposed.z + 2.4 * b));
        if (safe > anchor.y - 0.86) {
          height = Math.max(height, safe);
          proposed.x = x;
          proposed.z = z;
        } else height = Math.max(height, safe);
        if (site.b.giant && Math.hypot(proposed.x, proposed.z) > 23) height = Math.max(height, 1.6);
      } else airborne.altitude = 0;
      const targetY = 0.61 + height + airborne.altitude;
      const delta = targetY - anchor.y;
      anchor.y += clamp(delta * (1 - Math.exp(-dt * 5.4)), -27 * dt, 32 * dt);
      anchor.x = proposed.x;
      anchor.z = proposed.z;
      airborne.hdg = yaw;
      if (airborne.settling && Math.abs(delta) < 0.055) {
        anchor.y = targetY;
        airborne.active = airborne.settling = false;
        airborne.stop();
      }
      airborne.height = Math.max(0, anchor.y - 0.61 - floor(anchor.x, anchor.z));
    },
    pose(ship, cam, pitch, cockpit, deploy, t) {
      const { x, y, z } = anchor;
      const yaw = airborne.hdg;
      const f = clamp(airborne.height / 1.7, 0, 1);
      ship.position.set(x, y + 0.041 * f * Math.sin(t * 2.1), z);
      ship.rotation.set(command.z * 0.105, yaw, -command.x * 0.19, 'YXZ');
      deploy(1 - f);
      cam.rotation.set(pitch, yaw, 0, 'YXZ');
      if (cockpit) {
        cam.position.copy(anchor);
        cam.position.y += 0.46;
      } else {
        const desired = new Vector3(0, 1.35, cam.aspect < 0.9 ? 10.2 : 7.5).applyQuaternion(
          cam.quaternion,
        );
        cam.position.copy(anchor).add(desired);
        cam.position.y = Math.max(cam.position.y, roof(cam.position.x, cam.position.z) + 1.5);
        const aim = anchor.clone().add(new Vector3(0, 0.38, -3.7).applyQuaternion(cam.quaternion));
        cam.lookAt(aim);
      }
    },
  };
  return airborne;
}
