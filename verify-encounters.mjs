import assert from 'node:assert/strict';
import { Object3D, PerspectiveCamera, Scene, Vector3 } from 'three';
import { alienSchool } from './src/alien-school.js';
import { pairView } from './src/pair-view.js';
import { encounters } from './src/encounters.js';
import { pelagic } from './src/pelagic.js';
import { visitorMotion } from './src/sea-visitors.js';
import { alienSpecies, homeSea } from './src/xeno.js';

const dt = 1 / 30,
  floor = () => -20;
const lengths = { dolphin: 2.7, turtle: 1.15, whale: 13, shark: 3.5, jelly: 2.93 };
const rig = () => ({
  root: new Object3D(),
  animate(dt, t, state) {
    this.signal = state.social;
    this.glow = state.exposure;
  },
  dispose() {},
});
function swimmer(kind, position, id) {
  const model = rig(),
    root = model.root;
  return {
    kind,
    seed: 123,
    root,
    rig: model,
    age: 0,
    yaw: 0,
    length: lengths[kind] ?? alienSpecies[kind].length,
    home: position.clone(),
    position: root.position.copy(position),
    ...(id ? { id } : { generation: 0 }),
  };
}
function detached(...fish) {
  for (const a of fish) {
    assert(!a.encounter, a.kind + ' still has a partner');
    assert(!a.social, a.kind + ' retained its signal');
  }
}

// An ineligible neighbour cannot steal the encounter. Selection takes priority
// over size. A hidden or recycled individual must release both references.
{
  const ship = new Vector3(0, -6, 0);
  const at = (x) => new Vector3(x, -6, -12);
  const guest = swimmer('jelly', at(-6), 'visitor');
  const large = swimmer('whale', at(-7), 'other');
  const fish = swimmer('crown', at(6));
  const small = Object.assign(swimmer('glassfin', at(-5)), { small: true });
  const same = swimmer('turtle', at(-4));
  let ridge = true;
  const pool = encounters((x) => (ridge && Math.abs(x) < 0.8 ? -4 : floor()));
  const tick = (...live) => pool.update(live, dt, ship, guest);
  tick(guest, large, small, same, fish);
  assert.equal(pool.pairs.length, 0, 'underwater ridge blocks contact');
  ridge = false;
  tick(large, guest, small, same, fish);
  assert.equal(pool.pairs.length, 1);
  assert.equal(guest.encounter.other, fish);
  assert.equal(fish.encounter.other, guest);
  detached(large, small, same);
  const first = guest.encounter.pair;
  const offset = new Vector3(-144, 0, 288);
  const goals = [fish, guest].map((a) => a.encounter.goal.clone().add(offset));
  pool.shift(offset.x, offset.z);
  ship.add(offset);
  for (const [i, a] of [fish, guest].entries()) {
    a.position.add(offset);
    assert.deepEqual(a.encounter.goal, goals[i]);
  }
  tick(fish, guest);
  assert.equal(guest.encounter.pair, first);
  assert.equal(first.joined, 0, 'distant pair has not started signalling');
  fish.generation++;
  tick(guest, fish);
  assert.notEqual(guest.encounter.pair, first, 'recycled slot retained old encounter');
  assert.equal(guest.encounter.pair.age, dt);
  tick(guest);
  detached(guest, fish);
  tick(guest, fish);
  tick(fish);
  detached(guest, fish);
  tick(guest, fish);
  fish.position.x += 28;
  tick(guest, fish);
  detached(guest, fish);
  pool.dispose();
}

// Even a coincident pair should steer apart, with both goals in open water.
// A searchlight breaks formation and increases the separation.
{
  const ship = new Vector3(0, -6, 0);
  const pool = encounters(floor);
  const a = swimmer('turtle', new Vector3(0, -0.4, -13), 'visitor');
  const b = swimmer('sail', a.position);
  const tick = () => pool.update([a, b], dt, ship);
  tick();
  const A = a.encounter.goal,
    B = b.encounter.goal;
  assert(A.x < 0 && B.x > 0 && Math.max(A.y, B.y) <= -0.6);
  const gap = A.distanceTo(B);
  a.exposure = 0.8;
  tick();
  assert.equal(a.encounter.pair.label, 'Searchlight');
  assert(B.distanceTo(A) > gap + 4 && b.social > 0.95);
  a.position.y = b.position.y = -19.75;
  tick();
  assert(Math.min(A.y, B.y) >= floor() + 0.85);
  pool.dispose();
  detached(a, b);
}

// Mirror an acclimated visitor's release point. Both swimmers start facing
// the same direction and must turn opposite ways to meet on each run.
for (const side of [-1, 1]) {
  const ship = new Vector3(0, -6, 0);
  const school = alienSchool(new Scene(), 'trappiste', floor, rig);
  school.update(0, 0, ship);
  const [local] = school.animals;
  local.position.set(0, -7, -18);
  local.yaw = 0;
  const guest = swimmer('dolphin', new Vector3(side * 11, -7, -18), 'visitor');
  guest.age = 15;
  const pool = encounters(floor);
  const visitors = new Map([[guest.id, guest]]);
  for (let i = 1; i <= 30; i++) {
    pool.update([local, guest], dt, ship);
    school.update(dt, i * dt, ship);
    visitorMotion(guest, 'trappiste', dt, i * dt, ship, floor, null, visitors);
  }
  assert(side * local.position.x > 2, 'native turns toward released swimmer');
  assert(side * (guest.home.x - guest.position.x) > 1, 'visitor turns toward native');
  pool.dispose();
  school.dispose();
}

// Check movement and signal values alongside the HUD label. Use the
// game's update order and both kinds of native controller. Only the chosen
// neighbour is eligible here so the same route can be tested in isolation.
function dive(world, kind, local, mode) {
  const scene = new Scene(),
    ship = new Vector3(0, -6, 0);
  const school = world === 'earth' ? pelagic(scene, floor) : alienSchool(scene, world, floor, rig);
  school.update(0, 0, ship);
  const native = school.animals.find((a) => a.kind === local);
  const start = native.position.clone();
  const guest = swimmer(kind, start.clone().add(new Vector3(11, 0, -3)), 'visitor');
  const visitors = new Map([[guest.id, guest]]);
  const pool = encounters(floor);
  const live = [guest, native];
  const initial = start.distanceTo(guest.position);
  let closest = initial,
    travelled = 0,
    nativeTravel = 0,
    flashes = 0,
    replies = 0,
    retreated = false;
  let signals = 0,
    responses = 0;
  for (let i = 1; i <= 270; i++) {
    const t = i * dt;
    school.update(dt, t, ship);
    visitorMotion(guest, world, dt, t, ship, floor, null, visitors);
    if (guest.reaction === guest.encounter?.message) responses++;
    if (native.reaction === native.encounter?.message) signals++;
    pool.update(live, dt, ship);
    assert.equal(pool.pairs.length, 1, kind + ' lost its partner');
    const [pair] = pool.pairs;
    assert.equal(pair.mode, mode);
    if (homeSea(guest) === 'earth' || world === 'earth') assert.equal(homeSea(pair.a), 'earth');
    if (i === 1) assert.equal(pair.joined, 0);
    closest = Math.min(closest, pair.gap);
    nativeTravel = Math.max(nativeTravel, start.distanceTo(native.position));
    travelled = Math.max(travelled, guest.home.distanceTo(guest.position));
    for (const a of live) {
      const p = a.position;
      assert(
        p.y < 0 && p.y > floor() && p.distanceTo(ship) > 2.25,
        a.kind + ' hull or water clearance',
      );
      assert(a.social >= 0 && a.social <= 1 && a.encounter.speed > 0);
    }
    if (!pair.joined) continue;
    if (mode === 'pulse') {
      assert(Math.abs(native.social + guest.social - 1) < 1e-6);
      if (guest.rig.glow > 0.5 && native.rig.signal < 0.25) flashes++;
      if (native.rig.signal > 0.8 && guest.rig.glow < 0.15) replies++;
    }
    if (mode === 'flight' && pair.gap > closest + 2 && native.speed > 2.5 && native.social > 0.8)
      retreated = true;
  }
  assert(
    closest < initial - 3 && closest > 1.5,
    kind + ' must approach without crossing the partner',
  );
  assert(
    travelled > 2 && nativeTravel > 2 && signals > 15 && responses > 15,
    kind + ' reciprocal steering',
  );
  if (mode === 'pulse') assert(flashes > 15 && replies > 15, 'jelly and veilray alternate flashes');
  if (mode === 'flight') assert(retreated, 'swimmer flashes and retreats from shark');
  pool.dispose();
  detached(guest, native);
  school.dispose();
  assert.equal(scene.children.length, 0);
}
dive('trappiste', 'dolphin', 'veilray', 'escort');
dive('trappiste', 'jelly', 'veilray', 'pulse');
dive('proximab', 'shark', 'sail', 'flight');
dive('proximab', 'whale', 'sail', 'wake');
dive('proximab', 'turtle', 'sail', 'orbit');
dive('trappiste', 'ember', 'veilray', 'orbit');
dive('earth', 'orchid', 'dolphin', 'escort');
dive('earth', 'glassfin', 'turtle', 'orbit');

// Construct a direct route with the first rendezvous exactly on the hull axis.
{
  const pool = encounters(floor),
    ship = new Vector3(0, -8, 0);
  const a = swimmer('dolphin', new Vector3(-10, -8, 0), 'visitor');
  const b = swimmer('sail', new Vector3(8, -8, 0));
  pool.update([a, b], dt, ship);
  ship.copy(a.encounter.goal);
  pool.update([a, b], dt, ship);
  assert(a.encounter.goal.distanceTo(ship) > 3, 'steer around centre of hull');
  pool.dispose();
}
// A visitor also pushes the smaller members of a reef school off their
// original track. Reapply the normal shoal pose before each reaction.
{
  const pool = encounters(floor),
    ship = new Vector3(0, -6, 0);
  const a = swimmer('orchid', new Vector3(0, -7, -10), 1);
  const b = Object.assign(swimmer('turtle', new Vector3(0.8, -7, -10)), { small: true });
  for (let i = 0; i < 16; i++) {
    b.position.copy(b.home);
    pool.update([a, b], dt, ship);
  }
  assert(b.position.x > 3 && !b.encounter && b.alert > 0.7);
  for (let i = 0; i < 160; i++) {
    b.position.copy(b.home);
    pool.update([b], dt, ship);
  }
  assert(b.position.distanceTo(b.home) < 0.01 && b.alert < 0.01);
  pool.dispose();
}
// The lamp can disturb either side of a pair, including Earth natives.
// Aim a narrow cone at the turtle alone. Darkness clears its exposure.
{
  const scene = new Scene(),
    ship = new Vector3(0, -6, 0),
    pod = pelagic(scene, floor);
  pod.update(dt, 0, ship);
  const a = pod.animals[0],
    b = swimmer('ember', a.position.clone().add(new Vector3(-4, 0, 1)), 1);
  const pool = encounters(floor);
  const beam = { origin: ship, direction: new Vector3(), brightness: 1, range: 55, angle: 0.06 };
  for (let i = 1; i <= 20; i++) {
    beam.direction.subVectors(a.position, ship).normalize();
    pod.update(dt, i * dt, ship, undefined, undefined, beam);
    pool.update([a, b], dt, ship);
  }
  assert(a.exposure > 0.7 && !b.exposure);
  assert.equal(a.encounter.pair.label, 'Searchlight');
  assert.match(a.reaction, /beam/);
  for (let i = 1; i <= 24; i++) pod.update(dt, 1 + i * dt, ship);
  pool.update([a, b], dt, ship);
  assert(a.exposure < 0.03);
  assert.notEqual(a.encounter.pair.label, 'Searchlight');
  pool.dispose();
  pod.dispose();
}

// The observer frames both swimmers in portrait and landscape. The pass
// hides a near-camera bystander without changing its simulation state.
for (const ratio of [1.6, 390 / 844]) {
  const ship = new Object3D(),
    cam = new PerspectiveCamera(52, ratio, 0.04, 1500);
  const a = swimmer('dolphin', new Vector3(-2, -6, -8), 1);
  const b = swimmer('veilray', new Vector3(2, -5, -8));
  const pool = encounters(floor);
  pool.update([a, b], dt, ship.position);
  const scene = new Scene(),
    ocean = { scene, target: a, watch: {}, animals: [a, b], local: { H: floor } };
  const renderer = {
    render() {
      cam.updateMatrixWorld();
    },
  };
  pairView(ocean, cam, ship, dt, renderer);
  for (const fish of [a, b]) {
    const screen = fish.position.clone().project(cam);
    assert(Math.abs(screen.x) < 0.9 && Math.abs(screen.y) < 0.85 && Math.abs(screen.z) < 1);
  }
  const c = swimmer('crown', cam.position);
  ocean.animals.push(c);
  pairView(ocean, cam, ship, dt, {
    render() {
      assert(!ship.visible && !c.root.visible && a.root.visible && b.root.visible);
    },
  });
  assert(c.root.visible && ship.visible);
  pool.dispose();
  pairView(ocean, cam, ship, dt, renderer);
  assert(!ocean.watch);
}
console.log('Encounter matching, steering, clearance, signals, escape and release verified.');
