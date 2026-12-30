import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const cached = [];
const steel = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.61, roughness: 0.375 });
const graphite = 0x303844,
  tyre = 0x161c22,
  alloy = 0x737f8a,
  chrome = 0xabb9c1,
  brass = 0xb18b59;
const up = new T.Vector3(0, 1, 0);

// Each mount uses a local frame with the pad extending towards +Z and its hinge across X.
export function landingGear(index) {
  if (!cached[index]) {
    const parts = [];
    function leg(x, y, z, yaw, rake) {
      function fit(geo, p, colour) {
        geo
          .translate(...p)
          .rotateY(yaw)
          .translate(x, 0, z);
        const rgb = new T.Color(colour);
        const count = geo.attributes.position.count;
        const attr = new T.BufferAttribute(new Float32Array(count * 3), 3);
        for (let i = 0; i < count; i++) attr.setXYZ(i, rgb.r, rgb.g, rgb.b);
        parts.push(geo.setAttribute('color', attr));
      }
      function rod(start, end, radius, colour, sides = 8, tip = radius) {
        const a = new T.Vector3(...start),
          b = new T.Vector3(...end);
        const tube = new T.CylinderGeometry(tip, radius, a.distanceTo(b), sides);
        tube.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, b.clone().sub(a).normalize()));
        fit(tube, a.lerp(b, 0.5).toArray(), colour);
      }
      const pivot = (h, d, w, r, c, n) => rod([-w, h, d], [w, h, d], r, c, n);
      fit(new T.BoxGeometry(0.272, 0.067, 0.142), [0, y, 0], graphite);
      fit(new T.BoxGeometry(0.247, 0.018, 0.128), [0, y - 0.034, 0], alloy);
      const top = y - 0.05,
        ankle = -0.528;
      pivot(top, 0, 0.102, 0.043, graphite);
      pivot(top, 0, 0.114, 0.026, brass, 6);
      const along = (t) => [0, top + (ankle - top) * t, rake * t];
      rod(along(0), along(0.46), 0.051, alloy, 10, 0.044);
      rod(along(0.32), along(0.5), 0.049, brass, 10);
      rod(along(0.5), along(0.57), 0.046, graphite, 10);
      rod(along(0.57), along(1), 0.03, chrome, 10);
      for (const s of [-1, 1]) {
        const outer = [s * 0.106, y - 0.024, -0.04];
        const elbow = [s * 0.063, ankle + 0.103, rake - 0.126];
        rod(outer, elbow, 0.017, graphite);
        rod(elbow, [s * 0.048, ankle, rake], 0.013, alloy);
      }
      pivot(ankle + 0.103, rake - 0.126, 0.083, 0.021, brass, 6);
      pivot(ankle, rake, 0.076, 0.042, graphite);
      pivot(ankle, rake, 0.083, 0.022, chrome, 6);
      // Flared octagonal pad and replaceable sole, on the local -0.61 ground plane.
      const pad = (h, depth, lower, upper, colour) => {
        const shape = new T.CylinderGeometry(upper, lower, depth, 8, 1, false, Math.PI / 8);
        fit(shape.scale(0.88, 1, 1.16), [0, h, rake], colour);
      };
      pad(-0.6, 0.02, 0.14, 0.144, tyre);
      pad(-0.58, 0.02, 0.147, 0.14, alloy);
      pad(-0.556, 0.028, 0.135, 0.087, graphite);
    }
    if (index === 1) {
      // Kestrel's three hardpoints sit aft of the wing sensors and under the nose keel.
      leg(0, -0.254, -1.088, Math.PI, 0.184);
      for (const s of [-1, 1]) leg(s * 1.283, -0.185, 1.051, s * 0.536, 0.214);
    } else if (index === 3) {
      // One hydraulic support just inside each of the three lift rotors.
      for (let n = 0; n < 3; n++) {
        const a = Math.PI + (n * Math.PI * 2) / 3;
        leg(0.85 * Math.sin(a), -0.157, 0.85 * Math.cos(a), a, 0.22);
      }
    } else if (index === 4) {
      leg(0, -0.186, -1.23, Math.PI, 0.22);
      for (const side of [-1, 1]) leg(side * 0.57, -0.304, 0.82, side * 1.21, 0.255);
    } else if (index === 5) {
      for (const side of [-1, 1]) {
        leg(side * 0.98, -0.419, -0.85, side * 2.24, 0.129);
        leg(side * 0.98, -0.419, 0.75, side * 0.83, 0.129);
      }
    } else {
      // Vesper's plate gaps avoid its six downward-facing sensors. Halo rests on the ring.
      const r = index === 0 ? 1.356 : 1.59;
      for (let j = 0; j < 4; j++) {
        const a = (Math.PI * (j + 0.5)) / 2;
        leg(
          r * Math.sin(a),
          index === 0 ? -0.258 : -0.201,
          r * Math.cos(a),
          a,
          index === 0 ? 0.215 : 0.15,
        );
      }
    }
    cached[index] = mergeGeometries(parts);
  }
  const gear = new T.Mesh(cached[index], steel);
  gear.castShadow = gear.receiveShadow = true;
  return new T.Group().add(gear);
}
