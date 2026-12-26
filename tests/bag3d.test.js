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
import { slump } from '../src/slouch.js';
import { EDGE, outlineOf } from '../src/burnish.js';
import { undo } from './support/as-cut.js';

// The bag as it stands: a soft one has settled (src/slouch.js).
function standing(design) {
  const st = sanitize(design), group = new THREE.Group(), bag = buildBag(st, group);
  group.updateMatrixWorld(true);
  return { st, g: geo(st), group, bag };
}
// The bag as it is cut and sewn: a soft one is taken back from where it settled, so what is said here of a bag's
// making holds whatever it is made of.
function build(design) {
  const b = standing(design);
  if (b.bag.slouch) {
    const back = undo(b.bag.slouch);
    slump(b.group, back);
    if (b.bag.strapTop) b.bag.strapTop.fromArray(back.at(...b.bag.strapTop.toArray()));
    b.group.updateMatrixWorld(true);
  }
  return b;
}
// points sorted into rows by height, from the lowest row up, each row in the order its points were given (a bag
// taken back from where it settled is as cut to within a hair, not to the last digit)
const byHeight = (pts, hair = 0.004) => {
  const floors = [];
  for (const y of pts.map((p) => p[1]).sort((a, b) => a - b)) if (!floors.length || y - floors.at(-1)[1] > hair) floors.push([y, y]); else floors.at(-1)[1] = y;
  const rows = floors.map(() => []);
  for (const p of pts) rows[floors.findIndex(([, top]) => p[1] <= top + 1e-9)].push(p);
  return rows;
};
const meshes = (group) => { const out = []; group.traverse((o) => { if (o.isMesh) out.push(o); }); return out; };
const named = (group, name) => meshes(group).filter((m) => m.name === name);
const points = (geom) => { const p = geom.attributes.position, out = []; for (let i = 0; i < p.count; i++) out.push([p.getX(i), p.getY(i), p.getZ(i)]); return out; };
// The grid of the panel on one face of the bag (side 1 the front, -1 the back): the widest piece of the bag itself
// (not a skin of shade laid on it) that lies wholly on that face, as rows of [x, y, z] from the bottom up, each row
// from left to right, z measured out of the bag.
function facePiece(group, side, g) {
  let best = null;
  for (const m of meshes(group)) {
    if (m.isInstancedMesh || m.name || m.parent !== group) continue;
    const pts = points(m.geometry), zs = pts.map((p) => side * p[2]), xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    if (Math.min(...zs) < g.D / 2 - 1e-6 || Math.max(...zs) > g.D / 2 + 3) continue;
    const wide = Math.max(...xs) - Math.min(...xs), high = Math.max(...ys) - Math.min(...ys);
    if (high > 0.8 * g.H && (!best || wide > best.wide)) best = { wide, pts, mesh: m };
  }
  assert.ok(best, 'the bag has a panel on that face');
  return best;
}
function panel(group, side, g) {
  return byHeight(facePiece(group, side, g).pts.map(([x, y, z]) => [x, y, side * z])).map((r) => r.sort((a, b) => a[0] - b[0]));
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
  const wall = meshes(group).map((m) => points(m.geometry)).filter((pts) => { const ys = pts.map((p) => p[1]); return pts.length > 500 && Math.abs(Math.min(...ys)) < 1e-4 && Math.abs(Math.max(...ys) - g.H) < 1e-4; }).sort((a, b) => b.length - a.length)[0];
  assert.ok(wall, 'the bucket has a wall');
  // (its points keep the order they were made in: round each ring from the back seam to the back seam)
  const rings = byHeight(wall).map((r) => r.map((p) => Math.hypot(p[0], p[2]))), spread = (r) => Math.max(...r) - Math.min(...r);
  assert.ok(rings.length >= 12, 'in enough rows to show a wave from base to rim: ' + rings.length);
  assert.ok(spread(rings[0]) < 1e-4 && Math.abs(rings[0][0] - g.W / 2) < 1e-4, 'round at the base');
  assert.ok(spread(rings.at(-1)) < 1e-4 && Math.abs(rings.at(-1)[0] - g.Wt / 2) < 1e-4, 'round at the rim');
  const mid = rings[Math.floor(rings.length / 2)];
  assert.ok(spread(mid) > 0.05 && spread(mid) < 0.6, 'half way up it wanders, slightly: ' + spread(mid));
  for (const r of rings) assert.ok(Math.abs(r[0] - r.at(-1)) < 1e-4, 'and it joins up at the back seam');
});

// ---------- the lid and the flap: one sheet of leather ----------
// A flap bag's back runs on over the top as the lid and down the front as the flap: one piece of leather. It is
// meshed finely enough to bend, and it bends: over a soft roll at the front, with a lid that settles between its
// edges; and when the bag opens, in a curve from the back to the flap's tip, not on two hinges like a pair of boards.
// The sheet: the piece that reaches from the top of the back, across the middle of the lid, to the flap's tip.
// rows(): its grid as it lies now, as rows of [x, y, z] from the back to the tip (by the leather's own centimetres,
// its uv), each from left to right; spine(): the point of each row nearest the middle of the bag.
function sheet(group, g) {
  const all = meshes(group);
  for (const m of all) {
    if (m.isInstancedMesh || m.name || !m.geometry.attributes.uv) continue;
    const pts = points(m.geometry);
    if (!pts.some((q) => q[2] < -g.D / 2 + 0.05 && Math.abs(q[1] - g.H) < 0.05) || !pts.some((q) => q[2] > g.D / 2 + 0.05 && q[1] < g.H - 0.8 * g.F)) continue;
    if (pts.filter((q) => Math.abs(q[0]) < 1 && Math.abs(q[2]) < 1 && q[1] > g.H - 1).length < 4) continue;
    const uv = m.geometry.attributes.uv, byRow = new Map();
    pts.forEach((q, i) => { const k = uv.getY(i).toFixed(4); if (!byRow.has(k)) byRow.set(k, []); byRow.get(k).push(i); });
    const ids = [...byRow.entries()].sort((x, y) => y[0] - x[0]).map(([, r]) => r.sort((x, y) => pts[x][0] - pts[y][0]));
    const rows = () => { const now = points(m.geometry); return ids.map((r) => r.map((i) => now[i])); };
    const spine = () => rows().map((r) => r.reduce((x, y) => (Math.abs(y[0]) < Math.abs(x[0]) ? y : x)));
    // how far a point is from the nearest point of the sheet's grid
    const near = (q) => { let best = Infinity; for (const o of points(m.geometry)) best = Math.min(best, Math.hypot(q.x - o[0], q.y - o[1], q.z - o[2])); return best; };
    return { mesh: m, geom: m.geometry, rows, spine, near };
  }
  return null;
}
const SHEETS = [{ style: 'tophandle' }, { style: 'crossbody' }, { style: 'twohandle' }];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test("the back runs on as the lid and the flap in one sheet of leather, from the top of the back to the flap's tip", () => {
  for (const design of SHEETS) {
    const { group, g, st } = build(design), s = sheet(group, g), t = st.thick / 10;
    assert.ok(s, design.style + ': one sheet reaches from the back to the tip of the flap');
    const rows = s.rows(), first = rows[0], last = rows.at(-1);
    for (const q of first) assert.ok(Math.abs(q[1] - g.H) < 1e-6 && Math.abs(q[2] + g.D / 2) < 1e-6, 'it starts along the top of the back: ' + q);
    assert.ok(Math.abs(first[0][0] + g.Wt / 2) < 1e-6 && Math.abs(first.at(-1)[0] - g.Wt / 2) < 1e-6, "as wide as the bag's top");
    // the tip is where the pattern puts it: a flap's length below the fold, which is three quarters of a thickness over the bag
    const tip = Math.min(...last.map((q) => q[1]));
    assert.ok(Math.abs(tip - (g.H + 0.75 * t - 1.5 * t - g.F)) < 1e-6, 'as long as the flap is drawn: ' + tip);
    assert.ok(rows.some((r) => r.every((q) => q[1] > g.H - 0.6 && Math.abs(q[2]) < 0.5)), 'and on the way it lies over the top of the bag');
  }
});

test('the sheet is meshed finely enough to bend: no cell is longer than 5 mm the way it bends, nor 8 mm across', () => {
  for (const design of [...SHEETS, { style: 'crossbody', F: 30, D: 25 }, { style: 'tophandle', quilt: 4 }]) {
    const { group, g } = build(design), rows = sheet(group, g).rows();
    let along = 0, across = 0;
    rows.forEach((r, j) => {
      r.forEach((q, i) => { if (i) across = Math.max(across, dist(q, r[i - 1])); });
      if (j) along = Math.max(along, dist(rows[j - 1][rows[j - 1].length >> 1], r[r.length >> 1]));
    });
    assert.ok(along < 0.5, `${design.style}: a cell is ${along} long`);
    assert.ok(across < 0.8, `${design.style}: a cell is ${across} across`);
    assert.ok(rows.length * rows[0].length < 16000, 'and no finer than it need be: ' + rows.length * rows[0].length + ' points');
  }
});

test('the lid settles a little between its edges: level along them, lower in the middle, lower still in a softer leather', () => {
  const dip = (ltype) => {
    const { group, g, st } = build({ style: 'tophandle', ltype }), top = g.H + (0.75 * st.thick) / 10;
    // the rows on the lid, between its two folds
    const lid = sheet(group, g).rows().filter((r) => Math.abs(r[0][1] - top) < 0.02 && r[0][2] > -g.D / 2 + 0.3 && r[0][2] < g.D / 2 - 0.8);
    assert.ok(lid.length > 12, ltype + ': the lid has rows of its own: ' + lid.length);
    for (const r of lid) for (const q of [r[0], r.at(-1)]) assert.ok(Math.abs(q[1] - top) < 0.005, `${ltype}: level along its side edges (${q[1] - top})`);
    const mid = lid.map((r) => r[r.length >> 1]);
    assert.ok(Math.abs(mid[0][1] - top) < 0.03 && Math.abs(mid.at(-1)[1] - top) < 0.06, `${ltype}: and where it runs into its folds (${mid[0][1] - top}, ${mid.at(-1)[1] - top})`);
    return top - Math.min(...mid.map((q) => q[1]));
  };
  const firm = dip('box'), soft = dip('tumbled');
  assert.ok(firm > 0.05 && firm < 0.35, 'a firm lid settles a millimetre or two: ' + firm);
  assert.ok(soft > firm + 0.03 && soft < 0.6, 'a soft one more: ' + soft);
});

// The round the sheet turns over the front on, measured along its side edge (where nothing bows it): the points
// where it runs neither level nor plumb, the radius of the round through them, and how far off it they lie.
function rollOf(group, g) {
  const edge = sheet(group, g).rows().map((r) => r.at(-1)).filter((q) => q[2] > 0 && q[1] > g.H - 4);
  const turn = (i) => (Math.atan2(edge[i + 1][1] - edge[i][1], edge[i + 1][2] - edge[i][2]) * 180) / Math.PI; // 0 level, -90 plumb
  // from where it first leaves the level to where it first hangs plumb
  let i = 0;
  while (i < edge.length - 1 && turn(i) > -1) i++;
  const on = [edge[i]];
  for (; i < edge.length - 1 && turn(i) > -89; i++) on.push(edge[i + 1]);
  // the round through the first, the middle and the last of them
  const [[, y1, z1], [, y2, z2], [, y3, z3]] = [on[0], on[on.length >> 1], on.at(-1)];
  const d = 2 * (y1 * (z2 - z3) + y2 * (z3 - z1) + y3 * (z1 - z2));
  const cy = ((y1 * y1 + z1 * z1) * (z2 - z3) + (y2 * y2 + z2 * z2) * (z3 - z1) + (y3 * y3 + z3 * z3) * (z1 - z2)) / d;
  const cz = ((y1 * y1 + z1 * z1) * (y3 - y2) + (y2 * y2 + z2 * z2) * (y1 - y3) + (y3 * y3 + z3 * z3) * (y2 - y1)) / d;
  const r = Math.hypot(y1 - cy, z1 - cz);
  return { edge, on, r, off: Math.max(...on.map(([, y, z]) => Math.abs(Math.hypot(y - cy, z - cz) - r))), plumb: on.at(-1)[2] };
}

test('the fold over the front is a soft roll, not a crease: rounder in a softer leather', () => {
  const roll = (ltype) => {
    const { group, g, st } = build({ style: 'tophandle', ltype }), { on, r, off } = rollOf(group, g);
    assert.ok(on.length >= 6, ltype + ': the roll has rows of its own: ' + on.length);
    assert.ok(off < 0.005, ltype + ': it is one round all the way: ' + off);
    return (r / st.thick) * 10;
  };
  const firm = roll('box'), plain = roll('pebbled'), soft = roll('tumbled');
  // (as a crease it turned on one and a half thicknesses)
  assert.ok(plain > 3.5 && plain < 4.7, 'pebbled calf rolls over on some four thicknesses: ' + plain);
  assert.ok(firm > 2.4 && firm < plain - 0.5, 'a firm leather turns tighter: ' + firm);
  assert.ok(soft > plain + 0.8 && soft < 6.5, 'a soft one rounder: ' + soft);
});

test('the roll clears the edge it turns over: the top edge of the front, however thick', () => {
  // the top edge of the front, under the roll: a bead with its top level with the bag's, 0.9 of a thickness round
  // on leather and half the fabric's thickness round on crochet
  for (const [design, rim] of [[{ style: 'tophandle', ltype: 'box' }, 0.144], [{ style: 'tophandle' }, 0.144], [{ style: 'tophandle', ltype: 'tumbled' }, 0.144],
    [{ style: 'crossbody', ltype: 'rib', flapT: 'pebbled' }, 0.4], [{ style: 'crossbody', ltype: 'bobble', flapT: 'box' }, 0.35], [{ style: 'tophandle', thick: 3.2 }, 0.288], [{ style: 'tophandle', thick: 1 }, 0.09]]) {
    const { group, g } = build(design), { edge } = rollOf(group, g), near = Math.min(...edge.map(([, y, z]) => Math.hypot(y - (g.H - rim), z - g.D / 2)));
    assert.ok(near > rim + 0.015, `${JSON.stringify(design)}: clear of the front's top edge (${near} from the middle of a bead ${rim} round)`);
  }
});

test('a flap leaves its roll standing a little off the front and falls back to lie on it: further off in a softer leather', () => {
  const stand = (ltype) => {
    const { group, g, st } = build({ style: 'tophandle', ltype }), front = panel(group, 1, g), gap = (1.5 * st.thick) / 10, s = sheet(group, g), { plumb } = rollOf(group, g);
    // how far the flap's side edge stands off the plane it would hang in, lying a thickness and a half off the front
    const off = plumb - (g.D / 2 + gap);
    // down its middle it comes back to the front within a few centimetres
    let last = Infinity;
    for (const row of s.rows()) {
      const mid = row.filter((q) => Math.abs(q[0]) < 0.15 * g.Wt && q[2] > g.D / 2 && q[1] < g.H - 1);
      if (!mid.length) continue;
      const far = Math.max(...mid.map(([x, y, z]) => z - heightAt(front, x, y))), y = mid[0][1];
      if (y > g.H - 0.45 * g.F) assert.ok(far < last + 0.012, `${ltype}: it only comes nearer the front on its way down (${far} after ${last}, at ${y})`);
      else assert.ok(Math.abs(far - gap) < 0.07, `${ltype}: and lies on it below (${far} of ${gap}, at ${y})`);
      last = far;
    }
    return off;
  };
  const firm = stand('box'), plain = stand('pebbled'), soft = stand('tumbled');
  assert.ok(firm >= -1e-6 && firm < 0.06, 'a firm leather hangs all but flat from its fold: ' + firm);
  assert.ok(plain > firm + 0.05 && plain < 0.22, 'pebbled calf stands a millimetre or so off: ' + plain);
  assert.ok(soft > plain + 0.08 && soft < 0.42, 'a soft leather two or three: ' + soft);
});

test('a flap lies on the front: it follows the front as it wanders, a thickness and a half off it down its middle, its free corners a little further', () => {
  for (const style of ['tophandle', 'crossbody']) {
    const { group, g, st } = build({ style }), front = panel(group, 1, g), gap = (1.5 * st.thick) / 10, s = sheet(group, g);
    assert.ok(s, style + ' has a flap');
    const tip = Math.min(...s.rows().at(-1).map((q) => q[1]));
    let lo = Infinity, hi = -Infinity, far = -Infinity, corner = -Infinity;
    for (const [x, y, z] of points(s.geom)) {
      if (z < g.D / 2 || y > g.H - 1 || y < 0.5) continue; // the part that hangs before the front, below the fold
      const off = z - heightAt(front, x, y);
      far = Math.max(far, off);
      if (Math.abs(x) < 0.15 * g.Wt && y < g.H - 0.45 * g.F) { lo = Math.min(lo, off); hi = Math.max(hi, off); } // (below where it leaves the roll)
      if (Math.abs(x) > 0.42 * g.Wt && y < tip + 0.4 * g.F) corner = Math.max(corner, off);
    }
    // were the flap not to follow the front, the two would close up or part by as much as the front wanders
    assert.ok(lo > gap - 0.07, `${style}: never nearer the front than it lies (${lo}, of ${gap})`);
    assert.ok(hi < gap + 0.07, `${style}: and down its middle never further off it (${hi}, of ${gap})`);
    assert.ok(hi - lo > 0.01, `${style}: with a slight wander of its own (${hi - lo})`);
    // nothing holds its free corners to the front: they stand off a millimetre or two more
    assert.ok(corner > gap + 0.04, `${style}: its free corners stand a little off the front (${corner}, of ${gap})`);
    assert.ok(far < gap + 0.6, `${style}: but nowhere does it stick out (${far})`);
  }
});

// the most the sheet turns from one row to the next down its middle, in degrees
function sharpest(sp) {
  let most = 0;
  for (let i = 1; i < sp.length - 1; i++) {
    const a = Math.atan2(sp[i][1] - sp[i - 1][1], sp[i][2] - sp[i - 1][2]), b = Math.atan2(sp[i + 1][1] - sp[i][1], sp[i + 1][2] - sp[i][2]);
    let d = Math.abs(b - a);
    if (d > Math.PI) d = 2 * Math.PI - d;
    most = Math.max(most, (d * 180) / Math.PI);
  }
  return most;
}
const lengthOf = (sp) => sp.reduce((sum, q, i) => (i ? sum + dist(q, sp[i - 1]) : 0), 0);
test('opened, the sheet bends in a curve from the back to the tip: there is no line across it that it turns on', () => {
  for (const design of [...SHEETS, { style: 'crossbody', ltype: 'tumbled' }, { style: 'tophandle', ltype: 'box', clasp: 'turnlock' }]) {
    const { group, g, bag } = build(design), s = sheet(group, g), flat = lengthOf(s.spine());
    assert.ok(sharpest(s.spine()) > 12, 'shut, it turns sharply over the back');
    for (const v of [0.75, 1]) {
      bag.pose(v);
      const sp = s.spine(), turn = sharpest(sp.slice(v < 1 ? sp.findIndex((q) => q[1] > g.H + 0.5) : 0));
      // (hinged, it turned 112 degrees at one row and 69 at another)
      assert.ok(turn < 15, `${design.style}, open ${v}: it turns ${turn} degrees from one row to the next`);
      // (to a hair: the bows it has from lying on the bag go with it round the bend)
      assert.ok(Math.abs(lengthOf(sp) - flat) < 0.03 * flat, `${design.style}, open ${v}: and is as long as it was (${lengthOf(sp)} of ${flat})`);
    }
    // the lid stands up from the back and the flap rises on above it
    const top = Math.max(...s.spine().map((q) => q[1]));
    assert.ok(top > g.H + 0.7 * (g.D + g.F), `${design.style}: it stands open over the bag (${top - g.H} up)`);
    bag.pose(0);
  }
});

test("the sheet's inside takes no shadow, yet throws one: the soft shadow would darken the inside of its curve in ragged bands", () => {
  // (the shadow is a blurred one: inside a curve it takes the leather round a spot for something in front of it)
  for (const design of [{ style: 'tophandle' }, { style: 'crossbody', lining: 'canvas' }, { style: 'crossbody', flapT: 'bobble' }, { style: 'crossbody', ltype: 'rib' }]) {
    const { group, g } = build(design), s = sheet(group, g), skins = meshes(group).filter((m) => m.geometry === s.geom), name = JSON.stringify(design);
    assert.equal(skins.length, 2, name + ': two skins on one shape, the grain side and the inside');
    const out = skins.find((m) => m.material.side === THREE.FrontSide), inside = skins.find((m) => m.material.side === THREE.BackSide);
    assert.ok(out && inside, name + ': one seen from outside, one from inside');
    assert.ok(out.castShadow && out.receiveShadow, name + ': the grain side throws and takes shadow');
    assert.ok(inside.castShadow, name + ': the inside throws shadow too, so an open flap still shades the floor behind it');
    assert.equal(inside.receiveShadow, false, name + ': and takes none');
    // a material drawn both with and without shadow is set up again at every change from one to the other
    for (const m of meshes(group)) if (m.material === inside.material) assert.equal(m.receiveShadow, false, name + ": the inside's material is on nothing that takes shadow");
  }
});

test('the grain side of the sheet is drawn before the rest of the bag: what a shut flap and lid hide is then not lit only to be painted over', () => {
  // (pieces of one leather are drawn in the order they were made, the front panel first: a flap drawn after it costs
  // the lighting of the whole front, then its own. What is drawn first hides what is behind it before it is lit.)
  for (const design of [...SHEETS, { style: 'crossbody', flapT: 'vegtan' }, { style: 'tophandle', flapT: 'bobble' }, { style: 'crossbody', ltype: 'suede', lining: 'canvas' }]) {
    const { group, g } = build(design), s = sheet(group, g), name = JSON.stringify(design);
    // (what is see-through, the shades and the floor's shadow, is drawn after all that is not, in an order of its own)
    const out = meshes(group).find((m) => m.geometry === s.geom && m.material.side === THREE.FrontSide), rest = meshes(group).filter((m) => m !== out && !m.material.transparent);
    assert.ok(out && !out.material.transparent && rest.length > 10, name + ': the grain side of the sheet, and the rest of the bag that is not see-through');
    const before = Math.min(...rest.map((m) => m.renderOrder));
    assert.ok(out.renderOrder < before, `${name}: the sheet's place in the drawing (${out.renderOrder}) is before that of everything else (${before} at the earliest)`);
  }
});

test('on its way open the sheet never passes through the bag: nothing of it is inside, bar the lid settling into the mouth', () => {
  for (const design of [{ style: 'tophandle' }, { style: 'crossbody', ltype: 'tumbled' }, { style: 'twohandle', clasp: 'turnlock' }, { style: 'crossbody', F: 30, D: 3, ltype: 'single' }, { style: 'tophandle', F: 5, D: 25 }]) {
    const { group, g, bag } = build(design), s = sheet(group, g);
    for (const v of [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.85, 1]) {
      bag.pose(v);
      for (const [x, y, z] of points(s.geom)) {
        assert.ok(!(y < g.H - 0.5 && Math.abs(z) < g.D / 2 - 0.05 && Math.abs(x) < g.Wt / 2 - 0.05), `${JSON.stringify(design)}, open ${v}: inside the bag at ${[x, y, z].map((n) => n.toFixed(2))}`);
      }
    }
    bag.pose(0);
  }
});

test("half open, a soft leather's flap hangs lower than a firm one's", () => {
  const tip = (ltype) => {
    const { group, g, bag } = build({ style: 'crossbody', ltype }), s = sheet(group, g);
    bag.pose(0.65);
    return s.spine().at(-1)[1];
  };
  const firm = tip('box'), soft = tip('tumbled');
  assert.ok(soft < firm - 0.5, `tumbled leather's tip hangs at ${soft}, box calf's at ${firm}`);
});

test("opened, the flap's free corners hang a little lower than its middle", () => {
  const { group, g, bag } = build({ style: 'crossbody', FR: 0 }), s = sheet(group, g);
  bag.pose(0.65);
  const last = s.rows().at(-1), mid = last[last.length >> 1][1], side = Math.min(last[0][1], last.at(-1)[1]);
  assert.ok(side < mid - 0.15 && side > mid - 4, `its corners are at ${side}, its middle at ${mid}`);
  assert.ok(Math.abs(last[0][1] - last.at(-1)[1]) < 1e-6, 'both alike');
});

test('what is on the sheet goes with it as it bends: its cut edge, its stitches, the lock and the handles', () => {
  const { group, g, bag } = build({ style: 'tophandle', clasp: 'turnlock' }), s = sheet(group, g), on = s.mesh.parent;
  const row = named(group, 'stitches').find((r) => r.parent === on);
  assert.ok(row && row.count > 60, "the flap's stitches are on the sheet");
  // the cut edge: whatever else of leather is on the sheet's piece
  const edges = on.children.filter((o) => o.isMesh && !o.isInstancedMesh && !o.name && o.geometry !== s.geom);
  assert.ok(edges.length >= 1, 'so is its cut edge');
  const patches = named(group, 'contact shade');
  assert.equal(patches.length, 3);
  const check = (when) => {
    group.updateMatrixWorld(true);
    for (const st of instances(row)) assert.ok(s.near(st.at) < 0.5, `${when}: a stitch is ${s.near(st.at)} from the leather`);
    for (const m of edges) points(m.geometry).forEach((q, i) => { if (i % 9 === 0) assert.ok(s.near(new THREE.Vector3(...q)) < 0.5, `${when}: the edge is ${s.near(new THREE.Vector3(...q))} from the leather`); });
    for (const m of patches) assert.ok(s.near(middle(m)) < 0.5, `${when}: a fitting is ${s.near(middle(m))} from the leather`);
  };
  check('shut');
  for (const v of [0.5, 1]) { bag.pose(v); check('open ' + v); }
  bag.pose(0);
});

test('a fitting does not bend with the leather: the lock plate and the handles ride on it whole', () => {
  const { group, g, bag } = build({ style: 'tophandle', clasp: 'turnlock' });
  const rigid = meshes(group).filter((m) => m.material.metalness === 1 && !m.material.bumpMap);
  const shut = rigid.map((m) => Array.from(m.geometry.attributes.position.array));
  bag.pose(1);
  rigid.forEach((m, i) => assert.deepEqual(Array.from(m.geometry.attributes.position.array), shut[i], 'its shape is as it was'));
  bag.pose(0);
});

// everything about where the bag's pieces are: each shape's points, each row's stitches, each fitting's place
const state = (group) => {
  group.updateMatrixWorld(true);
  return meshes(group).map((m) => [Array.from(m.geometry.attributes.position.array), m.isInstancedMesh ? Array.from(m.instanceMatrix.array) : null, Array.from(m.matrixWorld.elements), m.geometry.boundingBox ? [m.geometry.boundingBox.min.toArray(), m.geometry.boundingBox.max.toArray()] : null]);
};
test('shut again, everything lies exactly as it lay', () => {
  for (const design of [{ style: 'tophandle', clasp: 'turnlock', charm: 'tag', logo: 'serif' }, { style: 'crossbody', clasp: 'snap', flapT: 'bobble', logo: 'badge', finish: 'plate' }, { style: 'twohandle', quilt: 4 }]) {
    const { group, bag } = build(design), before = state(group);
    bag.pose(1);
    const open = state(group);
    assert.notDeepEqual(open, before, 'open, it has moved');
    bag.pose(0.4);
    bag.pose(0);
    assert.deepEqual(state(group), before, design.style);
  }
});

test("the bounds of everything on the sheet follow it, so the view is framed on the open bag and none of it is cut from the picture", () => {
  const { group, g, bag } = build({ style: 'tophandle', clasp: 'turnlock' }), s = sheet(group, g), on = s.mesh.parent;
  bag.pose(1);
  group.updateMatrixWorld(true);
  for (const m of on.children.filter((o) => o.isMesh)) {
    const box = m.geometry.boundingBox.clone().expandByScalar(1e-4);
    const pts = m.isInstancedMesh ? instances(m).map((i) => i.at) : points(m.geometry).map((q) => new THREE.Vector3(...q));
    for (const q of pts) assert.ok(box.containsPoint(q), (m.name || 'a piece') + ' is inside its bounds');
    assert.ok(m.geometry.boundingSphere.radius > 0);
  }
  assert.ok(s.geom.boundingBox.max.y > g.H + 0.7 * (g.D + g.F), 'the sheet is measured where it stands');
});

test('a charm on the flap goes up with it and keeps hanging straight down', () => {
  const { group, g, bag } = build({ style: 'crossbody', charm: 'disc' });
  const ring = meshes(group).find((m) => m.geometry.type === 'TorusGeometry' && m.geometry.parameters.radius === 0.7), charm = ring.parent;
  const at = () => { group.updateMatrixWorld(true); return new THREE.Vector3().setFromMatrixPosition(charm.matrixWorld); };
  const shut = at();
  bag.pose(1);
  const up = at(), q = charm.getWorldQuaternion(new THREE.Quaternion());
  assert.ok(up.y > shut.y + 5, 'it has gone up with the flap: ' + (up.y - shut.y));
  assert.ok(Math.abs(q.w) > 1 - 1e-9, 'and hangs straight');
  bag.pose(0);
  assert.ok(at().distanceTo(shut) < 1e-9, 'and comes back');
});

test('bobbles on a bobble-stitch flap stand on the level lid and on the hanging flap, not on its folds, and go with it', () => {
  const { group, g, bag } = build({ style: 'crossbody', flapT: 'bobble' }), s = sheet(group, g);
  assert.ok(s, 'a crochet flap is one sheet too');
  const sets = s.mesh.parent.children.filter((o) => o.isInstancedMesh && o.castShadow && o.count > 3);
  assert.ok(sets.length >= 1, 'its bobbles are on the sheet');
  let lid = 0, flap = 0;
  for (const set of sets) for (const b of instances(set)) {
    const n = b.z.clone().normalize();
    assert.ok(Math.max(n.y, n.z) > 0.97, 'it stands on the lid or on the flap, not on a fold: ' + n.toArray());
    if (n.y > n.z) lid++; else flap++;
    assert.ok(s.near(b.at) < 0.6, 'on the fabric');
  }
  assert.ok(lid >= 2 && flap >= 6, `${lid} on the lid, ${flap} on the flap`);
  bag.pose(1);
  for (const set of sets) for (const b of instances(set)) assert.ok(s.near(b.at) < 0.6, 'still on the fabric when the bag is open: ' + s.near(b.at));
  bag.pose(0);
});

const colours = (m) => Array.from(m.geometry.attributes.color.array);
/* ---------- a soft bag settles as it stands ---------- */
const SOFT_TOTE = { style: 'tote', ltype: 'tumbled', lcol: '#7a4a2a' };
// every piece of a bag, in the order it was built, with where each of its points is in the bag's own coordinates
const pieces = (group) => {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), out = [];
  group.traverse((o) => {
    if (!o.isMesh) return;
    const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), v = new THREE.Vector3(), i4 = new THREE.Matrix4(), pts = [];
    if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, i4); pts.push(v.setFromMatrixPosition(i4).applyMatrix4(m).toArray()); }
    else { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) pts.push(v.fromBufferAttribute(p, i).applyMatrix4(m).toArray()); }
    out.push({ o, pts, at: v.setFromMatrixPosition(m).toArray(), own: Array.from(o.isInstancedMesh ? [] : o.geometry.attributes.position.array) });
  });
  return out;
};
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test('a bag of soft leather with an open top settles as it stands; a firm one, a flap bag and a pouch stand as they are cut', () => {
  for (const design of [SOFT_TOTE, { style: 'tote' }, { style: 'box', ltype: 'suede' }, { style: 'bucket', ltype: 'suede' }, { style: 'tote', ltype: 'rib' }, { style: 'tote', ltype: 'box', sidesT: 'tumbled' }]) {
    const { bag } = standing(design);
    assert.ok(bag.slouch && typeof bag.slouch.at === 'function', JSON.stringify(design) + ' settles');
  }
  for (const design of [{ style: 'tote', ltype: 'box' }, { style: 'bucket', ltype: 'vegtan' }, { style: 'box', ltype: 'croc' }, { style: 'crossbody', ltype: 'tumbled' }, { style: 'tophandle', ltype: 'suede' }, { style: 'twohandle', ltype: 'tumbled' }, { style: 'pouch', ltype: 'tumbled' }]) {
    assert.equal(standing(design).bag.slouch, null, JSON.stringify(design) + ' stands as cut');
  }
  // a thin leather's bag settles further than a thick one's
  const thin = standing({ ...SOFT_TOTE, thick: 1 }).bag.slouch, thick = standing({ ...SOFT_TOTE, thick: 3.2 }).bag.slouch;
  assert.ok(-(thin.at(0, 32, 6)[1] - 32) > 1.5 * -(thick.at(0, 32, 6)[1] - 32), 'thin dips further than thick');
});

test("a soft tote's top edge dips between its corners and its mouth parts; a firm leather's is straight", () => {
  const edge = (design) => {
    const { group, g } = standing(design), rows = [];
    // the rim: the painted edge round the mouth, which runs at the height of the bag all round as it is cut
    for (const m of meshes(group)) { const pts = points(m.geometry), ys = pts.map((p) => p[1]); if (!m.name && m.parent === group && Math.min(...ys) > g.H - 2.5 && Math.max(...ys) < g.H + 0.5 && Math.max(...pts.map((p) => p[0])) - Math.min(...pts.map((p) => p[0])) > 0.9 * g.Wt) rows.push(pts); }
    assert.ok(rows.length >= 1, 'the bag has a rim');
    const rim = rows.sort((a, b) => b.length - a.length)[0], front = rim.filter((p) => p[2] > 0);
    const near = (x) => front.filter((p) => Math.abs(p[0] - x) < 0.6), top = (ps) => Math.max(...ps.map((p) => p[1])), out = (ps) => Math.max(...ps.map((p) => p[2]));
    return { dip: top(near(g.Wt / 2 - 0.8)) - top(near(0)), part: out(near(0)) - out(near(g.Wt / 2 - 0.8)), g };
  };
  const soft = edge(SOFT_TOTE), firm = edge({ style: 'tote', ltype: 'box' }), mid = edge({ style: 'tote' });
  assert.ok(soft.dip > 0.5 && soft.dip < 1.6, 'tumbled: the middle of the front edge is lower than its ends by ' + soft.dip);
  assert.ok(soft.part > 0.4 && soft.part < 2.2, 'and stands further out by ' + soft.part);
  assert.ok(Math.abs(firm.dip) < 0.02 && Math.abs(firm.part) < 0.05, `box calf: straight (${firm.dip}, ${firm.part})`);
  assert.ok(mid.dip > 0.1 && mid.dip < 0.6 * soft.dip, 'pebbled: a little, well short of tumbled: ' + mid.dip);
});

test('everything on the bag settles with it, once: each point of leather, each stitch and each fitting is where the move takes the spot it was built on', () => {
  for (const design of [SOFT_TOTE, { style: 'tote', ltype: 'bobble', lining: 'none' }, { style: 'box', ltype: 'suede', chain: 'chain', pocket: 'zip' }, { style: 'bucket', ltype: 'suede', pocket: 'slip' }, { style: 'tote', ltype: 'tumbled', TR: 6, quilt: 4 }]) {
    const cut = pieces(build(design).group), now = standing(design), stood = pieces(now.group), at = now.bag.slouch.at, name = JSON.stringify(design);
    assert.equal(cut.length, stood.length, name + ': the same pieces');
    let moved = 0, soft = 0, whole = 0, many = 0;
    stood.forEach((s, k) => {
      const c = cut[k];
      assert.equal(s.pts.length, c.pts.length, name + ': piece ' + k);
      if (s.o.isInstancedMesh) {
        many++;
        s.pts.forEach((p, i) => { const d = far(p, at(...c.pts[i])); assert.ok(d < 2e-4, `${name}: ${s.o.name || 'piece ' + k}, one of many, is ${d} from where its spot went`); if (far(p, c.pts[i]) > 0.05) moved++; });
      } else if (s.own.some((v, i) => Math.abs(v - c.own[i]) > 1e-6)) {
        // leather: every point of it
        soft++;
        s.pts.forEach((p, i) => { const d = far(p, at(...c.pts[i])); assert.ok(d < 2e-4, `${name}: ${s.o.name || 'piece ' + k} at ${c.pts[i].map((v) => v.toFixed(2))} is ${d} from where the move takes it`); if (far(p, c.pts[i]) > 0.05) moved++; });
      } else {
        // carried whole, or not moved at all: it stands where its spot went, and no point of it is far from where
        // the move would have taken that point (it is small, and the move changes slowly)
        whole++;
        const d = far(s.at, at(...c.at));
        assert.ok(d < 2e-4, `${name}: ${s.o.name || 'piece ' + k} stands ${d} from where its spot went`);
        s.pts.forEach((p, i) => assert.ok(far(p, at(...c.pts[i])) < 0.12, `${name}: ${s.o.name || 'piece ' + k} is carried with the leather under it`));
      }
    });
    assert.ok(soft > 10 && many >= 1 && whole >= 1, `${name}: leather (${soft}), pieces drawn many times (${many}) and whole ones (${whole})`);
    assert.ok(moved > 500, name + ': and it has settled: ' + moved + ' points moved');
  }
});

test('a bag that settles is meshed finely enough across to follow its edge, however wide it is; one that stands as cut is not made finer', () => {
  const wide = { style: 'tote', W: 60, H: 40, D: 20, lcol: '#7a4a2a' };
  const cells = (b, side) => { const top = panel(b.group, side, b.g).at(-1); return { n: top.length - 1, widest: Math.max(...top.slice(1).map((p, i) => p[0] - top[i][0])) }; };
  const soft = build({ ...wide, ltype: 'tumbled' }), firm = build({ ...wide, ltype: 'box' });
  for (const side of [1, -1]) {
    const c = cells(soft, side);
    assert.ok(c.widest < 1.05, `a soft bag 60 cm wide: no cell of its ${side > 0 ? 'front' : 'back'} is wider than a centimetre (${c.widest.toFixed(2)}, in ${c.n})`);
    assert.equal(cells(firm, side).n, 36, 'a firm one keeps the grid it had');
  }
  // and a bag of the usual width keeps its grid too: its cells are a centimetre already
  assert.equal(cells(build(SOFT_TOTE), 1).n, 36);
});

test("a tote's handles still fall outwards about where they are held: as they turn, their ends stay on the ends sewn to the bag", () => {
  const mid = (pts) => pts.reduce((m, p) => [m[0] + p[0] / pts.length, m[1] + p[1] / pts.length, m[2] + p[2] / pts.length], [0, 0, 0]);
  // The arches turn on hinges; the ends they join lie on the panels. Read off the bag as cut, shut: for each sewn
  // end, the points of its top, and the points of the arch's end that stands on it.
  const meeting = (b) => {
    b.bag.pose(0);
    const ps = pieces(b.group), hung = [], pairs = [];
    ps.forEach((piece, k) => {
      if (piece.o.isInstancedMesh || piece.o.name) return;
      for (let o = piece.o.parent; o && o !== b.group; o = o.parent) if (o.userData.hinge) { hung.push(k); return; }
    });
    ps.forEach((piece, k) => {
      if (piece.o.isInstancedMesh || piece.o.name || piece.o.parent !== b.group) return;
      const ys = piece.pts.map((p) => p[1]), xs = piece.pts.map((p) => p[0]), top = Math.max(...ys);
      if (!(top > b.g.H - 0.2 && top < b.g.H + 0.2 && Math.min(...ys) > b.g.H - 6 && Math.min(...ys) < b.g.H - 2 && Math.max(...xs) - Math.min(...xs) < 4)) return;
      const end = piece.pts.map((t, i) => (t[1] > top - 0.08 ? i : -1)).filter((i) => i >= 0), at = mid(end.map((i) => piece.pts[i]));
      // the arch on the same side of the bag, and the points of it that stand on this end
      const arch = hung.find((h) => ps[h].pts[0][2] * at[2] > 0), foot = ps[arch].pts.map((t, i) => (t[1] < top + 0.04 && Math.abs(t[0] - at[0]) < 2 ? i : -1)).filter((i) => i >= 0);
      assert.ok(end.length >= 4 && foot.length >= 4, `the top of a sewn end (${end.length} points) and the end of the arch on it (${foot.length})`);
      pairs.push({ k, end, arch, foot });
    });
    assert.ok(hung.length === 2 && pairs.length === 4, `two arches (${hung.length}) and four sewn ends (${pairs.length})`);
    return pairs;
  };
  // how far the middle of an arch's end is from the middle of the top of its sewn end, at the worst
  const gap = (b, v, pairs) => {
    b.bag.pose(v);
    const ps = pieces(b.group);
    return Math.max(...pairs.map(({ k, end, arch, foot }) => far(mid(end.map((i) => ps[k].pts[i])), mid(foot.map((i) => ps[arch].pts[i])))));
  };
  for (const design of [SOFT_TOTE, { style: 'box', ltype: 'suede' }]) {
    const cut = build(design), now = standing(design), where = meeting(cut), rest = gap(cut, 0, where);
    assert.ok(rest < 0.4, 'as cut, an arch stands on its sewn ends: ' + rest);
    for (const v of [0, 0.4, 1]) {
      const was = gap(cut, v, where), is = gap(now, v, where);
      assert.ok(was < rest + 0.05, `as cut at ${v}: ${was}`);
      assert.ok(Math.abs(is - was) < (v ? 0.06 : 0.01), `${JSON.stringify(design)} at ${v}: a handle's end is ${is} from its sewn end (as cut: ${was})`);
    }
  }
});

test('the top of the handle, where its dot stands, settles with the handle', () => {
  // the same tote in a firm leather stands as cut: its handle's top is where the soft one's was built
  const firm = standing({ ...SOFT_TOTE, ltype: 'box' }), now = standing(SOFT_TOTE), built = firm.bag.strapTop.toArray(), want = now.bag.slouch.at(...built);
  assert.equal(firm.bag.slouch, null);
  assert.ok(far(want, built) > 0.2, 'the top of the handle has moved in settling, by ' + far(want, built));
  assert.ok(far(now.bag.strapTop.toArray(), want) < 1e-6, 'and the strap dot is on the settled handle');
  // and the handle is there: the dot is on the middle line of the strap, half the strap's width from its edges
  const arch = pieces(now.group).filter((piece) => { for (let o = piece.o.parent; o && o !== now.group; o = o.parent) if (o.userData.hinge) return true; return false; }).flatMap((piece) => piece.pts);
  const near = Math.min(...arch.map((p) => far(p, now.bag.strapTop.toArray())));
  assert.ok(near > 0.5 && near < 1.6, 'the dot stands on the handle: ' + near + ' from its nearest edge');
});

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
  const loops = patches.filter((m) => middle(m).y > g.H - 1), lock = patches.filter((m) => middle(m).y < g.H - 1);
  assert.equal(loops.length, 2);
  assert.equal(lock.length, 1);
  for (const m of patches) {
    assert.ok(m.userData.nofit && !m.castShadow && !m.receiveShadow);
    assert.ok(m.material.transparent && !m.material.depthWrite, 'it only darkens what is under it');
  }
  // the loops' patches: on top of the lid, one either side of the middle; the lock's: on the flap, at its middle
  const xs = loops.map((m) => middle(m).x).sort((a, b) => a - b);
  assert.ok(xs[0] < -1 && Math.abs(xs[0] + xs[1]) < 1e-6, 'a patch under each loop: ' + xs);
  // (the lid has settled a little under them: the leather under each is the sheet's nearest point in plan)
  const lid = points(sheet(group, g).geom).filter((q) => q[1] > g.H - 1 && Math.abs(q[2]) < g.D / 2 - 0.5);
  for (const m of loops) {
    const c = middle(m), under = lid.reduce((a, b) => (Math.hypot(b[0] - c.x, b[2] - c.z) < Math.hypot(a[0] - c.x, a[2] - c.z) ? b : a));
    assert.ok(c.y - under[1] > -0.01 && c.y - under[1] < 0.1, 'just over the lid: ' + (c.y - under[1]));
  }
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

/* ---------- burnished edges ---------- */
// Vegetable-tanned leather burnishes: a maker rubs its cut edges dark and smooth, and the leather beside an edge
// darkens with it (src/burnish.js). Each point of a piece has a wear, which its material darkens the dye by: most at
// a cut edge, none a little over a centimetre in. Where the leather is not cut (a back running on into its lid, a
// seam sewn inside the bag) it is as dyed.
const VEG = { ltype: 'vegtan', lcol: '#d8b98f' };
const wearOf = (m) => Array.from(m.geometry.attributes.wear.array);
// the pieces of a bag that are burnished anywhere, grain side out
const burnished = (group) => meshes(group).filter((m) => !m.isInstancedMesh && m.material.side === THREE.FrontSide && m.geometry.attributes.wear && wearOf(m).some((w) => w > 0));
// how far each point of a piece is from its outline (from the nearest of the outline's edges)
function fromOutline(geom) {
  const pts = points(geom).map((q) => new THREE.Vector3(...q)), { rim, edges } = outlineOf(geom.index.array, pts.length), line = new THREE.Line3(), on = new THREE.Vector3();
  return pts.map((q) => { let best = Infinity; for (let e = 0; e < edges.length; e += 2) { line.set(pts[rim[edges[e]]], pts[rim[edges[e + 1]]]).closestPointToPoint(q, true, on); best = Math.min(best, on.distanceTo(q)); } return best; });
}
const reach = (d) => EDGE.panel * Math.max(0, 1 - d / EDGE.width);
const about = (a, b, eps = 0.01) => Math.abs(a - b) < eps;

test('a bag of vegetable-tanned leather darkens towards its cut edges: a panel is burnished all round, most at its edge and not at all a little over a centimetre in', () => {
  const { group, g } = build({ style: 'tote', ...VEG });
  for (const side of [1, -1]) {
    const m = facePiece(group, side, g).mesh, wear = wearOf(m), from = fromOutline(m.geometry);
    assert.equal(wear.length, m.geometry.attributes.position.count);
    wear.forEach((w, i) => assert.ok(about(w, reach(from[i])), `${side > 0 ? 'front' : 'back'}, ${from[i].toFixed(2)} cm from its edge: ${w}`));
    assert.ok(wear.filter((w) => w === 0).length > 0.6 * wear.length, 'most of the panel is as dyed');
    assert.ok(about(Math.max(...wear), EDGE.panel, 1e-6), 'and its edge is burnished');
  }
});

test('no other leather burnishes: one that shows its hide, its markings or its nap is as dyed all over, and the pieces of the rest carry no wear at all', () => {
  for (const ltype of ['tumbled', 'python', 'suede']) {
    const { group, g } = build({ style: 'tote', ltype }), m = facePiece(group, 1, g).mesh;
    assert.equal(burnished(group).length, 0, ltype);
    assert.equal(m.geometry.attributes.wear.count, m.geometry.attributes.position.count, ltype + ': its material reads a wear, and is given none');
  }
  for (const ltype of ['pebbled', 'box', 'croc', 'rib']) {
    const { group, g } = build({ style: 'tote', ltype });
    assert.equal(burnished(group).length, 0, ltype);
    for (const side of [1, -1]) assert.equal(facePiece(group, side, g).mesh.geometry.attributes.wear, undefined, ltype + ': its material reads none, so its panels are given none');
  }
});

test('every piece drawn in a leather that reads wear has one for each of its points, whatever the style and however the leathers are mixed', () => {
  for (const style of ['tote', 'box', 'bucket', 'crossbody', 'tophandle', 'twohandle', 'pouch']) {
    for (const design of [VEG, { ltype: 'tumbled' }, { ...VEG, TR: 8, seamType: 'welted' }, { ltype: 'pebbled', sidesT: 'vegtan', flapT: 'suede', strapT: 'vegtan' }, { ...VEG, strapT: 'rib', lining: 'suede', quilt: 'diamond' }]) {
      const { group } = standing({ style, ...design });
      let read = 0;
      for (const m of meshes(group)) {
        if (!m.material.userData.wears) continue;
        read++;
        const w = m.geometry.attributes.wear, what = `${style} ${JSON.stringify(design)}: a piece of ${m.geometry.type}`;
        assert.ok(w && w.itemSize === 1 && w.count === m.geometry.attributes.position.count, what + ' has a wear for each point');
        assert.ok(Array.from(w.array).every((x) => x >= 0 && x <= 1), what + ': from none to the edge itself');
      }
      if (design.ltype !== 'pebbled') assert.ok(read > 0, style + ': something reads it');
    }
  }
});

test("where the back runs on into the lid the leather is not cut: a flap bag's back is as dyed along its top, and so is the sheet where it leaves the back", () => {
  for (const style of ['tophandle', 'crossbody']) {
    const { group, g } = build({ style, ...VEG }), back = facePiece(group, -1, g).mesh, pts = points(back.geometry), wear = wearOf(back), clear = EDGE.width + 0.3;
    const along = (pick) => pts.map((q, i) => (pick(q) ? wear[i] : null)).filter((w) => w !== null);
    const top = along((q) => q[1] > g.H - 1e-3 && Math.abs(q[0]) < g.Wt / 2 - clear);
    assert.ok(top.length > 10 && top.every((w) => w === 0), `${style}: the top of the back, clear of its corners, is as dyed`);
    const foot = along((q) => q[1] < 1e-3);
    assert.ok(foot.length > 10 && foot.every((w) => about(w, EDGE.panel, 1e-6)), `${style}: its base is a cut edge`);
    const corners = along((q) => q[1] > g.H - 1e-3 && Math.abs(q[0]) > g.Wt / 2 - 1e-3);
    assert.ok(corners.length === 2 && corners.every((w) => about(w, EDGE.panel, 1e-6)), `${style}: its sides are cut right up to the top`);
    // the sheet: its first row lies on the top of the back
    const sh = sheet(group, g), uv = sh.geom.attributes.uv, sp = points(sh.geom), sw = wearOf(sh.mesh), first = Math.max(...sp.map((q, i) => uv.getY(i))), tip = Math.min(...sp.map((q, i) => uv.getY(i)));
    const on = (pick) => sp.map((q, i) => (pick(q, uv.getY(i)) ? sw[i] : null)).filter((w) => w !== null);
    const start = on((q, v) => v > first - 1e-4 && Math.abs(q[0]) < g.Wt / 2 - clear);
    assert.ok(start.length > 10 && start.every((w) => w === 0), `${style}: where the sheet leaves the back it is as dyed`);
    const sides = on((q, v) => Math.abs(q[0]) > g.Wt / 2 - 1e-3 && v > tip + g.F);
    assert.ok(sides.length > 10 && sides.every((w) => about(w, EDGE.panel, 1e-6)), `${style}: the lid's two sides are cut edges`);
    const end = on((q, v) => v < tip + 1e-4);
    assert.ok(end.length > 4 && end.every((w) => about(w, EDGE.panel, 1e-6)), `${style}: so is the flap's tip`);
    // every point by how far it is from the sheet's cut edges (round the flap's corners too): all of its outline
    // but its first row
    const from = fromOutline(sh.geom);
    let dyed = 0;
    sp.forEach((q, i) => {
      if (uv.getY(i) > first - clear) return; // (beside the first row, the outline is nearer than the nearest cut edge)
      assert.ok(about(sw[i], reach(from[i])), `${style}: the sheet, ${from[i].toFixed(2)} cm from its edge: ${sw[i]}`);
      if (!sw[i]) dyed++;
    });
    assert.ok(dyed > 0.5 * sp.length, `${style}: and between its edges the sheet is as dyed`);
  }
});

// the gusset: the strip from the top of one side, under the base, to the top of the other
const gusset = (group, g) => burnished(group).find((m) => {
  if (m.parent !== group || m.name) return false;
  const pts = points(m.geometry), zs = pts.map((q) => q[2]);
  return Math.min(...zs) < -g.D / 2 + 1e-3 && Math.max(...zs) > g.D / 2 - 1e-3 && pts.some((q) => Math.abs(q[0]) < 1 && q[1] < 0.5) && pts.some((q) => q[1] > g.H - 0.1);
});
test('with welted or turned seams the cut edges are sewn inside the bag: only its top edge is burnished', () => {
  for (const seamType of ['welted', 'turned']) {
    const { group, g } = build({ style: 'tote', ...VEG, seamType });
    for (const side of [1, -1]) {
      const m = facePiece(group, side, g).mesh, pts = points(m.geometry), wear = wearOf(m);
      // (from the top edge, which runs between the two top corners)
      wear.forEach((w, i) => assert.ok(about(w, reach(Math.hypot(Math.max(0, Math.abs(pts[i][0]) - g.Wt / 2), g.H - pts[i][1]))), `${seamType}, ${side > 0 ? 'front' : 'back'} at ${pts[i].map((v) => v.toFixed(1))}: ${w}`));
    }
    const gus = gusset(group, g), gp = points(gus.geometry), gw = wearOf(gus);
    gw.forEach((w, i) => assert.ok(about(w, reach(g.H - gp[i][1])), `${seamType}, the gusset at ${gp[i].map((v) => v.toFixed(1))}: ${w}`));
  }
  // a flap bag's back then has no cut edge at all (its top runs on into the lid); its front has its top edge, under
  // the lid; and the lid and the flap, which are sewn to nothing, are cut all round as ever
  for (const seamType of ['welted', 'turned']) {
    const b = build({ style: 'crossbody', ...VEG, seamType }), back = facePiece(b.group, -1, b.g).mesh, front = facePiece(b.group, 1, b.g).mesh, fp = points(front.geometry);
    assert.ok(wearOf(back).every((w) => w === 0), `${seamType}: the back of a flap bag is as dyed all over`);
    wearOf(front).forEach((w, i) => assert.ok(about(w, reach(Math.hypot(Math.max(0, Math.abs(fp[i][0]) - b.g.Wt / 2), b.g.H - fp[i][1]))), `${seamType}: the front of a flap bag at ${fp[i].map((v) => v.toFixed(1))}: ${w}`));
    assert.ok(burnished(b.group).includes(sheet(b.group, b.g).mesh), `${seamType}: the lid and the flap are burnished`);
  }
  // sewn edge to edge, the gusset is burnished down both its long edges too
  const { group, g } = build({ style: 'tote', ...VEG }), gus = gusset(group, g), gp = points(gus.geometry), gw = wearOf(gus), from = fromOutline(gus.geometry);
  gw.forEach((w, i) => assert.ok(about(w, reach(from[i])), `the gusset, ${from[i].toFixed(2)} cm from its edge: ${w}`));
  assert.ok(gp.some((q, i) => q[1] < 1 && Math.abs(q[2]) > g.D / 2 - 1e-3 && about(gw[i], EDGE.panel, 1e-6)), 'under the base, along the seam');
});

// a flat strap is `rings` sections of 13 points, then the middle of each of its two ends
const flatStraps = (group) => burnished(group).filter((m) => wearOf(m).some((w) => w === EDGE.strap));
test("a flat strap is burnished round its two edges, with its faces as dyed; a handle's end sewn down on the bag is burnished across", () => {
  const { group } = build({ style: 'tote', ...VEG }), straps = flatStraps(group), tails = straps.filter((m) => m.parent === group), arches = straps.filter((m) => m.parent !== group);
  assert.equal(tails.length, 4, 'two ends of each of two handles lie on the bag');
  assert.equal(arches.length, 2, 'and each handle stands between them');
  for (const m of straps) {
    const wear = wearOf(m), ring = wear.slice(0, -2);
    assert.equal(ring.length % 13, 0);
    assert.equal(ring.filter((w) => w === EDGE.strap).length, (ring.length / 13) * 8, 'the round of each edge, all along');
  }
  for (const m of tails) {
    const pts = points(m.geometry), wear = wearOf(m), [a, b] = [pts.at(-2), pts.at(-1)], lowFirst = a[1] < b[1], low = lowFirst ? a : b;
    assert.equal(wear.at(lowFirst ? -2 : -1), EDGE.strap, 'the end sewn down is cut across');
    assert.equal(wear.at(lowFirst ? -1 : -2), 0, 'the end at the top edge runs on into the handle');
    const faces = wear.slice(0, -2).map((w, i) => [w, pts[i][1] - low[1]]).filter(([w]) => w < EDGE.strap);
    for (const [w, up] of faces) assert.ok(about(w, reach(up), 0.03), `a face ${up.toFixed(2)} cm up from the cut end: ${w}`);
    assert.ok(about(Math.max(...faces.map(([w]) => w)), EDGE.panel, 1e-6), 'at the cut, as a panel at its edge');
  }
  for (const m of arches) {
    const wear = wearOf(m);
    assert.ok(wear.every((w) => w === 0 || w === EDGE.strap), 'neither end of the arch is cut: its faces are as dyed all along');
    assert.equal(wear.at(-1) + wear.at(-2), 0);
  }
  // a shoulder strap runs from ring to ring; the two tabs that hold the rings are sewn down at their feet
  const cross = build({ style: 'crossbody', ...VEG }), long = flatStraps(cross.group).filter((m) => m.userData.strap), tabs = flatStraps(cross.group).filter((m) => !m.userData.strap);
  assert.equal(long.length, 1);
  assert.ok(wearOf(long[0]).every((w) => w === 0 || w === EDGE.strap), 'the long strap is not cut across at a ring');
  assert.equal(tabs.length, 2);
  for (const m of tabs) {
    const pts = points(m.geometry), wear = wearOf(m), lowFirst = pts.at(-2)[1] < pts.at(-1)[1];
    assert.equal(wear.at(lowFirst ? -2 : -1), EDGE.strap, "a tab's foot is cut across");
    assert.equal(wear.at(lowFirst ? -1 : -2), 0, 'its head turns over the ring');
  }
});

test('a rolled handle, its loops and a welt are not burnished: only cut edges are', () => {
  const { group } = build({ style: 'tophandle', ...VEG });
  const worn = burnished(group).map((m) => m.geometry.type);
  assert.ok(worn.length >= 3, 'the panels and the sheet are');
  assert.ok(!worn.some((t) => t === 'TubeGeometry' || t === 'SphereGeometry' || /Box/.test(t)), 'no tube, ball or loop: ' + worn.join());
  const pouch = build({ style: 'pouch', ...VEG });
  assert.equal(burnished(pouch.group).length, 0, 'a pouch is sewn and turned, and its top is a zip: it has no cut edge to burnish');
});

test("a bucket's wall is burnished at its rim, round its base and down its back seam; its base, which is turned under, is not", () => {
  const { group, g } = build({ style: 'bucket', ...VEG }), wall = burnished(group).find((m) => { const ys = points(m.geometry).map((q) => q[1]); return m.geometry.index && Math.max(...ys) > g.H - 1e-3 && Math.min(...ys) < 1e-3 && !wearOf(m).includes(EDGE.strap); });
  assert.ok(wall, 'the wall is burnished');
  const pts = points(wall.geometry), wear = wearOf(wall), from = fromOutline(wall.geometry);
  wear.forEach((w, i) => assert.ok(about(w, reach(from[i])), `the wall, ${from[i].toFixed(2)} cm from its edge: ${w}`));
  const pick = (f) => pts.map((q, i) => (f(q) ? wear[i] : null)).filter((w) => w !== null);
  assert.ok(pick((q) => q[1] > g.H - 1e-3).every((w) => about(w, EDGE.panel, 1e-6)), 'its rim');
  assert.ok(pick((q) => q[1] < 1e-3).every((w) => about(w, EDGE.panel, 1e-6)), 'round its base');
  assert.ok(pick((q) => Math.abs(q[0]) < 1e-3 && q[2] < 0).every((w) => about(w, EDGE.panel, 1e-6)), 'down its back seam');
  assert.ok(pick((q) => q[2] > 0 && q[1] > 3 && q[1] < g.H - 3).every((w) => w === 0), 'the front of the wall is as dyed');
  const base = meshes(group).find((m) => m.geometry.type === 'CircleGeometry' && m.material.side === THREE.FrontSide);
  assert.ok(wearOf(base).every((w) => w === 0), 'the base');
});

test('under a rounded lid the back creases where the curve springs: the leather is not cut there, on either side of the crease', () => {
  const { group, g } = build({ style: 'tophandle', TR: 9, ...VEG }), ys = g.back.spring, clear = EDGE.width + 0.3;
  const onBack = burnished(group).filter((m) => points(m.geometry).every((q) => q[2] < -g.D / 2 + 1e-6 && q[2] > -g.D / 2 - 3));
  const low = onBack.find((m) => m.parent === group), arch = onBack.find((m) => m.parent !== group);
  assert.ok(low && arch, 'the back below the crease, and its arch above, which goes up with the lid');
  for (const [m, name] of [[low, 'below'], [arch, 'above']]) {
    const pts = points(m.geometry), wear = wearOf(m), half = Math.max(...pts.filter((q) => Math.abs(q[1] - ys) < 1e-3).map((q) => q[0]));
    const crease = pts.map((q, i) => (Math.abs(q[1] - ys) < 1e-3 && Math.abs(q[0]) < half - clear ? wear[i] : null)).filter((w) => w !== null);
    assert.ok(crease.length > 8 && crease.every((w) => w === 0), `${name} the crease the leather is as dyed along it`);
    assert.ok(about(Math.max(...wear), EDGE.panel, 1e-6), `${name} it, its cut edges are burnished`);
  }
  // sewn edge to edge, the arch is burnished along the curve where it meets the strip over the top
  const crown = points(arch.geometry).map((q, i) => [q, wearOf(arch)[i]]).sort((a, b) => b[0][1] - a[0][1])[0];
  assert.ok(about(crown[1], EDGE.panel, 1e-6), 'the crown of the arch');
  // with the seams turned in, nothing of the arch is a cut edge, and the flap is cut only where it hangs free
  const turned = build({ style: 'tophandle', TR: 9, ...VEG, seamType: 'turned' });
  assert.ok(!burnished(turned.group).some((m) => m.parent !== turned.group && points(m.geometry).every((q) => q[2] < -g.D / 2 + 1e-6 && q[2] > -g.D / 2 - 3)), 'turned: the arch is as dyed');
});

test("over a rounded top the strip and the flap are sewn along the curve: sewn edge to edge those seams are burnished; turned in, only the strip's two ends and the flap's free edge are", () => {
  const lidPieces = (b) => {
    const on = burnished(b.group).filter((m) => m.parent !== b.group), zs = (m) => points(m.geometry).map((q) => q[2]);
    return { strip: on.find((m) => Math.min(...zs(m)) < -b.g.D / 2 + 1e-3 && Math.max(...zs(m)) > b.g.D / 2), flap: on.find((m) => Math.min(...zs(m)) > 0) };
  };
  const edge = build({ style: 'tophandle', TR: 9, ...VEG }), sewn = lidPieces(edge);
  assert.ok(sewn.strip && sewn.flap, 'both are burnished');
  for (const [name, m] of Object.entries(sewn)) {
    const wear = wearOf(m), from = fromOutline(m.geometry);
    wear.forEach((w, i) => assert.ok(about(w, reach(from[i])), `the ${name}, sewn edge to edge, ${from[i].toFixed(2)} cm from its outline: ${w}`));
  }
  for (const seamType of ['welted', 'turned']) {
    const b = build({ style: 'tophandle', TR: 9, ...VEG, seamType }), { strip, flap } = lidPieces(b), clear = EDGE.width + 0.3;
    assert.ok(strip && flap, seamType + ': both still have cut edges');
    // the strip: its two ends are its lowest points, one at each side of the bag
    const sp = points(strip.geometry), sw = wearOf(strip), foot = Math.min(...sp.map((q) => q[1]));
    sp.forEach((q, i) => {
      if (q[1] < foot + 1e-3) assert.ok(about(sw[i], EDGE.panel, 1e-6), `${seamType}: the strip's end is cut`);
      if (q[1] > foot + clear) assert.equal(sw[i], 0, `${seamType}: along its seams the strip is as dyed (${q.map((v) => v.toFixed(1))})`);
    });
    // the flap: sewn along the curve above where it springs, free below
    const fp = points(flap.geometry), fw = wearOf(flap), tip = Math.min(...fp.map((q) => q[1])), crown = Math.max(...fp.map((q) => q[1]));
    assert.ok(fp.some((q, i) => q[1] < tip + 1e-3 && about(fw[i], EDGE.panel, 1e-6)), `${seamType}: the flap's tip is cut`);
    const top = fp.map((q, i) => (q[1] > crown - 1 && Math.abs(q[0]) < 3 ? fw[i] : null)).filter((w) => w !== null);
    assert.ok(top.length > 2 && top.every((w) => w === 0), `${seamType}: along the curve, where it is sewn, the flap is as dyed`);
  }
});

test('a piece that burnishes is meshed finely enough to show it: on a big bag no cell at a cut edge is wider than the burnish reaches; other leathers keep the grid they had', () => {
  const big = { style: 'tote', W: 60, H: 50, D: 25 };
  const gaps = (vals) => { const u = [...new Set(vals.map((v) => +v.toFixed(3)))].sort((a, b) => a - b); return { n: u.length - 1, widest: Math.max(...u.slice(1).map((v, i) => v - u[i])) }; };
  const veg = build({ ...big, ...VEG }), box = build({ ...big, ltype: 'box' });
  for (const side of [1, -1]) {
    const rows = panel(veg.group, side, veg.g), top = rows.at(-1), across = Math.max(...top.slice(1).map((p, i) => p[0] - top[i][0])), up = gaps(rows.map((r) => r[0][1]));
    assert.ok(across <= EDGE.width + 1e-6, `across a panel 60 cm wide: ${across.toFixed(2)} cm`);
    assert.ok(up.widest <= EDGE.width + 1e-6, `up a panel 50 cm high: ${up.widest.toFixed(2)} cm`);
    const plain = panel(box.group, side, box.g);
    assert.equal(plain.at(-1).length - 1, 36, 'box calf keeps 36 cells across');
    assert.ok(about(gaps(plain.map((r) => r[0][1])).widest, 50 / 28, 1e-3), 'and its 28 rows up, with a row through each point of its corners');
  }
  const deep = gaps(points(gusset(veg.group, veg.g).geometry).map((q) => q[2]));
  assert.ok(deep.widest <= EDGE.width + 1e-6, `across a gusset 25 cm deep: ${deep.widest.toFixed(2)} cm`);
  // a bag of the usual size keeps its grid, burnished or not
  const usual = build({ style: 'tote', ...VEG });
  assert.equal(panel(usual.group, 1, usual.g).at(-1).length - 1, 36);
  assert.equal(gaps(points(gusset(usual.group, usual.g).geometry).map((q) => q[2])).n, 12);
  // a tall bucket's wall
  const tall = build({ style: 'bucket', W: 30, H: 50, ...VEG }), wall = burnished(tall.group).find((m) => { const y = points(m.geometry).map((q) => q[1]); return m.geometry.index && Math.max(...y) > tall.g.H - 1e-3 && Math.min(...y) < 1e-3 && !wearOf(m).includes(EDGE.strap); });
  assert.ok(gaps(points(wall.geometry).map((q) => q[1])).widest <= EDGE.width + 1e-6, 'up a wall 50 cm high');
});
