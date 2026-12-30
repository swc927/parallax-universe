import * as T from 'three';

// Two independently sheared wave fronts project converging lines onto
// everything below them. Precompute one periodic distance field per dive.
export function rippleMap(random) {
  const size = 512,
    n = 12,
    texels = new Uint8Array(size * size * 4);
  const nodes = Array.from({ length: n * n }, () => [
    random() * 0.78 + 0.11,
    random() * 0.78 + 0.11,
  ]);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = (i / size) * n,
        y = (j / size) * n;
      const u =
        x +
        0.108 * Math.sin((2 * Math.PI * (y * 3 + x * 2)) / n) +
        0.064 * Math.sin((2 * Math.PI * (x * 6 - y * 5)) / n);
      const v =
        y +
        0.156 * Math.cos((2 * Math.PI * (x * 4 + y)) / n) +
        0.035 * Math.cos((2 * Math.PI * (x * 8 + y * 6)) / n);
      const ix = Math.floor(u),
        iy = Math.floor(v);
      let a = 5,
        b = 5;
      for (let r = iy - 1; r <= iy + 1; r++)
        for (let c = ix - 1; c <= ix + 1; c++) {
          const cell = nodes[((r + n) % n) * n + ((c + n) % n)];
          const d = (c + cell[0] - u) ** 2 + (r + cell[1] - v) ** 2;
          if (d < a) {
            b = a;
            a = d;
          } else if (d < b) b = d;
        }
      const edge = Math.sqrt(b) - Math.sqrt(a);
      const k = (j * size + i) * 4;
      texels[k] = 255 * (0.63 * Math.exp(-edge * edge * 440) + 0.37 * Math.exp(-edge * edge * 33));
      texels[k + 1] = 255 * Math.min(1, Math.sqrt(a));
      texels[k + 2] = 255 * random();
      texels[k + 3] = 255;
    }
  const map = new T.DataTexture(texels, size, size);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}

export const surfaceCode = `
uniform float tide;
uniform sampler2D waves;
vec2 projected(vec3 p){
  vec2 uv=(p.xz+vec2(-.38,-.26)*p.y)*.19;
  uv+=.014*sin(uv.yx*11.+tide*.84)+.006*cos(uv*24.-tide*.45);
  return uv;
}
float lightNet(vec2 uv){
  vec2 flow=vec2(.011,-.008)*tide;
  vec2 m=texture2D(waves,uv+flow).rg;
  vec2 n=texture2D(waves,uv.yx*1.14-flow+m.y*.016).rg;
  return .63*m.x+n.x*.48+m.x*n.x*.84;
}
`;
// Inject after articulated and instance transforms. Material-specific details
// stay in their original lighting pipeline.
export function caustics(material, uniforms) {
  const compile = material.onBeforeCompile,
    key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '-lagoon';
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader =
      'varying vec3 reefPos;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
    reefPos = cameraPosition + (vec4(mvPosition.xyz,0.) * viewMatrix).xyz;`,
      );
    const sand = material.name === 'Ripple sand';
    shader.fragmentShader =
      surfaceCode +
      '\nvarying vec3 reefPos;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec2 beams=projected(reefPos);
      vec3 worldN=normalize((vec4(normal,0.)*viewMatrix).xyz);
      float sunlight=max(0., dot(worldN,normalize(vec3(-.38,1.,-.26))));
      float net=lightNet(beams)*mix(.16,1.,smoothstep(-57.,-19.,reefPos.y));
      outgoingLight*=.94+sunlight*(net*1.37-.08);
      outgoingLight+=vec3(.09,.17,.19)*net*sunlight;
      ${
        sand
          ? `
      float fleck=texture2D(waves,reefPos.xz*.57).b;
      float pool=texture2D(waves,reefPos.xz*.037).g;
      float ridge=reefPos.z*28.+2.8*sin(reefPos.x*2.4+reefPos.z)+3.*pool;
      float edge=smoothstep(.22,1.45,abs(reefPos.x+.13*sin(reefPos.z*2.)));
      outgoingLight*=.93+.24*(fleck-.5)+.09*sin(ridge)+.12*pool;
      outgoingLight*=mix(vec3(1.),vec3(.18,.34,.42),edge);
      `
          : ''
      }
      #include <opaque_fragment>`,
      );
  };
}
export function waterLight(scene) {
  let state = 877;
  const random = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  const map = rippleMap(random);
  const uniforms = { waves: { value: map }, tide: { value: 0 } };
  const owned = new T.Group();
  scene.add(owned);
  scene.background = new T.Color(0x08658e);
  scene.fog = new T.FogExp2(0x076489, 0.119);
  const sun = new T.DirectionalLight(0xfff8d5, 2.24);
  sun.position.set(-3.8, 10, -2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -7, right: 7, bottom: -8, top: 8, near: 0.1, far: 26 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.00016;
  sun.shadow.normalBias = 0.007;
  const fill = new T.DirectionalLight(0xb4eaff, 0.84);
  fill.position.set(2, 1, 5);
  owned.add(sun, fill, new T.HemisphereLight(0xa2f6ff, 0x4b8e9d, 1.38));

  const ground = new T.PlaneGeometry(56, 56, 260, 260).rotateX(-Math.PI / 2);
  const v = ground.attributes.position;
  for (let i = 0; i < v.count; i++) {
    const x = v.getX(i),
      z = v.getZ(i);
    v.setY(
      i,
      -0.015 + 0.029 * Math.sin(x * 3 + z * 0.52) + 0.022 * Math.cos(z * 5 + x) + 0.01 * random(),
    );
  }
  ground.computeVertexNormals();
  const sand = new T.Mesh(
    ground,
    new T.MeshStandardMaterial({ name: 'Ripple sand', color: 0xc2b99a, roughness: 1 }),
  );
  sand.receiveShadow = true;
  owned.add(sand);
  const gravel = new T.InstancedMesh(
    new T.DodecahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ roughness: 0.97 }),
    1950,
  );
  const dummy = new T.Object3D();
  for (let i = 0; i < gravel.count; i++) {
    const x = (random() - 0.5) * 11,
      z = 6 - random() * 14;
    const size = (0.008 + 0.085 * random() ** 4) * Math.min(1, 0.2 + Math.abs(x) ** 2 * 0.4);
    dummy.position.set(
      x,
      -0.002 + 0.029 * Math.sin(x * 3 + z * 0.52) + 0.022 * Math.cos(z * 5 + x),
      z,
    );
    dummy.rotation.set(random() * 0.7, random() * 7, random() * 0.6);
    dummy.scale.set(size, size * (0.24 + 0.64 * random()), size * 1.42);
    dummy.updateMatrix();
    gravel.setMatrixAt(i, dummy.matrix);
    gravel.setColorAt(
      i,
      new T.Color().setHSL(0.06 + random() * 0.07, 0.13 + random() * 0.23, 0.15 + random() * 0.48),
    );
  }
  gravel.castShadow = gravel.receiveShadow = true;
  owned.add(gravel);
  const materials = new Set();
  scene.traverse((o) => {
    if (!o.isMesh) return;
    if (o.isInstancedMesh) o.castShadow = true;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (m?.isMeshStandardMaterial && !materials.has(m)) {
        materials.add(m);
        caustics(m, uniforms);
      }
    }
  });

  // Fresnel window, distorted facets and the pale sun as seen from below.
  const sky = new T.Mesh(
    new T.SphereGeometry(50, 48, 28),
    new T.ShaderMaterial({
      uniforms,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`,
      fragmentShader:
        surfaceCode +
        `
    varying vec3 dir;
    void main(){
      vec3 ray=normalize(dir);
      float h=max(ray.y,.001);
      float d=(6.-cameraPosition.y)/h;
      vec2 uv=(cameraPosition.xz+ray.xz*d)*vec2(.11,.18);
      vec2 warp=texture2D(waves,uv*.65+tide*.01).gg;
      float f=texture2D(waves,uv*.75-warp*.065-tide*.008).g;
      float facets=lightNet(uv+warp*.043+tide*.015);
      float halo=max(0.,dot(ray,normalize(vec3(-.38,1.,-.26))));
      float w=smoothstep(.57,.78,ray.y+(f-.45)*.24);
      vec3 deep=vec3(.002,.119,.25);
      vec3 light=mix(vec3(.008,.27,.39),vec3(.39,.94,1.),w);
      light*=.56+f*.68+facets*.72;
      light+=pow(halo,24.)*vec3(.72,.84,.95)+pow(halo,185.)*3.;
      gl_FragColor=vec4(mix(deep,light,smoothstep(.025,.62,h)),1.);
      #include <colorspace_fragment>
    }`,
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = -5;
  owned.add(sky);
  // Ribbon shafts have separate widths and softly fade before touching sand.
  const rays = new T.Group();
  const rayMat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `varying vec2 st; varying float fading;
      void main(){st=uv;vec4 mv=modelViewMatrix*vec4(position,1.);
      fading=smoothstep(.5,2.,-mv.z)*(1.-smoothstep(8.,15.,-mv.z));
      gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `varying vec2 st; varying float fading; uniform float tide;
      void main(){
      float r=st.x-.5+.04*sin(tide*.62+st.y*3.);
      float a=pow(max(0.,1.-r*r*4.),3.)*(.34+.66*st.y)*smoothstep(.04,.18,st.y);
      gl_FragColor=vec4(.36,.87,1.,fading*a*.085);
    }`,
  });
  const ribbon = new T.PlaneGeometry(1, 6.6);
  for (let i = 0; i < 31; i++) {
    const o = new T.Mesh(ribbon, rayMat);
    o.position.set(random() * 14 - 7, 3.1, 3 - random() * 10);
    o.rotation.z = 0.37 + random() * 0.05;
    o.rotation.x = -0.18;
    o.scale.x = 0.08 + random() ** 2 * 1.36;
    rays.add(o);
  }
  owned.add(rays);

  const points = new T.BufferGeometry();
  const dust = Array.from({ length: 1500 }, () => [
    random() * 18 - 9,
    random() * 6,
    8 - random() * 19,
  ]).flat();
  points.setAttribute('position', new T.Float32BufferAttribute(dust, 3));
  const specks = new T.Points(
    points,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `uniform float tide;varying float opacity;
      void main(){vec3 p=position;p.y=mod(p.y+tide*(.027+.015*sin(p.z)),6.);p.x+=.17*sin(tide*.63+p.z)+.19*cos(p.y+tide*.33);
      vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp(4./-mv.z,1.,5.);opacity=smoothstep(0.,.8,-mv.z)*(1.-smoothstep(2.,9.,-mv.z));}`,
      fragmentShader: `varying float opacity;
      void main(){float a=1.-smoothstep(.05,.5,length(gl_PointCoord-.5));gl_FragColor=vec4(.64,.94,1.,a*opacity*.48);}`,
    }),
  );
  owned.add(specks);
  return {
    update(t) {
      uniforms.tide.value = t;
      rays.position.x = 0.21 * Math.sin(t * 0.43);
    },
    dispose() {
      map.dispose();
      sun.shadow.dispose();
      gravel.dispose();
      const resources = new Set();
      owned.traverse((o) => {
        if (o.geometry) resources.add(o.geometry);
        if (o.material) resources.add(o.material);
      });
      resources.forEach((o) => o.dispose());
      owned.removeFromParent();
    },
  };
}
