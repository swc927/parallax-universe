import * as T from 'three';
import { satellite } from './satellite.js';

// Planet, name, mean distance and radius in km, period in days, tint, phase,
// inclination in degrees. JPL mean dimensions; orientation and phases are illustrative.
const orbits = [
  ['mars', 'Phobos', 9375, 11.08, 0.3187, 0xb6a598, 2.92, 1.1],
  ['mars', 'Deimos', 23457, 6.2, 1.2625, 0xb2a094, 3.25, 1.8],
  ['jupiter', 'Io', 421800, 1821.49, 1.762732, 0xe5bb62, 3.39, 0],
  ['jupiter', 'Europa', 671100, 1560.8, 3.525463, 0xdabfa2, 3.78, 0.5],
  ['jupiter', 'Ganymede', 1070400, 2631.2, 7.155588, 0xbcb3a3, 2.93, 0.2],
  ['jupiter', 'Callisto', 1882700, 2410.3, 16.69044, 0xaa9684, 2.61, 0.3],
  ['saturn', 'Mimas', 186000, 198.2, 0.942422, 0xf5edf0, 3.53, 1.6],
  ['saturn', 'Enceladus', 238400, 252.1, 1.370218, 0xdceeff, 4.52, 0],
  ['saturn', 'Rhea', 527200, 763.5, 4.517503, 0xefe7dd, 2.4, 0.3],
  ['saturn', 'Titan', 1221900, 2574.76, 15.945448, 0xf3b75d, 3.21, 0.3],
  ['uranus', 'Titania', 436298, 788.9, 8.705869, 0xccbdad, 3.1, 0.1],
  ['uranus', 'Oberon', 583511, 761.4, 13.463237, 0xa49a8f, 3.39, 0.1],
  ['neptune', 'Triton', 354800, 1352.6, 5.8792, 0xdbd2cd, 2.99, 157.3],
];
export function skyGuide(id) {
  const moons = orbits.filter((row) => row[0] === id).map((row) => row[1]);
  if (id === 'earth')
    return 'Watch for the Moon, a solar-powered satellite and a modular research station. The spacecraft are fictional and enlarged for visibility. ';
  if (id === 'moon') return 'A survey satellite passes over the Moon. ';
  if (!moons.length) return '';
  return (
    'Look for ' +
    new Intl.ListFormat('en').format(moons) +
    ' in orbit. ' +
    (id === 'saturn' ? 'The ice in the inner rings circles faster. ' : '')
  );
}
const tau = Math.PI * 2,
  V = (...a) => new T.Vector3(...a);
export function nearbySpace(scene, texture) {
  const actors = new Map(),
    sphere = new T.SphereGeometry(1, 36, 20);
  const delta = V(),
    offset = V(),
    tangent = V(),
    normal = V(),
    axis = V(1, 0, 0),
    basis = new T.Matrix4();
  let active = null;
  function create(b) {
    const group = new T.Group(),
      items = [];
    const satellites = orbits.filter((row) => row[0] === b.id);
    for (const [, name, radius, size, period, tint, angle, tilt] of satellites) {
      const mesh = new T.Mesh(
        sphere,
        new T.MeshStandardMaterial({
          map: texture('moon'),
          color: new T.Color(tint).multiplyScalar(2.3),
          roughness: 0.89,
          envMapIntensity: 0.1,
        }),
      );
      mesh.name = name;
      mesh.userData.base = mesh.material.color.clone();
      if (b.id === 'mars') mesh.geometry = sphere.clone().scale(1, 0.78, 1.2);
      items.push({
        mesh,
        radius: radius / b.r,
        scale: size / b.r,
        period,
        angle,
        tilt: (tilt * Math.PI) / 180,
      });
      group.add(mesh);
    }
    // Illustrative spacecraft. Their apparent sizes are exaggerated so they can be
    // picked out against the planet. The orbit remains centred on its parent.
    function add(kind, origin, up, period, scale) {
      const mesh = satellite(kind);
      for (const part of mesh.children) part.material = part.material.clone();
      const u = V(...origin),
        v = V(...up)
          .cross(u)
          .setLength(u.length());
      const h = u.clone().cross(v).normalize();
      items.push({ mesh, u, v, h, period: period / 86400, scale, kind });
      group.add(mesh);
    }
    if (b.id === 'earth') {
      add(0, [-1.45, 0.422, 0.57], [0.22, 0.91, -0.27], 10340, 0.107);
      add(1, [-0.327, -0.869, 0.695], [-0.21, 1, 0.42], 6440, 0.068);
    } else if (b.id === 'moon') add(0, [1.02, 0.51, 0.51], [0, 1, 0.6], 10380, 0.077);
    else if (b.id === 'mars') add(0, [-1.26, -0.65, 0.34], [0.1, 1, -0.23], 15900, 0.082);
    if (b.id === 'saturn') {
      // Small icy aggregates with angular rate proportional to r^(-3/2).
      const count = 1250,
        clusters = new T.InstancedMesh(
          new T.IcosahedronGeometry(1, 0),
          new T.MeshStandardMaterial({ color: 0xe1cfb4, roughness: 0.92, envMapIntensity: 0.12 }),
          count,
        );
      const k = new T.Object3D();
      clusters.frustumCulled = false;
      let seed = 222;
      const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
      const grains = Array.from({ length: count }, () => {
        const r = rand() < 0.7 ? 1.54 + rand() * 0.4 : 2.08 + rand() * 0.24;
        return [
          r,
          tau * rand(),
          (rand() - 0.5) * 0.047,
          0.0014 + Math.pow(rand(), 4) * 0.008,
          tau / (0.203 * Math.pow(r / 1.7, 1.5)),
        ];
      });
      group.add(clusters);
      group.userData.rings = (days, d) => {
        clusters.position.copy(b.group3.position);
        clusters.scale.copy(b.group3.scale);
        clusters.quaternion.copy(b.group3.quaternion);
        clusters.visible = d < 15;
        if (!clusters.visible) return;
        for (let j = 0; j < count; j++) {
          const [r, a, y, s, w] = grains[j],
            f = a + days * w;
          k.position.set(r * Math.sin(f), y, r * Math.cos(f));
          k.rotation.set(a, f, 2 * f);
          k.scale.set(s * 1.25, s * 0.76, s);
          k.updateMatrix();
          clusters.setMatrixAt(j, k.matrix);
        }
        clusters.instanceMatrix.needsUpdate = true;
      };
    }
    group.userData.items = items;
    actors.set(b, group);
    scene.add(group);
    return group;
  }
  return (b, pos, days) => {
    if (active) active.visible = false;
    if (!b.group3?.visible || b.deep || b.star) return;
    const d = pos.distanceTo(b.pos) / b.r;
    if (d > 60) return;
    active = actors.get(b) || create(b);
    active.visible = true;
    active.userData.rings?.(days, d);

    const sun = b.disk.material.uniforms.sunDir.value;
    const shadow = b.disk.material.uniforms.occluders.value;
    let n = 0;
    for (const obj of active.userData.items) {
      const { mesh, radius, scale, period, angle = 0, tilt = 0, u, v, h, kind } = obj;
      const a = angle + (tau * (days % period)) / period;
      if (u) {
        offset.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
        tangent.copy(u).multiplyScalar(-Math.sin(a)).addScaledVector(v, Math.cos(a)).normalize();
        normal.crossVectors(tangent, h).normalize();
        // The solar wings follow the orbit while the bus slowly rolls.
        mesh.quaternion.setFromRotationMatrix(basis.makeBasis(tangent, h, normal));
        mesh.rotateX(0.98 + Math.sin(a) * 0.26);
        mesh.rotateZ(kind ? 0.2 : -0.24);
      } else {
        offset
          .set(Math.sin(a), 0, Math.cos(a))
          .applyAxisAngle(axis, tilt)
          .applyQuaternion(b.group3.quaternion)
          .multiplyScalar(radius);
        mesh.rotation.y = a;
        shadow[n++].set(offset.x, offset.y, offset.z, scale);
      }
      const along = offset.dot(sun);
      const light =
        along > 0
          ? 1
          : 0.055 + 0.945 * T.MathUtils.smoothstep(offset.lengthSq() - along * along, 0.92, 1.08);
      if (u) {
        for (const part of mesh.children) part.material.color.setScalar(light);
      } else mesh.material.color.copy(mesh.userData.base).multiplyScalar(light);
      delta.subVectors(b.pos, pos).divideScalar(b.r).add(offset);
      const range = delta.length();
      // This shares the globe's local depth scale so transits and occultations work.
      const factor = Math.min(b.group3.scale.x, 151000 / Math.max(0.001, range));
      mesh.position.copy(delta).multiplyScalar(factor);
      const fade = u ? T.MathUtils.smoothstep(range, 0.055, 0.78) : 1;
      mesh.scale.setScalar(scale * factor * fade);
      mesh.visible = range > 0.055;
    }
  };
}
