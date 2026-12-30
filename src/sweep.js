import * as T from 'three';

// A single draw for the pulling strands. The two ends move independently
// with the ship's belly lens and the actual objects in the air.
export function sweepLight(env, rows, reduced) {
  const agents = rows.filter((row) => !row.q.stone);
  const uniforms = {
    lens: { value: new T.Vector3() },
    time: { value: 0 },
    energy: { value: 0 },
  };
  const parts = [];
  let ends;
  if (agents.length) {
    const plane = new T.PlaneGeometry(2, 1, 1, 14);
    const geometry = new T.InstancedBufferGeometry().copy(plane);
    plane.dispose();
    geometry.instanceCount = agents.length;
    ends = new T.InstancedBufferAttribute(new Float32Array(agents.length * 4), 4);
    ends.setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('endpoint', ends);
    const mesh = new T.Mesh(
      geometry,
      new T.ShaderMaterial({
        uniforms,
        depthWrite: false,
        transparent: true,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
        vertexShader: `
        attribute vec4 endpoint;
        uniform vec3 lens;
        varying vec2 st;
        varying float seed;
        void main(){
          seed = float(gl_InstanceID)*2.39996;
          float t = uv.y;
          vec3 a=(viewMatrix*vec4(endpoint.xyz,1.)).xyz;
          vec3 b=(viewMatrix*vec4(lens,1.)).xyz;
          vec2 side=normalize(vec2(a.y-b.y,b.x-a.x)+vec2(.0001));
          vec3 v=mix(a,b,t);
          float width=mix(endpoint.w,.065,t);
          v.xy+=side*(position.x*width+.09*sin(3.14159*t)*sin(seed));
          st=vec2(position.x,t);
          gl_Position=projectionMatrix*vec4(v,1.);
        }`,
        fragmentShader: `
        uniform float energy,time;
        varying vec2 st;
        varying float seed;
        void main(){
          float v=st.y;
          float x=st.x;
          float a=seed+v*11.-time*5.;
          float b=.54*sin(a);
          float core=exp(-abs(x)*32.);
          float veil=exp(-x*x*4.8);
          float twist=exp(-abs(abs(x)-abs(b))*55.);
          float flow=pow(max(0.,cos(19.*v+seed-10.*time)),8.);
          float s=(.065*veil+(.21+.32*flow)*twist+.4*core)*(.63+.6*flow);
          float fade=smoothstep(.0,.1,v)*(1.-smoothstep(.73,.99,v));
          gl_FragColor=vec4(mix(vec3(.1,.8,1.),vec3(.7,1.,.92),core),s*fade*energy);
        }`,
      }),
    );
    parts.push(mesh);
  }

  // Small pieces of scree sparkle at their true positions. No light source
  // or transparent mesh per stone, even on the densest landing sites.
  const points = new T.BufferGeometry();
  const centers = new T.BufferAttribute(new Float32Array(rows.length * 3), 3);
  centers.setUsage(T.DynamicDrawUsage);
  points.setAttribute('position', centers);
  parts.push(
    new T.Points(
      points,
      new T.ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        vertexShader: `
      uniform float time;
      varying float amp;
      void main(){
        vec4 view=viewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*view;
        amp=.73+.27*sin(5.*time+float(gl_VertexID)*2.4);
        gl_PointSize=amp*clamp(175./max(1.,-view.z),3.,32.);
      }`,
        fragmentShader: `
      varying float amp;
      uniform float energy;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float d=dot(p,p);
        float glow=exp(-5.*d);
        gl_FragColor=vec4(vec3(.26,.91,1.)+vec3(.65,.09,0.)*glow,energy*amp*(.45*glow+.55*exp(-40.*d)));
      }`,
      }),
    ),
  );
  for (const part of parts) {
    part.name = 'Tractor sweep';
    part.frustumCulled = false;
    part.renderOrder = 12;
    env.add(part);
  }
  return {
    update(origin, t, progress) {
      uniforms.lens.value.copy(origin);
      uniforms.time.value = t * (reduced ? 0.15 : 1);
      uniforms.energy.value =
        T.MathUtils.smoothstep(progress, 0, 0.16) * (1 - T.MathUtils.smoothstep(progress, 0.74, 1));
      for (let i = 0; i < agents.length; i++) {
        const { group, q } = agents[i],
          p = group.position;
        ends.setXYZW(i, p.x, p.y, p.z, 0.12 + Math.min(0.69, q.radius * 0.38) * group.scale.x);
      }
      if (ends) ends.needsUpdate = true;
      for (let i = 0; i < rows.length; i++) {
        const p = rows[i].group.position;
        centers.setXYZ(i, p.x, p.y, p.z);
      }
      centers.needsUpdate = true;
    },
    dispose() {
      for (const part of parts) {
        part.removeFromParent();
        part.geometry.dispose();
        part.material.dispose();
      }
    },
  };
}
