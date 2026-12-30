import { Vector3 } from 'three';
import { offsetFrame, relativeFrame } from './sphereflight.js';
import { reintroduction, releaseSite, releaseGroup } from './reintroduction.js';

// Store the release location in spherical coordinates, not a streamed tile index.
export function fieldLife(site, origin, ledger) {
  const stages = (site.released = new Map());
  const era = site.b.id === 'earth' ? site.era : '';
  const locations = new Map();
  let lastX = Infinity,
    lastZ = Infinity;
  for (const r of ledger.field)
    if (r.place.world === site.b.id && r.place.era === era) {
      const { x, z } = relativeFrame(site.b, origin, r.place);
      locations.set(r.id, { r, x, z });
    }
  function register(r, stage) {
    stage.root.userData.travellerId = r.id;
    site.registerSubject(stage.root);
    stages.set(r.id, stage);
  }
  function unload(id) {
    const stage = stages.get(id);
    if (!stage) return;
    site.unregisterSubject(stage.root);
    stages.delete(id);
    stage.dispose();
  }
  function refresh(x, z) {
    lastX = x;
    lastZ = z;
    for (const [id, s] of locations) {
      const d = Math.hypot(x - s.x, z - s.z);
      if (d > 175) {
        const active = stages.get(id);
        if (active?.arrived && !active.root.userData.capturing) unload(id);
      } else if (d < 132 && !stages.has(id)) {
        if (site.isWater(s.x, s.z)) continue;
        const p = new Vector3(s.x, site.b.giant ? 0 : site.H(s.x, s.z), s.z);
        register(s.r, reintroduction(site, s.r, p, false));
      }
    }
  }
  function launchAll(records) {
    if (!records.length || records.some((r) => !r || r.place))
      return { error: 'Select someone aboard.' };
    if (site.local.settling || site.tractor.busy)
      return { error: 'Wait for landing or transport to finish.' };
    const single = records.length === 1 ? releaseSite(site, records[0]) : null;
    const { placements, error } = single
      ? {
          placements: single.point ? [{ record: records[0], point: single.point }] : [],
          error: single.error,
        }
      : releaseGroup(site, records);
    if (error || !placements.length) return { error: error || 'Find a clear area.' };
    // Commit one save only after every stage has been prepared. A failed
    // allocation leaves the previous manifest and all field actors intact.
    const group = [];
    try {
      for (const [i, { record, point }] of placements.entries()) {
        const { lat, lon } = offsetFrame(site.b, origin, point.x, point.z);
        const delay = i * Math.min(0.18, 1.55 / Math.max(1, placements.length - 1));
        const stage = reintroduction(site, record, point, true, delay);
        group.push({ record, point, stage, place: { world: site.b.id, era, lat, lon } });
      }
      if (!ledger.moveMany(group)) throw new Error('Manifest changed');
    } catch (error) {
      for (const member of group) member.stage.dispose();
      console.warn('Release cancelled', error);
      return { error: 'Release cancelled. Check the manifest and try again.' };
    }
    for (const { record, point, stage } of group) {
      register(record, stage);
      locations.set(record.id, { r: record, x: point.x, z: point.z });
    }
    return { group, remaining: records.length - group.length };
  }
  return {
    launchAll,
    launch(record) {
      const result = launchAll([record]);
      return result.error ? result : result.group[0];
    },
    recall(id) {
      locations.delete(id);
      unload(id);
    },
    step(dt, t, day) {
      const { x, z } = site.local.anchor;
      if (Math.hypot(x - lastX, z - lastZ) > 24) refresh(x, z);
      for (const stage of stages.values()) stage.update(dt, t, day);
    },
    dispose() {
      for (const id of stages.keys()) unload(id);
      locations.clear();
    },
  };
}
