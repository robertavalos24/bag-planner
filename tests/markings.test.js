// Python's markings: blotches that follow the scales, laid out over an area large enough that no repeat shows on a bag.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MARKS, markTone, NAP, napTone, HIDE, hideTone, markingsSpan } from '../src/grain.js';
import { MAT, tileOf, sliderFor } from '../src/data.js';

const W = MARKS.cols * MARKS.tiles, H = MARKS.rows * MARKS.tiles;
// how many of the layout's scales have the same tone as the scale dc columns and dr rows along
const same = (dc, dr) => { let n = 0; for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (markTone(c, r) === markTone(c + dc, r + dr)) n++; return n / (W * H); };

test('the markings are laid out over 40 cm each way, on the same scales as the grain', () => {
  assert.equal(MARKS.tiles * tileOf('python'), 40);
  assert.deepEqual([MARKS.cols, MARKS.rows], [14, 20]); // the scales in one repeat of the grain
});

test('the markings repeat after 40 cm, without a seam, and not after every 10 cm', () => {
  assert.equal(same(W, 0), 1);
  assert.equal(same(0, H), 1);
  assert.equal(same(-W, -H), 1);
  for (const [dc, dr] of [[MARKS.cols, 0], [0, MARKS.rows], [MARKS.cols, MARKS.rows], [2 * MARKS.cols, 0], [0, 2 * MARKS.rows]]) {
    const s = same(dc, dr);
    assert.ok(s < 0.75, `${Math.round(s * 100)}% of scales the same ${dc} columns and ${dr} rows along`);
  }
});

test('every scale is pale net, dark rim or the inside of a blotch, in a python\'s proportions', () => {
  const n = [0, 0, 0];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) n[markTone(c, r)]++;
  const share = n.map((x) => x / (W * H));
  assert.equal(n[0] + n[1] + n[2], W * H);
  assert.ok(share[0] > 0.22 && share[0] < 0.45, `pale net ${share[0]}`);
  assert.ok(share[1] > 0.2 && share[1] < 0.45, `dark rims ${share[1]}`);
  assert.ok(share[2] > 0.2 && share[2] < 0.5, `inside blotches ${share[2]}`);
});

test('blotches come in many sizes', () => {
  // the insides of blotches, as groups of scales that touch (a row is half a scale along from the next)
  const seen = new Set(), sizes = [], key = (c, r) => ((r + H) % H) * W + ((c + W) % W);
  for (let r0 = 0; r0 < H; r0++) for (let c0 = 0; c0 < W; c0++) {
    if (markTone(c0, r0) !== 2 || seen.has(key(c0, r0))) continue;
    let n = 0;
    const todo = [[c0, r0]];
    seen.add(key(c0, r0));
    while (todo.length) {
      const [c, r] = todo.pop(), odd = ((r % 2) + 2) % 2;
      n++;
      for (const [dc, dr] of [[-1, 0], [1, 0], [odd ? 0 : -1, -1], [odd ? 1 : 0, -1], [odd ? 0 : -1, 1], [odd ? 1 : 0, 1]]) {
        const k = key(c + dc, r + dr);
        if (!seen.has(k) && markTone(c + dc, r + dr) === 2) { seen.add(k); todo.push([c + dc, r + dr]); }
      }
    }
    sizes.push(n);
  }
  sizes.sort((a, b) => a - b);
  assert.ok(sizes.length >= 40, `${sizes.length} blotches`);
  const small = sizes[Math.floor(sizes.length * 0.15)], large = sizes[Math.floor(sizes.length * 0.85)];
  assert.ok(large >= 2.5 * Math.max(1, small), `sizes from ${small} to ${large} scales`);
});

// ---------- suede's nap ----------
// Suede is a nap of fine fibres, and they never all lie one way: where a hand or a brush has passed they lie over,
// and the suede is a shade darker there. Drawn in one even tone, a suede bag read as flat felt. The nap is laid out
// as python's markings are: over 40 cm each way, wider than most bags, so no two parts of a bag are brushed alike.
const STEP = 0.5, N = NAP.span / STEP; // sampled every 5 mm
const grid = (dx = 0, dy = 0) => { const v = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) v.push(napTone(i * STEP + dx, j * STEP + dy)); return v; };
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
// how alike two samplings are: 1 when they rise and fall together, 0 when they have nothing to do with each other
const alike = (a, b) => { const ma = mean(a), mb = mean(b); let ab = 0, aa = 0, bb = 0; a.forEach((x, i) => { ab += (x - ma) * (b[i] - mb); aa += (x - ma) ** 2; bb += (b[i] - mb) ** 2; }); return ab / Math.sqrt(aa * bb); };

test("suede's nap is laid out over 40 cm each way, and python's markings as they were", () => {
  assert.equal(NAP.span, 40);
  assert.equal(markingsSpan('suede'), 40);
  assert.equal(markingsSpan('python'), 40);
  assert.equal(markingsSpan('pebbled'), 0, 'a leather with no markings');
  assert.ok(NAP.span >= 4 * tileOf('suede'), 'four repeats of the grain at least');
});

test('the nap comes round after 40 cm without a seam, and is not the same every 10 cm', () => {
  const here = grid();
  for (const [dx, dy] of [[NAP.span, 0], [0, NAP.span], [-NAP.span, -NAP.span]]) {
    const there = grid(dx, dy);
    here.forEach((v, i) => assert.ok(Math.abs(v - there[i]) < 1e-9, `the same ${dx}, ${dy} cm along`));
  }
  // across the edge of the layout it goes on as smoothly as anywhere
  for (let t = 0.25; t < NAP.span; t += 0.5) {
    assert.ok(Math.abs(napTone(-0.05, t) - napTone(0.05, t)) < 0.012, 'no seam at the side');
    assert.ok(Math.abs(napTone(t, -0.05) - napTone(t, 0.05)) < 0.012, 'no seam at the top');
  }
  for (const [dx, dy] of [[10, 0], [0, 10], [10, 10], [20, 0], [0, 20], [20, 20]]) {
    const a = alike(here, grid(dx, dy));
    assert.ok(a < 0.5, `${dx}, ${dy} cm along it is another part of the nap: ${a.toFixed(2)} alike`);
  }
});

test('the nap leaves most of the dye as it is: streaks a shade darker, never a stain', () => {
  const v = grid(), lo = Math.min(...v), hi = Math.max(...v);
  assert.ok(hi <= 1 && hi > 0.985, `some of the suede is not brushed over at all: ${hi}`);
  // (darker than this, a streak on a pale suede read as a stain on the bag)
  assert.ok(lo >= 0.88 && lo < 0.94, `the darkest of it is a shade darker, and plain to see: ${lo}`);
  assert.ok(mean(v) > 0.94 && mean(v) < 0.975, `on the whole the dye keeps its tone: ${mean(v)}`);
  const brushed = v.filter((x) => x < 0.95).length / v.length;
  assert.ok(brushed > 0.15 && brushed < 0.5, `streaks, not an even wash and not a speck here and there: ${brushed}`);
});

test('the nap is soft: no edge anywhere, only tone that drifts', () => {
  let steepest = 0;
  for (let j = 0; j < NAP.span; j += 0.25) for (let i = 0; i < NAP.span; i += 0.25) {
    const v = napTone(i, j);
    steepest = Math.max(steepest, Math.abs(napTone(i + 0.1, j) - v), Math.abs(napTone(i, j + 0.1) - v));
  }
  assert.ok(steepest < 0.006, `at most half a hundredth of the tone in a millimetre: ${steepest}`);
  assert.ok(steepest > 0.002, `and yet streaks, not a fog: ${steepest}`);
});

test('the nap is brushed up and down the panel: the tone drifts more slowly along a streak than across it', () => {
  let along = 0, across = 0, n = 0;
  for (let j = 0; j < NAP.span; j += 0.5) for (let i = 0; i < NAP.span; i += 0.5) {
    const v = napTone(i, j);
    across += Math.abs(napTone(i + 1, j) - v);
    along += Math.abs(napTone(i, j + 1) - v);
    n++;
  }
  assert.ok(along / n < 0.7 * (across / n), `${(along / n).toFixed(4)} in a centimetre along, ${(across / n).toFixed(4)} across`);
  // (streaks all straight and long read as stripes down the bag: they sway, and are about three times as long as wide)
  assert.ok(along / n > 0.4 * (across / n), 'a mottle of short strokes, not stripes');
  assert.ok(NAP.sway >= 0.5 && NAP.sway <= 0.9);
  assert.ok(across / n > 0.006, 'a centimetre across, the tone has changed enough to see');
});

// ---------- a hide's tone ----------
// A hide does not take its dye evenly: it is a shade deeper here and there, in broad soft clouds. Vegetable-tanned
// leather shows it most, tumbled calf about half as much, and a leather with a pigment finish not at all. Drawn in
// one even tone, a panel of natural leather read as card. The clouds are laid out as python's markings are, over
// more than the width of the widest bag, so no two parts of a bag are alike.
const HSTEP = 1, HN = HIDE.span / HSTEP; // sampled every centimetre
const hide = (type = 'vegtan', dx = 0, dy = 0) => { const v = []; for (let j = 0; j < HN; j++) for (let i = 0; i < HN; i++) v.push(hideTone(type, i * HSTEP + dx, j * HSTEP + dy)); return v; };

test("a hide's tone is laid out over 60 cm each way, as wide as the widest bag, on the leathers that show it", () => {
  assert.equal(HIDE.span, 60);
  assert.ok(HIDE.span >= sliderFor('W', 'tote').max, 'no bag is wider than the layout');
  assert.deepEqual(Object.keys(HIDE.share).sort(), ['tumbled', 'vegtan']);
  for (const k of Object.keys(MAT)) assert.equal(markingsSpan(k), k === 'python' || k === 'suede' ? 40 : k === 'vegtan' || k === 'tumbled' ? 60 : 0, k);
  // a leather with none keeps its dye as it is, everywhere
  for (const k of ['pebbled', 'box', 'croc', 'python', 'suede', 'rib']) assert.equal(hideTone(k, 12.3, 45.6), 1, k);
});

test('the hide comes round after 60 cm without a seam, and 15 or 30 cm along it is another part of the hide', () => {
  const here = hide();
  for (const [dx, dy] of [[HIDE.span, 0], [0, HIDE.span], [-HIDE.span, -HIDE.span]]) {
    const there = hide('vegtan', dx, dy);
    here.forEach((v, i) => assert.ok(Math.abs(v - there[i]) < 1e-9, `the same ${dx}, ${dy} cm along`));
  }
  for (let t = 0.5; t < HIDE.span; t += 1) {
    assert.ok(Math.abs(hideTone('vegtan', -0.05, t) - hideTone('vegtan', 0.05, t)) < 0.004, 'no seam at the side');
    assert.ok(Math.abs(hideTone('vegtan', t, -0.05) - hideTone('vegtan', t, 0.05)) < 0.004, 'no seam at the top');
  }
  for (const [dx, dy] of [[15, 0], [0, 15], [15, 15], [30, 0], [0, 30], [30, 30]]) {
    const a = alike(here, hide('vegtan', dx, dy));
    assert.ok(a < 0.5, `${dx}, ${dy} cm along it is another part of the hide: ${a.toFixed(2)} alike`);
  }
});

test('the tone drifts by a few hundredths: most of a hide is near its dye, and its deepest cloud is plain to see and no stain', () => {
  const v = hide(), lo = Math.min(...v), hi = Math.max(...v);
  assert.ok(hi <= 1 && hi > 0.995, `some of the hide is as dyed: ${hi}`);
  // (deeper than this, a cloud on a pale leather read as a water mark)
  assert.ok(lo >= 0.93 && lo < 0.955, `the deepest of it is a shade darker: ${lo}`);
  assert.ok(mean(v) > 0.97 && mean(v) < 0.99, `on the whole the dye keeps its tone: ${mean(v)}`);
  const deep = v.filter((x) => x < 0.97).length / v.length;
  assert.ok(deep > 0.1 && deep < 0.4, `clouds here and there, not an even wash: ${deep}`);
});

test('tumbled calf shows its hide about half as much as vegetable-tanned leather, cloud for cloud', () => {
  assert.equal(HIDE.share.vegtan, 1);
  assert.ok(HIDE.share.tumbled >= 0.45 && HIDE.share.tumbled <= 0.65, 'about half: ' + HIDE.share.tumbled);
  const a = hide('vegtan'), b = hide('tumbled');
  a.forEach((x, i) => assert.ok(Math.abs(1 - b[i] - HIDE.share.tumbled * (1 - x)) < 1e-9));
});

test('the hide is in clouds: broad and soft, the same one way as the other, with no edge and no streak', () => {
  let steepest = 0, across = 0, along = 0, n = 0;
  for (let j = 0; j < HIDE.span; j += 0.5) for (let i = 0; i < HIDE.span; i += 0.5) {
    const v = hideTone('vegtan', i, j);
    steepest = Math.max(steepest, Math.abs(hideTone('vegtan', i + 0.1, j) - v), Math.abs(hideTone('vegtan', i, j + 0.1) - v));
    across += Math.abs(hideTone('vegtan', i + 1, j) - v);
    along += Math.abs(hideTone('vegtan', i, j + 1) - v);
    n++;
  }
  assert.ok(steepest < 0.0022, `at most a fifth of a hundredth of the tone in a millimetre: ${steepest}`);
  assert.ok(steepest > 0.0004, `and yet clouds, not a fog: ${steepest}`);
  assert.ok(Math.abs(along / across - 1) < 0.2, `no grain to them: ${(along / n).toFixed(4)} in a centimetre up, ${(across / n).toFixed(4)} across`);
  // a centimetre along, the hide is all but the same; a hand's width along, it has changed
  const here = hide();
  assert.ok(alike(here, hide('vegtan', 1, 0)) > 0.93, 'broad: ' + alike(here, hide('vegtan', 1, 0)).toFixed(3));
  assert.ok(alike(here, hide('vegtan', 8, 0)) < 0.6, 'and not so broad that a panel is one cloud: ' + alike(here, hide('vegtan', 8, 0)).toFixed(3));
});
