// Individuals are created at the end of a successful lift. They occupy one
// slot, either on board or in the water, never a copy in each inventory.
export const seaNames = {
  earth: 'Earth',
  trappiste: 'TRAPPIST-1 e',
  proximab: 'Proxima b',
};
export const oceans = {
  earth: [-15.5, -174.5, 'Pacific Ocean'],
  trappiste: [56, 21, 'Ice shelf'],
  proximab: [8, -64, 'Twilight sea'],
};
export const seaKey = 'parallax-aquarium-1';
export const serial = (id) => 'A' + String(id).padStart(3, '0');
function validSpot(s) {
  return (
    s &&
    Object.hasOwn(oceans, s.world) &&
    typeof s.trench === 'boolean' &&
    (!s.trench || s.world === 'earth') &&
    Number.isFinite(s.lat) &&
    Math.abs(s.lat) <= 90 &&
    Number.isFinite(s.lon) &&
    Math.abs(s.lon) <= 180 &&
    Number.isFinite(s.depth) &&
    s.depth >= 0 &&
    s.depth <= 10935
  );
}
export function marineLog(kinds, storage) {
  const records = new Map();
  let next = 1,
    saved = true;
  try {
    storage ??= globalThis.localStorage;
    const data = JSON.parse(storage.getItem(seaKey) || '[]');
    if (Array.isArray(data))
      for (const a of data) {
        if (
          !a ||
          !Number.isSafeInteger(a.id) ||
          a.id < 1 ||
          a.id > 1e9 ||
          records.has(a.id) ||
          !kinds.includes(a.kind) ||
          !Number.isSafeInteger(a.seed) ||
          typeof a.name !== 'string' ||
          !/^[A-Za-z -]{1,40}$/.test(a.name) ||
          !Number.isFinite(a.length) ||
          a.length <= 0 ||
          a.length > 35 ||
          !validSpot(a.source) ||
          (a.at !== null && !validSpot(a.at))
        )
          continue;
        records.set(a.id, a);
        next = Math.max(next, a.id + 1);
      }
  } catch {
    saved = false;
  }
  function store() {
    try {
      storage.setItem(seaKey, JSON.stringify([...records.values()]));
      saved = true;
    } catch {
      saved = false;
    }
  }
  return {
    get saved() {
      return saved;
    },
    get aboard() {
      return [...records.values()].filter((a) => !a.at).reverse();
    },
    get released() {
      return [...records.values()].filter((a) => a.at).reverse();
    },
    collect(batch) {
      const lifted = [];
      for (const { animal: a, source } of batch) {
        if (!validSpot(source) || !kinds.includes(a.kind)) continue;
        const record = a.id
          ? records.get(a.id)
          : { id: next++, name: a.name, kind: a.kind, length: a.length, seed: a.seed, source };
        if (!record || (a.id && (!record.at || record.at.world !== source.world))) continue;
        record.at = null;
        records.set(record.id, record);
        lifted.push(record);
      }
      if (lifted.length) store();
      return lifted;
    },
    place(batch) {
      const moved = [];
      for (const { id, at } of batch) {
        const record = records.get(id);
        if (!record || record.at || !validSpot(at)) continue;
        record.at = at;
        moved.push(record);
      }
      if (moved.length) store();
      return moved;
    },
  };
}
