// People and animals have one permanent identity and at most one location.
// Only cargo stacks. Leave the original cargo-v1 save intact on disk.
import { nativeWorld } from './passenger.js';
import { catalog } from './catalog.js';
import { itemLabels } from './scattered.js';
const people = ['Explorer', 'Visitor', 'Resident'];
const current = 'parallax-life-v2';
const validWorld = new Set(catalog.filter((b) => b.site).map((b) => b.id));
function identity(label, world, era, look) {
  if (!people.includes(label)) return { origin: nativeWorld(label) };
  const origin = validWorld.has(world) ? world : label === 'Explorer' ? '' : 'earth';
  const data = {
    person: true,
    origin,
    era: origin === 'earth' ? String(era || '').slice(0, 30) : '',
  };
  if (Number.isSafeInteger(look) && look >= 0 && look < 2 ** 30) data.look = look;
  return data;
}
function validPlace(p) {
  return (
    p &&
    validWorld.has(p.world) &&
    Number.isFinite(p.lat) &&
    Number.isFinite(p.lon) &&
    Math.abs(p.lat) <= 90 &&
    Math.abs(p.lon) <= 180
  );
}
export function lifeLedger(storage) {
  const entries = new Map();
  const counts = new Map();
  let last = 0,
    stones = 0,
    saved = true;
  function save() {
    try {
      if (!storage) throw Error();
      storage.setItem(
        current,
        JSON.stringify({
          last,
          stones,
          counts: Object.fromEntries(counts),
          entries: [...entries.values()],
        }),
      );
      saved = true;
    } catch {
      saved = false;
    }
  }
  function add(label, world, era, look) {
    const data = identity(label, world, era, look);
    if (!data.origin && !data.person) return;
    const seq = ++last;
    const record = {
      id: String(seq).padStart(3, '0'),
      seed: Math.imul(seq, 2654435761) >>> 0 || 1,
      label,
      ...data,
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
      for (const label of itemLabels) {
        const count = data.counts?.[label];
        if (positive(count)) counts.set(label, count);
      }
      for (const item of data.entries || []) {
        if (
          !item ||
          !/^\d{3,12}$/.test(item.id) ||
          !positive(+item.id) ||
          (!nativeWorld(item.label) && !people.includes(item.label))
        )
          continue;
        const p = item.place;
        const place = validPlace(p)
          ? { world: p.world, era: String(p.era || '').slice(0, 30), lat: p.lat, lon: p.lon }
          : null;
        entries.set(item.id, {
          id: item.id,
          seed: positive(item.seed) ? item.seed : +item.id,
          label: item.label,
          ...identity(item.label, item.origin, item.era, item.look),
          place,
        });
        last = Math.max(last, +item.id);
      }
      // Older v2 saves held people as totals. Allocate their numbers only
      // after restoring all existing IDs, then atomically replace the totals.
      const before = last;
      for (const label of people) {
        const count = data.counts?.[label];
        if (positive(count)) for (let i = 0; i < Math.min(10000, count); i++) add(label);
      }
      if (last > before) save();
    } else {
      const old = JSON.parse(storage?.getItem('parallax-cargo-v1') || '[]');
      for (const [label, count] of old) {
        if (!positive(count)) continue;
        if (label === 'Stone') stones = count;
        else if (nativeWorld(label) || people.includes(label))
          for (let i = 0; i < Math.min(count, 10000); i++) add(label);
      }
      if (entries.size || stones) save();
    }
  } catch {
    saved = false;
  }
  // Write once per arrival. An old field ID cannot be credited again or
  // silently turned into a new animal when another lift already recovered it.
  function collectMany(batch, world, era) {
    const animals = [],
      passengers = [];
    let total = 0;
    for (const item of batch) {
      if (!item) continue;
      const { label, id, look } = item;
      if (id) {
        const record = entries.get(id);
        if (!record?.place || record.label !== label) continue;
        record.place = null;
        (record.person ? passengers : animals).push(record);
      } else if (label === 'Stone') stones++;
      else if (itemLabels.includes(label)) counts.set(label, (counts.get(label) || 0) + 1);
      else {
        const record = add(label, world, era, look);
        if (!record) continue;
        (record.person ? passengers : animals).push(record);
      }
      total++;
    }
    if (total) save();
    return { animals, passengers, total };
  }
  function moveMany(moves) {
    const seen = new Set();
    for (const row of moves) {
      if (!row) return false;
      const { record, place } = row;
      if (
        !record ||
        entries.get(record.id) !== record ||
        record.place ||
        seen.has(record.id) ||
        !validPlace(place)
      )
        return false;
      seen.add(record.id);
    }
    if (!seen.size) return false;
    for (const { record, place } of moves) record.place = { ...place };
    save();
    return true;
  }
  return {
    get saved() {
      return saved && !!storage;
    },
    get stones() {
      return stones;
    },
    get aboard() {
      return this.occupants.filter((r) => !r.person);
    },
    get passengers() {
      return this.occupants.filter((r) => r.person);
    },
    get occupants() {
      return [...entries.values()].filter((r) => !r.place);
    },
    get field() {
      return [...entries.values()].filter((r) => r.place);
    },
    get crew() {
      const all = this.passengers;
      return people
        .map((label) => [label, all.filter((r) => r.label === label).length])
        .filter(([, n]) => n);
    },
    get items() {
      return itemLabels.flatMap((label) => (counts.has(label) ? [[label, counts.get(label)]] : []));
    },
    collect(label, id) {
      const result = collectMany([{ label, id }]);
      return result.animals[0] ?? result.passengers[0] ?? null;
    },
    collectMany,
    moveMany,
    move(id, place) {
      return moveMany([{ record: entries.get(id), place }]);
    },
  };
}
