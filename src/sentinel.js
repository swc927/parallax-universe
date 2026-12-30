import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const tau = Math.PI * 2;
let shared;

// The four vanes and optical gimbal are assembled around a +Z sight line.
// Bake the small fittings into the shell so each flight only needs one set
// of buffers and no per-bolt or per-strip draw calls.
function build() {
  const hull = [],
    lamp = [],
    iris = [];
  const alloy = 0x8293a6,
    edge = 0xb4c3cd,
    enamel = 0xc5cfd1,
    carbon = 0x151c27,
    black = 0x080e17,
    graphite = 0x374151,
    copper = 0xc48147;
  function place(geo, color, x, y, z, roll = 0, batch = hull) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.rotateZ(roll);
    g.translate(x, y, z);
    const c = new T.Color(color);
    const values = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < values.length; i += 3) c.toArray(values, i);
    g.setAttribute('color', new T.BufferAttribute(values, 3));
    batch.push(g);
  }
  function box(x, y, z, w, h, depth, color, angle, batch) {
    place(new T.BoxGeometry(w, h, depth), color, x, y, z, angle, batch);
  }
  function cap(z, r, depth, color, x = 0, y = 0, n = 40) {
    place(new T.CylinderGeometry(r, r * 1.06, depth, n).rotateX(Math.PI / 2), color, x, y, z);
  }
  function ring(z, r, thick, color, arc = tau, angle = 0, batch = hull) {
    place(
      new T.TorusGeometry(r, thick, 7, Math.ceil((44 * arc) / tau), arc),
      color,
      0,
      0,
      z,
      angle,
      batch,
    );
  }
  function plate(side, points, color, z, thickness, bevel, batch = hull) {
    const outline = new T.Shape(points.map(([x, y]) => new T.Vector2(x * side, y)));
    const g = new T.ExtrudeGeometry(outline, {
      depth: thickness,
      bevelEnabled: !!bevel,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 1,
    });
    place(g, color, 0, 0, z - thickness, 0, batch);
  }
  // Concentric, recessed objective with a moving aperture and six lock tabs.
  place(new T.SphereGeometry(0.735, 32, 18).scale(1, 1, 1.1), graphite, 0, 0, -0.14);
  cap(-0.588, 0.56, 0.43, carbon);
  ring(-0.804, 0.536, 0.036, alloy);
  cap(-0.814, 0.467, 0.146, graphite);
  ring(-0.886, 0.413, 0.036, 0xff9751, tau, 0, lamp);
  cap(-0.891, 0.348, 0.148, black);
  ring(-0.965, 0.26, 0.012, copper);
  ring(-0.965, 0.151, 0.02, 0xffac47, tau, 0, lamp);
  cap(0.25, 0.715, 0.29, black);
  ring(0.34, 0.69, 0.04, alloy);
  cap(0.435, 0.59, 0.19, graphite);
  ring(0.51, 0.545, 0.031, edge);
  ring(0.549, 0.47, 0.048, black);
  cap(0.57, 0.434, 0.12, carbon);
  ring(0.637, 0.378, 0.032, copper);
  ring(0.654, 0.328, 0.022, alloy);
  place(new T.SphereGeometry(1, 32, 14).scale(0.315, 0.315, 0.16), 0x431706, 0, 0, 0.63);
  ring(0.748, 0.213, 0.016, 0xffbe69, tau, 0, lamp);
  place(new T.SphereGeometry(1, 24, 12).scale(0.15, 0.15, 0.072), 0xffefba, 0, 0, 0.77, 0, lamp);
  for (let i = 0; i < 6; i++) {
    const a = (tau * i) / 6,
      c = Math.cos(a),
      s = Math.sin(a);
    box(0.325 * c, 0.325 * s, -0.962, 0.086, 0.034, 0.035, alloy, a);
    ring(0.394, 0.644, 0.039, 0xff9b23, 0.794, a + 0.126, lamp);
    box(0.662 * c, 0.662 * s, 0.435, 0.168, 0.112, 0.097, graphite, a);
    cap(0.488, 0.033, 0.016, edge, 0.668 * c, 0.668 * s, 6);
    cap(0.501, 0.017, 0.012, black, 0.668 * c, 0.668 * s, 6);
    ring(0.636, 0.447, 0.013, 0xffd67a, 0.555, a, iris);
    for (let j = 0; j < 4; j++) {
      const q = a + 0.236 + j * 0.196;
      box(0.556 * Math.cos(q), 0.556 * Math.sin(q), 0.548, 0.065, 0.025, 0.022, black, q);
    }
  }
  for (const side of [-1, 1]) {
    // A transverse suspension spar hinges the upper and lower blades.
    box(0.876 * side, 0, -0.104, 0.666, 0.32, 0.57, black);
    for (let j = 0; j < 4; j++)
      box(side * (0.775 + j * 0.094), 0, -0.05, 0.044, 0.437, 0.494, j === 2 ? copper : alloy);
    cap(0.044, 0.33, 0.57, graphite, 1.237 * side, 0, 12);
    cap(0.337, 0.243, 0.078, edge, 1.237 * side, 0, 12);
    cap(0.385, 0.198, 0.035, black, 1.237 * side, 0, 12);
    cap(0.407, 0.122, 0.035, copper, 1.237 * side, 0, 12);
    cap(0.43, 0.086, 0.026, graphite, 1.237 * side, 0, 6);
    cap(-0.417, 0.209, 0.348, alloy, 1.237 * side, 0, 12);
    cap(-0.593, 0.16, 0.085, carbon, 1.237 * side, 0, 12);
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8;
      const x = side * 1.237 + 0.157 * Math.cos(a),
        y = 0.157 * Math.sin(a);
      cap(0.409, 0.017, 0.019, alloy, x, y, 6);
    }
    for (const flip of [-1, 1]) {
      const fin = (p, ...args) =>
        plate(
          side,
          p.map(([x, y]) => [x, y * flip]),
          ...args,
        );
      fin(
        [
          [0.72, 0.12],
          [0.75, 0.51],
          [1.25, 1.01],
          [1.99, 1.09],
          [1.76, 0.49],
          [1.48, 0.13],
        ],
        carbon,
        0.047,
        0.61,
        0.031,
      );
      fin(
        [
          [0.77, 0.31],
          [0.78, 0.53],
          [1.27, 1.026],
          [1.92, 1.096],
          [1.62, 0.73],
          [1.24, 0.657],
        ],
        enamel,
        0.113,
        0.067,
        0.024,
      );
      fin(
        [
          [1.33, 0.354],
          [1.67, 0.699],
          [1.955, 1.012],
          [1.749, 0.462],
          [1.543, 0.163],
        ],
        alloy,
        0.111,
        0.089,
        0.02,
      );
      fin(
        [
          [0.803, 0.246],
          [0.893, 0.358],
          [1.273, 0.576],
          [1.536, 0.628],
          [1.297, 0.335],
        ],
        graphite,
        0.111,
        0.089,
        0.025,
      );
      fin(
        [
          [0.79, 0.556],
          [1.247, 1.012],
          [1.4, 1.034],
          [0.921, 0.559],
        ],
        copper,
        0.143,
        0.052,
        0,
      );
      fin(
        [
          [1.455, 0.353],
          [1.808, 0.779],
          [1.724, 0.538],
          [1.553, 0.262],
        ],
        black,
        0.152,
        0.052,
        0,
      );
      fin(
        [
          [1.492, 0.356],
          [1.76, 0.677],
          [1.709, 0.542],
          [1.555, 0.306],
        ],
        0xffbc57,
        0.157,
        0.016,
        0,
        lamp,
      );
      fin(
        [
          [0.928, 0.615],
          [1.288, 0.848],
          [1.714, 0.939],
          [1.634, 0.828],
          [1.3, 0.756],
        ],
        black,
        0.144,
        0.039,
        0,
      );
      fin(
        [
          [0.986, 0.631],
          [1.303, 0.827],
          [1.676, 0.91],
          [1.617, 0.845],
          [1.305, 0.776],
        ],
        0xffa639,
        0.149,
        0.013,
        0,
        lamp,
      );
      for (let j = 0; j < 4; j++) {
        box(
          side * (1.02 + j * 0.059),
          flip * (0.398 + 0.032 * j),
          0.14,
          0.026,
          0.083,
          0.026,
          black,
          -0.42 * side * flip,
        );
      }
      // Heat shield, thermal vents and a position light on each rear face.
      fin(
        [
          [0.796, 0.225],
          [0.82, 0.527],
          [1.279, 0.977],
          [1.888, 1.046],
          [1.68, 0.49],
          [1.477, 0.219],
        ],
        graphite,
        -0.57,
        0.047,
        0.018,
      );
      fin(
        [
          [1.047, 0.528],
          [1.319, 0.887],
          [1.713, 0.96],
          [1.467, 0.646],
        ],
        black,
        -0.612,
        0.029,
        0,
      );
      for (let j = 0; j < 5; j++) {
        box(
          side * (1.29 + j * 0.061),
          flip * (0.735 + 0.012 * j),
          -0.647,
          0.025,
          0.238,
          0.022,
          alloy,
          -0.65 * side * flip,
        );
      }
      box(
        side * 1.62,
        flip * 0.519,
        -0.641,
        0.045,
        0.3,
        0.014,
        0xffaa3f,
        -0.544 * side * flip,
        lamp,
      );
      cap(0.141, 0.022, 0.014, black, 1.553 * side, 0.971 * flip, 6);
      cap(0.145, 0.021, 0.016, black, 0.873 * side, 0.466 * flip, 6);
    }
  }
  // Soft additive spill around the lens. One plane faces the same way as
  // the glass, so it naturally disappears when seen from behind.
  const glow = new T.PlaneGeometry(2.54, 2.54).translate(0, 0, 0.853);
  return {
    parts: [mergeGeometries(hull), mergeGeometries(lamp), mergeGeometries(iris), glow],
    users: 0,
  };
}

export function sentinel() {
  const set = (shared ??= build());
  set.users++;
  const group = new T.Group(),
    body = new T.Group();
  group.name = 'Sentinel';
  group.add(body);
  const shell = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.68,
    roughness: 0.304,
    envMapIntensity: 1.48,
  });
  shell.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 plating;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n plating=position;',
      );
    s.fragmentShader =
      'varying vec3 plating;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
    // Fade the etched finish before its pitch falls below screen resolution.
    vec2 panel=plating.xy+plating.z*vec2(.42,.31);
    float clarity=1.-smoothstep(.005,.04,length(fwidth(panel)));
    vec3 seed=fract(floor(panel.xyx*vec3(58.,183.,173.))*vec3(.1031,.1030,.0973));
    seed+=dot(seed,seed.yxz+33.33);
    float grain=fract((seed.x+seed.y)*seed.z);
    outgoingLight*=1.+(.5-grain)*.27*clarity;
    vec3 bounce=reflect(-normalize(vViewPosition),normal);
    float highlight=pow(max(0.,dot(bounce,normalize(vec3(-.3,.76,-.57)))),16.);
    float rim=pow(1.-abs(clamp(dot(normalize(vViewPosition),normal),-1.,1.)),3.);
    outgoingLight+=vec3(.43,.66,1.)*(.35*highlight+.094*rim);
    float dist=length(vec2(length(plating.xy)-.642,plating.z-.403));
    outgoingLight+=vec3(1.,.27,.022)*(.19*exp(-18.*dist)+.15*exp(-6.*length(plating-vec3(0,0,.76))));
    #include <opaque_fragment>`,
      );
  };
  const diodes = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const haze = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    uniforms: { glow: { value: new T.Color() } },
    vertexShader: `varying vec2 st;
      void main(){st=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 st;uniform vec3 glow;
      void main(){
      float r=length(st);
      float flare=exp(-4.8*r)+.57*exp(-78.*abs(st.y)-3.3*abs(st.x));
      gl_FragColor=vec4(glow,flare*(1.-smoothstep(.6,1.,r)));}`,
  });
  const parts = set.parts.map((geo, i) => new T.Mesh(geo, [shell, diodes, diodes, haze][i]));
  body.add(...parts);
  let disposed = false;
  function update(t, health = 1, flash = 0) {
    body.position.y = 0.047 * Math.sin(t * 2.35);
    body.rotation.set(
      0.035 * Math.cos(t * 1.87),
      0.045 * Math.sin(t * 1.33),
      0.048 * Math.sin(t * 2.1),
    );
    parts[2].rotation.z = 0.51 * t;
    const power = 0.97 + 0.07 * Math.cos(4 * t);
    diodes.color.setRGB(
      1 + flash * 2,
      power * (0.19 + 0.81 * health) + flash * 2,
      0.52 + health * 0.48 + flash * 2,
    );
    shell.emissive.setRGB(0.004 + flash, 0.006 + 0.44 * flash, 0.012 + 0.12 * flash);
    haze.uniforms.glow.value.setRGB(power + flash, 0.12 + 0.22 * health + flash, 0.032 + flash);
  }
  update(0);
  return {
    group,
    update,
    dispose() {
      if (disposed) return;
      disposed = true;
      group.removeFromParent();
      shell.dispose();
      diodes.dispose();
      haze.dispose();
      if (--set.users === 0) {
        for (const geo of set.parts) geo.dispose();
        shared = null;
      }
    },
  };
}
