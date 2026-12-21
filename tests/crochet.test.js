// Crochet parts: worked to the outline in yarn, with no holes; and how they meet leather.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, STYLES, LT, CR, MAT, LCOL, YCOL, MIXES, CONE_M, isCrochet, paletteOf, nearestColour, colourName, partsFor, thickOf, crochetFacts } from '../src/data.js';
import { buildPattern } from '../src/pattern.js';
import { buildDXF } from '../src/exports.js';
import { sanitize } from '../src/design.js';
import { area } from '../src/geometry.js';

const design = (style, over = {}) => ({ ...DEFAULTS, style, ...STYLES[style], ...over });
const piece = (r, name) => r.P.find((p) => p.name === name);
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const RIB = { ltype: 'rib', lcol: '#d8c7b5' }, LEATHER = ['vegtan', '#7a4320'];
const ribTote = (over = {}) => design('tote', { ...RIB, strapT: LEATHER[0], strapC: LEATHER[1], ...over });

test('three crochet stitches sit beside the twelve leathers, each with a gauge, a hook and its yarn', () => {
  assert.deepEqual(Object.keys(MAT), [...Object.keys(LT), ...Object.keys(CR)]);
  assert.equal(Object.keys(CR).length, 3);
  for (const [k, c] of Object.entries(CR)) {
    assert.ok(isCrochet(k) && !isCrochet('pebbled'));
    assert.ok(c.n && c.look && c.feel && c.tips.length >= 3, k);
    assert.ok(c.gauge[0] > 0 && c.gauge[1] > 0 && c.yarn > 0 && c.hook > 0 && c.thick >= 4, k);
    for (const v of Object.values(crochetFacts(k))) assert.ok(typeof v === 'string' && v.length > 0, k);
  }
});

test('yarn has its own colours, and a colour moves to the nearest one when a part changes material', () => {
  assert.equal(paletteOf('rib'), YCOL);
  assert.equal(paletteOf('croc'), LCOL);
  assert.equal(nearestColour(YCOL, '#1f1d1d'), '#1c1917', 'leather black becomes yarn black');
  assert.equal(nearestColour(LCOL, '#faf9f6'), '#e6ded0', 'white yarn becomes chalk leather');
  assert.equal(colourName('#d8c7b5'), 'Beige');
  assert.equal(colourName('#a8692e'), 'Gold tan');
  assert.equal(new Set([...LCOL, ...YCOL].map((c) => c[1])).size, LCOL.length + YCOL.length, 'no colour is in both lists');
});

test('a crochet part is worked to its outline: stitches and rows, no holes, no stitch line, no seam allowance', () => {
  const r = buildPattern(ribTote({ sa: 6 }));
  const front = piece(r, 'Front / back'), gus = piece(r, 'Gusset'), handle = piece(r, 'Handle');
  for (const p of [front, gus]) {
    assert.equal(p.crochet, 1, p.name);
    assert.deepEqual(p.holes, []);
    assert.equal(p.stitch, undefined);
    assert.equal(p.cut, p.poly, 'worked to the finished outline');
    assert.match(p.note, /^crochet \d+ stitches/);
    assert.equal(p.mat, 'Braided rib crochet, beige');
  }
  // 36 cm at 9 stitches to 10 cm, 32 cm at 8 rows to 10 cm
  assert.match(front.work, /^32 stitches at the base, for 26 rows$/);
  assert.ok(!handle.crochet && handle.holes.length > 0, 'the leather handles are still punched');
  assert.ok(handle.cut !== handle.poly, 'and still get their seam allowance');
});

test('a tapered crochet panel is shaped from its base count to its top count', () => {
  const r = buildPattern(design('tophandle', { ...RIB }));
  assert.match(piece(r, 'Front').work, /^25 stitches at the base, shaping to 21 at the top, for 18 rows$/);
});

test('yarn is bought by the metre and the cone; only leather counts as leather', () => {
  const r = buildPattern(ribTote());
  assert.equal(r.yarns.length, 1);
  const y = r.yarns[0], cm2 = ['Front / back', 'Gusset'].reduce((a, n) => a + Math.abs(area(piece(r, n).poly)) * piece(r, n).count, 0);
  assert.deepEqual([y.t, y.c, y.pieces], ['rib', '#d8c7b5', ['Front / back', 'Gusset']]);
  assert.ok(near(y.m, (cm2 / 100) * CR.rib.yarn * 1.1));
  assert.equal(y.cones, Math.ceil(y.m / CONE_M));
  assert.deepEqual(r.leathers.map((L) => [L.t, L.pieces]), [['vegtan', ['Handle']]]);
  assert.ok(near(r.cm2, Math.abs(area(piece(r, 'Handle').cut)) * 2));
  assert.ok(r.hw.some(([n]) => /^Crochet hook, 9 mm/.test(n)));
  assert.equal(buildPattern(design('tote')).yarns.length, 0, 'a leather bag needs no yarn');
});

test('a seam says how it is made: leather to leather, leather to crochet, or crochet to crochet', () => {
  const joins = (st) => Object.fromEntries(buildPattern(st).seams.filter((s) => s.joined).map((s) => [s.n, s.join]));
  assert.deepEqual(joins(design('tote')), { 'Front ↔ gusset': 'leather', 'Back ↔ gusset': 'leather' });
  assert.deepEqual(joins(ribTote()), { 'Front ↔ gusset': 'yarn', 'Back ↔ gusset': 'yarn' });
  assert.deepEqual(joins(ribTote({ sidesT: 'fine', sidesC: '#1f1d1d' })), { 'Front ↔ gusset': 'mixed', 'Back ↔ gusset': 'mixed' });
  const flap = joins(design('crossbody', { ltype: 'single', lcol: '#4b6b94', flapT: 'pebbled', flapC: '#7a4320' }));
  assert.deepEqual(flap, { 'Front ↔ gusset': 'yarn', 'Back + flap ↔ gusset': 'mixed' });
});

test('the leather side of a mixed seam keeps its holes, and its thread is counted once', () => {
  const leather = buildPattern(design('tote', { ltype: 'fine' }));
  const frame = buildPattern(ribTote({ sidesT: 'fine', sidesC: '#1f1d1d', strapT: 'fine', strapC: '#1f1d1d' })); // crochet panels in a leather gusset
  const panels = buildPattern(design('tote', { ltype: 'fine', sidesT: 'rib', sidesC: '#d8c7b5' })); // leather panels on a crochet gusset
  assert.equal(piece(frame, 'Gusset').holes.length, piece(leather, 'Gusset').holes.length, 'the gusset is punched as usual');
  assert.equal(piece(panels, 'Front / back').holes.length, piece(leather, 'Front / back').holes.length);
  // both U seams are sewn in thread either way; what a crochet part drops is only its own top edge
  for (const r of [frame, panels]) assert.ok(r.thread > 0.6 * leather.thread && r.thread < leather.thread);
  assert.ok(frame.holes < leather.holes && panels.holes < leather.holes);
  assert.ok(!frame.seams.some((s) => s.n === 'Top edge' && s.h === leather.seams.find((x) => x.n === 'Top edge').h));
});

test('a bag that is all crochet has nothing to punch, no thread and no leather to buy', () => {
  const r = buildPattern(design('tote', { ...RIB, pocket: 'none' }));
  assert.equal(r.holes, 0);
  assert.equal(r.thread, 0);
  assert.equal(r.sqft, 0);
  assert.equal(r.leathers.length, 0);
  assert.ok(r.P.every((p) => p.crochet));
  assert.ok(!r.seams.some((s) => !s.joined), 'no decorative stitching rows');
});

test('crochet takes no stiffener, welt, quilting or edge paint', () => {
  const r = buildPattern(design('tote', { ...RIB, seamType: 'welted', quilt: 4, edgeCol: '#1b1918' }));
  for (const word of [/Stiffener/, /foam/, /Edge paint/]) assert.ok(!r.hw.some(([n]) => word.test(n)), String(word));
  assert.equal(piece(r, 'Welt'), undefined);
  assert.ok(r.P.every((p) => !p.quilt));
  // on a leather bag with one crochet part the leather still gets all of them
  const mixed = buildPattern(design('tote', { strapT: 'single', strapC: '#1e293b', edgeCol: '#1b1918', quilt: 4 }));
  for (const word of [/Stiffener/, /foam/, /Edge paint/]) assert.ok(mixed.hw.some(([n]) => word.test(n)), String(word));
});

test('a crochet bucket wall is worked in the round, with no back seam', () => {
  const r = buildPattern(design('bucket', { ltype: 'single', lcol: '#4a2e18', sidesT: 'vegtan', sidesC: '#d9b48a', strapT: 'vegtan', strapC: '#d9b48a' }));
  assert.match(piece(r, 'Side wall').work, /^in the round on \d+ stitches, shaping to \d+ at the top, for \d+ rounds$/);
  assert.ok(!r.seams.some((s) => /back seam/.test(s.n)));
  assert.equal(r.seams.find((s) => s.n === 'Base ↔ side wall').join, 'mixed');
  assert.ok(piece(r, 'Base').holes.length > 0, 'the leather base is punched for the wall to be sewn on');
  assert.ok(buildPattern(design('bucket')).seams.some((s) => /back seam/.test(s.n)), 'a leather wall still has its back seam');
});

test('crochet handles are one strip each, wrapped round the cord', () => {
  const r = buildPattern(design('twohandle', { strapT: 'single', strapC: '#1e293b' }));
  const h = piece(r, 'Handle');
  assert.equal(h.count, 2);
  assert.match(h.note, /^crochet \d+ stitches wide for \d+ rows; wrap it round cord filler/);
  assert.equal(buildPattern(design('twohandle')).P.find((p) => p.name === 'Handle').count, 4, 'leather handles are two layers each');
});

test('a logo on crochet is a metal plate, and a clasp on crochet is set through a leather patch', () => {
  const r = buildPattern(design('tophandle', { flapT: 'rib', flapC: '#d8c7b5', logo: 'serif', finish: 'foil', logoPos: 'flap', clasp: 'turnlock' }));
  assert.match(r.hw.find(([n]) => /logo/.test(n))[1], /^metal plate/);
  assert.ok(r.fits.some((f) => f.name === 'Clasp on crochet' && f.ok));
  const front = buildPattern(design('tophandle', { flapT: 'rib', flapC: '#d8c7b5', logo: 'serif', finish: 'foil', logoPos: 'front' }));
  assert.match(front.hw.find(([n]) => /logo/.test(n))[1], /^gold foil/, 'the leather front still takes foil');
});

test('an inside pocket on an unlined crochet bag is cut from a leather the bag uses, or from fabric', () => {
  const some = piece(buildPattern(ribTote({ pocket: 'slip' })), 'Slip pocket');
  assert.deepEqual(some.leather, { t: 'vegtan', c: '#7a4320' });
  assert.ok(some.holes.length > 0 && /through its holes/.test(some.note));
  const none = piece(buildPattern(design('tote', { ...RIB, pocket: 'slip' })), 'Slip pocket');
  assert.ok(none.lining && !none.crochet && none.holes.length === 0);
  const lined = piece(buildPattern(ribTote({ pocket: 'slip', lining: 'canvas' })), 'Slip pocket');
  assert.ok(lined.lining, 'in a lined bag the pocket is part of the lining');
});

test('each part has its own thickness: the leather setting, or the crochet fabric', () => {
  const st = ribTote();
  assert.equal(thickOf(st, 'body'), CR.rib.thick);
  assert.equal(thickOf(st, 'strap'), st.thick);
});

test('the cutting file leaves crochet pieces out', () => {
  const r = buildPattern(ribTote());
  const dxf = buildDXF(r.P);
  assert.ok(dxf.includes('Handle') && !dxf.includes('Gusset') && !dxf.includes('Front'));
});

test('crochet stitches and yarn colours survive a saved file', () => {
  const st = sanitize(ribTote({ flapT: 'bobble', flapC: '#d97706' }));
  assert.deepEqual([st.ltype, st.lcol, st.flapT, st.flapC], ['rib', '#d8c7b5', 'bobble', '#d97706']);
});

test('every idea in the lookbook uses real materials in their own colours, on a style that has every part it names', () => {
  assert.ok(MIXES.filter((m) => m.kind === 'leather').length >= 10 && MIXES.filter((m) => m.kind === 'crochet').length >= 8);
  assert.equal(new Set(MIXES.map((m) => m.n)).size, MIXES.length, 'names are unique');
  for (const m of MIXES) {
    assert.ok(m.n && m.d && m.body && STYLES[m.style], m.n);
    const named = ['body', 'sides', 'flap', 'strap'].filter((p) => m[p]);
    for (const p of named) {
      assert.ok(MAT[m[p][0]], `${m.n}: ${p} material`);
      assert.ok(paletteOf(m[p][0]).some((c) => c[1] === m[p][1]), `${m.n}: ${p} colour belongs to its material`);
    }
    const has = partsFor(design(m.style));
    for (const p of named) assert.ok(has.includes(p), `${m.n}: a ${m.style} has no ${p}`);
    const crochet = named.filter((p) => isCrochet(m[p][0])).length;
    if (m.kind === 'crochet') assert.ok(crochet >= 1 && ['body', 'sides', 'flap', 'strap'].some((p) => has.includes(p) && !isCrochet((m[p] || m.body)[0])), `${m.n} mixes crochet with leather`);
    else assert.equal(crochet, 0, `${m.n} is all leather`);
    assert.ok(named.length >= 2, `${m.n} mixes at least two parts`);
  }
});
