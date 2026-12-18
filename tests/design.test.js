import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitize } from '../src/design.js';
import { DEFAULTS, STYLES } from '../src/data.js';

const design = (style, over = {}) => ({ ...DEFAULTS, style, ...STYLES[style], ...over });

test('every built-in style passes through unchanged', () => {
  for (const style of Object.keys(STYLES)) assert.deepEqual(sanitize(design(style)), design(style), style);
});

test('an iron pitch of zero falls back to a real iron instead of hanging the hole maths', () => {
  assert.equal(sanitize(design('tote', { pitch: 0 })).pitch, 3.85);
  assert.equal(sanitize(design('tote', { pitch: 0.0001 })).pitch, 3.85);
});

test('sizes are held inside the slider ranges', () => {
  const st = sanitize(design('tote', { W: 9999, H: -5, D: 0.01, T: 400, R: -3, L: 1e9, S: 0 }));
  assert.deepEqual([st.W, st.H, st.D, st.T, st.R, st.L, st.S], [60, 8, 3, 40, 0, 150, 1]);
});

test('stitching numbers are held to what the controls offer', () => {
  const st = sanitize(design('tote', { edge: 0, sa: 500, thick: 0, quilt: 0.001, logoSize: 99, punch: -1 }));
  assert.deepEqual([st.edge, st.sa, st.thick, st.quilt, st.logoSize, st.punch], [2.5, 15, 1.6, 0, 12, 2]);
});

test('numbers that are not numbers fall back to the defaults', () => {
  const st = sanitize(design('tote', { W: NaN, H: Infinity, D: '12' }));
  assert.deepEqual([st.W, st.H, st.D], [STYLES.tote.W, STYLES.tote.H, STYLES.tote.D]);
});

test('unknown choices fall back to the defaults', () => {
  const st = sanitize(design('tote', { units: 'furlongs', ltype: 'x', logo: '<img>', clasp: 'x', charm: 'x', finish: 'x', logoPos: 'x', chain: 'x', hwFinish: 'x', seamType: 'x', lining: 'x', pocket: 'x', ends: 'x', engrave: 'yes' }));
  for (const k of ['units', 'ltype', 'logo', 'clasp', 'charm', 'finish', 'logoPos', 'chain', 'hwFinish', 'seamType', 'lining', 'pocket', 'ends', 'engrave']) assert.equal(st[k], DEFAULTS[k], k);
});

test('colours must be plain hex', () => {
  const st = sanitize(design('tote', { lcol: 'red;background:url(x)', edgeCol: 'javascript:1' }));
  assert.equal(st.lcol, DEFAULTS.lcol);
  assert.equal(st.edgeCol, '');
  assert.equal(sanitize(design('tote', { lcol: '#22304A', edgeCol: '#b3202a' })).lcol, '#22304A');
});

test('settings the app does not know are dropped, and missing ones are filled in', () => {
  const st = sanitize({ style: 'bucket', W: 30, surprise: 'x', __proto__: { sneaky: 1 } });
  assert.deepEqual(Object.keys(st).sort(), Object.keys(DEFAULTS).sort());
  assert.equal(st.W, 30);
  assert.equal(st.H, STYLES.bucket.H);
});

test('an unknown style, or no design at all, gives the default bag', () => {
  assert.deepEqual(sanitize({ style: 'spaceship' }), DEFAULTS);
  assert.deepEqual(sanitize(null), DEFAULTS);
});
