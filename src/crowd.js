// The quay and bridge each have their own longitudinal and lateral axes.
// Keep walkers on the paving and deck (including the curved rise), even if
// the most direct path away from the ship would lead into the river.
const { sin, cos, PI, abs, min, max, hypot, atan2 } = Math;
const clip = (x, a, b) => min(b, max(a, x));
const wrap = (a) => atan2(sin(a), cos(a));
const signed = (d, fallback) => (abs(d) > 0.25 ? Math.sign(d) : fallback);

// Ray versus vertical wall prisms. The bridge deck is the walkers' own
// support, so it cannot screen the ship from people standing on it.
function screened(person, ship, walls) {
  const eye = person.y + 1.52 * person.scale;
  const dx = ship.x - person.x,
    dz = ship.z - person.z;
  const dy = ship.y + 0.36 - eye;
  for (const w of walls) {
    if (w.h < min(eye, eye + dy)) continue;
    const x = w.x - person.x,
      z = w.z - person.z;
    if (abs(x) > abs(dx) + w.rx || abs(z) > abs(dz) + w.rz) continue;
    const invX = 1 / (dx || 1e-9),
      invZ = 1 / (dz || 1e-9);
    const a = x * invX,
      b = z * invZ,
      r = w.rx * abs(invX),
      s = w.rz * abs(invZ);
    const near = max(0, a - r, b - s),
      far = min(1, a + r, b + s);
    if (far > near && eye + dy * (dy > 0 ? near : far) < w.h) return true;
  }
  return false;
}

export function pedestrians(blocks, span, stone) {
  const people = [];
  const walls = blocks.filter((q) => !q.deck && q.h > 0.7);
  const edges = blocks.filter(
    (q) => abs(q.x) < 52 + q.rx && q.z + q.rz >= -15 && q.z - q.rz <= -9.45,
  );
  const quay = {
    x: 0,
    z: 0,
    a: 1,
    b: 0,
    low: -48,
    high: 48,
    limit: 24,
    left: -14.61,
    right: -9.79,
  };
  let deck;
  if (span) {
    const [x, , z] = span(0),
      dx = span(1)[0] - x,
      dz = span(1)[2] - z;
    const length = hypot(dx, dz),
      margin = stone ? 1.67 : 2.49;
    deck = {
      x,
      z,
      a: dx / length,
      b: dz / length,
      low: 0.26,
      high: length - 0.26,
      limit: length - 0.26,
      length,
      left: -margin,
      right: margin,
    };
  }
  function place(p) {
    const { x, z, a, b, length } = p.path;
    p.x = x + a * p.u - b * p.v;
    p.z = z + b * p.u + a * p.v;
    p.y = length ? span(p.u / length)[1] + 0.036 : 0.021;
  }
  function open(p, u, v) {
    const path = p.path;
    if (u < path.low || u > path.high || v < path.left || v > path.right) return false;
    if (path === quay) {
      for (const q of edges)
        if (abs(u - q.x) < q.rx + 0.32 && abs(v - q.z) < q.rz + 0.32) return false;
    }
    for (const q of people) {
      if (q === p || q.path !== path) continue;
      if ((u - q.u) ** 2 + (v - q.v) ** 2 < 0.64 ** 2) return false;
    }
    return true;
  }
  function add(i, count, bridge, progress, scale) {
    const path = bridge ? deck : quay,
      side = i % 2 ? -1 : 1;
    const lane = () => (bridge ? side * 0.86 : -11.64 + side * 0.74 + 0.32 * sin(i * 3.49));
    const id = people.length;
    const p = {
      id,
      path,
      scale,
      side,
      direction: side,
      u: bridge ? 0.45 + progress * (path.length - 0.9) : progress * 48 - 24,
      v: lane(),
      lane: lane(),
      walk: 1.12 + 0.17 * sin(i * 6.79),
      sprint: 3.95 + 0.69 * cos(i * 2.34),
      delay: 0.13 + 0.32 * (0.5 + 0.5 * sin(i * 9.02 + 1)),
      phase: i * 0.41,
      alarm: 0,
      notice: 0,
      check: progress * 0.1,
      fleeing: false,
      run: 0,
      stride: 0,
      speed: 0,
      glance: 0,
      look: 0,
      duck: 0,
      yaw: atan2(side * path.a, side * path.b),
      blocked: 0,
      dodge: 0,
      dodgeTime: 0,
    };
    // Avoid pillars, trees and other walkers at the first frame.
    const start = p.u;
    for (let n = 0; n < 150 && !open(p, p.u, p.v); n++) {
      p.u = start + Math.ceil(n / 2) * 0.28 * (n % 2 ? -1 : 1);
      p.v = clip(p.lane + 0.55 * sin(n * 0.72), path.left, path.right);
    }
    place(p);
    people.push(p);
    return p;
  }
  function sense(p, ship, active) {
    p.sees = false;
    if (!ship) return;
    const dx = ship.x - p.x,
      dz = ship.z - p.z;
    const dy = ship.y + 0.34 - p.y - 1.52 * p.scale;
    const dist = hypot(dx, dz, dy);
    const range = active ? 47 : 15.5;
    if (dist > range || dy < -5 || screened(p, ship, walls)) return;
    // A low aircraft can also attract attention from behind.
    const attention = dx * sin(p.yaw) + dz * cos(p.yaw);
    if (!active && dist > 11 && attention < -0.16 * dist && !p.alarm) return;
    p.sees = true;
    p.targetYaw = atan2(dx, dz);
    p.targetPitch = atan2(dy, max(0.1, hypot(dx, dz)));
    const along = -(dx * p.path.a + dz * p.path.b);
    const across = dx * p.path.b - dz * p.path.a;
    if (!p.alarm || abs(along) > 1.2) p.direction = signed(along, p.side);
    p.avoid = clip(across * 0.27, -0.8, 0.8);
  }
  function advance(p, dt, ship, active) {
    p.check -= dt;
    if (p.check <= 0) {
      p.check = 0.09;
      sense(p, ship, active);
    }
    p.alarm = max(0, p.alarm - dt);
    if (p.sees) {
      if (!p.alarm) p.notice = p.delay;
      p.alarm = 1.5 + p.delay * 3.6;
    }
    p.notice = max(0, p.notice - dt);
    const alarm = p.alarm > 0,
      startle = p.notice > 0;
    const path = p.path;
    if (!alarm) {
      // Resume the promenade from the actual last footfall.
      if (p.fleeing) p.direction = -p.direction;
      if (p.u >= path.limit - 0.4) p.direction = -1;
      if (p.u <= (path === quay ? -path.limit : path.low) + 0.4) p.direction = 1;
    }
    p.fleeing = alarm && !startle;
    const dir = p.direction;
    const lane = clip(p.lane + (p.fleeing ? p.avoid : 0), path.left, path.right);
    let lateral = (lane - p.v) * 0.84;
    for (const q of people) {
      if (q === p || q.path !== path) continue;
      const du = (q.u - p.u) * dir,
        dv = p.v - q.v;
      if (du > 0 && du < 2.2 && abs(dv) < 0.85)
        lateral += signed(dv, p.id < q.id ? -1 : 1) * (2.2 - du) * (1 - abs(dv));
    }
    p.dodgeTime = max(0, p.dodgeTime - dt);
    if (p.blocked > 0.65 && !alarm) {
      p.blocked = 0;
      p.direction *= -1;
    }
    if (p.blocked > 0.65 && open(p, p.u + 0.65 * dir, p.v)) p.blocked = 0;
    const idle = p.blocked > 0.65 || startle || (dir > 0 ? path.high - p.u : p.u - path.low) < 0.18;
    const target = idle ? 0 : p.fleeing ? p.sprint : p.walk;
    const pace = p.speed + clip(target - p.speed, -13 * dt, 9 * dt);
    const step = pace * dt;
    const heading = clip(lateral, -0.93, 0.93);
    const dodge = p.dodgeTime ? p.dodge : heading > 0 ? 1 : -1;
    let du = 0,
      dv = 0;
    if (step > 0.0001) {
      // Anticipate a blocked lane before the walker reaches the collider.
      for (const shift of [
        heading,
        0.74 * dodge,
        -0.74 * dodge,
        1.34 * dodge,
        -1.34 * dodge,
        1.57 * dodge,
        -1.57 * dodge,
      ]) {
        const x = dir * cos(shift),
          z = sin(shift);
        if (!open(p, p.u + x * step, p.v + z * step)) continue;
        if (abs(shift) < 1 && !open(p, p.u + x * 0.48, p.v + z * 0.48)) continue;
        if (abs(shift) > 1) {
          p.dodge = Math.sign(shift);
          p.dodgeTime = 0.31;
        }
        du = x * step;
        dv = z * step;
        break;
      }
    }
    if (!idle) p.blocked = abs(du) < step * 0.31 ? p.blocked + dt : 0;
    p.u += du;
    p.v += dv;
    place(p);
    const moved = hypot(du, dv);
    const speed = moved / dt;
    p.speed = speed;
    if (!alarm && !moved && !idle) p.direction *= -1;
    const trapped = alarm && !startle && (idle || speed < 0.08);
    const turn = moved > 0.001 ? clip(dv / moved, -0.85, 0.85) : heading;
    const yaw = trapped
      ? p.targetYaw
      : atan2(dir * path.a - path.b * turn, dir * path.b + path.a * turn);
    p.yaw += clip(wrap(yaw - p.yaw), -dt * 7, dt * 7);
    const look = p.sees && (startle || trapped || cos(p.phase * PI * 0.58) > 0.69);
    const blend = 1 - Math.exp(-dt * 8);
    p.look += blend * ((look ? clip(p.targetPitch, -0.28, 0.86) : 0) - p.look);
    p.glance += blend * ((look ? clip(wrap(p.targetYaw - p.yaw), -1.1, 1.1) : 0) - p.glance);
    p.duck += blend * ((trapped ? 0.74 : startle ? 0.52 : 0) - p.duck);
    p.stride += blend * (min(1, speed / 0.75) - p.stride);
    p.run += blend * (clip((speed - 1.3) / 2, 0, 1) - p.run);
    p.phase += moved / (1.23 + p.run * 1.14) / p.scale;
  }
  function update(dt, state) {
    if (!(dt > 0)) return;
    const ship = state?.craft?.position || state?.local?.anchor;
    const steps = Math.ceil(dt / 0.04);
    for (let n = 0; n < steps; n++)
      for (const p of people) advance(p, dt / steps, ship, !!state?.local?.active);
  }
  return { add, update, people };
}
