import { SoftwareView } from "./software.js";
import * as T from "three";
import { makeWorld, roadY } from "./world.js";
import * as S from "./shaders.js";
import { rng, mix, clamp } from "./city-core.js";
const V = T.Vector3,
  pi = Math.PI;
const smooth = (x) => {
  x = clamp(x, 0, 1);
  return x * x * (3 - 2 * x);
};
const color = (n) =>
  new V((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
function traffic(city, number, U) {
  const r = rng(city.o.seed + "car"),
    state = [],
    obj = new T.Object3D();
  const mesh = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.ShaderMaterial({
      uniforms: U,
      vertexShader: `varying vec3 col,local,world;
 void main(){col=instanceColor;local=position;world=(instanceMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,
      fragmentShader:
        S.air +
        `uniform sampler2D depth;uniform vec2 resolution;
 varying vec3 col,local,world;void main(){
 if(gl_FragCoord.z>texture2D(depth,gl_FragCoord.xy/resolution).x)discard;
 vec3 c=col*(.28+.72*day);
 if(local.y>.32&&abs(local.z)<.275)c*=.45;
 if(abs(local.z)>.31)c+=mix(vec3(1.,.11,.02),vec3(1.,.96,.65),step(.0,local.z))*(1.32-day);
 gl_FragColor=vec4(fogged(c,world),1.);}`,
    }),
    number,
  );
  mesh.frustumCulled = false;
  for (let i = 0; i < number; i++) {
    const e = city.edges[(r() * city.edges.length) | 0];
    state.push({ e, t: r(), rev: r() > 0.5, v: 9 + r() * 9 });
    mesh.setColorAt(
      i,
      new T.Color(
        ...color(
          [0xd33822, 0x4b99ba, 0xffba33, 0xfff6ea, 0x222838, 0xece9d5][
            (r() * 6) | 0
          ],
        ).toArray(),
      ),
    );
  }
  function update(dt) {
    for (let i = 0; i < number; i++) {
      const s = state[i];
      s.t += (dt * s.v * (1 + s.e.rank * 0.32)) / s.e.span;
      if (s.t >= 1) {
        let end = s.rev ? s.e.a : s.e.b;
        let choices = end.links.filter((id) => id !== s.e.id);
        s.e = city.edges[choices[(r() * choices.length) | 0] ?? s.e.id];
        s.rev = s.e.b === end;
        s.t -= 1;
      }
      const { e, rev, t } = s,
        f = rev ? 1 - t : t,
        d = rev ? -1 : 1;
      const dx = ((e.b.x - e.a.x) * d) / e.span,
        dz = ((e.b.z - e.a.z) * d) / e.span;
      const lane = e.w * 0.225 * smooth((Math.min(f, 1 - f) * e.span) / 8);
      obj.position.set(
        mix(e.a.x, e.b.x, f) - lane * dz,
        roadY(e, f) + 1.32,
        mix(e.a.z, e.b.z, f) + lane * dx,
      );
      obj.rotation.y = Math.atan2(dx, dz);
      obj.scale.set(2.45, 1.95, 5.65);
      obj.updateMatrix();
      mesh.setMatrixAt(i, obj.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  return { mesh, update };
}
function dispose(root) {
  root.traverse((m) => {
    m.dispose?.();
    m.geometry?.dispose();
    m.material?.dispose();
  });
  root.removeFromParent();
}
export class View {
  constructor(canvas) {
    this.low = matchMedia("(max-width: 760px), (pointer: coarse)").matches;
    const R = (this.R = new T.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: "high-performance",
    }));
    R.autoClear = false;
    const gl = R.getContext(),
      debug = gl.getExtension("WEBGL_debug_renderer_info");
    if (
      new URLSearchParams(location.search).get("quality") !== "full" &&
      debug &&
      /SwiftShader|llvmpipe|Software Rasterizer/i.test(
        gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
      )
    )
      this.soft = new SoftwareView();
    const scene = (this.scene = new T.Scene());
    this.cam = new T.PerspectiveCamera(40, 1, 2, 17600);
    this.ref = new T.PerspectiveCamera();
    this.light = new T.OrthographicCamera(-2020, 2020, 2020, -2020, 10, 10100);
    const dim = this.low ? 1024 : 3072;
    this.shadow = new T.WebGLRenderTarget(dim, dim, {
      depthTexture: new T.DepthTexture(dim, dim),
    });
    this.depth = new T.MeshDepthMaterial();
    this.mirror = new T.WebGLRenderTarget(1, 1);
    this.frame = new T.WebGLRenderTarget(1, 1, {
      depthTexture: new T.DepthTexture(1, 1),
      samples: this.low ? 0 : 4,
    });
    let U = (this.U = {});
    for (const [k, value] of Object.entries({
      day: 1,
      dusk: 0,
      haze: 0.0003,
      zenith: new V(),
      horizon: new V(),
      sun: new V(),
      sunlight: new V(),
      lightVP: new T.Matrix4(),
      texel: new T.Vector2(1 / dim, 1 / dim),
      shadowTex: this.shadow.depthTexture,
      mirror: this.mirror.texture,
      resolution: new T.Vector2(),
      frame: this.frame.texture,
      depth: this.frame.depthTexture,
    }))
      U[k] = { value };
    const sky = new T.Mesh(
      new T.BoxGeometry(1, 1, 1),
      new T.ShaderMaterial({
        uniforms: U,
        vertexShader: S.skyVS,
        fragmentShader: S.skyFS,
        side: T.BackSide,
        depthWrite: false,
      }),
    );
    sky.frustumCulled = false;
    sky.layers.enable(1);
    sky.renderOrder = -10;
    scene.add(sky);
    this.dynamic = new T.Scene();
    const copy = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: U,
        vertexShader: `varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
        fragmentShader: `uniform sampler2D frame;varying vec2 coord;void main(){gl_FragColor=texture2D(frame,coord);}`,
        depthTest: false,
        depthWrite: false,
      }),
    );
    copy.frustumCulled = false;
    copy.renderOrder = -10;
    this.dynamic.add(copy);
    const drops = this.low ? 520 : 1150;
    this.rainPos = new Float32Array(drops * 6);
    this.rainSeed = new Float32Array(drops * 3);
    const rr = rng("rain");
    for (let i = 0; i < drops; i++) {
      this.rainSeed[i * 3] = (rr() - 0.5) * 1900;
      this.rainSeed[i * 3 + 1] = rr() * 720;
      this.rainSeed[i * 3 + 2] = (rr() - 0.5) * 1900;
    }
    const rainGeo = new T.BufferGeometry();
    rainGeo.setAttribute("position", new T.BufferAttribute(this.rainPos, 3));
    this.rainMesh = new T.LineSegments(
      rainGeo,
      new T.ShaderMaterial({
        uniforms: U,
        transparent: true,
        depthWrite: false,
        vertexShader: `void main(){gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
        fragmentShader: `uniform sampler2D depth;uniform vec2 resolution;uniform float day;
void main(){
 if(gl_FragCoord.z>texture2D(depth,gl_FragCoord.xy/resolution).x)discard;
 gl_FragColor=vec4(mix(vec3(.55,.68,.85),vec3(.82,.9,.98),day),.42);}`,
      }),
    );
    this.rainMesh.frustumCulled = false;
    this.rainMesh.visible = false;
    this.rainOn = false;
    this.rainClock = 0;
    this.dynamic.add(this.rainMesh);
    const flakes = this.low ? 700 : 1500;
    this.snowPos = new Float32Array(flakes * 3);
    this.snowSeed = new Float32Array(flakes * 3);
    const sr = rng("snow");
    for (let i = 0; i < flakes; i++) {
      this.snowSeed[i * 3] = (sr() - 0.5) * 1900;
      this.snowSeed[i * 3 + 1] = sr() * 720;
      this.snowSeed[i * 3 + 2] = (sr() - 0.5) * 1900;
    }
    const snowGeo = new T.BufferGeometry();
    snowGeo.setAttribute("position", new T.BufferAttribute(this.snowPos, 3));
    this.snowMesh = new T.Points(
      snowGeo,
      new T.ShaderMaterial({
        uniforms: U,
        transparent: true,
        depthWrite: false,
        vertexShader: `void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=clamp(5200./-mv.z,1.5,7.);gl_Position=projectionMatrix*mv;}`,
        fragmentShader: `uniform sampler2D depth;uniform vec2 resolution;uniform float day;
void main(){
 if(gl_FragCoord.z>texture2D(depth,gl_FragCoord.xy/resolution).x)discard;
 float d=length(gl_PointCoord-.5);
 if(d>.5)discard;
 gl_FragColor=vec4(mix(vec3(.72,.8,.92),vec3(.97,.99,1.),day),.85*smoothstep(.5,.18,d));}`,
      }),
    );
    this.snowMesh.frustumCulled = false;
    this.snowMesh.visible = false;
    this.snowOn = false;
    this.snowClock = 0;
    this.dynamic.add(this.snowMesh);
    this.resize();
  }
  resize() {
    this.soft?.resize();
    const w = innerWidth,
      h = innerHeight;
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    const scale = Math.min(
      devicePixelRatio * (this.low ? 0.83 : 1.1),
      Math.sqrt((this.low ? 660000 : 3200000) / w / h),
    );
    this.R.setSize((w * scale) | 0, (h * scale) | 0, false);
    this.U.resolution.value.set((w * scale) | 0, (h * scale) | 0);
    this.frame.setSize((w * scale) | 0, (h * scale) | 0);
    this.mirror.setSize(
      Math.ceil(w * scale * 0.36),
      Math.ceil(h * scale * 0.36),
    );
    this.dirty = true;
  }
  setCity(city) {
    if (this.group) dispose(this.group);
    this.soft?.build(city);
    this.city = city;
    this.group = makeWorld(city, this.U, this.low);
    this.scene.add(this.group);
    this.setCars(city.o.cars);
    this.setTime(city.o.time, this.fog, this.rainOn, this.snowOn);
    this.reset();
  }
  setCars(n) {
    if (this.traffic) dispose(this.traffic.mesh);
    this.traffic = traffic(this.city, n, this.U);
    this.dynamic.add(this.traffic.mesh);
  }
  reset() {
    this.mode = 0;
    this.yaw = 0.61;
    this.pitch = 0.266;
    this.radius = this.low ? 2180 : 1630;
    this.target = new V(this.low ? 0 : -205, 90, 24);
    this.dirty = true;
    this.orbit();
  }
  orbit() {
    const { yaw: a, pitch: b, target: t, radius: d } = this;
    this.cam.position
      .copy(t)
      .addScaledVector(
        new V(
          Math.sin(a) * Math.cos(b),
          Math.sin(b),
          Math.cos(a) * Math.cos(b),
        ),
        d,
      );
    this.cam.lookAt(t);
  }
  setTime(time, fog = false, rain = false, snow = false) {
    const U = this.U,
      angle = ((time - 6) / 24) * pi * 2,
      alt = Math.sin(angle);
    this.fog = fog;
    const day = smooth((alt + 0.18) / 0.37),
      dusk = 1 - smooth((alt - 0.085) / 0.46);
    U.day.value = day;
    U.dusk.value = dusk;
    U.sun.value.set(-Math.cos(angle), Math.max(0.24, alt), -0.29).normalize();
    U.sunlight.value
      .copy(color(0xfff1d8))
      .lerp(color(0xffaf6d), dusk)
      .multiplyScalar(day * (0.74 + 0.39 * dusk));
    U.horizon.value
      .copy(color(0x364869))
      .lerp(color(0xcce3ee).lerp(color(0xffd3b2), dusk), day);
    U.zenith.value
      .copy(color(0x050b24))
      .lerp(color(0x378ecc).lerp(color(0x4779af), dusk), day);
    if (rain) {
      const grey = color(0x8fa3b5).multiplyScalar(0.35 + 0.65 * day);
      U.horizon.value.lerp(grey, 0.72);
      U.zenith.value.lerp(grey.clone().multiplyScalar(0.72), 0.72);
      U.sunlight.value.multiplyScalar(0.45);
    }
    if (snow) {
      const pale = color(0xc3d2e0).multiplyScalar(0.4 + 0.6 * day);
      U.horizon.value.lerp(pale, 0.62);
      U.zenith.value.lerp(pale.clone().multiplyScalar(0.78), 0.62);
      U.sunlight.value.multiplyScalar(0.55);
    }
    U.haze.value =
      (fog ? 0.00056 : rain ? 0.00042 : snow ? 0.00038 : 0.000242) *
      (0.79 + 0.21 * day);
    const L = this.light;
    L.position.copy(U.sun.value).multiplyScalar(4900);
    L.lookAt(0, 0, 0);
    L.updateMatrixWorld();
    U.lightVP.value.multiplyMatrices(L.projectionMatrix, L.matrixWorldInverse);
    this.dirty = this.lightDirty = true;
  }
  draw(dt = 0, exporting = false) {
    this.traffic.update(dt);
    this.rainMesh.visible = !!this.rainOn;
    if (this.rainOn) {
      this.rainClock += dt;
      const c = this.target,
        fall = (this.rainClock * 640) % 720;
      for (let i = 0; i < this.rainSeed.length / 3; i++) {
        const x = c.x + this.rainSeed[i * 3],
          z = c.z + this.rainSeed[i * 3 + 2];
        let y = this.rainSeed[i * 3 + 1] - fall;
        if (y < 0) y += 720;
        const o = i * 6;
        this.rainPos[o] = x;
        this.rainPos[o + 1] = y;
        this.rainPos[o + 2] = z;
        this.rainPos[o + 3] = x - 5;
        this.rainPos[o + 4] = y + 27;
        this.rainPos[o + 5] = z;
      }
      this.rainMesh.geometry.attributes.position.needsUpdate = true;
    }
    this.snowMesh.visible = !!this.snowOn;
    if (this.snowOn) {
      this.snowClock += dt;
      const c = this.target,
        fall = (this.snowClock * 58) % 720;
      for (let i = 0; i < this.snowSeed.length / 3; i++) {
        let y = this.snowSeed[i * 3 + 1] - fall;
        if (y < 0) y += 720;
        const o = i * 3,
          sway = Math.sin(this.snowClock * 0.9 + i * 1.7) * 14;
        this.snowPos[o] = c.x + this.snowSeed[o] + sway;
        this.snowPos[o + 1] = y;
        this.snowPos[o + 2] = c.z + this.snowSeed[o + 2] + sway * 0.6;
      }
      this.snowMesh.geometry.attributes.position.needsUpdate = true;
    }
    if (this.soft && !exporting) {
      if (this.dirty && this.moving) this.until = performance.now() + 190;
      this.moving = false;
      if (this.mode === 2 || performance.now() < this.until) {
        this.soft.draw(this, true);
        this.dirty = true;
        return;
      }
      if (!this.dirty) {
        this.soft.draw(this, false);
        return;
      }
      this.soft.draw(this, true);
      this.soft.draw(this, false);
    }
    const { R, scene, cam, light, ref, U } = this;
    if (this.lightDirty) {
      light.layers.set(2);
      scene.overrideMaterial = this.depth;
      R.setRenderTarget(this.shadow);
      R.clear();
      if (U.day.value > 0.05) R.render(scene, light);
      scene.overrideMaterial = null;
      this.lightDirty = false;
    }
    if (this.dirty) {
      if (this.city.o.river) {
        ref.copy(cam);
        ref.position.y *= -1;
        const dir = cam.getWorldDirection(new V());
        dir.y *= -1;
        ref.up.set(0, -1, 0);
        ref.lookAt(dir.add(ref.position));
        ref.layers.set(1);
        R.setRenderTarget(this.mirror);
        R.clear();
        R.render(scene, ref);
      }
      R.setRenderTarget(this.frame);
      R.clear();
      R.render(scene, cam);
      this.dirty = false;
    }
    R.setRenderTarget(null);
    R.clear();
    this.traffic.mesh.visible = !this.soft || exporting;
    R.render(this.dynamic, cam);
    if (exporting && this.soft) this.dirty = true;
  }
}
