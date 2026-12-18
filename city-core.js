// Metres, Y up. No DOM, clock, or graphics dependency.
export const presets = [
  {
    name: "滨江新城",
    seed: "RIVER-2048",
    size: 30,
    density: 86,
    height: 360,
    hills: 26,
    river: 260,
    cars: 420,
    time: 17.5,
  },
  {
    name: "山城",
    seed: "RIDGE-730",
    size: 32,
    density: 79,
    height: 255,
    hills: 98,
    river: 155,
    cars: 340,
    time: 8,
  },
  {
    name: "平原网格",
    seed: "GRID-1987",
    size: 32,
    density: 91,
    height: 320,
    hills: 2,
    river: 0,
    cars: 610,
    time: 21,
  },
  {
    name: "老城肌理",
    seed: "BRICK-1650",
    size: 34,
    density: 89,
    height: 96,
    hills: 38,
    river: 105,
    cars: 220,
    time: 16,
  },
];
export function hash(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return h >>> 0;
}
export function rng(seed) {
  let a = hash(seed);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function perlin(random) {
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i; i--) {
    let j = (random() * (i + 1)) | 0;
    [p[i], p[j]] = [p[j], p[i]];
  }
  const fade = (t) => t * t * t * (t * (6 * t - 15) + 10);
  const gradients = p.map((i) => [
    Math.cos((Math.PI * i) / 128),
    Math.sin((Math.PI * i) / 128),
  ]);
  function g(i, j, x, y) {
    const [a, b] = gradients[(p[i & 255] + j) & 255];
    return a * x + b * y;
  }
  return (x, y) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      a = x - i,
      b = y - j;
    return (
      1.6 *
      mix(
        mix(g(i, j, a, b), g(i + 1, j, a - 1, b), fade(a)),
        mix(g(i, j + 1, a, b - 1), g(i + 1, j + 1, a - 1, b - 1), fade(a)),
        fade(b),
      )
    );
  };
}
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (a, b, c) => Math.max(b, Math.min(c, a));
export const point = (a, b, t) => ({
  x: mix(a.x, b.x, t),
  z: mix(a.z, b.z, t),
});
export const length = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const side = (a, b, p) =>
  ((b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x)) / length(a, b);
export function corners({ x, z, w, d, angle }) {
  const u = Math.cos(angle),
    v = Math.sin(angle);
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([i, j]) => ({
    x: x + (i * w * u) / 2 - (j * d * v) / 2,
    z: z + (i * w * v) / 2 + (j * d * u) / 2,
  }));
}
// Match the two ground triangles A-D-B and B-D-C in world.js.
function groundY([a, b, c, d], p) {
  const origin = side(b, d, p) >= 0 ? a : c;
  const u = side(origin, d, p) / side(origin, d, b),
    v = side(origin, b, p) / side(origin, b, d);
  return (1 - u - v) * origin.y + u * b.y + v * d.y;
}
export function generate(o = presets[0]) {
  const { size: n, seed, density, height, hills, river } = o,
    r = rng(seed),
    noise = perlin(r);
  const old = o.name === presets[3].name,
    plain = o.name === presets[2].name;
  const k = n / 2,
    bank = k + 3,
    step = old ? 79 : 102,
    phase = (r() - 0.5) * 2,
    H = hills / 100;
  const nodes = [],
    edges = [],
    blocks = [],
    lots = [],
    buildings = [],
    bridges = [];
  const X = Array.from(
    { length: n + 1 },
    (_, i) =>
      (i - k) * step + (r() - 0.5) * step * (old ? 0.38 : plain ? 0.04 : 0.17),
  );
  const wave = (x) =>
    river
      ? Math.sin(x / 370 + phase) * 144 + Math.sin(x / 705 + phase * 3) * 97
      : 0;
  function waterline(x) {
    let i = clamp(Math.floor(x / step + k), 0, n - 1);
    if (x < X[0] || x > X[n]) return step * 3 + wave(x);
    while (i > 0 && x < X[i]) i--;
    while (i < n - 1 && x > X[i + 1]) i++;
    return (
      step * 3 + mix(wave(X[i]), wave(X[i + 1]), (x - X[i]) / (X[i + 1] - X[i]))
    );
  }
  function elevation(x, z) {
    const q =
      noise(x / 660 + 7, z / 660) +
      0.38 * noise(x / 300, z / 300) +
      0.13 * noise(x / 124, z / 124);
    const dist = Math.max(
      Math.abs(x),
      Math.abs(z - (river ? river * 0.25 : 0)),
    );
    const edge = clamp((dist / step - k + 1) / 8, 0, 1);
    let y =
      6 +
      (3 + H * H * 170) * Math.pow(Math.max(0, 0.54 + q * 0.76), 2) +
      edge *
        edge *
        (175 + H * 430) *
        (0.7 + q * 0.46 + noise(x / 1300, z / 1300) * 0.43);
    if (river) {
      const d = Math.abs(z - waterline(x)) - river / 2;
      if (d < 0) return Math.max(-14, d * 0.45);
      y = mix(0, y, clamp(d / 36, 0, 1) * (0.22 + 0.78 * clamp(d / 340, 0, 1)));
    }
    return y;
  }
  const at = (i, j) => nodes[j * (n + 1) + i];
  const gap = river ? river + 72 - step : 0;
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      let dz =
        (j - k) * step + (j > bank ? gap : 0) - (river ? 36 + river / 2 : 0);
      const waterfront = river && (j === bank || j === bank + 1);
      let x =
        X[i] +
        (waterfront
          ? 0
          : (plain ? 1 : old ? 46 : 25) * noise(i * 0.22 + 1, j * 0.23 + 5));
      let z =
        dz +
        wave(x) *
          clamp(1 - Math.max(0, Math.abs(j - bank - 0.5) - 1) / 14, 0, 1);
      if (!waterfront)
        z += (plain ? 2 : old ? 42 : 23) * noise(i * 0.19 + 2, j * 0.21 + 3);
      nodes.push({ id: nodes.length, x, z, y: elevation(x, z), links: [] });
    }
  const main = (idx) =>
    idx === 0 ||
    idx === n ||
    idx === k ||
    Math.abs(idx - k) === 5 ||
    Math.abs(idx - k) === 10;
  function road(a, b, rank, bridge = false) {
    let span = length(a, b);
    const e = {
      a,
      b,
      rank,
      bridge,
      w: (old ? [6, 10, 15] : [8, 13, 20])[rank],
      span,
      id: edges.length,
    };
    edges.push(e);
    a.links.push(e.id);
    b.links.push(e.id);
    if (bridge) bridges.push(e);
    return e;
  }
  const east = [],
    south = [];
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      let a = at(i, j);
      if (i < n)
        east[a.id] = road(
          a,
          at(i + 1, j),
          main(j) ? 2 : j === bank || j === bank + 1 || j % 3 === 0 ? 1 : 0,
        );
      if (j < n) {
        const across = !!river && j === bank;
        if (!across || (main(i) && i > 0 && i < n))
          south[a.id] = road(
            a,
            at(i, j + 1),
            main(i) ? 2 : i % 3 === 0 ? 1 : 0,
            across,
          );
      }
    }
  const focus = at(k, k),
    sat = at(k - 7, k - 3);
  let population = 0;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      if (river && j === bank) continue;
      const a = at(i, j),
        b = at(i + 1, j),
        c = at(i + 1, j + 1),
        d = at(i, j + 1);
      const boundary = [east[a.id], south[b.id], east[d.id], south[a.id]];
      // Diagonal avenues split blocks into triangular greens.
      if (
        !plain &&
        Math.abs(i + 0.5 - k) === Math.abs(j + 0.5 - k) &&
        Math.abs(i + 0.5 - k) < 10
      ) {
        let [p, q, u, v] =
          (i - k + 0.5) * (j - k + 0.5) > 0 ? [a, c, b, d] : [b, d, c, a];
        road(p, q, 2);
        for (let t of [u, v]) blocks.push({ polygon: [p, q, t], park: true });
        continue;
      }
      const park = r() < (1 - density / 100) * 0.34 && length(a, focus) > 220;
      const block = { polygon: [a, b, c, d], park };
      blocks.push(block);
      if (park) continue;
      const axis = r() < 0.5 ? 0 : 1;
      // Strips face one of two opposite streets. Test all corners against all four setbacks.
      for (let s = axis; s < 4; s += 2) {
        const P = block.polygon,
          A = P[s],
          B = P[(s + 1) % 4],
          C = P[(s + 2) % 4],
          D = P[(s + 3) % 4];
        const edge = boundary[s],
          L = length(A, B),
          angle = Math.atan2(B.z - A.z, B.x - A.x);
        const count = L > 91 && r() < 0.83 ? 3 : 2;
        for (let m = 0; m < count; m++) {
          const l = m / count,
            h = (m + 1) / count;
          const lot = {
            block: blocks.length - 1,
            front: edge.id,
            polygon: [
              point(A, B, l),
              point(A, B, h),
              point(point(A, D, 0.5), point(B, C, 0.5), h),
              point(point(A, D, 0.5), point(B, C, 0.5), l),
            ],
          };
          lots.push(lot);
          if (r() * 100 > density) continue;
          const mid = point(lot.polygon[0], lot.polygon[1], 0.5),
            rear = point(lot.polygon[3], lot.polygon[2], 0.5);
          let { x, z } = point(mid, rear, 0.55);
          const dist = length({ x, z }, focus),
            core = Math.exp(-((dist / 348) ** 2)),
            sub = Math.exp(-((length({ x, z }, sat) / 265) ** 2));
          const tower = core > 0.38 || sub > 0.55;
          let w = (L / count) * (0.68 + r() * 0.24),
            dep = length(mid, rear) * (0.62 + r() * 0.23);
          const plot = { x, z, w, d: dep, angle };
          while (plot.w >= 8 && plot.d >= 9) {
            let valid = corners(plot).every(
              (p) =>
                P.every(
                  (v, t) =>
                    side(v, P[(t + 1) % 4], p) > boundary[t].w / 2 + 2.3,
                ) &&
                lot.polygon.every(
                  (v, t) => side(v, lot.polygon[(t + 1) % 4], p) > 0.7,
                ),
            );
            if (valid) break;
            plot.w *= 0.9;
            plot.d *= 0.9;
          }
          if (plot.w < 8 || plot.d < 9) continue;
          const district = noise(x / 315 + 5, z / 315 + 8);
          const mass =
            0.025 +
            0.12 * Math.max(0, 0.45 + district) +
            0.82 * core +
            0.38 * sub +
            0.14 * Math.exp(-dist / 850);
          const tall = clamp(
            8 + height * mass * (0.18 + 0.88 * r() ** 2),
            9,
            height,
          );
          const ys = corners(plot).map((p) => groundY(P, p)),
            y = Math.min(...ys) - 2,
            base = Math.max(...ys);
          const building = {
            ...plot,
            lot: lots.length - 1,
            y,
            h: Math.round(tall),
            base,
            style: r(),
            tone: r(),
            detail: r(),
            tower,
          };
          buildings.push(building);
          population +=
            (plot.w *
              plot.d *
              Math.floor(tall / 3.45) *
              (tower ? 0.21 : 0.63)) /
            38;
        }
      }
    }
  return {
    o,
    focus,
    nodes,
    edges,
    blocks,
    lots,
    buildings,
    bridges,
    elevation,
    waterline,
    step,
    noise,
    roadKm:
      edges.reduce((t, e) => t + Math.hypot(e.span, e.a.y - e.b.y), 0) / 1000,
    population: Math.round(population),
  };
}
