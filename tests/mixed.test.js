// Mixed leathers: which parts a bag has, what each part is cut from, and the leather to buy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, STYLES, LT, LCOL, MIXES, partsFor, leatherOf, isMixed } from '../src/data.js';
import { buildPattern } from '../src/pattern.js';
import { sanitize } from '../src/design.js';

const design = (style, over = {}) => ({ ...DEFAULTS, style, ...STYLES[style], ...over });
const piece = (r, name) => r.P.find((p) => p.name === name);

test('each style offers the parts it actually has', () => {
  assert.deepEqual(partsFor(design('tophandle')), ['body', 'sides', 'flap', 'strap']);
  assert.deepEqual(partsFor(design('tote')), ['body', 'sides', 'strap']);
  assert.deepEqual(partsFor(design('pouch')), ['body']);
  assert.deepEqual(partsFor(design('crossbody', { chain: 'chain' })), ['body', 'sides', 'flap'], 'a plain chain has no leather strap');
  assert.deepEqual(partsFor(design('crossbody', { chain: 'woven' })), ['body', 'sides', 'flap', 'strap'], 'a woven chain has a leather lace');
});

test('a part with no leather of its own follows the body', () => {
  const st = design('tote', { ltype: 'vegtan', lcol: '#d9b48a' });
  assert.deepEqual(leatherOf(st, 'strap'), { t: 'vegtan', c: '#d9b48a' });
  assert.equal(isMixed(st), false);
  assert.deepEqual(leatherOf({ ...st, strapC: '#7a4320' }, 'strap'), { t: 'vegtan', c: '#7a4320' });
  assert.equal(isMixed({ ...st, strapC: '#7a4320' }), true);
  assert.equal(isMixed({ ...design('pouch'), strapT: 'box' }), false, 'a pouch has no strap to differ');
});

test('one leather: one line to buy, and no leather printed on the pieces', () => {
  const r = buildPattern(design('tophandle'));
  assert.equal(r.mixed, false);
  assert.equal(r.leathers.length, 1);
  assert.ok(r.P.every((p) => !p.mat));
  assert.ok(Math.abs(r.sqft - (r.cm2 / 929.03) * LT.pebbled.waste) < 1e-9, 'same area as before');
});

test('each piece is cut from its part’s leather, and the area to buy is split by leather', () => {
  const st = design('tophandle', { strapT: 'box', strapC: '#1f1d1d', flapT: 'croc' });
  const r = buildPattern(st);
  assert.equal(r.mixed, true);
  assert.equal(piece(r, 'Front').leather.t, 'pebbled');
  assert.equal(piece(r, 'Back + flap').leather.t, 'croc');
  assert.equal(piece(r, 'Gusset').leather.t, 'pebbled');
  assert.deepEqual(piece(r, 'Handle').leather, { t: 'box', c: '#1f1d1d' });
  assert.equal(piece(r, 'Handle').mat, 'Box calf, black');
  assert.equal(piece(r, 'Back + flap').mat, 'Croc-embossed calfskin, gold tan');
  assert.equal(r.leathers.length, 3);
  const croc = r.leathers.find((L) => L.t === 'croc');
  assert.deepEqual(croc.pieces, ['Back + flap']);
  assert.ok(Math.abs(r.leathers.reduce((a, L) => a + L.cm2, 0) - r.cm2) < 1e-6, 'every leather piece is counted once');
  assert.ok(Math.abs(r.sqft - r.leathers.reduce((a, L) => a + L.sqft, 0)) < 1e-9);
  assert.ok(Math.abs(croc.sqft - (croc.cm2 / 929.03) * 1.45) < 1e-9, 'croc keeps its own 45% for matching scales');
});

test('lining pieces are not counted as leather', () => {
  const r = buildPattern(design('tote', { lining: 'canvas', sidesC: '#1f1d1d' }));
  assert.ok(r.P.some((p) => p.lining));
  assert.ok(r.P.filter((p) => p.lining).every((p) => !p.leather && !p.mat));
  assert.ok(r.leathers.every((L) => L.pieces.every((n) => !/lining/.test(n))));
});

test('stiffener is only for parts cut from a leather that needs it', () => {
  const stiff = (st) => buildPattern(st).hw.find(([n]) => /Stiffener/.test(n));
  assert.equal(stiff(design('tote', { ltype: 'vegtan' })), undefined, 'veg-tan holds its shape');
  const some = stiff(design('tote', { ltype: 'vegtan', sidesT: 'pebbled' }));
  const all = stiff(design('tote', { ltype: 'pebbled' }));
  assert.ok(some && all);
  assert.ok(parseFloat(some[1]) < parseFloat(all[1]), 'only the gusset is backed');
});

test('welts sit in the gusset seam and take the gusset’s leather', () => {
  const r = buildPattern(design('tote', { seamType: 'welted', sidesT: 'box', sidesC: '#1f1d1d' }));
  assert.deepEqual(piece(r, 'Welt').leather, { t: 'box', c: '#1f1d1d' });
});

test('part settings survive a saved file, and bad ones fall back to the body', () => {
  const st = sanitize(design('tophandle', { strapT: 'box', strapC: '#1f1d1d', flapT: 'leopard', sidesC: 'red' }));
  assert.deepEqual([st.strapT, st.strapC, st.flapT, st.sidesC], ['box', '#1f1d1d', '', '']);
  assert.deepEqual(sanitize({ style: 'tote' }).strapT, '');
});

test('every ready-made mix uses real leathers and colours from the swatches', () => {
  const cols = LCOL.map((c) => c[1]);
  for (const m of MIXES) {
    for (const p of ['body', 'sides', 'flap', 'strap']) {
      if (!m[p]) continue;
      assert.ok(LT[m[p][0]], `${m.n}: ${p} leather`);
      assert.ok(cols.includes(m[p][1]), `${m.n}: ${p} colour`);
    }
    assert.ok(m.n && m.d && m.body);
  }
});
