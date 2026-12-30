import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const templates = [];
// All photovoltaic tiles use the same mipmapped cell pattern, including back faces.
// Thin bus bars fade into the average colour when an array is only a few pixels wide.
function solarCells() {
  const n = 128,
    pixels = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const edge = Math.min(x, y, n - 1 - x, n - 1 - y);
      const c =
        edge < 2
          ? [147, 151, 173]
          : x % 32 === 0 || y % 64 === 0
            ? [102, 130, 175]
            : x % 16 < 1 || y % 16 < 1
              ? [60, 82, 138]
              : [30 + (Math.floor(y / 16) % 3), 51, 121 + 8 * Math.sin(x * 0.056)];
      pixels.set([...c, 255], 4 * (x + y * n));
    }
  const map = new T.DataTexture(pixels, n, n);
  map.colorSpace = T.SRGBColorSpace;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
let cellMaterial;
const structure = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.36 });
const v = (p) => new T.Vector3(...p);
const silver = 0xb0bccb,
  white = 0xe7ebef,
  shade = 0x35404d,
  black = 0x171c25,
  gold = 0xe9ab48,
  copper = 0xb16c26;
const up = v([0, 1, 0]),
  face = [0, 0, 1];

// Build a two-unit model once per design. Clones share both batched draw calls.
export function satellite(kind) {
  if (templates[kind]) return templates[kind].clone();
  cellMaterial ??= new T.MeshStandardMaterial({
    map: solarCells(),
    metalness: 0.27,
    roughness: 0.23,
    envMapIntensity: 1.25,
  });
  const frame = [],
    cells = [];
  function add(g, p, color) {
    g.translate(...p);
    if (color === null) {
      cells.push(g);
      return;
    }
    const col = new T.Color(color),
      count = g.attributes.position.count;
    const colors = new T.BufferAttribute(new Float32Array(count * 3), 3);
    for (let i = 0; i < count; i++) colors.setXYZ(i, col.r, col.g, col.b);
    g.setAttribute('color', colors);
    frame.push(g);
  }
  function box(p, size, color) {
    add(new T.BoxGeometry(...size), p, color);
  }
  function axial(g, p, d, color) {
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, v(d).normalize()));
    add(g, p, color);
  }
  function cyl(p, r, h, color, d = [0, 1, 0], rTop = r, n = 12) {
    axial(new T.CylinderGeometry(rTop, r, h, n), p, d, color);
  }
  function beam(a, b, r, color) {
    const u = v(a),
      w = v(b);
    cyl(u.clone().lerp(w, 0.5).toArray(), r, u.distanceTo(w), color, w.sub(u).toArray(), r, 5);
  }
  function dish(p, r, d) {
    const at = (h) =>
      v(p)
        .addScaledVector(v(d).normalize(), r * h)
        .toArray();
    cyl(at(-0.25), r * 0.21, 0.55 * r, shade, d);
    cyl(at(-0.048), r * 0.16, 0.1 * r, silver, d, r * 0.36);
    // Open, concave reflector and an offset receiver on three slim struts.
    const bowl = new T.LatheGeometry(
      [
        [0, 0],
        [0.34, 0.025],
        [0.76, 0.135],
        [1, 0.236],
        [1, 0.254],
        [0.76, 0.16],
        [0.34, 0.043],
        [0, 0.018],
      ].map(([x, y]) => new T.Vector2(x * r, y * r)),
      20,
    );
    axial(bowl, p, d, white);
    const rotation = new T.Quaternion().setFromUnitVectors(up, v(d).normalize());
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 * Math.PI) / 3;
      const rim = v([Math.cos(a) * r * 0.93, 0.24 * r, Math.sin(a) * r * 0.93])
        .applyQuaternion(rotation)
        .add(v(p));
      beam(rim.toArray(), at(0.83), r * 0.026, shade);
    }
    cyl(at(0.85), r * 0.095, r * 0.21, gold, d);
  }
  function optics(x, y, z, r) {
    for (const [length, radius, color] of [
      [0, 1, shade],
      [0.19, 0.88, silver],
      [0.28, 0.75, black],
      [0.36, 0.48, 0x236692],
    ]) {
      cyl([x, y, z + length * r], r * radius, r * 0.25, color, face);
    }
  }
  if (kind === 0) {
    // Crinkled multilayer insulation around the instrument bus.
    const foil = new T.BoxGeometry(0.345, 0.315, 0.328, 6, 6, 6),
      pos = foil.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const q = v([pos.getX(i), pos.getY(i), pos.getZ(i)]);
      q.multiplyScalar(1 + 0.033 * Math.sin(q.x * 724 + q.y * 229 + q.z * 451));
      pos.setXYZ(i, q.x, q.y, q.z);
    }
    foil.computeVertexNormals();
    add(foil, [0, 0, 0], gold);
    for (const s of [-1, 1]) {
      box([0, s * 0.164, 0], [0.37, 0.023, 0.35], silver);
      box([s * 0.149, 0, 0.166], [0.021, 0.31, 0.018], copper);
      cyl([s * 0.203, 0, 0], 0.051, 0.096, shade, [1, 0, 0]);
      cyl([s * 0.25, 0, 0], 0.035, 0.056, gold, [1, 0, 0]);
      for (let i = 0; i < 3; i++) box([s * (0.43 + i * 0.229), 0, 0], [0.224, 0.298, 0.014], null);
      for (const h of [-1, 1]) {
        box([s * 0.654, h * 0.154, 0], [0.692, 0.011, 0.018], silver);
        beam([s * 0.249, 0, 0], [s * 0.318, h * 0.152, 0], 0.008, silver);
      }
      box([s * 0.654, 0, -0.012], [0.692, 0.014, 0.012], gold);
      for (let i = 0; i < 4; i++)
        box([s * (0.31 + i * 0.228), 0, 0], [0.011, 0.302, 0.02], i === 0 ? gold : shade);
    }
    optics(-0.032, -0.015, 0.184, 0.097);
    box([0.101, 0.025, 0.168], [0.052, 0.194, 0.026], shade);
    for (let i = 0; i < 5; i++) box([0.101, 0.095 - i * 0.035, 0.185], [0.05, 0.009, 0.009], silver);
    dish([0.012, 0.237, 0], 0.16, [0.22, 0.66, 0.72]);
    cyl([-0.113, -0.232, 0], 0.013, 0.149, white);
    cyl([-0.113, -0.31, 0], 0.032, 0.051, shade);
    cyl([0.073, -0.225, 0], 0.069, 0.124, shade, [0, 1, 0], 0.092);
    cyl([0.073, -0.283, 0], 0.058, 0.016, black);
    beam([-0.139, 0.153, -0.127], [-0.348, 0.326, -0.124], 0.007, silver);
    cyl([-0.346, 0.33, -0.124], 0.016, 0.052, gold);
  } else {
    // A triangular service truss carries four independently mounted solar masts.
    for (const s of [-1, 1]) {
      for (const h of [-1, 1]) box([s * 0.48, h * 0.039, -0.036], [0.89, 0.013, 0.065], silver);
      for (let j = 1; j < 10; j++)
        beam(
          [s * 0.092 * j, j % 2 ? 0.04 : -0.04, -0.004],
          [s * 0.092 * (j + 1), j % 2 ? -0.04 : 0.04, -0.004],
          0.009,
          white,
        );
      for (let k = 0; k < 2; k++) {
        const x = s * (0.605 + k * 0.285);
        const off = (k === 0 ? 1 : -1) * 0.049;
        cyl([x, 0, -0.025], 0.046, 0.104, gold, [1, 0, 0]);
        for (const h of [-1, 1]) {
          const len = 0.322 + h * off;
          box([x, h * (0.092 + len / 2), -0.019], [0.013, len + 0.106, 0.022], silver);
          for (let j = 0; j < 2; j++)
            box([x, h * (0.1 + (len * (j + 0.5)) / 2), 0], [0.22, len / 2 - 0.007, 0.015], null);
          for (const a of [-1, 1])
            box([x + 0.105 * a, h * (0.1 + len / 2), 0], [0.009, len, 0.021], copper);
        }
      }
    }
    function cabin(p, r, h, d) {
      cyl(p, r, h, white, d);
      for (const s of [-1, 1]) {
        const end = (f) =>
          v(p)
            .addScaledVector(v(d), s * h * f)
            .toArray();
        cyl(end(0.365), r * 1.02, h * 0.044, silver, d);
        cyl(end(0.466), r * 1.014, h * 0.047, shade, d);
        cyl(end(0.528), r * 0.77, h * 0.076, gold, d);
      }
    }
    cabin([0, 0, 0.081], 0.103, 0.605, [0, 1, 0]);
    cabin([0, -0.143, 0.093], 0.077, 0.63, [1, 0, 0]);
    cabin([-0.196, 0.143, 0.045], 0.059, 0.278, [1, 0, 0]);
    cabin([0.21, 0.041, 0.083], 0.063, 0.179, [0, 1, 0]);
    cabin([0, -0.13, 0.229], 0.075, 0.175, face);
    optics(0, -0.13, 0.325, 0.068);
    for (let j = 0; j < 4; j++)
      box([0, 0.061 + j * 0.043, 0.181], [0.098, 0.018, 0.015], j === 2 ? 0x34658a : shade);
    dish([0.223, 0.163, 0.1], 0.088, [0.44, 0.62, 0.65]);
    beam([-0.25, -0.14, 0.158], [-0.416, -0.213, 0.188], 0.017, silver);
    beam([-0.416, -0.213, 0.188], [-0.317, -0.341, 0.265], 0.016, white);
    cyl([-0.416, -0.213, 0.188], 0.027, 0.048, gold, face);
    cyl([-0.317, -0.341, 0.265], 0.025, 0.055, shade, face);
    cyl([0, 0.384, 0.081], 0.008, 0.139, silver);
    box([0, 0.42, 0.081], [0.139, 0.014, 0.014], gold);
  }
  const model = new T.Group();
  model.add(
    new T.Mesh(mergeGeometries(frame), structure),
    new T.Mesh(mergeGeometries(cells), cellMaterial),
  );
  const center = new T.Box3().setFromObject(model).getCenter(new T.Vector3());
  for (const child of model.children) child.geometry.translate(-center.x, -center.y, -center.z);
  templates[kind] = model;
  return model.clone();
}
