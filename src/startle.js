// Local metres. All three species face +X in their own frame. Runners
// remember a last threat, so a fast pass does not switch them off mid-step.
const { cos, sin, hypot, atan2, abs, max, min, exp, PI } = Math;
const wrap = (a) => atan2(sin(a), cos(a));
const clamp = (x, limit) => min(limit, max(-limit, x));
const approach = (x, y, k, dt) => x + (y - x) * (1 - exp(-k * dt));

function inCone(p, y, light) {
  const s = light.position,
    end = light.target.position;
  const dx = p.x - s.x,
    dy = y - s.y,
    dz = p.z - s.z;
  const ax = end.x - s.x,
    ay = end.y - s.y,
    az = end.z - s.z;
  const d = hypot(dx, dy, dz);
  return (
    d < min(90, light.distance || 90) &&
    dx * ax + dy * ay + dz * az > cos(light.angle) * d * hypot(ax, ay, az)
  );
}

function notice(p, offset, state, light, range) {
  const scare = state?.scare,
    ship = state?.craft?.position;
  const y = p.y + offset;
  if (scare?.point && scare.age < 0.72) {
    const { x, y: height, z } = scare.point;
    if (hypot(x - p.x, height - y, z - p.z) < 22) return scare.point;
  }
  if (light && inCone(p, y, light)) return light.position;
  if (!ship) return null;
  const active = state.local?.active || (ship.y > p.y + 1.7 && state.local?.height > 1);
  if (active && hypot(ship.x - p.x, (ship.y - y) * 0.72, ship.z - p.z) < range) return ship;
  if (!active && state.eye && hypot(state.eye.x - p.x, state.eye.y - y, state.eye.z - p.z) < 3.3)
    return state.eye;
  return null;
}

export function nearbyLight(env) {
  return env.children.find((o) => o.isSpotLight && o.visible && o.intensity > 0);
}

function captured(root) {
  if (root.userData.capturing && !root.userData.captured) return true;
  if (!root.userData.captured) return false;
  root.visible = false;
  return true;
}

export function runner(root, H, obstacles, large, index) {
  const p = root.position,
    scale = root.scale.x;
  const range = large ? 14 : 15.2 + 1.15 * cos(index);
  const top = large ? 6.45 : 4.1 + scale * 0.5 + 0.38 * cos(index * 2.2);
  const radius = large ? 0.91 : 0.37 * scale;
  const delay = large ? 0.31 : 0.08 + ((index * 37) % 11) * 0.022;
  const homeX = p.x,
    homeZ = p.z,
    yaw = root.rotation.y;
  const circle =
    !large && index >= 4 ? (index >= 8 ? 0.84 + (index % 4) * 0.13 : index === 4 ? 1.3 : 1.9) : 0;
  const offset = large ? 1.95 : 0.54 * scale;
  root.userData.collectible = {
    label: large ? 'Yutyrannus' : 'Psittacosaurus',
    radius: large ? 3.2 : 0.9 * scale,
    offset,
  };
  const area = {
    x: p.x,
    z: p.z,
    r: large ? 2.2 : 1.35 * scale,
    h: large ? 4.45 : 1.16 * scale,
    root,
  };
  obstacles.push(area);
  const motion = { area, speed: 0, alert: 0, phase: 0, effort: 0, turn: 0, stagger: 0 };
  let lastPulse = null;
  let tx = 0,
    tz = 0,
    alarm = 0,
    rest = 0,
    flinch = 0,
    plan = 0,
    bearing = yaw,
    returning = false;
  // Sample several possible paths ahead of each turn. Reject the lake and
  // cliffs outright. Penalise trunks, other animals and sharp changes of yaw.
  const close = [];
  function steer(ideal, ground) {
    close.length = 0;
    for (const o of obstacles) {
      if (o === area || o.root?.userData.captured || o.root?.userData.capturing) continue;
      if (abs(o.x - p.x) < 9 && abs(o.z - p.z) < 9) close.push(o);
    }
    let best = -Infinity;
    for (let k = 0; k < 16; k++) {
      const a = ideal + (k * PI) / 8,
        dx = cos(a),
        dz = -sin(a);
      let score = 2.6 * cos(a - ideal) + 1.02 * cos(a - root.rotation.y) + 0.34 * cos(a - bearing);
      if (score < best) continue;
      for (let j = 1; j <= 3; j++) {
        const distance = j * (large ? 2 : 1.4);
        const x = p.x + dx * distance,
          z = p.z + dz * distance,
          h = H(x, z);
        if (h < -0.92 || abs(h - ground) > distance * 0.64) score -= 12 / j;
        else score -= (0.28 * abs(h - ground)) / j;
        for (const o of close) {
          const r = radius + (o.root ? o.r * 0.72 : o.r * 0.5);
          if ((x - o.x) ** 2 + (z - o.z) ** 2 < r * r) score -= 3.8 / j;
        }
        if (score < best) break;
      }
      if (score > best) {
        best = score;
        bearing = a;
      }
    }
  }
  motion.step = (dt, t, state, light) => {
    if (captured(root)) return false;
    const threat = notice(p, offset, state, light, range);
    motion.stagger *= exp(-dt * 7);
    if (threat) {
      if (threat === state?.scare?.point && lastPulse !== threat) {
        lastPulse = threat;
        if (hypot(p.x - threat.x, p.z - threat.z) < 6) {
          motion.stagger = 1;
          if (!alarm) flinch = 0.13;
        }
      }
      if (!alarm) {
        if (!flinch && rest <= 0 && !returning) flinch = delay;
        plan = 0;
      }
      alarm = 1.24 + 0.27 * sin(index + 1);
      rest = 4.35 + 0.63 * cos(index);
      tx = threat.x;
      tz = threat.z;
      returning = true;
    } else {
      alarm = max(0, alarm - dt);
      rest = max(0, rest - dt);
    }
    flinch = max(0, flinch - dt);
    motion.alert = approach(motion.alert, alarm ? 1 : rest ? 0.51 : 0, alarm ? 14 : 2, dt);
    const a = t * 0.31 + yaw;
    const hx = homeX + circle * sin(a),
      hz = homeZ + circle * cos(a);
    const dist = hypot(hx - p.x, hz - p.z);
    const guard = state?.local?.active && state.craft?.position;
    const held = guard && hypot(guard.x - hx, (guard.y - p.y) * 0.72, guard.z - hz) < range + 2;
    const flee = alarm > 0;
    const walking = returning && !flee && !rest && !held;
    const ground = H(p.x, p.z);
    let speed = 0;
    if (!returning) {
      if (circle && H(hx, hz) > -0.96 && abs(H(hx, hz) - ground) < 0.18 + dt) {
        p.x = hx;
        p.z = hz;
        root.rotation.y = a;
        speed = 0.31 * circle;
      }
      motion.speed = speed;
    } else {
      const ideal = flee
        ? atan2(tz - p.z, p.x - tx) + sin(index * 2.65) * 0.17
        : atan2(p.z - hz, hx - p.x);
      const atHome = walking && !circle && dist < 0.25;
      if (!flinch && (flee || walking) && !atHome) {
        plan -= dt;
        if (plan <= 0) {
          steer(ideal, ground);
          plan = 0.16;
        }
        const turn = clamp(wrap(bearing - root.rotation.y), dt * (large ? 2.56 : 4.49));
        root.rotation.y += turn;
        const align = max(0.035, cos(bearing - root.rotation.y));
        speed = align * (flee ? top : min(large ? 2.25 : 1.78, dist * 1.54));
        motion.turn = approach(motion.turn, clamp(turn / max(dt, 0.001), 1), 5, dt);
      } else {
        motion.turn = approach(motion.turn, 0, 5, dt);
        plan = 0;
      }
      motion.speed = approach(motion.speed, speed, large ? 4.5 : 6, dt);
      const stride = motion.speed * dt;
      const x = p.x + stride * cos(root.rotation.y),
        z = p.z - stride * sin(root.rotation.y);
      const h = H(x, z);
      if (h >= -0.96 && abs(h - ground) < 0.14 + stride * 0.72) {
        p.x = x;
        p.z = z;
      } else {
        motion.speed = 0;
        plan = 0;
      }
      if (atHome) {
        root.rotation.y += clamp(wrap(yaw - root.rotation.y), dt * 2.52);
        if (abs(wrap(yaw - root.rotation.y)) < 0.1) returning = false;
      }
    }
    area.x = p.x;
    area.z = p.z;
    p.y = H(p.x, p.z) - (large ? 0 : 0.014);
    motion.effort = min(1, motion.speed / top);
    // Drive gait from distance. The two planted halves of the stride
    // cover equal lengths, independent of rendering speed.
    motion.phase += (motion.speed * dt) / (large ? 3.33 : 1.19 * scale);
    return true;
  };
  return motion;
}

// Cruise on the flock's circuit until disturbed, then steer outward and
// climb. A damped, speed-limited pursuit gradually rejoins the moving flock.
export function flyer(root, index, H, centre = { x: 0, y: 0, z: -9, phase: 0 }) {
  root.userData.collectible = { label: 'Confuciusornis', radius: 0.44, offset: 0 };
  const p = root.position;
  const r = 8 + index * 1.19,
    b = 5 + 0.71 * index,
    rate = 0.34 + index * 0.013;
  let alarm = 0,
    tx = 0,
    tz = 0,
    vx = 0,
    vy = 0,
    vz = 0,
    wing = index * 1.13,
    initial = true;
  return (dt, t, state, light) => {
    if (captured(root)) return;
    const a = t * rate + index * 2.405 + centre.phase;
    const x = centre.x + r * sin(a),
      z = centre.z + b * cos(a),
      y = centre.y + 4.85 + index * 0.64 + 0.76 * sin(a * 2 + 0.8);
    if (initial) {
      p.set(x, y, z);
      initial = false;
      vx = r * cos(a) * rate;
      vz = -b * sin(a) * rate;
      root.rotation.y = atan2(-vz, vx);
    }
    const threat = notice(p, 0, state, light, 15);
    if (threat) {
      tx = threat.x;
      tz = threat.z;
      alarm = 1.65;
    } else alarm = max(0, alarm - dt);
    const panic = min(1, alarm * 1.65);
    const dir = atan2(p.z - tz, p.x - tx) + 0.31 * sin(index * 2);
    const dx = r * cos(a) * rate + clamp(x - p.x, 6),
      dz = -b * sin(a) * rate + clamp(z - p.z, 6);
    const climb = clamp(max(centre.y, H(p.x, p.z)) + 18 + 0.58 * index - p.y, 5.4);
    vx = approach(vx, dx * (1 - panic) + 8.4 * cos(dir) * panic, 4, dt);
    vz = approach(vz, dz * (1 - panic) + 8.4 * sin(dir) * panic, 4, dt);
    vy = approach(vy, clamp(y - p.y, 3.4) * (1 - panic) + panic * climb, 4, dt);
    p.x += vx * dt;
    p.z += vz * dt;
    p.y = max(H(p.x, p.z) + 1.8, p.y + vy * dt);
    const turn = wrap(atan2(-vz, vx) - root.rotation.y);
    root.rotation.y += clamp(turn, 3.9 * dt);
    root.rotation.x = clamp(0.44 * turn, 0.62) + 0.11 * sin(a);
    root.rotation.z = atan2(vy, max(3, hypot(vx, vz))) * 0.62;
    wing += dt * (16 + 6 * panic);
    return 0.69 * sin(wing) * min(1, max(0, 1.25 + 1.52 * sin(1.7 * t + 0.7 * index) + 2 * panic));
  };
}
