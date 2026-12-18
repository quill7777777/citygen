import * as T from "three";
import { rng, mix, point, length, clamp } from "./city-core.js";
import * as S from "./shaders.js";
const rgb = (n) => [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
export function roadY(e, t) {
  return (
    mix(e.a.y, e.b.y, t) + 0.42 + (e.bridge ? Math.sin(Math.PI * t) * 9 : 0)
  );
}
export function makeWorld(c, U, low) {
  const { nodes, buildings, blocks, edges, elevation, waterline, noise, o } = c;
  const r = rng(o.seed + "decor"),
    group = new T.Group();
  const solid = (facade = false) =>
    new T.ShaderMaterial({
      uniforms: U,
      vertexShader: S.solidVS,
      fragmentShader: S.solidFS,
      defines: facade ? { FACADE: 1 } : {},
    });
  const mat = solid(),
    fac = solid(true);
  const staticBoxes = [],
    towers = [],
    trees = [],
    lamps = [];
  function box(x, y, z, w, h, d, color, angle = 0, info = null) {
    const data = [x, y + h / 2, z, w, h, d, color, angle, info];
    if (info) towers.push(data);
    else staticBoxes.push(data);
  }
  function batch(geo, data, material, cast = true) {
    if (!data.length) return;
    let mesh = new T.InstancedMesh(geo, material, data.length),
      obj = new T.Object3D(),
      spec = new Float32Array(data.length * 4);
    for (let i = 0; i < data.length; i++) {
      let [x, y, z, w, h, d, color, angle, info] = data[i];
      obj.position.set(x, y, z);
      obj.scale.set(w, h, d);
      obj.rotation.y = -angle;
      obj.updateMatrix();
      mesh.setMatrixAt(i, obj.matrix);
      mesh.setColorAt(i, new T.Color(...rgb(color)));
      if (info) spec.set(info, i * 4);
    }
    geo.setAttribute("spec", new T.InstancedBufferAttribute(spec, 4));
    mesh.layers.enable(1);
    if (cast) mesh.layers.enable(2);
    group.add(mesh);
  }
  // One mesh for terrain, sidewalks, road surfaces and painted markings.
  const verts = [],
    colors = [];
  const vec = (p, h = 0) => [p.x, p.y + h, p.z];
  function tri(a, b, c, color) {
    verts.push(...a, ...b, ...c);
    const t = rgb(color);
    colors.push(...t, ...t, ...t);
  }
  function quad(a, b, c, d, col) {
    tri(a, d, b, col);
    tri(b, d, c, col);
  }
  function strip(a, b, w, off, y, col) {
    const L = length(a, b),
      x = (a.z - b.z) / L,
      z = (b.x - a.x) / L;
    const v = (p, t) => [
      p.x + x * (off + (t * w) / 2),
      p.y + y,
      p.z + z * (off + (t * w) / 2),
    ];
    quad(v(a, -1), v(b, -1), v(b, 1), v(a, 1), col);
  }
  const palette = [
    0x547b48, 0x679044, 0x829c42, 0x3a6846, 0x48845a, 0x97a850, 0x457655,
    0x38624b,
  ];
  function tree(x, y, z, h) {
    if (low && r() < 0.6) return;
    trees.push([
      x,
      y + h * 0.43,
      z,
      h * 0.41,
      h * 0.64,
      h * 0.42,
      palette[(r() * palette.length) | 0],
      r() * 4,
    ]);
  }
  const land = (x, z) => ({ x, z, y: elevation(x, z) });
  const n = o.size,
    at = (i, j) => nodes[j * (n + 1) + i];
  // Extend the boundary grid outward, keeping its inner edge welded to the roads.
  const border = low ? 32 : 66;
  function outer(i, j) {
    let p = at(clamp(i, 0, n), clamp(j, 0, n));
    if (i >= 0 && i <= n && j >= 0 && j <= n) return p;
    const distance = (k) =>
      Math.sign(k) * Math.pow(Math.abs(k) / border, 1.38) * 7400;
    return land(
      p.x + distance(i - clamp(i, 0, n)),
      p.z + distance(j - clamp(j, 0, n)),
    );
  }
  for (let j = -border; j < n + border; j++)
    for (let i = -border; i < n + border; i++) {
      if (i >= 0 && i < n && j >= 0 && j < n) continue;
      const a = outer(i, j),
        b = outer(i + 1, j),
        cc = outer(i + 1, j + 1),
        d = outer(i, j + 1);
      const q = noise(a.x / 260, a.z / 260);
      quad(
        vec(a),
        vec(b),
        vec(cc),
        vec(d),
        q > 0.12 ? 0x52745c : q < -0.25 ? 0x6b885e : 0x5b7954,
      );
      if (Math.abs(a.x) < 2400 && Math.abs(a.z) < 2300 && a.y > 3)
        for (let t = 0; t < 4; t++) {
          const x = a.x + r() * 50,
            z = a.z + r() * 50;
          tree(x, elevation(x, z), z, 12 + r() * 26);
        }
    }
  for (const { polygon: P, park } of blocks) {
    if (P.length === 3) {
      let [a, b, d] = P;
      if ((b.x - a.x) * (d.z - a.z) > (d.x - a.x) * (b.z - a.z))
        tri(vec(a), vec(d), vec(b), 0x749849);
      else tri(vec(a), vec(b), vec(d), 0x749849);
    } else
      quad(
        ...P.map((p) => vec(p)),
        park ? 0x7b9950 : r() < 0.5 ? 0x918e7e : 0x9f9d88,
      );
    for (let j = 0; j < (park ? 26 : 4); j++) {
      const a = P[j % P.length],
        b = P[(j + 1) % P.length];
      const center = P.reduce(
        (v, p) => ({
          x: v.x + p.x / P.length,
          z: v.z + p.z / P.length,
          y: v.y + p.y / P.length,
        }),
        { x: 0, y: 0, z: 0 },
      );
      const t = 0.19 + 0.62 * r(),
        f = park ? 0.32 + 0.65 * r() : 0.22;
      let p = point(point(a, b, t), center, f);
      tree(
        p.x,
        mix(mix(a.y, b.y, t), center.y, f),
        p.z,
        park ? 7 + r() * 14 : 6 + r() * 6,
      );
    }
  }
  if (o.river) {
    const bank = n / 2 + 3;
    for (let i = 0; i < n; i++)
      for (let j of [bank, bank + 1]) {
        let a = at(i, j),
          b = at(i + 1, j),
          sign = j === bank ? 1 : -1;
        const shift = (p, d, y) => [p.x, y, p.z + d * sign];
        for (const [d, f, col] of [
          [0, 16, 0xaaa59a],
          [16, 31, 0x87a653],
          [31, 39, 0xab9e83],
          [39, 45, 0x77715d],
        ]) {
          let h = (p) => (d === 39 ? -3 : p.y);
          let q = [
            shift(a, d, a.y),
            shift(b, d, b.y),
            shift(b, f, h(b)),
            shift(a, f, h(a)),
          ];
          if (sign < 0) q.reverse();
          quad(...q, col);
        }
        for (let k = 0; k < 11; k++) {
          let t = r(),
            p = point(a, b, t);
          tree(
            p.x,
            mix(a.y, b.y, t),
            p.z + sign * (17 + r() * 12),
            7 + r() * 8,
          );
        }
      }
  }
  // Cables and sloped girders share one triangle buffer.
  function beam(a, b, w, col) {
    const u = new T.Vector3(...a),
      v = new T.Vector3(...b),
      dir = v.clone().sub(u).normalize();
    const X = new T.Vector3(0, 0, 1).cross(dir);
    if (X.length() < 0.01) X.set(1, 0, 0);
    X.normalize().multiplyScalar(w * 0.5);
    const Y = X.clone().cross(dir);
    const ring = (p) =>
      [X, Y, X.clone().negate(), Y.clone().negate()].map((k) =>
        p.clone().add(k).toArray(),
      );
    const A = ring(u),
      B = ring(v);
    for (let j = 0; j < 4; j++)
      quad(A[j], B[j], B[(j + 1) % 4], A[(j + 1) % 4], col);
  }
  for (let e of edges) {
    const { a, b, w, bridge, rank } = e;
    const sample = (t) => ({ ...point(a, b, t), y: roadY(e, t) });
    let cuts = bridge ? 18 : 1;
    for (let j = 0; j < cuts; j++) {
      const p = sample(j / cuts),
        q = sample((j + 1) / cuts);
      strip(p, q, w + 2.4, 0, -0.18, 0xc3bdaf);
      strip(p, q, w, 0, 0.036 * rank, 0x495158);
      if (rank > 0) {
        strip(p, q, 0.42, 0, 0.18, 0xead396);
        for (let s of [-1, 1])
          strip(p, q, 0.32, s * (w / 2 - 0.7), 0.14, 0xe0e1d6);
      }
      if (bridge) {
        for (let s of [-1, 1]) {
          beam(
            [p.x + (s * w) / 2, p.y, p.z],
            [q.x + (s * w) / 2, q.y, q.z],
            2.9,
            0xf7e0c5,
          );
          beam(
            [p.x + (s * w) / 2, p.y - 2, p.z],
            [q.x + (s * w) / 2, q.y - 2, q.z],
            4,
            0x485766,
          );
        }
      }
    }
    if (bridge) {
      const major = Math.abs(a.x) < 700;
      for (let t of [0.28, 0.72]) {
        let p = sample(t),
          h = major ? Math.min(83, e.span * 0.24) : 17;
        box(p.x, -12, p.z, 23, p.y + 10, 7, 0xaba99c);
        for (let s of [-1, 1]) {
          const tip = [p.x + s * 4, p.y + h, p.z];
          beam([p.x + s * 12, p.y - 2, p.z], tip, 5.4, 0xffeee0);
          if (major)
            for (let j = 1; j <= 9; j++)
              for (let sign of [-1, 1]) {
                const q = sample(t + j * 0.023 * sign);
                beam(
                  [tip[0], tip[1] - j * 0.96, tip[2]],
                  [q.x + s * 10, q.y, q.z],
                  0.84,
                  0xf8e3c4,
                );
              }
          lamps.push([
            tip[0],
            tip[1],
            tip[2],
            1.7,
            2,
            1.7,
            0xff3819,
            0,
            [2, 0, 0, 0],
          ]);
        }
        beam(
          [p.x - 9, p.y + h * 0.38, p.z],
          [p.x + 9, p.y + h * 0.38, p.z],
          3.6,
          0xe4ddd3,
        );
      }
    }
    if (rank || r() < 0.32) {
      for (let t of bridge ? [0.1, 0.3, 0.5, 0.7, 0.9] : [0.22, 0.78]) {
        let p = sample(t),
          k = (w * 0.5 + 0.6) / e.span;
        const x = p.x + (a.z - b.z) * k,
          z = p.z + (b.x - a.x) * k;
        if (!low && rank) box(x, p.y, z, 0.36, 6, 0.36, 0x515966);
        lamps.push([
          x,
          p.y + 6,
          z,
          1.65,
          1.35,
          1.65,
          0xffbb59,
          0,
          [2, 0, 0, 0],
        ]);
      }
    }
  }
  const pavement = new T.BufferGeometry();
  pavement.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
  pavement.setAttribute("tint", new T.Float32BufferAttribute(colors, 3));
  pavement.computeVertexNormals();
  const ground = new T.Mesh(pavement, mat);
  ground.layers.enable(1);
  group.add(ground);
  const paint = [
    0xf2ead9, 0xc2bfad, 0xa9bcca, 0xdfb49c, 0xe8d4b7, 0x8b9da6, 0xbabcc3,
    0xf5f1df, 0xcdb9a2,
  ];
  for (let b of buildings) {
    let { x, z, y, w, d, h, base, angle, style, tone, detail } = b;
    let color = paint[Math.floor(tone * paint.length)];
    if (h > 85 && style > 0.33) {
      style = 0.5 + style * 0.5;
      color = tone > 0.6 ? 0x819bac : tone > 0.32 ? 0xb8ced3 : 0x4e6576;
    }
    let top = base + h;
    let split = h > 65 && detail > 0.45;
    const part = (start, end, s) =>
      box(x, start, z, w * s, end - start, d * s, color, angle, [
        style,
        tone,
        start,
        end - start,
      ]);
    if (split) {
      const m = base + h * (0.52 + tone * 0.33);
      part(y, m, 1);
      part(m, top, 0.79);
      w *= 0.79;
      d *= 0.79;
    } else part(y, top, 1);
    const roof =
      style < 0.16 && h < 50 ? 0xa35d46 : tone > 0.5 ? 0xd1c8b5 : 0x8b9296;
    if (!low || h > 62) {
      box(x, top, z, w + 0.45, 1, d + 0.45, roof, angle);
      if (detail > 0.28)
        box(
          x,
          top + 0.8,
          z,
          w * 0.52,
          1.3 + detail * 3.9,
          d * 0.48,
          0x9e9e94,
          angle,
        );
    }
    if (h > 129) {
      box(x, top, z, w * 0.62, 8, d * 0.58, 0x8a979c, angle);
      if (detail > 0.51) {
        box(x, top + 7, z, 1.35, 19, 1.35, 0xc3ccca);
        lamps.push([
          x,
          top + 26,
          z,
          1.65,
          1.8,
          1.65,
          0xff321a,
          0,
          [2, 0, 0, 0],
        ]);
      }
    }
  }
  batch(new T.BoxGeometry(), towers, fac);
  batch(new T.BoxGeometry(), staticBoxes, mat);
  batch(new T.IcosahedronGeometry(1, 0), trees, mat);
  batch(new T.BoxGeometry(), lamps, mat, false);
  if (o.river) {
    let geo = new T.PlaneGeometry(16800, 16800).rotateX(-Math.PI / 2);
    geo.setAttribute(
      "tint",
      new T.Float32BufferAttribute(new Float32Array(12), 3),
    );
    group.add(
      new T.Mesh(
        geo,
        new T.ShaderMaterial({
          uniforms: U,
          vertexShader: S.solidVS,
          fragmentShader: S.waterFS,
        }),
      ),
    );
  }
  return group;
}
