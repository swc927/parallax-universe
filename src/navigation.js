import * as T from 'three';
import { catalog } from './catalog.js';
import { V, distLabel, clamp, random } from './space.js';
import { satellite } from './satellite.js';

export function systemOf(b) {
  if (b.i <= 9) return 'Solar System';
  if (b.i <= 11) return 'Proxima Centauri';
  if (b.i === 12) return 'Sirius system';
  if (b.i <= 14) return 'TRAPPIST-1 system';
  return b.group;
}

// Separate the actual travel vector from the vehicle nose. A backwards or
// sideways pilot should never see the world behind them marked as dead ahead.
export function closestCourse(position, direction, lock) {
  let best;
  for (const body of lock ? [lock] : catalog) {
    const to = body.pos.clone().sub(position),
      distance = to.length();
    const radius = Math.asin(Math.min(1, body.r / distance));
    const angle = direction.angleTo(to);
    const intersects = angle <= radius;
    // Prefer the first intercepted disk. Otherwise show the nearest bearing,
    // while explicitly reporting how far off the actual path it is.
    const score = intersects
      ? -1 + Math.min(0.99, Math.log10(Math.max(1, distance)) * 0.03)
      : angle;
    if (!best || score < best.score)
      best = { body, to, distance, radius, angle, score, intersects };
  }
  return best;
}
export function coursePanel() {
  const panel = document.querySelector('#bearing'),
    arrow = panel.querySelector('svg'),
    name = panel.querySelector('strong'),
    range = panel.querySelector('span'),
    status = panel.querySelector('small');
  let lock = null,
    current;
  function draw(cam, position, velocity, orbit) {
    const nose = cam.getWorldDirection(V());
    const moving = velocity.lengthSq() > 0.0001;
    const path = moving && !orbit ? velocity.clone().normalize() : nose;
    current = closestCourse(position, path, lock);
    const { body, angle, to, distance, intersects } = current;
    const dir = to.clone().applyQuaternion(cam.quaternion.clone().invert());
    const bearing = nose.angleTo(to);
    arrow.style.transform = 'rotate(' + (bearing < 0.005 ? 0 : Math.atan2(dir.x, dir.y)) + 'rad)';
    panel.classList.toggle('on-course', intersects);
    name.textContent = body.name;
    const deg = Math.round((angle * 180) / Math.PI);
    status.textContent =
      (lock
        ? 'Locked'
        : orbit
          ? 'Orbit view'
          : intersects
            ? moving
              ? 'Heading to'
              : 'Facing'
            : 'Nearest bearing') +
      ' · ' +
      deg +
      '°';
    range.textContent =
      systemOf(body) + ' · ' + distLabel(Math.max(0, distance - (body.deep ? 0 : body.r)));
    panel.title =
      'Fly to ' +
      body.name +
      ' · ' +
      (dir.z > 0 ? 'Behind you' : Math.round((bearing * 180) / Math.PI) + '° from nose');
    panel.dataset.target = body.id;
    panel.setAttribute('aria-label', 'Fly to ' + body.name + ' on this bearing');
  }
  return {
    draw,
    get lock() {
      return lock;
    },
    set lock(b) {
      lock = b;
    },
    get current() {
      return current?.body;
    },
  };
}

// Small, sunlit fragments and occasional survey hardware are visual markers.
// Keep the astronomical sky fixed. Only this local field has compressed scale.
export function passingField(scene) {
  const root = new T.Group();
  scene.add(root);
  root.visible = false;
  const rand = random(34043),
    offset = V(),
    hull = V(),
    motion = V(),
    last = V();
  const positions = [],
    ends = [],
    colors = [];
  const samples = 1850;
  for (let i = 0; i < samples; i++) {
    const p = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(128);
    const c = new T.Color(
      i % 6 === 0 ? 0xf9ddae : i % 5 === 0 ? 0x76ccff : 0xd5e8ff,
    ).multiplyScalar(0.45 + rand() * 0.84);
    positions.push(...p.toArray(), ...p.toArray());
    colors.push(...c.toArray(), ...c.toArray());
    ends.push(0, 1);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('tail', new T.Float32BufferAttribute(ends, 1));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const field = new T.ShaderMaterial({
    uniforms: {
      offset: { value: offset },
      direction: { value: motion },
      gain: { value: 0 },
      hull: { value: hull },
      drift: { value: 0 },
    },
    vertexColors: true,
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    vertexShader: `uniform vec3 offset,direction,hull;uniform float gain,drift;
    attribute float tail; varying vec4 tint;
    void main(){
      vec3 flow=vec3(.2,-.23,-.62)+fract(position.yzx*1.72)*vec3(.87,.66,.61);
      vec3 p=mod(position-offset+drift*flow+64.,128.)-64.;
      vec3 delta=p-hull;
      float field=1.-smoothstep(1.,8.,length(delta));
      p+=field*normalize(delta+vec3(.0001))*(1.48+.21*sin(drift*7.+position.y));
      float r=length(p),f=smoothstep(3.,10.,r)*(1.-smoothstep(41.,64.,r));
      tint=vec4(color,f*(1.-tail*.86)*gain);
      p+=direction*tail*(.4+1.35*fract(position.x*2.2));
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      gl_PointSize=clamp(58./r,1.25,3.35);
    }`,
    fragmentShader: `varying vec4 tint;
    void main(){gl_FragColor=tint;}`,
  });
  const lines = new T.LineSegments(g, field);
  const dots = new T.Points(g, field);
  lines.frustumCulled = dots.frustumCulled = false;
  root.add(lines, dots);
  // Smoothly shaded, irregular fragments at different distances make turns,
  // acceleration and braking legible even when planets are out of view.
  const rock = new T.IcosahedronGeometry(1, 1);
  const coords = rock.attributes.position;
  for (let i = 0; i < coords.count; i++) {
    const p = V().fromBufferAttribute(coords, i);
    p.multiplyScalar(0.84 + 0.26 * Math.sin(p.x * 11 + p.y * 9 + p.z * 7));
    coords.setXYZ(i, p.x, p.y * 0.76, p.z);
  }
  rock.computeVertexNormals();
  const fragments = new T.InstancedMesh(
    rock,
    new T.MeshStandardMaterial({ roughness: 0.54, metalness: 0.2 }),
    116,
  );
  fragments.frustumCulled = false;
  const matrix = new T.Object3D();
  const bases = Array.from({ length: fragments.count }, (_, i) => {
    fragments.setColorAt(i, new T.Color(i % 3 === 0 ? 0x968579 : 0xa8b9d1));
    return V(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(98);
  });
  root.add(fragments);
  const beacons = [satellite(0), satellite(1)];
  root.add(...beacons);
  const anchors = [V(-8.6, 3.2, -51), V(15, -5, -92)];
  let gain = 0;
  function wrap(p, o, span) {
    return p
      .sub(o)
      .addScalar(span / 2)
      .set(
        T.MathUtils.euclideanModulo(p.x, span),
        T.MathUtils.euclideanModulo(p.y, span),
        T.MathUtils.euclideanModulo(p.z, span),
      )
      .addScalar(-span / 2);
  }
  function reset() {
    offset.setScalar(0);
    field.uniforms.drift.value = 0;
    gain = 0;
    root.visible = false;
  }
  function place(speed, dt, t, reduced, warp, shipPosition) {
    const mag = speed.length();
    const strength = mag > 0 ? clamp(0.38 + 0.185 * Math.log10(1 + mag), 0.38, 1.55) : 0;
    gain += (strength - gain) * (1 - Math.exp(-dt * 7));
    root.visible = !warp;
    if (!root.visible) return;
    if (shipPosition) hull.copy(shipPosition);
    const drift = (field.uniforms.drift.value += dt * (reduced ? 0.23 : 1));
    if (mag > 0) last.copy(speed).normalize();
    motion.copy(last).multiplyScalar(Math.min(1.8, strength) * (reduced ? 0.28 : 1.1));
    offset.addScaledVector(last, dt * strength * (reduced ? 18 : 33));
    field.uniforms.gain.value = Math.max(0.48, gain) * (reduced ? 0.26 : 0.84);
    lines.visible = !reduced && strength > 0;
    const fade = Math.min(1, gain * 2.5) * (reduced ? 0.62 : 1);
    bases.forEach((p, i) => {
      const point = matrix.position.set(
        p.x + drift * (0.11 + (i % 7) * 0.042),
        p.y + drift * (0.08 - (i % 5) * 0.04),
        p.z - drift * (0.08 + (i % 3) * 0.03),
      );
      const d = wrap(point, offset, 98).length();
      const near = 1 - T.MathUtils.smoothstep(point.distanceTo(hull), 1, 9);
      point.y += near * 0.12 * Math.sin(drift * 10 + i);
      const edge = T.MathUtils.smoothstep(d, 5, 12) * (1 - T.MathUtils.smoothstep(d, 33, 49));
      const s =
        Math.max(fade, reduced ? 0.23 : 0.48) * edge * (0.045 + 0.22 * (((i * 17) % 23) / 22) ** 3);
      matrix.rotation.set(i + t * 0.14, i * 2 + t * 0.27, i * 3);
      matrix.scale.set(s, s, s * (0.66 + 0.135 * (i % 6)));
      matrix.updateMatrix();
      fragments.setMatrixAt(i, matrix.matrix);
    });
    fragments.instanceMatrix.needsUpdate = true;
    beacons.forEach((o, i) => {
      const d = wrap(o.position.copy(anchors[i]), offset, 198).length();
      o.scale.setScalar(
        fade * 1.6 * T.MathUtils.smoothstep(d, 6, 12) * (1 - T.MathUtils.smoothstep(d, 65, 97)),
      );
      o.rotation.set(0.47, t * 0.09 + i, 0.23 - i * 0.8);
      o.visible = o.scale.x > 0.01;
    });
  }
  return { root, reset, place };
}
