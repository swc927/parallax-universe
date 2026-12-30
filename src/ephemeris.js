import { Vector3 } from 'three';

// Fixed Kepler ellipses in km and days. Fit the speed to the mean period
// while keeping the epoch position and velocity direction. This avoids
// accumulating the Moon's instantaneous period error on every revolution.
function ellipse(position, { velocity, gm, period }, target) {
  const n = (2 * Math.PI) / period;
  const a = Math.cbrt(gm / (n * n));
  const r = position.length();
  const v = new Vector3(...velocity).setLength(Math.sqrt(gm * (2 / r - 1 / a)));
  const ec = 1 - r / a; // e cos(E₀)
  const es = position.dot(v) / (n * a * a); // e sin(E₀)
  return (days) => {
    // Solve for the change in eccentric anomaly from the epoch. Every
    // frame is independent, including reverse time and jumps between dates.
    const mean = (days % period) * n;
    let delta = mean;
    for (let i = 0; i < 6; i++) {
      const s = Math.sin(delta),
        c = Math.cos(delta);
      const step = (delta - ec * s + es * (1 - c) - mean) / (1 - ec * c + es * s);
      delta -= step;
      if (Math.abs(step) < 1e-13) break;
    }
    // Lagrange f and g propagate the position in the original orbital plane.
    const gap = 1 - Math.cos(delta);
    const f = 1 - (a / r) * gap;
    const g = ((r / a) * Math.sin(delta) + es * gap) / n;
    target.copy(position).multiplyScalar(f).addScaledVector(v, g);
  };
}

export function makeEphemeris(solar, transform, bodies) {
  const paths = Object.entries(solar.motion).map(([id, state]) => {
    const position = new Vector3(...solar[id]);
    if (id === 'moon') position.sub(new Vector3(...solar.earth));
    const target = bodies[id].pos;
    return { target, update: ellipse(position, state, target) };
  });
  const sun = new Vector3(...solar.sun).applyMatrix4(transform);
  return (days) => {
    bodies.sun.pos.copy(sun);
    for (const path of paths) path.update(days);
    bodies.moon.pos.add(bodies.earth.pos);
    for (const path of paths) path.target.applyMatrix4(transform);
  };
}
