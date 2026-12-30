// The same animal record is either aboard or at one surface location.
// Rocks remain a simple cargo count. Leave the legacy save intact on disk.
import { nativeWorld } from './passenger.js';
import { catalog } from './catalog.js';
const current = 'parallax-life-v2';
const validWorld = new Set(catalog.filter((b) => b.site).map((b) => b.id));
export function lifeLedger(storage) {
  const entries = new Map();
  let last = 0,
    stones = 0,
    saved = true;
  function save() {
    try {
      if (!storage) throw Error();
      storage.setItem(current, JSON.stringify({ last, stones, entries: [...entries.values()] }));
      saved = true;
    } catch {
      saved = false;
    }
  }
  function add(label) {
    const origin = nativeWorld(label);
    if (!origin) return;
    const seq = ++last;
    const record = {
      id: String(seq).padStart(3, '0'),
      seed: Math.imul(seq, 2654435761) >>> 0 || 1,
      label,
      origin,
      place: null,
    };
    entries.set(record.id, record);
    return record;
  }
  const positive = (n) => Number.isSafeInteger(n) && n > 0;
  try {
    const raw = storage?.getItem(current);
    if (raw) {
      const data = JSON.parse(raw);
      stones = positive(data.stones) ? data.stones : 0;
      for (const item of data.entries) {
        if (!item || !/^\d{3,12}$/.test(item.id) || !positive(+item.id) || !nativeWorld(item.label))
          continue;
        const p = item.place;
        const place =
          p &&
          validWorld.has(p.world) &&
          Number.isFinite(p.lat) &&
          Number.isFinite(p.lon) &&
          Math.abs(p.lat) <= 90 &&
          Math.abs(p.lon) <= 180
            ? { world: p.world, era: String(p.era || '').slice(0, 30), lat: p.lat, lon: p.lon }
            : null;
        entries.set(item.id, {
          id: item.id,
          seed: positive(item.seed) ? item.seed : +item.id,
          label: item.label,
          origin: nativeWorld(item.label),
          place,
        });
        last = Math.max(last, +item.id);
      }
    } else {
      const old = JSON.parse(storage?.getItem('parallax-cargo-v1') || '[]');
      for (const [label, count] of old) {
        if (!positive(count)) continue;
        if (label === 'Stone') stones = count;
        else if (nativeWorld(label)) for (let i = 0; i < Math.min(count, 10000); i++) add(label);
      }
      if (entries.size || stones) save();
    }
  } catch {
    saved = false;
  }
  return {
    get saved() {
      return saved && !!storage;
    },
    get stones() {
      return stones;
    },
    get aboard() {
      return [...entries.values()].filter((r) => !r.place);
    },
    get field() {
      return [...entries.values()].filter((r) => r.place);
    },
    collect(label, id) {
      if (id) {
        const record = entries.get(id);
        if (!record?.place || record.label !== label) return null;
        record.place = null;
        save();
        return record;
      }
      if (label === 'Stone') {
        stones++;
        save();
        return null;
      }
      const r = add(label);
      if (r) save();
      return r;
    },
    move(id, place) {
      const record = entries.get(id);
      if (
        !record ||
        record.place ||
        !place ||
        !validWorld.has(place.world) ||
        !Number.isFinite(place.lat) ||
        !Number.isFinite(place.lon)
      )
        return false;
      record.place = place;
      save();
      return true;
    },
  };
}
