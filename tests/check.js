import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { presets, generate, corners, rng, clamp } from "../city-core.js";
const digest = (c) =>
  createHash("sha256")
    .update(
      JSON.stringify([
        c.nodes,
        c.edges,
        c.blocks,
        c.lots,
        c.buildings,
        Array.from({ length: 300 }, (_, i) => c.elevation(i * 9, i - 30)),
      ]),
    )
    .digest("hex");
function segment(p, a, b) {
  const x = b.x - a.x,
    z = b.z - a.z,
    t = clamp(((p.x - a.x) * x + (p.z - a.z) * z) / (x * x + z * z), 0, 1);
  return Math.hypot(p.x - a.x - x * t, p.z - a.z - z * t);
}
const cross = (a, b, p) =>
  (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x);
function clear(e, pts) {
  return pts.every((p, i) => {
    let q = pts[(i + 1) % 4],
      { a, b } = e;
    if (
      cross(a, b, p) * cross(a, b, q) < 0 &&
      cross(p, q, a) * cross(p, q, b) < 0
    )
      return false;
    return (
      Math.min(
        segment(p, a, b),
        segment(q, a, b),
        segment(a, p, q),
        segment(b, p, q),
      ) >
      e.w / 2
    );
  });
}
for (let p of presets) {
  const c = generate(p),
    h = digest(c);
  assert.equal(h, digest(generate({ ...p })));
  assert.notEqual(h, digest(generate({ ...p, seed: p.seed + "!" })));
  const seen = new Set([0]);
  for (let i of seen)
    for (let id of c.nodes[i].links) {
      const { a, b } = c.edges[id];
      seen.add(a.id === i ? b.id : a.id);
    }
  assert.equal(seen.size, c.nodes.length);
  assert.ok(c.buildings.length >= 3000);
  assert.equal(!!p.river, c.bridges.length > 0);
  const R = rng(p.seed + "samples");
  let tested = 0;
  for (let b of c.buildings) {
    assert.ok(b.h <= p.height && b.h > 0);
    if (R() > 0.4) continue;
    tested++;
    const pts = corners(b);
    for (let e of c.edges) {
      if (
        Math.abs(b.x - e.a.x) > e.span + 65 ||
        Math.abs(b.z - e.a.z) > e.span + 65
      )
        continue;
      assert.ok(clear(e, pts), JSON.stringify([b, e]));
    }
  }
  console.log(
    p.name,
    h,
    c.buildings.length,
    "buildings,",
    seen.size,
    "reachable nodes,",
    tested,
    "clear samples",
  );
}
