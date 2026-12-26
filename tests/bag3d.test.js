// The bag as the 3D view builds it, built here without a browser (support/canvas.js stands in for its canvas).
// What makes it look made rather than drawn, beyond its shape: its panels wander a little between their seams,
// a flap throws a band of shade on the front beside its edge, and fittings stand in a patch of shade.
import './support/canvas.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildBag } from '../src/bag3d.js';
import { sanitize } from '../src/design.js';
import { geo } from '../src/pattern.js';

function build(design) {
  const st = sanitize(design), group = new THREE.Group(), bag = buildBag(st, group);
  group.updateMatrixWorld(true);
  return { st, g: geo(st), group, bag };
}
const meshes = (group) => { const out = []; group.traverse((o) => { if (o.isMesh) out.push(o); }); return out; };
const named = (group, name) => meshes(group).filter((m) => m.name === name);
const points = (geom) => { const p = geom.attributes.position, out = []; for (let i = 0; i < p.count; i++) out.push([p.getX(i), p.getY(i), p.getZ(i)]); return out; };
// The grid of the panel on one face of the bag (side 1 the front, -1 the back): the widest piece of the bag itself
// (not a skin of shade laid on it) that lies wholly on that face, as rows of [x, y, z] from the bottom up, each row
// from left to right, z measured out of the bag.
function panel(group, side, g) {
  let best = null;
  for (const m of meshes(group)) {
    if (m.isInstancedMesh || m.name || m.parent !== group) continue;
    const pts = points(m.geometry), zs = pts.map((p) => side * p[2]), xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    if (Math.min(...zs) < g.D / 2 - 1e-6 || Math.max(...zs) > g.D / 2 + 3) continue;
    const wide = Math.max(...xs) - Math.min(...xs), high = Math.max(...ys) - Math.min(...ys);
    if (high > 0.8 * g.H && (!best || wide > best.wide)) best = { wide, pts };
  }
  assert.ok(best, 'the bag has a panel on that face');
  const rows = new Map();
  for (const [x, y, z] of best.pts) { const k = y.toFixed(5); if (!rows.has(k)) rows.set(k, []); rows.get(k).push([x, y, side * z]); }
  return [...rows.values()].map((r) => r.sort((a, b) => a[0] - b[0])).sort((a, b) => a[0][1] - b[0][1]);
}
// how far a panel is from the same either side of its middle: nothing for a plain bow, which is even
const uneven = (rows) => Math.max(...rows.map((r) => Math.max(...r.map((p, i) => Math.abs(p[2] - r[r.length - 1 - i][2])))));
// how far out of the bag a panel stands at (x, y), read off its grid
function heightAt(rows, x, y) {
  const j = Math.max(0, Math.min(rows.length - 2, rows.findIndex((r) => r[0][1] > y) - 1));
  const inRow = (r) => { const t = Math.max(0, Math.min(1, (x - r[0][0]) / (r[r.length - 1][0] - r[0][0]))) * (r.length - 1), i = Math.min(r.length - 2, Math.floor(t)); return r[i][2] + (r[i + 1][2] - r[i][2]) * (t - i); };
  const a = rows[j], b = rows[j + 1], v = (y - a[0][1]) / (b[0][1] - a[0][1]);
  return inRow(a) + (inRow(b) - inRow(a)) * v;
}

test('the front and the back of a bag wander a little between their seams, each its own way', () => {
  const { group, g } = build({ style: 'tote' });
  const front = panel(group, 1, g), back = panel(group, -1, g);
  for (const rows of [front, back]) {
    // held where it is sewn: along the base and the top, and at both ends of every row
    for (const p of [...rows[0], ...rows.at(-1), ...rows.map((r) => r[0]), ...rows.map((r) => r.at(-1))]) assert.ok(Math.abs(p[2] - g.D / 2) < 1e-6, `at the seam (${p})`);
    const u = uneven(rows);
    assert.ok(u > 0.02, 'it is not a plain, even bow: ' + u);
    assert.ok(u < 0.3, 'and the wander is slight: ' + u);
  }
  // the back does not wander as the front does
  let diff = 0;
  front.forEach((r, j) => r.forEach((p, i) => { diff = Math.max(diff, Math.abs(p[2] - back[j][i][2])); }));
  assert.ok(diff > 0.02, 'the back is not the front over again: ' + diff);
});

test("a bucket's wall wanders too, and still meets its base, its rim and itself", () => {
  const { group, g } = build({ style: 'bucket' });
  // the wall: the piece that is a ring at every height, from the base to the rim
  const wall = meshes(group).map((m) => points(m.geometry)).filter((pts) => { const ys = pts.map((p) => p[1]); return pts.length > 500 && Math.abs(Math.min(...ys)) < 1e-6 && Math.abs(Math.max(...ys) - g.H) < 1e-6; }).sort((a, b) => b.length - a.length)[0];
  assert.ok(wall, 'the bucket has a wall');
  const rows = new Map();
  for (const p of wall) { const k = p[1].toFixed(5); if (!rows.has(k)) rows.set(k, []); rows.get(k).push(Math.hypot(p[0], p[2])); }
  const rings = [...rows.entries()].sort((a, b) => a[0] - b[0]).map(([, r]) => r), spread = (r) => Math.max(...r) - Math.min(...r);
  assert.ok(rings.length >= 12, 'in enough rows to show a wave from base to rim: ' + rings.length);
  assert.ok(spread(rings[0]) < 1e-6 && Math.abs(rings[0][0] - g.W / 2) < 1e-6, 'round at the base');
  assert.ok(spread(rings.at(-1)) < 1e-6 && Math.abs(rings.at(-1)[0] - g.Wt / 2) < 1e-6, 'round at the rim');
  const mid = rings[Math.floor(rings.length / 2)];
  assert.ok(spread(mid) > 0.05 && spread(mid) < 0.6, 'half way up it wanders, slightly: ' + spread(mid));
  for (const r of rings) assert.ok(Math.abs(r[0] - r.at(-1)) < 1e-6, 'and it joins up at the back seam');
});

test('a flap lies on the front all over: it follows the front as it wanders, a thickness and a half off it', () => {
  for (const style of ['tophandle', 'crossbody']) {
    const { group, g, st } = build({ style }), front = panel(group, 1, g), all = meshes(group), gap = (1.5 * st.thick) / 10;
    // the flap: the widest sheet (leather and lining on one shape) that hangs in front of the front from the top
    const flap = all.filter((m) => !m.isInstancedMesh && !m.name && all.some((o) => o !== m && o.geometry === m.geometry)).map((m) => points(m.geometry)).filter((pts) => {
      const zs = pts.map((p) => p[2]), ys = pts.map((p) => p[1]), xs = pts.map((p) => p[0]);
      return pts.length > 300 && Math.min(...zs) > g.D / 2 + 0.05 && Math.max(...zs) < g.D / 2 + 3 && Math.max(...ys) > g.H - 1 && Math.max(...xs) - Math.min(...xs) > 0.7 * g.Wt;
    }).sort((a, b) => b.length - a.length)[0];
    assert.ok(flap, style + ' has a flap');
    let lo = Infinity, hi = -Infinity, wander = 0;
    for (const [x, y, z] of flap) {
      if (y > g.H - 1 || y < 0.5) continue; // below the fold it hangs from
      const off = z - heightAt(front, x, y);
      lo = Math.min(lo, off); hi = Math.max(hi, off);
    }
    // were the flap not to follow the front, the two would close up or part by as much as the front wanders
    assert.ok(lo > gap - 0.07, `${style}: never nearer the front than it lies (${lo}, of ${gap})`);
    assert.ok(hi < gap + 0.07, `${style}: and never further off it (${hi}, of ${gap})`);
    assert.ok(hi - lo > 0.01, `${style}: with a slight wander of its own (${hi - lo})`);
  }
});

const colours = (m) => Array.from(m.geometry.attributes.color.array);
test('a flap throws a band of shade on the front beside its edge, and the band clears as the bag opens', () => {
  for (const design of [{ style: 'tophandle' }, { style: 'crossbody' }, { style: 'twohandle', TR: 6 }]) {
    const { group, g, bag } = build(design), [band, ...more] = named(group, 'flap shade');
    assert.ok(band && !more.length, design.style + ' has one band');
    assert.equal(band.parent, group, 'it stays on the front when the flap lifts');
    assert.ok(band.userData.nofit, 'and is no part of what the camera frames');
    assert.ok(!band.castShadow && !band.receiveShadow, "nor of the lamp's own shadow");
    // on the front: just proud of it, between its seams
    const front = panel(group, 1, g);
    for (const [x, y, z] of points(band.geometry)) {
      assert.ok(Math.abs(x) < g.W / 2 + 2 && y > -1 && y < g.H + 1, `on the bag (${x}, ${y})`);
      if (y > 0.5 && y < g.H - 1 && Math.abs(x) < g.Wt / 2 - 1) { const off = z - heightAt(front, x, y); assert.ok(off > 0.005 && off < 0.08, `just proud of the front at ${x}, ${y}: ${off}`); }
    }
    const shut = colours(band);
    assert.ok(Math.min(...shut) < 0.35, 'dark beside the edge: ' + Math.min(...shut));
    assert.ok(Math.max(...shut) > 0.999, 'clear at its rim');
    bag.pose(1);
    assert.ok(Math.min(...colours(band)) > 0.999, 'clear all over when the flap is up');
    bag.pose(0.2);
    const part = Math.min(...colours(band));
    assert.ok(part > Math.min(...shut) + 0.05 && part < 0.999, 'fading as it lifts: ' + part);
    bag.pose(0);
    assert.deepEqual(colours(band), shut, 'and back when it is shut again');
  }
});

test('a bag with no flap has no such band', () => {
  for (const style of ['tote', 'box', 'bucket', 'pouch']) assert.equal(named(build({ style }).group, 'flap shade').length, 0, style);
});

// where a mesh's middle is in the bag, wherever its lid and flap have turned to
const middle = (m) => { m.geometry.computeBoundingBox(); return m.geometry.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(m.matrixWorld); };
test("a handle's loops and the lock's plate each stand in a patch of shade", () => {
  const count = (design) => named(build(design).group, 'contact shade').length;
  assert.equal(count({ style: 'tophandle', clasp: 'turnlock' }), 3, 'two loops and the lock');
  assert.equal(count({ style: 'twohandle', clasp: 'turnlock' }), 5, 'four loops and the lock');
  assert.equal(count({ style: 'tophandle', clasp: 'none' }), 2, 'two loops');
  assert.equal(count({ style: 'crossbody', clasp: 'turnlock' }), 1, 'the lock');
  assert.equal(count({ style: 'tote' }), 0);
  assert.equal(count({ style: 'bucket' }), 0);
});

test('each patch lies on the leather, turns with the piece it is on, and takes no part in the shadow', () => {
  const { group, g, bag } = build({ style: 'tophandle', clasp: 'turnlock' }), patches = named(group, 'contact shade');
  const loops = patches.filter((m) => middle(m).y > g.H), lock = patches.filter((m) => middle(m).y < g.H);
  assert.equal(loops.length, 2);
  assert.equal(lock.length, 1);
  for (const m of patches) {
    assert.ok(m.userData.nofit && !m.castShadow && !m.receiveShadow);
    assert.ok(m.material.transparent && !m.material.depthWrite, 'it only darkens what is under it');
  }
  // the loops' patches: on top of the lid, one either side of the middle; the lock's: on the flap, at its middle
  const xs = loops.map((m) => middle(m).x).sort((a, b) => a - b);
  assert.ok(xs[0] < -1 && Math.abs(xs[0] + xs[1]) < 1e-6, 'a patch under each loop: ' + xs);
  for (const m of loops) assert.ok(middle(m).y - g.H > 0 && middle(m).y - g.H < 0.6, 'just over the lid: ' + (middle(m).y - g.H));
  assert.ok(Math.abs(middle(lock[0]).x) < 0.2 && middle(lock[0]).z > g.D / 2 + 0.1, 'on the flap');
  const shut = patches.map((m) => middle(m));
  bag.pose(1);
  group.updateMatrixWorld(true);
  patches.forEach((m, i) => assert.ok(middle(m).distanceTo(shut[i]) > 2, 'it moves when the bag opens'));
  bag.pose(0);
});
