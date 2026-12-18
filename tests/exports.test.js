import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDXF, tilePages } from '../src/exports.js';

const square = (cm) => [[0, 0], [cm, 0], [cm, cm], [0, cm]];
const piece = (over = {}) => ({
  name: 'Front', count: 1, cut: square(10), stitch: square(10).map(([x, y]) => [x * 0.9 + 0.5, y * 0.9 + 0.5]),
  holes: [[1, 1, 1, 0], [2, 1, 1, 0], [3, 1, 1, 0]], ...over,
});

test('DXF has header, layers, entities and EOF', () => {
  const dxf = buildDXF([piece()]);
  assert.match(dxf, /^0\nSECTION\n2\nHEADER/);
  assert.match(dxf, /\$INSUNITS\n70\n4/);
  for (const layer of ['CUT', 'STITCH', 'HOLES', 'FOLD', 'LINING', 'LABEL']) assert.match(dxf, new RegExp(`2\\n${layer}\\n`));
  assert.ok(dxf.trimEnd().endsWith('0\nEOF'));
});

test('DXF lays out every copy, with one hole circle per punch mark', () => {
  const dxf = buildDXF([piece({ count: 2 })]);
  const circles = dxf.match(/\nCIRCLE\n/g) || [];
  assert.equal(circles.length, 6);
  const cutPolys = dxf.match(/POLYLINE\n8\nCUT/g) || [];
  assert.equal(cutPolys.length, 2);
});

test('DXF is in millimetres: a 10 cm square spans 100 units', () => {
  const dxf = buildDXF([piece({ holes: [], nostitch: 1 })]);
  const xs = [...dxf.matchAll(/VERTEX\n8\nCUT\n10\n(-?[\d.]+)/g)].map((m) => +m[1]);
  assert.equal(Math.max(...xs) - Math.min(...xs), 100);
});

test('lining pieces go on the LINING layer and skip the stitch line', () => {
  const dxf = buildDXF([piece({ lining: 1, nostitch: 1, holes: [] })]);
  assert.match(dxf, /POLYLINE\n8\nLINING/);
  assert.doesNotMatch(dxf, /POLYLINE\n8\nSTITCH/);
});

test('an open stitch line, like a pocket stitched on three sides, is written open', () => {
  const open = buildDXF([piece({ stitchOpen: 1, stitch: [[0.5, 9.5], [0.5, 0.5], [9.5, 0.5], [9.5, 9.5]] })]);
  assert.match(open, /POLYLINE\n8\nSTITCH\n66\n1\n70\n0\n/);
  assert.match(buildDXF([piece()]), /POLYLINE\n8\nSTITCH\n66\n1\n70\n1\n/);
});

test('tiling covers the whole sheet with overlapping pages', () => {
  const sheet = { inner: '', x: -10, y: -10, w: 600, h: 400 };
  const { pages, rows, cols } = tilePages(sheet, 'letter');
  // printable area 195.9 x 259.4 mm, step = minus 10 mm overlap
  assert.equal(cols, Math.ceil((600 - 10) / 185.9));
  assert.equal(rows, Math.ceil((400 - 10) / 249.4));
  assert.equal(pages.length, rows * cols);
  assert.match(pages[0], /width="195.9mm"/);
});

test('a small sheet prints on one A4 page', () => {
  const { pages } = tilePages({ inner: '', x: 0, y: 0, w: 150, h: 200 }, 'a4');
  assert.equal(pages.length, 1);
});

test('pages with nothing on them are left out', () => {
  const sheet = { inner: '', x: 0, y: 0, w: 600, h: 400, boxes: [[0, 0, 100, 100]] };
  const { pages } = tilePages(sheet, 'letter');
  assert.equal(pages.length, 1);
  assert.match(pages[0], />A1 · /);
});
