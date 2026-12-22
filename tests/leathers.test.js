// "Leathers up close": the facts under each sample, and the cut edge drawn under it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LT, leatherFacts } from '../src/data.js';
import { readFileSync } from 'node:fs';
import { edgeSVG, inTurns } from '../src/leather-view.js';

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
  assert.match(body, /thumbs\.pass\(\)/);
  assert.match(js, /pass: inTurns\(nextThumb\)/);
});
