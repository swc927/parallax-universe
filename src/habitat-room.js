import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ships } from './craft.js';
import { bodies, globe, skyMesh, random } from './space.js';

const { sin, cos, PI } = Math,
  tau = 2 * PI;
function paint(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

// The deck grain, fasteners and engraved seams share a physical repeat size.
function tread() {
  const map = paint(1024, 1024, (ctx, w, h) => {
    const rand = random(922);
    ctx.fillStyle = '#bebebe';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 7200; i++) {
      ctx.fillStyle = rand() < 0.52 ? '#ffffff10' : '#0000000e';
      ctx.fillRect(rand() * w, rand() * h, rand() * 98, rand() * 1.75 + 0.25);
    }
    for (let i = 0; i < 260; i++) {
      ctx.beginPath();
      const a = rand() * tau,
        x = rand() * w,
        y = rand() * h,
        r = rand() ** 4 * 170 + 3;
      ctx.moveTo(x, y);
      ctx.lineTo(x + cos(a) * r, y + sin(a) * r);
      ctx.lineWidth = rand() * 1.7 + 0.3;
      ctx.strokeStyle = '#12121230';
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 512)
      for (let x = 0; x < w; x += 512) {
        ctx.fillStyle = '#222';
        ctx.strokeStyle = '#242424';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.roundRect(x + 1, y + 1, 510, 510, 14);
        ctx.stroke();
        ctx.strokeStyle = '#eeeeee';
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.roundRect(x + 5, y + 5, 502, 502, 11);
        ctx.stroke();
        for (let dx of [20, 492])
          for (let dy of [20, 492]) {
            ctx.beginPath();
            ctx.arc(x + dx, y + dy, 5, 0, tau);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(x + dx, y + dy, 3, 0, tau);
            ctx.stroke();
          }
        for (let j = 0; j < 9; j++) ctx.fillRect(x + 47 + 6 * j, y + 15, 3, 12);
      }
  });
  map.repeat.setScalar(6);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  return map;
}

function deckMirror() {
  // A thin layer of rough clearcoat over the load-bearing deck. Sample a
  // real low-resolution mirrored view so feet and running lights track.
  const base = Reflector.ReflectorShader;
  const deck = new Reflector(new T.CircleGeometry(14.5, 100), {
    textureWidth: 448,
    textureHeight: 288,
    multisample: 0,
    clipBias: 0,
    shader: {
      ...base,
      vertexShader: base.vertexShader.replace(
        'void main() {',
        'varying vec2 deckPoint; void main() {deckPoint=position.xy;',
      ),
      fragmentShader: `
   uniform sampler2D tDiffuse;
   varying vec4 vUv;
   varying vec2 deckPoint;
   void main(){
     vec2 uv=vUv.xy/vUv.w;
     float speckle=fract(sin(dot(floor(deckPoint*230.),vec2(33.31,91.21)))*28932.);
     vec3 colour=vec3(0.);
     for(int i=0;i<13;i++){
       float a=2.4*float(i)+speckle*.49;
       vec2 offset=vec2(cos(a)*.0022,sin(a)*.006)*sqrt(float(i));
       colour+=min(vec3(2.),texture2D(tDiffuse,uv+offset).rgb)/13.;
     }
     float d=length(cameraPosition.xz-vec2(deckPoint.x,-deckPoint.y));
     gl_FragColor=vec4(colour,(.13+.23*smoothstep(1.,10.,d))*(.88+.22*speckle));
     #include <colorspace_fragment>
   }`,
    },
  });
  deck.material.transparent = true;
  deck.material.depthWrite = false;
  deck.rotation.x = -PI / 2;
  deck.position.y = 0.002;
  deck.renderOrder = -2;
  return deck;
}

export function habitatRoom({ model = 0, accent, world, renderer }) {
  const scene = new T.Scene();
  const craft = ships[model] || ships[0],
    tint = new T.Color(accent || craft[2]);
  const owned = new Set(),
    maps = new Set(),
    materials = new Set(),
    batches = new Map();
  function add(mesh) {
    scene.add(mesh);
    if (mesh.geometry) owned.add(mesh.geometry);
    if (mesh.material) materials.add(mesh.material);
    return mesh;
  }
  const lit = (color, metalness, roughness, extra = {}) =>
    new T.MeshStandardMaterial({ color, metalness, roughness, ...extra });
  const unlit = (color) => new T.MeshBasicMaterial({ color });
  const trim = lit(0x889bae, 0.8, 0.29);
  const brushed = lit(0x46505d, 0.71, 0.36);
  const gasket = lit(0x101821, 0.54, 0.45);
  const bronze = lit(0xc08651, 0.65, 0.31);
  const porcelain = lit(
    [0x9da9af, 0x827f77, 0xaaa7b1, 0x8baca0, 0x9c9ca7, 0x9a8f84][model],
    0.48,
    0.36,
  );
  const lumen = unlit(tint.clone().multiplyScalar(1.52));
  const quartz = unlit(0xfff6d9),
    honey = unlit(0xffb354);
  const panelTexture = tread();
  maps.add(panelTexture);
  const deck = lit(0x4e5c67, 0.46, 0.54, {
    map: panelTexture,
    bumpMap: panelTexture,
    bumpScale: 0.056,
  });
  const skin = lit(0x283744, 0.56, 0.4, {
    map: panelTexture,
    bumpMap: panelTexture,
    bumpScale: 0.031,
  });
  const warm = lit(0x65442f, 0.52, 0.34);
  function batch(geo, mat) {
    let list = batches.get(mat);
    if (!list) batches.set(mat, (list = []));
    if (geo.index) {
      const flat = geo.toNonIndexed();
      geo.dispose();
      geo = flat;
    }
    list.push(geo);
  }
  // Lathed profiles use radius and height pairs. All sectors share batches.
  function profile(mat, points, arc = tau, start = 0) {
    const steps = Math.ceil((160 * arc) / tau);
    batch(
      new T.LatheGeometry(
        points.map(([x, y]) => new T.Vector2(x, y)),
        steps,
        start,
        arc,
      ),
      mat,
    );
  }
  function strip(mat, r, y, w, h) {
    profile(mat, [
      [r, y],
      [r + w, y],
      [r + w, y + h],
      [r, y + h],
      [r, y],
    ]);
  }
  function box(mat, a, r, y, w, h, d, b = 0, pitch = 0) {
    const shape = b ? new RoundedBoxGeometry(w, h, d, 1, b) : new T.BoxGeometry(w, h, d);
    batch(shape.rotateX(pitch).translate(0, y, r).rotateY(a), mat);
  }
  const mirror = deckMirror();
  scene.add(mirror);
  owned.add(mirror.geometry);
  batch(new T.CircleGeometry(14.55, 144).rotateX(-PI / 2), deck);
  // The observation boundary has a low luminous lip so small animals stay visible.
  strip(gasket, 8.64, 0, 0.69, 0.038);
  profile(brushed, [
    [8.71, 0.035],
    [8.76, 0.111],
    [8.86, 0.141],
    [9.05, 0.141],
    [9.12, 0.105],
    [9.17, 0.036],
  ]);
  strip(lumen, 9.122, 0.054, 0.008, 0.043);
  strip(bronze, 8.89, 0.14, 0.05, 0.004);
  for (const r of [2.6, 5.75, 8.35, 9.54, 13.37]) strip(gasket, r, 0.003, 0.029, 0.004);
  strip(trim, 9.65, 0.005, 0.026, 0.005);
  strip(lumen, 8.42, 0.005, 0.025, 0.005);
  for (let i = 0; i < 180; i++) {
    const a = (i * tau) / 180;
    box(
      i % 15 === 0 ? lumen : i % 5 === 0 ? trim : brushed,
      a,
      8.1,
      0.009,
      0.032,
      0.01,
      i % 5 === 0 ? 0.35 : 0.095,
    );
  }
  // Faceted pressure hull, recessed overhead diffuser and stepped service ring.
  profile(skin, [
    [14.35, -0.15],
    [14.35, 1.05],
    [14.14, 1.21],
    [13.91, 1.21],
    [13.91, 0.7],
    [14.13, 0.42],
    [14.13, 0],
  ]);
  strip(trim, 13.95, 0.38, 0.23, 0.034);
  strip(lumen, 14.07, 0.23, 0.095, 0.027);
  strip(gasket, 13.78, 1.137, 0.52, 0.17);
  strip(trim, 13.8, 1.31, 0.47, 0.043);
  strip(honey, 13.84, 1.125, 0.037, 0.026);
  profile(skin, [
    [14.27, 6.35],
    [14.27, 8.14],
    [11.49, 10.07],
    [6.41, 10.35],
    [6.12, 10.11],
    [5.76, 10.11],
    [5.63, 10.48],
    [0.01, 10.48],
  ]);
  profile(porcelain, [
    [14.18, 6.63],
    [13.87, 6.76],
    [13.65, 7.03],
    [13.63, 7.43],
    [12.86, 8.1],
    [12.51, 8.23],
  ]);
  strip(quartz, 13.74, 6.66, 0.32, 0.078);
  strip(trim, 13.66, 7.09, 0.38, 0.09);
  strip(lumen, 12.57, 8.12, 0.56, 0.065);
  strip(brushed, 11.52, 8.81, 0.94, 0.34);
  strip(bronze, 11.73, 8.79, 0.07, 0.025);
  strip(gasket, 7.85, 8.51, 0.85, 0.49);
  strip(trim, 7.81, 8.74, 0.94, 0.17);
  strip(lumen, 7.88, 8.47, 0.11, 0.08);
  strip(quartz, 8.23, 8.47, 0.32, 0.06);
  strip(brushed, 5.63, 9.73, 0.48, 0.43);
  strip(lumen, 5.61, 9.85, 0.034, 0.07);
  strip(quartz, 4.28, 10.35, 1.35, 0.081);
  strip(gasket, 1.35, 10.18, 2.86, 0.24);
  strip(brushed, 0.94, 10.01, 0.38, 0.26);
  strip(lumen, 0.61, 10.18, 0.27, 0.065);
  const segments = [12, 14, 10, 12, 14, 10][model];
  const step = tau / segments;
  const bulbs = [];
  for (let i = 0; i < segments; i++) {
    const a = (i + 0.5) * step;
    box(gasket, a, 14.22, 3.83, 0.5, 6.45, 0.32);
    box(brushed, a, 14.12, 3.86, 0.42, 6.12, 0.38, 0.1);
    box(trim, a, 13.94, 3.84, 0.14, 5.62, 0.041);
    for (const s of [-1, 1]) {
      box(warm, a + s * 0.016, 14.02, 3.94, 0.05, 5.35, 0.07);
      box(gasket, a + s * 0.027, 14.09, 3.94, 0.086, 5.35, 0.09);
      box(brushed, a + s * 0.025, 13.96, 5.88, 0.122, 1.96, 0.19, 0.03, -0.19);
      box(trim, a + s * 0.025, 14.1, 1.76, 0.122, 1.37, 0.14, 0.03, 0.11);
    }
    box(porcelain, a, 14.05, 1.18, 0.57, 1.82, 0.49, 0.105);
    box(gasket, a, 13.83, 1.53, 0.275, 0.77, 0.073, 0.026);
    for (let j = 0; j < 8; j++)
      box(j === 6 ? lumen : brushed, a, 13.782, 1.298 + j * 0.071, 0.19, 0.032, 0.019);
    box(porcelain, a, 14.02, 6.65, 0.68, 1.79, 0.71, 0.114);
    box(gasket, a, 13.62, 6.03, 0.42, 0.14, 0.126, 0.042);
    box(quartz, a, 13.54, 6.018, 0.29, 0.086, 0.075);
    bulbs.push([a, 13.46, 6.018]);
    // Pair of bronze couplers and four breakers at each radial junction.
    for (const sign of [-1, 1]) {
      box(bronze, a + sign * 0.018, 12.27, 7.41, 0.085, 0.11, 0.57, 0.024, 0.47);
      box(gasket, a + sign * 0.018, 10.06, 8.625, 0.16, 0.31, 0.49, 0.03);
      for (const x of [-1, 1])
        box(bronze, a + sign * 0.018, 10.06 + x * 0.093, 8.445, 0.097, 0.056, 0.073, 0.022);
    }
    box(brushed, a, 12.42, 7.69, 0.54, 0.78, 4.51, 0.105, 0.47);
    box(trim, a, 12.35, 7.38, 0.29, 0.162, 4.47, 0.06, 0.47);
    box(lumen, a, 12.57, 7.16, 0.108, 0.091, 2.75, 0.04, 0.47);
    box(gasket, a, 10.89, 8.74, 0.77, 0.34, 4.89, 0.07);
    box(trim, a, 10.84, 8.57, 0.47, 0.183, 4.713, 0.061);
    box(porcelain, a, 7.37, 9.27, 0.54, 0.51, 4.32, 0.074, 0.3);
    box(brushed, a, 4.36, 10.06, 0.29, 0.24, 5.74, 0.06, 0.076);
    profile(
      brushed,
      [
        [14.065, 0.46],
        [13.82, 0.72],
        [13.82, 1.054],
        [13.95, 1.119],
      ],
      step * 0.81,
      a + 0.095 * step,
    );
    for (let j = 0; j < 5; j++)
      box(gasket, a + step * 0.26, 13.812, 0.75 + 0.054 * j, 1.09, 0.029, 0.027);
    box(lumen, a + step * 0.73, 13.799, 0.885, 1.131, 0.023, 0.026);
    box(brushed, a + step * 0.5, 13.81, 0.92, 1.21, 0.35, 0.12, 0.048);
    profile(
      porcelain,
      [
        [13.406, 5.12],
        [13.41, 5.32],
        [13.69, 5.56],
        [14.03, 5.58],
      ],
      step * 0.5,
      a + 0.25 * step,
    );
    profile(
      quartz,
      [
        [13.48, 5.1],
        [13.845, 5.1],
      ],
      step * 0.48,
      a + 0.26 * step,
    );
    profile(
      lumen,
      [
        [8.29, 0.009],
        [8.327, 0.009],
      ],
      step * 0.12,
      a + 0.44 * step,
    );
  }
  // A secondary beam runs behind the window. The visible ribs are recessed
  // above and below the view rather than crossing the passenger silhouette.
  strip(gasket, 14.07, 5.16, 0.27, 0.16);
  strip(bronze, 14.01, 5.27, 0.098, 0.061);
  const glass = new T.MeshStandardMaterial({
    color: 0x688697,
    transparent: true,
    opacity: 0.062,
    roughness: 0.17,
    metalness: 0.67,
    depthWrite: false,
    side: T.BackSide,
  });
  batch(new T.CylinderGeometry(14.25, 14.25, 5.53, 160, 1, true).translate(0, 4, 0), glass);
  const body = world?.site && bodies[world.id] ? bodies[world.id] : bodies.earth;
  const plaque = paint(1024, 256, (c, w, h) => {
    c.fillStyle = '#10191f';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#' + tint.getHexString();
    c.fillRect(30, 33, 8, 185);
    c.font = 'bold 57px monospace';
    c.fillText('SIMULATED ORBIT', 76, 103);
    c.fillStyle = '#e0e9e8';
    c.font = 'bold 68px sans-serif';
    c.fillText(body.name.toUpperCase(), 73, 183, 870);
    c.strokeStyle = '#' + tint.getHexString();
    c.lineWidth = 6;
    c.beginPath();
    c.arc(903, 112, 46, 0, tau);
    c.stroke();
    c.beginPath();
    c.ellipse(903, 112, 87, 21, -0.4, 0, tau);
    c.stroke();
  });
  maps.add(plaque);
  const monitor = new T.MeshBasicMaterial({ map: plaque });
  for (let i = 0; i < segments; i++)
    batch(
      new T.PlaneGeometry(1.088, 0.27)
        .rotateY(PI)
        .translate(0, 0.92, 13.742)
        .rotateY(step * i),
      monitor,
    );
  const seal = paint(1024, 128, (ctx, w, h) => {
    ctx.fillStyle = '#15202a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e8f5fa';
    ctx.textAlign = 'center';
    ctx.font = 'bold 62px monospace';
    ctx.fillText(craft[0].toUpperCase() + '   /   HABITAT   0' + (model + 1), 512, 87);
  });
  maps.add(seal);
  const serial = new T.MeshBasicMaterial({ map: seal });
  for (let i = 0; i < segments; i++)
    batch(
      new T.PlaneGeometry(2.83, 0.34)
        .rotateY(PI)
        .translate(0, 5.36, 13.32)
        .rotateY(step * i),
      serial,
    );
  for (const [mat, parts] of batches) {
    if (mat !== deck && !mat.transparent && mat.isMeshStandardMaterial) mat.side = T.DoubleSide;
    const mesh = add(new T.Mesh(mergeGeometries(parts), mat));
    mesh.receiveShadow = mat.isMeshStandardMaterial;
    for (const part of parts) part.dispose();
  }
  batches.clear();
  const flare = paint(96, 96, (c) => {
    const g = c.createRadialGradient(48, 48, 0, 48, 48, 48);
    g.addColorStop(0, '#fff');
    g.addColorStop(0.08, '#fff8');
    g.addColorStop(0.31, '#c0e5ff33');
    g.addColorStop(1, '#b0daff00');
    c.fillStyle = g;
    c.fillRect(0, 0, 96, 96);
  });
  maps.add(flare);
  const bloom = new T.SpriteMaterial({
    map: flare,
    opacity: 0.59,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  for (const [a, r, y] of bulbs) {
    const s = new T.Sprite(bloom);
    s.position.set(sin(a) * r, y, cos(a) * r);
    s.scale.set(2.8, 1.25, 1);
    scene.add(s);
  }
  materials.add(bloom);
  // Use a private globe descriptor. globe() attaches a disk to its argument;
  // neither the live chart disk nor its shared sphere or maps belong to us.
  const chart = { ...body };
  const planet = globe(chart),
    stars = add(skyMesh());
  stars.scale.setScalar(221);
  planet.scale.setScalar(chart.i === 6 ? 21 : 37);
  planet.position.set(-46, chart.i === 6 ? -7 : -23, -87);
  chart.disk.material.uniforms.sunDir.value.set(-0.46, 0.89, 0.32).normalize();
  scene.add(planet);
  for (const s of planet.children) {
    materials.add(s.material);
    if (s.geometry !== chart.disk.geometry) owned.add(s.geometry);
  }
  const studio = new RoomEnvironment();
  const pm = new T.PMREMGenerator(renderer);
  const probe = pm.fromScene(studio, 0.02, 0.1, 100, { size: 128 });
  scene.environment = probe.texture;
  scene.environmentIntensity = 0.35;
  studio.dispose();
  pm.dispose();
  const key = add(new T.DirectionalLight(0xfff0dc, 2.24));
  key.position.set(5, 10, 3);
  key.castShadow = true;
  Object.assign(key.shadow.camera, {
    near: 0.25,
    far: 30,
    left: -10,
    right: 10,
    top: 10,
    bottom: -10,
  });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.013;
  key.shadow.bias = -0.00021;
  const rim = add(new T.DirectionalLight(0xaacfff, 2.28));
  rim.position.set(-5, 6, -7);
  add(new T.HemisphereLight(0xe4efff, 0x889eaf, 0.76));
  const pulse = add(new T.PointLight(tint, 38, 10));
  let elapsed = 0;
  return {
    scene,
    update(dt) {
      elapsed += dt;
      stars.rotation.y = -1.12 + elapsed * 0.005;
      chart.disk.rotation.y += dt * 0.012;
      chart.disk.material.uniforms.t.value = elapsed;
      pulse.position.set(sin(elapsed * 0.29) * 8.62, 1.7, cos(elapsed * 0.29) * 8.62);
      lumen.color.copy(tint).multiplyScalar(1.55 + 0.16 * sin(elapsed * 1.3));
    },
    dispose() {
      scene.environment = null;
      mirror.dispose();
      key.shadow.dispose();
      probe.dispose();
      for (const set of [materials, owned, maps]) for (const item of set) item.dispose();
      scene.clear();
    },
  };
}
