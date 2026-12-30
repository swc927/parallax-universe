import * as T from 'three';
import { reefFish } from './reef-fish.js';
import { reefCoral } from './reef-coral.js';

// A shallow reef can be seen straight through the moving surface as the
// pilot passes overhead. Stream the nearest shoal in fixed sea coordinates.
// The open ocean stays opaque at the horizon and beyond the shelf.
export function shallows(env, water, height) {
  const { material } = water;
  const centre = new T.Vector3();
  material.uniforms.reefShelf = { value: centre };
  material.transparent = true;
  water.renderOrder = -1;
  material.fragmentShader =
    'uniform vec3 reefShelf;\n' +
    material.fragmentShader.replace(
      'gl_FragColor=vec4(outgoingLight,alpha);',
      `
      vec2 reefDelta=worldPosition.xz-reefShelf.xy;
      float reefDistance=length(reefDelta*vec2(1.15,.86));
      float shallow=(1.-smoothstep(3.3,7.5,reefDistance+chop.y*1.9))*reefShelf.z;
      shallow*=smoothstep(.32,.92,theta)*(1.-clamp(bubbles+impactFoam,0.,1.));
      gl_FragColor=vec4(outgoingLight,alpha*(1.-shallow*.62));`,
    );
  let bed, fish, corals, sand;
  function grow() {
    bed = new T.Group();
    bed.name = 'Shallow reef';
    fish = reefFish(bed);
    corals = reefCoral(bed);
    for (const { root } of fish.targets) root.scale.multiplyScalar(1.34);
    // Real geometry below the water. The seabed extends past the transition
    // so no light from the sky dome leaks through between coral formations.
    sand = new T.Mesh(
      new T.CircleGeometry(25, 64).rotateX(-Math.PI / 2),
      new T.MeshStandardMaterial({ color: 0x458689, roughness: 0.93 }),
    );
    sand.position.y = -0.018;
    bed.add(sand);
    bed.scale.setScalar(1.35);
    env.add(bed);
  }
  return {
    update(dt, t, cam, day) {
      const { x, z, y } = cam.position;
      const cx = Math.round(x / 48) * 48,
        cz = Math.round(z / 48) * 48;
      const d = Math.hypot(x - cx, z - cz, y + 1);
      const strength =
        (1 - T.MathUtils.smoothstep(d, 11, 22)) * T.MathUtils.smoothstep(day, 0.01, 0.46);
      const active = strength > 0.005 && height(cx, cz) < -6.5;
      centre.set(cx, cz, active ? strength : 0);
      if (!active) {
        if (bed) bed.visible = false;
        return;
      }
      if (!bed) grow();
      bed.visible = true;
      bed.position.set(cx, -5.3, cz - 1.2);
      fish.update(dt, t, cam);
      corals.update(dt, t);
    },
    dispose() {
      if (!bed) return;
      fish.dispose();
      corals.dispose();
      sand.geometry.dispose();
      sand.material.dispose();
      bed.removeFromParent();
    },
  };
}
