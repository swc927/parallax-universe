import * as T from 'three';

const { min, max, abs, hypot, sqrt, sin, cos, PI } = Math;
const { smoothstep, clamp } = T.MathUtils;
const V = (x, y, z) => new T.Vector3(x, y, z);
const hidden = new T.Matrix4().makeScale(0.0001, 0.0001, 0.0001).setPosition(0, -4000, 0);

// Chip the corners of one shared chunk. Matching positions on adjacent
// faces get the same displacement to avoid cracks in the fragment.
function fractureStone() {
  const g = new T.BoxGeometry(1, 1, 1, 3, 3, 3);
  const points = g.attributes.position;
  const colors = [];
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i),
      y = points.getY(i),
      z = points.getZ(i);
    const grain = sin(x * 127.3 + y * 237.7 + z * 92.5);
    const corners = Number(abs(x) > 0.49) + Number(abs(y) > 0.49) + Number(abs(z) > 0.49);
    const chip = (corners === 3 ? 0.56 : corners === 2 ? 0.84 : 1) + grain * 0.111;
    points.setXYZ(i, x * chip + grain * 0.039, y * chip, z * chip + sin(grain * 3) * 0.037);
    const albedo = 0.73 + grain * 0.18;
    colors.push(albedo, albedo, albedo);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

// Buildings share instanced batches with other buildings and the street.
// Record only the relevant slots. A moving district may reassign them, so
// persistent damage belongs to a site address, never to an instance index.
export function demolition(env, modern = false) {
  const visible = new Map(),
    history = new Map(),
    moving = new Set();
  const controller = {};
  const probe = new T.Mesh(),
    ray = new T.Raycaster(),
    normal = new T.Matrix3();
  const bounds = new T.Box3(),
    scratch = V(),
    cuts = [];
  const shardGeo = fractureStone(),
    shardMat = new T.MeshStandardMaterial({
      roughness: 0.91,
      metalness: modern ? 0.12 : 0.024,
      flatShading: true,
      vertexColors: true,
    });
  const fallbackMaterial = probe.material,
    fallbackGeometry = probe.geometry;
  const matrix = new T.Matrix4(),
    pose = new T.Object3D(),
    tmp = new T.Object3D();
  const dirty = new Set();
  let time = 0;
  function create(x, y, z, w, d, h) {
    const key = [x, z, y, w, d].join('/');
    return {
      x,
      y,
      z,
      w,
      d,
      h,
      key,
      controller,
      modern,
      remaining: Infinity,
      broken: false,
      slots: [],
      bounds: new T.Box3(),
    };
  }

  function rebind() {
    for (const b of visible.values()) {
      b.slots.length = 0;
      b.bounds.makeEmpty();
      b.motion = null;
      if (b.pile) {
        env.remove(b.pile);
        b.pile.dispose();
        b.pile = null;
      }
    }
    visible.clear();
    moving.clear();
  }

  function bind(b, mesh, index) {
    if (!b) return;
    if (!visible.has(b.key)) {
      visible.set(b.key, b);
      const state = history.get(b.key);
      b.broken = !!state;
      b.remaining = state ? max(0, state.remaining) : Infinity;
      if (state) moving.add(b);
    }
    const g = mesh.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    mesh.getMatrixAt(index, matrix);
    b.bounds.union(bounds.copy(g.boundingBox).applyMatrix4(matrix));
    b.slots.push({ mesh, index });
  }

  // The envelope rejects entire blocks. Test individual mesh triangles for
  // roof overhangs, round towers and openings in an otherwise solid skyline.
  function buildingHit(origin, direction, limit = 210) {
    if (limit <= 0 || !visible.size) return null;
    ray.set(origin, direction);
    ray.far = limit;
    let hit = null;
    for (const b of visible.values()) {
      if (b.broken || !ray.ray.intersectBox(b.bounds, scratch)) continue;
      if (!b.bounds.containsPoint(origin) && scratch.distanceTo(origin) > ray.far) continue;
      for (const { mesh, index } of b.slots) {
        probe.geometry = mesh.geometry;
        probe.material = mesh.material;
        mesh.getMatrixAt(index, probe.matrixWorld);
        cuts.length = 0;
        probe.raycast(ray, cuts);
        for (const cut of cuts) {
          if (cut.distance > ray.far) continue;
          ray.far = cut.distance;
          const n = cut.face.normal
            .clone()
            .applyNormalMatrix(normal.getNormalMatrix(probe.matrixWorld));
          if (n.dot(direction) > 0) n.negate();
          hit = { point: cut.point, normal: n, kind: 'building', building: b };
        }
      }
    }
    return hit;
  }

  function damage(hit) {
    const b = hit?.building;
    if (b?.controller !== controller || history.has(b.key) || !visible.has(b.key)) return null;
    const target = visible.get(b.key);
    const { x, y, z, w, d, h } = target;
    const duration = 1.04 + sqrt((2 * h) / 9.81);
    history.set(b.key, { start: time, point: hit.point.clone(), duration, remaining: h });
    // Bound memory in the streaming outer districts. Local waterfronts
    // contain fewer buildings than this budget.
    if (history.size > 384) {
      for (const key of history.keys())
        if (!visible.has(key)) {
          history.delete(key);
          break;
        }
    }
    target.broken = true;
    target.remaining = h;
    moving.add(target);
    return { x, y, z, w, d, h, modern, duration };
  }

  // Derive release times from the struck side and floor height. Giving a
  // large slab several independent sections keeps a tower from falling as
  // one rigid box. Long posts and small fittings retain their own geometry.
  function breakUp(b, state) {
    let seed = Math.round(b.x * 9301 + b.z * 49297 + b.h * 12473) >>> 0 || 1;
    const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const { point } = state;
    const az = Math.atan2(b.z - point.z, b.x - point.x) + 0.15;
    const size = min(b.w, b.d),
      radius = hypot(b.w, b.d, b.h);
    const chunks = [],
      fall = [];
    const unit = max(0.65, size * 0.238, Math.cbrt((b.w * b.h * b.d) / 149));
    const color = new T.Color();
    function trajectory(s, x, y, z, scale, rotation, chunk = false) {
      const level = clamp((y - b.y) / b.h, 0, 1);
      const dx = x - point.x,
        dz = z - point.z,
        dist = hypot(dx, y - point.y, dz);
      const kick = 1 - smoothstep(dist, 0, max(3, size * 0.65));
      const outward = Math.atan2(dz, dx) + (rng() - 0.5) * 1.45;
      const begin = 0.025 + 0.089 * rng() + 0.17 * level + 0.19 * min(1, dist / radius);
      const lean = level * min(b.h * 0.14, size * 0.48);
      const travel = 0.07 + min(1.9, size * 0.22) * rng() + kick * 1.9;
      const ux = travel * cos(outward) + lean * cos(az);
      const uz = travel * sin(outward) + lean * sin(az);
      const core = 1 - smoothstep(hypot((x - b.x) / b.w, (z - b.z) / b.d), 0.06, 0.64);
      const sy = chunk ? min(0.62, 0.28 * scale.y) : scale.y;
      const height = min(y, b.y + 0.035 + (0.15 + core * 0.74) * rng() * min(1.07, b.h * 0.114));
      const up = (0.1 + rng() * 0.76) * kick;
      const flight = (up + sqrt(up * up + 19.62 * max(0.025, y - height))) / 9.81;
      const spin = new T.Quaternion().setFromEuler(
        new T.Euler(
          (rng() - 0.5) * (chunk ? 0.89 : 1.02),
          (rng() - 0.5) * 2.4,
          (rng() - 0.5) * (chunk ? 0.89 : 1.22),
        ),
      );
      // Posts settle roughly horizontally. Broad slabs land broken only a
      // few degrees apart. Their tops stay visible among fallen trim.
      if (!chunk && scale.y > max(scale.x, scale.z) * 1.8)
        spin.setFromEuler(new T.Euler(PI * 0.47, (rng() - 0.5) * PI, (rng() - 0.5) * 0.28));
      else spin.premultiply(rotation);
      return {
        ...s,
        chunk,
        x,
        y,
        z,
        scale,
        sy,
        rotation,
        spin,
        ux,
        uz,
        begin,
        up,
        height,
        flight,
        shake: 0.03 + 0.15 * rng(),
        phase: rng() * 2 * PI,
      };
    }
    // Reserve the finite fragment budget for the largest structural
    // volumes first. Antennas and detail pieces continue to fall in place.
    for (const s of b.slots) {
      s.mesh.getMatrixAt(s.index, matrix);
      s.volume = abs(matrix.determinant());
    }
    b.slots.sort((a, b) => b.volume - a.volume);
    for (const s of b.slots) {
      s.mesh.getMatrixAt(s.index, matrix);
      matrix.decompose(tmp.position, tmp.quaternion, tmp.scale);
      const { x, y, z } = tmp.position;
      const { x: w, y: h, z: d } = tmp.scale;
      const part = trajectory(s, x, y, z, tmp.scale.clone(), tmp.quaternion.clone());
      const large =
        max(w, h, d) > unit * 1.28 && min(w, d) > 0.59 && (h > 0.32 || w * d > size * size * 0.49);
      const lamp = !!s.mesh.material.emissive?.getHex();
      part.remove = large || lamp || max(w, h, d) > min(7, size * 0.74);
      // Upper floors initially move as a coherent assembly, then shed
      // their cladding as the structural wave reaches them.
      part.split = part.begin + 0.15 + 0.32 * clamp((y - b.y) / b.h, 0, 1);
      fall.push(part);
      if (!large || chunks.length >= 210) continue;
      const nx = clamp(Math.round(w / unit), 1, 6),
        nz = clamp(Math.round(d / unit), 1, 6),
        ny = clamp(Math.round(h / (unit * 0.87)), 1, 10);
      if (s.mesh.instanceColor) s.mesh.getColorAt(s.index, color);
      else color.copy(s.mesh.material.color);
      const round =
        s.mesh.geometry.type === 'CylinderGeometry' || s.mesh.geometry.type === 'SphereGeometry';
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++)
          for (let k = 0; k < nz; k++) {
            if (chunks.length >= 210) break;
            const a = (i + 0.5) / nx - 0.5,
              c = (k + 0.5) / nz - 0.5;
            if (round && a * a + c * c > 0.26) continue;
            const local = V(a * w, ((j + 0.5) / ny - 0.5) * h, c * d)
              .applyQuaternion(tmp.quaternion)
              .add(tmp.position);
            const scale = V(w / nx, h / ny, d / nz).multiplyScalar(0.81 + rng() * 0.18);
            const item = trajectory(
              { index: chunks.length },
              local.x,
              local.y,
              local.z,
              scale,
              tmp.quaternion.clone(),
              true,
            );
            item.col = color
              .clone()
              .lerp(new T.Color(modern ? 0x535f67 : 0x70513c), 0.48)
              .multiplyScalar(0.46 + rng() * 0.74);
            item.split = part.split;
            item.begin = part.begin;
            chunks.push(item);
          }
    }
    if (chunks.length) {
      const pile = (b.pile = new T.InstancedMesh(shardGeo, shardMat, chunks.length));
      pile.name = 'Fractured masonry';
      pile.castShadow = pile.receiveShadow = true;
      pile.frustumCulled = false;
      for (const p of chunks) {
        pile.setColorAt(p.index, p.col);
        p.mesh = pile;
      }
      fall.push(...chunks);
      env.add(pile);
    }
    b.motion = fall;
  }

  function update(dt) {
    time += dt;
    for (const b of moving) {
      const state = history.get(b.key);
      const age = time - state.start;
      if (!b.motion) breakUp(b, state);
      for (const p of b.motion) {
        const t = max(0, age - p.begin);
        if ((p.remove && age >= p.split) || (p.chunk && age < p.split)) matrix.copy(hidden);
        else {
          // Chunks inherit the initial fall of the parent wall.
          const f = min(1, t / p.flight);
          const after = max(0, t - p.flight);
          const bounce = sin(after * (16 + p.phase)) * Math.exp(-after * 7);
          const slide = f * (1.44 - 0.44 * f);
          const lift = min(0.3, p.flight * 0.13) * abs(bounce);
          const y = after > 0 ? p.height + lift : p.y + p.up * t - 4.905 * t * t;
          pose.position.set(p.x + p.ux * slide, y, p.z + p.uz * slide);
          pose.quaternion.copy(p.rotation).slerp(p.spin, smoothstep(f, 0, 1));
          if (after > 0) pose.rotateZ(p.shake * bounce);
          pose.scale.copy(p.scale);
          if (p.chunk) pose.scale.y = T.MathUtils.lerp(p.scale.y, p.sy, smoothstep(f, 0.39, 0.95));
          matrix.compose(pose.position, pose.quaternion, pose.scale);
        }
        p.mesh.setMatrixAt(p.index, matrix);
        dirty.add(p.mesh);
      }
      // Clearance follows the drop of the top storey, allowing the
      // flight controller to descend once the roof has reached the ground.
      state.remaining = b.remaining = max(0, b.h - 4.905 * max(0, age - 0.34) ** 2);
      if (age >= state.duration) {
        b.remaining = state.remaining = 0;
        moving.delete(b);
        b.motion = null;
        if (b.pile) {
          b.pile.computeBoundingSphere();
          b.pile.frustumCulled = true;
        }
      }
    }
    // A facade and an animated lantern may share a material buffer. Upload
    // all modified records together even on frames with no visible shadows.
    for (const mesh of dirty) {
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.needsUpdate = true;
    }
    dirty.clear();
  }
  function dispose() {
    rebind();
    history.clear();
    fallbackGeometry.dispose();
    fallbackMaterial.dispose();
    shardGeo.dispose();
    shardMat.dispose();
  }
  return { create, rebind, bind, buildingHit, damage, update, dispose };
}
