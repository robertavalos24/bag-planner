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
import { EXPOSURE, KEY, dirOf } from '../src/studio.js';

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

// ---------- the fittings ----------
// Polished metal is what a bag's fittings are made of: it mirrors the room, where the fittings read as matte yellow
// plastic while their metal was dull. All of a bag's fittings are of the one metal.
const fittings = (group) => meshes(group).filter((m) => m.material.metalness === 1 && !m.material.bumpMap);
test("a bag's fittings are of one polished metal, which mirrors the room as brightly in the picture as it did", () => {
  for (const design of [{ style: 'tophandle', clasp: 'turnlock' }, { style: 'crossbody', clasp: 'snap' }, { style: 'bucket', hwFinish: 'silver' }]) {
    const metals = new Set(fittings(build(design).group).map((m) => m.material));
    assert.equal(metals.size, 1, JSON.stringify(design));
    const [metal] = metals;
    assert.ok(metal.roughness >= 0.08 && metal.roughness <= 0.15, 'polished, not dull: ' + metal.roughness);
    // the room in the metal, as the picture shows it: when the picture's exposure was 0.74, the metal took 1.25 of the room
    assert.ok(Math.abs(metal.envMapIntensity * EXPOSURE - 1.25 * 0.74) < 0.03, `${metal.envMapIntensity} of the room at an exposure of ${EXPOSURE}`);
  }
});

// The turn-lock's plate on the flap: the one piece of metal cut from an outline, with a slot through it. In the
// plate's own measure x runs across it, y up it and z out of the flap.
const lockPlate = (group) => fittings(group).find((m) => m.geometry.type === 'ExtrudeGeometry');
const corners = (geom) => { const p = geom.attributes.position, n = geom.attributes.normal, out = []; for (let i = 0; i < p.count; i++) out.push({ p: [p.getX(i), p.getY(i), p.getZ(i)], n: [n.getX(i), n.getY(i), n.getZ(i)], tri: Math.floor(i / 3) }); return out; };
const angle = (a, b) => (Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * 180) / Math.PI;
function plateParts(group) {
  const plate = lockPlate(group), cs = corners(plate.geometry), top = Math.max(...cs.map((c) => c.p[2])), wide = Math.max(...cs.map((c) => c.p[0]));
  // its triangles, by the heights of their corners: the face is all at the top; the chamfer runs from the top down to
  // the level where the plate is widest
  const tris = new Map();
  for (const c of cs) { if (!tris.has(c.tri)) tris.set(c.tri, []); tris.get(c.tri).push(c); }
  const foot = Math.max(...cs.filter((c) => c.p[0] > wide - 1e-6).map((c) => c.p[2]));
  const face = [], chamfer = [];
  for (const t of tris.values()) {
    const zs = t.map((c) => c.p[2]);
    if (Math.min(...zs) > top - 1e-6) face.push(...t);
    else if (Math.max(...zs) > top - 1e-6 && Math.min(...zs) > foot - 1e-6) chamfer.push(...t);
  }
  return { plate, cs, top, wide, foot, face, chamfer };
}
test("the lock's plate has a chamfer round its face, one flat band wide enough to catch the light", () => {
  const { cs, top, wide, foot, face, chamfer } = plateParts(build({ style: 'tophandle', clasp: 'turnlock' }).group);
  const band = wide - Math.max(...face.map((c) => c.p[0])), high = top - foot;
  assert.ok(band >= 0.09 && band <= 0.16, `a millimetre or so wide: ${band.toFixed(3)}`);
  assert.ok(high >= 0.05 && high <= 0.1, `and a little less high: ${high.toFixed(3)}`);
  for (const c of cs) assert.ok(c.p[2] > top - 1e-6 || c.p[2] < foot + 1e-6, 'one band, with nothing between its top and its foot: ' + c.p[2]);
  assert.ok(chamfer.length >= 3 * 2 * 40, 'all round the rim and round the slot: ' + chamfer.length / 3 + ' triangles');
  // it is an edge against the face, and round the plate's corners it turns smoothly
  const at = new Map();
  for (const c of chamfer) {
    const tilt = angle(c.n, [0, 0, 1]);
    assert.ok(tilt > 20 && tilt < 50, `it slopes away from the face: ${tilt.toFixed(1)}°`);
    const k = c.p.map((v) => v.toFixed(4)).join();
    if (at.has(k)) assert.ok(at.get(k).every((v, i) => Math.abs(v - c.n[i]) < 1e-5), 'one normal where two of its flats meet');
    else at.set(k, c.n);
  }
  const turns = [...at.values()];
  assert.ok(turns.some((n) => Math.abs(n[0]) > 0.2 && Math.abs(n[1]) > 0.2), 'round a corner it looks part sideways, part up or down');
});
test("the plate's face is lit as a low dome, so the room slides across the polished metal", () => {
  const { face, cs } = plateParts(build({ style: 'tophandle', clasp: 'turnlock' }).group);
  const xs = cs.map((c) => c.p[0]), mid = (Math.max(...xs) + Math.min(...xs)) / 2, reach = Math.max(...face.map((c) => Math.abs(c.p[0] - mid)));
  for (const c of face) {
    const lean = (Math.atan2(c.n[0], c.n[2]) * 180) / Math.PI, out = (c.p[0] - mid) / reach;
    assert.ok(Math.abs(Math.hypot(...c.n) - 1) < 1e-5);
    assert.ok(Math.abs(lean - out * 8) < 2.5, `at ${out.toFixed(2)} of the way out it leans ${lean.toFixed(1)}°`);
  }
  const most = Math.max(...face.map((c) => angle(c.n, [0, 0, 1])));
  assert.ok(most > 5 && most < 12, `a low dome: ${most.toFixed(1)}° at most`);
});
test("the turn piece still passes the plate's slot, and stands just clear of its face", () => {
  const { group } = build({ style: 'tophandle', clasp: 'turnlock' }), { plate, cs } = plateParts(group);
  const size = (m) => { m.geometry.computeBoundingBox(); return m.geometry.boundingBox.getSize(new THREE.Vector3()); };
  const turn = fittings(group).find((m) => { const v = size(m); return Math.abs(v.x - 0.64) < 1e-6 && Math.abs(v.y - 1.85) < 1e-6; });
  assert.ok(turn, 'the bar that is turned across the slot');
  // the slot's wall, level by level: the narrowest it gets, along it and across it (its middle is 0.32 above the plate's)
  const levels = new Map();
  for (const c of cs) {
    if (Math.abs(c.p[0]) > 1.19 || Math.abs(c.p[1] - 0.32) > 0.75) continue;
    const k = c.p[2].toFixed(4), l = levels.get(k) || [0, 0];
    levels.set(k, [Math.max(l[0], Math.abs(c.p[0])), Math.max(l[1], Math.abs(c.p[1] - 0.32))]);
  }
  const long = Math.min(...[...levels.values()].map((l) => l[0])), across = Math.min(...[...levels.values()].map((l) => l[1]));
  assert.ok(long >= 1.85 / 2 - 1e-6 && long < 1.85 / 2 + 0.06, `half as long as the bar, and a little: ${long.toFixed(3)}`);
  assert.ok(across >= 0.64 / 2 + 0.02 && across < 0.64 / 2 + 0.08, `half as wide as the bar, and a little: ${across.toFixed(3)}`);
  const lowest = new THREE.Box3().setFromObject(turn).min.z, face = new THREE.Box3().setFromObject(plate).max.z;
  assert.ok(lowest - face > 0.03 && lowest - face < 0.08, `the bar stands ${(lowest - face).toFixed(3)} off the face`);
});
test('rings are round: no flats show round a ring or round its wire', () => {
  const rings = (design) => fittings(build(design).group).filter((m) => !m.isInstancedMesh && (m.geometry.type === 'TorusGeometry' || m.geometry.type === 'TubeGeometry'));
  const handles = rings({ style: 'tophandle' }), ds = rings({ style: 'crossbody' }), charm = rings({ style: 'tote', charm: 'tag' });
  assert.equal(handles.length, 2, 'a ring at each end of the handle');
  assert.equal(ds.length, 2, 'a D-ring each side');
  assert.equal(charm.length, 2, "the charm's ring and its tag's");
  for (const m of [...handles, ...charm]) {
    assert.ok(m.geometry.parameters.tubularSegments >= 40, 'round the ring: ' + m.geometry.parameters.tubularSegments);
    assert.ok(m.geometry.parameters.radialSegments >= 12, 'round the wire: ' + m.geometry.parameters.radialSegments);
  }
  for (const m of ds) {
    assert.ok(m.geometry.parameters.radialSegments >= 12, 'round the wire: ' + m.geometry.parameters.radialSegments);
    // the D's curve is half a turn, and a little over half of the ring's length: given, and drawn, in steps of 8° at most
    assert.ok(m.geometry.parameters.path.curves.length >= 24, 'round the D: given in ' + m.geometry.parameters.path.curves.length + ' steps');
    assert.ok(m.geometry.parameters.tubularSegments >= 40, 'and drawn in ' + m.geometry.parameters.tubularSegments);
  }
});

// ---------- stitches ----------
// A stitch pulls the leather in under it. Laid on the surface with nothing under them, the stitches read as beads
// strung along the seam. Each now sits in a soft seat of shade, and the seats of a row join into the line the thread
// has drawn into the leather.
function instances(im) {
  const out = [], m = new THREE.Matrix4();
  for (let i = 0; i < im.count; i++) {
    im.getMatrixAt(i, m);
    const x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3();
    m.extractBasis(x, y, z);
    out.push({ at: new THREE.Vector3().setFromMatrixPosition(m), x, y, z });
  }
  return out;
}
const seatsOf = (group, row) => named(group, 'stitch seats').find((s) => s.parent === row.parent);
test('every row of stitches has its seats: one under each stitch, on the same piece of the bag', () => {
  for (const design of [{ style: 'tophandle' }, { style: 'twohandle' }, { style: 'tote' }, { style: 'bucket' }, { style: 'pouch' }, { style: 'crossbody' }]) {
    const { group } = build(design), rows = named(group, 'stitches'), seats = named(group, 'stitch seats');
    assert.ok(rows.length >= 1, design.style + ' is stitched');
    assert.equal(seats.length, rows.length, design.style);
    for (const row of rows) {
      assert.ok(row.isInstancedMesh && row.count > 20, 'a row is many stitches');
      const seat = seatsOf(group, row);
      assert.ok(seat, 'on the piece the stitches are on, so it moves with them');
      assert.equal(seat.count, row.count);
    }
  }
});
test('a seat lies flat on the leather under its stitch, slanted as the stitch is, wider than it and long enough to meet the next', () => {
  for (const design of [{ style: 'tophandle' }, { style: 'tote', pitch: 4 }]) {
    const { group, st } = build(design), pitch = st.pitch / 10, rows = named(group, 'stitches');
    assert.ok(rows.length >= 1, design.style + ' is stitched');
    for (const row of rows) {
      const a = instances(row), b = instances(seatsOf(group, row));
      a.forEach((stitch, i) => {
        const seat = b[i], n = stitch.z.clone().normalize(), off = seat.at.clone().sub(stitch.at);
        assert.ok(off.length() < 0.04, 'under its own stitch: ' + off.length());
        // the stitch's middle is 0.012 above the leather
        assert.ok(off.dot(n) < -0.003 && off.dot(n) > -0.011, 'between the leather and the middle of the stitch: ' + off.dot(n));
        assert.ok(seat.z.clone().normalize().dot(n) > 1 - 1e-6, 'flat on the leather, facing out');
        assert.ok(seat.y.clone().normalize().dot(stitch.y.clone().normalize()) > 1 - 1e-6, 'slanted as the stitch is');
        // a stitch is twice its scale across and along; a seat is a sheet one by one, scaled
        const wide = seat.x.length(), long = seat.y.length();
        assert.ok(wide >= 2 * (2 * stitch.x.length()) && wide <= 0.4, `twice as wide as the stitch at least: ${wide}`);
        assert.ok(long >= 1.1 * pitch && long <= 1.6 * pitch, `long enough to meet the next seat: ${long} at a pitch of ${pitch}`);
        assert.ok(long > 2 * stitch.y.length(), 'and longer than the stitch');
      });
    }
  }
});
test('the seats only darken the leather: they throw and take no shadow, and the view is framed without them', () => {
  const { group } = build({ style: 'tophandle' }), seats = named(group, 'stitch seats');
  assert.ok(seats.length >= 2, 'on the bag and on its lid');
  assert.equal(new Set(seats.map((s) => s.material)).size, 1, 'one material for all of them');
  for (const s of seats) {
    const m = s.material;
    assert.ok(m.isMeshBasicMaterial && m.color.getHex() === 0 && m.map, 'a picture of shade');
    assert.ok(m.transparent && !m.depthWrite && !m.toneMapped, 'laid over what is under it');
    assert.ok(m.opacity >= 0.15 && m.opacity <= 0.5, 'a soft shade, not a black line: ' + m.opacity);
    assert.ok(!s.castShadow && !s.receiveShadow);
    assert.ok(s.userData.nofit, 'left out of the measure the view is framed by');
    assert.ok(s.geometry.boundingSphere && s.geometry.boundingSphere.radius > 2, 'it is drawn wherever its stitches are: its bounds are the row\'s');
  }
});
test("on a face the lamp lights, a seat lies a little to the side away from the lamp, as the stitch's own shadow would", () => {
  const { group } = build({ style: 'tote' }), lamp = new THREE.Vector3(...dirOf(KEY.az, KEY.el));
  let lit = 0, unlit = 0;
  for (const row of named(group, 'stitches')) {
    const a = instances(row), b = instances(seatsOf(group, row));
    a.forEach((stitch, i) => {
      const n = stitch.z.clone().normalize(), off = b[i].at.clone().sub(stitch.at), flat = off.clone().addScaledVector(n, -off.dot(n));
      const towards = lamp.clone().addScaledVector(n, -lamp.dot(n));
      if (lamp.dot(n) > 0.2) {
        lit++;
        assert.ok(flat.length() > 0.008 && flat.length() < 0.035, 'a fraction of a millimetre: ' + flat.length());
        assert.ok(flat.clone().normalize().dot(towards.clone().normalize()) < -0.999, 'straight away from the lamp');
      } else if (lamp.dot(n) < 0) {
        unlit++;
        assert.ok(flat.length() < 1e-4, 'on a face the lamp does not reach, right under the stitch: ' + flat.length());
      }
    });
  }
  assert.ok(lit > 50 && unlit > 50, `the front and the back of a tote: ${lit} lit, ${unlit} not`);
});
