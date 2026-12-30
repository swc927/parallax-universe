import { Vector3, MathUtils } from 'three';
const { min, max, abs, hypot, tan, PI } = Math;
const { damp } = MathUtils;
const sight = new Vector3(),
  eye = new Vector3(),
  center = new Vector3();
// An observation camera independent of the ship's physical follow control.
// Frame both animals along their common broadside and respect local relief.
export function pairView(ocean, cam, ship, dt, renderer) {
  const pair = ocean.target?.encounter?.pair;
  if (!pair || !ocean.watch) {
    ocean.watch = null;
    return renderer.render(ocean.scene, cam);
  }
  const { a, b } = pair,
    p = a.position,
    q = b.position;
  const view = ocean.watch;
  center.lerpVectors(p, q, 0.5);
  sight.set(p.z - q.z, 0, q.x - p.x);
  if (sight.lengthSq() < 0.1) sight.copy(view.axis || new Vector3(0, 0, 1));
  sight.normalize();
  if (!view.axis) {
    if (sight.dot(eye.subVectors(cam.position, center)) < 0) sight.negate();
    view.axis = sight.clone();
  }
  // Don't whip the camera around when the swimmers pass one another.
  if (view.axis.dot(sight) < 0) sight.negate();
  view.axis.lerp(sight, 1 - Math.exp(-dt * 2.45)).normalize();
  cam.fov = cam.aspect < 1 ? 73 : 52;
  const cone = tan((cam.fov * PI) / 360);
  // The veilray extends beyond either side of its snout-to-tail length.
  const radius = max(
    a.length * (a.kind === 'veilray' ? 0.74 : 0.56),
    b.length * (b.kind === 'veilray' ? 0.74 : 0.56),
  );
  const across = hypot(p.x - q.x, p.z - q.z);
  const minDistance = max(
    2.7,
    (across * 0.6 + radius * 1.15) / (cone * cam.aspect),
    (0.63 * abs(p.y - q.y) + radius * 0.7) / cone,
  );
  const near = abs(eye.subVectors(p, q).dot(view.axis)) * 0.5;
  const distance = minDistance + near * 0.84;
  view.distance = max(distance * 0.94, damp(view.distance ?? distance, distance, 4.2, dt));
  eye.copy(center).addScaledVector(view.axis, view.distance);
  eye.y += view.distance * 0.26;
  for (const animal of [p, q]) {
    for (let i = 1; i <= 12; i++) {
      const f = i / 12;
      const bound =
        ocean.local.H(animal.x + (eye.x - animal.x) * f, animal.z + (eye.z - animal.z) * f) + 0.32;
      eye.y = max(eye.y, animal.y + (bound - animal.y) / f);
    }
  }
  eye.y = min(-0.35, eye.y);
  cam.position.copy(eye);
  cam.lookAt(center);
  cam.updateProjectionMatrix();
  // A third animal can swim through this remote camera. Omit only
  // intersecting bodies in this pass, never from the simulation or saves.
  const omitted = (view.omitted ??= new Set());
  omitted.clear();
  for (const swimmer of ocean.animals) {
    if (swimmer === a || swimmer === b || !swimmer.root.visible) continue;
    const reach = swimmer.length * (swimmer.kind === 'veilray' ? 0.82 : 0.66) + 0.48;
    if (swimmer.position.distanceToSquared(eye) < reach * reach) {
      omitted.add(swimmer);
      swimmer.root.visible = false;
    }
  }
  const show = ship.visible;
  ship.visible = false;
  try {
    renderer.render(ocean.scene, cam);
  } finally {
    ship.visible = show;
    for (const swimmer of omitted) swimmer.root.visible = true;
  }
}
