import { Vector3, Ray, Sphere } from 'three';

const v = (x, y, z) => new Vector3(x, y, z);
const at = (origin, ray, t) => origin.clone().addScaledVector(ray, t);

export function floorAt(site, x, z, ignoreBuildings = false) {
  if (site.b.giant) return site.local.padDistance(x, z) <= 26.4 ? 0 : -Infinity;
  const h = site.H(x, z);
  const roof = site.clearance(x, z, ignoreBuildings);
  return Math.max(h + roof, site.b.i === 0 ? -1.15 : -Infinity);
}

// Trace the sight line in local metres, then refine the first intersection
// with solid terrain, local obstacles, a station deck or the sea surface.
export function surfaceHit(site, origin, ray, limit = 210) {
  // Select the actual facade first, then trace only the intervening
  // terrain. A tall roof clearance would otherwise swallow the whole ray.
  const building = site.buildingHit?.(origin, ray, limit);
  if (building) limit = Math.min(limit, building.point.distanceTo(origin));
  const creature = site.creatureHit?.(origin, ray, limit);
  if (creature) limit = creature.point.distanceTo(origin);
  const heightAt = (t) => floorAt(site, origin.x + t * ray.x, origin.z + t * ray.z, true);
  let low = 0;
  for (let t = 0.26; low < limit; t += Math.min(1.2, 0.24 + t * 0.007)) {
    let high = Math.min(limit, t);
    if (origin.y + high * ray.y <= heightAt(high)) {
      for (let i = 0; i < 9; i++) {
        const mid = (low + high) / 2;
        if (origin.y + mid * ray.y > heightAt(mid)) low = mid;
        else high = mid;
      }
      const point = at(origin, ray, high);
      const { x, z } = point;
      const wet = site.isWater(x, z) && point.y <= -1.13;
      const kind = wet
        ? 'water'
        : site.b.giant || site.clearance(x, z, true) > 0.25
          ? 'rock'
          : /dune|sand|desert|rust/i.test(site.regionName || site.b.site) || site.b.i === 4
            ? 'sand'
            : 'ground';
      let normal = v(0, 1, 0);
      if (kind === 'rock' && !site.b.giant) normal.copy(ray).negate();
      if (kind === 'ground' || kind === 'sand') {
        normal
          .set(
            site.H(x - 0.16, z) - site.H(x + 0.16, z),
            0.32,
            site.H(x, z - 0.16) - site.H(x, z + 0.16),
          )
          .normalize();
      }
      return { point, normal, kind };
    }
    low = high;
  }
  return creature || building || null;
}

// Orbits use a compressed render scale. Project distant impacts back along
// the same viewing ray to make the energy flash legible at planetary scale.
export function orbitHit(origin, ray, catalog) {
  const r = new Ray(origin, ray);
  let nearest = Infinity,
    normal;
  for (const b of catalog) {
    const g = b.group3;
    if (!g?.visible || !b.disk || b.deep) continue;
    const point = r.intersectSphere(new Sphere(g.position, g.scale.x), v());
    if (!point) continue;
    const t = point.distanceTo(origin);
    if (t >= nearest) continue;
    nearest = t;
    normal = point.sub(g.position).normalize();
  }
  return normal ? { point: at(origin, ray, Math.min(nearest, 157)), normal, kind: 'shield' } : null;
}

export function visibleTarget(list, focus, manual) {
  let best = null,
    range = Infinity;
  for (const d of list) {
    if (!d.visible || !d.hp) continue;
    const dist = Math.hypot(d.u - focus.x, d.v - focus.y);
    if (dist > (manual ? d.radius + 8 : focus.range)) continue;
    if (dist < range) {
      best = d;
      range = dist;
    }
  }
  return best;
}
