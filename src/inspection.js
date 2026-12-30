import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ships } from './craft.js';
import { icon } from './icons.js';

function hangarFloor() {
  const base = Reflector.ReflectorShader;
  const vertexShader = base.vertexShader.replace(
    'void main() {',
    'varying vec2 p; void main() {p=position.xy;',
  );
  const fragmentShader = `
 uniform sampler2D tDiffuse; uniform vec3 lamp;
 varying vec4 vUv;
 varying vec2 p;
 void main(){
 float r=length(p);
 vec2 uv=vUv.xy/vUv.w;
 float n=fract(sin(dot(floor(p*1300.),vec2(51.3,22.7)))*29712.);
 vec3 reflected=vec3(0.);
 for(int i=0;i<15;i++){
 float angle=2.4*float(i)+n*.53;
 vec2 stepUV=vec2(cos(angle)*.0028,sin(angle)*.011)*sqrt(float(i));
 reflected+=clamp(texture2D(tDiffuse,uv+stepUV).rgb,0.,4.)/15.;
 }
 float falloff=exp(-r*r*.048);
 vec3 col=vec3(.009,.016,.024)*(.5+falloff)*(n*.245+.75);
 col+=reflected*falloff*.31;
 col+=lamp*.013*exp(-pow(abs(r-1.65),2.)*1.72);
 float ring=1.-smoothstep(.004,.012+fwidth(r),abs(r-2.46));
 float border=1.-smoothstep(.003,.007+fwidth(r),abs(r-2.515));
 col+=vec3(.048,.093,.15)*(ring+.27*border);
 col*=mix(.44,1.,smoothstep(.5,2.,r));
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 }`;
  const mirror = new Reflector(new T.PlaneGeometry(120, 120), {
    textureWidth: 768,
    textureHeight: 512,
    multisample: 0,
    clipBias: 0.002,
    shader: { ...base, vertexShader, fragmentShader },
  });
  mirror.material.uniforms.lamp = { value: new T.Color() };
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.y = -0.695;
  return mirror;
}
export function inspectionRoom(renderer, source, equip, exit) {
  const room = new T.Scene(),
    cam = new T.PerspectiveCamera(36, 1, 0.04, 90);
  const models = [],
    panel = document.getElementById('inspection');
  const floor = hangarFloor();
  room.add(floor);
  const env = new RoomEnvironment(),
    pm = new T.PMREMGenerator(renderer);
  const reflection = pm.fromScene(env, 0.018, 0.1, 100, { size: 128 });
  room.environment = reflection.texture;
  room.environmentIntensity = 0.235;
  env.dispose();
  pm.dispose();
  const wall = new T.Mesh(
    new T.SphereGeometry(31, 64, 32),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 point;
 void main(){point=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 point;
 void main(){
 vec3 p=normalize(point);float h=p.y;float angle=atan(p.z,p.x);
 float b=exp(-max(0.,h)*6.);
 float strip=pow(max(0.,sin(angle*24.)),14.)*.014+pow(max(0.,cos(angle*8.)),14.)*.046;
 vec3 c=vec3(.003,.006,.013)+vec3(.012,.023,.037)*b;
 c+=strip*vec3(.28,.56,.91)*exp(-abs(h-.12)*6.)*smoothstep(.0,.12,h);
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`,
    }),
  );
  room.add(wall);
  const light = (rgb, strength, x, y, z) => {
    const l = new T.DirectionalLight(rgb, strength);
    l.position.set(x, y, z);
    if (z === 1 && y > 0) {
      l.castShadow = true;
      l.shadow.mapSize.set(1536, 1536);
      Object.assign(l.shadow.camera, {
        left: -2.38,
        right: 2.38,
        top: 2.38,
        bottom: -2.38,
        near: 0.3,
        far: 11,
      });
      l.shadow.camera.updateProjectionMatrix();
      l.shadow.normalBias = 0.003;
      l.shadow.bias = -0.00016;
    }
    room.add(l);
  };
  light(0xc9e4ff, 1.47, -3, 5, 1);
  light(0x92c6ff, 1.49, 2, 2.8, -4);
  light(0xffc486, 0.42, 3, -1, 1);
  light(0x759acb, 1.04, -3, -6, 3);
  const led = new T.PointLight(0xffffff, 0.72, 3.3, 2);
  led.position.set(0, -0.745, 0.37);
  room.add(led);
  let current, theta, elev, zoom, drag, dirty, lastSize;
  panel.innerHTML =
    `<div class="inspect-top"><div><small>Hangar &nbsp; / &nbsp; Surface inspection</small><h2></h2></div>
 <button class="circle glass" data-view="close" aria-label="Close inspection">` +
    icon('x') +
    `</button></div>
 <div class="inspect-tools"><button class="circle glass" data-view="out" aria-label="Zoom out">−</button><button class="circle glass" data-view="in" aria-label="Zoom in">+</button>
 <button class="circle glass" data-view="home" aria-label="Reset inspection view">` +
    icon('cam') +
    `</button></div>
 <div class="inspect-bottom"><div>Drag to rotate &nbsp; · &nbsp; Scroll or use + / − to zoom</div><section>
 <button class="circle glass" data-view="prev" aria-label="Previous craft">` +
    icon('arrow') +
    `</button>
 <button class="pill primary" data-view="use"></button>
 <button class="circle glass" data-view="next" aria-label="Next craft">` +
    icon('arrow') +
    `</button></section></div>`;
  function reset() {
    theta = [-0.34, -0.38, -0.32, -0.32, -0.49, -0.44][current];
    elev = [0.286, 0.395, 0.362, 0.552, 0.43, 0.336][current];
    zoom = 1;
    dirty = true;
  }
  function select(i) {
    current = (i + ships.length) % ships.length;
    led.color.set(ships[current][2]);
    floor.material.uniforms.lamp.value.copy(led.color);
    panel.style.setProperty('--lamp', ships[current][2]);
    if (!models[current]) {
      const craft = source(current).clone();
      const legs = craft.getObjectByName('Landing gear');
      if (legs) legs.visible = false;
      craft.position.setScalar(0);
      craft.scale.setScalar(1);
      craft.rotation.set(0, 0, 0);
      models[current] = craft;
      room.add(craft);
    }
    models.forEach((m, j) => (m.visible = j === current));
    panel.querySelector('h2').textContent = ships[current][0];
    panel.querySelector('[data-view=use]').textContent = 'Pilot ' + ships[current][0];
    reset();
  }
  function adjust(d) {
    zoom = T.MathUtils.clamp(zoom * d, 0.69, 2.44);
    dirty = true;
  }
  function run(action) {
    if (action === 'close') exit();
    if (action === 'use') {
      equip(current);
      exit();
    }
    if (action === 'prev') select(current - 1);
    if (action === 'next') select(current + 1);
    if (action === 'in') adjust(1.2);
    if (action === 'out') adjust(1 / 1.2);
    if (action === 'home') reset();
  }
  panel.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-view]');
    if (btn) run(btn.dataset.view);
  });
  return {
    open(i) {
      select(i);
      panel.hidden = false;
      drag = null;
      panel.querySelector('[data-view=close]').focus({ preventScroll: true });
    },
    close() {
      panel.hidden = true;
      drag = null;
    },
    key(e) {
      const number = Number(e.code.slice(5));
      if (e.code.startsWith('Digit') && number > 0 && number <= ships.length) select(number - 1);
      run(
        {
          ArrowLeft: 'prev',
          ArrowRight: 'next',
          Escape: 'close',
          KeyX: 'close',
          Equal: 'in',
          Minus: 'out',
          KeyR: 'home',
        }[e.code],
      );
    },
    down(e) {
      drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
    },
    up() {
      drag = null;
    },
    move(e) {
      if (e.pointerId !== drag?.id || !e.buttons) return;
      theta -= ((e.clientX - drag.x) * 0.009) / zoom;
      elev = T.MathUtils.clamp(elev + ((e.clientY - drag.y) * 0.007) / zoom, -1.36, 1.48);
      drag.x = e.clientX;
      drag.y = e.clientY;
      dirty = true;
    },
    wheel(e) {
      adjust(Math.exp(-e.deltaY * 0.0013));
    },
    render() {
      const aspect = innerWidth / innerHeight;
      const size = innerWidth + 'x' + innerHeight;
      if (!dirty && size === lastSize) return;
      lastSize = size;
      cam.aspect = aspect;
      // Leave room for the wing tips and control bar when viewing the keel.
      const steep = T.MathUtils.smoothstep(Math.abs(elev), 0.42, 1.18);
      const range =
        ([7.66, 8.75, 7.88, 8.22, 8.95, 8.97][current] + steep * 1.97) / Math.min(aspect, 1.5);
      cam.zoom = zoom;
      cam.updateProjectionMatrix();
      cam.position.setFromSphericalCoords(range, Math.PI / 2 - elev, theta);
      cam.lookAt(0, [0.01, -0.19, -0.075, -0.016, -0.014, -0.058][current], 0);
      floor.visible = elev > 0.026;
      const shadows = renderer.shadowMap.enabled;
      renderer.shadowMap.enabled = true;
      try {
        renderer.render(room, cam);
      } finally {
        renderer.shadowMap.enabled = shadows;
      }
      dirty = false;
    },
  };
}
