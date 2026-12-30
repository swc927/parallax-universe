import * as T from 'three';
import { V, skyMesh, globe, clamp } from './space.js';
import { sphericalPilot, radial } from './sphereflight.js';
import { icon } from './icons.js';
import { beamOptics } from './shiplight.js';
export { surfaceFrame, offsetFrame, relativeFrame } from './sphereflight.js';

const radius = 72,
  hullHeight = 8,
  center = V(0, -radius, 0);
const radians = Math.PI / 180;
const label = (n, pair) => Math.abs(n).toFixed(3) + '°' + pair[Number(n < 0)];
const coords = (f) => label(f.lat, 'NS') + '  ' + label(f.lon, 'EW');
const km = (distance) => Math.round(distance).toLocaleString('en-US') + ' km';
const lineCount = 100;

// A narrow arc above the relief traces the shortest route, including the
// portion occluded by the planet. Only the near arc passes the depth test.
function itinerary() {
  const geometry = new T.BufferGeometry();
  const vertices = new T.BufferAttribute(new Float32Array(3 * (lineCount + 1)), 3);
  vertices.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position', vertices);
  const path = new T.Line(
    geometry,
    new T.LineDashedMaterial({
      color: 0xbafff3,
      opacity: 0.85,
      transparent: true,
      dashSize: 1.1,
      gapSize: 0.65,
      depthWrite: false,
    }),
  );
  const steps = new T.BufferAttribute(new Float32Array(lineCount + 1), 1);
  geometry.setAttribute('lineDistance', steps);
  const axis = V(),
    v = V();
  path.frustumCulled = false;
  function set(p) {
    path.visible = !!p.target;
    if (!p.target) return;
    const angle = p.up.angleTo(p.target);
    axis.crossVectors(p.up, p.target);
    if (axis.lengthSq() < 1e-26) axis.crossVectors(p.up, p.nose);
    axis.normalize();
    for (let j = 0; j <= lineCount; j++) {
      const a = (angle * j) / lineCount;
      v.copy(p.up)
        .applyAxisAngle(axis, a)
        .multiplyScalar(radius * 1.004);
      vertices.setXYZ(j, v.x, v.y, v.z);
      steps.setX(j, a * radius);
    }
    vertices.needsUpdate = true;
    steps.needsUpdate = true;
  }
  return { path, set };
}

function viewControls() {
  const hud = document.createElement('section');
  hud.id = 'planet-view';
  hud.setAttribute('aria-label', 'Planet flight');
  hud.hidden = true;
  hud.innerHTML = `
  <div class="gl-title">
    <div class="eyebrow"><b class="dot"></b>Planet flight</div>
    <h2 id="gl-name"></h2>
    <div id="gl-position"></div>
    <div class="gl-telemetry">
      <div><small>Speed</small><strong id="gl-speed"></strong></div>
      <div><small>Flown</small><strong id="gl-trip"></strong></div>
    </div>
  </div>
  <div class="gl-heading">
    <svg viewBox="0 0 40 40" aria-hidden="true" width="40" height="40">
      <circle cx="20" cy="20" r="18" fill="#0003" stroke="#d7e7ffad" stroke-dasharray="1 4.65"/>
      <g id="gl-needle"><path d="M20 5 15 23 20 20 25 23Z" fill="#92ffef"/><path d="M20 35 15 23 20 20 25 23Z" fill="#bad6ea" opacity=".48"/></g>
    </svg>
    <span id="gl-heading"></span>
  </div>
  <div class="gl-return">
    <button class="pill primary" data-a="globe" id="gl-descend" title="Return to local flight here (G or B)">${icon('land')}Descend <kbd>G</kbd></button>
    <button class="pill glass" data-a="globe-home" id="gl-home" title="Fly to your original landing area">${icon('nav')}Fly home <span id="gl-range"></span></button>
    <button class="pill glass" data-a="beam" id="gl-lamp" title="Switch the searchlight (T)">${icon('sun')}Beam</button>
  </div>
  <div class="gl-gallery">
    <div class="gl-track glass" role="status">
      <span id="gl-dest"></span><button id="gl-stop" title="Stop flight (Space)" hidden>Brake</button>
    </div>
    <div class="gl-hints"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> Fly</span><span>Drag to turn</span><span><kbd>Shift</kbd> Boost</span></div>
  </div>
  <div class="gl-focal">
    <div class="glass"><button id="gl-near" title="Zoom in" aria-label="Zoom in">+</button><small>Zoom</small><button id="gl-far" title="Zoom out" aria-label="Zoom out">−</button></div>
    <div class="glass"><button data-a="plus" title="Increase flight speed" aria-label="Faster">+</button><small id="gl-gain">1×</small><button data-a="minus" title="Reduce flight speed" aria-label="Slower">−</button></div>
  </div>
  <div id="gl-marker" hidden></div>
  <div id="gl-pad" hidden>Home</div>`;
  document.querySelector('#hud').append(hud);
  const nodes = { hud };
  for (const n of hud.querySelectorAll('[id]')) nodes[n.id.slice(3)] = n;
  return nodes;
}

export function planetView(renderer) {
  // Rendering state is separate from the normal orbital and ground cameras.
  // It borrows the game's high-resolution maps and the same hull materials.
  const scene = new T.Scene();
  scene.background = new T.Color(0x02050b);
  const cam = new T.PerspectiveCamera(48, 1, 0.1, 3500);
  const daylight = new T.DirectionalLight(0xfff4df, 3.1);
  const rim = new T.DirectionalLight(0xc1e3ff, 2.3);
  rim.position.set(-2, 1, -4);
  scene.add(daylight, rim, new T.HemisphereLight(0xd1ebff, 0x9caecd, 1.4));
  const orrery = new T.Group(),
    track = itinerary();
  orrery.position.copy(center);
  orrery.add(track.path);
  scene.add(orrery);
  const sun = V(),
    toView = new T.Matrix4(),
    scratch = V(),
    tmp = V();
  const worlds = new Map(),
    copies = new Map(),
    ray = new T.Raycaster(),
    pointer = new T.Vector2();
  const sphere = new T.Sphere(center, radius);
  let sky,
    world,
    body,
    hull,
    home,
    pilot,
    opening,
    desired,
    zoom,
    elapsed,
    hadTarget,
    halt,
    headingHome;
  const nodes = viewControls();
  const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
  function open(b, where, phase = 0.45, base = where) {
    // Distinct mesh and uniforms protect the orbital body's spin and shadows.
    body = b;
    if (!sky) {
      sky = skyMesh();
      sky.scale.setScalar(2400);
      scene.add(sky);
    }
    world?.shape.removeFromParent();
    if (!worlds.has(b.id)) {
      const copy = { ...b };
      const shape = globe(copy);
      shape.quaternion.identity();
      copy.disk.quaternion.identity();
      shape.scale.setScalar(radius);
      shape.position.copy(center);
      // A little reflected light keeps the navigator readable over the night side.
      const material = copy.disk.material;
      material.uniforms.beamAxis = { value: V() };
      material.uniforms.hull = { value: V() };
      material.uniforms.lampCone = { value: new T.Vector2() };
      material.fragmentShader =
        'uniform vec3 beamAxis, hull; uniform vec2 lampCone;\n' +
        material.fragmentShader.replace(
          'gl_FragColor=vec4(col,1.);',
          `vec3 delta=wp-hull;
        float beamFalloff=smoothstep(lampCone.x,1.,dot(normalize(delta),beamAxis))*max(0.,-dot(n,normalize(delta)));
        vec3 chart=(col+.063*raw*(1.-daylight))*(1.-.55*exp(-.0038*dot(wp,wp)));
        chart+=vec3(.68,.95,1.)*beamFalloff*lampCone.y/max(72.,dot(delta,delta));
        gl_FragColor=vec4(chart,1.);`,
        );
      worlds.set(b.id, { shape, data: material.uniforms });
    }
    world = worlds.get(b.id);
    scene.add(world.shape);
    pilot = sphericalPilot(where);
    home = radial(base);
    sun.copy(radial({ lat: 12, lon: where.lon + (0.5 - phase) * 360 }));
    desired = 1;
    zoom = 1;
    elapsed = 0;
    hadTarget = headingHome = false;
    opening = reduced ? 1 : 0;
    halt = 0;
    nodes.name.textContent = b.name;
    nodes.hud.hidden = false;
    nodes.pad.hidden = nodes.marker.hidden = true;
    document.body.classList.add('globe');
  }
  function close() {
    if (!pilot) return;
    nodes.hud.hidden = true;
    document.body.classList.remove('globe');
    const result = pilot.frame();
    pilot = null;
    return result;
  }
  function change(delta) {
    desired = clamp(desired * Math.exp(-delta * 0.0015), 0.65, 5);
  }
  function fly(point, goHome = false) {
    headingHome = goHome;
    pilot.flyTo(point);
    hadTarget = true;
    halt = 0;
  }
  function click(x, y) {
    if (!pilot) return false;
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set((2 * (x - rect.left)) / rect.width - 1, 1 - (2 * (y - rect.top)) / rect.height);
    ray.setFromCamera(pointer, cam);
    const point = ray.ray.intersectSphere(sphere, scratch);
    if (!point) return false;
    point.sub(center).normalize().applyQuaternion(orrery.quaternion.clone().invert());
    fly(point);
    return true;
  }
  function marker(node, point) {
    if (!point || point.angleTo(pilot.up) < 0.024) {
      node.hidden = true;
      return;
    }
    const normal = scratch.copy(point).applyQuaternion(orrery.quaternion);
    const projected = tmp.copy(normal).multiplyScalar(radius).add(center);
    if (normal.dot(cam.position.clone().sub(projected)) <= 0) {
      node.hidden = true;
      return;
    }
    projected.project(cam);
    node.hidden = Math.max(Math.abs(projected.x), Math.abs(projected.y)) > 0.97;
    node.style.left = (0.5 + 0.5 * projected.x) * 100 + '%';
    node.style.top = (0.5 - 0.5 * projected.y) * 100 + '%';
  }
  function display(gain, fast, beam) {
    const f = pilot.frame();
    const bearing = Math.round(f.heading) % 360;
    nodes.position.textContent = coords(f);
    nodes.heading.textContent =
      String(bearing).padStart(3, '0') +
      '° ' +
      ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(bearing / 45) % 8];
    nodes.needle.setAttribute('transform', 'rotate(' + -f.heading + ' 20 20)');
    nodes.speed.textContent = km(pilot.speed * body.r) + '/s';
    nodes.trip.textContent = km(pilot.distance * body.r);
    nodes.range.textContent = km(pilot.up.angleTo(home) * body.r);
    nodes.gain.textContent = +(gain * (fast ? 3 : 1)).toFixed(2) + '×';
    nodes.lamp.classList.toggle('active', beam);
    nodes.lamp.setAttribute('aria-pressed', String(!!beam));
    nodes.stop.hidden = !pilot.target;
    nodes.dest.textContent = pilot.target
      ? (headingHome ? 'Home' : 'Target') + ' · ' + km(pilot.up.angleTo(pilot.target) * body.r)
      : halt > 0
        ? 'Arrived · Descend to explore'
        : 'Tap the globe to fly there';
    marker(nodes.marker, pilot.target);
    marker(nodes.pad, headingHome && pilot.target ? null : home);
  }
  function stop() {
    hadTarget = false;
    pilot?.stop();
  }
  function turn(angle) {
    if (!angle || !pilot) return;
    hadTarget = false;
    pilot.turn(angle);
  }
  function draw({
    dt,
    t,
    model,
    ship,
    shipLights,
    beam,
    aim,
    fast = false,
    gain = 1,
    steer = 0,
    x = 0,
    z = 0,
    brake = false,
  }) {
    if (!pilot) return;
    if (brake || x || z || steer) {
      hadTarget = false;
      halt = 0;
    }
    const target = pilot.target;
    pilot.step(dt, { steer, x, z, gain, fast, brake });
    if (hadTarget && !pilot.target && target) {
      hadTarget = false;
      halt = 3;
    }
    halt = Math.max(0, halt - dt);
    elapsed += dt;
    if (hull !== copies.get(model) || !hull) {
      hull?.removeFromParent();
      if (!copies.has(model)) {
        const clone = ship.clone();
        clone.getObjectByName('Landing gear')?.removeFromParent();
        copies.set(model, clone);
      }
      hull = copies.get(model);
      hull.visible = true;
      scene.add(hull);
    }
    // The ship remains near the camera, the ground moves underneath it.
    // Rendering in the transported tangent frame keeps coordinates small.
    toView.makeBasis(pilot.right, pilot.up, scratch.copy(pilot.nose).negate()).transpose();
    const q = orrery.quaternion.setFromRotationMatrix(toView);
    world.shape.quaternion.copy(q);
    sky.quaternion.copy(q);
    const uniforms = world.data;
    uniforms.axis.value.set(0, 1, 0).applyQuaternion(q);
    uniforms.sunDir.value.copy(sun).applyQuaternion(q);
    uniforms.t.value = t * 0.45;
    daylight.position.copy(uniforms.sunDir.value);
    daylight.intensity = 1.2 + 2 * Math.max(0, daylight.position.y);
    track.set(pilot);
    // Pull back from local flight, retaining a fixed projected ship size.
    const aspect = renderer.domElement.clientWidth / renderer.domElement.clientHeight;
    const factor = Math.min(1, aspect);
    zoom += (desired - zoom) * (reduced ? 1 : 1 - Math.exp(-8 * dt));
    opening = Math.min(1, opening + dt * 1.1);
    const blend = T.MathUtils.smoothstep(opening, 0, 1);
    const range =
      radius * T.MathUtils.lerp(0.22, ((aspect < 1 ? 3.04 : 3.41) / factor - 1.04) / zoom, blend);
    const close = 1 - T.MathUtils.smoothstep((range * factor) / radius, 0.38, 1.95);
    const angle = radians * (17 + 38 * close);
    const bearingToCore = Math.atan2(
      (radius + hullHeight) * Math.sin(angle),
      range + (radius + hullHeight) * Math.cos(angle),
    );
    const offset = T.MathUtils.lerp(
      -bearingToCore,
      Math.atan(0.31 * Math.tan(24 * radians) * Math.sqrt(factor)),
      close,
    );
    if (cam.aspect !== aspect) {
      cam.aspect = aspect;
      cam.updateProjectionMatrix();
    }
    hull.position.set(0, hullHeight + (reduced ? 0 : 0.12 * Math.sin(elapsed * 2.2)), 0);
    cam.position
      .copy(hull.position)
      .add(scratch.set(0, Math.cos(angle), Math.sin(angle)).multiplyScalar(range));
    cam.rotation.set(angle + offset - Math.PI / 2, 0, 0);
    cam.updateMatrixWorld();
    hull.scale.setScalar(0.037 * range * factor);
    hull.rotation.set(
      -0.03 - 0.06 * Math.min(1, pilot.speed * 7),
      0,
      clamp(-0.18 * pilot.steering, -0.23, 0.23),
      'YXZ',
    );
    uniforms.hull.value.copy(hull.position);
    uniforms.beamAxis.value.setScalar(0);
    if (beam) {
      const { angle, gain } = beamOptics(aim);
      uniforms.lampCone.value.set(Math.cos(angle), 590 * gain);
      uniforms.beamAxis.value.copy(aim || { x: 0, y: -1, z: 0 }).applyQuaternion(hull.quaternion);
    }
    shipLights.draw({
      scene,
      ship: hull,
      index: model,
      dt,
      time: t,
      power: Math.min(1, 0.15 + pilot.speed * 5),
      beam,
      aim,
      first: false,
      boost: fast,
      reduced,
    });
    renderer.render(scene, cam);
    display(gain, fast, beam);
  }
  nodes.near.onclick = () => change(-380);
  nodes.far.onclick = () => change(380);
  nodes.stop.onclick = stop;
  return {
    open,
    close,
    click,
    stop,
    turn,
    draw,
    zoom: change,
    home: () => pilot && fly(home, true),
    get active() {
      return !!pilot;
    },
    get frame() {
      return pilot?.frame();
    },
  };
}
