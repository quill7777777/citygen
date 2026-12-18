// Reduced detail scanline rasterizer for machines where WebGL is emulated on CPU.
// World coordinates and the camera transform are identical to the full render.
import { Matrix4 } from "three";
import { corners, mix, clamp, rng } from "./city-core.js";
import { roadY } from "./world.js";
const rgba = (r, g, b) =>
  0xff000000 |
  Math.min(255, r) |
  (Math.min(255, g) << 8) |
  (Math.min(255, b) << 16);
const xyz = (p, y = p.y) => [p.x, y, p.z];

function geometry(c) {
  const positions = [],
    faces = [];
  function face(a, b, d, e, col, wall = 0) {
    let i = positions.length / 3;
    positions.push(...a, ...b, ...d, ...e);
    const x = b[0] - a[0],
      z = b[2] - a[2],
      L = Math.hypot(x, z) || 1;
    faces.push(i, col, wall, wall ? z / L : 0, wall ? -x / L : 0);
  }
  const random = rng(c.o.seed + "foliage");
  const n = c.o.size,
    at = (i, j) => c.nodes[j * (n + 1) + i];
  function ground(i, j) {
    const a = at(clamp(i, 0, n), clamp(j, 0, n));
    let x = a.x + (i - clamp(i, 0, n)) * 245,
      z = a.z + (j - clamp(j, 0, n)) * 245;
    return [x, c.elevation(x, z), z];
  }
  for (let j = -17; j < n + 17; j++)
    for (let i = -17; i < n + 17; i++) {
      if (j >= 0 && i >= 0 && j < n && i < n) continue;
      let a = ground(i, j);
      face(
        a,
        ground(i + 1, j),
        ground(i + 1, j + 1),
        ground(i, j + 1),
        a[1] > 240 ? 0x456056 : 0x688259,
      );
    }
  for (let b of c.blocks) {
    const p = b.polygon;
    face(
      xyz(p[0]),
      xyz(p[1]),
      xyz(p[2]),
      xyz(p[3] || p[2]),
      b.park ? 0x70904f : 0xa7a494,
    );
  }
  if (c.o.river) {
    const j = n / 2 + 3;
    for (let i = 0; i < n; i++) {
      let a = at(i, j),
        b = at(i + 1, j),
        d = at(i + 1, j + 1),
        e = at(i, j + 1);
      const offset = (p, z) => [p.x, 0, p.z + z];
      face(xyz(a), xyz(b), offset(b, 35), offset(a, 35), 0x82a054);
      face(
        offset(a, 35),
        offset(b, 35),
        offset(d, -35),
        offset(e, -35),
        0x368299,
      );
      face(xyz(d), xyz(e), offset(e, -35), offset(d, -35), 0x82a054);
      for (const [left, right, sign] of [
        [a, b, 1],
        [e, d, -1],
      ])
        for (let t = 0; t < 0.99; t += 0.11) {
          let x = mix(left.x, right.x, t),
            z = mix(left.z, right.z, t) + sign * (17 + random() * 10),
            h = 9 + random() * 9;
          face(
            [x - 6, 1, z],
            [x - 4, h, z],
            [x + 3, h + 2, z],
            [x + 6, 1, z],
            random() < 0.5 ? 0x527441 : 0x366744,
          );
        }
    }
  }
  for (let edge of c.edges) {
    const { a, b, w, span } = edge,
      dx = (((a.z - b.z) * w) / span) * 0.57,
      dz = (((b.x - a.x) * w) / span) * 0.57;
    const v = (t, k) => [
      mix(a.x, b.x, t) + dx * k,
      roadY(edge, t) + 1,
      mix(a.z, b.z, t) + dz * k,
    ];
    const N = edge.bridge ? 6 : 1;
    for (let k = 0; k < N; k++)
      face(
        v(k / N, 1),
        v(k / N, -1),
        v((k + 1) / N, -1),
        v((k + 1) / N, 1),
        edge.bridge ? 0x8c9da0 : 0x4b545d,
      );
    if (edge.bridge)
      for (let t of [0.28, 0.72]) {
        for (let k of [-1, 1]) {
          const h = Math.abs(a.x) < 700 ? Math.min(83, span * 0.24) : 17;
          let p = v(t, k),
            q = v(t + 0.012, k),
            u = v(t, k * 0.4),
            r = v(t + 0.012, k * 0.4);
          u[1] += h;
          r[1] += h;
          face(p, q, r, u, 0xfff3d1);
          for (let t0 of [-0.21, -0.12, 0.12, 0.21])
            face(u, r, v(t + t0 + 0.006, k), v(t + t0, k), 0xe6d9bc);
        }
      }
  }
  let palette = [
    0xf3e3cb, 0xc1b4a7, 0xd7bfb6, 0x9bb6c9, 0xb6c8cc, 0xe6ddd6, 0xc8c6b9,
  ];
  for (let b of c.buildings) {
    let P = corners(b),
      roof = P.map((p) => xyz(p, b.base + b.h)),
      bottom = P.map((p) => xyz(p, b.y - 2));
    const color =
      b.style > 0.55
        ? b.tone > 0.47
          ? 0x6690a1
          : 0x577589
        : palette[(b.tone * palette.length) | 0];
    for (let i = 0; i < 4; i++) {
      let j = (i + 1) % 4;
      face(bottom[i], bottom[j], roof[j], roof[i], color, b.style + 0.01);
    }
    face(...roof, b.style < 0.16 && b.h < 50 ? 0xa35d46 : 0xbbb7ae);
    if (b.detail > 0.42 && b.h > 44) {
      const inset = roof.map(([x, y, z]) => [
        mix(x, b.x, 0.45),
        y + 4,
        mix(z, b.z, 0.45),
      ]);
      face(...inset, 0xe0dfd1);
    }
  }
  return [new Float32Array(positions), new Float32Array(faces)];
}
export class SoftwareView {
  constructor() {
    let el = (this.canvas = document.createElement("canvas"));
    el.style.cssText =
      "position:fixed;inset:0;width:100%;height:100%;pointer-events:none";
    document.getElementById("city").after(el);
    this.ctx = el.getContext("2d", { alpha: true, willReadFrequently: true });
    this.matrix = new Matrix4();
    this.resize();
  }
  resize() {
    this.W = this.canvas.width = Math.floor(
      Math.min(1024, (576 * innerWidth) / innerHeight),
    );
    this.H = this.canvas.height = Math.round(
      (this.W * innerHeight) / innerWidth,
    );
    this.image = this.ctx.createImageData(this.W, this.H);
    this.pixels = new Uint32Array(this.image.data.buffer);
    this.z = new Float32Array(this.pixels.length);
  }
  build(c) {
    [this.pos, this.faces] = geometry(c);
    this.screen = new Float32Array(this.pos.length);
  }
  // Reciprocal view depth interpolates linearly across projected triangles.
  triangle(a, b, c, color, night, pattern) {
    const P = this.screen;
    if (P[a + 1] > P[b + 1]) {
      let t = a;
      a = b;
      b = t;
    }
    if (P[b + 1] > P[c + 1]) {
      let t = b;
      b = c;
      c = t;
    }
    if (P[a + 1] > P[b + 1]) {
      let t = a;
      a = b;
      b = t;
    }
    const y0 = P[a + 1],
      y1 = P[b + 1],
      y2 = P[c + 1];
    const end = Math.min(this.H, Math.ceil(y2)),
      start = Math.max(0, Math.ceil(y0));
    if (end <= start) return;
    const x0 = P[a],
      x1 = P[b],
      x2 = P[c],
      z0 = P[a + 2],
      z1 = P[b + 2],
      z2 = P[c + 2];
    const sx = (x2 - x0) / (y2 - y0),
      sz = (z2 - z0) / (y2 - y0);
    const delta = (z1 - z0 - sz * (y1 - y0)) / (x1 - x0 - sx * (y1 - y0));
    const Z = this.z,
      p = this.pixels,
      W = this.W;
    const shade = night
      ? color
      : 0xff000000 | (((color >>> 1) & 0x7f7f7f) + 0x191208);
    for (let y = start; y < end; y++) {
      const left = x0 + (y - y0) * sx,
        right =
          y < y1
            ? x0 + ((x1 - x0) * (y - y0)) / (y1 - y0)
            : x1 + ((x2 - x1) * (y - y1)) / (y2 - y1);
      const from = Math.max(0, Math.ceil(Math.min(left, right))),
        until = Math.min(W, Math.ceil(Math.max(left, right)));
      let z = z0 + (y - y0) * sz + (from - left) * delta;
      const row = y * W,
        strip = pattern && y % 3 !== 0;
      for (let x = from; x < until; x++, z += delta) {
        let i = row + x;
        if (z > Z[i]) {
          Z[i] = z;
          p[i] =
            strip && x % 4 !== 0
              ? night && Math.imul(i, 2654435761) >>> 27 < 10
                ? 0xff8fcfff
                : shade
              : color;
        }
      }
    }
  }
  draw(view, moving) {
    const { cam, U } = view,
      W = this.W,
      H = this.H;
    const p = this.pixels,
      Z = this.z,
      day = U.day.value;
    cam.updateMatrixWorld();
    const m = this.matrix.multiplyMatrices(
      cam.projectionMatrix,
      cam.matrixWorldInverse,
    ).elements;
    if (moving) {
      const P = this.pos,
        A = this.screen,
        F = this.faces,
        s = U.sun.value,
        l = U.sunlight.value,
        f = U.horizon.value;
      let sky = U.zenith.value;
      for (let j = 0; j < H; j++) {
        let t = clamp(1 - (j / H + view.pitch * 1.3) * 1.53, 0, 1);
        p.fill(
          rgba(
            255 * mix(f.x, sky.x, t),
            255 * mix(f.y, sky.y, t),
            255 * mix(f.z, sky.z, t),
          ),
          j * W,
          (j + 1) * W,
        );
      }
      Z.fill(0);
      for (let i = 0; i < P.length; i += 3) {
        let x = P[i],
          y = P[i + 1],
          z = P[i + 2],
          inv = 1 / (m[3] * x + m[7] * y + m[11] * z + m[15]);
        A[i] = W * 0.5 * (1 + (m[0] * x + m[4] * y + m[8] * z + m[12]) * inv);
        A[i + 1] =
          H * 0.5 * (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) * inv);
        A[i + 2] = inv;
      }
      for (let i = 0; i < F.length; i += 5) {
        const a = F[i] * 3,
          b = a + 3,
          c = b + 3,
          d = c + 3,
          style = F[i + 2];
        if (
          style &&
          F[i + 3] * (cam.position.x - P[a]) +
            F[i + 4] * (cam.position.z - P[a + 2]) <
            0
        )
          continue;
        let z = A[a + 2];
        if (z <= 0 || A[b + 2] <= 0 || A[c + 2] <= 0 || A[d + 2] <= 0) continue;
        if (
          Math.max(A[a], A[b], A[c], A[d]) < 0 ||
          Math.min(A[a], A[b], A[c], A[d]) > W ||
          Math.max(A[a + 1], A[b + 1], A[c + 1], A[d + 1]) < 0 ||
          Math.min(A[a + 1], A[b + 1], A[c + 1], A[d + 1]) > H
        )
          continue;
        let fog = U.haze.value / z;
        fog = 1 - 1 / (1 + fog * fog);
        let L = style ? Math.max(0, F[i + 3] * s.x + F[i + 4] * s.z) : s.y;
        let col = F[i + 1],
          r = (col >> 16) * (0.075 + 0.39 * day + l.x * L),
          g = ((col >> 8) & 255) * (0.118 + 0.44 * day + l.y * L),
          bl = (col & 255) * (0.21 + 0.5 * day + l.z * L);
        let color = rgba(
          mix(r, f.x * 205, fog),
          mix(g, f.y * 242, fog),
          mix(bl, f.z * 275, fog),
        );
        if (col === 0x368299) color = 0xfe000000 | (color & 0xffffff);
        this.triangle(a, b, c, color, day < 0.7, style);
        this.triangle(c, d, a, color, day < 0.7, style);
      }
      if (view.city.o.river)
        for (let x = 0; x < W; x++) {
          let shore = -1;
          for (let i = x; i < p.length; i += W) {
            if (p[i] >>> 24 !== 254) {
              if (shore !== -1 && i - shore > W * 40) shore = -1;
              continue;
            }
            if (shore === -1) shore = i;
            let source = 2 * shore - i - W + (i % 5) - 2;
            let refl = p[source] || p[i];
            p[i] =
              0xff000000 |
              (((p[i] & 0xfcfcfc) >>> 2) * 3 + ((refl & 0xfcfcfc) >>> 2));
          }
        }
    } else p.fill(0);
    const cars = view.traffic.mesh.instanceMatrix.array;
    for (let i = 0; i < cars.length; i += 16) {
      let x = cars[i + 12],
        y = cars[i + 13] + 1,
        z = cars[i + 14],
        inv = 1 / (m[3] * x + m[7] * y + m[11] * z + m[15]);
      if (inv <= 0) continue;
      let X =
          (W * 0.5 * (1 + (m[0] * x + m[4] * y + m[8] * z + m[12]) * inv)) | 0,
        Y =
          (H * 0.5 * (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) * inv)) | 0;
      if (X < 0 || X >= W || Y < 0 || Y >= H) continue;
      let j = Y * W + X;
      if (inv * 1.008 > Z[j]) {
        p[j] = 0xffbbf5ff;
        p[j + 1] = i % 48 === 0 || day < 0.65 ? 0xff3859ff : 0xffdedede;
      }
    }
    this.ctx.putImageData(this.image, 0, 0);
  }
}
