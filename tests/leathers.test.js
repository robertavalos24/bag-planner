// "Leathers up close": the facts under each sample, and the cut edge drawn under it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LT, leatherFacts } from '../src/data.js';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { edgeSVG, inTurns, nextSample, pieceOutline, pieceGeometry } from '../src/leather-view.js';

const C = '#a8692e';
// the edge's top surface, left to right, as [x, y] in the drawing's 360 x 40 box
function surface(k) {
  const d = edgeSVG(k, C).match(/<path d="([^"]+)" fill="url\(#eg-/)[1];
  return [...d.matchAll(/L([\d.]+) ([\d.]+)/g)].map((m) => [+m[1], +m[2]]).slice(0, -1); // the last point closes the shape down to the base
}
const relief = (k) => {
  const ys = surface(k).map(([, y]) => y);
  return Math.max(...ys) - Math.min(...ys);
};

test('each sample lists its finish, shape, edges, thickness and how much extra to buy, and an exotic its skin size', () => {
  for (const [k, t] of Object.entries(LT)) {
    const f = leatherFacts(k);
    assert.deepEqual(Object.keys(f), ['finish', 'shape', 'edges', 'thick', 'extra', ...(t.exotic ? ['skin'] : [])], k);
    for (const v of Object.values(f)) assert.ok(typeof v === 'string' && v.length > 0, k);
    assert.match(f.thick, /^\d\.\d mm \(\d(\.5)? oz\)$/, k); // every leather's thickness is on the ounce table
    assert.equal(f.extra, `Buy ${Math.round((t.waste - 1) * 100)}% extra`, k);
  }
});

test('the finish follows how shiny the leather is', () => {
  const finish = Object.fromEntries(Object.keys(LT).map((k) => [k, leatherFacts(k).finish]));
  assert.deepEqual(finish, {
    pebbled: 'Matte', fine: 'Satin', tumbled: 'Matte', box: 'High gloss',
    vegtan: 'Satin', croc: 'Glossy', ostrich: 'Satin', suede: 'Velvet nap, no shine',
    python: 'Satin', lizard: 'Glossy', stingray: 'Glossy', gator: 'High gloss',
  });
});

test('the facts agree with the tips the planner gives for each leather', () => {
  assert.deepEqual(leatherFacts('pebbled'), { finish: 'Matte', shape: 'Needs stiffener', edges: 'Paint the edges', thick: '1.6 mm (4 oz)', extra: 'Buy 25% extra' });
  assert.deepEqual([leatherFacts('vegtan').edges, leatherFacts('vegtan').shape], ['Edges burnish', 'Holds its shape']);
  assert.equal(leatherFacts('fine').shape, 'Holds its shape');
  assert.equal(leatherFacts('suede').edges, 'Bind or turn the edges');
  assert.equal(leatherFacts('croc').extra, 'Buy 45% extra');
});

test('the four exotics are genuine skins, sold whole, each with its size and its own tips', () => {
  const exotic = Object.keys(LT).filter((k) => LT[k].exotic);
  assert.deepEqual(exotic, ['python', 'lizard', 'stingray', 'gator']);
  assert.equal(leatherFacts('python').skin, 'Sold by the skin, about 35 × 300 cm');
  assert.equal(leatherFacts('gator').skin, 'Sold by the skin, about 38 × 90 cm');
  assert.equal(leatherFacts('stingray').edges, 'Bind or turn the edges'); // the beads chip a painted edge
  for (const k of exotic) {
    const t = LT[k];
    assert.ok(t.skin.w > 0 && t.skin.l >= t.skin.w, k);
    assert.ok(t.waste >= 1.5, `${k}: a skin wastes more than a hide`);
    assert.ok(t.tips.length >= 4 && t.look && t.feel, k);
  }
  for (const k of Object.keys(LT)) if (!LT[k].exotic) assert.equal(LT[k].skin, undefined, k);
});

test('the cut edge is drawn at 12 px a millimetre, the full width, with the grain on top', () => {
  for (const [k, t] of Object.entries(LT)) {
    const pts = surface(k), top = 35 - t.thick * 12;
    assert.equal(pts.length, 361, k);
    assert.deepEqual([pts[0][0], pts.at(-1)[0]], [0, 360], k);
    for (const [, y] of pts) assert.ok(y <= top + 0.006 && y >= top - 4, `${k}: ${y} against ${top}`);
  }
  assert.ok(surface('vegtan')[0][1] < surface('box')[0][1], '2 mm veg-tan stands taller than 1.2 mm box calf');
});

test('smooth leathers have a flat edge and grained ones a textured one', () => {
  for (const k of ['box', 'vegtan', 'suede']) assert.equal(relief(k), 0, k);
  for (const k of ['pebbled', 'tumbled', 'fine', 'croc', 'ostrich', 'python', 'lizard', 'stingray', 'gator']) assert.ok(relief(k) > 0.8, k);
  assert.ok(relief('tumbled') > relief('pebbled'), 'tumbled pebble is bigger than pebbled');
  assert.ok(relief('croc') > relief('fine'), 'croc scales stand higher than the fine emboss');
});

test('suede shows its nap, glazed leathers a line of shine, the rest neither', () => {
  assert.match(edgeSVG('suede', C), /<path d="[^"]+" stroke="rgb\(\d+,\d+,\d+\)" stroke-width="1" fill="none"\/>/);
  for (const k of ['box', 'croc', 'lizard', 'stingray', 'gator']) assert.match(edgeSVG(k, C), /stroke="#fff"/, k);
  for (const k of ['pebbled', 'tumbled', 'fine', 'vegtan', 'ostrich', 'python']) assert.doesNotMatch(edgeSVG(k, C), /stroke=/, k);
});

test('an edge looks the same every time, takes the colour given, and has its own gradient', () => {
  for (const k of Object.keys(LT)) assert.equal(edgeSVG(k, C), edgeSVG(k, C), k);
  assert.match(edgeSVG('box', '#22304a'), /stop-color="#22304a"/);
  const ids = Object.keys(LT).map((k) => edgeSVG(k, C).match(/<linearGradient id="([^"]+)"/)[1]);
  assert.equal(new Set(ids).size, ids.length); // all twelve edges sit on one page
});

// The material picker's lit samples are slow to draw the first time (each material's relief has to be worked out),
// so they are drawn in turns: the page must keep answering while they fill in.
function frames() {
  const due = [];
  let clock = 0;
  return { frame: (f) => due.push(f), now: () => clock, tick: (ms) => { clock += ms; }, due, run: () => { for (const f of due.splice(0)) f(); } };
}
test('slow jobs are done one to a frame, and none in the call that asks for them', () => {
  const t = frames(), done = [];
  let left = 3;
  const start = inTurns(() => (left ? () => { left--; t.tick(100); done.push(left); } : null), { frame: t.frame, now: t.now, budget: 8 });
  start();
  assert.equal(done.length, 0, 'the call itself does no job');
  start(); start();
  assert.equal(t.due.length, 1, 'a pass that is under way is not started twice');
  t.run(); assert.deepEqual(done, [2]);
  t.run(); assert.deepEqual(done, [2, 1]);
  t.run(); assert.deepEqual(done, [2, 1, 0]);
  t.run(); t.run();
  assert.equal(t.due.length, 0, 'with nothing left, it stops asking for frames');
  left = 1; start(); t.run();
  assert.equal(left, 0, 'work that turns up later is done by a new start');
});
test('quick jobs share a frame until its time is spent', () => {
  const t = frames(), per = [];
  let left = 10, inFrame = 0;
  const start = inTurns(() => (left ? () => { left--; inFrame++; t.tick(3); } : null), { frame: t.frame, now: t.now, budget: 8 });
  start();
  while (t.due.length) { inFrame = 0; t.run(); per.push(inFrame); }
  assert.deepEqual(per, [3, 3, 3, 1], 'three 3 ms jobs reach an 8 ms budget; the last frame has the one left');
});
test('the swatches are drawn through those turns, each showing its plain colour until its own comes', () => {
  const js = readFileSync(new URL('../src/leather-view.js', import.meta.url), 'utf8');
  const body = js.slice(js.indexOf('function drawThumbs()'), js.indexOf('function nextThumb()'));
  assert.ok(body.length > 40, 'drawThumbs and nextThumb are there, in that order');
  assert.doesNotMatch(body, /paint\(|flat\(/, 'drawThumbs draws no sample itself');
  assert.match(body, /style\.background\s*=/);
  assert.match(body, /turns\(\)/);
});

// "Up close" drew all fifteen samples at once, every time the light moved: where 3D is drawn without a graphics
// card that held the page for over half a second at each move. They are drawn in the same turns as the swatches.
const S0 = { stale: true, seen: true, hover: false, at: 0 };
test('a sample is drawn only when its picture is out of date', () => {
  assert.equal(nextSample([]), -1);
  assert.equal(nextSample([{ ...S0, stale: false }, { ...S0, stale: false, hover: true }]), -1);
  assert.equal(nextSample([{ ...S0, stale: false }, { ...S0, at: 4 }, { ...S0, stale: false }]), 1);
});
test('samples in view come first: one never drawn, then the one under the pointer, then the one drawn longest ago', () => {
  const drawn = { ...S0, at: 5 };
  assert.equal(nextSample([{ ...drawn, hover: true }, drawn, S0, S0]), 2, 'a sample with no picture yet, before the one under the pointer');
  assert.equal(nextSample([drawn, { ...drawn, at: 9, hover: true }, { ...drawn, at: 2 }]), 1, 'the one under the pointer, before one drawn longer ago');
  assert.equal(nextSample([{ ...drawn, at: 7 }, { ...drawn, at: 3 }, { ...drawn, at: 4 }]), 1, 'the one drawn longest ago');
  assert.equal(nextSample([{ ...drawn, at: 3 }, { ...drawn, at: 3 }]), 0, 'in page order where nothing else decides');
  assert.equal(nextSample([{ ...S0, seen: false }, { ...drawn, at: 99 }]), 1, 'one in view, however lately drawn, before one out of view never drawn');
  assert.equal(nextSample([{ ...drawn, seen: false, at: 8 }, { ...S0, seen: false }, { ...drawn, seen: false, at: 6, hover: true }]), 1, 'out of view: the one drawn longest ago, and never is longest');
});
test('with the light moving all the time, every sample in view still gets its turn', () => {
  // each frame draws one sample and the light has moved again, so all are out of date again
  const list = Array.from({ length: 8 }, (_, i) => ({ ...S0, at: i + 1, seen: i < 5 })), turns = new Array(8).fill(0);
  for (let tick = 9; tick < 9 + 50; tick++) { const i = nextSample(list); turns[i]++; list[i].at = tick; }
  assert.deepEqual(turns, [10, 10, 10, 10, 10, 0, 0, 0], 'those in view take turns; those out of view wait for the light to rest');
  list.forEach((s) => { s.stale = false; });
  list[6].stale = list[7].stale = true;
  assert.equal(nextSample(list), 6, 'then those out of view are drawn');
});

// Until its turn comes, a sample never drawn shows the piece's own shape in its plain colour.
test("the shape shown for a sample not yet drawn is the piece's, as the sample's camera sees it", () => {
  for (const [w, h] of [[480, 360], [640, 360], [300, 400]]) {
    const pts = pieceOutline(w, h), cam = new THREE.PerspectiveCamera(26, w / h, 1, 100), vh = Math.max(6 * 1.08, (8 * 1.08) / (w / h));
    cam.position.set(0, 0, vh / 2 / Math.tan(THREE.MathUtils.degToRad(13)));
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    // the piece is 8 × 6 cm with corners of 6 mm, and lies over a roll: 1 cm lower at its sides than along its middle
    const see = (x, y) => { const v = new THREE.Vector3(x, y, -x * x / 16).project(cam); return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h]; };
    const k = 0.6 * Math.SQRT1_2, onEdge = [[0, 3], [0, -3], [4, 0], [-4, 0], [2, 3], [-3, -3], [4, 1.5], [3.4 + k, 2.4 + k], [-3.4 - k, 2.4 + k], [-3.4 - k, -2.4 - k], [3.4 + k, -2.4 - k]];
    // how far a point is from the shape's edge: from the nearest of the straight lines between its points
    const toLine = (px, py, [ax, ay], [bx, by]) => { const t = Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2))); return Math.hypot(ax + t * (bx - ax) - px, ay + t * (by - ay) - py); };
    for (const [x, y] of onEdge) {
      const [px, py] = see(x, y), off = Math.min(...pts.map((q, i) => toLine(px, py, q, pts[(i + 1) % pts.length])));
      assert.ok(off < 0.002 * w, `${w}x${h}: the edge passes through (${x}, ${y}) cm, ${off.toFixed(2)} px off`);
    }
    assert.ok(pts.every(([x, y]) => x > 0 && x < w && y > 0 && y < h), 'all of it is in the picture');
    // no point of it lies outside the piece: each is on the rounded edge, so none is further out than a corner's curve
    const [cx, cy] = see(4, 3);
    assert.ok(pts.every(([x, y]) => !(x > cx + 0.5 && y < cy - 0.5)), 'the corners are rounded off');
    assert.ok(pts.length >= 40 && pts.length <= 120);
  }
});
test('the samples up close are drawn in those turns, and none in the call that moves the light or opens them', () => {
  const js = readFileSync(new URL('../src/leather-view.js', import.meta.url), 'utf8');
  assert.equal(js.match(/inTurns\(/g).length, 2, 'one set of turns for the swatches and the samples (and where inTurns is written)');
  assert.match(js, /const turns = inTurns\(nextJob\)/);
  const light = js.slice(js.indexOf('function light(a)'), js.indexOf('function sweep()'));
  assert.match(light, /turns\(\)/);
  assert.doesNotMatch(light, /requestAnimationFrame|paint\(/, 'moving the light draws nothing itself');
  const sync = js.slice(js.indexOf('export function syncLeathers('));
  assert.doesNotMatch(sync, /paint\(|flat\(/, 'nor does a change of colour');
  assert.match(sync, /blank\(/, 'a sample never drawn gets its plain shape');
  assert.match(sync, /turns\(\)/);
  assert.doesNotMatch(js, /function draw\(\)/, 'nothing draws every sample in one go any more');
  // the picture's view is worked out in one place, for the sample and for its plain shape
  assert.equal(js.match(/viewHeight\(/g).length, 2, 'used by the sample and by its plain shape');
});

// A leather that carries a picture over its dye (a hide, a python, suede's nap) also reads how worn each point of a
// piece is, to darken a burnished edge (src/burnish.js). A sample is not burnished: its cut edge is drawn beside it.
test('the sample piece is as dyed to its edge: it carries a wear of nothing for each of its points', () => {
  const g = pieceGeometry(), wear = g.attributes.wear;
  assert.ok(wear, 'the materials that read a wear find one');
  assert.equal(wear.itemSize, 1);
  assert.equal(wear.count, g.attributes.position.count);
  assert.ok(Array.from(wear.array).every((w) => w === 0));
});
