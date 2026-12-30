import * as T from 'three';

const { min, max, abs, sin, sqrt, PI } = Math;
const { clamp, smoothstep } = T.MathUtils;
const reach = 60;
const lowestSlope = Math.cos((76 * PI) / 180);
const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Keep the original transforms available to terrain settlement and vibration.
// The instanced visibility channel is separate from the spring's resting pose.
// Only pay for a masked geometry/material pair after the first extraction.
function looseStones(mesh) {
  const original = mesh.geometry,
    surface = mesh.material,
    depth = mesh.customDepthMaterial;
  const hidden = new Map(),
    records = [];
  let mask;
  function masked(m) {
    const compile = m.onBeforeCompile,
      key = m.customProgramCacheKey();
    m.customProgramCacheKey = () => key + '-tractor';
    m.onBeforeCompile = function (s, renderer) {
      compile.call(this, s, renderer);
      s.vertexShader =
        'attribute float extracted;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `
        if(extracted>.5){gl_Position=vec4(2.,2.,2.,1.);return;}
        #include <begin_vertex>`,
        );
    };
    return m;
  }
  function install() {
    mask = new T.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count), 1);
    mask.setUsage(T.DynamicDrawUsage);
    mesh.geometry = original.clone();
    mesh.geometry.setAttribute('extracted', mask);
    const copy = surface.clone();
    copy.onBeforeCompile = surface.onBeforeCompile;
    copy.customProgramCacheKey = surface.customProgramCacheKey;
    mesh.material = masked(copy);
    mesh.customDepthMaterial = masked(
      depth?.clone() || new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }),
    );
  }
  // Tile rebuilds can place a completely different stone into the same slot.
  // The rotation and size stay fixed, while a live spring may move x/z by cm.
  function same(q, a, k) {
    return (
      q.signature === a[k] &&
      q.second === a[k + 8] &&
      abs(q.x - a[k + 12]) < 0.19 &&
      abs(q.z - a[k + 14]) < 0.19
    );
  }
  function sync() {
    if (!mask) return;
    const a = mesh.instanceMatrix.array;
    let dirty = false;
    for (let i = 0, k = 0; i < mesh.count; i++, k += 16) {
      const row = hidden.get(a[k]);
      const value = row && row.some((q) => same(q, a, k)) ? 1 : 0;
      if (mask.array[i] !== value) {
        mask.array[i] = value;
        dirty = true;
      }
    }
    if (dirty) mask.needsUpdate = true;
  }
  function mark(q, on) {
    if (on) {
      if (!mask) install();
      if (records.length === 192) mark(records[0], false);
      records.push(q);
      if (!hidden.has(q.signature)) hidden.set(q.signature, []);
      hidden.get(q.signature).push(q);
    } else {
      const list = hidden.get(q.signature);
      list.splice(list.indexOf(q), 1);
      records.splice(records.indexOf(q), 1);
      if (!list.length) hidden.delete(q.signature);
    }
    sync();
  }
  function sample(index, candidates) {
    const a = mesh.instanceMatrix.array,
      k = index * 16;
    // Keep the tracking id when the regional instance buffer is compacted,
    // even when two stones have identical rotation and scale.
    const prior = candidates.find((q) => q.batch?.mesh === mesh && same(q.address, a, k));
    const key =
      prior?.key ??
      [mesh.uuid, a[k], a[k + 8], Math.round(a[k + 12] * 4), Math.round(a[k + 14] * 4)].join(':');
    return { index, signature: a[k], second: a[k + 8], x: a[k + 12], z: a[k + 14], key };
  }
  function copy(q) {
    if (q.index >= mesh.count || !same(q, mesh.instanceMatrix.array, q.index * 16)) return;
    const m = surface.clone();
    if (mesh.instanceColor && m.color) {
      const color = new T.Color();
      mesh.getColorAt(q.index, color);
      m.color.multiply(color);
    }
    const proxy = new T.Mesh(original, m);
    mesh.getMatrixAt(q.index, proxy.matrix);
    proxy.matrix.premultiply(mesh.matrixWorld);
    proxy.matrix.decompose(proxy.position, proxy.quaternion, proxy.scale);
    proxy.castShadow = proxy.receiveShadow = true;
    mark(q, true);
    return proxy;
  }
  function dispose() {
    if (!mask) return;
    mesh.geometry.dispose();
    mesh.material.dispose();
    mesh.customDepthMaterial.dispose();
    mesh.geometry = original;
    mesh.material = surface;
    mesh.customDepthMaterial = depth;
    records.length = 0;
    hidden.clear();
  }
  const matches = (q, index) =>
    q?.batch?.mesh === mesh && same(q.address, mesh.instanceMatrix.array, index * 16);
  return { mesh, sync, sample, matches, copy, mark, dispose, hidden: (i) => !!mask?.array[i] };
}

function reticle() {
  const root = new T.Group();
  root.name = 'Tractor alignment';
  const u = {
    time: { value: 0 },
    lock: { value: 0 },
    head: { value: new T.Vector3() },
    tail: { value: new T.Vector3() },
    radius: { value: 1 },
  };
  const ring = new T.Mesh(
    new T.PlaneGeometry(2, 2).rotateX(-PI / 2),
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `
      varying vec2 p;
      void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
      varying vec2 p;
      uniform float time,lock;
      void main(){
        float d=length(p),a=atan(p.y,p.x);
        float mark=smoothstep(.24,.31,cos(4.*a+time*1.24));
        float tick=smoothstep(.87,.93,cos(36.*a-time*.7));
        float aa=max(.009,fwidth(d));
        float sweep=abs(d-.765);
        float first=1.-smoothstep(.021,.021+aa,sweep);
        float second=(1.-smoothstep(.028,.028+aa,abs(d-.88)))*max(mark,.72*tick);
        float alpha=clamp(first+second+.54*exp(-13.*sweep),0.,1.);
        vec3 line=mix(vec3(.04,.16,.23),vec3(.31,1.,.96),max(first,second));
        gl_FragColor=vec4(mix(line,vec3(.87,1.,.83),lock*.38),alpha);
      }`,
    }),
  );
  ring.renderOrder = 12;
  root.add(ring);
  // Flowing filaments narrow toward the physical pickup lens. Drawing these
  // in world space preserves parallax and occlusion in both pilot views.
  const geometry = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2, 2));
  geometry.instanceCount = reduced ? 64 : 216;
  const flow = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      vertexShader: `
      uniform vec3 head,tail;
      uniform float radius,time,lock;
      varying vec2 q;
      varying float shine;
      void main(){
        float id=float(gl_InstanceID);
        float r=fract(id*.754877666);
        float t=fract(id*.618034+time*(.51+.23*r));
        float a=mod(id,3.)*2.094395+5.*t-time*2.+r*.88;
        vec3 dir=normalize(head-tail+vec3(.0,.00001,.0));
        vec3 side=normalize(cross(dir,vec3(1.,0.,0.)));
        vec3 across=cross(dir,side);
        vec3 radial=side*cos(a)+across*sin(a);
        vec3 xyz=mix(tail,head,t)+radial*mix(radius*(.55+.44*r),.085,t);
        vec4 eye=viewMatrix*vec4(xyz,1.);
        vec2 axis=normalize((mat3(viewMatrix)*dir).xy+vec2(.0001));
        float size=.009+.029*r*r;
        eye.xy+=mat2(axis.y,-axis.x,axis.x,axis.y)*(position.xy*size*vec2(1.,2.75));
        gl_Position=projectionMatrix*eye;
        q=position.xy;
        shine=lock*smoothstep(0.,.14,t)*(1.-smoothstep(.91,1.,t))*(.62+.37*r);
      }`,
      fragmentShader: `
      varying vec2 q; varying float shine;
      void main(){
        float s=1.-smoothstep(.04,1.,dot(q,q));
        gl_FragColor=vec4(mix(vec3(.06,.65,1.),vec3(.83,1.,.9),s*s),s*shine);
      }`,
    }),
  );
  flow.frustumCulled = false;
  flow.renderOrder = 13;
  root.add(flow);
  root.visible = false;
  return {
    root,
    show(time, pos, radius, origin, pull) {
      root.visible = true;
      ring.position.copy(pos);
      ring.scale.setScalar(radius * (1.32 + 0.04 * sin(4 * time)));
      u.time.value = time * (reduced ? 0.3 : 1);
      u.head.value.copy(origin);
      u.tail.value.copy(pos);
      u.radius.value = radius;
      u.lock.value = pull;
      flow.visible = pull > 0.01;
    },
    dispose() {
      root.removeFromParent();
      for (const mesh of [flow, ring]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}

export function tractorField(env) {
  const subjects = [],
    stones = [],
    candidates = [];
  env.traverse((o) => {
    const rock = o.isMesh && o.userData.response === 'rock';
    if (o.isInstancedMesh) {
      if (rock) stones.push(looseStones(o));
    } else if (o.userData.collectible || rock) subjects.push(o);
  });
  const fx = reticle();
  env.add(fx.root);
  const v = new T.Vector3(),
    ray = new T.Vector3(),
    centre = new T.Vector3();
  const pending = [];
  let clock = 0,
    focus = null,
    lift = null,
    elapsed = 0;
  function visibleInScene(o) {
    for (let node = o; node; node = node.parent) {
      if (!node.visible) return false;
      if (node === env) return true;
    }
    return false;
  }
  function clearPath(state, origin, q) {
    const dist = q.distance;
    ray.subVectors(q.point, origin).normalize();
    const limit = dist - min(0.4, q.radius * 0.35);
    if (state.buildingHit?.(origin, ray, limit)) return false;
    if (state.b?.giant) return true;
    const stride = clamp(dist / 32, 0.26, 0.83);
    for (let i = stride; i < limit; i += stride) {
      const x = origin.x + i * ray.x,
        z = origin.z + i * ray.z,
        y = origin.y + i * ray.y;
      if (y < state.H(x, z) - 0.04 || (state.b?.i === 0 && y < -1.15)) return false;
    }
    return true;
  }
  function scan(state, beam) {
    const { origin, direction, range = reach } = beam;
    const tangent = Math.tan(beam.angle);
    const previous = candidates.splice(0);
    const selected = beam.key && previous.find((q) => q.key === beam.key);
    const list = [];
    function consider(root, batch, index, p, radius, stone = !!batch) {
      v.subVectors(p, origin);
      const d2 = v.lengthSq();
      if (d2 > reach * reach || d2 < 0.01) return;
      const distance = sqrt(d2);
      if (-v.y < lowestSlope * distance - 0.015) return;
      const depth = direction.dot(v);
      const miss = sqrt(max(0, d2 - depth * depth));
      const area = tangent * max(depth, 0) + radius * 0.84;
      const ratio = miss / max(0.01, area);
      const illuminated = depth > 0 && ratio <= 1 && distance <= range + radius;
      if (stone && state.b?.i === 0 && p.y < -1.15) return;
      const preferred = batch ? batch.matches(selected, index) : beam.key === root.uuid;
      const locked = batch ? batch.matches(focus, index) : focus?.root === root;
      const score = ratio + distance * 0.003 + (stone ? 0.54 : 0) - (locked ? 0.08 : 0);
      list.push({
        point: p.clone(),
        label: stone ? 'Stone' : root.userData.collectible.label,
        radius,
        distance,
        stone,
        score,
        illuminated,
        root,
        batch,
        index,
        preferred,
      });
    }
    for (const o of subjects) {
      if (o.userData.captured || o.userData.inTransit || !visibleInScene(o)) continue;
      if (!o.userData.collectible) {
        o.updateWorldMatrix(true, false);
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        const bounds = o.geometry.boundingSphere;
        const radius = bounds.radius * o.matrixWorld.getMaxScaleOnAxis();
        if (radius < 0.063 || radius > 0.42) continue;
        centre.copy(bounds.center).applyMatrix4(o.matrixWorld);
        consider(o, null, -1, centre, radius, true);
        continue;
      }
      const { radius = 0.8, offset = 0 } = o.userData.collectible;
      o.getWorldPosition(centre);
      centre.y += offset;
      consider(o, null, -1, centre, radius);
    }
    for (const batch of stones) {
      const mesh = batch.mesh;
      if (!visibleInScene(mesh)) continue;
      mesh.updateWorldMatrix(true, false);
      const a = mesh.instanceMatrix.array;
      for (let i = 0, k = 0; i < mesh.count; i++, k += 16) {
        if (batch.hidden(i)) continue;
        const size2 = a[k + 8] ** 2 + a[k + 9] ** 2 + a[k + 10] ** 2;
        // Limit extraction to small loose stones without a solid flight collider.
        if (size2 < 0.004 || size2 > 0.1764) continue;
        centre.set(a[k + 12], a[k + 13], a[k + 14]).applyMatrix4(mesh.matrixWorld);
        if (abs(centre.x - origin.x) > reach || abs(centre.z - origin.z) > reach) continue;
        const r = sqrt(size2);
        centre.y += r * 0.32;
        consider(null, batch, i, centre, r * 1.12);
      }
    }
    list.sort(
      (a, b) =>
        Number(b.preferred) - Number(a.preferred) ||
        Number(b.illuminated) - Number(a.illuminated) ||
        a.score - b.score,
    );
    let checks = 0,
      rocks = 0;
    for (const q of list) {
      if (q.stone && (rocks >= 12 || checks++ >= 22)) continue;
      if (!clearPath(state, origin, q)) continue;
      if (q.stone) rocks++;
      if (q.batch) {
        q.address = q.batch.sample(q.index, previous);
        q.key = q.address.key;
      } else q.key = q.root.uuid;
      candidates.push(q);
    }
    focus = candidates.find((q) => q.illuminated && (!beam.key || q.key === beam.key)) || null;
    candidates.sort((a, b) => Number(a.stone) - Number(b.stone) || a.distance - b.distance);
  }
  function absorb() {
    if (lift || !focus) return false;
    const q = focus,
      root = q.root;
    let proxy;
    if (q.batch) {
      proxy = q.batch.copy(q.address);
      if (!proxy) return false;
    } else {
      if (!root.visible || root.userData.captured) return false;
      root.updateWorldMatrix(true, false);
      proxy = root.clone(true);
      root.matrixWorld.decompose(proxy.position, proxy.quaternion, proxy.scale);
      root.userData.capturing = true;
      root.visible = false;
    }
    proxy.position.sub(q.point);
    const group = new T.Group();
    group.name = 'Tractor lift';
    group.position.copy(q.point);
    group.add(proxy);
    env.add(group);
    elapsed = 0;
    lift = { q, proxy, group, duration: 1.72 + 0.011 * q.distance };
    candidates.length = 0;
    return true;
  }
  function finish(success) {
    const { q, group, proxy } = lift;
    group.removeFromParent();
    if (q.batch) {
      if (!success) q.batch.mark(q.address, false);
      proxy.material.dispose();
    } else {
      delete q.root.userData.capturing;
      if (success) q.root.userData.captured = true;
      q.root.visible = !success;
      proxy.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
      });
    }
    if (success) pending.push({ label: q.label, id: q.root?.userData.travellerId });
    lift = focus = null;
    elapsed = 0;
    fx.root.visible = false;
  }
  function update(dt, state, beam) {
    for (const batch of stones) batch.sync();
    for (const root of subjects) if (root.userData.captured) root.visible = false;
    clock += dt;
    if (!beam || !state.local?.active) {
      if (lift) finish(false);
      candidates.length = 0;
      focus = null;
      fx.root.visible = false;
      return;
    }
    if (!lift) {
      scan(state, beam);
      if (!focus) {
        fx.root.visible = false;
        return;
      }
      fx.show(clock, focus.point, max(0.41, focus.radius), beam.origin, 0);
      return;
    }
    const { group, q, duration } = lift;
    if (q.root) q.root.visible = false;
    elapsed += dt;
    const f = min(1, elapsed / duration);
    if (f >= 1) {
      finish(true);
      return;
    }
    const travel = f * f * (2 - f);
    const size = 1 - 0.94 * smoothstep(f, 0.31, 1);
    group.position.lerpVectors(q.point, beam.origin, travel);
    group.position.y += min(1.7, q.distance * 0.16) * sin(PI * f);
    group.rotation.y = (reduced ? 0.64 : 4.2) * f * f;
    group.rotation.z = 0.105 * sin(PI * f);
    group.scale.setScalar(size);
    fx.show(
      clock,
      group.position,
      max(0.21, max(0.41, q.radius) * size),
      beam.origin,
      smoothstep(f, 0, 0.08) * (1 - smoothstep(f, 0.87, 1)),
    );
  }
  return {
    update,
    absorb,
    targets: () => candidates,
    register(root) {
      if (!subjects.includes(root)) subjects.push(root);
    },
    unregister(root) {
      const i = subjects.indexOf(root);
      if (i >= 0) subjects.splice(i, 1);
      if (focus?.root === root) focus = null;
    },
    takePassenger: () => pending.shift() ?? null,
    takeCargo: () => pending.shift()?.label ?? null,
    get focus() {
      return focus;
    },
    get busy() {
      return !!lift;
    },
    get progress() {
      return lift ? elapsed / lift.duration : 0;
    },
    dispose() {
      if (lift) finish(false);
      fx.dispose();
      for (const batch of stones) batch.dispose();
      focus = null;
      pending.length = candidates.length = 0;
    },
  };
}
