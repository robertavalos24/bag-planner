import { test } from 'node:test';
import assert from 'node:assert/strict';
import { geo, buildPattern, flapOutline } from '../src/pattern.js';
import { DEFAULTS, STYLES, LT } from '../src/data.js';

const design = (style, over = {}) => ({ ...DEFAULTS, style, ...STYLES[style], ...over });
const piece = (r, name) => r.P.find((p) => p.name === name);
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const box = (pts) => {
  const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
};
const toSegment = (q, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L));
  return Math.hypot(q[0] - a[0] - dx * t, q[1] - a[1] - dy * t);
};
const toOutline = (q, poly, closed = true) => Math.min(...poly.slice(0, closed ? poly.length : -1).map((a, i) => toSegment(q, a, poly[(i + 1) % poly.length])));

// Holes on the stitch rows of a rectangular piece, whichever way it is laid on the sheet.
// margin: how far the rows sit inside the finished outline.
function rows(p, margin) {
  const b = box(p.poly), across = b.w >= b.h ? 1 : 0, along = 1 - across;
  const lo = across ? b.y0 : b.x0, hi = across ? b.y1 : b.x1, aLo = across ? b.x0 : b.y0, aHi = across ? b.x1 : b.y1;
  return {
    along,
    long: [p.holes.filter((h) => near(h[across], lo + margin)), p.holes.filter((h) => near(h[across], hi - margin))],
    short: [p.holes.filter((h) => near(h[along], aLo + margin)), p.holes.filter((h) => near(h[along], aHi - margin))],
  };
}
// Holes round the U of an upright panel: everything except the inside of the top row.
const uHoles = (p, topY) => p.holes.filter((h) => !near(h[1], topY) || near(Math.abs(h[0]), Math.max(...p.holes.filter((q) => near(q[1], topY)).map((q) => Math.abs(q[0])))));

/* ---------- holes that have to match across a seam ---------- */

test('square tote: holes sit on the stitch corners and the gusset carries the same holes as the panels', () => {
  const r = buildPattern(design('tote', { W: 30.5, H: 20.5, D: 10, T: 0, R: 0, edge: 4, pitch: 4, sa: 0 }));
  const front = piece(r, 'Front / back'), gusset = piece(r, 'Gusset');
  // stitch line 4 mm in: 19.7 cm down each side, 29.7 cm across
  for (const c of [[-14.85, 20.1], [-14.85, 0.4], [14.85, 0.4], [14.85, 20.1]]) {
    assert.ok(front.holes.some((h) => near(h[0], c[0]) && near(h[1], c[1])), `no hole on the stitch corner ${c}`);
  }
  // 19.7 / 0.4 = 49.25 -> 49 gaps; 29.7 / 0.4 = 74.25 -> 74 gaps; 49 + 74 + 49 gaps round the U = 173 holes
  assert.equal(uHoles(front, 20.1).length, 173);
  assert.equal(front.holes.length, 2 * 49 + 2 * 74);
  // the gusset follows the stitch line: 19.7 + 29.7 + 19.7, plus 4 mm at each top
  const b = box(gusset.cut);
  assert.ok(near(Math.max(b.w, b.h), 69.9), `gusset is ${Math.max(b.w, b.h)} cm long`);
  const rw = rows(gusset, 0.4);
  assert.equal(rw.long[0].length, 173);
  assert.equal(rw.long[1].length, 173);
  // 9.2 cm across each end -> 23 gaps
  assert.equal(rw.short[0].length, 24);
  assert.equal(rw.short[1].length, 24);
  // the folds of the gusset are 19.7 cm of stitch line from each end: a hole sits exactly there
  const start = Math.min(...rw.long[0].map((h) => h[rw.along]));
  assert.ok(rw.long[0].some((h) => near(h[rw.along] - start, 19.7)));
  assert.ok(rw.long[0].some((h) => near(h[rw.along] - start, 19.7 + 29.7)));
});

test('rounded crossbody: front, back + flap and gusset share one hole count round the U', () => {
  const r = buildPattern(design('crossbody')); // 24 x 17 x 7 cm, 3 cm corners, stitch line 4 mm in, 3.85 mm iron
  const front = piece(r, 'Front'), back = piece(r, 'Back + flap'), gusset = piece(r, 'Gusset');
  // stitch line U: 13.6 + 13.6 straight, 18 across, two quarter circles of radius 2.6 = 53.37 cm -> 139 gaps
  const u = uHoles(front, 16.6);
  assert.equal(u.length, 140);
  // top row: 23.2 cm -> 60 gaps
  assert.equal(front.holes.length, 139 + 60);
  // the gusset is as long as that stitch line plus 4 mm at each top, not as long as the outside edge (55.4 cm)
  const b = box(gusset.cut);
  assert.ok(near(Math.max(b.w, b.h), 53.368 + 0.8, 0.02), `gusset is ${Math.max(b.w, b.h)} cm long`);
  const rw = rows(gusset, 0.4);
  assert.equal(rw.long[0].length, 140);
  assert.equal(rw.long[1].length, 140);
  // the back is punched in exactly the same places as the front, so one gusset fits both
  for (const h of u) assert.ok(back.holes.some((q) => near(q[0], h[0], 1e-9) && near(q[1], h[1], 1e-9)), `back has no hole at ${h[0]}, ${h[1]}`);
});

test('gusseted styles keep matching holes with taper, tight corners and seam allowance', () => {
  const variants = [
    ['tote', {}], ['tote', { T: 20 }], ['tote', { T: -20, R: 0.5 }], ['crossbody', { T: 15, R: 1 }],
    ['tophandle', {}], ['twohandle', {}], ['box', { R: 4 }], ['tote', { sa: 7 }], ['crossbody', { sa: 7, T: 10 }],
  ];
  for (const [style, over] of variants) {
    const st = design(style, over), r = buildPattern(st), g = geo(st), label = `${style} ${JSON.stringify(over)}`;
    const front = piece(r, 'Front') || piece(r, 'Front / back'), gusset = piece(r, 'Gusset');
    const margin = st.sa > 0 ? 0 : st.edge / 10;
    const u = uHoles(front, g.H - margin).length, rw = rows(gusset, margin);
    assert.ok(u > 20, label);
    assert.equal(rw.long[0].length, u, label);
    assert.equal(rw.long[1].length, u, label);
  }
});

test('square box bag: sides and base take their hole counts from the front', () => {
  const r = buildPattern(design('box', { W: 30.5, H: 20.5, D: 16, T: 0, R: 0, edge: 4, pitch: 4, sa: 0 }));
  const side = piece(r, 'Side'), base = piece(r, 'Base');
  // front: 49 gaps down each side, 74 across; 15.2 cm of depth -> 38 gaps
  const s = rows(side, 0.4), b = rows(base, 0.4);
  assert.deepEqual(s.long.map((x) => x.length), [50, 50]);
  assert.deepEqual(s.short.map((x) => x.length), [39, 39]);
  assert.deepEqual(b.long.map((x) => x.length), [75, 75]);
  assert.deepEqual(b.short.map((x) => x.length), [39, 39]);
  assert.ok(near(box(side.cut).h, 20.5) && near(box(base.cut).w, 30.5));
});

test('straight bucket: the wall wraps the base stitch circle and matches its holes', () => {
  const r = buildPattern(design('bucket', { W: 22, H: 28, T: 0, edge: 4, pitch: 3.85, sa: 0 }));
  const base = piece(r, 'Base'), wall = piece(r, 'Side wall');
  // base stitch circle: radius 10.6 -> 66.60 cm -> 173 holes
  assert.equal(base.holes.length, 173);
  for (const h of base.holes) assert.ok(near(Math.hypot(h[0], h[1]), 10.6, 1e-9));
  // wall: one turn of that circle, plus 4 mm at each end for the back seam, which is
  // stitched edge to edge like the other seams (an overlap could not line its holes up through both layers)
  const b = box(wall.cut);
  assert.ok(near(b.w, 2 * Math.PI * 10.6 + 0.8), `wall is ${b.w} cm long`);
  // bottom row: 174 holes, the first and last meeting where the wall closes
  const bottom = wall.holes.filter((h) => near(h[1], b.y0 + 0.4)).map((h) => h[0]).sort((x, y) => x - y);
  assert.equal(bottom.length, 174);
  assert.ok(near(bottom.at(-1) - bottom[0], 2 * Math.PI * 10.6));
});

test('flared bucket: the unrolled wall still has one hole for each base hole', () => {
  const r = buildPattern(design('bucket')); // 22 cm base, top flared 15%
  const base = piece(r, 'Base'), wall = piece(r, 'Side wall');
  // the unrolled wall is a ring sector about the origin; the bottom row is its innermost row of holes
  const radius = (h) => Math.hypot(h[0], h[1]), inner = Math.min(...wall.holes.map(radius));
  const bottom = wall.holes.filter((h) => near(radius(h), inner, 1e-9));
  assert.equal(bottom.length, base.holes.length + 1);
  // and they are spaced like the base's, within 1%
  const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const baseGap = gap(base.holes[0], base.holes[1]), wallGap = gap(bottom[0], bottom[1]);
  assert.ok(Math.abs(wallGap / baseGap - 1) < 0.01, `${wallGap} against ${baseGap}`);
});

test('with a seam allowance the stitch line is the finished outline and the gusset still matches it', () => {
  const r = buildPattern(design('tote', { W: 30.5, H: 20.5, D: 10, T: 0, R: 0, sa: 7, pitch: 4 }));
  const gusset = piece(r, 'Gusset'), b = box(gusset.poly);
  assert.ok(near(Math.max(b.w, b.h), 20.5 + 30.5 + 20.5));
  // 20.5 / 0.4 -> 51 gaps, 30.5 / 0.4 -> 76 gaps: 51 + 76 + 51 gaps -> 179 holes, one of them on each fold
  const rw = rows(gusset, 0);
  assert.equal(rw.long[0].length, 179);
  const start = Math.min(...rw.long[0].map((h) => h[rw.along]));
  assert.ok(rw.long[0].some((h) => near(h[rw.along] - start, 20.5)));
});

/* ---------- stitch lines ---------- */

test('the stitch line stays its full distance inside the edge, even on corners tighter than that distance', () => {
  // a 2 mm corner punch with the stitch line 4 mm in
  const r = buildPattern(design('crossbody', { ends: 'rounded', punch: 2, edge: 4 }));
  const strap = piece(r, 'Strap');
  for (const q of strap.stitch) assert.ok(toOutline(q, strap.cut) >= 0.4 - 1e-6, `stitch point ${q} is ${toOutline(q, strap.cut)} cm from the edge`);
});

test('a strap too narrow for a stitch row 7 mm in from each edge is left unstitched and says why', () => {
  // 1 cm wide: rows 7 mm in from each edge would cross over
  const r = buildPattern(design('crossbody', { S: 1, edge: 7 }));
  const strap = piece(r, 'Strap');
  assert.equal(strap.holes.length, 0);
  assert.match(strap.note, /too narrow/);
  assert.ok(!r.seams.some((s) => /^Strap/.test(s.n)), 'no stitching listed for the strap');
  // 2 cm leaves room for both rows, 6 mm apart
  assert.ok(piece(buildPattern(design('crossbody', { S: 2, edge: 7 })), 'Strap').holes.length > 0);
});

test('every hole lies on its stitch line, and every stitch line keeps its distance from the cut edge', () => {
  for (const style of Object.keys(STYLES)) {
    for (const over of [{}, { T: 12 }, { sa: 7 }, { ends: 'round', pocket: 'slip' }, { ends: 'rounded', punch: 3, lining: 'pigskin', pocket: 'zip' }]) {
      const st = design(style, over), r = buildPattern(st), keep = st.sa > 0 ? st.sa / 10 : st.edge / 10;
      for (const p of r.P) {
        const label = `${style} ${JSON.stringify(over)} ${p.name}`;
        assert.ok(p.holes.every((h) => h.every(Number.isFinite)), label);
        if (!p.holes.length) continue;
        for (const h of p.holes) assert.ok(toOutline(h, p.stitch, !p.stitchOpen) < 1e-6, `${label}: hole off the stitch line`);
        for (const q of p.stitch) assert.ok(toOutline(q, p.cut) >= keep - 1e-6, `${label}: stitch line ${toOutline(q, p.cut)} cm from the edge`);
      }
    }
  }
});

test('an unlined slip pocket is stitched on three sides: no holes across its open top', () => {
  const r = buildPattern(design('tote', { pocket: 'slip', lining: 'none', ends: 'square', edge: 4 }));
  const p = piece(r, 'Slip pocket'), b = box(p.cut);
  const topRow = p.holes.filter((h) => near(h[1], b.y1 - 0.4));
  assert.equal(topRow.length, 2); // only the top ends of the two side rows
  assert.ok(p.holes.length > 50);
});

/* ---------- rounded flap ---------- */

test('flap corners use the radius asked for, and the 3D flap and the flat pattern agree', () => {
  const st = design('crossbody', { F: 13, FR: 11 }); // 24 cm wide flap
  const g = geo(st), r = buildPattern(st);
  assert.equal(g.flapR, 11);
  // the flap end keeps a straight 24 - 2 x 11 = 2 cm, in the pattern and on the model
  const back = piece(r, 'Back + flap').poly, top = Math.max(...back.map((q) => q[1]));
  const flat = back.filter((q) => near(q[1], top)).map((q) => q[0]);
  assert.ok(near(Math.max(...flat) - Math.min(...flat), 2), `pattern flap end is ${Math.max(...flat) - Math.min(...flat)} cm`);
  const model = flapOutline(g), low = Math.min(...model.map((q) => q[1]));
  const end = model.filter((q) => near(q[1], low)).map((q) => q[0]);
  assert.ok(near(Math.max(...end) - Math.min(...end), 2), `model flap end is ${Math.max(...end) - Math.min(...end)} cm`);
});

test('a flap corner cannot be larger than the flap is long or half as wide', () => {
  assert.equal(geo(design('crossbody', { F: 6, FR: 12 })).flapR, 6);
  assert.equal(geo(design('crossbody', { W: 16, F: 20, FR: 12 })).flapR, 8);
});

test('a logo on the flap sits mid-flap on the flat pattern, past both fold allowances', () => {
  const r = buildPattern(design('crossbody', { logo: 'serif', logoPos: 'flap', thick: 1.6 }));
  // the flap starts after the height, the depth and two leather thicknesses: 17 + 7 + 0.32, then half of 13
  assert.ok(near(piece(r, 'Back + flap').logo.y, 30.82, 1e-9), `logo at ${piece(r, 'Back + flap').logo.y}`);
});

test('a logo stays on its panel when the panel is tall and narrow', () => {
  const r = buildPattern(design('tote', { W: 12, H: 40, logo: 'serif', logoPos: 'front', logoSize: 4.5 }));
  const p = r.P.find((x) => x.logo), b = box(p.poly);
  assert.ok(p.logo.x - p.logo.w / 2 >= b.x0 && p.logo.x + p.logo.w / 2 <= b.x1 && p.logo.y - p.logo.h / 2 >= b.y0 && p.logo.y + p.logo.h / 2 <= b.y1,
    `logo at ${p.logo.x}, ${p.logo.y} on a piece spanning ${JSON.stringify(b)}`);
});

/* ---------- materials and hardware ---------- */

test('thread: every seam is counted once', () => {
  // two panels (69.1 round the U + 29.7 along the top), two gusset ends (9.2), two handles (59.2 + 1.7 each way): 459.6 cm
  // saddle stitch: twice the length plus two passes through a 3.2 mm stack at each of 1149 holes, 10% spare and 60 cm of tails
  const r = buildPattern(design('tote', { W: 30.5, H: 20.5, D: 10, T: 0, R: 0, edge: 4, pitch: 4, sa: 0, thick: 1.6, L: 60, S: 2.5 }));
  assert.ok(near(r.thread, 1880.016, 0.01), `thread ${r.thread}`);
});

test('thread: the two halves of a pouch share one seam', () => {
  // U seam 9.7 + 19.7 + 9.7 sewn once, and a 19.7 cm zip edge on each panel: 78.5 cm
  const r = buildPattern(design('pouch', { W: 20.5, H: 10.5, T: 0, R: 0, edge: 4, pitch: 4, sa: 0, thick: 1.6 }));
  assert.ok(near(r.thread, 370.86, 0.01), `thread ${r.thread}`);
});

test('a zip pocket bag is cut from lining material, not from the bag leather', () => {
  const without = buildPattern(design('tote', { pocket: 'none' })), withZip = buildPattern(design('tote', { pocket: 'zip' }));
  assert.ok(near(withZip.cm2, without.cm2, 1e-9));
  assert.ok(withZip.liningCm2 > 0);
});

test('the metal finish is listed when, and only when, something on the list is metal', () => {
  const plain = { engrave: false, charm: 'none', chain: 'leather', logo: 'none', clasp: 'none' };
  const zip = buildPattern(design('tote', { ...plain, pocket: 'zip' }));
  assert.ok(zip.hw.some(([n]) => n === 'Pocket zip'));
  assert.ok(zip.hw.some(([n]) => n.startsWith('Metal finish')));
  // foam and stiffener are not metal
  const quilted = buildPattern(design('tote', { ...plain, pocket: 'none', quilt: 4 }));
  assert.ok(quilted.hw.length > 0);
  assert.ok(!quilted.hw.some(([n]) => n.startsWith('Metal finish')));
});

test('a corner punch is listed only when a piece is cut with it', () => {
  const has = (r) => r.hw.some(([n]) => n === 'Corner punch');
  assert.equal(has(buildPattern(design('pouch', { ends: 'rounded', pocket: 'none' }))), false);
  assert.equal(has(buildPattern(design('crossbody', { ends: 'rounded', pocket: 'none' }))), true);
  // a chain replaces the leather strap, so nothing is left to punch
  assert.equal(has(buildPattern(design('crossbody', { ends: 'rounded', chain: 'chain', pocket: 'none' }))), false);
});

test('the seam list reports the hole count each joined seam carries', () => {
  const r = buildPattern(design('crossbody'));
  const joined = r.seams.filter((s) => s.joined);
  assert.deepEqual(joined.map((s) => [s.n, s.h]), [['Front ↔ gusset', 140], ['Back + flap ↔ gusset', 140]]);
});

test('an exotic is bought by the skin, and a piece too big for one skin is flagged', () => {
  const pouch = buildPattern(design('pouch', { ltype: 'lizard', thick: 1.0 })), L = pouch.leathers[0];
  assert.equal(L.skins, Math.ceil((L.cm2 * LT.lizard.waste) / (22 * 50)));
  const fit = pouch.fits.find((f) => f.name === 'Lizard skin size');
  assert.ok(fit.ok, fit.detail);
  assert.equal(fit.detail, 'Every lizard piece fits on a lizard skin, about 22 cm × 50 cm.');
  // the crossbody's back and flap are cut in one, 24 cm across: wider than a lizard skin
  const bad = buildPattern(design('crossbody', { ltype: 'lizard', thick: 1.0 })).fits.find((f) => f.name === 'Lizard skin size');
  assert.equal(bad.ok, false);
  assert.match(bad.detail, /^The back \+ flap is 24\.0 cm × [\d.]+ cm and will not fit on a lizard skin, about 22 cm × 50 cm\./);
  assert.match(buildPattern(design('tote', { ltype: 'gator', thick: 1.2 })).fits.find((f) => /skin size/.test(f.name)).detail, /on an alligator skin/);
  // calfskin is bought by area: no skins and no skin check
  const calf = buildPattern(design('crossbody'));
  assert.ok(calf.leathers.every((l) => l.skins === undefined));
  assert.ok(!calf.fits.some((f) => /skin size/.test(f.name)));
});

test('on a calf bag with a python flap, only the python pieces count towards skins', () => {
  const r = buildPattern(design('twohandle', { ltype: 'box', lcol: '#1f1d1d', thick: 1.2, flapT: 'python', flapC: '#d9b48a' }));
  const py = r.leathers.find((l) => l.t === 'python');
  assert.deepEqual([py.pieces, py.skins], [['Back + flap'], 1]);
  assert.equal(r.leathers.find((l) => l.t === 'box').skins, undefined);
  const fit = r.fits.filter((f) => /skin size/.test(f.name));
  assert.deepEqual(fit.map((f) => [f.name, f.ok]), [['Python, natural skin size', true]]);
});
