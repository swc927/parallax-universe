import * as T from 'three';

const motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const { sin, cos, sqrt, abs, min, max } = Math;

// Horizontal deflection from a radial jet plus an unsteady crossflow. The two
// spring axes settle independently, even if a hover ends in a sudden ascent.
export class Gust {
  x = 0;
  z = 0;
  vx = 0;
  vz = 0;
  step(dt, t, state, x, y, z, frequency = 10) {
    const p = state?.local?.active && state.craft.position;
    const dx = p ? x - p.x : 0,
      dz = p ? z - p.z : 0,
      dy = p ? p.y - y : 0;
    const w = p ? max(0, 1 - (dx * dx + dz * dz + 1.3 * dy * dy) / 400) : 0;
    if (!w && abs(this.x) + abs(this.z) + abs(this.vx) + abs(this.vz) < 0.0008) {
      this.x = this.z = this.vx = this.vz = 0;
      return false;
    }
    const r = sqrt(dx * dx + dz * dz + 2);
    const phase = x * 1.17 + z * 0.7;
    const a = t * frequency * 0.83 + phase;
    const energy =
      w * w * (motion?.matches ? 0.19 : 1) * (1 + min(0.28, (state?.local?.speed || 0) * 0.012));
    const pressure = (energy * (0.77 + 0.21 * sin(t * 6.1 - r * 0.9))) / r;
    const targetX = dx * pressure + energy * (0.31 * sin(a) + 0.11 * sin(a * 1.91));
    const targetZ = dz * pressure + energy * (0.29 * cos(a * 1.05) + 0.13 * sin(a * 1.6));
    const n = max(1, Math.ceil(dt * frequency * 4)),
      step = dt / n;
    for (let j = 0; j < n; j++) {
      this.vx += step * frequency * ((targetX - this.x) * frequency - 1.09 * this.vx);
      this.vz += step * frequency * ((targetZ - this.z) * frequency - 1.09 * this.vz);
      this.x += step * this.vx;
      this.z += step * this.vz;
    }
    return true;
  }
}

// Write the true instance matrices so cast shadows follow the motion. Retain
// exact resting poses independently of the moving regional tile buffer.
function instances(mesh, kind) {
  const attr = mesh.instanceMatrix,
    a = attr.array,
    rest = new Float32Array(a.length);
  const moving = new Map();
  const rock = kind === 'rock',
    hanging = kind === 'swing',
    crown = kind === 'crown';
  const bend = { pine: 0.094, shrub: 0.28, crown: 0.094, swing: -0.55 }[kind];
  // Regional meshes can be refilled at any time. Anchor each new batch to
  // its original height so a reloaded tile never doubles the displacement.
  const anchorY = new Float32Array(attr.count);
  let version = -1,
    revision = 0;
  attr.setUsage(T.DynamicDrawUsage);
  return (dt, t, state) => {
    const refill = attr.version !== version;
    if (refill) {
      rest.set(a.subarray(0, mesh.count * 16));
      for (let j = 0; j < mesh.count; j++) anchorY[j] = a[16 * j + 13];
      moving.clear();
      attr.clearUpdateRanges();
      version = attr.version;
    }
    const p = state.local?.active && state.craft.position;
    const H = state.H;
    const settle = !hanging && H?.revision && (refill || H.revision !== revision);
    if (settle) revision = H.revision;
    if (!settle && !p && !moving.size) return;
    let first = Infinity,
      last = -1;
    for (let i = 0; i < mesh.count * 16; i += 16) {
      const x = rest[i + 12],
        z = rest[i + 14];
      if (settle) {
        const y = anchorY[i >> 4] + H.shift(x, z);
        if (Math.abs(y - rest[i + 13]) > 1e-5) {
          rest[i + 13] = a[i + 13] = y;
          first = min(i, first);
          last = i + 16;
        }
      }
      if ((!p || abs(x - p.x) > 20 || abs(z - p.z) > 20) && !moving.has(i)) continue;
      const y = rest[i + 13],
        h = abs(rest[i + 5]);
      const level = kind === 'pine' ? y + h * 0.67 : y;
      if ((!p || abs(level - p.y) > 18) && !moving.has(i)) continue;
      const spring = moving.get(i) || new Gust();
      if (!spring.step(dt, t, state, x, level, z, rock ? 33 : hanging ? 8 : 12)) {
        if (!moving.delete(i)) continue;
        a.set(rest.subarray(i, i + 16), i);
      } else {
        moving.set(i, spring);
        const { x: u, z: v } = spring;
        if (rock) {
          const size = sqrt(rest[i] ** 2 + rest[i + 1] ** 2 + rest[i + 2] ** 2);
          const loose = 0.051 / (1 + size * size * 9);
          a[i + 12] = x + loose * (u + 0.46 * v);
          a[i + 13] = y + loose * abs(u - v) * 0.93;
          a[i + 14] = z + loose * (v - 0.46 * u);
        } else {
          const tilt = h * bend;
          a[i + 4] = rest[i + 4] + tilt * u;
          a[i + 6] = rest[i + 6] + tilt * v;
          if (crown || hanging) {
            const offset = tilt * (crown ? 1.27 : -0.5);
            a[i + 12] = x + offset * u;
            a[i + 14] = z + offset * v;
          }
        }
      }
      first = min(i, first);
      last = i + 16;
    }
    if (last > first && !refill) {
      // A culled batch may still have an unsent range from the previous step.
      const pending = attr.updateRanges[0];
      if (pending) {
        first = min(first, pending.start);
        last = max(last, pending.start + pending.count);
        attr.clearUpdateRanges();
      }
      attr.addUpdateRange(first, last - first);
      attr.needsUpdate = true;
      version = attr.version;
    }
  };
}

// Blade and frond topology from groundCover. Root vertices stay pinned.
// The field and fronds have separate Lambert materials and receive shadows.
function cover(mesh, kind, jet, clock) {
  const m = mesh.material,
    compile = m.onBeforeCompile,
    key = m.customProgramCacheKey;
  const tip =
    kind === 'grass'
      ? '(gl_VertexID % 3 == 2 ? 0.085 : 0.0)'
      : '0.044 * float((gl_VertexID / 6) % 4 + ((gl_VertexID % 6 == 1 || gl_VertexID % 6 >= 4) ? 1 : 0))';
  m.customProgramCacheKey = () => 'rotorwash-' + kind;
  m.onBeforeCompile = function (s, r) {
    compile.call(this, s, r);
    s.uniforms.gustSource = jet;
    s.uniforms.gustTime = clock;
    s.vertexShader =
      'uniform vec4 gustSource; uniform float gustTime;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 deltaJet = position - gustSource.xyz;
      float wind = max(0.0, 1.0 - dot(deltaJet,deltaJet)/324.0);
      float flex = ${tip} * gustSource.w * wind * wind;
      if(flex > 0.0) {
        float wave = sin(gustTime*12.0 - length(deltaJet.xz)*2.4 + position.x*.7);
        transformed.xz += flex * (deltaJet.xz / max(0.45,length(deltaJet.xz)) * (1.0 + wave*.32) + vec2(wave*.31,-wave*.2));
        transformed.y -= flex * (.36+.18*wave);
      }
    `,
      );
  };
  return () => {
    m.onBeforeCompile = compile;
    m.customProgramCacheKey = key;
  };
}

export function proximityResponse(env) {
  const batches = [],
    cleanup = [];
  const jet = { value: new T.Vector4(0, 0, 0, 0) },
    clock = { value: 0 };
  env.traverse((mesh) => {
    const kind = mesh.userData.response;
    if (!kind) return;
    if (mesh.isInstancedMesh) batches.push(instances(mesh, kind));
    else if (kind === 'grass' || kind === 'fern') cleanup.push(cover(mesh, kind, jet, clock));
  });
  return {
    update(dt, state) {
      if (!(dt > 0)) return;
      clock.value += dt;
      const p = state.craft.position;
      jet.value.set(p.x, p.y, p.z, state.local?.active ? (motion?.matches ? 0.19 : 1) : 0);
      for (const batch of batches) batch(dt, clock.value, state);
    },
    dispose() {
      for (const fn of cleanup) fn();
      batches.length = cleanup.length = 0;
    },
  };
}
