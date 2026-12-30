import * as T from 'three';
import { swimmer } from './tank-life.js';
import { visitorMotion } from './other-seas.js';
import { offsetFrame, relativeFrame } from './sphereflight.js';
import { serial } from './marine-log.js';
const { min, max, sin, cos } = Math;
const { smoothstep, clamp } = T.MathUtils;
const up = new T.Vector3(0, 1, 0);
const v = (...xyz) => new T.Vector3(...xyz);

// Luminous retracting tube with packets of light moving toward the receiver.
function conduit(scene, out) {
  const group = new T.Group();
  scene.add(group);
  const material = new T.ShaderMaterial({
    uniforms: { pulse: { value: 0 }, outward: { value: out ? -1 : 1 } },
    transparent: true,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    depthWrite: false,
    vertexShader: `varying vec2 p; void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 p;uniform float pulse,outward;
    void main(){
      float y=p.y+outward*pulse;
      float wave=pow(.5+.5*cos(33.*y),18.);
      float rail=pow(.5+.5*cos(p.x*37.699+9.*y),14.);
      vec3 c=mix(vec3(.16,.86,1.),vec3(.44,1.,.65),step(0.,outward));
      gl_FragColor=vec4(c, .038+.15*wave+.185*rail);
    }`,
  });
  const geo = new T.CylinderGeometry(1, 0.13, 1, 24, 1, true);
  return {
    add() {
      const line = new T.Mesh(geo, material);
      group.add(line);
      const d = v();
      return (from, to, r, t) => {
        material.uniforms.pulse.value = t;
        d.subVectors(to, from);
        line.position.lerpVectors(from, to, 0.5);
        line.scale.set(r, d.length(), r);
        line.quaternion.setFromUnitVectors(up, d.normalize());
      };
    },
    dispose() {
      group.removeFromParent();
      geo.dispose();
      material.dispose();
    },
  };
}

// All native encounter objects stay in their schools. Hide an occupied slot
// until that school recycles it in distant water. Visitors instead have a
// stable geographic home and are instantiated only in the current stream.
export function seaTransfer(world, { body, frame, era, log, notify, chosen, arrived, reduced }) {
  const {
    scene,
    drive,
    trench,
    local: { H: floor },
  } = world;
  const { position: p, offset } = drive;
  const hidden = new Map(),
    visitors = new Map();
  let job = null,
    spots = [];
  function siteAt(q) {
    const { lat, lon } = offsetFrame(body, frame, q.x + offset.x, q.z + offset.z);
    return {
      world: body.id,
      lat,
      lon,
      trench,
      depth: clamp(-q.y, 0, 10935),
      era: body.i === 0 ? era : '',
    };
  }
  function load() {
    spots = log.released
      .filter(
        (r) => r.at.world === body.id && r.at.trench === trench && (!r.at.era || r.at.era === era),
      )
      .map((record) => {
        const { x, z } = relativeFrame(body, frame, record.at);
        return { record, point: v(x, -record.at.depth, z) };
      });
    for (const [id, a] of visitors) if (!spots.some((s) => s.record.id === id)) remove(a);
  }
  load();
  function remove(a) {
    a.rig.dispose();
    visitors.delete(a.id);
  }
  function create(record, home) {
    const rig = swimmer(record);
    const { root } = rig;
    root.position.copy(home);
    scene.add(root);
    return {
      ...record,
      home,
      age: 0,
      root,
      rig,
      position: root.position,
      alert: 0,
      reaction: 'Sensing the water',
    };
  }
  function stream(dt, t, beam) {
    for (const { record, point } of spots) {
      const home = point.clone().sub(offset);
      const range = home.distanceTo(p);
      let a = visitors.get(record.id);
      if (a && range > 128) remove(a);
      else if (range < 108 || a) {
        if (!a) {
          home.y = clamp(home.y, floor(home.x, home.z) + 1.6, -1);
          a = create(record, home);
          a.age = 16;
          visitors.set(a.id, a);
        }
        if (!hidden.has(a)) visitorMotion(a, body.id, dt, t, p, floor, beam, visitors);
      }
    }
  }
  function clear(q, limit) {
    if (q.distanceToSquared(p) > limit * limit) return false;
    const n = Math.ceil(p.distanceTo(q) * 1.6);
    for (let i = 1; i < n; i++) {
      const a = i / n;
      if (p.y + (q.y - p.y) * a < floor(p.x + (q.x - p.x) * a, p.z + (q.z - p.z) * a) + 0.08)
        return false;
    }
    return true;
  }
  function showNative(list) {
    return list.filter((a) => {
      const slot = hidden.get(a);
      if (!slot) return true;
      if (
        !slot.pending &&
        (slot.generation !== a.generation || slot.origin.distanceToSquared(p) > 80 * 80)
      ) {
        a.root.visible = true;
        hidden.delete(a);
        return true;
      }
      a.root.visible = false;
      return false;
    });
  }
  const lens = v();
  function start(out, entries) {
    drive.brake();
    world.target = world.kind = null;
    const fx = conduit(scene, out);
    for (const e of entries) {
      e.beam = fx.add();
      if (out) e.ghost = e.animal.root;
      else {
        e.ghost = e.animal.root.clone(true);
        scene.add(e.ghost);
        e.animal.root.visible = false;
        hidden.set(e.animal, { pending: true, origin: p.clone(), generation: e.animal.generation });
      }
      e.scale = e.ghost.scale.clone();
      e.ghost.visible = false;
    }
    job = { out, entries, fx, clock: 0 };
  }
  function finish(ok) {
    if (!job) return;
    const { out, entries, fx, remaining } = job;
    job = null;
    fx.dispose();
    for (const { animal: a, ghost, scale } of entries) {
      if (out) {
        if (!ok) a.rig.dispose();
        else {
          ghost.scale.copy(scale);
          ghost.position.copy(a.home);
          ghost.visible = true;
          visitors.set(a.id, a);
        }
      } else {
        ghost.removeFromParent();
        if (!ok || a.id) {
          a.root.visible = true;
          hidden.delete(a);
        } else hidden.get(a).pending = false;
      }
    }
    if (!ok) return;
    const result = out ? log.place(entries) : log.collect(entries);
    load();
    if (!result.length) return;
    const first = result[0];
    if (out) arrived(visitors.get(first.id));
    else chosen(first.id);
    const label =
      result.length === 1 ? first.name + ' · ' + serial(first.id) : result.length + ' animals';
    notify(
      label +
        (out ? ' released · Following ' + serial(first.id) : ' aboard · Aquarium') +
        (remaining ? ' · ' + remaining + ' still aboard' : '') +
        (log.saved ? '' : ' · Session only'),
    );
  }
  function update(dt, t, beam) {
    stream(dt, t, beam);
    if (!job) return;
    job.clock += dt;
    const { clock, entries, out } = job;
    const duration = reduced ? 0.4 : 2.05;
    lens.copy(p);
    lens.y -= 0.35;
    entries.forEach(({ animal: a, ghost, scale, point, beam }, i) => {
      const w = smoothstep(clock / duration - (0.22 * i) / entries.length, 0, 1);
      const s = out ? w : 1 - w;
      ghost.visible = s > 0.005;
      ghost.position.lerpVectors(lens, point, s);
      ghost.position.y += Math.min(1, -point.y * 0.1) * sin(s * Math.PI);
      ghost.scale.copy(scale).multiplyScalar(0.04 + 0.96 * smoothstep(s, 0.09, 0.99));
      beam(lens, point, (0.25 + min(1.8, a.length * 0.21)) * sin(w * Math.PI), clock);
      if (out) a.rig.animate(dt, t, { speed: 1, alert: 0.4, exposure: 0.6 });
    });
    if (clock >= duration * 1.22) finish(true);
  }
  // Spread larger bodies first. Sample along the whole body, then reserve
  // a clear radius at each site before committing anything to storage.
  function drop(r, yaw, placed) {
    const span = Math.max(0.65, (r.kind === 'veilray' ? 0.68 : 0.55) * r.length);
    const height = 0.36 + r.length * ({ veilray: 0.4, crown: 0.44, sail: 0.4 }[r.kind] ?? 0.18);
    for (let i = 0; i < 190; i++) {
      const ring = Math.floor(Math.sqrt(i));
      const angle =
        yaw + (i % 2 ? 1 : -1) * ((i - ring * ring) / Math.max(1, ring)) * (ring < 6 ? 0.46 : 1.46);
      const range = 6 + span + 2.1 * ring;
      const q = v(-sin(angle) * range, 0, -cos(angle) * range).add(p);
      let low = floor(q.x, q.z);
      for (let j = 0; j < 12; j++) {
        const k = (j * Math.PI) / 6;
        low = max(low, floor(q.x + span * cos(k), q.z + span * sin(k)));
      }
      low += height + 0.5;
      if (low > -height) continue;
      q.y = clamp(p.y - 0.6 + sin(i * 4.17) * min(4, ring), low, -height);
      if (!clear(q, 45) || placed.some((e) => q.distanceTo(e.point) < span + e.span)) continue;
      return { point: q, span };
    }
  }
  return {
    get busy() {
      return !!job;
    },
    get progress() {
      return job ? (job.out ? 'Releasing ' : 'Absorbing ') + job.entries.length + '…' : '';
    },
    get guests() {
      return [...visitors.values()].filter((a) => !hidden.has(a));
    },
    showNative,
    update,
    shift(dx, dz) {
      for (const a of visitors.values())
        for (const q of [a.position, a.home]) {
          q.x += dx;
          q.z += dz;
        }
      for (const s of hidden.values()) {
        s.origin.x += dx;
        s.origin.z += dz;
      }
    },
    inRange(a, limit = 42) {
      return a && !hidden.has(a) && clear(a.position, limit);
    },
    nearby() {
      return world.animals.filter((a) => this.inRange(a, 25));
    },
    absorb(all = false) {
      if (job || world.transfer) return;
      const a = world.target || world.nearest(world.kind) || world.nearest();
      const group = all ? this.nearby() : this.inRange(a) ? [a] : [];
      if (!group.length)
        return notify(all ? 'No clear contacts within 25 m' : 'Move within 42 m with a clear path');
      if (all) group.sort((l, r) => (l === a ? -1 : r === a ? 1 : r.length - l.length));
      start(
        false,
        group.map((animal) => ({
          animal,
          point: animal.position.clone(),
          source: siteAt(animal.position),
        })),
      );
    },
    release(list, yaw) {
      if (job || world.transfer) return 'Wait for the transfer to finish';
      const entries = [];
      const taken = new Set();
      const onboard = new Set(log.aboard.map((a) => a.id));
      for (const record of list) {
        if (!onboard.has(record.id) || taken.has(record.id)) continue;
        const place = drop(record, yaw, entries);
        if (!place) continue;
        taken.add(record.id);
        const animal = create(record, place.point);
        animal.root.rotation.y = yaw + Math.PI * 0.5;
        entries.push({ ...place, animal, id: record.id, at: siteAt(place.point) });
      }
      if (!entries.length) return 'Move into deeper, clearer water to release here';
      start(true, entries);
      job.remaining = list.length - entries.length;
      return '';
    },
    cancel() {
      finish(false);
    },
    dispose() {
      finish(false);
      for (const a of visitors.values()) remove(a);
      hidden.clear();
    },
  };
}
