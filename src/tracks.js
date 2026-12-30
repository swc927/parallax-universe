import * as T from 'three';

// A rolling pressure map in surface metres. Store peak scour, not a stack
// of decals, so crossing a trail or hovering can't turn the ground black.
const N = 512,
  pitch = 0.375,
  span = N * pitch;
const { smoothstep: smooth } = T.MathUtils;

export function groundTracks(b, region, city, H) {
  if (b.giant || (region?.water && !region.shore)) return null;
  // Red holds the radial profile and green the remaining pressure. Fade
  // only pressure, so the raised edge cannot migrate into the core over time.
  const field = new Uint8Array(2 * N * N);
  const map = new T.DataTexture(field, N, N, T.RGFormat);
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  const centre = new T.Vector2();
  const earth = b.i === 0;
  const cover = new T.Vector2();
  const ice = region?.ice || b.i === 14;
  const vacuum = b.weather === 'Vacuum';
  const grass = earth && (!region || region.trees) && !ice;
  const tint = ice ? [0.39, 0.57, 0.74] : grass ? [0.56, 0.37, 0.32] : [0.43, 0.35, 0.33];
  function install(material, paved = false) {
    const prior = material.onBeforeCompile;
    const key = material.customProgramCacheKey() + '-scour-' + paved + earth;
    material.customProgramCacheKey = () => key;
    material.onBeforeCompile = (shader, renderer) => {
      prior.call(material, shader, renderer);
      shader.uniforms.scourCover = { value: cover };
      shader.uniforms.scourMap = { value: map };
      shader.uniforms.scourCentre = { value: centre };
      shader.uniforms.scourTint = { value: new T.Vector3(...tint) };
      shader.vertexShader =
        'varying vec3 scourPoint;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `#include <project_vertex>
         vec4 scourLocal=vec4(transformed,1.);
         #ifdef USE_INSTANCING
           scourLocal=instanceMatrix*scourLocal;
         #endif
         scourPoint=(modelMatrix*scourLocal).xyz;`,
        );
      // Follow the grain of the existing material. The outer lip is lofted
      // fines settling beyond a denser, smoother, discoloured core.
      shader.fragmentShader =
        `varying vec3 scourPoint;
        uniform sampler2D scourMap;
        uniform vec2 scourCentre,scourCover;
        uniform vec3 scourTint;
        ` +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `
          #include <color_fragment>
          // A damp sheen in rain and a broken dusting of snow. Apply
          // before pressure so a passing hull clears the lighter layer.
          float coat=0.;
          if(scourCover.x+scourCover.y>.001 && scourPoint.y>-1.15){
            vec2 grain=texture2D(map,scourPoint.xz*.18).rg;
            coat=smoothstep(.025,.42,grain.r+grain.g*.68);
            diffuseColor.rgb*=1.-(.17+.24*coat)*scourCover.x;
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.58,.69,.82),
              (.08+.49*coat)*scourCover.y);
          }
          vec2 scourOffset=scourPoint.xz-scourCentre;
          float scourRange=max(abs(scourOffset.x),abs(scourOffset.y));
          float scoured=0.;
          if(scourRange<${span / 2}. ${paved ? '&& abs(scourPoint.y-.02)<.024' : earth ? '&& scourPoint.y>-1.15' : ''}){
            vec2 coord=scourPoint.xz;
            vec2 grit=texture2D(map,coord*.11).rg;
            vec2 chips=texture2D(map,coord*.52).gr;
            vec2 jitter=clamp((grit+chips*.46-.31)*1.65,vec2(-.48),vec2(.48));
            vec2 printData=texture2D(scourMap,.5+(scourOffset+jitter)/${span}.).rg;
            float depth=printData.r;
            float amount=printData.g*(1.-smoothstep(${span / 2 - 14}.,${span / 2 - 1}.,scourRange))*${paved ? '.52' : '1.'};
            float streaks=.89+.17*sin(depth*33.+jitter.y*8.);
            scoured=smoothstep(.18,.84,depth)*amount*streaks;
            float deposit=smoothstep(.04,.23,depth)*(1.-smoothstep(.23,.45,depth))*amount;
            diffuseColor.rgb*=mix(vec3(1.),scourTint,scoured);
            diffuseColor.rgb*=1.+deposit*clamp(.07+1.24*chips.r,.08,.55);
          }
        `,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `
          #include <roughnessmap_fragment>
          roughnessFactor*=(1.-scoured*.29)*(1.-scourCover.x*(.28+.39*coat));
        `,
          );
    };
  }
  function installPaving(env) {
    if (!city) return;
    const seen = new Set();
    env.traverse(({ material: m }) => {
      if (
        m?.isMeshStandardMaterial &&
        !seen.has(m) &&
        m.customProgramCacheKey().startsWith('stone-slab')
      ) {
        install(m, true);
        seen.add(m);
      }
    });
  }

  // Move in integer texels so distant terrain updates never shift a print.
  function recenter(x, z) {
    const dx = Math.round((x - centre.x) / pitch),
      dz = Math.round((z - centre.y) / pitch);
    if (Math.max(Math.abs(dx), Math.abs(dz)) < N / 4) return;
    if (Math.max(Math.abs(dx), Math.abs(dz)) >= N) field.fill(0);
    else {
      const offset = 2 * (dz * N + dx);
      if (offset > 0) field.copyWithin(0, offset);
      else field.copyWithin(-offset, 0);
      if (dz > 0) field.fill(0, 2 * N * (N - dz));
      else field.fill(0, 0, -2 * N * dz);
      for (let j = 0; j < N; j++) {
        const row = j * N;
        if (dx > 0) field.fill(0, 2 * (row + N - dx), 2 * (row + N));
        else field.fill(0, 2 * row, 2 * (row - dx));
      }
    }
    centre.x += dx * pitch;
    centre.y += dz * pitch;
  }

  function imprint(x, z, power) {
    const cx = (x - centre.x) / pitch + N / 2 - 0.5,
      cz = (z - centre.y) / pitch + N / 2 - 0.5;
    const radius = (4.7 - 0.86 * power + 0.18 * Math.sin(x * 0.62 + z * 0.39)) / pitch;
    for (let j = Math.floor(cz - radius); j <= cz + radius; j++) {
      for (let i = Math.floor(cx - radius); i <= cx + radius; i++) {
        const d2 = ((i - cx) ** 2 + (j - cz) ** 2) / (radius * radius);
        if (d2 >= 1) continue;
        const id = 2 * (j * N + i);
        const profile = Math.round(255 * (1 - d2)),
          pressure = Math.round(255 * power);
        if (profile * pressure > field[id] * field[id + 1]) {
          field[id] = profile;
          field[id + 1] = pressure;
        }
      }
    }
  }

  let last = null,
    age = 0,
    peak = 0;
  function update(dt, state) {
    if (earth) {
      const blend = 1 - Math.exp(-dt * 1.35);
      cover.x += (Number(!!state.weather && !state.snow) - cover.x) * blend;
      cover.y += (Number(!!state.weather && !!state.snow) - cover.y) * blend;
    }
    age += dt / (vacuum ? 0.76 : state.weather ? 0.13 : 0.36);
    const loss = Math.floor(age);
    if (loss) {
      age -= loss;
      if (peak) {
        for (let n = 1; n < field.length; n += 2) field[n] = Math.max(0, field[n] - loss);
        map.needsUpdate = true;
        peak = Math.max(0, peak - loss);
      }
    }
    if (!state.local?.active) {
      last = null;
      return;
    }
    const { x, y, z } = state.craft.position;
    const floor = H(x, z);
    const power =
      (1 - smooth(y - floor - 0.61, 3, vacuum ? 14 : 19)) ** 1.5 *
      (1 - 0.19 * smooth(state.local.speed || 0, 8, 50));
    if (power < 0.06 || (earth && floor < -1.15)) {
      last = null;
      return;
    }
    const dist = last ? Math.hypot(last.x - x, last.z - z) : Infinity;
    if (!loss && dist < 0.16 && Math.abs(power - last.power) < 0.015) return;
    recenter(x, z);
    // Fill the swept path at low frame rates. Never join teleport endpoints.
    const steps = dist < 12 ? Math.max(1, Math.ceil(dist / 0.47)) : 1;
    for (let i = 1; i < steps; i++) {
      const f = i / steps;
      imprint(
        last.x + (x - last.x) * f,
        last.z + (z - last.z) * f,
        last.power + (power - last.power) * f,
      );
    }
    imprint(x, z, power);
    peak = Math.max(peak, Math.ceil(255 * power));
    map.needsUpdate = true;
    last = { x, z, power };
  }
  return { install, installPaving, update, dispose: () => map.dispose() };
}
