import { Vector3 } from 'three';
import { offsetFrame, relativeFrame } from './sphereflight.js';
import { reintroduction, releaseSite } from './reintroduction.js';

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
  return {
    launch(record) {
      if (!record || record.place) return { error: 'Select an animal aboard.' };
      if (site.local.settling || site.tractor.busy)
        return { error: 'Wait for landing or transport to finish.' };
      const { point, error } = releaseSite(site, record);
      if (error || !point) return { error: error || 'Find a clear area.' };
      const { lat, lon } = offsetFrame(site.b, origin, point.x, point.z);
      const stage = reintroduction(site, record, point, true);
      if (!ledger.move(record.id, { world: site.b.id, era, lat, lon })) {
        stage.dispose();
        return { error: 'Animal is already outside.' };
      }
      register(record, stage);
      locations.set(record.id, { r: record, x: point.x, z: point.z });
      return { stage, point };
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
